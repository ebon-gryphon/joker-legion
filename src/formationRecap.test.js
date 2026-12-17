import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import { formationRecap } from './formationRecap.js'

test('同一波切换三种阵型，战后复盘与读档都只读取对应的实战计数', () => {
  const g = E.createGame({seed:4, doctrine:'iron'})
  for (const hands of [3,2]) {
    for (let i=0; i<hands; ++i) {
      for (const id of E.recommendHand(g)) assert.ok(E.selectCard(g,id))
      assert.ok(E.deploy(g))
    }
    assert.ok(E.beginBattle(g))
    while (g.phase === 'battle') E.tick(g,.25)
    assert.ok(E.chooseReward(g,g.rewards[0].id))
    assert.ok(E.nextWave(g))
  }
  assert.equal(g.wave,3)
  const ready = E.snapshotGame(g)
  for (const [formation, key, label] of [
    ['guard', 'prevented', '铁卫直击减免'],
    ['hunt', 'extraDamage', '对后排直击增伤'],
    ['spread', 'prevented', '溅射与轰击减免'],
  ]) {
    const run = E.restoreGame(ready)
    if (run.formation !== formation) assert.ok(E.setFormation(run,formation))
    assert.ok(E.beginBattle(run))
    while (run.phase === 'battle') E.tick(run,.25)
    const after = E.snapshotGame(run)
    const amount = run.lastCombatReport.tacticsReport[key]
    assert.ok(amount > 0,formation)
    const row = formationRecap(run.lastCombatReport)
    assert.equal(row.label,label)
    assert.equal(Number(row.value),Number(amount.toFixed(1)))
    assert.deepEqual(E.snapshotGame(run),after)
    assert.deepEqual(formationRecap(E.restoreGame(after).lastCombatReport),row)
  }
})

test('阵型零收益仅在完整参战记录能证明时提示缺兵，倒下的参战者也计入', () => {
  const report = {started:true,ended:true,formation:'hunt',tacticsReport:{extraDamage:0},
    units:[{type:'knight',participated:true},{type:'ranger',participated:false}]}
  assert.equal(formationRecap(report).value,'0')
  assert.match(formationRecap(report).note,/没有游侠或术士参战/)
  assert.doesNotMatch(formationRecap({...report,partial:true}).note,/没有/)
  report.units.push({type:'mage',participated:true,alive:false})
  assert.doesNotMatch(formationRecap(report).note,/没有/)
  report.tacticsReport.extraDamage=.03
  assert.equal(formationRecap(report).value,'<0.1')
})

test('备战中或旧报缺失阵型计数不生成虚假的零收益', () => {
  const report={formation:'spread',tacticsReport:{prevented:0}}
  assert.equal(formationRecap(report),null)
  assert.equal(formationRecap({started:true,formation:'guard'}),null)
  assert.equal(formationRecap({started:true,tacticsReport:report.tacticsReport}),null)
  assert.match(formationRecap({...report,started:true}).note,/治疗量 −20%/)
})
