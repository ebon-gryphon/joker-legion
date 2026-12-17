// One legal wave-eight checkpoint, two orders. Only the initial save is
// supplied to Chrome. The clock, stop, attacks, payout and report are live.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {SILENT_BOUNTY} from '../src/tactics.js'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
const save=tacticsCheckpoint(5,'standard','focus',8)
const bells=g=>g.enemies.filter(u=>u.type==='bellkeeper').map(({id,hp,bellTimer})=>({id,hp,bellTimer}))
const summary=g=>({phase:g.phase,rng:g.rng,gold:g.gold,life:g.baseHp,seconds:g.waveTime,
  army:g.lastCombatReport.totals,enemies:g.lastCombatReport.enemyForce,tactics:g.lastCombatReport.tacticsReport,
  bounty:g.tacticsReport.bounty,payout:g.lastCombatReport.economy.gold})

async function review(width,height) {
  const dir=new URL('../output/bell-order/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,shot,errors,pause})=>{
    const results=[]
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    const saved=()=>run('JSON.parse(localStorage.getItem("joker.legion.demo.v1"))')
    async function visible(selector) {
      const result=await run(`(()=>{
        const el=document.querySelector(${JSON.stringify(selector)}),r=el?.getBoundingClientRect()
        return r && r.top>=0 && r.left>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
          el.scrollWidth<=el.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth &&
          el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) && el.innerText
      })()`)
      assert(result,'Clipped or covered: '+selector)
      return result
    }
    async function resume() {
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
    }
    for(const choice of ['bellkeeper','auto']){
      const tagged=choice==='bellkeeper'
      const tag='5-w8-'+choice
      const g=E.restoreGame(save)
      assert(g.bellReady)
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(save))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      assert.match(await visible('.bell-readiness'),/鸣钟使 ×2.*已备止钟/)
      await click('.formation-shortcut')
      await click('.formation-list .hunt')
      assert(E.setFormation(g,'hunt'))
      await click('[data-priority=bellkeeper]')
      assert(E.setHuntPriority(g,'bellkeeper'))
      assert.match(await visible('.hunt-plan .formation-rule'),/止钟后.*射程内.*鸣钟/)
      if(!tagged){
        await click('[data-priority=auto]')
        assert(E.setHuntPriority(g,null))
      }
      await visible('[data-priority='+choice+'][aria-pressed=true]')
      await visible('.field-advance')
      const before=await saved()
      assert.deepEqual([before.formation,before.rng,before.gold,before.energy,before.tacticsReport],
        [g.formation,save.rng,save.gold,save.energy,g.tacticsReport])
      await shot(tag+'-brief')
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      // Pause on the first autosave after the stop. Use the actual browser
      // step for replay, rather than assuming a fixed wall-clock frame rate.
      for(let i=0;i<500 && (await saved()).waveTime<7.6;i++)await pause(75)
      await click('.field-controls button:last-child')
      const middle=await saved()
      assert.equal(middle.phase,'battle')
      assert.equal(middle.tacticsReport.interrupts,1)
      while(g.phase==='battle' && g.waveTime+1e-8<middle.waveTime)E.tick(g,E.STEP)
      assert.deepEqual([middle.rng,bells(middle),middle.tacticsReport],[g.rng,bells(g),g.tacticsReport])
      if(tagged) {
        assert.match(await visible('[data-current-priority]'),/追击鸣钟使/)
        assert(middle.tacticsReport.focus.strikes>0)
      }
      await shot(tag+'-battle')
      const origin=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+origin+' && !!document.querySelector(".joker-table")')
      await resume()
      const resumed=await saved()
      assert.deepEqual([resumed.waveTime,resumed.rng,bells(resumed),resumed.tacticsReport],
        [middle.waveTime,middle.rng,bells(middle),middle.tacticsReport])
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      await click('.field-controls button:last-child')
      while(g.phase==='battle')E.tick(g,.25)
      for(let i=0;i<500 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      const actual=summary(await saved())
      assert.deepEqual(actual,summary(g))
      assert.deepEqual([actual.phase,actual.tactics.interrupts,actual.tactics.tolls,actual.enemies.summoned,actual.bounty],
        ['shop',1,tagged?0:1,tagged?0:1,tagged?SILENT_BOUNTY:0])
      assert.deepEqual([actual.payout.bounty,actual.payout.balance,actual.gold-save.gold],
        [actual.bounty,tagged?107:104,actual.payout.total])
      await click('.wave-victory .field-report>summary')
      assert((await visible('.wave-victory .report-overview')).includes('鸣钟召来 '+actual.enemies.summoned))
      const line='.wave-victory [data-priority-result=bellkeeper]'
      if(tagged) {
        const report=await visible(line)
        assert(report.includes('普攻直击 '+actual.tactics.focus.strikes+' 次'))
        assert(report.includes('改换目标 '+actual.tactics.focus.redirected+' 次'))
      } else assert.equal(await run('!!document.querySelector("'+line+'")'),false)
      await shot(tag+'-report')
      const bounty='.wave-victory [data-bell-bounty]'
      if(tagged){
        await run('document.querySelector("'+bounty+'").scrollIntoView({block:"center",behavior:"instant"})')
        assert.equal(await visible(bounty),'止钟赏金 +'+actual.payout.bounty+' 金币')
        await shot(tag+'-bounty')
      } else assert.equal(await run('!!document.querySelector("'+bounty+'")'),false)
      results.push({tag,resumedAt:middle.waveTime,bells:bells(middle),actual})
      console.log(width,tag,actual.phase,actual.seconds.toFixed(2),actual.tactics.tolls,actual.bounty,actual.gold)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
