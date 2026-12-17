import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, previewHand, deploy, beginBattle, tick, chooseReward, nextWave,
  restoreGame, snapshotGame, addUnit, JOKERS } from './engine.js'
import { damageUnit } from './combatHealth.js'
import { itemEventGroups } from './reportTelemetry.js'

const bell = (seed = 1) => createGame({seed,doctrine:'scarlet'})
const echo = row => row.id === 'red-echo'
const healedInBattle = game => game.combatLedger.itemEvents.filter(e => echo(e) && e.phase === 'battle')
function playHeart(game) {
  game.selected = [game.hand.find(c => c.suit === '♥').id]
  assert.ok(deploy(game))
  return game.lastDeploy.scoreTrace.items.find(echo).actual
}
function fight(game) {
  for (let i=0; i<650 && game.phase==='battle'; i++) tick(game,.1)
  assert.equal(game.phase,'shop')
  return snapshotGame(game)
}

test('Bell’s natural opening ♥2 reserves a heal at full health; real enemy damage spends it once across reloads',()=>{
  const game = bell()
  game.selected = [game.hand.find(c => c.suit === '♥' && c.rank === '2').id]
  const before = snapshotGame(game)
  for (let n=0; n<2; n++) assert.match(previewHand(game).scoreTrace.items.find(echo).reason,/本波可留 1 次/)
  assert.deepEqual(snapshotGame(game),before)
  const {effective,effects} = playHeart(game)
  assert.deepEqual([effective,effects.healed,effects.queued,game.healedCharge],[false,0,1,0])
  const ready = restoreGame(snapshotGame(game))
  assert.ok(beginBattle(game) && beginBattle(ready))
  const start = restoreGame(snapshotGame(game))
  while (game.phase === 'battle' && !healedInBattle(game).length) tick(game,.1)
  assert.equal(game.phase,'battle')
  const event = healedInBattle(game)[0], after = restoreGame(snapshotGame(game))
  assert.deepEqual(event.targetIds,[game.allies[0].id])
  assert.equal(event.orderId,game.lastDeploy.id)
  assert.ok(event.at>0 && Math.abs(event.effects.healed-15.2)<1e-8)
  const final = fight(game)
  for (const resumed of [ready,start,after]) assert.deepEqual(fight(resumed),final)
  assert.equal(healedInBattle(game).length,1)
  const report = restoreGame(final).lastCombatReport
  assert.equal(report.systems.find(echo).healed,event.effects.healed)
  const group = itemEventGroups(report).find(echo)
  assert.deepEqual([group.triggers,group.effective,group.effects.healed],[1,1,event.effects.healed])
  assert.equal(game.jokers.find(echo).triggers,1)
})

test('partial immediate healing spends a whole heart, leaving only the unused hearts; player life stays independent',()=>{
  const game = bell()
  const unit = addUnit(game,'knight','ally',1,{identity:{suit:'♠',rank:'8'}})
  unit.hp-=5
  game.baseHp-=2
  const stock = [...game.hand,...game.deck]
  const cards = ['♥2','♥3','♥4','♣5','♠6'].map(face=>stock.find(c=>c.suit+c.rank===face))
  const rest = stock.filter(card=>!cards.includes(card))
  game.hand = [...cards,...rest.slice(0,3)]
  game.deck = rest.slice(3)
  game.selected = cards.map(c=>c.id)
  assert.ok(deploy(game))
  const {effects} = game.lastDeploy.scoreTrace.items.find(echo).actual
  assert.deepEqual([effects.healed,effects.queued,effects.lifeHealed],[5,2,1])
  assert.ok(beginBattle(game))
  const hit = amount => damageUnit(game,unit,(unit.shield||0)+amount,0,game.enemies[0])
  hit(30)
  assert.deepEqual(healedInBattle(game).map(e=>e.effects.healed),[16])
  hit(20)
  hit(20)
  assert.deepEqual(healedInBattle(game).map(e=>e.effects.healed),[16,16])
  const group = itemEventGroups(game.combatLedger).find(echo)
  assert.deepEqual([group.triggers,group.effective,group.effects.healed],[1,1,37])
  assert.equal(game.baseHp,game.maxBaseHp-1)
})

