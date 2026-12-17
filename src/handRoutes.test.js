import test from 'node:test'
import assert from 'node:assert/strict'
import {computed,reactive} from 'vue'
import {playMuster} from '../scripts/measure-muster.mjs'
import * as E from './engine.js'
import {acquireBuildPassive} from './buildPassives.js'
import {handRoutes,pickHandRoute,heldPair,growthOption} from './handRoutes.js'
import {materialShare,FUSION_COST} from './forge.js'

// Checkpoints all come from the same public actions used by the balance replay.
function checkpoint(seed,policy,wave,at){
  let save
  playMuster(seed,'standard',policy,(g,n,done)=>{
    if(!done && g.wave===wave && n===at){
      save=E.snapshotGame(g)
      return false
    }
  },true,{captain:'unlocked'})
  assert(save)
  return ()=>E.restoreGame(save)
}
const last=checkpoint(6,'rotate',7,2)
const two=checkpoint(6,'spreadTraining',7,1)
const boss=checkpoint(15,'spreadTraining',12,2)
const offer=(g,id)=>handRoutes(g).find(r=>r.id===id)
const hold=g=>handRoutes(g).find(r=>r.hold)

function train(g){
  assert(E.deploy(g))
  assert.deepEqual(handRoutes(g),[])
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
}
function reserve(g){
  const row=hold(g)
  assert(pickHandRoute(g,row))
  return {first:row.ids,cards:row.hold,at:g.stats.deploys,wave:g.wave}
}

test('比较只看当前牌面与已知条件，预览不揭晓新兵、不改变存档和 RNG',()=>{
  const g=last(),before=structuredClone(g)
  const rows=handRoutes(g)
  assert.deepEqual(rows.map(r=>[r.id,r.plan.score.total,r.plan.cost]),[['score',135,4],['guard',40,3],['march',15,2]])
  assert.deepEqual(rows,handRoutes(g))
  assert.deepEqual(g,before)
  const unknown={...g,deck:[],rng:1,seed:999}
  assert.deepEqual(handRoutes(unknown),rows)
  for(const r of rows){
    assert.equal(r.plan.grade,r.plan.captainGrade)
    assert.equal(r.plan.reserve[0].talents,undefined)
  }
})

test('比较打法等同逐张选牌与点战团，不提前发令，读档后结果一致',()=>{
  for(const start of [last,two,boss])for(const r of handRoutes(start())){
    const g=start(),manual=start()
    assert(pickHandRoute(g,r))
    for(const id of r.ids)assert(E.selectCard(manual,id))
    assert(E.setOrderTarget(manual,r.target))
    assert.deepEqual(g,manual)
    const s=E.snapshotGame(g)
    assert.deepEqual(E.previewHand(E.restoreGame(s)),E.previewHand(manual))
    assert.deepEqual(E.previewHand(g,r.ids,{trace:false}),r.plan)
  }
})

test('未满编、出牌不足、战斗及失效选择不执行快捷操作',()=>{
  assert.deepEqual(handRoutes(E.createGame({seed:4})),[])
  const g=last(),row=offer(g,'score')
  for(const changes of [{energy:0},{handsLeft:0},{phase:'battle'},{allies:g.allies.slice(1)}]){
    const edited={...g,...changes}
    assert.deepEqual(handRoutes(edited),[])
    assert(!pickHandRoute(edited,row))
  }
  assert(E.buyExtraHand(g))
  const paid=structuredClone(g)
  assert(!pickHandRoute(g,row))
  assert.deepEqual(g,paid)
  assert(handRoutes(g).every(r=>r.plan.cost===0))
})

test('留对只标注原牌，第一手正常出牌及安置后可以手选回，仍不自动出牌',()=>{
  const g=two(),row=hold(g)
  assert.equal(row.tradeoff,'本手少 28 分，下手打对子需 3 军令')
  const mark=reserve(g)
  const ids=mark.cards.map(c=>c.id)
  assert.deepEqual(heldPair(g,mark),{ready:false,ids})
  assert(!ids.some(id=>g.selected.includes(id)))
  assert(E.deploy(g))
  assert.equal(heldPair(g,mark),null)
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  const before=structuredClone(g)
  assert.deepEqual(heldPair(g,mark),{ready:true,ids})
  assert.deepEqual(g,before)
  assert.deepEqual(g.selected,[])
  assert.equal(E.previewHand(g,ids).score.total,28)
  assert.equal(g.handsLeft,1)
  assert.equal(heldPair(g,{...mark,wave:6}),null)
  assert.equal(heldPair(g,{...mark,at:mark.at-1}),null)
  assert.equal(heldPair({...g,energy:0},mark),null)
  assert.equal(heldPair({...g,formation:'hunt'},mark),null)
  assert.equal(heldPair({...g,palmedCard:{id:ids[0],step:1}},mark),null)
  assert.equal(heldPair({...g,hand:g.hand.filter(c=>c.id!==ids[0])},mark),null)
  assert.equal(heldPair({...g,allies:g.allies.map(u=>({...u,hp:0}))},mark),null)
})

