import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {faceOf} from './gameState.js'
import {escortHint,escortPlans,escortMarks,ambushOnAttack} from './escort.js'
import {damageUnit} from './combatHealth.js'
import {escortSummary,itemEventGroups} from './reportTelemetry.js'
import {handRoutes,pickHandRoute} from './handRoutes.js'
import {orderChoices} from './orderChoices.js'
import {validOrderScoreTrace} from './combatStats.js'
import {escortCheckpoint,pair,routes} from '../scripts/escort-route.mjs'
import {linkCheckpoint} from '../scripts/measure-escort-links.mjs'

const red='blood-pact',black='last-laugh'
const shop=escortCheckpoint()
const follow=(g,id)=>g.combatLedger.itemEvents.find(e=>e.id===id && e.linkedOrderId)
const payouts=(g,id)=>g.combatLedger.itemEvents.filter(e=>e.phase==='battle' && e.id===id && e.orderId===follow(g,id)?.orderId)
const reload=g=>{
  const copy=E.restoreGame(E.snapshotGame(g))
  assert(copy)
  return copy
}
function select(g,cards,type){
  for(const id of [...g.selected])assert(E.selectCard(g,id))
  for(const f of cards)assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===f).id))
  assert(E.setOrderTarget(g,type))
  return E.previewHand(g)
}
function post(g,action='training',recipient=g.allies[0]){
  assert(E.deploy(g))
  const args=[g.pendingRecruit.unit.id,action,recipient.id]
  assert(E.resolveRecruit(g,...args))
  assert(!E.resolveRecruit(g,...args))
}
function opened(id,extra=routes.find(r=>r.id===id).extras){
  const g=E.restoreGame(shop)
  assert(E.chooseReward(g,'army-attack') && E.buyJoker(g,id) && E.nextWave(g))
  select(g,pair.concat(extra),'knight')
  if(id===black)post(g,'replace',g.allies.at(-1))
  else post(g)
  return g
}
function linked(id){
  const g=opened(id)
  select(g,['♥8','♠8'],id===red?'knight':'healer')
  post(g)
  return g
}
function finish(g,dt=.25){
  while(g.phase==='battle')E.tick(g,dt)
  return g
}

for(const c of [
  {seed:66,doctrine:'scarlet',wave:11,strategy:'matched',id:red,first:['♥10','♦10','♦4','♦5'],last:['♠K','♣K'],target:'knight',name:'回援',rng:3233112004},
  {seed:67,doctrine:'iron',wave:10,strategy:'first',id:black,first:['♠4','♥4','♣5','♣10'],last:['♦6','♥6'],target:'mage',name:'奇袭',rng:976686713},
]){
  test('险境 '+c.seed+' · 正常购入、连续下令、实战'+c.name+'，战前战中战后读档不重发',()=>{
    const g=E.restoreGame(linkCheckpoint(c))
    select(g,c.first,'knight')
    post(g)
    const before=structuredClone(g)
    assert(escortHint(g).includes(c.name))
    const option=handRoutes(g).find(r=>(r.continuation||r.note).includes(c.name) || r.title.includes(c.name))
    assert(option)
    assert.deepEqual(g,before)
    assert(pickHandRoute(g,option))
    assert.deepEqual(g.selected.map(key=>faceOf(g.hand.find(card=>card.id===key))),c.last)
    assert.equal(g.orderTarget,c.target)
    assert(orderChoices(g).find(r=>r.type===c.target).note.includes(c.name))
    const preview=E.previewHand(g)
    assert(preview.scoreTrace.items.find(i=>i.id===c.id).eligible)
    assert(!follow(g,c.id))
    assert(E.deploy(g))
    const pending=reload(g)
    assert(!follow(pending,c.id))
    const args=[pending.pendingRecruit.unit.id,'training',pending.allies[0].id]
    assert(E.resolveRecruit(pending,...args))
    assert(!E.resolveRecruit(pending,...args))
    const ready=reload(pending)
    assert(validOrderScoreTrace(ready.lastDeploy.scoreTrace,true))
    assert.equal(follow(ready,c.id).linkedOrderId,ready.combatLedger.orders[1].id)
    assert(!follow(ready,c.id).effective)
    assert.deepEqual(escortPlans(ready),[])
    assert.equal(ready.lastDeploy.score,preview.score.total)
    assert(E.beginBattle(ready))
    const start=reload(ready)
    while(ready.phase==='battle' && !payouts(ready,c.id).length)E.tick(ready,.1)
    assert.equal(payouts(ready,c.id).length,1)
    const partial=reload(ready)
    finish(ready)
    const report=ready.lastCombatReport
    assert.equal(ready.phase,'shop')
    assert.equal(ready.rng,c.rng)
    assert.equal(report.totals.deaths,0)
    for(const run of [finish(start,E.STEP),finish(partial),reload(ready)]){
      assert.deepEqual(run.lastCombatReport,report)
      assert.equal(run.rng,ready.rng)
    }
    const group=itemEventGroups(report).find(e=>e.id===c.id)
    assert.deepEqual([group.triggers,group.effective],[2,2])
    const rows=escortSummary(report)
    assert.equal(rows.length,2)
    assert.match(rows[1].text,/第 3 手 · 接第 2 手/)
    if(c.id===red){
      assert.deepEqual(payouts(ready,c.id).map(e=>e.effects.healed),[317,311])
      assert.equal(group.effects.healed,628)
      assert.match(rows[1].text,/回援 2\/5 人 · 有效治疗 628/)
    }else{
      assert.equal(payouts(ready,c.id)[0].effects.damage,425)
      assert.match(rows[1].text,/奇袭护旗手。实伤 425/)
      assert.equal(group.effects.damage,144+425)
      assert.equal(report.systems.find(u=>u.id===black).damage,569)
    }
    assert(E.chooseReward(ready,ready.rewards[0].id) && E.nextWave(ready))
    assert.deepEqual(escortPlans(ready),[])
    assert(!follow(ready,c.id))
  })
}

