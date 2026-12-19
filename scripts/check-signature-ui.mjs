import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import {storageKey,saveExpedition} from '../src/expeditionStorage.js'
import {playLines,pickLine} from '../src/roleLines.js'
import {formationHint,pickFormationHint} from '../src/formationHint.js'
import {PERFORMERS} from '../src/performers.js'
import {SIGNATURES} from '../src/signature.js'
import * as E from '../src/engine.js'
import {placements} from './build-placements.mjs'
import {placementIdea} from '../src/growthCompare.js'

const requests=placements()
const team=g=>[g.rng,g.gold,g.energy,g.pendingRecruit?.unit.id,g.allies,g.combatLedger.orders]

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5397'
const offline=url.startsWith('file:')
const read='JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+'))'
const q=sel=>'document.querySelector('+JSON.stringify(sel)+')'
const battle=g=>[g.phase,g.rng,g.baseHp,g.gold,g.stats.kills,g.lastCombatReport.totals,g.tacticsReport.signature]

for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL('../output/mvp118/'+(offline?'offline/':'')+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,wait,shot,pause,errors})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    if(offline){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run(read)
    async function visible(sel){
      await wait('!!'+q(sel))
      const problem=await run('(()=>{const e='+q(sel)+',r=e.getBoundingClientRect();return (r.width>0 && r.left>=0 && r.top>=0 && r.bottom<=innerHeight+1 && r.right<=innerWidth+1 && e.scrollWidth<=e.clientWidth+1 && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) && document.documentElement.scrollWidth<=innerWidth) ? null : [e.innerText,r.toJSON(),e.scrollWidth]})()')
      assert.equal(problem,null,sel+' '+JSON.stringify(problem))
    }
    async function resume(game){
      let setup
      if(game){
        let text
        saveExpedition({setItem:(k,v)=>text=v},game)
        setup=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("'+storageKey+'",'+JSON.stringify(text)+')'})
      }
      const last=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+last+' && !!'+q('.deal-resume'))
      if(setup)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:setup.identifier})
      await click('.deal-resume')
      await waitForField(wait)
      await pause(180)
      const g=E.restoreGame(await saved())
      assert(g)
      return g
    }
    await send('Page.navigate',{url})
    await click('.cover-start')
    for(const actor of PERFORMERS){
      await click('[data-actor='+actor.id+']')
      await visible('[data-signature-intro]')
      assert((await run(q('[data-signature-intro]')+'.innerText')).includes(SIGNATURES[actor.doctrine].name))
    }
    await pause(400)
    await shot('cast')
    await click('.build-link')
    await visible('[data-signature-guide]')
    await shot('guide')
    const opening=E.createGame({seed:5,doctrine:'iron'})
    let g=await resume(opening)
    const hint=formationHint(g)
    await visible('[data-formation-hint]')
    await shot('choices')
    await click('[data-formation-hint]')
    assert(pickFormationHint(g,hint))
    assert.deepEqual((await saved()).selected,g.selected)
    assert.equal((await saved()).orderTarget,g.orderTarget)
    assert.equal((await saved()).stats.deploys,0)
    assert.equal((await saved()).rng,g.rng)
    g=await resume(opening)
    const offer=playLines(g).find(l=>l.id==='role')
    await click('[data-play-line=role]')
    await click('[data-confirm-shift]')
    assert(pickLine(g,offer,true))
    await visible('[data-signature-hint]')
    await visible('.deploy-button')
    await shot('preview')
    await click('.deploy-button')
    assert(E.deploy(g))
    assert.deepEqual((await saved()).tacticsReport.signature,g.tacticsReport.signature)
    g=await resume()
    assert.equal(g.tacticsReport.signature.members.length,1)
    await click('[data-muster-id="'+g.tacticsReport.signature.members[0].id+'"]')
    await visible('[data-signature-unit]')
    assert.match(await run(q('[data-signature-unit]')+'.innerText'),/千术枪卫 · 本波已蓄势/)
    await shot('soldier')
    await click('[data-tool=orders]')
    await wait('!!'+q('.table-muster'))
    assert.equal((await saved()).rng,g.rng)
    for(let n=0;n<2;n++){
      const ids=E.recommendHand(g)
      await click('.suggest-button')
      assert.deepEqual((await saved()).selected,ids)
      for(const id of ids)assert(E.selectCard(g,id))
      await click('.deploy-button')
      assert(E.deploy(g))
    }
    await visible('.field-advance')
    await click('.field-advance')
    assert(E.beginBattle(g))
    await wait('!!'+q('.field-controls'))
    while(g.phase==='battle')E.tick(g,.25)
    assert.equal(g.tacticsReport.signature.members[0].damage,46)
    if(await run('!!'+q('button[aria-label*=当前1倍速]')))await click('button[aria-label*=当前1倍速]')
    await wait(q('[data-signature-status]')+'?.innerText.includes("已发动")')
    await shot('battle')
    await wait('!!'+q('.wave-victory'))
    await wait(read+'?.phase==="shop"')
    const end=await saved()
    assert.deepEqual(battle(end),battle(g))
    assert(E.restoreGame(end))
    await click('.wave-victory .field-report>summary')
    await click('[data-signature-report]>summary')
    await visible('[data-signature-report]')
    const report=await run(q('[data-signature-report]')+'.innerText')
    assert.match(report,/千术枪卫/)
    assert.match(report,/实伤 46/)
    await shot('report')
    assert.deepEqual(battle(await resume()),battle(g))
    const mirror=await resume(E.createGame({seed:5,doctrine:'arcane',difficulty:'veteran'}))
    for(const [turn,key,score] of [[1,'high',15],[2,'flush',284]]){
      const proposal=formationHint(mirror)
      assert.deepEqual([proposal.key,proposal.score],[key,score])
      if(turn===1)assert.match(proposal.why,/随打 3 张，留四张等同花/)
      await visible('[data-formation-hint]')
      await click('[data-formation-hint]')
      assert(pickFormationHint(mirror,proposal))
      assert.deepEqual((await saved()).selected,mirror.selected)
      assert.deepEqual(team(await saved()),team(mirror))
      await visible('.deploy-button')
      await pause(200)
      await shot('mirror-'+turn)
      await click('.deploy-button')
      assert(E.deploy(mirror))
      await wait(read+'.stats.deploys==='+turn)
      assert.deepEqual(team(await saved()),team(mirror))
    }

    for(const [name,snapshot] of Object.entries(requests)){
      const game=await resume(E.restoreGame(snapshot))
      const choice=placementIdea(game)
      const action=choice.action==='training'?'training':'quick-fusion'
      const id=game.pendingRecruit.unit.id
      const idea='[data-placement-idea]'
      await visible(idea)
      assert(await run('(()=>{const el='+q(idea)+',r=el.getBoundingClientRect(),x=r.left+r.width/2;return [r.top+5,r.bottom-5].every(y=>el.contains(document.elementFromPoint(x,y)))})()'),'clipped '+name)
      assert.equal(await run(q(idea)+'.dataset.ideaTarget'),choice.unit.id)
      assert((await run(q(idea)+'.innerText')).includes(choice.reason))
      await shot(name+'-idea')
      await click(idea)
      await pause(240)
      const confirm=action==='training'?'.new-recruit footer .key-command':'[data-quick-fusion]'
      await visible(confirm)
      if(action==='quick-fusion')assert.equal(await run(q('[data-idea-preview]')+'.innerText'),choice.reason)
      assert.deepEqual(team(await saved()),team(game))
      await shot(name+'-preview')
      await click(confirm)
      assert(E.resolveRecruit(game,id,action,choice.unit.id))
      await wait('!'+read+'.pendingRecruit')
      assert.deepEqual(team(await saved()),team(game))
      assert.deepEqual(team(await resume()),team(game))
    }
    assert.deepEqual(errors,[])
    const result={width,height,hint,offer,report,combat:battle(g),errors}
    await writeFile(new URL('results.json',dir),JSON.stringify(result,null,2))
    console.log(width,report,errors)
  })
}