test('留对前核算两手真实军令、轻装返还与加购的免军令次数',()=>{
  const g=two()
  g.energy=4
  assert(!hold(g))
  assert(acquireBuildPassive(g,'light-march'))
  assert.equal(hold(g).plan.cost,2)
  const mark=reserve(g)
  train(g)
  assert.equal(g.energy,3)
  assert(heldPair(g,mark)?.ready)
  const paid=two()
  paid.energy=0
  assert(E.buyExtraHand(paid))
  assert(!hold(paid))
  assert(E.buyExtraHand(paid))
  assert.match(hold(paid).tradeoff,/免军令/)
  assert.equal(hold(paid).plan.cost,0)
})

test('换走留牌、改变手牌或切阵后不再沿用旧的封翼方案',()=>{
  const g=two(),row=hold(g)
  assert(E.selectCard(g,row.hold[0].id))
  assert(E.discard(g))
  const changed=structuredClone(g)
  assert(!pickHandRoute(g,row))
  assert.deepEqual(g,changed)
  const b=last()
  assert(E.setFormation(b,'hunt'))
  assert(!offer(b,'guard'))
  b.royalMarch=true
  assert(!offer(b,'march'))
})

test('留对后原地改印两张牌，即使新牌仍为对子也解除旧标记',()=>{
  const g=two(),mark=reserve(g)
  train(g)
  const {ids}=heldPair(g,mark)
  const king=g.hand.find(c=>c.rank==='K')
  assert(E.printCards(g,king.id,ids))
  assert.equal(E.previewHand(g,ids).key,'pair')
  assert.deepEqual(mark.cards.map(c=>c.suit+c.rank),['♣2','♥2'])
  assert.equal(heldPair(g,mark),null)
})

test('按保底牌面识别免费升星与首副职，核对实际安置的种类、费用和材料属性',()=>{
  for(const [id,kind,price] of [['grow','promote',0],['hold','profession',FUSION_COST]]){
    const g=two(),row=offer(g,id)
    const plan=growthOption(g,row.plan)
    assert.equal(plan.kind,kind)
    assert.equal(plan.price,price)
    if(price)assert.equal(growthOption({...g,gold:price-1},row.plan),null)
    assert(pickHandRoute(g,row))
    assert(E.deploy(g))
    const target=g.allies.find(u=>u.id===plan.unitId)
    const actual=E.pendingMerge(g,target.id)
    assert.deepEqual([actual.kind,actual.cost],[kind,price])
    assert.equal(plan.share,materialShare(g,target,g.pendingRecruit.unit,kind))
  }
})

test('逐帧备战计时不重算全部手牌，实际费用变化立即刷新',()=>{
  const g=reactive(two())
  let calls=0
  const rows=computed(()=>{calls++;return handRoutes(g)})
  assert.equal(rows.value[0].plan.cost,4)
  E.tick(g,.2)
  assert.equal(rows.value[0].plan.cost,4)
  assert.equal(calls,1)
  assert(E.buyExtraHand(g))
  assert.equal(rows.value[0].plan.cost,0)
  assert.equal(calls,2)
})

test('第七波护卫收尾与第十二波改派亲征通过真实出牌影响战斗',()=>{
  function battle(start,id,target){
    const g=start()
    assert(pickHandRoute(g,offer(g,id)))
    if(target)assert(E.setOrderTarget(g,target))
    train(g)
    assert(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    const report=g.lastCombatReport
    const ids=report.tacticsReport.bellFlank?.ids || []
    const leaks=report.lifeEvents.filter(e=>e.kind==='loss' && e.source==='breach' && ids.includes(e.unitId))
    return [g.phase,g.baseHp,report.tacticsReport.march?.suit,leaks.length]
  }
  assert.deepEqual(battle(last,'score'),['shop',13,undefined,0])
  assert.deepEqual(battle(last,'guard'),['shop',14,undefined,0])
  assert.deepEqual(battle(boss,'score'),['lost',0,undefined,3])
  assert.deepEqual(battle(boss,'score','knight'),['won',5,undefined,3])
  assert.deepEqual(battle(boss,'march'),['won',9,'♠',1])
})
