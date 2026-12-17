import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {JOKER_BY_ID} from './campaignRules.js'
import {escortRoutes,pickHandRoute} from './handRoutes.js'
import {escortMarks,escortRule,detonateEscort} from './escort.js'
import {escortSummary,itemEventGroups} from './reportTelemetry.js'
import {damageUnit} from './combatHealth.js'
import {validOrderScoreTrace} from './combatStats.js'
import {shopFit} from './marketBuilds.js'
import {issueOrder} from './recruitOrder.js'
import {courtCheckpoint,courtOpening,courtTrial} from '../scripts/court-route.mjs'
import {compareEscort,escortCheckpoint,pair,routes} from '../scripts/escort-route.mjs'

const red='blood-pact',black='last-laugh',royal='royal-command'
const checkpoint=escortCheckpoint()
const receipt=(g,id)=>g.combatLedger.itemEvents.filter(e=>e.id===id && e.orderId && e.triggered)
const combat=g=>receipt(g,black).find(e=>e.phase==='battle')
const reload=g=>{
  const restored=E.restoreGame(E.snapshotGame(g))
  assert(restored)
  return restored
}
function select(g,faces){
  for(const f of faces)assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===f).id))
}
function start(id,faces=pair){
  const g=E.restoreGame(checkpoint)
  assert(E.chooseReward(g,'army-attack'))
  assert(E.buyJoker(g,id))
  assert(E.nextWave(g))
  select(g,faces)
  assert(E.setOrderTarget(g,'knight'))
  return g
}
function field(id){
  const g=start(id,pair.concat(routes.find(r=>r.id===id).extras))
  assert(E.deploy(g))
  const updated=reload(g)
  assert(E.resolveRecruit(updated,updated.pendingRecruit.unit.id,'training',updated.allies[0].id))
  return updated
}
const end=g=>{while(g.phase==='battle')E.tick(g,.25);return g}
function own(g,...ids){
  for(const id of ids)if(!g.jokers.some(j=>j.id===id))g.jokers.push({...JOKER_BY_ID[id],triggers:0,flash:0})
}
function deal(g,faces){
  const pool=[...g.hand,...g.deck],cards=faces.map(f=>pool.find(c=>c.suit+c.rank===f))
  assert(cards.every(Boolean))
  const others=pool.filter(c=>!cards.includes(c))
  g.hand=cards.concat(others.splice(0,8-cards.length))
  g.deck=others
  g.selected=cards.map(c=>c.id)
}

for(const route of routes){
  const {id}=route
  test(id+' · 险境第三种子同店购入，同分同令同品质，真实交战与阵亡收益分账',()=>{
    const {original,withExtras}=compareEscort(checkpoint,route)
    assert.equal(original.ready.rng,withExtras.ready.rng)
    assert.equal(withExtras.ready.score,32)
    assert.equal(withExtras.combat.rng,4027380708)
    const g=field(id)
    assert(E.beginBattle(g))
    end(g)
    const report=g.lastCombatReport
    const group=itemEventGroups(report).find(r=>r.id===id)
    assert.equal(group.triggers,1+group.events.filter(e=>e.triggered && !e.orderId).length)
    assert.equal(group.triggers,g.jokers.find(j=>j.id===id).triggers)
    assert.match(escortSummary(report)[0].text,id===red?/180 盾/:/实伤 145/)
    assert.deepEqual(escortSummary(reload(g).lastCombatReport),escortSummary(report))
    if(id===black)assert.equal(group.effects.damage,report.systems.find(s=>s.id===black).damage)
  })

  test(id+' · 当前对子可定向比较，不窥牌、不发令、不偷换计分牌或领牌',()=>{
    const g=start(id,pair.slice().reverse())
    const before=structuredClone(g),offers=escortRoutes(g)
    const choice=offers.find(row=>row.id===(id===red?'shield':'blast'))
    assert(choice)
    assert.deepEqual(escortRoutes({...g,deck:[],rng:71}),offers)
    assert.deepEqual(g,before)
    assert(pickHandRoute(g,choice))
    assert.deepEqual(g.selected.slice(0,2),before.selected)
    assert.equal(g.selected.length,4)
    assert.equal(g.energy,before.energy)
    assert.equal(E.previewHand(g).score.total,32)
    assert.equal(g.stats.deploys,before.stats.deploys)
    const changed=structuredClone(choice)
    changed.faces.at(-1).rank='A'
    assert(!pickHandRoute(g,changed))
    assert.deepEqual(g.selected,choice.ids)
  })

  test(id+' · 预览、等待安置及刷新不消耗机会，重复点击只签发一次',()=>{
    const g=start(id,[...pair,...route.extras])
    const before=E.snapshotGame(g)
    assert(E.previewHand(g).scoreTrace.items.find(i=>i.id===id).eligible)
    assert.deepEqual(E.snapshotGame(g),before)
    assert(E.deploy(g))
    assert(!receipt(g,id).length)
    const pending=reload(g),args=[pending.pendingRecruit.unit.id,'training',pending.allies[0].id]
    assert(!E.resolveRecruit(pending,args[0],'training','missing'))
    assert(!receipt(pending,id).length)
    assert(E.resolveRecruit(pending,...args))
    assert(!E.resolveRecruit(pending,...args))
    assert.equal(receipt(pending,id).length,1)
    const after=reload(pending)
    assert(validOrderScoreTrace(after.lastDeploy.scoreTrace,true))
    assert.deepEqual(receipt(after,id),receipt(pending,id))
    assert.deepEqual(escortRoutes(after),[])
  })
}

