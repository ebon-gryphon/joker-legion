// Same hand and recipient, swapped lead only. All battles start immediately
// after quick fusion. Do not use these battle outcomes to recommend a card.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as E from '../src/engine.js'
import { REGIMENTS, leadingCard } from '../src/orders.js'
import { professionJobs } from '../src/professionFusion.js'
import { playMuster, summarize } from './measure-muster.mjs'
import { tacticsCheckpoint } from './measure-tactics.mjs'

// handIndex is the number of hands already played. targets are zero-based
// indexes in the checkpoint's lineup, not screen positions.
export const growthCases = [
  { seed:3, difficulty:'standard', policy:'rotate', wave:6, handIndex:1, targets:[1] },
  { seed:16, difficulty:'standard', policy:'partners', wave:3, handIndex:1, targets:[2, 3] },
]

function stats(unit) {
  const { id, suit, rank, grade, atk, maxHp, trainingXp } = unit
  return { id, suit, rank, grade, atk, maxHp, trainingXp, regimentSuit:REGIMENTS[unit.type].suit, jobs:professionJobs(unit) }
}

export function compareGrowth(scenario) {
  const { seed, difficulty, policy, wave, handIndex, targets } = scenario
  const snapshot = scenario.checkpoint ?? tacticsCheckpoint(seed, difficulty, policy, wave, handIndex)
  const ids = E.recommendHand(E.restoreGame(snapshot))
  assert.equal(ids.length, 2)
  let common
  const trials = []
  for (const target of targets) {
    for (const selection of [ids, [...ids].reverse()]) {
      const g = E.restoreGame(snapshot)
      const { gold, energy } = g
      const leaderBefore = stats(g.allies[target])
      assert.equal(leaderBefore.jobs.length, 1)
      assert(g.allies.some(u => u.hp > 0 && professionJobs(u).length > 1))
      const cards = selection.map(id => {
        const card = g.hand.find(c => c.id === id)
        assert(E.selectCard(g, id))
        return card.suit + card.rank
      })
      const preview = E.previewHand(g)
      assert.equal(preview.key, 'pair')
      const lead = leadingCard(preview.scoreTrace.scoringCards)
      assert.equal(lead.id, selection[0])
      assert(E.deploy(g))
      // The cardSlot signature records the lead. Compare every other field,
      // including identity, talents, stats, grade and randomized cooldown.
      const { cardSlot, ...donor } = g.pendingRecruit.unit
      assert.equal(cardSlot, cards[0])
      const score = g.pendingRecruit.preview.score.total
      assert.equal(score, preview.score.total)
      assert(E.resolveRecruit(g, donor.id, 'quick-fusion', leaderBefore.id))
      const leaderAfter = stats(g.allies.find(u => u.id === leaderBefore.id))
      assert.equal(leaderAfter.jobs.length, 2)
      const control = { donor, score, energyCost:energy-g.energy, goldCost:gold-g.gold, rngBeforeBattle:g.rng }
      common ??= control
      assert.deepEqual(control, common)
      assert(E.beginBattle(g))
      while (g.phase === 'battle') E.tick(g, .25)
      trials.push({
        target, cards, cardSlot, aligned:leaderBefore.regimentSuit === lead.suit, leaderBefore, leaderAfter,
        phase:g.phase, life:g.baseHp, deaths:g.lastCombatReport.totals.deaths,
        seconds:Number(g.waveTime.toFixed(2)), rngAfterBattle:g.rng,
      })
    }
    const [match, miss] = [true, false].map(aligned => trials.find(t => t.target === target && t.aligned === aligned))
    assert(match && miss)
    assert.deepEqual(match.leaderBefore, miss.leaderBefore)
    assert.deepEqual(match.leaderAfter.jobs, miss.leaderAfter.jobs)
    assert.equal(match.leaderAfter.trainingXp, miss.leaderAfter.trainingXp)
    assert(match.leaderAfter.atk > miss.leaderAfter.atk && match.leaderAfter.maxHp > miss.leaderAfter.maxHp)
  }
  return { ...scenario, ...common, trials }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const cases = growthCases.map(compareGrowth)
  const rows = [], summary = []
  for (const policy of ['rotate', 'partners']) {
    for (const difficulty of ['standard', 'veteran']) {
      for (const alignLead of [false, true]) {
        const batch = Array.from({ length:12 }, (_, i) => ({
          ...playMuster(i+1, difficulty, policy, undefined, alignLead), alignLead,
        }))
        rows.push(...batch)
        summary.push({ ...summarize(batch), difficulty, alignLead })
      }
    }
  }
  console.table(summary)
  const dir = resolve(process.argv[2] || 'output/growth')
  mkdirSync(dir, { recursive:true })
  writeFileSync(resolve(dir, 'data.json'), JSON.stringify({ cases, summary, rows }, null, 2) + '\n')
}
