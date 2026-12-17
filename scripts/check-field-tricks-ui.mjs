// Reach each opening with the rules engine. From there the browser must cast,
// select a real target, save, reload and finish exactly like uninterrupted play.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const root=new URL('../output/field-tricks/',import.meta.url)
const key='joker.legion.demo.v1'
const toggle='.field-controls button:last-child'
const banner=e=>e.id==='iron-banner' && e.phase==='battle'
const results=[]

function finish(g) {
  for(let i=0;i<300 && g.phase==='battle';i++)E.tick(g,.25)
  assert.equal(g.phase,'shop')
}

function checkpoint(hero) {
  const doctrine={mirror:'arcane',escape:'escape',ghost:'iron'}[hero]
  const g=E.createPlayerRun({seed:hero==='mirror'?37:4,doctrine})
  function play(ids=E.recommendHand(g)){
    for(const id of ids)assert(E.selectCard(g,id))
    assert(E.deploy(g))
  }
  if(hero==='ghost'){
    play([g.hand.find(c=>c.suit+c.rank==='♠K').id])
    assert(E.setFormation(g,'hunt'))
  }else{
    play();play();play()
    if(hero==='mirror'){
      assert(E.beginBattle(g))
      finish(g)
      assert(E.chooseReward(g,g.rewards[0].id))
      assert(E.nextWave(g))
      play();play()
      assert.equal(g.allies.length,E.FIELD_LIMIT)
    }
    assert(E.beginBattle(g))
    E.tick(g,2);E.tick(g,1)
  }
  const target=g.allies.find(u=>u.jobId===(hero==='mirror'?'pike':'blade'))
  assert(target?.hp>0)
  const save=E.snapshotGame(g)
  assert(E.restoreGame(save))
  return {hero,save,target:target.id}
}

