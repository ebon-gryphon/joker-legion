// Real first-wave runs. Use only the cover, game controls and save/resume.
// Each route gets a separate temporary Chrome profile (including tutorial state).
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'

const root=new URL('../output/mvp11/',import.meta.url)
const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5291'
const report='.wave-victory .field-report'
const echoes='g.combatLedger.itemEvents.filter(e=>e.id==="red-echo")'
const dimensions=[[1366,900],[1920,1080]]

async function route(width,height,hands) {
  const bell=hands===1, actor=bell?'bell':'ghost', seed=bell?'1':'43'
  const folder=new URL(width+'x'+height+'/',root)
  await mkdir(folder,{recursive:true})
  let result
  await withBrowser(folder,async({send,run,state,lens,wait,click,button,shot,errors,pause})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    await send('Page.navigate',{url})
    await click('.cover-start')
    await click('[data-actor="'+actor+'"]')
    await click('.deal-seed input')
    await send('Input.insertText',{text:seed})
    await click('.intro-start')
    await wait('!!document.querySelector(".tutorial-coach")')
    await button('.tutorial-coach','结束引导')
    assert.deepEqual(await state('[g.seed,g.doctrine,g.mode,g.difficulty,g.wave,g.gold,g.onboarding.lessons.off]'),
      [seed,bell?'scarlet':'iron','standard','standard',1,8,true])

    async function reload() {
      const facts='[g.runId,g.wave,g.phase,g.waveTime,g.rng,g.gold,g.baseHp,g.stats,g.convoyTaken,g.allies.map(u=>[u.id,u.hp,u.shield]),g.combatLedger.itemEvents,g.lastCombatReport]'
      const before=await state(facts)
      await send('Page.reload')
      await click('.deal-resume')
      assert.deepEqual(await state(facts),before)
    }

    async function capture(selector,name) {
      const sel=JSON.stringify(selector)
      await wait('!!document.querySelector('+sel+')?.getClientRects().length')
      await run('document.querySelector('+sel+').scrollIntoView({block:"center",behavior:"instant"})')
      await run('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
      const checked=await run('(()=>{const e=document.querySelector('+sel+'),r=e.getBoundingClientRect();return {text:e.innerText,visible:r.top>=0 && r.bottom<=innerHeight+1 && r.left>=0 && r.right<=innerWidth+1 && e.scrollWidth<=e.clientWidth+1 && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}})()')
      assert.ok(checked.visible,'in viewport and uncovered '+selector)
      await shot(name)
      return checked.text
    }

    const scores=[]
    for (let i=0;i<hands;i++) {
      if(bell) {
        await click('.playing-card[title^="♥2 "]')
        await click('.score-detail-toggle')
        const preview=await capture('[data-score-item="red-echo"]','echo-preview')
        assert.match(preview,/红心回响/)
        assert.match(preview,/本波可留 1 次/)
        await click('.score-detail-toggle')
      } else {
        for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:'h',code:'KeyH',windowsVirtualKeyCode:72})
      }
      await click('.deploy-button')
      assert.equal(await state('g.stats.deploys'),i+1)
      scores.push(await state('g.lastDeploy.score'))
    }
    if (bell) {
      const events=await state(echoes)
      assert.equal(events.length,1)
      assert.deepEqual([events[0].phase,events[0].effects.healed,events[0].effects.queued,events[0].effective],['ready',0,1,false])
      assert.ok(await state('g.allies.length===1 && g.allies[0].hp===g.allies[0].maxHp'))
      await reload()
    } else {
      assert.deepEqual(scores,[220,324,280].slice(0,hands))
      assert.equal(await state('g.preparedScore'),324)
    }
    await click('.field-advance')
    await wait(lens('g.phase==="battle" && g.waveTime>0'))
    if(bell) {
      await wait(lens(echoes+'.length===2'))
      await button('.field-controls','暂停')
      const [ready,heal]=await state(echoes)
      assert.deepEqual([heal.phase,heal.effective,heal.orderId,heal.targetIds],['battle',true,ready.orderId,[await state('g.allies[0].id')]])
      assert.equal(heal.at.toFixed(1),'5.1')
      assert.equal(heal.effects.healed.toFixed(1),'15.2')
      assert.ok(await state('g.effects.some(e=>e.type==="heal" && e.life>0)'))
      await shot('echo-injury')
      await reload()
      await button('.field-controls','继续')
    } else {
      await wait(lens('g.waveTime>=5.5'))
      assert.deepEqual(await state('[g.phase,g.gold,g.convoyTaken]'),['battle',8,null])
      if(hands===2) {
        await wait(lens('g.convoyTaken==="payroll"'))
        assert.deepEqual(await state('[g.phase,g.gold]'),['battle',15])
        await shot('convoy-2-intercept')
      }
    }

    for(let i=0;i<500 && await state('g.phase')==='battle';i++)await pause(80)
    assert.equal(await state('g.phase'),'shop')
    const final=await state('g.lastCombatReport')
    const elapsed=Number(final.battleDuration.toFixed(2))
    const gold=await state('g.gold')
    const evidence={width,height,seed,actor,hands,scores,elapsed,gold,life:await state('g.baseHp'),rng:await state('g.rng'),errors}
    await click(report+'>summary')
    if (bell) {
      const events=final.itemEvents.filter(e=>e.id==='red-echo')
      assert.equal(events.length,2)
      assert.deepEqual(events,await state(echoes))
      assert.equal(final.systems.find(s=>s.id==='red-echo').healed,events[1].effects.healed)
      assert.equal(final.totals.healed,events[1].effects.healed)
      const group=report+' [data-item-history="red-echo"]'
      await click(report+' .report-item-events>summary')
      await click(group+' .report-item-timeline>summary')
      const text=await capture(group,'echo-report')
      assert.match(text,/触发 1 次 · 产生收益 1 次/)
      assert.match(text,/留存 1 次/)
      assert.match(text,/友军有效治疗 15\.2/)
      Object.assign(evidence,{events,text})
    } else {
      const receipt=final.tacticsReport.convoy
      assert.deepEqual(receipt,{id:'payroll',name:'军饷重车',gold:7,early:hands===3})
      assert.equal(elapsed,hands===2?10.2:6.83)
      assert.deepEqual([gold,await state('g.stats.goldEarned'),final.economy.gold.total,final.economy.gold.balance],[25,17,10,25])
      assert.equal(await run('document.querySelector(".gold-resource strong").innerText'),'25')
      const text=await capture(report+' [data-income-source=convoy]','convoy-'+hands+'-report')
      assert.match(text,/军饷重车.*\+7 金币/)
      assert.ok(text.includes(hands===2?'战中截获':'提前清场补发'))
      Object.assign(evidence,{receipt,text})
    }
    await reload()
    assert.deepEqual(errors,[])
    result=evidence
    console.log(width,height,actor,hands,elapsed,'seconds',gold,'gold','reload OK')
  })
  return result
}

const runs=await Promise.allSettled(dimensions.map(async([width,height])=>{
  const rows=[]
  for (const hands of [2,3,1]) rows.push(await route(width,height,hands))
  return rows
}))
for(const run of runs)if(run.status==='rejected')throw run.reason
await writeFile(new URL('convoy-echo.json',root),JSON.stringify(runs.flatMap(row=>row.value),null,2)+'\n')
