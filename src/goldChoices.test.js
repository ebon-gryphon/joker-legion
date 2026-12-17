import test from 'node:test'
import assert from 'node:assert/strict'
import {computed,reactive} from 'vue'
import * as E from './engine.js'
import {extraHandOffer,buyAndSelect} from './extraHandOffer.js'
import {sleeveStudy} from './sleevePlan.js'
import {fusionBudget} from './growthCompare.js'
import {goldCheckpoint,goldFork42} from '../scripts/measure-gold-play.mjs'
import {sleeveCheckpoint} from '../scripts/sleeve-route.mjs'
import {faceOf} from './gameState.js'

const snap=g=>E.snapshotGame(g)
const reload=g=>E.restoreGame(snap(g))
const dealt=n=>E.restoreGame(goldCheckpoint(39,n))
const face=(g,key)=>g.hand.find(c=>faceOf(c)===key).id
const blind=g=>new Proxy(g,{get(t,k){
  assert(!['rng','seed','deck','logs','time'].includes(k),'unexpected read of '+String(k))
  return t[k]
}})

test('险境 39，三手镀金补足两次加购预算，预览只看公开牌面，不消耗金币或改变牌序',()=>{
  const g=dealt(3),start=snap(g)
  const result=extraHandOffer(blind(g))
  assert.deepEqual([result.price,result.balance,result.banked],[4,12,4])
  assert.deepEqual(result.options.map(o=>[o.score,o.profession,o.grade,o.earned]),
    [[56,'随军牧师','精良',0],[84,'枪兵','精良',0]])
  assert.deepEqual(extraHandOffer(reload(g)),result)
  assert.deepEqual(snap(g),start)
})

test('两条路线与手动付费选牌、改选、真实征兵的完整快照一致，刷新不重付',()=>{
  for(const route of ['hint','score']){
    const g=dealt(3),manual=reload(g),quote=extraHandOffer(g)
    const option=quote.options.find(o=>o.route===route)
    assert(buyAndSelect(g,quote,route))
    assert(E.buyExtraHand(manual))
    for(const key of option.ids)assert(E.selectCard(manual,key))
    assert.deepEqual(snap(g),snap(manual))
    assert(!buyAndSelect(g,quote,route))
    const loaded=reload(g)
    const pick=option.ids.at(-1)
    assert(E.selectCard(loaded,pick))
    assert(E.selectCard(loaded,pick))
    assert.equal(E.previewHand(loaded).cost,0)
    assert(E.deploy(loaded));assert(E.deploy(manual))
    assert.deepEqual(snap(loaded),snap(manual))
    assert.equal(loaded.lastDeploy.score,option.score)
  }
})

test('加购后留零金，打出三条才收一金，连续两次报价分别失效，第三次不足 11 金',()=>{
  const g=dealt(3),a=extraHandOffer(g)
  assert(buyAndSelect(g,a,'hint'));assert(E.deploy(g))
  assert(!buyAndSelect(g,a,'hint'))
  const b=extraHandOffer(g)
  assert.deepEqual([b.balance,b.price,b.options.length,b.options[0].earned],[8,8,1,1])
  assert(buyAndSelect(g,b,'hint'))
  assert.equal(g.gold,0)
  assert(E.deploy(g))
  const c=extraHandOffer(g),state=snap(g)
  assert.deepEqual([g.gold,c.banked,c.price,c.options],[1,5,12,[]])
  assert(!buyAndSelect(g,b,'hint'));assert(!buyAndSelect(g,c,'hint'))
  assert.deepEqual(snap(g),state)
})

test('银边通行证只在实际支付时消耗一张，旧报价和伪造选牌不可扣款',()=>{
  const g=dealt(3),old=extraHandOffer(g)
  g.jokers.push({...E.JOKERS.find(j=>j.id==='silver-pass'),quantity:2,triggers:0,flash:0})
  const start=snap(g),offer=extraHandOffer(g)
  assert(offer.discounted)
  assert.equal(offer.price,2)
  const forged=structuredClone(offer)
  forged.options[0].ids=['missing']
  for(const quote of [forged,old,{...offer,price:0},null])assert(!buyAndSelect(g,quote,'hint'))
  assert(!buyAndSelect(g,offer,'missing'))
  assert.deepEqual(snap(g),start)
  assert(buyAndSelect(g,offer,'hint'))
  assert.equal(g.jokers.find(j=>j.id==='silver-pass').quantity,1)
  assert.equal(g.gold,10)
})

