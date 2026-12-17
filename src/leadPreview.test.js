import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {mergeKind} from './forge.js'
import {materialMatch,preferLead,previewLead} from './musterLead.js'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'

const ids=units=>units.map(u=>u.id)

test('同点换领牌逐人预告材料限制，唯一双职兵与专职升星人选不混进名单',()=>{
  const g=E.restoreGame(tacticsCheckpoint(16,'standard','partners',3,1))
  for(const id of E.recommendHand(g))assert(E.selectCard(g,id))
  const snapshot=E.snapshotGame(g)
  const preview=E.previewHand(g)
  const guide=previewLead(g,preview,mergeKind)
  assert.deepEqual(guide.cards.map(c=>[c.regiment.name,ids(c.matches)]),[
    ['铁卫',['ally-65']],['术士',['ally-281']],
  ])
  assert.deepEqual(E.snapshotGame(g),snapshot)
  for(const {card,matches} of guide.cards){
    const before=E.restoreGame(snapshot)
    before.selected=preferLead(before.selected,preview.scoreTrace.scoringCards,card.id)
    const selected=previewLead(before,E.previewHand(before),mergeKind)
    assert.deepEqual(ids(selected.current.matches),ids(matches))
    assert(E.deploy(before))
    const donor=before.pendingRecruit.unit
    const actual=u=>materialMatch(before,u,donor,mergeKind(u,donor))
    assert.deepEqual(ids(before.allies.filter(actual)),ids(guide.affected))
    assert.deepEqual(ids(before.allies.filter(u=>actual(u)?.matched)),ids(matches))
  }
})

test('场上缺少领牌对应的战团时，只提示确实能用的同点花色，单张不能换领牌',()=>{
  const g=E.restoreGame(tacticsCheckpoint(3,'standard','rotate',6,1))
  for(const face of ['♣2','♠2'])assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
  const guide=previewLead(g,E.previewHand(g),mergeKind)
  assert.equal(guide.present,false)
  assert.equal(guide.current.matches.length,0)
  assert.equal(guide.alternative.regiment.name,'铁卫')
  assert.equal(guide.alternative.matches.length,5)
  const single=previewLead(g,E.previewHand(g,[g.selected[0]]),mergeKind)
  assert.equal(single.cards.length,1)
  assert.equal(single.alternative,undefined)
})

test('领牌预告只读取保底品质，品质升阶、阵亡与镜像都不受该材料限制',()=>{
  const g=E.restoreGame(tacticsCheckpoint(16,'standard','partners',3,1))
  for(const id of E.recommendHand(g))assert(E.selectCard(g,id))
  const plan=E.previewHand(g)
  g.allies[2].grade=4
  g.allies[3].echoUntil=9
  assert.equal(previewLead(g,plan,mergeKind).mayAscend,true)
  assert.deepEqual(ids(previewLead(g,plan,mergeKind).affected),['ally-65'])
  plan.reserve[0].grade=4
  assert.equal(previewLead(g,plan,mergeKind).affected.length,0)
  g.allies[1].hp=0
  assert.equal(previewLead(g,plan,mergeKind),null)
})

test('全专职队无需领牌，合法同星牧师升星与免费集训保留相同经验和不同实战结果',()=>{
  const g=E.restoreGame(tacticsCheckpoint(4,'standard','spreadTraining',6,0))
  for(const id of E.recommendHand(g))assert(E.selectCard(g,id))
  assert.equal(previewLead(g,E.previewHand(g),mergeKind),null)
  assert(E.deploy(g))
  const save=E.snapshotGame(g)
  const hero='ally-213'
  const offer=E.pendingMerge(g,hero)
  assert.equal(offer.kind,'promote')
  assert.equal(offer.cost,0)
  assert.deepEqual(E.snapshotGame(g),save)
  for(const action of ['quick-fusion','training']){
    const trial=E.restoreGame(save)
    assert(E.resolveRecruit(trial,trial.pendingRecruit.unit.id,action,hero))
    const u=trial.allies.find(member=>member.id===hero)
    assert.equal(trial.gold,g.gold)
    assert.equal(u.trainingXp,13)
    const promoting=action==='quick-fusion'
    assert.deepEqual([u.level,u.atk,u.maxHp,u.heal],promoting?[2,92,703,185]:[1,69,461,104])
    assert(E.beginBattle(trial))
    while(trial.phase==='battle')E.tick(trial,.25)
    assert.deepEqual([trial.phase,trial.lastCombatReport.totals.deaths],promoting?['shop',0]:['lost',5])
  }
})
