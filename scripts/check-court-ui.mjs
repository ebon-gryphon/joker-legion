// LEGION_TEST_URL may also point at a file: build. Only the earned pre-reward
// checkpoint is injected. The purchase, route, training and battle use the UI.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {faceOf} from '../src/gameState.js'
import {withBrowser} from './ui-browser.mjs'
import {waitForField,verifyInspection,verifySelection} from './verify-ready-selection.mjs'
import {courtCases,courtCheckpoint,courtOpening,courtTraining,courtReport,courtTrial} from './court-route.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5322'
const slot='joker.legion.demo.v1'
const toggle='[data-compare-hands]'
const option=id=>'[data-route="'+id+'"]'
const buy='.purchase-button[aria-label^=购买皇家密令]'
const advance='.field-advance'
const speeds='button[aria-label*=当前1倍速]'
const trials=[38,44].map(seed=>({seed,checkpoint:courtCheckpoint(seed),route:seed===38?'royal':'five'}))

async function check(width,height){
  const dir=new URL('../output/mvp112-core/'+(url.startsWith('file:')?'offline-court':'court')+'/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({run,send,click,shot,wait,errors,pause})=>{
    const results=[]
    await send('Page.enable')
    await send('Runtime.enable')
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run('JSON.parse(localStorage.getItem("'+slot+'"))')
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+')?.innerText')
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
    for(const {seed,checkpoint,route:alternate} of trials)for(const route of ['score',alternate]){
      const {wave,reward,recipient}=courtCases[seed]
      const tag=seed+'-w'+(wave+1)+'-'+route
      await resume(checkpoint)
      await click('.wave-victory>button')
      await click('[data-reward="'+reward+'"]')
      await visible('.field-market',buy,advance)
      const initial=await saved()
      if(route==='score')await shot(tag+'-market')
      await click(buy)
      const bought=await saved()
      assert.deepEqual([bought.rng,bought.crystals,bought.gold],[initial.rng,initial.crystals-10,initial.gold])
      assert.equal(bought.jokers.filter(j=>j.id==='royal-command').length,1)
      await click(advance)
      await wait('!!document.querySelector(".hand-section [data-compare-hands]")')
      await visible(toggle)
      const before=await saved(),opening=courtOpening(checkpoint)
      assert.deepEqual([before.wave,before.hand,before.rng,before.energy],[wave+1,opening.hand,opening.rng,opening.energy])
      await click(toggle)
      await visible(toggle,option('score'),option(alternate))
      const offer=await text(option(route))
      assert(offer.includes('60'),tag+' '+offer)
      if(route==='score'){
        await shot(tag+'-compare')
        await click('[data-route-mode]')
        await visible('[data-route=grow]','[data-route-mode]')
        await click('[data-route-mode]')
        await visible(option(alternate))
      }
      verifyInspection(before,await saved())
      await click(option(route))
      await wait('!document.querySelector("[data-route=score]")?.getClientRects().length')
      const pick=await saved()
      verifySelection(before,pick,pick.orderTarget,tag)
      const faces=pick.selected.map(id=>faceOf(pick.hand.find(c=>c.id===id)))
      const expected=courtTrial(seed,route,checkpoint,faces)
      const restored=await resume()
      assert.deepEqual([restored.selected,restored.orderTarget,restored.rng,restored.energy,restored.jokers],
        [pick.selected,pick.orderTarget,pick.rng,pick.energy,pick.jokers])
      if(restored.orderTarget!=='knight')await click('[data-regiment=knight]')
      await visible('.deploy-button','.score-total','[data-regiment=knight][aria-pressed=true]')
      assert.equal(await text('.score-total b'),'60')
      assert.equal(await run('document.querySelectorAll(".playing-card [data-assist]").length'),faces.length-2)
      await shot(tag+'-preview')
      await click('.deploy-button')
      await click('[data-placement=training]')
      assert.equal((await saved()).pendingRecruit.unit.level,expected.training.level)
      await click('[data-recipient="'+recipient+'"]')
      await visible('.new-recruit .key-command')
      await shot(tag+'-training')
      await click('.new-recruit .key-command')
      await wait('!document.querySelector(".new-recruit")')
      await visible(advance)
      const training=courtTraining(await saved())
      assert.deepEqual(training,expected.training)
      await click(advance)
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector('+JSON.stringify(speeds)+')'))await click(speeds)
      await pause(1200)
      await shot(tag+'-battle')
      for(let i=0;i<600 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      await wait('!!document.querySelector(".wave-victory")')
      const end=await saved(),report=courtReport(end)
      assert(E.restoreGame(end))
      assert.deepEqual(report,expected.report)
      await click('.wave-victory .field-report>summary')
      await visible('.wave-victory .report-formation')
      assert.match(await text('.wave-victory .order-report'),/对子.*铁卫.*消耗 3 军令/s)
      const line='.wave-victory [data-escort-report]'
      const escort=await text(line)
      if(route!=='score'){
        await visible(line)
        assert.match(escort,/皇家密令/)
      }
      await shot(tag+'-report')
      const {seconds,life,rng,shield,energyLeft,totals}=report
      results.push({seed,wave:wave+1,route,faces,offer,escort,training,seconds,life,rng,shield,energyLeft,totals})
      console.log(width,tag,faces.join(' '),training.xpGain,shield,totals.deaths,seconds.toFixed(2),life,rng)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('results.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}

await Promise.all([check(1366,900),check(1920,1080)])
