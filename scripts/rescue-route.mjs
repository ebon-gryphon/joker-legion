import assert from 'node:assert/strict'
import * as E from '../src/engine.js'
import {initOnboarding} from '../src/onboarding.js'

// A legal shop checkpoint for both the engine replay and desktop acceptance.
export function firstRescueCamp(){
  const game=E.createGame({seed:1,doctrine:'iron',runId:'rescue-camp-seed-1'})
  initOnboarding(game,{enabled:false})
  for(let hand=0;hand<2;hand++){
    assert.ok(E.selectCard(game,game.hand[0].id))
    assert.ok(E.deploy(game))
  }
  assert.ok(E.beginBattle(game))
  while(game.phase==='battle') E.tick(game,.25)
  assert.equal(game.phase,'shop')
  assert.ok(game.lastCombatReport.units.some(u=>u.taken>0))
  assert.ok(game.allies.length && game.allies.every(u=>u.hp===u.maxHp))
  return game
}