const cases=['mirror','escape','ghost'].map(checkpoint)
for(const [width,height] of [[1366,900],[1920,1080]]){
  const dir=new URL(width+'x'+height+'/',root)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,state,lens,wait,click,shot,errors,pause})=>{
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const saved=()=>run('JSON.parse(localStorage.getItem("'+key+'"))')
    const frame=()=>run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
    const facts='[g.runId,g.wave,g.phase,g.trickUsed,g.waveTime,g.rng,g.tacticsReport,g.stats,g.combatLedger,g.lastCombatReport,g.allies.map(u=>[u.id,u.hp,u.shield,u.mirrorUntil,u.lifeline])]'
    async function resume(){
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      await frame()
    }
    async function reload(){
      const before=await state(facts)
      assert(E.restoreGame(await saved()),'resumable game before reload')
      const start=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+start+' && !!document.querySelector(".deal-resume")')
      await resume()
      assert.deepEqual(await state(facts),before,'reload cannot reissue a cast, damage or heal')
    }
    async function chooseOnField(id){
      // Use the current, scaled picking regions, never a forced render or a VM action.
      await frame()
      const point=await run(`(()=>{
        const r=document.querySelector('.scene-shell').__vueParentComponent.setupState.renderer
        const canvas=document.querySelector('.battle-canvas'),c=canvas.getBoundingClientRect()
        const g=r.deploymentGeometry(),b=g.units.find(u=>u.id===${JSON.stringify(id)})
        if(!b)return null
        for(const dy of [.5,.25,.75])for(const dx of [.5,.25,.75]){
          const x=c.left+g.left+(b.left+(b.right-b.left)*dx)*g.scale
          const y=c.top+g.top+(b.top+(b.bottom-b.top)*dy)*g.scale
          if(document.elementFromPoint(x,y)===canvas && r.pickUnit(x,y,'ally')===b.id)return {x,y}
        }
      })()`)
      assert(point,'unobstructed live canvas target '+id)
      for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{...point,type,button:'left',clickCount:1})
    }
    for(const {hero,save,target} of cases){
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source:
        'localStorage.clear();sessionStorage.clear();localStorage.setItem("'+key+'",'+JSON.stringify(JSON.stringify(save))+')'})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      assert.equal(await state('g.rng'),save.rng)
      const trick='[data-hero="'+hero+'"] .trick-toggle'
      const soldier='g.allies.find(u=>u.id==='+JSON.stringify(target)+')'
      if(hero==='ghost'){
        await click('.playing-card[title^="♦J "]')
        await click(trick)
        await click('.palm-steps button:last-child')
        await click('.playing-card[title^="♥Q "]')
        await click('[data-regiment=healer]')
        await shot('ghost-hand')
        await click('.deploy-button')
        const issued=await state('g.combatLedger.itemEvents.find(e=>e.id==="iron-banner" && e.triggered)')
        assert.deepEqual(issued.queuedTargetIds,[target])
        assert.equal(issued.effects.shield,24)
        assert.equal(issued.effects.healed,0)
        assert(await state('g.allies.every(u=>u.hp===u.maxHp)'))
        await reload()
        await click('.field-advance')
        await wait(lens('g.phase==="battle" && g.waveTime>0'))
        await click(toggle)
      }else{
        await click(trick)
        await wait('!!document.querySelector(".unit-picker")')
        await shot(hero+'-target')
        await chooseOnField(target)
        assert.equal(await state('g.rng'),save.rng)
        if(hero==='mirror'){
          assert.equal(await state(soldier+'.mirrorUntil'),save.time+6)
          assert.deepEqual(await state('g.allies.map(u=>u.id)'),save.allies.map(u=>u.id))
        }else assert.equal(await state(soldier+'.lifeline'),true)
      }
      assert.equal(await state('g.trickUsed'),true)
      assert(await run('document.querySelector('+JSON.stringify(trick)+').disabled'))
      // This parallel replay starts before the first benefit, without a reload.
      const expected=E.restoreGame(await saved())
      assert.equal(expected.phase,'battle')
      finish(expected)
      await reload()
      await click(toggle)
      await wait(lens({
        mirror:'g.combatLedger.systems.some(s=>s.id==="mirror" && s.damage>0)',
        escape:'g.tacticsReport.lifeline?.shield>0',
        ghost:'g.combatLedger.itemEvents.some(e=>e.id==="iron-banner" && e.phase==="battle")',
      }[hero]))
      await click(toggle)
      await shot(hero+'-trigger')
      const triggered=await state('g.waveTime')
      if(hero==='escape'){
        const unit=await state(soldier)
        assert(unit.hp>0 && unit.hp<unit.maxHp/2 && unit.lifeline)
        assert.deepEqual(await state('g.tacticsReport.lifeline'),{unitId:target,shield:Math.round(unit.maxHp*.12),retreat:36,saved:false})
      }
      await reload()
      assert(await run('document.querySelector('+JSON.stringify(trick)+').disabled'))
      if(await run('!!document.querySelector(".field-controls [aria-label*=当前1倍速]")'))await click('.field-controls [aria-label*=当前1倍速]')
      await click(toggle)
      for(let i=0;i<300 && await state('g.phase')==='battle';i++)await pause(100)
      assert.equal(await state('g.phase'),'shop')
      const report=await state('g.lastCombatReport')
      assert.deepEqual(report,expected.lastCombatReport,'complete uninterrupted combat report')
      assert.equal(await state('g.rng'),expected.rng)
      await click('.wave-victory .field-report>summary')
      let selector,benefit,visible
      if(hero==='mirror'){
        assert.equal(report.units.length,E.FIELD_LIMIT)
        benefit=report.systems.find(s=>s.id==='mirror')
        assert.equal(benefit.damage,63);assert.equal(benefit.kills,1)
        selector='.system-report';visible=/镜中替身.*伤害 63.*击杀 1/s
      }else if(hero==='escape'){
        benefit=report.tacticsReport.lifeline
        assert.deepEqual(benefit,{unitId:target,shield:28,retreat:36,saved:true})
        selector='[data-lifeline]';visible=/后撤 36.*护盾 \+28.*致命伤拉回一次/s
      }else{
        const events=report.itemEvents.filter(banner)
        assert.equal(events.length,1)
        benefit=events[0]
        assert.deepEqual(benefit.targetIds,[target])
        assert.equal(benefit.effects.healed,18)
        assert.equal(report.systems.find(s=>s.id==='iron-banner').healed,18)
        await click('.wave-victory .report-item-events>summary')
        selector='[data-item-history=iron-banner]';visible=/铁壁旗手.*18/s
        await click('.wave-victory '+selector+' summary')
      }
      const el='document.querySelector('+JSON.stringify('.wave-victory '+selector)+')'
      await run(el+'.scrollIntoView({block:"center",behavior:"instant"})')
      await frame()
      const text=await run(el+'.innerText')
      assert.match(text,visible)
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
      await shot(hero+'-report')
      await reload()
      assert.deepEqual(errors,[])
      results.push({width,height,hero,seed:save.seed,wave:save.wave,target,triggered,benefit,text,rng:expected.rng,errors:[...errors]})
      console.log(width,height,hero,benefit)
    }
  })
}
await writeFile(new URL('acceptance.json',root),JSON.stringify(results,null,2)+'\n')
