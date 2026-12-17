import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './ui-browser.mjs'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import * as E from '../src/engine.js'
import {formationRecap} from '../src/formationRecap.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const cases=[
  {seed:11,difficulty:'standard',policy:'training',wave:7,cards:['♦2','♠2'],orders:['knight','healer']},
  {seed:2,difficulty:'veteran',policy:'focus',wave:10,cards:['♠Q','♣Q'],orders:['healer','knight']},
  {seed:4,difficulty:'veteran',policy:'spreadTraining',wave:6,formations:['spread','guard']},
  {seed:5,difficulty:'standard',policy:'spreadTraining',wave:5,formations:['hunt']},
  {seed:12,difficulty:'standard',policy:'spreadTraining',wave:12,formations:['guard']},
  {seed:113,difficulty:'standard',policy:'spreadTraining',wave:12,formations:['guard']},
]
for(const c of cases)c.before=tacticsCheckpoint(c.seed,c.difficulty,c.policy,c.wave,c.cards?0:undefined)

async function review([width,height]){
  const dir=new URL('../output/tactical-brief/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,click,state,wait,shot,errors,pause})=>{
    await send('Page.enable');await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const frame=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    const results=[]
    async function visible(selector){
      await frame()
      const hits=await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(e=>{
        const r=e.getBoundingClientRect()
        return r.width>0 && r.height>0 && r.left>=0 && r.right<=innerWidth+1 &&
          r.top>=0 && r.bottom<=innerHeight+1 && e.scrollWidth<=e.clientWidth+1 &&
          e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })`)
      assert(hits.length && hits.every(Boolean),selector+' '+JSON.stringify(hits))
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function boot(before){
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(before))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await click('.deal-resume')
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".formation-shortcut")')
      // Wait for a painted landscape, not just a mounted canvas with the
      // renderer's solid fallback. Let the card atlases finish loading too.
      await wait(`(()=>{
        const c=document.querySelector('.battle-canvas')
        if(!c?.width || !c.height)return false
        const strip=c.getContext('2d').getImageData(0,Math.floor(c.height*.1),c.width,1)
        return new Set(new Uint32Array(strip.data.buffer)).size>8
      })()`)
      await visible('.formation-shortcut,.bell-readiness,.field-advance')
      assert.deepEqual(await state('[g.wave,g.rng,g.gold,g.energy]'),[before.wave,before.rng,before.gold,before.energy])
    }
    for(const c of cases)for(const choice of c.orders || c.formations){
      const g=E.restoreGame(c.before)
      await boot(c.before)
      const tag=c.seed+'-w'+c.wave+'-'+choice
      if(c.cards){
        const sorted=await run('document.querySelector(".scene-shell").__vueParentComponent.setupState.sortedHand.map(c=>c.id)')
        for(const face of c.cards){
          const id=g.hand.find(card=>card.suit+card.rank===face).id
          assert(E.selectCard(g,id))
          await click('.hand-section .playing-card:nth-child('+(sorted.indexOf(id)+1)+')')
        }
        const before=E.previewHand(g)
        assert(E.setOrderTarget(g,choice))
        await visible('.direct-orders button:enabled,.bell-readiness,.deploy-button,.field-advance')
        await click('[data-regiment="'+choice+'"]')
        const selected=await state('[g.selected,g.orderTarget,g.gold,g.rng,g.energy,g.handsLeft]')
        assert.deepEqual(selected,[g.selected,choice,g.gold,g.rng,g.energy,g.handsLeft])
        await visible('[data-threat=hunter]')
        assert.match(await run('document.querySelector(".tactical-cue").innerText'),/牧师/)
        assert.match(await run('document.querySelector(".bell-readiness").innerText'),/打出可止钟/)
        await shot(tag+'-order')
        if(c.seed===11 && choice==='knight'){
          await click('.formation-shortcut')
          await visible('.formation-match')
          await shot(tag+'-brief')
          await click('.formation-shortcut')
          await send('Page.reload');await click('.deal-resume')
          await wait('!!document.querySelector(".direct-orders")')
          assert.deepEqual(await state('[g.selected,g.orderTarget,g.gold,g.rng,g.energy,g.handsLeft]'),selected)
        }
        assert(E.deploy(g))
        await click('.deploy-button')
        const trainee=g.allies[0].id
        if(c.seed===2 && choice==='healer'){
          const roster=g.allies.map(u=>u.id)
          await click('[data-placement=replace]')
          await click('[data-recipient="'+g.allies.find(u=>u.type==='ranger').id+'"]')
          await visible('.placement-impact')
          assert.match(await run('document.querySelector(".placement-impact").innerText'),/猎手阵无人受益/)
          await shot(tag+'-placement')
          assert.deepEqual(await state('g.allies.map(u=>u.id)'),roster)
        }
        await click('[data-placement=training]')
        await click('[data-recipient="'+trainee+'"]')
        await click('.new-recruit .key-command')
        assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',trainee))
        assert.deepEqual(await state('[g.lastDeploy.target,g.lastDeploy.score,g.energy,g.rng,g.allies.map(u=>u.shield)]'),
          [choice,before.score.total,g.energy,g.rng,g.allies.map(u=>u.shield)])
        assert.match(await run('document.querySelector(".bell-readiness").innerText'),/已备止钟/)
      }else{
        await click('.formation-shortcut')
        await visible('.formation-list button,.formation-match,.field-advance')
        const intel=await run('document.querySelector(".brief-footer").innerText')
        assert.equal(intel.includes('额外获得'),c.wave!==12)
        if(choice!==g.formation){
          assert(E.setFormation(g,choice))
          await click('.formation-list .'+choice)
        }
        assert.deepEqual(await state('[g.formation,g.rng,g.allies.map(u=>[u.x,u.y])]'),
          [choice,g.rng,g.allies.map(u=>[u.x,u.y])])
        await shot(tag+'-brief')
      }
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      const clocks=await state('g.enemies.filter(e=>e.type==="bellkeeper").map(e=>e.bellTimer+g.waveTime)')
      const expected=g.enemies.filter(e=>e.type==='bellkeeper').map(e=>e.bellTimer)
      assert.equal(clocks.length,expected.length)
      for(const [i,time] of clocks.entries())assert.ok(Math.abs(time-expected[i])<1e-6)
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      while(g.phase==='battle')E.tick(g,.25)
      for(let i=0;i<900 && await state('g.phase')==='battle';i++)await pause(100)
      const actual=await state('[g.phase,g.baseHp,g.rng,g.lastCombatReport.totals,g.lastCombatReport.tacticsReport]')
      assert.deepEqual(actual,[g.phase,g.baseHp,g.rng,g.lastCombatReport.totals,g.lastCombatReport.tacticsReport])
      const root=g.phase==='shop'?'.wave-victory':'.result-modal'
      await click(root+' .field-report>summary')
      const selector=root+' .report-formation'
      await visible(selector)
      const recap=formationRecap(g.lastCombatReport)
      assert.equal(await run('document.querySelector("'+selector+' b").innerText'),recap.value)
      await shot(tag+'-report')
      results.push({tag,phase:g.phase,life:g.baseHp,rng:g.rng,seconds:g.waveTime,totals:g.lastCombatReport.totals,recap})
      console.log(width,tag,g.phase,g.baseHp,g.lastCombatReport.totals.deaths)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('results.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([[1366,900],[1920,1080]].map(review))
