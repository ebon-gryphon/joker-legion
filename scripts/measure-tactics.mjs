// Paired, single-wave trials. Only the historical guard run advances to the
// next checkpoint. No simulated outcome is used for in-game recommendations.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as E from '../src/engine.js'
import { FORMATIONS } from '../src/tactics.js'
import { playMuster } from './measure-muster.mjs'

const policies = ['spreadTraining', 'training', 'partners', 'focus']

// handIndex=0 for the untouched wave; omitted for the final ready state.
export function tacticsCheckpoint(seed, difficulty, policy, wave, handIndex) {
  let snapshot
  playMuster(seed, difficulty, policy, (g, played, complete) => {
    if (g.wave !== wave || !(handIndex == null ? complete : played === handIndex)) return
    snapshot = E.snapshotGame(g)
    return false
  })
  assert(snapshot, `Unreached checkpoint ${wave}/${handIndex ?? 'end'}: ${seed}/${difficulty}/${policy}`)
  return snapshot
}

function invariant(g) {
  const { formation, allies, ...rest } = E.snapshotGame(g)
  return { ...rest, allies: allies.map(({ x, y, campSpot, ...unit }) => unit) }
}

export function compareFormations(snapshot) {
  const baseline = E.restoreGame(snapshot)
  assert.equal(baseline?.phase, 'ready')
  const before = invariant(baseline)
  return Object.fromEntries(FORMATIONS.map(({ id }) => {
    const g = E.restoreGame(snapshot)
    if (id !== g.formation) assert(E.setFormation(g, id))
    assert.deepEqual(invariant(g), before)
    assert(E.beginBattle(g))
    while (g.phase === 'battle') E.tick(g, .25)
    const { totals, gate } = g.lastCombatReport
    const { tolls, interrupts, prevented, extraDamage, bounty } = g.tacticsReport
    return [id, {
      phase:g.phase, life:g.baseHp, losses:gate.battleDamage, deaths:totals.deaths, tolls, interrupts,
      seconds:g.waveTime, prevented, extraDamage, bounty, convoy:g.convoyTaken,
      failure:g.lifeEvents.find(e => e.failed)?.source ?? null, rng:g.rng,
    }]
  }))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const dir = resolve(process.argv[2] || 'output/mvp12/tactics')
  mkdirSync(dir, { recursive:true })
  const rows = [], summary = []
  for (const policy of policies) {
    for (const difficulty of ['standard', 'veteran']) {
      for (let seed = 1; seed <= 12; seed++) {
        playMuster(seed, difficulty, policy, (g, played, complete) => {
          if (!complete) return
          assert.equal(g.formation, 'guard')
          const result = compareFormations(E.snapshotGame(g))
          rows.push({ seed, difficulty, policy, wave:g.wave, life:g.baseHp, army:g.allies.map(u => u.jobId),
            enemies:g.schedule.map(e => e.type), ...result })
        })
      }
    }
    const batch = rows.filter(r => r.policy === policy)
    function differs(field) {
      return batch.filter(r => new Set(FORMATIONS.map(({ id }) => r[id][field])).size > 1).length
    }
    summary.push({
      policy, checkpoints:batch.length, outcomeDiffers:differs('phase'),
      lifeDiffers:differs('life'), casualtyDiffers:differs('deaths'),
      chimeDiffers:differs('tolls'), bountyDiffers:differs('bounty'),
    })
  }
  console.table(summary)
  writeFileSync(resolve(dir, 'trials.json'), JSON.stringify(rows) + '\n')
  writeFileSync(resolve(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
}
