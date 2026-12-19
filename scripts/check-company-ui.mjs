// Real desktop controls, starting at reproducible campaign checkpoints.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
// Earned 1.15 A pair. Reproduction command in companyTactics.test.js.
const terminal=JSON.parse(await readFile(new URL('./fixtures/mvp115-rotate-2-w12.json',import.meta.url)))
const hunters=tacticsCheckpoint(2,'standard','focus',9)

async function review(width,height) {
  const dir=new URL('../output/company/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,errors,shot,pause})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    const state=body=>run('((g)=>'+body+')(JSON.parse(localStorage.getItem("joker.legion.demo.v1")))')
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+').innerText')
    async function check(selector) {
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      const nodes=await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(el=>{
        const r=el.getBoundingClientRect()
        return r.width>0&&r.height>0&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&
          el.scrollWidth<=el.clientWidth+1&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })`)
      assert(nodes.length && nodes.every(Boolean),selector+' '+JSON.stringify(nodes))
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(){
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
    }
    async function reloadSaved(){
      const prior=await state('g')
      assert(E.restoreGame(prior),'快照在刷新前必须可以恢复')
      const page=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+page+' && !!document.querySelector(".joker-table")')
      const saved=await state('g')
      assert(saved && E.restoreGame(saved),'刷新后保留有效存档')
      assert.deepEqual([saved.phase,saved.wave,saved.runId,saved.rng],[prior.phase,prior.wave,prior.runId,prior.rng])
      await resume()
    }
    const results=[]
    for(const choice of ['knight','ranger','hunter','auto']){
      const isPair=['knight','ranger'].includes(choice)
      const save=isPair?terminal:hunters
      const g=E.restoreGame(save)
      const tag='2-w'+g.wave+'-'+choice
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(save))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      if(isPair){
        await check('.formation-shortcut.guard-gap')
        for(const c of g.hand.filter(c=>c.rank==='A')){
          assert(E.selectCard(g,c.id))
          await click('.hand-section .playing-card[title^="'+c.suit+c.rank+' "]')
        }
        assert(E.setOrderTarget(g,choice))
        await click('[data-regiment="'+choice+'"]')
        await check('.deploy-button')
        await check('.tactical-cue')
        assert.equal(await text('.tactical-cue strong'),'护卫阵')
        assert.match(await text('.tactical-cue'),choice==='knight'?/直击减伤 20%/:/最后一手/)
        await shot(tag+'-hand')
        assert(E.deploy(g))
        await click('.deploy-button')
        const id=g.allies[0].id
        await click('[data-placement=training]')
        await click('[data-recipient="'+id+'"]')
        await check('.new-recruit .key-command')
        assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',id))
        await click('.new-recruit .key-command')
        await wait('!document.querySelector(".new-recruit")')
        assert.deepEqual(await state('[g.rng,g.gold,g.energy,g.allies.map(u=>u.shield)]'),
          [g.rng,g.gold,g.energy,g.allies.map(u=>u.shield)])
      }
      await click('.formation-shortcut')
      if(isPair){
        const guardButton='.formation-list button:has(.formation-glyph.guard)'
        await check(guardButton)
        assert.match(await text(guardButton),choice==='knight'?/末手对子已列盾/:/当前无减伤/)
      }else{
        assert(E.setFormation(g,'hunt'))
        await click('.formation-list .hunt')
        await check('[data-priority=hunter]')
        if(choice==='hunter'){
          assert(E.setHuntPriority(g,'hunter'))
          await click('[data-priority=hunter]')
          await check('.formation-rule')
          assert.match(await text('.formation-rule'),/专职铁卫离队截击/)
        }
      }
      await check('.field-advance')
      await shot(tag+'-brief')
      await reloadSaved()
      assert.deepEqual(await state('[g.formation,g.gold,g.energy,g.rng,g.tacticsReport]'),
        [g.formation,g.gold,g.energy,g.rng,g.tacticsReport])
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      // In this replay the hunter falls at 3.2s. Capture the live order
      // before switching speeds, then check the automatic hand-off too.
      async function doubleSpeed(){
        if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      }
      if(choice!=='hunter')await doubleSpeed()
      if(choice==='hunter'||choice==='knight'){
        if(choice==='hunter'){
          await check('[data-current-priority]')
          assert.match(await text('[data-current-priority]'),/铁卫截击/)
        }else await pause(1300)
        await shot(tag+'-field')
        await click('.field-controls button:last-child')
        await reloadSaved()
        assert.equal(await state('g.phase'),'battle')
        await click('.field-controls button:last-child')
        if(choice==='hunter'){
          await doubleSpeed()
          await wait('document.querySelector("[data-current-priority]")?.innerText.includes("已转自动")')
          await check('[data-current-priority]')
        }
      }
      while(g.phase==='battle')E.tick(g,.25)
      const root=g.phase==='shop'?'.wave-victory':'.result-modal'
      for(let i=0;i<1000 && !await run('!!document.querySelector("'+root+'")');i++)await pause(100)
      const actual=await state('[g.phase,g.rng,g.baseHp,g.waveTime,g.lastCombatReport.totals,g.lastCombatReport.tacticsReport]')
      assert.deepEqual(actual,[g.phase,g.rng,g.baseHp,g.waveTime,g.lastCombatReport.totals,g.lastCombatReport.tacticsReport])
      await click(root+' .field-report>summary')
      const line=root+(choice==='hunter'?' [data-intercept]':' .report-formation')
      await check(line)
      if(isPair)assert.match(await text(line),choice==='knight'?/列盾生效/:/未给铁卫列盾/)
      if(choice==='hunter')assert.match(await text(line),/铁卫截击 2 次.*转攻其他敌人 1 次/)
      await shot(tag+'-report')
      results.push({tag,actual})
      console.log(width,tag,g.phase,g.baseHp,g.lastCombatReport.totals.deaths,g.waveTime.toFixed(2))
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
