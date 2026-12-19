// Legal full-roster checkpoints shared by the UI checks and settlement tests.
import assert from 'node:assert/strict'
import * as E from '../src/engine.js'
import {campaign} from './measure-signature-builds.mjs'
import {place} from './measure-gold-play.mjs'
import {availableHands} from '../src/handRoutes.js'
import {claimAvailableReward} from '../src/rewardFixtures.js'

function elite(seed,recruitId){
  let checkpoint
  campaign('escape',seed,'elite',{placeElite(game,policy){
    if(game.pendingRecruit.unit.id===recruitId)checkpoint=E.snapshotGame(game)
    place(game,policy,{})
  }})
  assert(checkpoint)
  return checkpoint
}

function paladin(){
  const game=E.createGame({seed:10,doctrine:'escape',difficulty:'veteran'})
  for(const pattern of ['fullHouse','high','high','high','high','pair']){
    if(!game.handsLeft){
      assert(E.beginBattle(game))
      while(game.phase==='battle')E.tick(game,.25)
      assert(claimAvailableReward(game))
      assert(E.nextWave(game))
    }
    const hand=availableHands(game).find(h=>h.plan.key===pattern)
    for(const id of hand.ids)assert(E.selectCard(game,id))
    assert(E.deploy(game))
  }
  assert(game.pendingRecruit)
  return E.snapshotGame(game)
}
export function placements(){
  return {train:elite(73,'contract-24'),aid:elite(79,'contract-12'),paladin:paladin()}
}