test('a shield, enemy, reserve, mirror or lethal hit never spends a heart; a real injury keeps healing and chalice modifiers',()=>{
  const game = bell()
  for (const id of ['healer-brooch','heart-engine']) game.jokers.push({...JOKERS.find(item=>item.id===id),quantity:1,triggers:0,flash:0})
  playHeart(game)
  assert.ok(beginBattle(game))
  const unit = game.allies[0], enemy = game.enemies[0]
  const mirror = {...unit,id:'mirror',echoUntil:6}, reserve = {...unit,id:'reserve'}, dead = {...unit,id:'dead'}
  game.allies.push(mirror,dead)
  game.reserves.push(reserve)
  unit.shield = 12
  damageUnit(game,unit,12)
  for (const other of [enemy,mirror,reserve]) damageUnit(game,other,10)
  damageUnit(game,dead,dead.hp)
  assert.equal(healedInBattle(game).length,0)
  game.healedCharge=60
  damageUnit(game,unit,25,0,enemy)
  assert.deepEqual(healedInBattle(game).map(e=>e.effects.healed),[16*1.02])
  const grail = game.combatLedger.itemEvents.find(e=>e.id==='heart-engine' && e.phase==='battle')
  assert.ok(grail.effects.damage>0)
  assert.equal(grail.orderId,null)
})

test('pair rescue sees the actual sub-half-health injury before Red Echo can raise HP above half',()=>{
  const game = bell()
  game.handLevels.pair=2
  game.handBranches.pair='rescue'
  game.selected=game.hand.filter(c=>c.rank==='2' && c.suit!=='♣').map(c=>c.id)
  assert.ok(deploy(game) && beginBattle(game))
  const unit = game.allies[0]
  damageUnit(game,unit,unit.shield+unit.maxHp/2+1,0,game.enemies[0])
  const rescue = game.combatLedger.bookEvents.find(row=>row.id==='rescue')
  assert.equal(rescue.injury.hp,unit.maxHp/2-1)
  assert.equal(rescue.healed,18)
  assert.equal(healedInBattle(game)[0].effects.healed,16)
  assert.equal(unit.hp,rescue.injury.hp+18+16)
})

test('old, mismatched and impossible reservations do not grant a heal on restore',()=>{
  const game = bell()
  playHeart(game)
  for (const [count,recorded] of [[undefined,undefined],[.5,.5],[2,2],[1,0]]) {
    const saved = snapshotGame(game)
    saved.combatLedger.orders[0].scoreTrace.items.find(echo).actual.effects.queued=count
    saved.combatLedger.itemEvents.find(echo).effects.queued=recorded
    const resumed = restoreGame(saved)
    assert.ok(resumed && beginBattle(resumed))
    damageUnit(resumed,resumed.allies[0],30)
    assert.equal(healedInBattle(resumed).length,0)
  }
})

test('two hands resolve in play order; remaining heals expire with the wave',()=>{
  const game = bell(2)
  for(let i=0; i<3; i++) playHeart(game)
  assert.ok(beginBattle(game))
  for(let i=0; i<2; i++) damageUnit(game,game.allies[0],10)
  assert.deepEqual(healedInBattle(game).map(e=>e.orderId),game.combatLedger.orders.slice(0,2).map(o=>o.id))
  for (const enemy of game.enemies) damageUnit(game,enemy,enemy.hp+enemy.shield)
  fight(game)
  assert.equal(healedInBattle(game).length,2)
  assert.ok(chooseReward(game,game.rewards[0].id))
  assert.ok(nextWave(game) && beginBattle(game))
  damageUnit(game,game.allies[0],30)
  assert.equal(healedInBattle(game).length,0)
})