test('黑牌首击前后读档和连续模拟得到相同战报、伤害和 RNG',()=>{
  const g=field(black)
  assert(E.beginBattle(g));E.tick(g,.1)
  assert(!combat(g))
  const before=reload(g)
  while(g.phase==='battle' && !combat(g))E.tick(g,.1)
  assert.equal(combat(g).effects.damage,145)
  const after=reload(g)
  for(const r of [g,before,after]){
    end(r)
    assert.deepEqual(r.lastCombatReport,g.lastCombatReport)
    assert.equal(r.rng,g.rng)
    assert.equal(r.lastCombatReport.itemEvents.filter(e=>e.id===black && e.orderId && e.phase==='battle').length,1)
  }
})

test('主令黑牌只跟原成员，镜像、后来者均不能借用，首击先击杀且周围无敌时不伪造伤害',()=>{
  const g=field(black)
  assert(E.beginBattle(g))
  const u=g.allies[0]
  u.attacks=1
  const hit={x:300,y:300,hp:0,dead:true}
  for(const fake of [{...u,id:'replacement'},{...u,echoUntil:2},{...u,side:'enemy'}]){
    detonateEscort(g,fake,hit,0,damageUnit)
    assert(!combat(g))
  }
  detonateEscort(g,u,hit,0,damageUnit)
  assert.equal(combat(g).effects.damage,0)
  assert.equal(combat(g).effective,false)
  assert.match(combat(g).reason,/伤害 0/)
  detonateEscort(g,u,hit,0,damageUnit)
  const group=itemEventGroups(g.combatLedger).find(e=>e.id===black)
  assert.deepEqual([group.triggers,group.effective],[1,0])
})

test('引爆取最近三名存活敌军，按护盾和实际缺口计入战报，不叠到士兵身上',()=>{
  const g=field(black)
  assert(E.beginBattle(g))
  const u=g.allies[0]
  u.attacks=1
  const center={x:300,y:300,hp:0}
  const targets=[0,1,2,3,126].map((dx,i)=>{
    const t=E.addUnit(g,'raider','enemy',1)
    Object.assign(t,{x:center.x+dx,y:center.y,hp:10,shield:i===1?90:0})
    return t
  })
  detonateEscort(g,u,center,0,damageUnit)
  assert.deepEqual(combat(g).targetIds,targets.slice(0,3).map(t=>t.id))
  assert.deepEqual(combat(g).effects,{damage:20,shieldDamage:72,targets:3})
  assert.equal(targets[1].shield,18)
  assert.equal(g.combatLedger.systems.find(s=>s.id===black).damage,20)
  assert.equal(g.combatLedger.units.find(s=>s.unitId===u.id).damage,0)
})

