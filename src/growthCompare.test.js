import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {DETACHMENTS} from './recruitment.js'
import {JOKER_BY_ID} from './campaignRules.js'
import {deliverEnlistments} from './campArmy.js'
import {copies} from './gameState.js'
import {acquireBuildPassive} from './buildPassives.js'
import {restedSoldier} from './standingArmy.js'
import {grantExperience,soldierValue} from './training.js'
import {growthCompare} from './growthCompare.js'

function camp({partner,level=1,other=false,grade=0,seed=8}={}){
  const game=E.createGame({seed})
  game.gold=40
  function add(pattern,stars=1,quality=0){
    const face=DETACHMENTS[pattern].members[0]
    return E.addUnit(game,face.type,'ally',stars,{identity:{...face,pattern,grade:quality}})
  }
  const hero=add('high',level,grade)
  if(partner)assert(E.forgeUnit(game,hero.id,add(partner).id,'profession',{skip:true}))
  const ally=add('twoPair')
  if(other)assert(E.forgeUnit(game,ally.id,add('three').id,'profession',{skip:true}))
  add('pair');add('high');add('three')
  return game
}
function issue(g,...faces){
  for(const face of faces)assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
  assert(E.deploy(g))
  assert(g.pendingRecruit)
}

// Both choices start at the exact same saved placement. Remove temporary
// orders before comparing with the permanent increases shown in the panel.
function verify(g){
  const leader=g.allies[0],snap=E.snapshotGame(g)
  const view=growthCompare(g,leader.id)
  assert.deepEqual(growthCompare(g,leader.id),view)
  assert.deepEqual(E.snapshotGame(g),snap)
  for(const route of ['fusion','training']){
    const copy=E.restoreGame(snap)
    assert(copy)
    const cost=route==='fusion'?view.merge.cost:0
    const donor=copy.pendingRecruit.unit.id
    assert(E.resolveRecruit(copy,donor,route,leader.id,route==='fusion'?{skip:true}:undefined))
    const result=restedSoldier(copy.allies[0])
    assert.deepEqual(view[route],{
      xp:result.trainingXp-leader.trainingXp,atk:result.atk-leader.atk,
      hp:result.maxHp-leader.maxHp,heal:result.heal-leader.heal,
    })
    assert.equal(copy.gold,g.gold-cost)
    assert.equal(copy.rng,g.rng)
    assert.equal(copies(copy,'training-whistle'),copies(g,'training-whistle')-Number(route==='fusion' && view.spendsWhistle))
    assert.equal(growthCompare(copy,leader.id),null)
    assert(!E.resolveRecruit(copy,donor,route,leader.id))
  }
  return view
}

test('满编同人对照同一张牧师契约的首副职、新传承和重复兼修，不把传承当作治疗力',()=>{
  for(const [partner,label] of [[null,/首副职/],['three',/传承/],['pair',/能力不叠加/]]){
    const g=camp({partner})
    acquireBuildPassive(g,'fusion-code')
    issue(g,'♠10','♣10')
    const view=verify(g)
    assert.match(view.transfer,label)
    assert.equal(view.merge.cost,5)
    assert.equal(view.fusion.xp,view.training.xp)
    if(!partner)assert(view.fusion.heal>0 && view.training.heal===0)
    if(partner==='three')assert.equal(view.fusion.heal,0)
  }
})

test('领牌不合的零份额仍有融合经验，集训按教官加成比较，锁定主将可以手动确认',()=>{
  const g=camp({other:true,partner:'three'})
  acquireBuildPassive(g,'reserve-instructor')
  assert(E.designateChampion(g,g.allies[0].id))
  issue(g,'♣10','♠10')
  assert(!E.resolveRecruit(g,g.pendingRecruit.unit.id,'quick-fusion',g.allies[0].id))
  const view=verify(g)
  assert.equal(view.fusion.xp,soldierValue(g.pendingRecruit.unit))
  assert.equal(view.training.xp,Math.floor(view.fusion.xp*1.5))
  assert(view.training.atk>view.fusion.atk && view.training.hp>view.fusion.hp)
})

test('同职升星与同职传授各走真实结算，仅传授消耗训练哨，集训不消耗',()=>{
  for(const level of [1,2]){
    const g=camp({level})
    g.jokers.push({...JOKER_BY_ID['training-whistle'],quantity:1,triggers:0,flash:0})
    issue(g,'♣7')
    const view=verify(g)
    assert.equal(view.merge.kind,level===1?'promote':'drill')
    assert.equal(view.merge.cost,0)
    assert.equal(view.spendsWhistle,level===2)
    if(level===2){
      assert.match(view.transfer,/同职传授.*无新增/)
      assert.equal(view.fusion.xp,view.training.xp+3)
    }
  }
})

test('按真实揭晓的传说合同升品质，区别新传承和随主职业出手的首副职',()=>{
  const g=camp({seed:104,grade:4})
  issue(g,'♦J','♥J')
  assert.equal(g.pendingRecruit.unit.grade,4)
  const view=verify(g)
  assert.equal(view.merge.kind,'ascend')
  assert.equal(view.merge.result.grade,5)
  assert.equal(view.merge.cost,0)
  assert.match(view.transfer,/新增传承/)
  assert.equal(view.fusion.heal,0)
  assert.equal(view.training.xp,soldierValue(g.pendingRecruit.unit))
})

test('经验上限按实得展示，收编新兵集训不享教官加成，无主兵不生成对照',()=>{
  const g=camp()
  grantExperience(g,g.allies[0],999)
  acquireBuildPassive(g,'reserve-instructor')
  g.waveBonuses.active.enlistPatterns=['twoPair']
  deliverEnlistments(g)
  assert.equal(growthCompare(g,'missing'),null)
  const view=verify(g)
  assert.equal(view.fusion.xp,0)
  assert.deepEqual(view.training,{xp:0,atk:0,hp:0,heal:0})
  assert.equal(growthCompare(g,g.allies[1].id).training.xp,soldierValue(g.pendingRecruit.unit))
})
