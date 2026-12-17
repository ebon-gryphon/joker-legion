// Two legal final-hand checkpoints. Every branch starts from the same earned
// snapshot, reloads its unplayed selection and uses the same training recipient.
import assert from 'node:assert/strict'
import {verifyInspection,verifySelection,waitForField} from './verify-ready-selection.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
const trials=[
  {seed:6,policy:'rotate',wave:7,routes:[
    {route:'score',faces:['♠5','♥5','♦5'],key:'three',score:135,role:'knight',phase:'shop',life:13},
    {route:'guard',faces:['♠5','♥5'],key:'pair',score:40,role:'knight',phase:'shop',life:14},
    {route:'march',faces:['♠K'],key:'high',score:15,role:'knight',phase:'shop',life:13},
  ]},
  {seed:15,policy:'spreadTraining',wave:12,routes:[
    {route:'score',faces:['♠8','♥3','♠3','♣8'],key:'twoPair',score:84,role:'healer',phase:'lost',life:0},
    {route:'score',faces:['♠8','♥3','♠3','♣8'],key:'twoPair',score:84,role:'healer',redirect:'knight',phase:'won',life:5},
    {route:'march',faces:['♠K'],key:'high',score:15,role:'knight',phase:'won',life:9},
  ]},
]
for(const trial of trials){
  playMuster(trial.seed,'standard',trial.policy,(g,n,complete)=>{
    if(g.wave!==trial.wave || n!==2 || complete)return
    trial.checkpoint=E.snapshotGame(g)
    return false
  },true,{captain:'unlocked'})
  assert.equal(trial.checkpoint.handsLeft,1)
  assert.equal(trial.checkpoint.formation,'guard')
  assert.equal(trial.checkpoint.allies.length,E.FIELD_LIMIT)
}
function summary(g){
  const {totals,lifeEvents,tacticsReport,formation}=g.lastCombatReport
  assert.deepEqual(lifeEvents,g.lifeEvents)
  return {phase:g.phase,rng:g.rng,seconds:g.waveTime,life:g.baseHp,formation,totals,tacticsReport,lifeEvents}
}
const toggle='[data-compare-hands]'
const option=id=>'[data-route="'+id+'"]'

