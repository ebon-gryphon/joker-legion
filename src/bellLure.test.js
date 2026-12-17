import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {lurePlan,recallTarget,lureOutcome} from './lure.js'
import {combatSummary,validCombatRecord} from './combatStats.js'
import {BOSS_TYPES} from './bossRules.js'
import {lureCheckpoint} from '../scripts/lure-route.mjs'

test('铃铛只拉回已绕过实际前排的普通敌军，正面、贴身、同线和两位首领仍停在旧落点',()=>{
  const front={hp:1,x:460,y:225}
  const g={allies:[{hp:0,x:600,y:200},front,{hp:40,x:460,y:295}]}
  const unit=(x,type='raider')=>({x,type,hp:1,y:152})
  const old=structuredClone(g)
  for (const [x,toX,recall] of [[850,485,false],[470,470,false],[460,460,false],[459,485,true],[60,485,true]]) {
    assert.deepEqual(lurePlan(g,unit(x)),{front,toX,toY:225,recall})
  }
  for (const type of BOSS_TYPES) for (const x of [120,460,475,850]) {
    assert.deepEqual(lurePlan(g,unit(x,type)),{front,toX:Math.min(x,485),toY:225,recall:false})
  }
  assert.equal(lurePlan({allies:[{...front,x:990}]},unit(200)).toX,1000)
  assert.equal(lurePlan({allies:[{...front,hp:0}]},unit(200)),null)
  assert.equal(lurePlan(g,{...unit(200),hp:0}),null)
  assert.deepEqual(g,old)
})

const {snapshot,enemyId,frontId}=lureCheckpoint()
function finish(g,dt) {
  while (g.phase==='battle') E.tick(g,dt)
  assert.equal(g.phase,'shop')
  return g.lastCombatReport.lifeEvents.filter(e=>e.kind==='loss').map(e=>e.unitId)
}

test('险境 41 第七波，铃铛从侧翼引回夜翼，实际击杀一名，另一名正常突破，飞行中读档不重施',()=>{
  const g=E.restoreGame(snapshot),control=E.restoreGame(snapshot)
  const target=g.enemies.find(u=>u.id===enemyId)
  const front=g.allies.find(u=>u.id===frontId)
  assert.deepEqual([enemyId,frontId],['enemy-2875','ally-59'])
  assert.deepEqual(g.tacticsReport.wings,[enemyId,'enemy-2877'])
  assert(target.x<front.x && target.hp>0)
  const {x,y,hp}=target
  assert(E.useTrick(g,enemyId))
  assert.deepEqual([target.x,target.y,target.hp,g.rng],[x,y,hp,snapshot.rng])
  assert.deepEqual(target.lure,{at:g.time,fromX:x,fromY:y,toX:front.x+25,toY:front.y})
  const event={unitId:enemyId,type:'bat',recall:true}
  assert.deepEqual(g.tacticsReport.lure,event)
  const cast=E.snapshotGame(g)
  assert.equal(E.useTrick(g,'enemy-2877'),false)
  assert.deepEqual(E.snapshotGame(g),cast)
  E.tick(g,10*E.STEP)
  assert.equal(target.x,x)
  E.tick(g,5*E.STEP)
  assert(target.x>x && target.x<target.lure.toX && target.hp>0)
  const mid=E.snapshotGame(g)
  E.tick(g,E.STEP)
  assert.equal(target.hp,0)
  assert(!target.breached)
  assert.deepEqual(finish(g,E.STEP),['enemy-2877'])
  assert.deepEqual(finish(control,.25),[enemyId,'enemy-2877'])
  assert.deepEqual([g.baseHp,control.baseHp],[3,2])
  assert.equal(control.tacticsReport.lure,undefined)
  assert.deepEqual(g.lastCombatReport.tacticsReport.lure,event)
  assert.equal(g.rng,control.rng)
  for (const state of [cast,mid]) {
    const restored=E.restoreGame(state)
    assert(restored)
    assert.equal(E.useTrick(restored,'enemy-2877'),false)
    finish(restored,.25)
    assert.deepEqual(E.snapshotGame(restored),E.snapshotGame(g))
  }
  const shop=E.restoreGame(E.snapshotGame(g))
  assert.deepEqual(shop.lastCombatReport.tacticsReport.lure,event)
  assert(E.chooseReward(shop,shop.rewards[0].id))
  assert(E.nextWave(shop))
  assert.equal(shop.tacticsReport.lure,undefined)
  assert.equal(shop.trickUsed,false)
})