test('同手红黑牌各结算一次，按颜色最多两张，仅主令，不贡献筹码、红心治疗或方片金币',()=>{
  const g=E.createGame({seed:4,doctrine:'voice'})
  own(g,red,black,'red-echo','diamond-bank','black-wax','red-thread')
  const primary=E.addUnit(g,'knight','ally'),secondary=E.addUnit(g,'ranger','ally')
  deal(g,['♠A','♦K','♥9','♦4','♣3'])
  assert(E.setOrderTarget(g,'knight'))
  const base=E.previewHand(g,[g.selected[0]])
  const p=E.previewHand(g)
  assert.deepEqual(p.score,base.score)
  const gold=g.gold
  assert(issueOrder(g,'ranger'))
  assert.equal(g.gold,gold)
  assert.equal(receipt(g,'red-echo').length,0)
  assert.equal(primary.shield,36)
  assert.equal(secondary.shield,0)
  for(const id of [red,black]){
    const events=receipt(g,id)
    assert.equal(events.length,1)
    assert.deepEqual(events[0].targetIds,g.allies.filter(u=>u.type==='knight').map(u=>u.id))
  }
  deal(g,['♣Q','♦7','♣2'])
  assert(E.deploy(g))
  assert.equal(primary.shield,36)
  assert.equal(receipt(g,black).length,1)
  assert.equal(receipt(g,red).length,1)
})

test('安置改派后重新核对主令，不给已离队的战团加盾',()=>{
  const g=start(red,[...pair,'♥6'])
  assert(E.deploy(g))
  const target=g.allies.find(u=>!u.locked && !u.standard && !u.command)
  const incoming=g.pendingRecruit.unit
  assert(E.resolveRecruit(g,incoming.id,'replace',target.id,{orderTarget:'healer'}))
  assert.deepEqual(receipt(g,red)[0].targetIds,[incoming.id])
  assert.equal(receipt(g,red)[0].effects.shield,18)
  assert.equal(incoming.shield,27+18+24)
})

test('换波后随手牌次数刷新',()=>{
  const g=field(red)
  assert(E.beginBattle(g));end(g)
  assert(E.chooseReward(g,g.rewards[0].id))
  assert(E.nextWave(g))
  assert(!receipt(g,red).length)
  deal(g,['♦9','♠9','♥6'])
  assert(E.setOrderTarget(g,'knight'))
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  assert.equal(receipt(g,red).length,1)
})

test('商店提示区分未计分牌和计分牌，不写回旧奖励合同',()=>{
  const g=E.restoreGame(checkpoint)
  assert(E.chooseReward(g,'army-attack'))
  const before=structuredClone(g)
  assert.match(shopFit(g,red),/♥/)
  assert.match(shopFit(g,black),/♠/)
  assert.match(shopFit(g,royal),/随手牌/)
  assert.match(escortRule(black),/36/)
  assert.deepEqual(before,g)
})

test('主令最后一人被换下时不签发，也不会给替补偷加护盾',()=>{
  const g=start(red,[...pair,'♥6'])
  const only=g.allies.find(u=>!u.locked && !u.standard && !u.command)
  only.type='ranger'
  assert(E.setOrderTarget(g,'ranger'))
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'replace',only.id))
  assert.equal(receipt(g,red).length,0)
  const result=g.lastDeploy.scoreTrace.items.find(row=>row.id===red)
  assert.match(result.actual.reason,/没有实际接到主令/)
  assert.equal(result.actual.triggered,false)
  assert.equal(result.applied,false)
  assert.deepEqual(result.potential,{})
})

test('旧待安置存档按原合同处理，首次后续出牌才适用随手牌规则',()=>{
  const g=start(red,[...pair,'♥6'])
  assert(E.deploy(g))
  const old=E.snapshotGame(g)
  const trace=old.pendingRecruit.preview.scoreTrace
  trace.items=trace.items.filter(r=>r.id!==red)
  const restored=E.restoreGame(old)
  assert(E.resolveRecruit(restored,restored.pendingRecruit.unit.id,'training',restored.allies[0].id))
  assert.equal(receipt(restored,red).length,0)
  deal(restored,['♠K','♦4'])
  assert(E.deploy(restored))
  assert(E.resolveRecruit(restored,restored.pendingRecruit.unit.id,'training',restored.allies[0].id))
  assert.equal(receipt(restored,red).length,1)
})

test('皇家密令不能与第三幕重复算星级，集训达到上限不虚报额外经验',()=>{
  const g=E.createGame({seed:2})
  own(g,royal,'third-act')
  g.stats.deploys=2
  deal(g,['♣Q','♠Q','♥K'])
  assert(E.deploy(g))
  assert.equal(g.allies[0].level,3)
  assert.equal(receipt(g,royal)[0].effects.starGain,1)
  assert.equal(receipt(g,'third-act')[0].effective,false)
  const full=courtOpening(courtCheckpoint(38))
  select(full,['♦Q','♥Q','♠J'])
  const trainer=full.allies[0]
  trainer.trainingXp=998
  assert(E.deploy(full))
  assert(E.resolveRecruit(full,full.pendingRecruit.unit.id,'training',trainer.id))
  assert.equal(trainer.trainingXp,999)
  const event=receipt(full,royal)[0]
  assert.equal(event.effects.xpGain,0)
  assert.equal(event.effective,false)
})

