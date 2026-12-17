// Earn checkpoints in the real simulation and replay each decision in Chrome.
// The only storage injection is a complete restore before a scenario.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import {wingDecisionCheckpoint} from './wing-decision-route.mjs'
import {lureCheckpoint} from './lure-route.mjs'
import {sleeveCheckpoint} from './sleeve-route.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5321'
const slot='joker.legion.demo.v1'
const sleeve=sleeveCheckpoint(),bell=lureCheckpoint(),voice=wingDecisionCheckpoint()
const receipt=game=>{
  const r=game.lastCombatReport
  return {wave:game.wave,life:game.baseHp,rng:game.rng,energyLeft:r.energyLeft,score:r.orders.at(-1)?.score,
    seconds:game.waveTime,tactics:r.tacticsReport,lure:r.lureResult,totals:r.totals,
    losses:r.lifeEvents.filter(e=>e.kind==='loss').map(e=>[e.unitId,e.source,e.amount])}
}
const speeds='button[aria-label*=当前1倍速]'
const market='.field-market',action='.field-advance',toggle='.trick-toggle'
async function check(width,height){
  const dir=new URL('../output/mvp111-core/'+(url.startsWith('file:')?'offline':'decisions')+'/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({run,send,click,shot,wait,errors,pause})=>{
    const results={}
    await send('Page.enable')
    await send('Runtime.enable')
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run('JSON.parse(localStorage.getItem("'+slot+'"))')
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+')?.innerText')
    const card=face=>'.hand-cards button[title^="'+face+' "]'
    async function visible(...selectors){
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      for(const s of selectors){
        const metrics=await run(`Array.from(document.querySelectorAll(${JSON.stringify(s)}),e=>{
          const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
          return {ok:r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
            e.scrollWidth<=e.clientWidth+1&&e.contains(h),text:e.innerText,rect:r.toJSON(),hit:h?.className}
        })`)
        assert(metrics.length&&metrics.every(r=>r.ok),s+' '+JSON.stringify(metrics.filter(r=>!r.ok)))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(snapshot){
      const origin=await run('performance.timeOrigin')
      if(snapshot){
        assert(E.restoreGame(snapshot))
        const source='localStorage.clear();localStorage.setItem("'+slot+'",'+JSON.stringify(JSON.stringify(snapshot))+')'
        const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
        await send('Page.navigate',{url})
        await wait('performance.timeOrigin!=='+origin+' && !!document.querySelector(".deal-resume")')
        await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      }else{
        const before=await saved()
        assert(E.restoreGame(before),'存档写入后必须可读')
        await send('Page.reload')
        await wait('performance.timeOrigin!=='+origin+' && !!document.querySelector(".joker-table")')
        const after=await saved()
        assert(after && E.restoreGame(after),'刷新后存档缺失或无效 '+width+' '+before.phase+' '+before.wave)
        assert.deepEqual([after.rng,after.wave,after.keptCardId,after.trickUsed],[before.rng,before.wave,before.keptCardId,before.trickUsed])
        await wait('!!document.querySelector(".deal-resume")')
      }
      await click('.deal-resume')
      await waitForField(wait)
      const g=E.restoreGame(await saved())
      assert(g)
      return g
    }
    async function fight(tag,already=false){
      if(!already)await click(action)
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector('+JSON.stringify(speeds)+')'))await click(speeds)
      if(already)await click('.field-advance')
      const replay=E.restoreGame(await saved())
      assert.equal(replay.phase,'battle')
      while(replay.phase==='battle')E.tick(replay,.25)
      assert.equal(replay.phase,'shop')
      for(let i=0;i<600&&!(await run('!!document.querySelector(".wave-victory")'));i++)await pause(80)
      const end=await saved()
      assert.equal(end.phase,'shop')
      assert.deepEqual(receipt(end),receipt(replay))
      assert(E.restoreGame(end))
      results[tag]=receipt(end)
      console.log(width,tag,end.baseHp,end.rng,end.waveTime)
      return end
    }
    for(const buy of [false,true]){
      const tag=buy?'sleeve-ink':'sleeve-skip'
      await resume(sleeve)
      await click('.wave-victory>button')
      await click('[data-reward=army-attack]')
      await visible(market,toggle,action)
      const initial=await saved()
      await click(toggle)
      await click(card('♦K'))
      await click(card('♥7'))
      await visible('[data-sleeve-plan]','[data-sleeve-keep]','[data-sleeve=candidate]',toggle,action,'.purchase-button')
      assert.match(await text('[data-sleeve-plan]'),/♥7.*同点 3.*同花色 12.*48/s)
      assert.match(await text('[data-market-fit=pair-ink]'),/48 → 54.*精良/)
      assert.match(await text('[data-market-fit=black-wax]'),/48 → 48–50/)
      if(buy)await shot('01-sleeve-trial')
      await click(toggle)
      assert.deepEqual(await saved(),initial)
      assert(await run('!document.querySelector("[data-sleeve-plan]")'))
      await click(toggle)
      await click(card('♥7'))
      await click('[data-sleeve-keep]')
      const kept=(await saved()).keptCardId
      assert.equal(kept,initial.hand.find(c=>c.suit+c.rank==='♥7').id)
      if(buy)await click('.purchase-button[aria-label^=购买孪生墨水]')
      const reloaded=await resume()
      assert.equal(reloaded.keptCardId,kept)
      assert.equal(reloaded.rng,initial.rng)
      assert.equal(reloaded.crystals,initial.crystals-(buy?5:0))
      await visible('[data-sleeve=kept]','[data-sleeve-plan]',action)
      if(buy)await shot('02-sleeve-locked')
      await click(action)
      await wait('!!document.querySelector(".hand-section")')
      assert.equal((await saved()).hand[0].id,kept)
      for(const f of ['♥7','♦7'])await click(card(f))
      await visible('.score-total','.deploy-button',card('♥7'),card('♦7'))
      assert.equal(await text('.score-total b'),buy?'54':'48')
      await shot('03-'+tag)
      await click('.deploy-button')
      await click('[data-placement=training]')
      const recruit=await saved()
      await click('[data-recipient="'+recruit.allies[0].id+'"]')
      await click('.new-recruit .key-command')
      const ready=await saved()
      assert.equal(ready.lastDeploy.captainGrade,buy?1:0)
      const end=await fight(tag)
      assert.equal(end.lastCombatReport.orders[0].score,buy?54:48)
    }
    for(const recall of [false,true]){
      const tag=recall?'bell-recall':'bell-control'
      await resume(bell.snapshot)
      if(recall){
        await visible('[data-recall-hint]',toggle)
        await click(toggle)
        const target='[data-recall="'+bell.enemyId+'"]'
        await visible(target,'.unit-picker select',toggle)
        await shot('04-bell-target')
        await click(target)
        const marked=await resume()
        assert.equal(marked.tacticsReport.lure.unitId,bell.enemyId)
        assert.equal(marked.rng,bell.snapshot.rng)
        assert(await run('document.querySelector(".trick-toggle").disabled'))
      }
      const end=await fight(tag,true)
      assert.equal(end.baseHp,recall?3:2)
      assert.equal(end.lastCombatReport.lifeEvents.some(e=>e.kind==='loss'&&e.unitId===bell.enemyId),!recall)
      await click('.wave-victory .field-report>summary')
      await visible('[data-wing-result]')
      if(recall){
        await visible('[data-lure-result=killed]')
        assert.match(await text('[data-lure-result]'),/越线回引.*夜翼.*已被击退/s)
      }
      await shot('05-'+tag)
    }
    for(const echo of [false,true]){
      const tag=echo?'voice-echo':'voice-control'
      await resume(voice)
      if(echo){
        await click('[data-tool=brief]')
        await wait('!!document.querySelector("[data-wing-plan]")')
        await run('document.querySelector("[data-wing-plan]").scrollIntoView({block:"nearest"})')
        await visible('[data-wing-plan]',action)
        await shot('06-voice-warning')
        await click('[data-tool=orders]')
      }
      for(const f of ['♥9','♦9'])await click(card(f))
      await click('[data-regiment=healer]')
      await visible('[data-bell-plan=flank]','.deploy-button',toggle)
      if(echo){
        await click(toggle)
        await run('(()=>{const s=document.querySelector("select[aria-label=复令的副队]");s.value="knight";s.dispatchEvent(new Event("change",{bubbles:true}))})()')
        await visible('[data-bell-plan=guard]','.trick-controls button')
        assert.match(await text('.trick-controls'),/14/)
        await shot('07-voice-preview')
        await click('.trick-controls button')
      } else await click('.deploy-button')
      await click('[data-placement=training]')
      await click('[data-recipient=ally-54]')
      await click('.new-recruit .key-command')
      const ready=await saved()
      assert.equal(ready.energy,5)
      assert.deepEqual(ready.allies.map(u=>u.shield),echo?[62,62,62,28,28]:[48,48,48,28,28])
      const end=await fight(tag)
      assert.equal(end.baseHp,echo?8:6)
      assert.equal(end.rng,3120382152)
      await click('.wave-victory .field-report>summary')
      await visible('[data-wing-result]','[data-bell-result]')
      assert.match(await text('[data-wing-result]'),echo?/末手列盾/:/失.*2/)
      await shot('08-'+tag)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('results.json',dir),JSON.stringify({results,errors},null,2)+'\n')
  })
}
await Promise.all([check(1366,900),check(1920,1080)])
