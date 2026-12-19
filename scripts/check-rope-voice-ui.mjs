import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import {storageKey,saveExpedition} from '../src/expeditionStorage.js'
import {availableHands} from '../src/handRoutes.js'
import {claimAvailableReward} from '../src/rewardFixtures.js'
import * as E from '../src/engine.js'

// A real first wave yields a lone paladin. Nothing edits the units or grants a trick.
function paladinCamp(){
  const g=E.createGame({seed:10,doctrine:'escape',difficulty:'veteran'})
  for(const key of ['fullHouse','pair']){
    const {ids}=availableHands(g).find(o=>o.plan.key===key)
    for(const id of ids)assert(E.selectCard(g,id))
    assert(E.deploy(g))
  }
  const [guard,priest]=g.allies
  assert(E.forgeUnit(g,guard.id,priest.id,'profession'))
  assert(E.beginBattle(g))
  assert(E.useTrick(g,guard.id))
  while(g.phase==='battle')E.tick(g,.25)
  assert.equal(g.lastCombatReport.tacticsReport.signature.members[0].firstShield,51)
  assert(claimAvailableReward(g))
  assert(E.nextWave(g))
  assert.equal(g.wave,2)
  assert(!g.tacticsReport.signature)
  return g
}

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5399'
const offline=url.startsWith('file:')
const read='JSON.parse(localStorage.getItem('+JSON.stringify(storageKey)+'))'
const q=sel=>'document.querySelector('+JSON.stringify(sel)+')'
const combat=g=>[g.phase,g.rng,g.baseHp,g.gold,g.stats.kills,g.waveTime,g.lastCombatReport.totals,g.lastCombatReport.tacticsReport]

for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL('../output/mvp118/rope-voice/'+(offline?'offline/':'')+width+'x'+height+'/',import.meta.url)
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
      return run(q(sel)+'.innerText')
    }
    async function resume(game){
      let init
      if(game){
        let text
        saveExpedition({setItem:(k,v)=>text=v},game)
        init=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.clear();localStorage.setItem("'+storageKey+'",'+JSON.stringify(text)+')'})
      }
      const last=await run('performance.timeOrigin')
      await send('Page.navigate',{url})
      await wait('performance.timeOrigin!=='+last+' && !!'+q('.deal-resume'))
      if(init)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      await click('.deal-resume')
      await waitForField(wait)
      await pause(180)
      const g=E.restoreGame(await saved())
      assert(g)
      return g
    }
    async function choose(sel,value){
      await visible(sel)
      const option=sel+' option[value="'+value+'"]'
      await wait('!!'+q(option))
      const label=await run(q(option)+'.textContent')
      await run('(()=>{const e='+q(sel)+'; e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("change",{bubbles:true}))})()')
      return label
    }

    const voice=await resume(E.createGame({seed:8,doctrine:'voice'}))
    async function card(face){
      const id=voice.hand.find(c=>c.suit+c.rank===face).id
      await click('[data-card-id="'+id+'"]')
      assert(E.selectCard(voice,id))
      assert.deepEqual((await saved()).selected,voice.selected)
    }
    for(const face of ['♠10','♣10','♥10'])await card(face)
    await click('.deploy-button')
    assert(E.deploy(voice))
    assert.equal(voice.allies[0].type,'ranger')
    for(const face of ['♥4','♣4'])await card(face)
    await click('[data-regiment=healer]')
    assert(E.setOrderTarget(voice,'healer'))
    await click('.trick-toggle')
    await choose('.trick-controls select','ranger')
    const confirm=q('.trick-controls button'),hint='[data-signature-hint]'
    assert.equal(await run(confirm+'.disabled'),false)
    const valid=await visible(hint)
    assert.match(valid,/将为 1 人蓄势/)
    await shot('voice-valid')
    // The third four turns the prospective healer into a second ranger.
    await card('♠4')
    assert.equal(E.previewHand(voice).target,'ranger')
    const invalid=await visible(hint)
    assert.match(invalid,/先招另一战团/)
    assert.doesNotMatch(invalid,/将为.*人蓄势/)
    assert.equal(await run(confirm+'.disabled'),true)
    const pending=await saved()
    assert.equal(pending.rng,voice.rng)
    assert.equal(pending.stats.deploys,1)
    assert(!pending.trickUsed && !pending.tacticsReport.signature)
    assert.equal(await run(q('.trick-controls select')+'.selectedOptions[0]?.textContent'),'暂无副队')
    await shot('voice-invalid')
    await card('♠4')
    await choose('.trick-controls select','ranger')
    await click('.trick-controls button')
    assert(E.useTrick(voice,'ranger'))
    assert.equal(voice.tacticsReport.signature.members.length,1)
    assert.deepEqual((await saved()).tacticsReport.signature,voice.tacticsReport.signature)

    const ready=await resume(paladinCamp())
    const id=ready.allies[0].id
    await click('[data-muster-id="'+id+'"]')
    assert.match(await visible('[data-signature-unit]'),/不屈圣骑士/)
    await shot('rope-paladin')
    await click('[data-tool=orders]')
    await wait('!!'+q('.table-muster'))
    await click('.field-advance')
    await click('.trick-toggle')
    assert.match(await choose('.unit-picker select',id),/不屈圣骑士/)
    await wait(read+'?.trickUsed')
    const replay=E.restoreGame(await saved())
    assert.equal(replay.phase,'battle')
    assert(replay.allies[0].lifeline)
    assert(!replay.tacticsReport.signature)
    const status='[data-signature-status]'
    await wait(q(status)+'?.innerText.includes("发盾 47")')
    assert.match(await visible(status),/发盾 47/)
    await shot('rope-first')
    const pauseButton='.field-controls button:last-child'
    await click(pauseButton)
    const first=await saved()
    assert.equal(first.tacticsReport.signature.targetId,id)
    assert.equal(first.tacticsReport.signature.members[0].shield,47)
    assert(!first.tacticsReport.lifeline)
    const loaded=await resume()
    assert.deepEqual(loaded.tacticsReport.signature,first.tacticsReport.signature)
    if(await run('!!'+q('button[aria-label*=当前1倍速]')))await click('button[aria-label*=当前1倍速]')
    if(await run(q(pauseButton)+'.getAttribute("aria-pressed")==="true"'))await click(pauseButton)
    await wait(q(status)+'?.innerText.includes("发盾 95")')
    await shot('rope-extra')
    await wait(q(status)+'?.innerText.includes("自疗 20.7")')
    await shot('rope-heal')
    while(replay.phase==='battle')E.tick(replay,.25)
    for(let i=0;i<500 && !await run('!!'+q('.wave-victory'));i++)await pause(80)
    await wait(read+'?.phase==="shop"')
    const end=await saved()
    assert.deepEqual(combat(end),combat(replay))
    const [m]=end.lastCombatReport.tacticsReport.signature.members
    assert.deepEqual([m.firstShield,m.shield-m.firstShield,m.healed,m.drained],[47,48,20.7,true])
    await click('.wave-victory .field-report>summary')
    await click('[data-signature-report]>summary')
    const report=await visible('[data-signature-report]')
    assert.match(report,/首次受伤发盾 47 · 脱身补盾 48 · 自疗 20\.7/)
    await shot('rope-report')
    assert.deepEqual(combat(await resume()),combat(end))
    assert.deepEqual(errors,[])
    const result={width,height,voice:{seed:8,valid,invalid},escape:{seed:10,report,combat:combat(end)},errors}
    await writeFile(new URL('results.json',dir),JSON.stringify(result,null,2)+'\n')
    console.log(width,height,valid,invalid,report,errors)
  })
}