async function review(width,height){
  const dir=new URL('../output/hand-routes/'+width+'x'+height+'/',import.meta.url)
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
    const frames=()=>run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
    async function visible(...selectors){
      await frames()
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
      await wait('!!document.querySelector(".hand-section [data-compare-hands]")')
      await waitForField(wait)
    }
    async function closed(){
      await wait('!document.querySelector("[data-route=score]")?.getClientRects().length')
      await visible(toggle,'.deploy-button')
    }
    for(const {checkpoint,seed,wave,routes} of trials)for(const trial of routes){
      const {route,faces,key,role,score,redirect}=trial
      const tag=seed+'-w'+wave+'-'+route+(redirect?'-'+redirect:'')
      const g=E.restoreGame(checkpoint)
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await resume()
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      await visible(toggle)
      const before=await saved()
      const buttons=[...new Set(routes.map(t=>option(t.route)))]
      await click(toggle)
      await visible(toggle,...buttons)
      const offer=await text(option(route))
      assert(offer.includes(String(score)),tag+' '+offer)
      if(trial===routes[0])await shot(seed+'-w'+wave+'-compare')
      await click(toggle)
      await closed()
      verifyInspection(before,await saved())
      await click(toggle)
      await click(option(route))
      await closed()
      const pick=await saved()
      const ids=faces.map(face=>g.hand.find(c=>c.suit+c.rank===face).id)
      assert.deepEqual([...pick.selected].sort(),[...ids].sort())
      assert.equal(pick.orderTarget,role)
      verifySelection(before,pick,role,tag)
      for(const id of pick.selected)assert(E.selectCard(g,id))
      assert(E.setOrderTarget(g,role))
      const plan=E.previewHand(g)
      assert.deepEqual([plan.key,plan.target,plan.score.total,plan.march],[key,role,score,route==='march'])
      const time=await run('performance.timeOrigin')
      await send('Page.reload')
      await wait('performance.timeOrigin!=='+time+' && !!document.querySelector(".joker-table")')
      await resume()
      await closed()
      const restored=await saved()
      assert.deepEqual([restored.selected,restored.orderTarget,restored.energy,restored.rng],
        [pick.selected,role,pick.energy,pick.rng])
      if(redirect){
        await click('[data-regiment="'+redirect+'"]')
        assert(E.setOrderTarget(g,redirect))
      }
      const target=redirect || role
      await visible('.deploy-button','.score-total')
      if(wave===12)await visible('[data-regiment="'+target+'"][aria-pressed=true]')
      assert.equal(await text('.score-total b'),String(score))
      await shot(tag+'-preview')
      assert(E.deploy(g))
      await click('.deploy-button')
      const trainer=g.allies[0].id
      await click('[data-placement=training]')
      await click('[data-recipient="'+trainer+'"]')
      await visible('.new-recruit .key-command')
      if(wave===7){
        await visible('.placement-impact')
        assert.match(await text('.placement-impact'),route==='guard'?/末手列盾.*可封翼/:/两翼夜袭.*可换阵/)
      }
      await shot(tag+'-placement')
      assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',trainer))
      await click('.new-recruit .key-command')
      await wait('!document.querySelector(".new-recruit")')
      await visible('.field-advance')
      const ready=await saved()
      const army=state=>state.allies.map(u=>[u.id,u.trainingXp,u.shield,u.atk,u.hp])
      const costs=state=>[state.lastDeploy.score,state.energy,state.gold,state.rng]
      assert.deepEqual(costs(ready),costs(g))
      assert.deepEqual(army(ready),army(g))
      assert.equal(ready.combatLedger.orders.at(-1).target,target)
      assert.equal(!!ready.tacticsReport.march,route==='march')
      assert(E.beginBattle(g))
      const bats=g.enemies.filter(e=>e.type==='bat').slice(0,2)
      if(wave===7)assert.deepEqual(g.tacticsReport.wings,route==='guard'?[]:bats.map(e=>e.id))
      while(g.phase==='battle')E.tick(g,.25)
      assert.deepEqual([g.phase,g.baseHp],[trial.phase,trial.life])
      if(wave===12){
        const plan=g.lastCombatReport.tacticsReport.bellFlank
        assert.equal(plan.route,'flank')
        assert.equal(g.lifeEvents.filter(e=>e.kind==='loss' && e.source==='breach' && plan.ids.includes(e.unitId)).length,route==='march'?1:3)
      }
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      await pause(1200)
      await shot(tag+'-battle')
      const root=wave===7?'.wave-victory':'.result-modal'
      for(let i=0;i<1000 && !await run('!!document.querySelector("'+root+'")');i++)await pause(100)
      await wait('!!document.querySelector("'+root+'")')
      const actual=summary(await saved())
      assert.deepEqual(actual,summary(g))
      if(wave===12)await shot(tag+'-ending')
      await click(root+' .field-report>summary')
      const line=root+(wave===7?' [data-wing-result]':' .report-formation')
      await visible(line)
      const result=await text(line)
      if(wave===7){
        const losses=actual.lifeEvents.filter(e=>e.kind==='loss')
        assert.deepEqual(losses.map(e=>[e.source,e.unitType,e.unitId,e.amount]),
          route==='guard'?[]:[['breach','bat',bats[1].id,1]])
        assert.match(result,route==='guard'?/末手列盾守住两翼/:/下翼突破 · 损失 1 生命/)
      }
      await shot(tag+'-report')
      results.push({tag,seed,wave,route,offer,faces,role,target,score,trainer,costs:costs(ready),army:army(ready),result,actual})
      console.log(width,tag,target,score,actual.phase,actual.life,actual.seconds.toFixed(2),actual.rng)
    }
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
