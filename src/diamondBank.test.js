import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {faceOf} from './gameState.js'
import {diamondGold} from './itemEffects.js'
import {actualEffectText,itemEventGroups} from './reportTelemetry.js'

const bank=row=>row.id==='diamond-bank'
const make=(seed=41,doctrine='sleeve')=>E.createGame({seed,doctrine,difficulty:'veteran'})
const reload=g=>E.restoreGame(E.snapshotGame(g))
const opening=[['♦7','♣7'],['♥A','♣2','♦3','♦5','♠4'],['♣10','♦10']]
function select(g,faces) {
  for(const face of faces)assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===face).id))
}
function battle(g) {
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  assert.equal(g.phase,'shop')
}

test('夹层险境 41 的三手镀金与实际余额逐手一致，战报只归入这 4 金，交战及战后读档不重发',()=>{
  const g=make()
  for(const [i,faces] of opening.entries()){
    select(g,faces)
    const before=E.snapshotGame(g),plan=E.previewHand(g),trace=plan.scoreTrace
    const row=trace.items.find(bank),gold=[1,2,1][i]
    assert.deepEqual(E.snapshotGame(g),before)
    assert.equal(row.potential.gold,gold)
    assert.equal(row.actual,null)
    assert.equal(trace.finalScore,[48,220,60][i])
    assert(E.deploy(g))
    assert.equal(g.gold-before.gold,gold)
    assert.equal(g.stats.goldEarned-before.stats.goldEarned,gold)
    assert.equal(g.rng,[1951871948,688200608,3719496564][i])
    const resolved=g.lastDeploy.scoreTrace
    assert.deepEqual(resolved.items.find(bank).actual.effects,{gold})
    assert(!resolved.steps.some(s=>s.itemId==='diamond-bank'))
    const order=g.combatLedger.orders.at(-1)
    const event=g.combatLedger.itemEvents.filter(e=>bank(e) && e.orderId===order.id)
    assert.equal(event.length,1)
    assert.equal(event[0].effects.gold,gold)
    assert.deepEqual(order.scoreTrace.items.find(bank).actual,resolved.items.find(bank).actual)
  }
  assert.equal(g.jokers.find(bank).triggers,3)
  assert(E.beginBattle(g))
  E.tick(g,.25)
  const mid=reload(g)
  for(const run of [g,mid])while(run.phase==='battle')E.tick(run,.25)
  assert.deepEqual(mid.lastCombatReport,g.lastCombatReport)
  for(const run of [g,mid,reload(mid)]) {
    assert.deepEqual([run.phase,run.rng,run.gold,run.lastCombatReport.totals.kills],['shop',616683111,29,9])
    const group=itemEventGroups(run.lastCombatReport).find(bank)
    assert.deepEqual([group.triggers,group.effective,group.effects.gold],[3,3,4])
    assert.equal(actualEffectText(group.effects),'实得金币 4')
  }
})

test('五张方片同花只获三金，随打未计分的方片不触发，未持有不记事件',()=>{
  for(const [g,cards,expected] of [
    [make(36),['♦Q','♦J','♦2','♦3','♦6'],3],
    [make(),['♥A','♦5'],0],
    [make(41,'iron'),['♦7','♣7'],null],
  ]){
    select(g,cards)
    const before=g.gold,trace=E.previewHand(g).scoreTrace
    assert(E.deploy(g))
    assert.equal(g.gold-before,expected ?? 0)
    if(expected===null){
      assert(!trace.items.some(bank))
      assert(!g.combatLedger.itemEvents.some(bank))
      continue
    }
    assert.equal(diamondGold(trace.scoringCards),expected)
    const preview=trace.items.find(bank)
    assert.equal(preview.applied,expected>0)
    assert.match(preview.reason,expected?/已封顶/:/随打/)
    if(expected){
      const actual=g.lastDeploy.scoreTrace.items.find(bank).actual
      assert.equal(actual.triggered,true)
      assert.equal(actual.effects.gold,expected)
    }else{
      assert(!g.lastDeploy.scoreTrace.items.some(bank))
      assert(!g.combatLedger.itemEvents.some(bank))
    }
    assert.equal(g.jokers.find(bank).triggers,Number(expected>0))
  }
})

test('1.13 已结算的夹层旧档不追发、不补写历史事件',()=>{
  const g=make()
  select(g,opening[0])
  assert(E.deploy(g))
  const saved=E.snapshotGame(g)
  for(const {scoreTrace} of [saved.lastDeploy,...saved.combatLedger.orders])
    scoreTrace.items=scoreTrace.items.filter(item=>!bank(item))
  saved.combatLedger.itemEvents=saved.combatLedger.itemEvents.filter(e=>!bank(e))
  const r=E.restoreGame(saved)
  assert.equal(r.gold,9)
  assert.equal(r.stats.goldEarned,1)
  assert.equal(r.jokers.find(bank).triggers,1)
  assert(!r.combatLedger.itemEvents.some(bank))
  assert(!r.lastDeploy.scoreTrace.items.some(bank))
})

test('满编未安置时没有入账，旧合同与新合同恢复后均在确认时支付一次',()=>{
  const g=make()
  for(const faces of opening){select(g,faces);assert(E.deploy(g))}
  battle(g)
  assert(E.chooseReward(g,'extra-hand'))
  assert(E.nextWave(g))
  for(const faces of [['♣7','♠6','♠7','♦6'],['♦4','♦2','♦5','♦A','♣3']]){
    select(g,faces)
    assert(E.deploy(g))
  }
  select(g,['♠10','♠Q','♣Q','♦10'])
  const before=g.gold
  assert(E.deploy(g))
  assert.equal(g.gold,before)
  for (const legacy of [true,false]){
    const save=E.snapshotGame(g),trace=save.pendingRecruit.preview.scoreTrace
    if(legacy)trace.items=trace.items.filter(item=>!bank(item))
    const run=E.restoreGame(save),p=run.pendingRecruit
    assert.equal(run.gold,before)
    assert(E.resolveRecruit(run,p.unit.id,'training',p.preview.trainerId))
    assert(!E.resolveRecruit(run,p.unit.id,'training',p.preview.trainerId))
    const r=reload(run)
    assert.equal(r.gold,before+1)
    assert.equal(r.lastDeploy.scoreTrace.items.find(bank).actual.effects.gold,1)
    assert.equal(r.combatLedger.itemEvents.filter(e=>bank(e) && e.orderId===r.lastDeploy.id).length,1)
  }
})
