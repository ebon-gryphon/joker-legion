// Same cards and training recipient, only the order target changes.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
let checkpoint
playMuster(32,'standard','spreadTraining',(g,n,complete)=>{
  if(g.wave!==7 || n!==2 || complete)return
  checkpoint=E.snapshotGame(g)
  return false
},true,{captain:'unlocked'})
assert.equal(checkpoint.formation,'guard')
const faces=['♠6','♥6']

function summary(g){
  const {totals,lifeEvents,tacticsReport,formation}=g.lastCombatReport
  assert.deepEqual(lifeEvents,g.lifeEvents)
  return {phase:g.phase,rng:g.rng,seconds:g.waveTime,life:g.baseHp,formation,totals,tacticsReport,lifeEvents}
}

async function review(width,height){
  const dir=new URL('../output/wing-pair/'+width+'x'+height+'/',import.meta.url)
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
    const text=sel=>run('document.querySelector('+JSON.stringify(sel)+').innerText')
    async function visible(...selectors){
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      for(const sel of selectors){
        const visible=await run(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(el=>{
          const r=el.getBoundingClientRect()
          return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && r.bottom<=innerHeight+1 &&
            r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1 &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })`)
        assert(visible.length && visible.every(Boolean),sel+' '+JSON.stringify(visible))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    async function resume(){
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
    }
    for(const role of ['knight','healer']){
      const g=E.restoreGame(checkpoint),covered=role==='knight'
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      const cue='[data-threat=bat]', button='[data-regiment='+role+']'
      for(const face of faces){
        assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
        await click('.hand-section .playing-card[title^="'+face+' "]')
      }
      assert(E.setOrderTarget(g,role))
      await click(button)
      const plan=E.previewHand(g)
      assert.deepEqual([plan.key,plan.target,plan.score.total],['pair',role,44])
      await wait('!!document.querySelector("[data-threat=bat]")')
      await visible(cue,button+'[aria-pressed=true]','.deploy-button','.score-total')
      assert.equal(await text('.score-total b'),'44')
      const advice=await text(cue)
      assert.match(advice,covered ? /铁卫列盾后出战，两翼转正面/ : /两翼各一只.*末手对子给铁卫/)
      await shot(role+'-preview')
      assert(E.deploy(g))
      await click('.deploy-button')
      const trainer=g.allies[0].id
      await click('[data-placement=training]')
      await click('[data-recipient="'+trainer+'"]')
      await visible('.placement-impact','.new-recruit .key-command')
      const placement=await text('.placement-impact')
      assert.match(placement,covered ? /末手列盾.*可封翼/ : /两翼夜袭.*可换阵/)
      await shot(role+'-placement')
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',trainer))
      await click('.new-recruit .key-command')
      await wait('!document.querySelector(".new-recruit") && !!document.querySelector("[data-threat=bat]")')
      await visible(cue,'.field-advance')
      const issued=await text(cue)
      assert.match(issued,covered ? /末手列盾已封翼/ : /两翼各一只.*可换/)
      const ready=await saved()
      const army=state=>state.allies.map(u=>[u.id,u.trainingXp,u.shield])
      const costs=state=>[state.lastDeploy.score,state.energy,state.gold,state.rng]
      assert.deepEqual(costs(ready),costs(g))
      assert.deepEqual(army(ready),army(g))
      assert.equal(ready.combatLedger.orders.at(-1).target,role)
      await shot(role+'-issued')
      assert(E.beginBattle(g))
      const bats=g.enemies.filter(e=>e.type==='bat').slice(0,2)
      assert.deepEqual(g.tacticsReport.wings,covered?[]:bats.map(e=>e.id))
      while(g.phase==='battle')E.tick(g,.25)
      assert.equal(g.phase,'shop')
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      await pause(1800)
      await shot(role+'-battle')
      for(let i=0;i<600 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      const actual=summary(await saved())
      assert.deepEqual(actual,summary(g))
      const losses=actual.lifeEvents.filter(e=>e.kind==='loss')
      assert.deepEqual(losses.map(e=>[e.source,e.unitType,e.unitId,e.amount]),
        covered ? [] : bats.map(e=>['breach','bat',e.id,1]))
      assert.equal(actual.life,checkpoint.baseHp-losses.length)
      await click('.wave-victory .field-report>summary')
      const line='.wave-victory [data-wing-result]'
      await visible(line,'.wave-victory [data-formation=guard]')
      const result=await text(line)
      assert.match(result,covered ? /末手列盾守住两翼/ : /上翼、下翼突破 · 损失 2 生命/)
      await shot(role+'-report')
      results.push({role,advice,placement,issued,trainer,costs:costs(ready),army:army(ready),result,actual})
      console.log(width,role,actual.phase,actual.life,actual.seconds.toFixed(2),actual.rng)
    }
    assert.deepEqual(results[0].costs,results[1].costs)
    assert.equal(results[0].trainer,results[1].trainer)
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,seed:32,wave:7,faces,life:checkpoint.baseHp,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
