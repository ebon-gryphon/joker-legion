import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {BUILD_ROUTES,runBuildStrategy} from './verify-builds.mjs'
import {assignRouteRecruit} from './assign-route-recruit.mjs'
import {withBrowser} from './ui-browser.mjs'

const root=new URL('../output/order-branches/',import.meta.url)
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
let start
runBuildStrategy({...BUILD_ROUTES[0],runId:'order-branches-seed-4'},{fixtures:false,onBattleEnd:g=>{
  if(g.wave===4)start=E.snapshotGame(g)
}})
assert.equal(start.phase,'shop')
assert.equal(start.handLevels.high,1)
const results=[]
for(const [width,height] of [[1366,900],[1920,1080]]){
  const folder=new URL(width+'x'+height+'/',root)
  await mkdir(folder,{recursive:true})
  await withBrowser(folder,async({send,run,state,wait,click,shot,pause,errors})=>{
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const init=await send('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(start))+')'})
    await send('Page.navigate',{url})
    const resume=()=>click('.deal-resume')
    await resume();await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    async function rewards(){
      await click('.wave-victory>button')
      await click('.reward-card:not([data-reward="order-notes"]):enabled');await wait('!!document.querySelector(".field-market")')
    }
    async function openStudy(){
      await click('[data-market-study]')
      await wait('!!document.querySelector(".war-college select")')
      await run(`(()=>{const select=document.querySelector('.war-college select');select.value='high';select.dispatchEvent(new Event('change',{bubbles:true}))})()`)
    }
    async function layout(selector){
      const issues=await run(`(()=>{const issues=[];
        for(const e of document.querySelectorAll(${JSON.stringify(selector)})){
          const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          if(!r.height || r.left<0 || r.right>innerWidth+1 || r.top<0 || r.bottom>innerHeight+1 ||
             e.scrollWidth>e.clientWidth+1 || !e.contains(hit))issues.push(e.textContent.slice(0,45))
        }
        return {issues,overflow:document.documentElement.scrollWidth>innerWidth}
      })()`)
      assert.deepEqual(issues,{issues:[],overflow:false},width+' '+selector)
    }
    await rewards();await openStudy()
    const purse=await state('g.gold'),rng=await state('g.rng')
    await wait('!!document.querySelector("[data-study-fit]")')
    await layout('[data-study-fit]')
    assert.match(await run('document.querySelector("[data-study-fit]").innerText'),/高牌 16 → 52 · 达精良/)
    await layout('[data-book-branch],[data-confirm-study]')
    await click('[data-book-branch=hold]');await click('.war-college .key-link[type=button]')
    assert.equal(await state('g.gold'),purse);assert.equal(await state('g.trainedHere'),false)
    await click('[data-book-branch=hold]');await layout('[data-book-branch],[data-confirm-study]')
    await shot('01-study');await click('[data-confirm-study]')
    assert.deepEqual(await state('[g.handLevels.high,g.handBranches.high,g.gold,g.rng]'),[2,'hold',purse-5,rng])
    assert.equal(await run('!!document.querySelector("[data-study-fit]")'),false)
    await send('Page.reload');await resume()
    assert.deepEqual(await state('[g.handLevels.high,g.handBranches.high,g.trainedHere]'),[2,'hold',true])
    await click('.field-advance');await click('.playing-card')
    await click('.score-detail-toggle')
    await wait('document.querySelector("[data-score-branch]")?.innerText.includes("10")')
    await layout('[data-score-branch]')
    assert.ok(await run("document.querySelector('.hand-cards').getBoundingClientRect().bottom<=document.querySelector('.score-details').getBoundingClientRect().top"))
    await shot('02-preview')
    await click('.score-detail-toggle');await click('.deploy-button');await assignRouteRecruit(run,click)
    const applied=await state('g.combatLedger.bookEvents.at(-1)')
    assert.equal(applied.id,'hold');assert.equal(applied.shield,applied.targets.length*10);assert.ok(applied.shield>0)
    await click('.scene-close');await click('.field-advance')
    await wait('document.querySelector("button[aria-label*=倍速]")')
    if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
    await shot('03-battle')
    for(let i=0;i<650 && await state('g.phase')==='battle';i++)await pause(100)
    assert.equal(await state('g.phase'),'shop')
    await click('.wave-victory .field-report>summary');await click('.wave-victory .report-book>summary')
    assert.ok((await run('document.querySelector(".report-book").innerText')).includes('实际额外赋盾 '+applied.shield))
    await shot('04-report')
    await rewards();await openStudy()
    assert.equal(await run('document.querySelectorAll("[data-book-branch]").length'),0)
    const gold=await state('g.gold');await shot('05-upgrade');await click('[data-confirm-study]')
    await send('Page.reload');await resume()
    assert.deepEqual(await state('[g.wave,g.handLevels.high,g.handBranches.high,g.gold]'),[5,3,'hold',gold-5])
    assert.deepEqual(await state('g.lastCombatReport.bookEvents.at(-1)'),applied)
    assert.deepEqual(errors,[]);results.push({width,height,seed:4,startingWave:4,wave:5,branch:'hold',level:3,applied,errors})
    console.log(width,height,'Lv.2 → wave 5 battle/report → Lv.3 → reload')
  })
}
await writeFile(new URL('acceptance.json',root),JSON.stringify(results,null,2))
