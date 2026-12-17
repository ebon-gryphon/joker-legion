import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {playMuster} from '../scripts/measure-muster.mjs'
import {shopActionAvailability, priceOf, sellValue} from './fieldShop.js'
import {shopFit} from './marketBuilds.js'
import {copies} from './gameState.js'
import {claimTestReward} from './rewardFixtures.js'
import {DETACHMENTS} from './recruitment.js'
import {soldierValue} from './training.js'

test('险境 39 末次军饷真实分红，终幕前保留货架并拒绝重复买入，允许出售和购买其他商品',()=>{
  const item='field-pay'
  let checkpoint
  playMuster(39,'veteran','specialists',undefined,false,{onWave(g){
    if(g.wave===10)checkpoint=E.snapshotGame(g)
  }})
  const g=E.restoreGame(checkpoint)
  assert(E.chooseReward(g,g.rewards[0].id))
  assert.match(shopFit(g,item),/还可领 1 次/)
  const before=copies(g,item)
  assert(E.buyJoker(g,item))
  assert(E.nextWave(g))
  for(let i=0;i<3 && g.handsLeft;i++){
    const ids=E.recommendHand(g)
    if(!ids?.length)break
    for(const id of ids)assert(E.selectCard(g,id))
    assert(E.deploy(g))
    if(g.pendingRecruit)assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  }
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  assert.equal(g.phase,'shop')
  assert.equal(g.lastSettlement.gold.wages,before+1)
  assert.deepEqual(g.shop,['diamond-bank','field-pay','red-thread'])
  assert(E.chooseReward(g,g.rewards[0].id))
  for(const shop of [g,E.restoreGame(E.snapshotGame(g))]){
    const snap=E.snapshotGame(shop)
    assert.match(shopFit(shop,item),/终幕无军饷.*0/)
    const quote=shopActionAvailability(shop,'buy',item)
    assert.equal(quote.available,false)
    assert.match(quote.reason,/终幕.*军饷/)
    assert.equal(E.buyJoker(shop,item),false)
    assert.equal(E.buyJoker(shop,item),false)
    assert.deepEqual(E.snapshotGame(shop),snap)
    assert(E.sellJoker(shop,item))
    assert(E.buyJoker(shop,'red-thread'))
    assert.equal(shop.crystals,snap.crystals+sellValue(item)-priceOf('red-thread'))
    assert.equal(shop.rng,snap.rng)
  }
})

test('无尽的第十一波和后续波次仍可买入分红筹码',()=>{
  for(const wave of [11,12,18]){
    const g=E.createGame({mode:'endless'})
    g.phase='shop'
    g.wave=wave
    assert(claimTestReward(g,'crystal-purse'))
    g.shop=['field-pay']
    assert.match(shopFit(g,'field-pay'),/每次守波/)
    assert(E.buyJoker(g,'field-pay'))
    assert.equal(copies(g,'field-pay'),1)
  }
})

test('商店区分同职传授、集训和融合，消耗品跟随实际安置结果',()=>{
  const g=E.createGame({seed:8})
  for(const id of ['training-whistle','drill-badge','blade-oil']){
    g.jokers.push({...E.JOKERS.find(j=>j.id===id),quantity:1,triggers:0,flash:0})
  }
  for(const pattern of ['high','high','twoPair','pair','three']){
    const face=DETACHMENTS[pattern].members[0]
    E.addUnit(g,face.type,'ally',g.allies.length?1:2,{identity:{...face,pattern,grade:0}})
  }
  for(const id of ['training-whistle','drill-badge']){
    assert.match(shopFit(g,id),/仅同职传授.*集训.*升星.*升品质.*异职融合.*不触发/)
  }
  assert.match(shopFit(g,'blade-oil'),/替换.*候补.*集训.*融合保留/)
  assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank==='♣7').id))
  assert(E.deploy(g))
  const unit=g.pendingRecruit.unit
  const scenarios=[['training',0,null],['fusion',0,'drill'],['fusion',1,'promote'],['fusion',2,'profession']]
  for(const [action,index,kind] of scenarios){
    const state=E.restoreGame(E.snapshotGame(g)),target=state.allies[index]
    if(kind)assert.equal(E.pendingMerge(state,target.id).kind,kind)
    assert(E.resolveRecruit(state,unit.id,action,target.id,{skip:true}))
    assert.equal(copies(state,'blade-oil'),Number(action==='fusion'))
    assert.equal(copies(state,'training-whistle'),Number(kind!=='drill'))
    assert.equal(copies(state,'drill-badge'),1)
    assert.equal(target.trainingXp,soldierValue(unit)+(kind==='drill'?4:0))
  }
})

test('旗手的商店提示只向鬼手说明改点留疗',()=>{
  for(const {id:doctrine} of E.DOCTRINES){
    const g=E.createGame({doctrine})
    E.addUnit(g,'knight','ally')
    const hint=shopFit(g,'iron-banner')
    assert.match(hint,/铁卫 1 人/)
    assert.match(hint,doctrine==='iron'?/改点计分可留治疗/:/满血不留治疗/)
  }
})
