import test from 'node:test'
import assert from 'node:assert/strict'
import {reactive} from 'vue'
import * as E from './engine.js'
import {faceOf} from './gameState.js'
import {printTrial} from './printTrial.js'

const start=(doctrine='sleeve')=>E.createGame({seed:41,doctrine,difficulty:'veteran'})
const quote=g=>printTrial(g,g.hand[0].id,[g.hand[1].id])
function play(g,trial,row){
  for(const id of trial.ids)assert(E.selectCard(g,id))
  const plan=E.previewHand(g)
  assert.deepEqual([plan.name,plan.profession,plan.score.total,plan.cost],[row.name,row.profession,row.score,trial.extra?0:row.cost])
  const prior=g.gold
  assert(E.deploy(g))
  assert.equal(g.lastDeploy.score,row.score)
  assert.equal(g.gold-prior,row.gold ?? 0)
}

test('夹层险境 41 用同组实体牌试两种打法，改印前后分数、军令、征兵和镀金都与实发一致',()=>{
  const g=start(),before=E.snapshotGame(g)
  const sealed=new Proxy(g,{get(target,key){
    assert(!['seed','rng','deck','logs','sequence','time'].includes(key),'unexpected '+String(key))
    return target[key]
  }})
  const trial=quote(sealed)
  assert.deepEqual(quote(reactive(g)),trial)
  assert.deepEqual(E.snapshotGame(g),before)
  assert.deepEqual(trial.before,{faces:['♦7','♥A','♣7'],name:'对子',score:48,profession:'随军牧师',
    floor:'常备',cost:3,overflow:false,gold:1})
  assert.deepEqual(trial.after,{faces:['♦7','♦7','♣7'],name:'三条',score:153,profession:'长弓手',
    floor:'稀有',cost:4,overflow:false,gold:2})
  assert.deepEqual([trial.price,trial.extra,trial.shortfall],[2,0,0])
  play(E.restoreGame(before),trial,trial.before)
  assert(E.printCards(g,g.hand[0].id,[g.hand[1].id]))
  assert.equal(g.gold,before.gold-trial.price)
  play(E.restoreGame(E.snapshotGame(g)),trial,trial.after)
})

test('无出牌次数时试算包含额外一手的费用，手数和军令同时不足也只加购一次',()=>{
  const g=start()
  for(const faces of [['♦7','♣7'],['♥A','♣2','♦3','♦5','♠4'],['♣10','♦10']]){
    for(const f of faces)assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===f).id))
    assert(E.deploy(g))
  }
  const trial=quote(g)
  assert.deepEqual([g.handsLeft,trial.after.name,trial.after.gold,trial.price,trial.extra,trial.affordable],[0,'对子',0,2,4,true])
  assert.equal(quote({...g,energy:0}).extra,4)
  assert(E.printCards(g,g.hand[0].id,[g.hand[1].id]))
  assert(!E.previewHand(g,trial.ids).canDeploy)
  assert(E.buyExtraHand(g,trial.extra))
  play(g,trial,trial.after)
})

test('镀金不可抵预付款，改印后军令不够要加一手，真实通行证与预付手数不重复抵减',()=>{
  const g=start()
  g.energy=3
  g.gold=3
  g.jokers.push({...E.JOKERS.find(j=>j.id==='silver-pass'),quantity:1,triggers:0,flash:0})
  const trial=quote(g)
  assert.deepEqual([trial.price,trial.extra,trial.after.gold,trial.affordable,trial.shortfall],[2,2,2,false,1])
  g.gold+=trial.shortfall
  assert(E.buyExtraHand(g,trial.extra))
  assert.equal(E.extraHandPrice(g),8)
  const prepaid=quote(g)
  assert.deepEqual([prepaid.affordable,prepaid.extra,prepaid.after.cost],[true,0,0])
  assert(E.printCards(g,g.hand[0].id,[g.hand[1].id]))
  play(g,prepaid,prepaid.after)
})

test('四张改印按阶梯全额计价，试算对五张计分方片封顶。同面、重复目标和无效状态不报出价',()=>{
  const g=start(),[source,b,c,d,e]=g.hand.map(c=>c.id)
  const before=E.snapshotGame(g)
  const t=printTrial(g,source,[b,c,d,e])
  assert.deepEqual([t.after.name,t.after.score,t.after.gold,t.price,t.shortfall],['同花五条',3120,3,14,6])
  assert(!E.printCards(g,source,[b,c,d,e]))
  for(const ids of [[],[source],[b,b],['missing'],[b,c,d,e,g.hand[5].id]])assert.equal(printTrial(g,source,ids),null)
  assert.equal(printTrial(g,'missing',[b]),null)
  assert.equal(quote({...g,phase:'battle'}),null)
  assert.equal(quote({...g,pendingRecruit:{}}),null)
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.printCards(g,source,[b]))
  assert.equal(quote(g),null)
  const second=printTrial(g,source,[c,d])
  assert.equal(second.price,7)
  assert.equal(second.shortfall,1)
})

test('鬼手改点落在目标时被改印覆盖，落在底本时保留改点但只复制原牌，不见镀金搭档就不报金币',()=>{
  for(const [index,step,expect] of [[1,-1,153],[0,1,100]]){
    const g=start('iron')
    assert(E.useTrick(g,g.hand[index].id,step))
    const t=quote(g)
    assert.deepEqual([t.after.score,t.before.gold,t.after.gold],[expect,null,null])
    assert(g.palmedCard)
    assert(E.printCards(g,g.hand[0].id,[g.hand[1].id]))
    assert.equal(!!g.palmedCard,index===0)
    assert.equal(faceOf(g.hand[1]),'♦7')
    play(g,t,t.after)
  }
})

test('卖出镀金后不再显示试算收入，先前改印后的实体牌占位不丢失',()=>{
  const g=start()
  assert(E.printCards(g,g.hand[0].id,[g.hand[1].id]))
  for(const id of E.recommendHand(g))assert(E.selectCard(g,id))
  assert(E.deploy(g))
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  assert(E.chooseReward(g,g.rewards[0].id))
  assert(E.sellJoker(g,'diamond-bank'))
  assert(E.nextWave(g))
  assert.equal(quote(g).after.gold,null)
  assert.equal(g.cardEdits['♥A'],'♦7')
})
