// Compare two orders on the same legal last pair. In a separate run, print
// two cards in the UI and separate the bell result from the bats' own raid.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'
import {waitForField,verifySelection} from './verify-ready-selection.mjs'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import * as E from '../src/engine.js'
import {waveInfo} from '../src/endless.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const pair=tacticsCheckpoint(59,'standard','specialists',12,2)
const flush=tacticsCheckpoint(42,'veteran','specialists',8,2)
const trials=[
  {checkpoint:flush,target:'healer',route:'score',life:3,breaches:0},
  {checkpoint:pair,target:'healer',route:'flank',life:11,breaches:1},
  {checkpoint:pair,target:'knight',route:'guard',life:12,breaches:0},
]
assert.deepEqual([pair.formation,pair.handsLeft,pair.preparedScore],['guard',1,48])
assert.deepEqual([flush.formation,flush.handsLeft,flush.preparedScore],['guard',1,171])

function result(g){
  const {totals,tacticsReport,lifeEvents}=g.lastCombatReport
  return {phase:g.phase,life:g.baseHp,seconds:g.waveTime,gold:g.gold,rng:g.rng,totals,tacticsReport,lifeEvents}
}

async function review(width,height){
  const dir=new URL('../output/bell-flanks/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,button,shot,errors,pause})=>{
    const results=[]
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    const saved=()=>run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+').innerText')
    async function visible(...selectors){
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      for(const selector of selectors){
        const ok=await run(`(()=>{
          const el=document.querySelector(${JSON.stringify(selector)})
          if(!el)return false
          const r=el.getBoundingClientRect()
          return r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight+1 &&
            r.left>=0 && r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1 &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })()`)
        assert(ok,width+' hidden or overflowing '+selector)
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }

    for(const {checkpoint,target,route,life,breaches} of trials){
      const g=E.restoreGame(checkpoint)
      const high=route==='score'
      const tag=high?'42-w8-score':'59-w12-'+target
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await click('.deal-resume')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      await wait('!!document.querySelector(".hand-section .playing-card")')
      await waitForField(wait)
      const faces=high?['♥4','♥6','♥K','♥7','♥Q']:['♠4','♣4']
      const ids=faces.map(face=>g.hand.find(c=>c.suit+c.rank===face).id)
      if(high){
        await visible('[data-bell-plan=flank]')
        assert.match(await text('[data-bell-plan]'),/320 分/)
        await click('[data-tool=press]')
        for(const face of ['♥K','♥4','♥6'])await click('.press-hand button[aria-label^="'+face+' "]')
        await visible('.inline-press .ui-flow','.press-pay button')
        assert.equal((await saved()).gold,147)
        await shot(tag+'-print')
        assert(E.printCards(g,ids[2],ids.slice(0,2)))
        await click('.press-pay button')
        await wait('!!document.querySelector(".inline-press .receipt")')
        assert.equal(g.gold,142)
        const printed=s=>[s.gold,s.rng,s.cardEdits,s.hand.map(c=>[c.id,c.suit,c.rank])]
        assert.deepEqual(printed(await saved()),printed(g))
        await click('[data-tool=orders]')
        await wait('!!document.querySelector(".hand-section .playing-card")')
      }
      const before=await saved()
      for(const id of ids){
        const card=g.hand.find(c=>c.id===id)
        assert(E.selectCard(g,id))
        await click('.hand-section .playing-card[aria-pressed=false][title^="'+card.suit+card.rank+' "]')
      }
      const order='[data-regiment="'+target+'"]'
      await click(order)
      assert(E.setOrderTarget(g,target))
      const pick=await saved()
      assert.deepEqual(pick.selected,g.selected)
      verifySelection(before,pick,target,tag)
      const preview=E.previewHand(g)
      assert.deepEqual([preview.key,preview.target,preview.score.total],high?['flush',target,328]:['pair',target,43])
      const plan='[data-bell-plan="'+route+'"]'
      await visible(plan,order+'[aria-pressed=true]','.score-total','.deploy-button','.field-advance')
      assert.equal(await text('.score-total b'),high?'328':'43')
      const cue=await text(plan)
      assert.match(cue,route==='flank'?/翼/:/正面/)
      if(high)assert.match(cue,/328 分/)
      await shot(tag+'-preview')

      assert(E.deploy(g))
      await click('.deploy-button')
      const trainee=high?'ally-54':g.allies[0].id
      await click('[data-placement=training]')
      await click('[data-recipient="'+trainee+'"]')
      await visible('.new-recruit .key-command')
      await shot(tag+'-training')
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',trainee))
      await click('.new-recruit .key-command')
      await wait('!document.querySelector(".new-recruit")')
      await visible(plan,'.field-advance')
      if(high)assert.match(await text(plan),/已达 328 分/)
      const ready=await saved()
      const facts=s=>[s.lastDeploy.target,s.lastDeploy.score,s.energy,s.gold,s.rng,s.allies.map(u=>[u.id,u.trainingXp,u.shield])]
      assert.deepEqual(facts(ready),facts(g))
      assert.equal(ready.combatLedger.orders.at(-1).target,target)
      assert(E.beginBattle(g))
      const opened=structuredClone(g.tacticsReport.bellFlank)
      assert.deepEqual(opened,{route,score:high?328:48,threshold:320,ids:[]})
      while(g.phase==='battle')E.tick(g,.25)
      const expected=result(g)
      assert.deepEqual([expected.phase,expected.life],[high?'shop':'won',life])
      const {bellFlank,interrupts,tolls}=expected.tacticsReport
      assert.deepEqual([interrupts,tolls,bellFlank.ids.length],[1,2,2])
      assert.deepEqual(expected.lifeEvents.filter(e=>e.kind==='bell-summon').map(e=>e.unitId),bellFlank.ids)
      const losses=expected.lifeEvents.filter(e=>e.kind==='loss')
      if(high){
        const wings=expected.tacticsReport.wings
        assert.equal(wings.length,2)
        assert.deepEqual(losses.map(e=>[e.unitId,e.unitType,e.source,e.amount]),wings.map(id=>[id,'bat','breach',1]))
        assert(!losses.some(e=>bellFlank.ids.includes(e.unitId)))
      }else{
        assert.deepEqual(losses.map(e=>[e.unitId,e.source,e.amount]),breaches?[[bellFlank.ids[0],'breach',1]]:[])
      }

      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      assert.deepEqual((await saved()).tacticsReport.bellFlank,opened)
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      // Capture the actual two summoned raiders, before they enter melee.
      const until=waveInfo(g).duration-14
      for(let i=0;i<400 && Number(await text('.battle-timer b'))>until;i++)await pause(60)
      await button('.field-controls','暂停')
      const mid=await saved()
      assert(mid.waveTime>=14-1e-8 && E.restoreGame(mid))
      const raiders=mid.enemies.filter(u=>u.summonedBy==='bellkeeper').map(u=>[u.id,u.type,u.x,u.y])
      assert.deepEqual(raiders.map(([id,type])=>[id,type]),bellFlank.ids.map(id=>[id,'raider']))
      const lanes=raiders.map(u=>u[3])
      if(route==='flank')assert.deepEqual(lanes,[152,348])
      else assert(lanes.every(y=>y>152 && y<348))
      await shot(tag+'-battle')
      await button('.field-controls','继续')
      for(let i=0;i<900 && await run('!!document.querySelector(".field-controls")');i++)await pause(100)
      const root=high?'.wave-victory':'.result-modal'
      await wait('!!document.querySelector("'+root+'")')
      const actual=result(await saved())
      assert.deepEqual(actual,expected)
      await click(root+' .field-report>summary')
      const line=root+' [data-bell-result="'+route+'"]'
      await visible(line)
      const recap=await text(line)
      if(high){
        assert.match(recap,/单手 328 分.*正面/)
        const wings=root+' [data-wing-result]'
        await visible(wings)
        assert.match(await text(wings),/上翼、下翼突破 · 损失 2 生命/)
      }else{
        assert.match(recap,route==='guard'?/铁卫列盾.*正面/:/侧翼/)
      }
      assert(recap.includes('来援 2 · 击退 '+(2-breaches)+' · 突破 '+breaches+' · 损失 '+breaches+' 生命'),recap)
      await shot(tag+'-report')
      results.push({tag,target,route,cue,trainee,raiders,recap,actual})
      console.log(width,tag,actual.phase,actual.life,actual.seconds.toFixed(2),actual.rng,recap)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
