import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {waveSchedule} from './waveSchedule.js'
import {fieldLesson,featureVisible,initOnboarding,learnLesson,replayLessons,skipOnboarding} from './onboarding.js'
import {measureBranches,measureVolleyHits} from '../scripts/mvp-branches.mjs'

test('六分支由守波所得商店研习两级，实战、战报与续档一致',()=>{
  const rows=measureBranches({onHand:({before,battleReady,event,plan})=>{
    assert.equal(before.combatLedger.bookEvents?.length || 0,0,'新波清除上一波战令')
    assert.deepEqual([event.id,event.level,event.value],[plan.branch.id,plan.branch.level,plan.branch.value])
    const continued=E.restoreGame(battleReady)
    assert.ok(E.beginBattle(continued))
    while(continued.phase==='battle')E.tick(continued,.25)
    assert.deepEqual(continued.lastCombatReport.bookEvents[0],event)
  }})
  function gains(id,field){return rows.filter(r=>r.id===id).map(r=>r[field])}
  assert.equal(rows.length,12)
  assert.deepEqual(gains('assault','attack'),[2,4])
  assert.deepEqual(gains('hold','shield'),[20,36])
  assert.deepEqual(gains('bulwark','shield'),[8,24])
  assert.deepEqual(gains('rescue','healed'),[18,30])
  assert.deepEqual(gains('volley','shots'),[1,1]);assert.deepEqual(gains('volley','damage'),[0,0])
  assert.deepEqual(gains('snipe','hits'),[1,4])
  assert.ok(gains('snipe','damage').every(d=>d>0))
})

test('齐射在有存活目标的合法路线两级均造成真实伤害',()=>{
  const rows=measureVolleyHits()
  assert.deepEqual(rows.map(r=>[r.seed,r.wave,r.hits,r.damage]),[['12',10,1,75.2],['12',11,1,124.15]])
})

test('原种子 1 的第七、八波仍各发一箭，目标提前阵亡不计伤害',()=>{
  const rows=measureVolleyHits({seed:1,afterWave:6})
  assert.deepEqual(rows.map(r=>[r.seed,r.wave,r.shots,r.hits,r.damage]),[['1',7,1,0,0],['1',8,1,0,0]])
})

test('险境额外鸣钟替换普通护卫，与强敌共存，标准与无尽前十二波同编成',()=>{
  for(const seed of [4,1,3])for(let wave=1;wave<=12;wave++){
    const standard=waveSchedule(seed,wave),veteran=waveSchedule(seed,wave,'veteran')
    assert.equal(standard.length,veteran.length)
    assert.ok(veteran.every(e=>e.at===0))
    const count=(entries,type)=>entries.filter(e=>e.type===type).length
    assert.equal(count(veteran,'bellkeeper'),count(standard,'bellkeeper')+Number(wave>=3))
    for(const type of ['banner','hunter','splitter','cantor','boss','finalBoss'])assert.equal(count(veteran,type),count(standard,type))
    assert.deepEqual(waveSchedule(seed,wave,'veteran','endless'),veteran)
    assert.deepEqual(waveSchedule(seed,wave,'standard','endless'),standard)
  }
})

test('当前页面的引导可略过、回顾、跨刷新，不改变存档中的军团或随机序列',()=>{
  const g=E.createGame({seed:4});const baseline=E.snapshotGame(g)
  initOnboarding(g);assert.match(fieldLesson(g,'orders').body,new RegExp('免费换牌 '+g.discards))
  assert.equal(fieldLesson(g,'field'),null)
  assert.ok(learnLesson(g,'cards'));assert.equal(learnLesson(g,'cards'),false)
  assert.equal(fieldLesson(g,'orders'),null)
  assert.ok(skipOnboarding(g,'all'));assert.equal(fieldLesson(g,'forge'),null)
  const resumed=E.restoreGame(E.snapshotGame(g));assert.deepEqual(resumed.onboarding,g.onboarding)
  replayLessons(resumed);assert.ok(featureVisible(resumed,'college'))
  assert.equal(fieldLesson(resumed,'orders').id,'cards')
  assert.ok(skipOnboarding(resumed,'all'));assert.equal(fieldLesson(resumed,'orders'),null)
  const again=E.snapshotGame(resumed);delete again.onboarding
  assert.deepEqual(again,baseline)
  const bad=E.snapshotGame(g);bad.onboarding.lessons.seen=['missing'];assert.equal(E.restoreGame(bad),null)
})