test('保留正常手数、选中牌、未安置和非备战时不推销，动画时钟不触发反复计算',()=>{
  const g=reactive(dealt(3))
  let calls=0
  const show=computed(()=>{calls++;return extraHandOffer(g)})
  const first=show.value
  E.tick(g,.25)
  assert.equal(show.value,first)
  assert.equal(calls,1)
  g.handsLeft=1
  assert.equal(show.value,null)
  g.energy=0
  assert(show.value)
  g.selected=[g.hand[0].id]
  assert.equal(show.value,null)
  g.selected=[]
  g.pendingRecruit={}
  assert.equal(show.value,null)
  g.pendingRecruit=null;g.phase='battle'
  assert.equal(show.value,null)
})

function pending(){
  const g=dealt(5)
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  assert(E.chooseReward(g,'army-experience-greater'));assert(E.nextWave(g))
  assert(E.selectCard(g,face(g,'♦A')));assert(E.deploy(g))
  return g
}
test('满编先结融合费再结镀金，不能预支安置完成后的方片收益',()=>{
  const g=pending(),{id}=g.pendingRecruit.unit
  const target='ally-54',price=E.pendingMerge(g,target).cost
  assert.equal(price,5)
  assert.deepEqual(fusionBudget(reload(g),price),{left:13,due:0,pending:1})
  const low=reload(g)
  low.gold=4
  const before=snap(low)
  assert.deepEqual(fusionBudget(low,price),{left:0,due:1,pending:1})
  assert(!E.resolveRecruit(low,id,'quick-fusion',target))
  assert.deepEqual(snap(low),before)
  assert(E.resolveRecruit(low,id,'training',target))
  assert.equal(low.gold,5)
  assert(E.resolveRecruit(g,id,'quick-fusion',target))
  assert.equal(reload(g).gold,14)
  assert.equal(fusionBudget(g,price),null)
})

test('藏牌研习按当前搭档和首手价试算，未确认、已研习和其他牌型不虚报',()=>{
  const g=E.restoreGame(sleeveCheckpoint())
  assert(E.chooseReward(g,'army-attack'))
  assert.equal(sleeveStudy(g,'pair'),null)
  assert(E.useTrick(g,face(g,'♥7')))
  const start=snap(g)
  assert.equal(sleeveStudy(g,'three'),null)
  assert.deepEqual(sleeveStudy(blind(g),'high'),{face:'♥7',before:12,after:44})
  assert.deepEqual(sleeveStudy(blind(g),'pair'),{face:'♥7',before:'48',after:'117'})
  assert.deepEqual(snap(g),start)
  assert(E.buyJoker(g,'pair-ink'))
  assert.deepEqual(sleeveStudy(g,'pair'),{face:'♥7',before:'54',after:'126'})
  assert(E.trainOrder(g,'pair','rescue'))
  assert.equal(sleeveStudy(g,'pair'),null)
  const loaded=reload(g)
  assert(E.nextWave(loaded))
  assert.equal(E.previewHand(loaded,[face(loaded,'♥7'),face(loaded,'♦7')]).score.total,126)
})

test('险境 42 真实交战，首副职与留金路线同一开战随机状态，效果来自士兵安置',()=>{
  const a=goldFork42('save'),b=goldFork42('partner')
  assert.deepEqual([a.ready.rng,a.ready.gold,a.result.phase,a.result.deaths],[2019143943,83,'lost',5])
  assert.deepEqual([b.ready.rng,b.ready.gold,b.result.phase,b.result.deaths],[2019143943,73,'shop',0])
  assert.deepEqual(a.ready.hand.map(faceOf),b.ready.hand.map(faceOf))
  assert.deepEqual(a.ready.combatLedger.orders.map(o=>o.score),b.ready.combatLedger.orders.map(o=>o.score))
})
