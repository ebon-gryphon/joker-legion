import assert from 'node:assert/strict'
import test from 'node:test'
import * as E from './engine.js'
import {unitStep} from './combatActions.js'
import {resolvePreparedTactics} from './battlePlans.js'
import {DETACHMENTS} from './recruitment.js'
import {SILENT_BOUNTY} from './tactics.js'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'

// Two live bells, no other targets. The closer caster is the one stopped
// by the preparation order. Isolate a normal arrow from talents and crits.
function encounter({priority=true,stop=true}={}) {
  const g=E.createGame({seed:5,doctrine:'arcane'})
  const identity={...DETACHMENTS.three.members[0],pattern:'three'}
  const shooter=E.addUnit(g,'ranger','ally',1,{identity})
  g.schedule=[{type:'bellkeeper',at:0},{type:'bellkeeper',at:0}]
  assert(E.setFormation(g,'hunt'))
  if(priority)assert(E.setHuntPriority(g,'bellkeeper'))
  assert(E.beginBattle(g))
  const [near,far]=g.enemies
  Object.assign(shooter,{x:300,y:236,atk:40,cooldown:0,attacks:1,talents:[]})
  Object.assign(near,{x:400,y:236,bellTimer:1})
  Object.assign(far,{x:500,y:236,bellTimer:5})
  if(stop){
    g.bellReady=true
    resolvePreparedTactics(g)
    assert.equal(g.tacticsReport.interrupts,1)
    assert(near.bellTimer>far.bellTimer)
  }
  const shoot=()=>{
    const hp=[near.hp,far.hp]
    unitStep(g,shooter,E.STEP)
    return [hp[0]-near.hp,hp[1]-far.hp]
  }
  return {g,shooter,near,far,shoot}
}

test('止钟后仅手动追击改打射程内更早鸣钟者，自动与未止钟仍按原顺序',()=>{
  const marked=encounter()
  assert.deepEqual(marked.shoot(),[0,52])
  assert.equal(marked.g.tacticsReport.focus.redirected,1)
  const auto=encounter({priority:false})
  assert.deepEqual(auto.shoot(),[52,0])
  assert.equal(auto.g.tacticsReport.focus,undefined)
  const normal=encounter({stop:false})
  normal.far.bellTimer=.5
  assert.deepEqual(normal.shoot(),[52,0])
})

test('同距看鸣钟先后，同步看距离，完全相同时保留队列顺序',()=>{
  const sameDistance=encounter()
  sameDistance.far.x=sameDistance.near.x
  assert.deepEqual(sameDistance.shoot(),[0,52])
  for(const samePosition of [true,false]){
    const {near,far,shoot}=encounter()
    near.bellTimer=far.bellTimer
    near.x=samePosition ? far.x : far.x+5
    assert.deepEqual(shoot(),samePosition ? [52,0] : [0,52])
  }
})

test('止钟不会延长射程，不为更急的远钟放弃射程内目标，也不射击已倒下者',()=>{
  for(const extra of [5,6]){
    const {shooter,far,shoot}=encounter()
    far.x=shooter.x+shooter.range+extra
    assert.deepEqual(shoot(),extra===5 ? [0,52] : [52,0])
    assert.equal(shooter.x,300)
  }
  const down=encounter()
  down.far.hp=0
  assert.deepEqual(down.shoot(),[52,0])
  const distant=encounter()
  distant.near.x=700
  distant.far.x=750
  assert.deepEqual(distant.shoot(),[0,0])
  assert(distant.shooter.x>300)
  assert.equal(distant.g.tacticsReport.focus.strikes,0)
})

test('种子 5 第八波实战：点名追击阻止第二钟，自动仍有援军，双钟交锋中读档一致',()=>{
  const checkpoint=tacticsCheckpoint(5,'standard','focus',8)
  const finish=g=>{while(g.phase==='battle')E.tick(g,.25)}
  for(const marked of [true,false]){
    const g=E.restoreGame(checkpoint)
    assert(g.bellReady)
    assert(E.setFormation(g,'hunt'))
    if(marked)assert(E.setHuntPriority(g,'bellkeeper'))
    assert.equal(g.rng,checkpoint.rng)
    assert(E.beginBattle(g))
    for(let i=0;i<36;i++)E.tick(g,.25)
    assert.equal(g.tacticsReport.interrupts,1)
    const bells=g.enemies.filter(e=>e.type==='bellkeeper')
    assert.equal(bells.length,2)
    assert(bells[0].bellTimer>bells[1].bellTimer)
    const continued=E.restoreGame(E.snapshotGame(g))
    finish(g)
    finish(continued)
    assert.deepEqual(E.snapshotGame(continued),E.snapshotGame(g))
    const {tacticsReport:t,enemyForce,totals}=g.lastCombatReport
    assert.equal(g.lastCombatReport.economy.gold.bounty,g.tacticsReport.bounty)
    assert.deepEqual([g.phase,g.baseHp,t.interrupts,t.tolls,enemyForce.summoned,g.tacticsReport.bounty,totals.deaths,g.gold],
      marked ? ['shop',12,1,0,0,SILENT_BOUNTY,1,107] : ['shop',12,1,1,1,0,0,104])
    if(marked)assert.deepEqual([t.focus.type,t.focus.strikes,t.focus.redirected],['bellkeeper',23,18])
    else assert.equal(t.focus,undefined)
  }
})
