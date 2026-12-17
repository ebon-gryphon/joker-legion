// Campaign snapshots only. Exercise the built game through the same controls
// on the development server and in the offline distribution.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {JOBS} from '../src/jobs.js'
import {activeProfessionJobs} from '../src/professionFusion.js'
import {soldierIdentity} from '../src/soldierIdentity.js'
import {playMuster} from './measure-muster.mjs'
import {verifyInspection,waitForField} from './verify-ready-selection.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
const trials=[
  {seed:2,policy:'specialists',promoted:5,partners:0,title:'全员专职'},
  {seed:2,policy:'rotate',promoted:1,partners:5,title:'全员兼修'},
  {seed:9,policy:'rotate',promoted:2,partners:5,title:'全员兼修'},
]
for(const trial of trials){
  playMuster(trial.seed,'standard',trial.policy,(game,n,complete)=>{
    if(game.wave!==7 || !complete)return
    trial.checkpoint=E.snapshotGame(game)
    return false
  },true,{captain:'unlocked'})
  const g=trial.checkpoint
  assert.equal(g.phase,'ready')
  assert.equal(g.handsLeft,0)
  assert.deepEqual(g.selected,[])
  assert.equal(g.allies.length,E.FIELD_LIMIT)
  assert(g.allies.some(u=>u.id===g.champion.unitId))
  assert.equal(g.allies.filter(u=>u.level>=2).length,trial.promoted)
  assert.equal(g.allies.filter(u=>activeProfessionJobs(u)[1]).length,trial.partners)
}
// Same five people, main jobs, captain, hand scores and random state. Only
// their development should distinguish the two seed-2 lineups.
const lineup=({checkpoint:g})=>[g.allies.map(u=>[u.id,u.jobId]),g.champion.unitId,
  g.combatLedger.orders.map(o=>[o.name,o.target,o.score]),g.rng]
assert.deepEqual(lineup(trials[0]),lineup(trials[1]))

function outcome(g){
  const {totals,tacticsReport,units,formation,lifeEvents}=g.lastCombatReport
  return {phase:g.phase,wave:g.wave,rng:g.rng,seconds:g.waveTime,life:g.baseHp,
    gold:g.gold,crystals:g.crystals,formation,totals,tacticsReport,units,lifeEvents}
}

