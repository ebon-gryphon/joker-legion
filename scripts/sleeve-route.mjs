import assert from 'node:assert/strict'
import {snapshotGame} from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'

// Before the second reward. The shop, remaining cards and future draw all
// come from two real battles using the public recommendation policy.
export function sleeveCheckpoint() {
  let snapshot
  playMuster(4,'standard','specialists',g=>g.wave<3,false,{doctrine:'sleeve',
    onWave(g){if(g.wave===2)snapshot=snapshotGame(g)}})
  assert.equal(snapshot.phase,'shop')
  assert.equal(snapshot.rewardChosen,false)
  assert.deepEqual(snapshot.shop,['iron-banner','black-wax','pair-ink'])
  return snapshot
}
