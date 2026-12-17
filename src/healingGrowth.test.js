import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import { DETACHMENTS } from './recruitment.js'
import { materialShare, mergePreview } from './forge.js'
import { restedSoldier, waveChange } from './standingArmy.js'
import { grantExperience, soldierValue, trainingBonus } from './training.js'
import { acquireBuildPassive, unmodifiedBuildStat } from './buildPassives.js'
import { tacticsCheckpoint } from '../scripts/measure-tactics.mjs'

test('第三波同职升星，枪兵原有牧师副职获得一份历练治疗成长，免费集训仍为两份', () => {
  for (const [seed, start, step] of [[3, 47, 5], [4, 40, 9]]) {
    const camp = E.restoreGame(tacticsCheckpoint(seed, 'standard', 'focus', 3, 0))
    for (const id of E.recommendHand(camp)) assert(E.selectCard(camp, id))
    assert(E.deploy(camp))
    const leader = camp.allies[0], donor = camp.pendingRecruit.unit
    assert.deepEqual(leader.fusionJobs, ['pike', 'priest'])
    assert.equal(leader.heal, start)
    assert.equal(donor.heal, 0)
    const saved = E.snapshotGame(camp)
    const {kind, result} = E.pendingMerge(camp, leader.id)
    assert.equal(kind, 'promote')
    assert.equal(result.trainingGrowth.atk - leader.trainingGrowth.atk, step)
    assert.equal(result.heal, start + step)
    assert.deepEqual(E.snapshotGame(camp), saved)

    for (const choice of ['quick-fusion', 'fusion', 'training']) {
      const g = E.restoreGame(saved)
      assert(E.resolveRecruit(g, donor.id, choice, leader.id, choice === 'fusion' ? {skip:true} : undefined))
      const unit = restedSoldier(g.allies[0])
      assert.equal(unit.trainingXp, result.trainingXp)
      assert.equal(unit.level, choice === 'training' ? 1 : 2)
      assert.equal(unit.heal, start + (choice === 'training' ? 2 : 1) * step)
      assert.equal(g.rng, camp.rng)
      assert.equal(g.gold, camp.gold)
      assert.equal(E.resolveRecruit(g, donor.id, choice, leader.id), false)
      assert.deepEqual(E.restoreGame(E.snapshotGame(g)).allies, g.allies)
    }
  }
})

test('领牌不合时材料份额为零，原有治疗副职的历练与融合军规仍逐项结算', () => {
  const g = E.restoreGame(tacticsCheckpoint(7, 'standard', 'rotate', 4, 0))
  const hero = g.allies.find(u => u.jobId === 'blade' && u.fusionJobs?.[1] === 'priest')
  assert(E.selectCard(g, g.hand.find(card => card.suit === '♣' && card.rank === '7').id))
  assert(E.deploy(g))
  const donor = g.pendingRecruit.unit
  const {kind, result} = E.pendingMerge(g, hero.id)
  assert.equal(kind, 'promote')
  assert.equal(materialShare(g, hero, donor, kind), 0)
  assert.deepEqual([hero.heal, hero.buildPassiveStats.heal, hero.trainingXp], [11, 1, 6])
  assert.deepEqual([result.heal, result.buildPassiveStats.heal, result.trainingXp], [20, 2, 8])
  assert(E.resolveRecruit(g, donor.id, 'quick-fusion', hero.id))
  assert.equal(restedSoldier(hero).heal, result.heal)
})

function soldier(g, pattern, grade = 0, level = 1) {
  const face = DETACHMENTS[pattern].members[0]
  return E.addUnit(g, face.type, 'ally', level, {identity:{...face, pattern, grade}})
}

test('工坊升星时圣盾祭司副职同步历练，临时攻疗与融合军规不重复计入，经验已满不再成长', () => {
  const g = E.createGame({seed:4})
  const hero = soldier(g, 'high')
  assert(E.forgeUnit(g, hero.id, soldier(g, 'flushHouse').id, 'profession'))
  assert(acquireBuildPassive(g, 'fusion-code'))
  waveChange(hero, () => { hero.heal += 23 })
  const donor = soldier(g, 'high')
  const before = unmodifiedBuildStat(hero, 'heal')
  const gain = trainingBonus(hero.trainingXp + soldierValue(donor), 1).atk - trainingBonus(hero.trainingXp, 1).atk
  const result = E.promotionPreview(g, hero.id, donor.id)
  assert(E.promote(g, hero.id, donor.id))
  assert.equal(hero.heal, result.heal)
  assert.equal(unmodifiedBuildStat(hero, 'heal'), before + gain)
  assert.equal(restedSoldier(hero).heal, before + gain + hero.buildPassiveStats.heal)
  grantExperience(g, hero, 999)
  const capped = hero.heal
  assert(E.promote(g, hero.id, soldier(g, 'high', 0, 2).id))
  assert.equal(hero.heal, capped)
})

test('同职升星时第三职业祈愈术不增加治疗力，材料带来的新副职只继承原材料份额', () => {
  const g = E.createGame({seed:2})
  g.gold = 30
  const hero = soldier(g, 'high')
  for (const key of ['three', 'pair']) assert(E.forgeUnit(g, hero.id, soldier(g, key).id, 'profession'))
  assert(E.promote(g, hero.id, soldier(g, 'high').id))
  assert.equal(hero.heal, 0)

  const fresh = soldier(g, 'high'), donor = soldier(g, 'high')
  assert(E.forgeUnit(g, donor.id, soldier(g, 'pair').id, 'profession'))
  const base = donor.heal - donor.trainingGrowth.atk
  assert(E.promote(g, fresh.id, donor.id))
  assert.deepEqual(fresh.fusionJobs, ['blade', 'priest'])
  assert.equal(fresh.heal, Math.round(base * .8))
})

test('品质晋升与旧圣盾骑士配方仍沿用各自原有治疗份额', () => {
  const g = E.createGame({seed:5})
  g.gold = 20
  const hero = soldier(g, 'high', 4)
  assert(E.forgeUnit(g, hero.id, soldier(g, 'pair').id, 'profession'))
  const before = hero.heal
  assert(E.forgeUnit(g, hero.id, soldier(g, 'high', 4).id, 'ascend'))
  assert.equal(hero.heal, before)
  const knight = soldier(g, 'high', 0, 2), priest = soldier(g, 'pair', 0, 2)
  const preview = mergePreview(g, knight.id, priest.id, 'paladin')
  assert.equal(preview.heal, Math.round(priest.heal * .6))
  assert(E.forgeUnit(g, knight.id, priest.id, 'paladin'))
  assert.equal(knight.heal, preview.heal)
})
