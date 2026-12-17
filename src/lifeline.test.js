import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {damageUnit} from './combatHealth.js'
import {JOKER_BY_ID} from './campaignRules.js'
import {claimAvailableReward} from './rewardFixtures.js'

function opening(pair=false) {
  const game=E.createGame({seed:1,doctrine:'escape'})
  if (pair) {
    game.handLevels.pair=2
    game.handBranches.pair='rescue'
    game.jokers.push({...JOKER_BY_ID['red-echo']})
  }
  for (const index of pair?[1,5]:[0]) E.selectCard(game,game.hand[index].id)
  assert.ok(E.deploy(game))
  assert.ok(E.beginBattle(game))
  const unit=game.allies[0]
  return {game,unit}
}

test('活扣只在系绳者真实掉血且低于半血时收绳一次，护盾不计治疗也不消耗脱身',()=>{
  const {game,unit}=opening()
  assert.ok(E.useTrick(game,unit.id))
  const {x,cooldown}=unit, {rng}=game
  unit.shield=10
  assert.equal(damageUnit(game,unit,10),0)
  damageUnit(game,unit,unit.maxHp/2)
  assert.equal(game.tacticsReport.lifeline,undefined)
  assert.equal(unit.x,x)
  damageUnit(game,unit,1)
  assert.deepEqual(game.tacticsReport.lifeline,{unitId:unit.id,shield:27,retreat:36,saved:false})
  assert.equal(unit.lifeline,true)
  assert.equal(unit.x,x-36)
  assert.equal(unit.shield,27)
  assert.equal(unit.cooldown,cooldown)
  assert.equal(game.stats.healed,0)
  assert.equal(game.healedCharge,0)
  assert.equal(damageUnit(game,unit,28),1)
  assert.equal(unit.shield,0)
  assert.equal(unit.x,x-36)
  damageUnit(game,unit,unit.hp)
  assert.equal(unit.hp,1)
  assert.equal(unit.lifeline,undefined)
  assert.equal(game.tacticsReport.lifeline.saved,true)
  damageUnit(game,unit,1)
  assert.equal(unit.hp,0)
  assert.equal(game.rng,rng)
})

test('活扣不会因给已濒危单位系绳或仅破盾而触发，后撤以战场左界为限',()=>{
  const {game,unit}=opening()
  damageUnit(game,unit,unit.hp-20)
  assert.ok(E.useTrick(game,unit.id))
  assert.equal(game.tacticsReport.lifeline,undefined)
  unit.shield=12
  unit.x=68
  damageUnit(game,unit,12)
  assert.equal(game.tacticsReport.lifeline,undefined)
  damageUnit(game,unit,1)
  assert.equal(unit.x,60)
  assert.equal(game.tacticsReport.lifeline.retreat,8)
})

test('非致命伤按受伤瞬间判断收绳，不挤掉牌谱救护或留存红心回响',()=>{
  const {game,unit}=opening(true)
  assert.ok(E.useTrick(game,unit.id))
  const injured=unit.maxHp/2-1
  damageUnit(game,unit,unit.shield+unit.hp-injured)
  assert.equal(game.tacticsReport.lifeline.shield,18)
  assert.equal(game.combatLedger.bookEvents[0].healed,18)
  const echo=game.combatLedger.itemEvents.find(e=>e.id==='red-echo' && e.phase==='battle')
  assert.equal(echo.effects.healed,16)
  assert.equal(unit.hp,injured+34)
  assert.equal(game.stats.healed,34)
  assert.equal(game.healedCharge,34)
})

test('直接致命伤优先赤誓回生，下一击才脱身，不触发额外收绳或消耗其他治疗',()=>{
  const {game,unit}=opening(true)
  assert.ok(E.useTrick(game,unit.id))
  unit.royalWard=true
  damageUnit(game,unit,unit.hp+unit.shield)
  assert.equal(unit.royalWard,undefined)
  assert.equal(unit.lifeline,true)
  assert.equal(game.tacticsReport.lifeline,undefined)
  damageUnit(game,unit,unit.hp+unit.shield)
  assert.equal(unit.hp,1)
  assert.deepEqual(game.tacticsReport.lifeline,{unitId:unit.id,shield:0,retreat:0,saved:true})
  assert.equal(game.combatLedger.bookEvents[0].rescueState,'armed')
  assert.equal(game.combatLedger.itemEvents.some(e=>e.id==='red-echo' && e.phase==='battle'),false)
})

test('种子 4 活扣三手实战从系绳、收绳与脱身三个时点重播一致，归营后只留战报',()=>{
  const game=E.createGame({seed:4,doctrine:'escape'})
  for(let hand=0;hand<3;hand++){
    for(const id of E.recommendHand(game)) E.selectCard(game,id)
    assert.ok(E.deploy(game))
  }
  assert.ok(E.beginBattle(game))
  const control=structuredClone(game)
  const unit=game.allies[2]
  assert.ok(E.useTrick(game,unit.id))
  const states=[E.snapshotGame(game)]
  function finish(run){
    for(let i=0;i<2000 && run.phase==='battle';i++){
      E.tick(run,E.STEP)
      const rope=run.tacticsReport.lifeline
      if(run===game && rope && states.length===(rope.saved?2:1))states.push(E.snapshotGame(run))
    }
    assert.equal(run.phase,'shop')
  }
  finish(control)
  finish(game)
  assert.equal(control.stats.lost,1)
  assert.equal(game.stats.lost,0)
  assert.equal(states.length,3)
  const expected={unitId:unit.id,shield:28,retreat:36,saved:true}
  assert.deepEqual(game.lastCombatReport.tacticsReport.lifeline,expected)
  assert.ok(game.allies.every(ally=>!ally.lifeline && !ally.shield))
  for(const state of states){
    const resumed=E.restoreGame(state)
    assert.ok(resumed)
    finish(resumed)
    assert.deepEqual(E.snapshotGame(resumed),E.snapshotGame(game))
  }
  const restored=E.restoreGame(E.snapshotGame(game))
  assert.deepEqual(restored.lastCombatReport.tacticsReport.lifeline,expected)
  assert.ok(claimAvailableReward(restored))
  assert.ok(E.nextWave(restored))
  assert.equal(restored.tacticsReport.lifeline,undefined)
  assert.equal(restored.lastCombatReport,null)
  assert.equal(restored.trickUsed,false)
  for(const patch of [{shield:-1},{shield:0},{retreat:37},{saved:true},{unitId:'other'}]){
    const tampered=structuredClone(states[1])
    Object.assign(tampered.tacticsReport.lifeline,patch)
    assert.equal(E.restoreGame(tampered),null)
  }
  const invalid=E.snapshotGame(game)
  invalid.lastCombatReport.tacticsReport.lifeline.unitId='other'
  const repaired=E.restoreGame(invalid)
  assert.equal(repaired.lastCombatReport.partial,true)
  assert.deepEqual(repaired.lastCombatReport.tacticsReport.lifeline,expected)
  assert.deepEqual(E.restoreGame(E.snapshotGame(repaired)).lastCombatReport,repaired.lastCombatReport)
})