test('回援只认原主令与后续对子，异团、高牌和重复对子不额外签发',()=>{
  const g=opened(red,['♥6'])
  assert.deepEqual(escortPlans(g),[{kind:'rally',target:'knight',percent:12,count:5}])
  const invalid=select(g,['♣K'],'knight')
  assert(!invalid.scoreTrace.items.find(i=>i.id===red).eligible)
  const p=select(g,['♥8','♠8','♦K'],'knight')
  assert.deepEqual(escortMarks(p.scoreTrace),{})
  post(g)
  assert.deepEqual(follow(g,red).targetIds,g.allies.map(u=>u.id))
  const third=select(g,['♥7','♣7'],'knight')
  assert(!third.scoreTrace.items.find(i=>i.id===red).eligible)
  post(g)
  assert.equal(g.combatLedger.itemEvents.filter(e=>e.linkedOrderId).length,1)
  const second=opened(red)
  select(second,['♥8','♠8'],'knight')
  assert(E.deploy(second))
  const gone=second.allies.at(-1)
  assert(E.resolveRecruit(second,second.pendingRecruit.unit.id,'replace',gone.id,{orderTarget:'healer'}))
  assert(!follow(second,red))
  assert.equal(escortPlans(second)[0].count,4)
})

test('回援排除全挡、半血线、镜像和致命伤，每人各一次，按实际损失和有效治疗统计',()=>{
  const g=linked(red)
  assert(E.beginBattle(g))
  const [a,b,c]=g.allies
  for(const u of [a,b,c])Object.assign(u,{hp:100,maxHp:100,shield:10})
  damageUnit(g,a,10)
  damageUnit(g,a,50)
  assert.equal(a.hp,50)
  damageUnit(g,b,110)
  assert.equal(b.hp,0)
  c.echoUntil=5
  damageUnit(g,c,70)
  assert.equal(c.hp,40)
  assert.deepEqual(payouts(g,red),[])
  // Clear any shield granted by the real soldier's on-hit talent.
  damageUnit(g,a,a.shield+1)
  assert.equal(a.hp,73)
  damageUnit(g,a,a.shield+25)
  assert.equal(a.hp,48)
  assert.equal(payouts(g,red).length,1)
  assert.deepEqual(payouts(g,red)[0].targetIds,[a.id])
})

test('回援与奇袭不追发给旧待安置订单，第一手已出后新出第二手仍可接令',()=>{
  for(const id of [red,black]){
    const g=reload(opened(id))
    select(g,['♥8','♠8'],id===red?'knight':'healer')
    assert(E.deploy(g))
    const old=E.snapshotGame(g)
    delete old.pendingRecruit.preview.scoreTrace.items.find(i=>i.id===id).link
    const copy=E.restoreGame(old)
    for(const run of [g,copy])assert(E.resolveRecruit(run,run.pendingRecruit.unit.id,'training',run.allies[0].id))
    assert(!follow(copy,id))
    assert(follow(g,id))
  }
})

