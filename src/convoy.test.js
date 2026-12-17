import {claimTestReward, setTestRewardShelf, claimAvailableReward} from './rewardFixtures.js'
import { fixtureCompany } from './armyFixtures.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, beginBattle, selectCard, recommendHand, previewHand, deploy, tick, snapshotGame, restoreGame, nextWave, chooseReward } from './engine.js'
import { endWave } from './campaign.js'
import { activeWagon, hasConvoy } from './convoy.js'

function camp() {
  const game = createGame({ seed: 3 })
  fixtureCompany(game, 'knight')
  return game
}
function advanceTo(game, seconds) {
  while (game.phase === 'battle' && game.waveTime < seconds) tick(game, .1)
}

test('the best eligible cart pays automatically and exactly once across save and reload', () => {
  for (const [score,time,id,bonus] of [[39,8,null,0],[40,3,'scout',3],[99,3,'scout',3],[100,8,'payroll',7]]) {
    let g=camp()
    g.preparedScore=score
    const purse=g.gold
    selectCard(g,g.hand[0].id)
    assert.ok(beginBattle(g));assert.deepEqual(g.selected,[])
    advanceTo(g,1)
    g=restoreGame(snapshotGame(g))
    if (id==='payroll') {advanceTo(g,6);assert.equal(g.convoyTaken,null)}
    advanceTo(g,time)
    assert.equal(g.convoyTaken,id);assert.equal(g.gold,purse+bonus)
    assert.equal(deploy(g),false)
    g=restoreGame(snapshotGame(g))
    advanceTo(g,12)
    assert.equal(g.gold,purse+bonus)
    advanceTo(g,120)
    assert.equal(g.phase,'shop')
    assert.equal(g.gold,purse+bonus+10)
    assert.ok(claimTestReward(g,'supply'));assert.ok(nextWave(g))
    assert.equal(g.convoyTaken,null);assert.equal(g.preparedScore,0)
  }
})

test('low scores still issue normal orders, arrivals use exclusive simulation windows, old waves stay playable', () => {
  const g = camp()
  selectCard(g,g.hand[0].id)
  const score = previewHand(g).score.total
  assert.ok(deploy(g));assert.equal(g.preparedScore,score)
  beginBattle(g)
  for (const [time, expected] of [[1.99,null],[2,'scout'],[6.99,'scout'],[7,'payroll'],[15,null]]) {
    g.waveTime = time
    assert.equal(activeWagon(g)?.id ?? null, expected)
  }
  g.waveTime = 4
  selectCard(g, g.hand[0].id)
  const gold = g.gold
  assert.equal(previewHand(g).canDeploy,false)
  assert.equal(deploy(g),false); assert.equal(g.gold,gold)
  assert.ok(!g.schedule.some(s => s.convoyGuard))
  const old = snapshotGame(camp())
  delete old.convoyTaken
  old.schedule = old.schedule.filter(s => !s.convoyGuard)
  const restored = restoreGame(old)
  assert.ok(restored); assert.equal(hasConvoy(restored), true)
  assert.equal(restoreGame({ ...old, convoyTaken:'fake' }), null)
})

test('seed 43 earns the same heavy cart with two or three recommended hands, including fast clears and reloads', () => {
  for (const hands of [2,3]) {
    const game = createGame({seed:43,doctrine:'iron',difficulty:'standard'})
    for (let i=0; i<hands; i++) {
      for (const id of recommendHand(game)) selectCard(game,id)
      assert.ok(deploy(game))
    }
    assert.equal(game.preparedScore,324)
    assert.ok(beginBattle(game))
    advanceTo(game,6)
    assert.equal(game.phase,'battle')
    assert.equal(game.convoyTaken,null)
    const fast = restoreGame(snapshotGame(game))
    advanceTo(game,60)
    while (fast.phase === 'battle') tick(fast,2)
    assert.equal(game.phase,'shop')
    assert.equal(game.waveTime < 7,hands===3)
    assert.deepEqual([game.convoyTaken,game.gold,game.stats.goldEarned],['payroll',25,17])
    assert.deepEqual(game.lastCombatReport.tacticsReport.convoy,{id:'payroll',name:'军饷重车',gold:7,early:hands===3})
    assert.deepEqual(game.lastCombatReport.economy.gold,{base:10,bounty:0,wages:0,total:10,balance:25})
    const expected = snapshotGame(game)
    assert.deepEqual(snapshotGame(fast),expected)
    const shop = restoreGame(expected)
    endWave(shop)
    assert.deepEqual(snapshotGame(shop),expected)
    assert.ok(claimTestReward(shop,'supply'))
    assert.ok(nextWave(shop))
    assert.equal(shop.tacticsReport.convoy,undefined)
    assert.equal(shop.convoyTaken,null)
  }
})

test('an early clear pays only the highest eligible cart in waves one and two, never an expired cart', () => {
  for (const [wave,score,time,id,gold] of [
    [1,39,0,null,0], [2,40,0,'scout',3], [1,99,0,'scout',3], [2,100,0,'payroll',7],
    [3,200,0,null,0], [1,99,7,null,0], [2,100,15,null,0],
  ]) {
    const g=camp()
    g.wave=wave
    g.schedule=[]
    g.preparedScore=score
    assert.ok(beginBattle(g))
    g.waveTime=time
    const purse=g.gold
    tick(g,.1)
    assert.equal(g.phase,'shop')
    assert.equal(g.convoyTaken,id)
    assert.equal(g.gold,purse+gold+8+wave*2)
    assert.equal(g.lastCombatReport.tacticsReport.convoy?.gold,gold || undefined)
  }
})

test('a real defeat before the cart arrives receives no early payout', () => {
  const g=camp()
  g.baseHp=0
  g.preparedScore=100
  const purse=g.gold
  assert.ok(beginBattle(g))
  g.enemies[0].x=54
  tick(g,.1)
  assert.equal(g.phase,'lost')
  assert.equal(g.convoyTaken,null)
  assert.equal(g.gold,purse)
  assert.equal(g.lastCombatReport.tacticsReport.convoy,undefined)
})
