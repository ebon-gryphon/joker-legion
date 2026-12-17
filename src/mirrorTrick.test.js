import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createGame, beginBattle, nextWave, deploy, recommendHand, useTrick, tick,
  addUnit, snapshotGame, restoreGame, FIELD_LIMIT, STEP,
} from './engine.js'
import { claimAvailableReward } from './rewardFixtures.js'
import { displayName } from './soldierIdentity.js'
import { unitStep } from './combatActions.js'
import { damageUnit, settleDeaths } from './combatHealth.js'

const mirror = report => report.systems.find(row => row.id === 'mirror')
function finish(game) {
  while (game.phase === 'battle') tick(game,.25)
  assert.equal(game.phase,'shop')
}

function secondWave() {
  const game = createGame({seed:37,doctrine:'arcane'})
  const play = () => {
    game.selected = recommendHand(game)
    assert.ok(deploy(game))
  }
  play();play();play()
  assert.ok(beginBattle(game))
  finish(game)
  assert.ok(claimAvailableReward(game))
  assert.ok(nextWave(game))
  play();play()
  assert.equal(game.allies.length, FIELD_LIMIT)
  assert.ok(beginBattle(game))
  tick(game,2);tick(game,1)
  return game
}

test('满编双面跟随真实交战，不占兵位，独立归因伤害和击杀，触发前后续档无重复', () => {
  const game = secondWave()
  const soldier = game.allies.find(u=>u.jobId==='pike')
  const ids = game.allies.map(u=>u.id), rng = game.rng
  assert.equal(useTrick(game,game.enemies[0].id),false)
  assert.ok(useTrick(game,soldier.id))
  assert.equal(game.rng,rng)
  assert.equal(soldier.mirrorUntil,game.time+6)
  assert.deepEqual(game.allies.map(u=>u.id),ids)
  assert.equal(useTrick(game,game.allies[0].id),false)
  const before = restoreGame(snapshotGame(game))
  assert.equal(before.allies.find(u=>u.id===soldier.id).mirrorUntil,soldier.mirrorUntil)
  tick(game,1)
  assert.ok(mirror(game.combatLedger).damage>0)
  const during = restoreGame(snapshotGame(game))
  assert.ok(during)
  finish(game)
  const report = game.lastCombatReport, row = mirror(report)
  assert.equal(row.name,'镜中替身 · '+displayName(soldier))
  assert.equal(row.damage,63)
  assert.equal(row.kills,1)
  assert.equal(report.units.length,FIELD_LIMIT)
  assert.equal(report.units.reduce((sum,u)=>sum+u.damage,0)+row.damage,report.totals.damage)
  assert.equal(report.units.reduce((sum,u)=>sum+u.kills,0)+row.kills,report.totals.kills)
  assert.ok(game.allies.every(u=>u.mirrorUntil===undefined))
  for (const restored of [before,during]) {
    assert.equal(useTrick(restored,soldier.id),false)
    finish(restored)
    assert.deepEqual(snapshotGame(restored),snapshotGame(game))
  }
})

test('满编镜附牧师在同一场交战中既能跟随普攻，也能按缺血量截断治疗', () => {
  const game = secondWave(), priest = game.allies[2]
  assert.equal(priest.jobId,'priest')
  assert.ok(useTrick(game,priest.id))
  finish(game)
  const report = game.lastCombatReport, row = mirror(report)
  assert.equal(row.damage,52)
  assert.ok(Math.abs(row.healed-4.6)<1e-8)
  assert.ok(row.healed<priest.heal)
  assert.equal(report.units.reduce((sum,u)=>sum+u.healed,0)+row.healed,report.totals.healed)
})

function duel() {
  const game = createGame({seed:4,doctrine:'arcane'})
  for (let i=0;i<FIELD_LIMIT;i++) addUnit(game,'knight','ally')
  assert.ok(beginBattle(game))
  const actor = game.allies[0], foe = game.enemies[0]
  actor.talents = []
  actor.cooldown = 0
  Object.assign(foe,{x:actor.x+10,y:actor.y,hp:500,maxHp:500})
  assert.ok(useTrick(game,actor.id))
  return {game,actor,foe}
}

test('镜附只追加一次基础攻击，先扣真实护盾，不重复职业攻击、计数或随机抽取', () => {
  const {game,actor,foe} = duel(), rng = game.rng
  foe.shield = actor.atk+4
  unitStep(game,actor,STEP)
  assert.equal(actor.attacks,1)
  assert.equal(foe.shield,0)
  assert.equal(foe.hp,foe.maxHp-actor.atk+4)
  assert.equal(mirror(game.combatLedger).damage,actor.atk-4)
  assert.equal(game.effects.filter(e=>e.kind==='mirror').length,1)
  assert.equal(game.rng,rng)
})

test('原攻击击杀时镜附不对尸体追加伤害，也不改打其他敌人', () => {
  const {game,actor,foe} = duel()
  foe.hp = 1
  unitStep(game,actor,STEP)
  assert.equal(foe.hp,0)
  assert.equal(mirror(game.combatLedger),undefined)
  assert.equal(game.effects.some(e=>e.kind==='mirror'),false)
  assert.equal(game.combatLedger.units.find(r=>r.unitId===actor.id).damage,1)
})

test('满编镜附在六秒边界、阵亡、提前守住归队时结束，不会变成永久效果', () => {
  const {game,actor} = duel()
  tick(game,2);tick(game,2);tick(game,2-STEP)
  assert.ok(actor.mirrorUntil>game.time)
  tick(game,STEP)
  assert.equal(actor.mirrorUntil,undefined)
  const dropped = duel()
  damageUnit(dropped.game,dropped.actor,10000)
  settleDeaths(dropped.game)
  assert.equal(dropped.game.casualties[0].id,dropped.actor.id)
  assert.equal(dropped.game.casualties[0].mirrorUntil,undefined)
  const early = secondWave()
  tick(early,2);tick(early,2)
  assert.ok(useTrick(early,early.allies[0].id))
  const until = early.allies[0].mirrorUntil
  finish(early)
  assert.ok(early.time<until)
  assert.ok(early.allies.every(u=>u.mirrorUntil===undefined))
  assert.ok(restoreGame(snapshotGame(early)))
})

test('普通旧档不需要新增字段，非法镜附期限、错误阵营、重复和混合双分身均拒绝恢复', () => {
  const game = secondWave()
  assert.ok(restoreGame(snapshotGame(game)))
  assert.ok(useTrick(game,game.allies[0].id))
  for (const tamper of [
    g=>{ g.allies[0].mirrorUntil = g.time },
    g=>{ g.allies[0].mirrorUntil = g.time+7 },
    g=>{ g.allies[0].mirrorUntil = null },
    g=>{ g.allies[1].mirrorUntil = g.time+3 },
    g=>{ g.allies[0].echoUntil = g.time+3 },
    g=>{ g.enemies[0].mirrorUntil = g.time+1 },
    g=>{ g.trickUsed = false },
  ]) {
    const save = snapshotGame(game)
    tamper(save)
    assert.equal(restoreGame(save),null)
  }
})
