import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import { finaleChoices, finaleResult, settleElite } from './finale.js'
import { grantExperience } from './training.js'
import { restedSoldier } from './standingArmy.js'
import { campaign } from '../scripts/measure-build-diversity.mjs'

const checkpoint=new Map()
function ready(seed) {
  if(!checkpoint.has(seed))checkpoint.set(seed,E.snapshotGame(campaign('ghost',seed,'study',{stopAt:4})))
  return E.restoreGame(checkpoint.get(seed))
}
function fight(g) {
  while(g.phase==='battle')E.tick(g,.25)
  assert.equal(g.phase,'shop')
}

test('精兵守波，护盾挡伤或击杀均可获得额外经验。均有战功也只结算一次，倒下或两项为零不得领',()=>{
  for(const [seed,index,blocked,killed,alive,xp] of [
    [60,0,true,false,true,2], [38,4,false,true,true,2],
    [38,0,true,true,true,2], [55,4,true,true,false,0], [38,1,false,false,true,0],
  ]){
    const g=ready(seed), u=g.allies[index], before=u.trainingXp
    const quote=finaleChoices(g)[0]
    assert.equal(quote.targets.find(t=>t.id===u.id).eliteXp,2)
    assert(E.beginBattle(g,{quote,unitId:u.id}))
    assert.equal(u.trainingXp,before)
    assert.equal(g.tacticsReport.finale.eliteXp,undefined)
    const preview=restedSoldier(u)
    grantExperience(structuredClone(g),preview,xp+1,false)
    fight(g)
    const report=g.lastCombatReport, member=report.units.find(r=>r.unitId===u.id)
    assert.deepEqual([member.absorbed>0,member.kills>0,member.alive],[blocked,killed,alive])
    const actual=g.allies.find(row=>row.id===u.id)
    assert.equal(actual.trainingXp,before+1+xp)
    for(const key of ['maxHp','atk','heal','trainingGrowth'])assert.deepEqual(actual[key],preview[key])
    assert.equal(report.tacticsReport.finale.eliteXp,xp)
    assert(finaleResult(report.tacticsReport.finale).includes('额外经验 +'+xp))
    const copy=E.restoreGame(E.snapshotGame(g))
    assert(copy)
    const settled=E.snapshotGame(copy)
    settleElite(copy)
    assert.deepEqual(E.snapshotGame(copy),settled)
    assert.equal(copy.allies.find(a=>a.id===u.id).trainingXp,actual.trainingXp)
    assert.equal(copy.lastCombatReport.tacticsReport.finale.eliteXp,xp)
  }
})

test('终幕超时未守住，存活精兵即使实际挡伤也没有额外经验',()=>{
  const g=campaign('ghost',37,'save',{stopAt:12})
  const u=g.allies[2], xp=u.trainingXp
  assert(E.beginBattle(g,{quote:finaleChoices(g)[0],unitId:u.id}))
  while(g.phase==='battle')E.tick(g,.25)
  assert.equal(g.phase,'lost')
  assert(g.waveTimeout.boss)
  const row=g.lastCombatReport.units.find(r=>r.unitId===u.id)
  assert(row.alive && row.absorbed>0)
  assert.equal(g.allies.find(a=>a.id===u.id).trainingXp,xp+1)
  assert.equal(g.lastCombatReport.tacticsReport.finale.eliteXp,undefined)
})

test('精兵经验在 999 上限为归队经验留位。预览与结算一致，战中伪造结算或超额记录均拒收',()=>{
  for(const xp of [997,998,999]){
    const g=ready(38), u=g.allies[0]
    grantExperience(g,u,xp-u.trainingXp,false)
    const quote=finaleChoices(g)[0], expected=xp===997?1:0
    assert.equal(quote.targets.find(t=>t.id===u.id).eliteXp,expected)
    assert(E.beginBattle(g,{quote,unitId:u.id}))
    const premature=E.snapshotGame(g)
    premature.tacticsReport.finale.eliteXp=1
    assert.equal(E.restoreGame(premature),null)
    fight(g)
    assert.equal(g.tacticsReport.finale.eliteXp,expected)
    assert.equal(g.allies.find(a=>a.id===u.id).trainingXp,999)
    const invalid=E.snapshotGame(g)
    invalid.tacticsReport.finale.eliteXp=3
    assert.equal(E.restoreGame(invalid),null)
    const older=E.snapshotGame(g)
    delete older.tacticsReport.finale.eliteXp
    delete older.lastCombatReport.tacticsReport.finale.eliteXp
    assert(E.restoreGame(older))
  }
})
