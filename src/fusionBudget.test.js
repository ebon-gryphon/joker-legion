import assert from 'node:assert/strict'
import test from 'node:test'
import * as E from './engine.js'
import {faceOf} from './gameState.js'
import {professionId,activeProfessionJobs} from './professionFusion.js'
import {fusionCost,mergeWarning,nextPartnerCost} from './forge.js'
import {quickFusionOffer} from './recruitOrder.js'
import {growthOption} from './handRoutes.js'
import {buyAndSelect,extraHandOffer} from './extraHandOffer.js'
import {goldCheckpoint} from '../scripts/measure-gold-play.mjs'

const snap=E.snapshotGame
const reload=g=>E.restoreGame(snap(g))
const partner=u=>{u.fusionJobs=[professionId(u),'fire']}
const select=(g,key)=>assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===key).id))

// Real wave-two rack with five different primary jobs, a diamond bank, and no
// legacy price counters. Vary the previous partners, leaving the shield free.
function ready(n) {
  const g=E.restoreGame(goldCheckpoint(39,5))
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  assert(E.chooseReward(g,'army-experience-greater'))
  assert(E.nextWave(g))
  g.allies.slice(1,n+1).forEach(partner)
  return g
}

test('新增上阵双职兵按人数报价，普通与快捷融合逐档实扣，先付款再结镀金，待安置读档不重扣',()=>{
  for(const [n,price] of [5,5,12,22,36].entries()){
    const g=ready(n),target=g.allies[0].id
    g.gold=price
    select(g,'♦A')
    assert(E.deploy(g))
    const id=g.pendingRecruit.unit.id
    assert.equal(E.pendingMerge(g,target).cost,price)
    for(const action of ['quick-fusion','fusion']){
      const copy=reload(g)
      assert.equal(E.pendingMerge(copy,target).cost,price)
      copy.gold--
      const before=snap(copy)
      assert.match(quickFusionOffer(copy,target).reason,/还缺 1 金币/)
      assert(!E.resolveRecruit(copy,id,action,target))
      assert.deepEqual(snap(copy),before)
      copy.gold++
      assert(E.resolveRecruit(copy,id,action,target))
      assert.equal(copy.gold,1)
      assert.equal(copy.allies.filter(u=>activeProfessionJobs(u).length===2).length,n+1)
      const restored=reload(copy),after=snap(restored)
      assert(!E.resolveRecruit(restored,id,action,target))
      assert.deepEqual(snap(restored),after)
      assert.equal(restored.gold,1)
    }
  }
})

test('工坊与拖动按合并前后净增计价，主兵已有副职或双职材料让出名额均不加价',()=>{
  for(const [a,b,price] of [[0,3,12],[0,1,5],[1,3,5],[1,2,5]]){
    const g=ready(2),main=g.allies[a],donor=g.allies[b]
    const quote=()=>E.drillPreview(g,donor.id,main.id)
    assert.equal(fusionCost(g,main,donor),price)
    assert.equal(quote().cost,price)
    g.gold=price-1
    assert.match(quote().text,/还缺 1 金币/)
    const before=snap(g)
    assert(!E.drill(g,donor.id,main.id))
    assert(!E.forgeUnit(g,main.id,donor.id,'profession'))
    assert.deepEqual(snap(g),before)
    g.gold++
    assert(E.drill(g,donor.id,main.id))
    assert.equal(g.gold,0)
    assert.equal(g.allies.length,4)
    assert.equal(nextPartnerCost(reload(g)),a===1 && b===2 ? 5 : price===12 ? 22 : 12)
  }
})

test('只数实际在场的双职兵，候补、阵亡、镜像、第三职业不占新名额，费用变化使原确认失效',()=>{
  const g=ready(2),[main,a,b,donor]=g.allies
  const fingerprint=()=>mergeWarning(g,main.id,donor.id,'profession').fingerprint
  const received=fingerprint()
  assert.equal(nextPartnerCost(g),12)
  a.fusionJobs.push('archer')
  g.reserves.push({...a,id:'reserve'})
  g.allies.push({...b,id:'fallen',hp:0},{...b,id:'echo',echoUntil:10})
  assert.equal(nextPartnerCost(g),12)
  partner(g.allies[4])
  assert.equal(nextPartnerCost(g),22)
  assert.notEqual(fingerprint(),received)
})

test('同职升星和品质升阶在已有双职兵时仍免费',()=>{
  for(const kind of ['promote','ascend']){
    const g=ready(2),[main,,,donor]=g.allies
    if(kind==='promote')Object.assign(donor,{jobId:professionId(main),type:main.type,pattern:main.pattern})
    else main.grade=donor.grade=4
    g.gold=0
    assert(E.forgeUnit(g,main.id,donor.id,kind))
    assert.equal(g.gold,0)
    assert.equal(kind==='promote'?main.level:main.grade,kind==='promote'?2:5)
  }
})

test('预选和加购试算先扣手价再核对新增双职费，新旧报价不可混用',()=>{
  for(const [n,price] of [[2,12],[3,22],[4,36]]){
    const g=ready(n)
    for(const u of g.allies)u.level=3
    g.gold=price
    select(g,'♠5')
    assert.equal(growthOption(g,E.previewHand(g)).price,price)
    g.gold--
    assert.equal(growthOption(g,E.previewHand(g)),null)
    select(g,'♠5')
    g.handsLeft=0
    g.gold+=E.extraHandPrice(g)
    const low=extraHandOffer(g)
    assert.equal(low.options[0].placement,'满编 · 新增第 '+(n+1)+' 名双职兵需 '+price+' 金，还差 1 金')
    g.gold++
    const affordable=extraHandOffer(g)
    assert(affordable.options[0].placement.includes('另付 '+price+' 金'))
    if(n<4)partner(g.allies[n+1])
    else delete g.allies[n].fusionJobs
    const before=snap(g)
    assert(!buyAndSelect(g,affordable,'hint'))
    assert.deepEqual(snap(g),before)
  }
})