test('同分对子可选只打两张、随打人头、凑五牌，实际返令和列盾与预览一致',()=>{
  const shop=courtCheckpoint(44)
  for(const [id,count,energy,shield,xp] of [['score',2,14,28,4],['royal',3,13,28,10],['five',5,13,35,10]]){
    const g=courtOpening(shop),prev=structuredClone(g)
    const row=escortRoutes(g).find(r=>r.id===id)
    assert.deepEqual(g,prev)
    assert.equal(row.plan.score.total,60)
    assert.equal(row.ids.length,count)
    assert.match(row.tradeoff,new RegExp('余 '+energy+' 军令'))
    assert(pickHandRoute(g,row))
    const restored=reload(g)
    assert(E.setOrderTarget(restored,'knight'))
    assert(E.deploy(restored))
    assert(E.resolveRecruit(restored,restored.pendingRecruit.unit.id,'training','ally-59'))
    assert.equal(restored.energy,energy)
    assert.equal(restored.lastDeploy.scoreTrace.order.bonus.shield,shield)
    assert.equal(restored.lastDeploy.scoreTrace.recruit.xp,xp)
    if(id!=='score')assert.equal(receipt(restored,royal)[0].effects.xpGain,6)
  }
})

test('险境种子 52 的单 K 与带 Q、J 仍同为 15 分，密令改变集训与实际拦截',()=>{
  const shop=courtCheckpoint(52)
  const a=courtTrial(52,'score',shop),b=courtTrial(52,'royal',shop)
  assert.equal(a.training.rng,b.training.rng)
  assert.deepEqual([a.report.life,b.report.life],[7,8])
  assert.deepEqual([a.training.xpGain,b.training.xpGain],[3,12])
})

test('手牌只标出实际参与搭档判定的随手牌，超出红牌上限仍不贡献',()=>{
  const g=E.createGame({seed:2})
  own(g,red,black,royal)
  deal(g,['♣A','♦Q','♥J','♦K','♠5'])
  const p=E.previewHand(g)
  const marks=escortMarks(p.scoreTrace)
  assert.deepEqual(g.selected.map(id=>marks[id]),[undefined,'谢幕献礼、皇家密令','谢幕献礼、皇家密令','皇家密令','最后的笑声'])
  assert.equal(p.score.total,16)
  assert.equal(p.scoreTrace.items.find(i=>i.id===red).potential.shield,36)
  assert.equal(p.scoreTrace.items.find(i=>i.id===black).potential.damagePerTarget,36)
})

test('无效的引爆来源不能把特技转给其他兵，也不能从损坏计分轨迹恢复爆炸',()=>{
  const g=field(black)
  const save=E.snapshotGame(g)
  save.combatLedger.orders[0].scoreTrace.items.find(i=>i.id===black).actual.targetIds=123
  const loaded=E.restoreGame(save)
  assert(loaded)
  assert(!loaded.combatLedger.orders[0].scoreTrace)
  assert(E.beginBattle(loaded))
  end(loaded)
  assert.equal(loaded.lastCombatReport.itemEvents.filter(e=>e.orderId && e.id===black && e.phase==='battle').length,0)
})

test('安置前满编主令 5 人，换掉一名后只计算实收 4 人的盾',()=>{
  const g=start(red,[...pair,'♥6'])
  assert.equal(E.previewHand(g).scoreTrace.items.find(i=>i.id===red).potential.shield,90)
  assert(E.deploy(g))
  const target=g.allies.find(u=>!u.locked && !u.standard && !u.command)
  const unit=g.pendingRecruit.unit
  assert(E.resolveRecruit(g,unit.id,'replace',target.id))
  const issued=receipt(g,red)[0]
  assert(!issued.targetIds.includes(unit.id))
  assert(!issued.targetIds.includes(target.id))
  assert.equal(issued.effects.shield,72)
  assert.equal(g.lastDeploy.scoreTrace.items.find(i=>i.id===red).potential.shield,72)
  assert.deepEqual(receipt(reload(g),red)[0],issued)
})
