import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {runBellRoute} from '../scripts/measure-bell-flanks.mjs'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'
import {growthOption,handRoutes,pickHandRoute} from './handRoutes.js'
import {bellCue,bellResult} from './tacticalBrief.js'
import {soldierValue} from './training.js'

const opening=runBellRoute(43,'standard',{study:true},5)

test('种子 43 两本满级牌谱，传说可选候补不再被提示当作零价值，提示不提交也不预掷',()=>{
  const g=E.restoreGame(opening)
  assert.deepEqual([g.handLevels.pair,g.handLevels.straight,g.allies.length],[3,3,5])
  const before=E.snapshotGame(g)
  const pair=E.previewHand(g,g.hand.filter(c=>c.rank==='8').map(c=>c.id))
  assert.deepEqual([pair.key,pair.score.total],['pair',224])
  const ids=E.recommendHand(g)
  assert.deepEqual(ids,E.recommendHand(g))
  const p=E.previewHand(g,ids)
  assert.deepEqual([p.key,p.score.total,p.grade,p.waiting,p.trainingXp],['straight',1200,4,true,0])
  const option=growthOption(g,p)
  assert.deepEqual([option.unitId,option.kind,option.price],['ally-54','promote',0])
  assert.deepEqual(E.snapshotGame(g),before)
  for(const action of ['reserve','quick-fusion','training']){
    const copy=E.restoreGame(before)
    for(const id of ids)assert(E.selectCard(copy,id))
    assert(E.deploy(copy))
    const unit=copy.pendingRecruit.unit
    assert.equal(soldierValue(unit),soldierValue(p.reserve[0]))
    const leader=copy.allies.find(u=>u.id===option.unitId)
    const xp=leader.trainingXp
    assert(E.resolveRecruit(copy,unit.id,action,leader.id))
    assert.equal(leader.trainingXp-xp,action==='reserve'?0:soldierValue(unit))
    assert.equal(leader.level,action==='quick-fusion'?2:1)
    assert.equal(copy.reserves.length,action==='reserve'?1:0)
    assert(!E.resolveRecruit(copy,unit.id,action,leader.id))
  }
})

test('研习顺子和对子后靠实际推荐出牌，种子 43 守住第五波并完成十二波',()=>{
  const run=runBellRoute(43,'standard',{study:true})
  assert.deepEqual(run.waves.slice(0,4).map(w=>w.study.key),['straight','straight','pair','pair'])
  assert.deepEqual(run.waves[4].orders.map(o=>o.score),[1200,15,15])
  assert.equal(Math.round(run.waves[4].seconds*10),168)
  assert.deepEqual([run.phase,run.wave],['won',12])
})

test('比较打法可手选钟援防线，改令与取消预览不抢先触发，战报只归因给真实钟援',()=>{
  const g=E.restoreGame(tacticsCheckpoint(59,'standard','specialists',12,2))
  const before=E.snapshotGame(g)
  assert.equal(bellCue(g).route,'flank')
  const guard=handRoutes(g).find(r=>r.target==='knight' && r.plan.key==='pair')
  assert(guard)
  assert.equal(bellCue(g,guard.plan).route,'guard')
  assert.deepEqual(E.snapshotGame(g),before)
  assert(pickHandRoute(g,guard))
  assert(E.setOrderTarget(g,'healer'))
  assert.equal(bellCue(g,E.previewHand(g)).route,'flank')
  assert(E.setOrderTarget(g,'knight'))
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  assert.equal(bellCue(g).route,'guard')
  assert(E.buyExtraHand(g))
  const next=E.previewHand(g,[g.hand[0].id])
  assert.match(bellCue(g,next).text,/替换末手列盾/)
  assert.equal(bellCue(g).route,'guard')
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  assert.match(bellResult(g.lastCombatReport),/铁卫列盾.*正面来援 2 · 击退 2 · 突破 0 · 损失 0 生命/)
  assert.equal(bellResult({}), '')
})

test('可打的 328 分同花在比较打法和战报均明确只处理钟援，不把两只夜翼记作钟援',()=>{
  const g=E.restoreGame(tacticsCheckpoint(42,'veteran','specialists',8,2))
  const id=rank=>g.hand.find(c=>c.suit==='♥' && c.rank===rank).id
  assert(E.printCards(g,id('K'),[id('4'),id('6')]))
  const best=handRoutes(g)[0]
  assert.equal(best.plan.score.total,700)
  assert.match(best.note,/钟援走正面/)
  assert.equal(bellCue(g,best.plan).route,'score')
  // The same reprint also opens a higher four-of-a-kind. Play the original
  // five hearts manually to keep the troop and order identical to 288.
  for(const c of g.hand.filter(c=>c.suit==='♥'))assert(E.selectCard(g,c.id))
  const flush=E.previewHand(g)
  assert.deepEqual([flush.key,flush.score.total,bellCue(g,flush).route],['flush',328,'score'])
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training','ally-54'))
  assert.equal(bellCue(g).route,'score')
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  assert.equal(g.lifeEvents.filter(e=>e.kind==='loss').length,2)
  assert.match(bellResult(g.lastCombatReport),/单手 328 分.*正面来援 2 .*突破 0 · 损失 0 生命/)
})