async function review(width,height){
  const dir=new URL('../output/army-identity/'+width+'x'+height+'/',import.meta.url)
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
    const stored='JSON.parse(localStorage.getItem("joker.legion.demo.v1"))'
    const saved=()=>run(stored)
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+').innerText')
    const banner='.table-muster [data-army-colors]'
    const buttons='.table-muster button[data-muster-id]'
    const recap='.wave-victory [data-army-recap]'
    const toggle='.field-controls button:last-child'
    async function resume(){
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      await waitForField(wait)
    }
    async function visible(selector){
      // Check the initial viewport before click() can scroll anything into view.
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      const nodes=await run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(el=>{
        const r=el.getBoundingClientRect()
        return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && r.bottom<=innerHeight+1 &&
          r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1 &&
          (!el.matches('button') || (!el.disabled && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))))
      })`)
      assert(nodes.length && nodes.every(Boolean),selector+' '+JSON.stringify(nodes))
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function inspectRoll(g,trial){
      await visible(banner)
      await visible(buttons)
      await visible('.table-muster .table-orders li')
      const ordersVisible=await run(`[...document.querySelectorAll('.table-orders li')].map(el=>{
        const box=el.getBoundingClientRect()
        return {text:el.innerText,unclipped:el.contains(document.elementFromPoint(box.left+10,box.bottom-2))}
      })`)
      assert.equal(ordersVisible.length,3)
      for(const [i,order] of g.combatLedger.orders.slice(-3).entries()){
        assert(ordersVisible[i].unclipped,order.name+' clipped at '+width)
        assert(ordersVisible[i].text.includes(order.name) && ordersVisible[i].text.includes(order.score))
      }
      const flag=await run(`(()=>{
        const el=document.querySelector('${banner}')
        return {partners:+el.dataset.partners,promoted:+el.dataset.promoted,
          cloth:el.querySelector('[data-cloth]')?.dataset.cloth,text:el.innerText}
      })()`)
      assert.deepEqual([flag.partners,flag.promoted,flag.cloth],[trial.partners,trial.promoted,'knight'])
      assert(flag.text.includes(trial.title) && flag.text.includes('主将'),flag.text)
      const cards=await run(`[...document.querySelectorAll('${buttons}')].map(b=>({
        id:b.dataset.musterId,job:b.dataset.job,partner:b.dataset.partner,stars:+b.dataset.stars,
        captain:b.dataset.captainId || null,pins:b.querySelectorAll('.rank-pins svg').length,
        text:b.innerText.replace(/\\s+/g,'')
      }))`)
      assert.equal(cards.length,E.FIELD_LIMIT)
      for(const u of g.allies){
        const card=cards.find(c=>c.id===u.id)
        const {name,profession,quality}=soldierIdentity(u)
        const [job,partner='']=activeProfessionJobs(u)
        const captain=u.id===g.champion.unitId
        assert(card,u.id)
        assert.deepEqual([card.job,card.partner,card.stars,card.pins,card.captain],
          [job,partner,u.level,u.level,captain?u.id:null])
        for(const label of [name,quality,profession,...(partner?[JOBS[partner].name]:[])])
          assert(card.text.includes(label),card.text+' missing '+label)
        assert.equal(card.text.includes('主将'),captain)
        if(g.phase==='ready')assert(card.text.includes('历练'))
        else{
          const row=g.combatLedger.units.find(r=>r.unitId===u.id)
          assert(card.text.includes('伤害'+Math.round(row.damage)),card.text)
          const heal=row.healed>0 || u.type==='healer'
          assert(card.text.includes((heal?'治疗':'承伤')+Math.round(heal?row.healed:row.taken)),card.text)
        }
      }
      return {flag,cards}
    }
    for(const trial of trials){
      const {seed,policy,checkpoint}=trial
      const tag=seed+'-w7-'+policy
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      const g=E.restoreGame(checkpoint)
      const before=await saved()
      assert.deepEqual(before.selected,[])
      const ready=await inspectRoll(before,trial)
      await visible('.field-advance')
      await shot(tag+'-ready')
      const hero=g.allies.find(u=>u.id===g.champion.unitId)
      await click('[data-muster-id="'+hero.id+'"]')
      await wait('!!document.querySelector(".soldier-sheet")')
      assert.equal(await text('.soldier-sheet header h3'),soldierIdentity(hero).name)
      assert.match(await text('.soldier-sheet header'),/主将/)
      const partner=activeProfessionJobs(hero)[1]
      if(partner)assert((await text('.soldier-sheet')).includes('副职 · '+JOBS[partner].name))
      await shot(tag+'-captain')
      await click('[data-tool=orders]')
      await wait('!!document.querySelector(".table-muster")')
      verifyInspection(before,await saved())
      assert(E.beginBattle(g))
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      // Use the first real combat autosave with damage, not a fixed wall-clock delay.
      for(let i=0;i<400 && !await run(stored+'.combatLedger.units.some(r=>r.damage>0)');i++)await pause(100)
      await click(toggle)
      const mid=await saved()
      assert.equal(mid.phase,'battle')
      assert(mid.combatLedger.units.some(r=>r.damage>0))
      const battle=await inspectRoll(mid,trial)
      await shot(tag+'-battle')
      const origin=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+origin+' && !!document.querySelector(".joker-table")')
      await resume()
      const restored=await saved()
      for(const key of ['runId','phase','wave','waveTime','gold','energy','rng','royalMarch','champion','tacticsReport','combatLedger'])
        assert.deepEqual(restored[key],mid[key],tag+' reload '+key)
      assert.deepEqual(await inspectRoll(restored,trial),battle)
      assert.match(await text(toggle),/继续/)
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      await click(toggle)
      while(g.phase==='battle')E.tick(g,.25)
      assert.equal(g.phase,'shop')
      for(let i=0;i<1000 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      await wait('!!document.querySelector("'+recap+'")')
      const actual=outcome(await saved())
      assert.deepEqual(actual,outcome(g),tag+' uninterrupted engine vs resumed browser')
      const rows=actual.units.filter(r=>r.participated && !r.echo)
      const sum=key=>Math.round(rows.reduce((total,row)=>total+row[key],0))
      await visible(recap)
      const amounts=await run(`(()=>{
        const el=document.querySelector('${recap}')
        return [+el.dataset.damage,+el.dataset.healed]
      })()`)
      assert.deepEqual(amounts,[sum('damage'),sum('healed')])
      const report=await text(recap)
      assert(report.includes('铁卫直击减免') && report.includes(String(+actual.tacticsReport.prevented.toFixed(1))))
      assert(!report.includes('0/0'))
      if(!actual.tacticsReport.prevented)assert(report.includes('最后一手未给铁卫列盾'))
      await shot(tag+'-recap')
      await click('.wave-victory .field-report>summary')
      const formation=await text('.wave-victory .report-formation')
      if(seed===9){
        assert.equal(actual.tacticsReport.valor.uses,1)
        assert.equal(actual.tacticsReport.march.unitId,hero.id)
        assert.match(await text('.wave-victory [data-valor]'),/将威 1\/3 次/)
      }
      await shot(tag+'-report')
      results.push({tag,ready,battle,report,formation,actual})
      console.log(width,tag,actual.phase,actual.seconds.toFixed(2),actual.rng,amounts.join('/'),formation)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
