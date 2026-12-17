import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {sleevePlan} from './sleevePlan.js'
import {sleeveCheckpoint} from '../scripts/sleeve-route.mjs'
import {slotOf,faceOf} from './gameState.js'
import {acquireBuildPassive} from './buildPassives.js'

const start=sleeveCheckpoint()
function shop(){
  const g=E.restoreGame(start)
  assert(E.chooseReward(g,'army-attack'))
  return g
}
const seven=g=>g.hand.find(c=>faceOf(c)==='♥7')
test('夹层在真实第二波商店试藏，改选和取消不抽牌、不预读下波、也不改变随机序列',()=>{
  const g=shop(),first=seven(g)
  const before=E.snapshotGame(g)
  const hidden=new Proxy(g,{get(g,key){
    assert(!['rng','deck','seed'].includes(key),'禁止读取 '+key)
    return g[key]
  }})
  for(const card of g.hand)assert(sleevePlan(hidden,card.id))
  const p=sleevePlan(hidden,first.id)
  assert.deepEqual([p.total,p.rankCount,p.suitCount,p.high,p.pair],[51,3,12,12,'48'])
  assert.deepEqual(p.offers,{'black-wax':'若首手成对 48 → 48–50','pair-ink':'若首手成对 48 → 54 · 至少精良'})
  assert.equal(sleevePlan(hidden,'missing'),null)
  assert.equal(sleevePlan({...g,doctrine:'iron'},first.id),null)
  assert.deepEqual(E.snapshotGame(g),before)
})

test('同一张红心七与真实下波方片七，孪生墨水 48→54 跨到精良，黑蜡印对两张红牌无收益',()=>{
  const openings=[]
  for(const item of [null,'black-wax','pair-ink']){
    const g=shop(),id=seven(g).id
    assert(E.useTrick(g,id))
    if(item)assert(E.buyJoker(g,item))
    const locked=E.restoreGame(E.snapshotGame(g)),p=sleevePlan(locked,id)
    assert.equal(p.pair,item==='black-wax'?'48–50':item?'54':'48')
    if(item)assert.equal(p.offers[item],undefined)
    assert.equal(sleevePlan(locked,locked.hand[0].id),null)
    assert(!E.useTrick(locked,locked.hand[0].id))
    assert(E.nextWave(locked))
    assert.equal(sleevePlan(locked,id),null)
    assert.equal(locked.hand[0].id,id)
    openings.push([locked.rng,locked.hand.map(faceOf),locked.deck.map(faceOf)])
    const other=locked.hand.find(c=>faceOf(c)==='♦7')
    assert.equal(E.previewHand(locked,[id]).score.total,p.high)
    for(const key of [id,other.id])assert(E.selectCard(locked,key))
    assert(E.deploy(locked))
    assert(E.resolveRecruit(locked,locked.pendingRecruit.unit.id,'training',locked.allies[0].id))
    assert.deepEqual([locked.lastDeploy.score,locked.lastDeploy.captainGrade],item==='pair-ink'?[54,1]:[48,0])
    const recipient=locked.allies[0]
    assert.equal(recipient.id,'ally-54')
    assert.deepEqual([recipient.atk,recipient.maxHp,recipient.trainingXp],item==='pair-ink'?[54,416,5]:[52,402,4])
    assert(E.beginBattle(locked))
    while(locked.phase==='battle')E.tick(locked,.25)
    assert.equal(locked.phase,'shop')
    const receipt=locked.lastCombatReport.orders[0]
    assert.equal(receipt.score,item==='pair-ink'?54:48)
    assert.equal(receipt.recruitment.xpGain,item==='pair-ink'?3:2)
    assert.equal(receipt.scoreTrace.chipBonuses.find(b=>b.id===item)?.delta??0,item==='pair-ink'?3:0)
  }
  assert.deepEqual(openings[0],openings[1])
  assert.deepEqual(openings[0],openings[2])
})

test('试藏按改印后的实体槽位统计，可区分同面牌；没有其余同点牌就不展示成对收益',()=>{
  const g=shop(),card=seven(g),other=g.hand.find(c=>faceOf(c)==='♣Q'),base=slotOf(other)
  g.cardEdits[base]='♥7'
  Object.assign(other,{baseFace:base,suit:'♥',rank:'7'})
  const p=sleevePlan(g,other.id)
  assert.deepEqual([p.original,p.rankCount,p.suitCount],[base,4,13])
  assert.equal(sleevePlan(g,card.id).rankCount,4)
  for(const suit of ['♥','♠','♣','♦'])g.cardEdits[suit+'7']='♣6'
  const alone=sleevePlan(g,other.id)
  assert.deepEqual([alone.rankCount,alone.pair,alone.offers],[0,null,{}])
})

test('袖底首手采用下一波奖励、现有牌谱和库存，连奏与变奏不跨波，不重复花演出票',()=>{
  const g=shop(),id=seven(g).id
  assert(E.trainOrder(g,'pair','rescue'))
  for(const k of ['same-hand','varied-hand'])if(!g.buildPassives.ids.includes(k))acquireBuildPassive(g,k)
  g.buildPassives.wave.previousHand='pair'
  g.waveBonuses.active.firstScorePercent=.4
  g.waveBonuses.next.firstScorePercent=.25
  g.jokers.push({...E.JOKERS.find(j=>j.id==='score-ticket'),quantity:1,triggers:0,flash:0})
  g.shop[0]='score-ticket'
  const p=sleevePlan(g,id)
  assert.equal(p.offers['score-ticket'],undefined)
  assert.equal(p.pair,'183')
  assert.equal(p.high,27)
  assert(E.useTrick(g,id))
  assert(E.nextWave(g))
  assert.equal(E.previewHand(g,[id]).score.total,p.high)
  assert.equal(E.previewHand(g,[id,g.hand.find(c=>faceOf(c)==='♦7').id]).score.total,Number(p.pair))
})
