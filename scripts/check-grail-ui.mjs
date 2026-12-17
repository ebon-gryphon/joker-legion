// LEGION_TEST_URL=http://127.0.0.1:5199 node scripts/check-grail-ui.mjs
// Replay route C through preparation. The browser plays wave 11 without a
// rope, so all observed conversions are independent of the active trick.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {storageKey} from '../src/expeditionStorage.js'
import {waveInfo} from '../src/endless.js'
import {BUILD_ROUTES,runBuildStrategy,replayBuild} from './verify-builds.mjs'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const root=new URL('../output/grail/',import.meta.url)
const route=BUILD_ROUTES.find(r=>r.id==='c')
let ready
replayBuild(runBuildStrategy(route,{fixtures:false}),{onAction({action,before}){
  if(action.type==='battle-start' && action.wave===11)ready=before
}})
assert.deepEqual([ready.seed,ready.doctrine,ready.phase,ready.trickUsed],['3','escape','ready',false])
const grail=e=>e.id==='heart-engine' && e.quantity>0
const pulse=e=>grail(e) && e.triggered && e.phase==='battle'
const living=g=>g.enemies.filter(u=>u.hp>0).map(u=>u.id)
const facts=g=>[g.phase,g.waveTime,g.rng,g.stats,g.healedCharge,g.combatLedger.itemEvents,living(g)]

// For a witness, require four or more of the SAME living enemies immediately
// before and after the tick, not the encounter's advertised starting count.
function uninterrupted(start){
  const g=E.restoreGame(start)
  assert.equal(g.waveTime,0)
  let witness
  while(g.phase==='battle'){
    const before=living(g),cursor=g.combatLedger.itemEvents.length
    E.tick(g,E.STEP)
    if(witness)continue
    const still=living(g).filter(id=>before.includes(id))
    const event=g.combatLedger.itemEvents.slice(cursor).find(e=>pulse(e) && e.targetIds.length===3 &&
      e.effects.damage>0 && e.targetIds.every(id=>still.includes(id)))
    if(event && still.length>=4)witness={event,still}
  }
  assert.equal(g.phase,'shop')
  assert(witness,'three genuine targets with more enemies alive')
  return {g,witness}
}

async function review(width,height){
  const dir=new URL(width+'x'+height+'/',root)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,button,shot,pause,errors})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run('JSON.parse(localStorage.getItem("'+storageKey+'"))')
    const speed=async()=>{
      const first='.field-controls button:first-child'
      if(await run('!!document.querySelector("'+first+'[aria-label*=当前1倍速]")'))await click(first)
      await wait('!!document.querySelector("'+first+'[aria-label*=当前2倍速]")')
    }
    const init=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      'localStorage.setItem("'+storageKey+'",'+JSON.stringify(JSON.stringify(ready))+')'})
    await send('Page.navigate',{url})
    await click('.deal-resume')
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    await waitForField(wait)
    assert.equal((await saved()).rng,ready.rng)
    // Read the game's own deployment save in the click task. A subsequent
    // screenshot or CDP round trip can already be past the next autosave.
    await run('document.querySelector(".field-advance").addEventListener("click",()=>{window.grailStart=localStorage.getItem("'+storageKey+'")},{once:true})')
    await click('.field-advance')
    await wait('!!document.querySelector(".field-controls")')
    const start=await run('JSON.parse(window.grailStart)')
    assert.equal(start.phase,'battle')
    const {g:expected,witness}=uninterrupted(start)
    await speed()
    const until=waveInfo(start).duration-Math.ceil(witness.event.at)
    for(let i=0;i<400 && await run('Number(document.querySelector(".battle-timer b").innerText)>'+until);i++)await pause(50)
    await button('.field-controls','暂停')
    const mid=await saved(),active=living(mid)
    assert.equal(mid.phase,'battle')
    assert(E.restoreGame(mid))
    assert.deepEqual(mid.combatLedger.itemEvents[witness.event.index],witness.event)
    assert(active.length>3)
    assert.equal(Number(await run('document.querySelector(".enemy-tag b").innerText')),active.length)
    await shot('grail-pause')
    const origin=await run('performance.timeOrigin')
    await send('Page.reload')
    await wait('performance.timeOrigin!=='+origin+' && !!document.querySelector(".deal-resume")')
    await click('.deal-resume')
    await waitForField(wait)
    assert.deepEqual(facts(await saved()),facts(mid),'pause and resume cannot replay a pulse')
    await speed()
    await button('.field-controls','继续')
    for(let i=0;i<400 && await run('!!document.querySelector(".field-controls")');i++)await pause(100)
    await wait('!!document.querySelector(".wave-victory")')
    const end=await saved(),report=end.lastCombatReport
    assert.equal(end.phase,'shop')
    assert.equal(end.trickUsed,false)
    assert.equal(end.rng,expected.rng)
    assert.deepEqual(report,expected.lastCombatReport,'uninterrupted report including every target and damage event')
    const events=report.itemEvents.filter(grail),pulses=events.filter(pulse)
    assert(pulses.length>mid.combatLedger.itemEvents.filter(pulse).length)
    for(const e of pulses){
      assert.equal(e.effects.targets,e.targetIds.length)
      assert.equal(new Set(e.targetIds).size,e.targetIds.length)
      assert(e.targetIds.length<=3)
    }
    const damage=pulses.reduce((n,e)=>n+e.effects.damage,0)
    assert(Math.abs(damage-report.systems.find(s=>s.id==='heart-engine').damage)<1e-8)
    const group='.wave-victory [data-item-history=heart-engine]'
    const first=events.findIndex(e=>e.index===witness.event.index)
    const row=group+' li:nth-child('+(first+1)+')'
    async function show(selector){
      const el='document.querySelector('+JSON.stringify(selector)+')'
      await run(el+'.scrollIntoView({block:"center",behavior:"instant"})')
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      assert(await run('(()=>{const el='+el+',r=el.getBoundingClientRect();return r.height>0 && r.top>=0 && r.bottom<=innerHeight && el.scrollWidth<=el.clientWidth+1 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()'),selector)
      return run(el+'.innerText')
    }
    await click('.wave-victory .field-report>summary')
    await click('.wave-victory .report-item-events>summary')
    const summary=await show(group)
    assert(summary.includes('荆棘圣杯') && summary.includes('触发 '+pulses.length+' 次') &&
      summary.includes('实际伤害 '+Number(damage.toFixed(1))),summary)
    await shot('grail-report')
    await click(group+' summary')
    const detail=await show(row)
    assert(detail.includes(witness.event.reason) && detail.includes('实际目标 3'),detail)
    assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    await shot('grail-targets')
    assert.deepEqual(errors,[])
    const result={width,height,seed:end.seed,wave:end.wave,pausedAt:mid.waveTime,active,witness,
      summary,detail,damage,pulses,rng:end.rng,errors}
    await writeFile(new URL('checks.json',dir),JSON.stringify(result,null,2)+'\n')
    console.log(width,height,summary,detail,'RNG',end.rng)
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
