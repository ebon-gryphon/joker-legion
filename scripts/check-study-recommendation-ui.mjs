// Play through the four shops in the engine. Click the normal hint at the
// fifth wave and compare the saved decision with manual actions in the engine.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {runBellRoute} from './measure-bell-flanks.mjs'
import {withBrowser} from './ui-browser.mjs'
import {waitForField} from './verify-ready-selection.mjs'
import * as E from '../src/engine.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5317'
const checkpoint=runBellRoute(43,'standard',{study:true},5)
const inspect=g=>({wave:g.wave,hands:g.handsLeft,gold:g.gold,energy:g.energy,rng:g.rng,order:g.orderTarget,
  selected:g.selected,roster:g.allies.map(u=>[u.id,u.jobId,u.level,u.trainingXp,u.atk,u.maxHp,u.talents]),
  reserves:g.reserves.length,orders:g.combatLedger.orders.map(o=>[o.key,o.target,o.score])})

async function review(width,height){
  const dir=new URL('../output/study-hint/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,shot,errors})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    const saved=()=>run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
    const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
    const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
    await send('Page.navigate',{url})
    await click('.deal-resume')
    await waitForField(wait)
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    const g=E.restoreGame(checkpoint)
    for(const id of E.recommendHand(g))assert(E.selectCard(g,id))
    await click('.suggest-button')
    await wait('!!document.querySelector("[data-growth-preview]")')
    const selected=await saved()
    assert.deepEqual(inspect(selected),inspect(g))
    assert.equal(selected.pendingRecruit,null)
    assert.equal(await run('document.querySelector(".score-total b").innerText'),'1200')
    const hint=await run('document.querySelector("[data-growth-preview]").innerText')
    assert.match(hint,/#54.*1 → 2 星/)
    for(const selector of ['[data-growth-preview]','.deploy-button','.field-advance','.score-total']){
      assert(await run(`(()=>{const e=document.querySelector('${selector}'),r=e.getBoundingClientRect()
        return r.top>=0 && r.bottom<=innerHeight && r.width>0 && e.scrollWidth<=e.clientWidth+1 &&
          e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`),selector)
    }
    await shot('43-w5-hint')
    assert(E.deploy(g))
    await click('.deploy-button')
    await wait('!!document.querySelector(".new-recruit")')
    assert.equal((await saved()).pendingRecruit.unit.grade,4)
    if(await run('!!document.querySelector("[data-change-leader]")'))await click('[data-change-leader]')
    await click('[data-recipient="ally-54"]')
    await wait('!!document.querySelector("[data-quick-fusion]")')
    await shot('43-w5-promotion')
    assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'quick-fusion','ally-54'))
    await click('[data-quick-fusion]')
    await wait('!document.querySelector(".new-recruit")')
    assert.deepEqual(inspect(await saved()),inspect(g))
    await send('Page.reload')
    await click('.deal-resume')
    await waitForField(wait)
    const resumed=inspect(await saved())
    assert.deepEqual(resumed,inspect(g))
    assert.deepEqual(resumed.roster[0].slice(0,4),['ally-54','cavalry',2,14])
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,hint,resumed,errors},null,2)+'\n')
    console.log(width,height,hint,resumed.roster[0].slice(0,6))
  })
}
for(const [w,h] of [[1366,900],[1920,1080]])await review(w,h)
