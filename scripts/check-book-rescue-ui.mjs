import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {snapshotGame} from '../src/engine.js'
import {firstRescueCamp} from './rescue-route.mjs'
import {withBrowser} from './ui-browser.mjs'

const root=new URL('../output/book-rescue/',import.meta.url)
const checkpoint=snapshotGame(firstRescueCamp())
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const results=[]
for(const [width,height] of [[1366,900],[1920,1080]]){
  const folder=new URL(width+'x'+height+'/',root)
  await mkdir(folder,{recursive:true})
  await withBrowser(folder,async({send,run,state,lens,wait,click,shot,errors,pause})=>{
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const initial=await send('Page.addScriptToEvaluateOnNewDocument',{source:
      'localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'})
    await send('Page.navigate',{url})
    await click('.deal-resume')
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:initial.identifier})
    async function checkVisible(selector){
      const metrics=await run(`Array.from(document.querySelectorAll(${JSON.stringify(selector)}),e=>{
        const r=e.getBoundingClientRect()
        return r.width>0 && r.top>=0 && r.bottom<=innerHeight+1 && r.left>=0 && r.right<=innerWidth+1 &&
          e.scrollWidth<=e.clientWidth+1 && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })`)
      assert.ok(metrics.length && metrics.every(Boolean),'visible '+selector)
    }
    const rowExpr='g.combatLedger.bookEvents.find(r=>r.id==="rescue")'
    async function toggle(label){
      const selector=await run(`(()=>{const el=[...document.querySelectorAll('button.key-tab')].find(b=>b.innerText.trim()===${JSON.stringify(label)});if(!el)return null;el.dataset.qaRescue='pause';return '[data-qa-rescue=pause]'})()`)
      assert.ok(selector,label);await click(selector);await run('document.querySelector("[data-qa-rescue]")?.removeAttribute("data-qa-rescue")')
    }
    async function reloadAndCompare(){
      const facts='[g.phase,g.waveTime,g.rng,g.combatLedger.bookEvents,g.combatLedger.systems,g.stats.healed,g.stats.damage,g.allies.map(u=>[u.id,u.hp,u.shield])]'
      const before=await state(facts)
      await send('Page.reload');await click('.deal-resume')
      assert.deepEqual(await state(facts),before)
    }
    await click('.wave-victory>button');await click('[data-reward=supply]')
    await click('[data-market-study]')
    await wait('document.querySelector(".war-college select")?.value==="pair"')
    await click('[data-book-branch=rescue]');await checkVisible('[data-book-branch], [data-confirm-study]')
    await shot('01-study');await click('[data-confirm-study]')
    assert.equal(await state('g.handBranches.pair'),'rescue')
    await click('.scene-close')
    await click('.field-advance')
    assert.ok(await state('g.allies.every(u=>u.hp===u.maxHp)'))
    for(const face of ['♣7','♥7'])await click('.playing-card[title^="'+face+' "]')
    await click('.score-detail-toggle');await checkVisible('[data-score-branch]')
    const preview=await run('document.querySelector("[data-score-branch]").innerText')
    assert.match(preview,/签发救护令/);assert.match(preview,/50%/);assert.match(preview,/18/)
    assert.match(await run('document.querySelector(".score-details").innerText'),/护盾\s*\+29/)
    await shot('02-preview');await click('.score-detail-toggle');await click('.deploy-button')
    assert.equal(await state(rowExpr+'.rescueState'),'armed')
    assert.equal(await state(rowExpr+'.healed'),0)
    await reloadAndCompare()
    if(await run('!!document.querySelector(".scene-close")'))await click('.scene-close')
    await click('.field-advance')
    await wait(lens('g.phase==="battle" && g.waveTime>0.2'))
    await toggle('暂停');await reloadAndCompare();assert.equal(await state(rowExpr+'.rescueState'),'armed')
    await toggle('继续')
    await wait(lens(rowExpr+'.rescueState==="used"'))
    await toggle('暂停')
    const used=await state(rowExpr)
    assert.equal(used.healed,18);assert.ok(used.injury.hp<used.injury.maxHp/2)
    assert.ok(await state('g.enemies.some(e=>e.id==='+JSON.stringify(used.injury.source)+')'))
    assert.ok(await state('g.effects.some(e=>e.type==="heal" && e.text==="+18" && e.life>0)'))
    await shot('03-trigger')
    await reloadAndCompare();assert.deepEqual(await state(rowExpr),used)
    if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
    await toggle('继续')
    for(let i=0;i<350 && await state('g.phase')==='battle';i++)await pause(100)
    assert.equal(await state('g.phase'),'shop')
    await click('.wave-victory .field-report>summary');await click('.wave-victory .report-book>summary')
    const report=await run('document.querySelector(".report-book").innerText')
    assert.ok(report.includes(used.patientName) && report.includes('实际治疗 18') && report.includes('牌谱·救护'))
    await run('document.querySelector(".wave-victory .report-book p").scrollIntoView({block:"center",behavior:"instant"})')
    await checkVisible('.wave-victory .report-book p');await shot('04-report')
    const final=await state('g.lastCombatReport')
    assert.equal(final.systems.find(s=>s.id==='book-rescue').healed,18)
    await reloadAndCompare();assert.deepEqual(await state('g.lastCombatReport'),final)
    assert.deepEqual(errors,[])
    results.push({width,height,seed:1,wave:2,preview,used,report,life:await state('g.baseHp'),rng:await state('g.rng'),errors})
    console.log(width,height,report)
  })
}
await writeFile(new URL('acceptance.json',root),JSON.stringify(results,null,2))