test('铃铛不能追回已突破的夜翼，选失效对象不消耗本波戏法',()=>{
  const g=E.restoreGame(snapshot)
  E.tick(g,1.5)
  assert(g.lifeEvents.some(e=>e.kind==='loss' && e.unitId===enemyId))
  const before=E.snapshotGame(g)
  assert.equal(E.useTrick(g,enemyId),false)
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.useTrick(g,g.enemies[0].id))
})

test('标准 45 终幕实际钟援从侧翼被引回后遭击杀，不改原路线、召唤次数和牌序',()=>{
  const {snapshot,enemyId}=lureCheckpoint(45,12,'standard')
  const g=E.restoreGame(snapshot),control=E.restoreGame(snapshot)
  assert.equal(g.tacticsReport.bellFlank.route,'flank')
  assert.equal(g.tacticsReport.bellFlank.ids[0],enemyId)
  assert(E.useTrick(g,enemyId))
  for (const game of [g,control]) {
    while (game.phase==='battle') E.tick(game,.25)
    assert.equal(game.phase,'won')
    assert.deepEqual(game.tacticsReport.bellFlank,snapshot.tacticsReport.bellFlank)
    assert.equal(game.tacticsReport.tolls,2)
  }
  const events=game=>game.lastCombatReport.lifeEvents.filter(e=>e.unitId===enemyId).map(e=>e.kind)
  assert.deepEqual(events(control),['bell-summon','loss','bell-breach'])
  assert.deepEqual(events(g),['bell-summon','bell-kill'])
  assert.deepEqual([control.baseHp,g.baseHp],[11,12])
  assert.equal(g.rng,control.rng)
  assert.deepEqual(g.deck,control.deck)
  assert.deepEqual(g.hand,control.hand)
})

test('越线提示与引回目标同源，旧交战档保留牵引，拒绝篡改的目标和战报',()=>{
  const g=E.restoreGame(snapshot)
  assert.equal(recallTarget(g).id,enemyId)
  assert(E.useTrick(g,enemyId))
  assert.equal(recallTarget(g),null)
  assert.equal(combatSummary(g).lureResult,'active')
  const cast=E.snapshotGame(g)
  for(const change of [{unitId:'ally-59'},{unitId:'enemy-2877'},{type:'raider'},{type:'bogus'},{recall:1}]){
    const bad=structuredClone(cast)
    Object.assign(bad.tacticsReport.lure,change)
    assert.equal(E.restoreGame(bad),null)
  }
  const old=structuredClone(cast)
  delete old.tacticsReport.lure
  const legacy=E.restoreGame(old)
  assert(legacy)
  assert.equal(recallTarget(legacy),null)
  assert.deepEqual(finish(legacy,.25),finish(g,.25))
  assert.equal(legacy.lastCombatReport.lureResult,undefined)
  assert.deepEqual(legacy.lastCombatReport.totals,g.lastCombatReport.totals)
  assert.equal(legacy.rng,g.rng)
  const shop=E.snapshotGame(g)
  assert.equal(E.restoreGame(shop).lastCombatReport.lureResult,'killed')
  for(const result of ['active','won',false]){
    shop.lastCombatReport.lureResult=result
    assert.equal(validCombatRecord(shop.lastCombatReport),false)
    // Broken optional telemetry falls back to a partial report, not a lost run.
    const repaired=E.restoreGame(shop)
    assert.equal(repaired.lastCombatReport.partial,true)
    assert.equal(repaired.lastCombatReport.lureResult,'unresolved')
    assert.deepEqual([repaired.rng,repaired.baseHp,repaired.phase],[g.rng,g.baseHp,'shop'])
  }
})

test('诱敌战报只按原目标判定，旁人的击杀和突破不计入，留场与超时分列',()=>{
  const g={tacticsReport:{lure:{unitId:enemyId}},lifeEvents:[{unitId:'enemy-2877',kind:'loss',source:'breach'}]}
  const ledger={creditedKills:['enemy-2877'],ended:true}
  assert.equal(lureOutcome(g,ledger),'unresolved')
  g.waveTimeout={unitIds:[enemyId]}
  assert.equal(lureOutcome(g,ledger),'timeout')
  delete g.waveTimeout
  g.lifeEvents.push({unitId:enemyId,kind:'loss',source:'breach'})
  assert.equal(lureOutcome(g,ledger),'breached')
})
