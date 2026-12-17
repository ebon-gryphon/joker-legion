import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {wingDecisionCheckpoint} from '../scripts/wing-decision-route.mjs'
import {wingThreat,wingResult} from './wingRaid.js'
import {orderCue,bellCue} from './tacticalBrief.js'
import {spawnPosition} from './waveSchedule.js'

const before=wingDecisionCheckpoint()
const bats=before.schedule.filter(slot=>slot.type==='bat')

test('险境仅第 9–11 波两只夜翼即可分兵，其他波次与标准门槛不变',()=>{
  assert.equal(bats.length,2)
  const three=[...bats,{type:'bat',at:0}]
  for(let wave=1;wave<=13;wave++){
    const active=wave>=7 && wave<=11
    assert.equal(wingThreat(wave,bats,'veteran'),wave>=9 && wave<=11)
    assert(!wingThreat(wave,bats,'standard'))
    assert(!wingThreat(wave,bats))
    for(const difficulty of ['standard','veteran']){
      assert(!wingThreat(wave,bats.slice(1),difficulty))
      assert.equal(wingThreat(wave,three,difficulty),active)
    }
  }
})

function selectPair(){
  const g=E.restoreGame(before)
  assert(E.setOrderTarget(g,'healer'))
  for(const face of ['♥9','♦9'])assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
  return g
}

function start(echo=false,formation='guard'){
  const g=selectPair()
  assert(echo ? E.useTrick(g,'knight') : E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training','ally-54'))
  if(formation!=='guard')assert(E.setFormation(g,formation))
  assert(E.beginBattle(g))
  return g
}

function finish(g,step=.25){
  while(g.phase==='battle')E.tick(g,step)
  assert.equal(g.phase,'shop')
  return g.lastCombatReport
}

test('替嗓末手主令牧师，复令铁卫时同时封翼与拦钟援，预览不消耗戏法',()=>{
  const g=selectPair()
  const selected=E.snapshotGame(g)
  const direct=E.previewHand(g),echo=E.previewHand(g,g.selected,{secondary:'knight'})
  assert.deepEqual(direct.score,{chips:28,mult:2,total:56})
  assert.deepEqual(echo.score,direct.score)
  assert.match(orderCue(g,direct).text,/两翼各一只/)
  assert.match(orderCue(g,echo).text,/两翼转正面/)
  assert.deepEqual([bellCue(g,direct).route,bellCue(g,echo).route],['flank','guard'])
  assert.deepEqual(E.snapshotGame(g),selected)
})

test('同一手只消耗 3 军令，牧师各加 28 盾，复令另给铁卫各加 14 盾，实战和读档一致',()=>{
  assert.deepEqual(before.allies.map(u=>u.shield),[48,48,48,0,0])
  for(const echo of [false,true]){
    const g=start(echo)
    assert.equal(g.trickUsed,echo)
    assert.equal(before.energy-g.energy,3)
    const order=g.combatLedger.orders.at(-1)
    assert.deepEqual([order.key,order.target,order.secondary,order.score],['pair','healer',echo?'knight':null,56])
    assert.deepEqual([order.recruitment.recipientId,order.recruitment.xpGain],['ally-54',6])
    assert.deepEqual(g.allies.filter(u=>u.type==='healer').map(u=>u.shield),[28,28])
    assert.deepEqual(g.allies.filter(u=>u.type==='knight').map(u=>u.shield),echo?[62,62,62]:[48,48,48])
    const ids=g.enemies.filter(u=>u.type==='bat').map(u=>u.id)
    assert.equal(ids.length,2)
    assert.deepEqual(g.tacticsReport.wings,echo?[]:ids)
    assert.equal(g.tacticsReport.bellFlank.route,echo?'guard':'flank')
    for(let i=0;i<20;i++)E.tick(g,.25)
    const restored=E.restoreGame(E.snapshotGame(g))
    assert(restored)
    const report=finish(g)
    assert.deepEqual(finish(restored,E.STEP),report)
    assert.deepEqual(E.snapshotGame(restored),E.snapshotGame(g))
    assert.deepEqual(report.orders.at(-1),order)
    assert.equal(report.tacticsReport.bellFlank.ids.length,3)
    const losses=report.lifeEvents.filter(e=>e.kind==='loss')
    assert.deepEqual(losses.map(e=>[e.unitId,e.source,e.amount]),echo?[]:ids.map(id=>[id,'breach',1]))
    assert.equal(g.baseHp,echo?8:6)
    assert.equal(g.rng,3120382152)
    assert.deepEqual(E.restoreGame(E.snapshotGame(g)).lastCombatReport,report)
  }
})

test('两翼夜袭仍可换阵应对，同一批敌人不增加数量、属性或开战随机抽取',()=>{
  const guard=start()
  const stats=g=>g.enemies.map(({id,type,hp,atk,speed,period})=>[id,type,hp,atk,speed,period])
  for(const formation of ['hunt','spread']){
    const other=start(false,formation)
    assert.deepEqual(stats(other),stats(guard))
    assert.equal(other.rng,guard.rng)
    assert.equal(other.tacticsReport.wings,undefined)
    assert.equal(wingResult(finish(other)),'')
    assert.equal(other.baseHp,before.baseHp)
  }
})

test('险境旧交战档两只夜翼仍按原始正面队列继续，读档不会中途补加侧袭',()=>{
  // Before the veteran rule, two bats kept their original formation slots
  // and the battle had no committed wing IDs. Reproduce that save shape.
  const old=E.snapshotGame(start())
  delete old.tacticsReport.wings
  old.enemies.forEach((unit,i)=>{
    if(unit.type==='bat')Object.assign(unit,spawnPosition(old.schedule,i,old.wave))
  })
  const g=E.restoreGame(old)
  assert(g)
  assert.deepEqual(g.enemies,old.enemies)
  assert.equal(g.rng,old.rng)
  assert.equal(g.tacticsReport.wings,undefined)
  const report=finish(g)
  assert.equal(report.tacticsReport.wings,undefined)
  assert.equal(wingResult(report),'')
})
