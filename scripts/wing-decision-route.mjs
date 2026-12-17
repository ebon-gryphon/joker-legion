import assert from 'node:assert/strict'
import {snapshotGame} from '../src/engine.js'
import {playMuster} from './measure-muster.mjs'

// Replay the campaign up to the last decision. No cards, units, positions or
// combat outcomes are injected into either the engine or the browser.
export function wingDecisionCheckpoint() {
  let checkpoint
  playMuster(8,'veteran','specialists',(game,played,done)=>{
    if(game.wave!==10 || played!==2 || done)return
    checkpoint=snapshotGame(game)
    return false
  },false,{doctrine:'voice'})
  assert(checkpoint,'替嗓种子 8 未到达第十波第三手')
  return checkpoint
}