test('换团奇袭只给第二团首次普攻，优先首领、后排、最前敌，取真实盾与实际血量',()=>{
  for(const kind of ['boss','back','front','empty']){
    const g=linked(black)
    assert(E.beginBattle(g))
    // Unit-level target priority, isolated from the normal wave above.
    g.enemies=[]
    const attacker=g.allies.find(u=>u.type==='healer')
    const enemies=kind==='empty'?[]:['raider','bat',...(['boss','back'].includes(kind)?['archer']:[]),...(kind==='boss'?['finalBoss']:[])]
    const units=enemies.map((type,i)=>{
      const e=E.addUnit(g,type,'enemy',1)
      Object.assign(e,{x:i===1?140:220+i*100,hp:20,shield:6})
      return e
    })
    attacker.attacks=1
    for(const fake of [g.allies[0],{...attacker,echoUntil:2},{...attacker,id:'new'}]){
      fake.attacks=1
      ambushOnAttack(g,fake,0,damageUnit)
      assert(!payouts(g,black).length)
    }
    ambushOnAttack(g,attacker,0,damageUnit)
    ambushOnAttack(g,attacker,0,damageUnit)
    const [hit]=payouts(g,black)
    assert.equal(payouts(g,black).length,1)
    assert.deepEqual(hit.targetIds,units.length?[units.at(-1).id]:[])
    assert.deepEqual(hit.effects,units.length?{damage:20,shieldDamage:6,targets:1}:{damage:0,shieldDamage:0,targets:0})
    assert.equal(hit.effective,!!units.length)
  }
})

test('接令必须来自本波真实已结算的两手，损坏的来源不能触发奇袭',()=>{
  const g=opened(black)
  assert.equal(escortPlans(g)[0].target,'healer')
  const same=select(g,['♥8','♠8'],'knight')
  assert(!same.scoreTrace.items.find(i=>i.id===black).eligible)
  select(g,['♥8','♠8'],'healer')
  post(g)
  const link=follow(g,black)
  link.linkedOrderId='wrong'
  const ally=g.allies.find(u=>u.type==='healer')
  assert(E.beginBattle(g))
  ally.attacks=1
  ambushOnAttack(g,ally,0,damageUnit)
  assert.deepEqual(payouts(g,black),[])
})

test('鬼手险境 66 · 同团留对，连续集训 #60 后五人回援，实际打通皇后战',()=>{
  const g=E.restoreGame(linkCheckpoint({seed:66,doctrine:'iron',wave:12,strategy:'matched'}))
  const trainee=g.allies.find(u=>u.id==='ally-60')
  assert(trainee)
  assert.equal(select(g,['♠3','♥3','♦7','♥5'],'knight').score.total,38)
  post(g,'training',trainee)
  assert.equal(select(g,['♥10','♣10'],'knight').score.total,66)
  post(g,'training',trainee)
  assert(E.beginBattle(g))
  assert.equal(g.rng,1642158379)
  finish(g)
  const payoutsThisWave=payouts(g,red)
  assert.equal(new Set(payoutsThisWave.flatMap(e=>e.targetIds)).size,5)
  assert.equal(payoutsThisWave.reduce((n,e)=>n+e.effects.healed,0),1669)
  assert.deepEqual([g.phase,g.baseHp,g.rng],['won',6,3913736271])
  assert.deepEqual(reload(g).lastCombatReport,g.lastCombatReport)
})

test('鬼手险境 64 · 先派铁卫再派游侠，猎手阵指定刺客改变实际命中，目标先倒下则回退',()=>{
  const snap=linkCheckpoint({seed:64,doctrine:'iron',wave:12,strategy:'first'})
  for(const [priority,victim,phase] of [[null,'缀命皇后','lost'],['hunter','猎巫刺客','won'],['warlock','缀命皇后','lost']]){
    const g=E.restoreGame(snap)
    select(g,['♥6','♠6','♣J'],'knight')
    post(g)
    assert(E.setFormation(g,'hunt'))
    if(priority)assert(E.setHuntPriority(g,priority))
    const p=select(g,['♥2','♠2'],'ranger')
    const item=p.scoreTrace.items.find(i=>i.id===black)
    assert(item.reason.includes(priority==='hunter'?'优先猎巫刺客':priority?'优先猩红术士':'优先首领'))
    post(g)
    const game=reload(g)
    assert(E.beginBattle(game))
    assert.equal(game.rng,442428234)
    finish(game)
    const [hit]=payouts(game,black)
    assert(hit.reason.includes(victim))
    if(priority==='hunter'){
      assert.equal(hit.effects.damage,289)
      assert.equal(game.baseHp,8)
    }
    assert.equal(game.phase,phase)
    assert.equal(game.rng,2714006126)
  }
})
