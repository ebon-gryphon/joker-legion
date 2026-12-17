// The same two decisions from a real wave 7. Both routes train the first
// soldier and order the guards. Only the two played hands change.
import assert from 'node:assert/strict'
import {verifyInspection,verifySelection,waitForField} from './verify-ready-selection.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import * as E from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'
import {withBrowser} from './ui-browser.mjs'

const url=process.env.LEGION_TEST_URL || 'http://127.0.0.1:5313'
const trials=[
  {seed:6,hold:[['♥A ♣A',64],['♣2 ♥2',28]],score:[['♥A ♣2 ♥2 ♣A',92],['♠5 ♥5 ♦5',135]],rng:1725497619},
  {seed:18,hold:[['♥6 ♦6',44],['♦2 ♥2',28]],score:[['♦2 ♥6 ♥2 ♦6',72],['♦9 ♣9 ♥9',171]],rng:2357333301},
]
for(const trial of trials){
  playMuster(trial.seed,'standard','spreadTraining',(g,n,complete)=>{
    if(g.wave!==7 || n!==1 || complete)return
    trial.checkpoint=E.snapshotGame(g)
    return false
  },true,{captain:'unlocked'})
  assert.equal(trial.checkpoint.handsLeft,2)
  assert.equal(trial.checkpoint.formation,'guard')
  assert.equal(trial.checkpoint.allies.length,E.FIELD_LIMIT)
}

const toggle='[data-compare-hands]',heldButton='[data-select-held]'
const cards='.hand-section .playing-card'
const faces=(g,ids)=>ids.map(id=>g.hand.find(c=>c.id===id)).map(c=>c.suit+c.rank).sort()
const army=g=>g.allies.map(u=>[u.id,u.trainingXp,u.shield,u.atk,u.hp])
const summary=g=>{
  const {lifeEvents,totals,tacticsReport,formation,orders}=g.lastCombatReport
  assert.deepEqual(lifeEvents,g.lifeEvents)
  return {phase:g.phase,rng:g.rng,seconds:g.waveTime,life:g.baseHp,formation,totals,tacticsReport,lifeEvents,orders}
}

