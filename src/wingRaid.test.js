import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {playMuster} from '../scripts/measure-muster.mjs'
import {coversWings,wingThreat,wingResult} from './wingRaid.js'
import {orderCue} from './tacticalBrief.js'
import {unitStep} from './combatActions.js'

const save=E.snapshotGame
let ready,third
playMuster(6,'standard','specialists',(g,n,done)=>{
  if(g.wave!==7)return
  if(n===2)third=save(g)
  if(done){ready=save(g);return false}
},true,{captain:'unlocked'})

function start(formation='guard'){
  const g=E.restoreGame(ready)
  if(formation!=='guard')assert(E.setFormation(g,formation))
  assert.equal(g.formation,formation)
  assert(E.beginBattle(g))
  return g
}
function finish(g,step=.25){
  while(g.phase==='battle')E.tick(g,step)
  assert.equal(g.phase,'shop')
  return g.lastCombatReport
}

test('两翼只在第七至十一波且至少三只夜翼时暴露，末手和真实铁卫必须同时在场',()=>{
  const bats=ready.schedule.filter(e=>e.type==='bat')
  assert.equal(bats.length,3)
  for(const w of [1,6,12,13])assert(!wingThreat(w,bats))
  for(const w of [7,8,9,10,11]){
    assert(wingThreat(w,bats))
    assert(!wingThreat(w,bats.slice(1)))
  }
  const unit=ready.allies[0],pair={key:'pair',target:'knight'}
  assert(coversWings([unit],pair))
  assert(coversWings([unit],{key:'pair',target:'healer',secondary:'knight'}))
  assert(!coversWings([unit],{...pair,key:'high'}))
  assert(!coversWings([unit],{...pair,emptyGuard:true}))
  for(const change of [{dead:true},{hp:0},{echoUntil:8},{type:'mage'}])
    assert(!coversWings([{...unit,...change}],pair))
})

test('同一军团切换阵型，不增减敌人、不改属性、开战不多耗随机数，换阵能实际挡下第七波漏敌',()=>{
  const guard=start(),bats=guard.enemies.filter(e=>e.type==='bat')
  assert.deepEqual(guard.tacticsReport.wings,bats.slice(0,2).map(e=>e.id))
  assert.deepEqual(bats.slice(0,2).map(e=>[e.x,e.y]),[[840,152],[840,348]])
  assert.equal(guard.spawnIndex,ready.schedule.length)
  assert.equal(guard.enemies.length,ready.schedule.length)
  const stats=g=>g.enemies.map(({id,type,hp,atk,period,speed})=>({id,type,hp,atk,period,speed}))
  for(const formation of ['spread','hunt']){
    const other=start(formation)
    assert.deepEqual(other.schedule,guard.schedule)
    assert.deepEqual(stats(other),stats(guard))
    assert.equal(other.rng,guard.rng)
    assert.equal(other.tacticsReport.wings,undefined)
    assert.equal(wingResult(finish(other)),'')
    assert.equal(other.baseHp,ready.baseHp)
  }
  const report=finish(guard)
  assert.equal(guard.baseHp,ready.baseHp-1)
  assert.equal(report.lifeEvents.find(e=>e.kind==='loss').unitId,bats[1].id)
  assert.equal(wingResult(report),'下翼突破 · 损失 1 生命')
})

test('同一开局末手保留对子列盾，安置后封翼且战报、读档和换波一致',()=>{
  const g=E.restoreGame(third)
  const cards=g.hand.filter(c=>c.rank==='5').slice(0,2)
  assert.equal(cards.length,2)
  for(const c of cards)assert(E.selectCard(g,c.id))
  assert(E.setOrderTarget(g,'knight'))
  const plan=E.previewHand(g)
  assert.match(orderCue(g,plan).text,/列盾后出战/)
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  assert.match(orderCue(g).text,/已封翼/)
  assert(E.beginBattle(g))
  assert.deepEqual(g.tacticsReport.wings,[])
  const report=finish(g)
  assert.match(wingResult(report),/末手列盾/)
  assert.equal(g.baseHp,third.baseHp)
  const shop=E.restoreGame(save(g))
  assert.deepEqual(shop.lastCombatReport,report)
  assert(E.chooseReward(shop,shop.rewards[0].id))
  assert(E.nextWave(shop))
  assert.equal(shop.tacticsReport.wings,undefined)
  assert.equal(shop.lastCombatReport,null)
  assert.equal(E.restoreGame(save(shop)).wave,8)
})

test('夜翼直进可以被同侧近战拦住，死亡后不把任务转移给第三只',()=>{
  const g=start(),[wing,,centre]=g.enemies.filter(e=>e.type==='bat')
  const [blocker]=g.allies
  const {x,y}=wing
  unitStep(g,wing,E.STEP)
  assert(wing.x<x)
  assert.equal(wing.y,y)
  Object.assign(blocker,{x:wing.x-10,y})
  const pinned=wing.x
  wing.cooldown=0
  unitStep(g,wing,E.STEP)
  assert.equal(wing.x,pinned)
  assert.equal(wing.attacks,1)
  wing.hp=0
  E.tick(g,.25)
  assert(!g.tacticsReport.wings.includes(centre.id))
  assert.deepEqual(E.restoreGame(save(g)).tacticsReport.wings,g.tacticsReport.wings)
})

test('交战中刷新和逐步模拟完整结果一致，旧档不追加入侵，损坏标记被拒绝',()=>{
  const g=start()
  for(let i=0;i<21;i++)E.tick(g,.25)
  const snapshot=save(g),slow=E.restoreGame(snapshot)
  const old=structuredClone(snapshot)
  delete old.tacticsReport.wings
  assert.equal(E.restoreGame(old).tacticsReport.wings,undefined)
  const [first]=snapshot.tacticsReport.wings
  for(const wings of [[first,first],[first],[first,'ally-1'],[first,g.enemies.find(u=>u.type!=='bat').id]]){
    const bad=structuredClone(snapshot)
    bad.tacticsReport.wings=wings
    assert.equal(E.restoreGame(bad),null)
  }
  finish(g)
  finish(slow,E.STEP)
  assert.deepEqual(save(slow),save(g))
})

test('战报只统计本波两只侧袭者的实际突破，超时和其他突破不冒领，零生命失守不多扣',()=>{
  const report={tacticsReport:{wings:['enemy-1','enemy-2']},lifeEvents:[]}
  const loss={kind:'loss',source:'breach',unitId:'enemy-1',amount:1}
  report.lifeEvents.push({...loss,source:'timeout'},{...loss,unitId:'enemy-3'})
  assert.equal(wingResult(report),'两翼均无突破')
  report.lifeEvents.push({...loss,amount:0,failed:true})
  assert.equal(wingResult(report),'上翼突破 · 损失 0 生命 · 零生命再漏敌，失守')
})
