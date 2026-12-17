// Paired trials start at the same naturally rolled shop. In each pair the
// purchase, order, scoring cards and training recipient stay identical.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {JOKER_BY_ID} from '../src/campaignRules.js'
import {faceOf} from '../src/gameState.js'
import {playMuster} from './measure-muster.mjs'

export const pair=['♠3','♥3']
export const routes=[
  {id:'blood-pact',extras:['♦K','♥6']},
  {id:'last-laugh',extras:['♣K','♠10']},
]

export function escortCheckpoint(){
  let snapshot
  playMuster(3,'veteran','specialists',g=>g.wave<=4,false,{
    doctrine:'iron',onWave(g){if(g.wave===4)snapshot=E.snapshotGame(g)},
  })
  assert.equal(snapshot.phase,'shop')
  assert.equal(snapshot.rewardChosen,false)
  assert.deepEqual(snapshot.shop,['blood-pact','royal-command','last-laugh'])
  return snapshot
}

export function readyReceipt(g,id){
  const d=g.lastDeploy
  const {status,xpGain,recipientId}=g.combatLedger.orders[0].recruitment
  assert.equal(status,'training')
  assert.equal(recipientId,g.allies[0].id)
  return {rng:g.rng,crystals:g.crystals,energy:g.energy,score:d.score,grade:d.captainGrade,
    target:d.target,training:xpGain,shields:g.allies.map(u=>u.shield),
    scoring:d.scoreTrace.scoringCards.map(faceOf),extras:d.scoreTrace.nonScoringCards.map(faceOf),
    issued:g.combatLedger.itemEvents.filter(e=>e.id===id && e.phase==='ready')}
}

export function combatReceipt(g,id){
  const r=g.lastCombatReport
  return {wave:g.wave,life:g.baseHp,rng:g.rng,seconds:g.waveTime,score:r.orders[0].score,
    totals:r.totals,events:r.itemEvents.filter(e=>e.id===id),
    losses:r.lifeEvents.filter(e=>e.kind==='loss').map(e=>[e.unitId,e.source,e.amount])}
}

function trial(snapshot,{id,extras},carry){
  const g=E.restoreGame(snapshot)
  assert(E.chooseReward(g,'army-attack'))
  const {gold,crystals,rng}=g
  assert(E.buyJoker(g,id))
  assert.deepEqual([g.gold,g.crystals,g.rng],[gold,crystals-JOKER_BY_ID[id].price,rng])
  assert(E.nextWave(g))
  assert.equal(g.wave,5)
  const paid=carry?extras:[]
  for(const name of [...pair,...paid])assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===name).id))
  const preview=E.previewHand(g),row=preview.scoreTrace.items.find(i=>i.id===id)
  assert.equal(preview.key,'pair')
  assert.equal(preview.target,'knight')
  assert.equal(preview.score.total,32)
  assert.equal(row.eligible,carry)
  assert.deepEqual(row.potential,!carry?{}:id==='blood-pact'?{shield:180}:{damagePerTarget:72})
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  const ready=readyReceipt(g,id)
  assert.deepEqual(ready.scoring,pair)
  assert.deepEqual(ready.extras,paid)
  assert.deepEqual([ready.score,ready.training,ready.energy],[preview.score.total,2,13])
  assert.equal(ready.issued.length,1)
  assert.equal(ready.issued[0].triggered,carry)
  assert.deepEqual(ready.issued[0].targetIds,carry?g.allies.map(u=>u.id):[])
  const loaded=E.restoreGame(E.snapshotGame(g))
  assert.deepEqual(readyReceipt(loaded,id),ready)
  assert(E.beginBattle(loaded))
  while(loaded.phase==='battle')E.tick(loaded,.25)
  assert.equal(loaded.phase,'shop')
  const combat=combatReceipt(loaded,id)
  assert.deepEqual(combatReceipt(E.restoreGame(E.snapshotGame(loaded)),id),combat)
  // All four trials also exercise the old on-death effects. Their receipts
  // have no orderId and must not inflate the credited escort benefit.
  const byOrder=combat.events.filter(e=>e.orderId===ready.issued[0].orderId)
  assert(combat.events.some(e=>e.triggered && !e.orderId))
  assert.deepEqual(byOrder.filter(e=>e.phase==='ready'),ready.issued)
  const blasts=byOrder.filter(e=>e.phase==='battle')
  if(carry && id==='last-laugh'){
    assert.equal(blasts.length,1)
    assert.equal(blasts[0].effects.targets,3)
    assert.equal(blasts[0].effects.damage,145)
  }else assert.equal(blasts.length,0)
  if(carry && id==='blood-pact')assert.equal(byOrder[0].effects.shield,180)
  return {ready,combat}
}

export function compareEscort(snapshot,route){
  const original=trial(snapshot,route,false),withExtras=trial(snapshot,route,true)
  for(const key of ['rng','crystals','energy','score','grade','target','training','scoring']){
    assert.deepEqual(original.ready[key],withExtras.ready[key],key)
  }
  const guard=route.id==='blood-pact'
  assert.deepEqual(withExtras.ready.shields,original.ready.shields.map(v=>v+(guard?36:0)))
  assert.deepEqual([original.combat.life,withExtras.combat.life],guard?[4,7]:[5,5])
  return {original,withExtras}
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const snapshot=escortCheckpoint()
  console.log(JSON.stringify(Object.fromEntries(routes.map(r=>[r.id,compareEscort(snapshot,r)])),null,2))
}
