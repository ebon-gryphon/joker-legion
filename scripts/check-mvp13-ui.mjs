// Drive the shipping UI from real ready-phase saves. No Vue internals,
// forced combat outcome, clock changes, or modified deck/army.
import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {withBrowser} from './ui-browser.mjs'
import {tacticsCheckpoint} from './measure-tactics.mjs'
import {result} from './measure-priorities.mjs'
import {reportBranch} from '../src/orderBranches.js'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
const cases=[
  {seed:22,wave:6,policy:'partners',rank:'J',retire:'ally-60',branch:'snipe',choices:['ranger','original']},
  {seed:9,wave:6,policy:'focus',choices:['bellkeeper','auto']},
  {seed:1,wave:10,policy:'focus',difficulty:'veteran',choices:['cantor','auto']},
  {seed:3,wave:5,policy:'partners',rank:'8',retire:'ally-54',branch:'volley',choices:['ranger'],formation:'spread'},
  {seed:9,wave:5,policy:'rotate',difficulty:'veteran',choices:['warlock','auto']},
]
function fight(g){
  assert(E.beginBattle(g))
  while(g.phase==='battle') E.tick(g,.25)
}
function checkpoint({seed,wave,policy,difficulty='standard',branch}){
  if(!branch)return tacticsCheckpoint(seed,difficulty,policy,wave)
  const g=E.restoreGame(tacticsCheckpoint(seed,difficulty,policy,wave-1))
  fight(g)
  assert(E.chooseReward(g,g.rewards[0].id))
  assert(E.trainOrder(g,'three',branch))
  assert(E.nextWave(g))
  return E.snapshotGame(g)
}
for(const c of cases)c.save=checkpoint(c)

async function review(width,height){
  const dir=new URL('../output/counters/'+width+'x'+height+'/',import.meta.url)
  await mkdir(dir,{recursive:true})
  await withBrowser(dir,async({send,run,wait,click,shot,pause,errors})=>{
    const checks=[]
    const state=expr=>run('((g)=>'+expr+')(JSON.parse(localStorage.getItem("joker.legion.demo.v1")))')
    await send('Page.enable')
    await send('Runtime.enable')
    if(url.startsWith('file:')){
      await send('Network.enable')
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const frame=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    const resume=async()=>{
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      await frame()
    }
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
    for (const c of cases) for (const choice of c.choices) {
      const g=E.restoreGame(c.save)
      const tag=c.seed+'-w'+c.wave+'-'+choice
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(c.save))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      if(c.branch){
        for(const card of g.hand.filter(k=>k.rank===c.rank)){
          assert(E.selectCard(g,card.id))
          await click('.hand-section .playing-card[title^="'+card.suit+card.rank+' "]')
        }
        await visible('.reroute-hint')
        await visible('.deploy-button')
        await shot(tag+'-hand')
        assert(E.deploy(g))
        await click('.deploy-button')
        const recipient='[data-recipient="'+c.retire+'"]'
        const recruit='[data-replacement-order="ranger"]'
        const original='[data-replacement-order="'+g.pendingRecruit.preview.target+'"]'
        await click('[data-placement=replace]')
        await click(recipient)
        await visible('[data-replacement-order]')
        await visible('.new-recruit .key-command')
        assert(await run('!!document.querySelector(\''+original+'[aria-pressed=true]\')'))
        await click(recruit)
        assert(await run('!!document.querySelector(\''+recruit+'[aria-pressed=true]\')'))
        if(choice==='original')await click(original)
        await visible('.replacement-orders')
        await shot(tag+'-placement')
        const before=await state('[g.rng,g.gold,g.energy,g.allies.map(u=>u.id),g.pendingRecruit.unit.id]')
        assert.deepEqual(before,[g.rng,g.gold,g.energy,g.allies.map(u=>u.id),g.pendingRecruit.unit.id])
        assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'replace',c.retire,choice==='original'?undefined:{orderTarget:choice}))
        await click('.new-recruit .key-command')
        await wait('!document.querySelector(".new-recruit")')
        assert.deepEqual(await state('[g.lastDeploy.target,g.lastDeploy.score,g.rng,g.gold,g.energy,g.allies.map(u=>[u.id,u.atk]),g.combatLedger.bookEvents]'),
          [g.lastDeploy.target,g.lastDeploy.score,g.rng,g.gold,g.energy,g.allies.map(u=>[u.id,u.atk]),g.combatLedger.bookEvents])
      }
      await click('.formation-shortcut')
      const formation=c.formation || 'hunt'
      assert(E.setFormation(g,formation))
      await click('.formation-list .'+formation)
      if(formation==='hunt'){
        await visible('.hunt-options button')
        if(!c.branch && choice!=='auto'){
          assert(E.setHuntPriority(g,choice))
          await click('[data-priority='+choice+']')
          await click('[data-priority=auto]')
          await click('[data-priority='+choice+']')
          assert(await run('!!document.querySelector("[data-priority='+choice+'][aria-pressed=true]")'))
        }
      }
      await visible('.field-advance')
      await visible('.formation-rule')
      await shot(tag+'-brief')
      await send('Page.reload')
      await resume()
      assert.deepEqual(await state('[g.rng,g.gold,g.energy,g.formation,g.tacticsReport,g.allies.map(u=>[u.id,u.x,u.y])]'),
        [g.rng,g.gold,g.energy,g.formation,g.tacticsReport,g.allies.map(u=>[u.id,u.x,u.y])])
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      if(g.tacticsReport.focus){
        await visible('[data-current-priority]')
        await pause(950)
        await shot(tag+'-field')
        if(choice==='bellkeeper'){
          await click('.field-controls button:last-child')
          await send('Page.reload')
          await resume()
          assert.equal(await state('g.tacticsReport.focus.type'),choice)
          assert.equal(await state('g.phase'),'battle')
          await click('.field-controls button:last-child')
        }
      }
      fight(g)
      const root=g.phase==='shop'?'.wave-victory':'.result-modal'
      for(let i=0;i<1000 && !await run('!!document.querySelector("'+root+'")');i++)await pause(100)
      assert.deepEqual(await state('[g.phase,g.baseHp,g.rng,g.waveTime,g.lastCombatReport.totals,g.lastCombatReport.tacticsReport,g.lastCombatReport.bookEvents??[]]'),
        [g.phase,g.baseHp,g.rng,g.waveTime,g.lastCombatReport.totals,g.lastCombatReport.tacticsReport,g.lastCombatReport.bookEvents??[]])
      await click(root+' .field-report>summary')
      if(g.tacticsReport.focus){
        const selector=root+' [data-priority-result="'+choice+'"]'
        await visible(selector)
        const text=await run('document.querySelector(\''+selector+'\').innerText')
        assert(text.includes('普攻直击 '+g.tacticsReport.focus.strikes+' 次'))
        assert(text.includes('改换目标 '+g.tacticsReport.focus.redirected+' 次'))
      }
      if(c.branch){
        await click(root+' .report-book>summary')
        const row=root+' .report-book p'
        await run('document.querySelector("'+row+'").scrollIntoView({block:"center"})')
        await visible(row)
        assert((await run('document.querySelector("'+row+'").innerText')).includes(reportBranch(g.lastCombatReport.bookEvents.at(-1))))
      }
      await shot(tag+'-report')
      const measured={tag,...result(g),branch:g.lastCombatReport.bookEvents?.at(-1)}
      console.log(width,tag,measured.phase,measured.life,measured.deaths,measured.seconds)
      checks.push(measured)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,checks,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