async function review(width,height){
  const dir=new URL('../output/held-pair/'+width+'x'+height+'/',import.meta.url)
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
    const marked=()=>run('[...document.querySelectorAll(".hand-section [data-held]")].map(el=>el.closest(".playing-card").title.split(" ")[0]).sort()')
    async function visible(...selectors){
      await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
      for(const selector of selectors){
        const checks=await run('[...document.querySelectorAll('+JSON.stringify(selector)+')].map(el=>{'+
          'const r=el.getBoundingClientRect();return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && '+
          'r.bottom<=innerHeight+1 && r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1 && '+
          'el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})')
        assert(checks.length && checks.every(Boolean),selector+' '+JSON.stringify(checks))
      }
      assert(await run('document.documentElement.scrollWidth<=innerWidth'))
    }
    for(const trial of trials)for(const route of ['hold','score']){
      const {seed,checkpoint}=trial,hold=route==='hold',tag=seed+'-w7-'+route
      const g=E.restoreGame(checkpoint)
      const trainer=g.allies[0].id,steps=[]
      const pair=trial.hold[1][0].split(' ').sort()
      const pairIds=pair.map(f=>g.hand.find(c=>c.suit+c.rank===f).id).sort()
      const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(checkpoint))+')'
      const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
      await send('Page.navigate',{url})
      await click('.deal-resume')
      await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
      await waitForField(wait)
      await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
      for(const [index,[expected,score]] of trial[route].entries()){
        const step=tag+'-'+(index+1)
        const before=await saved()
        assert.equal(before.handsLeft,2-index)
        assert.deepEqual(before.selected,[])
        let offer
        if(hold && index===1){
          await visible(cards,heldButton,'.field-advance')
          assert.deepEqual(await marked(),pair)
          offer=await text(heldButton)
          await shot(step+'-kept')
          await click(heldButton)
        }else{
          await visible(cards,toggle)
          assert.deepEqual(await marked(),[])
          await click(toggle)
          const choice='[data-route='+route+']'
          await visible(cards,toggle,choice)
          if(!index)await visible('[data-route=hold]','[data-route=score]')
          if(!index){
            await visible('#hand-routes footer')
            assert.match(await text('#hand-routes footer'),/本手少 28 分，下手打对子需 3 军令/)
          }
          offer=await text(choice)
          assert(offer.includes(String(score)),step+' '+offer)
          verifyInspection(before,await saved())
          await shot(step+'-compare')
          await click(choice)
        }
        await wait('!document.querySelector("[data-route=score]")?.getClientRects().length')
        await visible(cards,'.deploy-button','.score-total')
        assert.equal(await text('.score-total b'),String(score))
        const pick=await saved()
        verifySelection(before,pick,'knight',step)
        assert.deepEqual(faces(g,pick.selected),expected.split(' ').sort())
        if(hold && index===0){
          assert.deepEqual(await marked(),pair)
          assert.equal(await run('document.querySelectorAll(".hand-section [aria-label*=建议留到下一手]").length'),2)
        }
        if(hold && index===1)assert.deepEqual([...pick.selected].sort(),pairIds,'use the original pair, not a new draw')
        assert.deepEqual(await run('[...document.querySelectorAll(".hand-section .playing-card[aria-pressed=true]")].map(el=>el.title.split(" ")[0]).sort()'),expected.split(' ').sort())
        for(const id of pick.selected)assert(E.selectCard(g,id))
        assert(E.setOrderTarget(g,'knight'))
        const plan=E.previewHand(g)
        assert.deepEqual([plan.key,plan.target,plan.score.total],[hold?'pair':index?'three':'twoPair','knight',score])
        await shot(step+'-preview')
        assert(E.deploy(g))
        await click('.deploy-button')
        await click('[data-placement=training]')
        await click('[data-recipient="'+trainer+'"]')
        await visible('.new-recruit .key-command','.placement-impact')
        const impact=await text('.placement-impact')
        assert.match(impact,hold?/末手列盾.*可封翼/:/两翼夜袭.*可换阵/)
        assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',trainer))
        await click('.new-recruit .key-command')
        await wait('!document.querySelector(".new-recruit")')
        await visible('.field-advance')
        const after=await saved()
        for(const k of ['rng','energy','gold','handsLeft','hand'])assert.deepEqual(after[k],g[k],step+' '+k)
        assert.deepEqual(army(after),army(g))
        assert.equal(after.combatLedger.orders.at(-1).target,'knight')
        assert.equal(after.lastDeploy.score,score)
        steps.push({offer,expected,score,impact,energy:g.energy,gold:g.gold,rng:g.rng})
      }
      assert.equal(g.handsLeft,0)
      assert.deepEqual(await marked(),[])
      assert(!await run('!!document.querySelector("[data-select-held]")?.getClientRects().length'))
      assert(E.beginBattle(g))
      const bats=g.enemies.filter(e=>e.type==='bat').slice(0,2)
      assert.deepEqual(g.tacticsReport.wings,hold?[]:bats.map(e=>e.id))
      while(g.phase==='battle')E.tick(g,.25)
      assert.equal(g.phase,'shop')
      await click('.field-advance')
      await wait('!!document.querySelector(".field-controls")')
      if(await run('!!document.querySelector("button[aria-label*=当前1倍速]")'))await click('button[aria-label*=当前1倍速]')
      for(let i=0;i<600 && !await run('!!document.querySelector(".wave-victory")');i++)await pause(100)
      await wait('!!document.querySelector(".wave-victory")')
      const actual=summary(await saved())
      assert.deepEqual(actual,summary(g))
      assert.equal(actual.rng,trial.rng)
      const leak=!hold && seed===6
      assert.equal(actual.life,checkpoint.baseHp-Number(leak))
      assert.deepEqual(actual.lifeEvents.filter(e=>e.kind==='loss').map(e=>[e.source,e.unitType,e.unitId,e.amount]),
        leak?[['breach','bat',bats[1].id,1]]:[])
      await click('.wave-victory .field-report>summary')
      const line='.wave-victory [data-wing-result]'
      await visible(line,'.wave-victory [data-formation=guard]')
      const result=await text(line)
      assert.match(result,hold?/末手列盾守住两翼/:leak?/下翼突破 · 损失 1 生命/:/两翼均无突破/)
      await shot(tag+'-report')
      results.push({seed,route,trainer,steps,result,actual})
      console.log(width,tag,steps.map(s=>s.score),actual.life,actual.seconds.toFixed(2),actual.rng)
    }
    const time=(seed,route)=>results.find(r=>r.seed===seed && r.route===route).actual.seconds
    assert(time(6,'hold')<time(6,'score'))
    assert(time(18,'score')<time(18,'hold'))

    // Reuse the two real twos in a separate play. Printing mutates both cards
    // in place, preserving their IDs and even the pair classification.
    const save=trials[0].checkpoint
    const source='localStorage.clear();localStorage.setItem("joker.legion.demo.v1",'+JSON.stringify(JSON.stringify(save))+')'
    const init=await send('Page.addScriptToEvaluateOnNewDocument',{source})
    await send('Page.navigate',{url})
    await click('.deal-resume')
    await wait('!document.querySelector(".joker-table") && !!document.querySelector(".battle-canvas")')
    await waitForField(wait)
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:init.identifier})
    await click(toggle)
    await click('[data-route=hold]')
    await click('.deploy-button')
    await click('[data-placement=training]')
    await click('[data-recipient="'+save.allies[0].id+'"]')
    await click('.new-recruit .key-command')
    await wait('!!document.querySelector("[data-select-held]")')
    assert.deepEqual(await marked(),['♣2','♥2'].sort())
    const edit=E.restoreGame(await saved())
    const king=edit.hand.find(c=>c.rank==='K')
    const targets=edit.hand.filter(c=>c.rank==='2').map(c=>c.id)
    assert.equal(targets.length,2)
    await click('[data-tool=press]')
    for(const id of [king.id,...targets]){
      const index=edit.hand.findIndex(c=>c.id===id)
      await click('.press-hand button:nth-child('+(index+1)+')')
    }
    assert(E.printCards(edit,king.id,targets))
    await click('.press-pay button')
    await click('[data-tool=orders]')
    await visible(cards,toggle)
    const edited=await saved()
    assert.deepEqual(edited.hand,edit.hand)
    assert.equal(edited.gold,edit.gold)
    assert.equal(edited.rng,edit.rng)
    assert.equal(E.previewHand(edit,targets).key,'pair')
    assert.deepEqual(await marked(),[])
    assert(!await run('!!document.querySelector("[data-select-held]")'))
    await shot('6-w7-reprinted')
    console.log(width,'reprinted both held cards, old mark cleared')
    assert.deepEqual(errors,[])
    await writeFile(new URL('checks.json',dir),JSON.stringify({width,height,results,errors},null,2)+'\n')
  })
}
await Promise.all([review(1366,900),review(1920,1080)])
