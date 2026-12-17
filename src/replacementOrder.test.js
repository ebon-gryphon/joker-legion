import assert from 'node:assert/strict'
import test from 'node:test'
import * as E from './engine.js'
import {acquireBuildPassive,scaleBuildOrder} from './buildPassives.js'
import {deliverEnlistments} from './campArmy.js'
import {deriveDeployFacts} from './presentationFacts.js'
import {replacementOrder} from './recruitOrder.js'
import {placementImpact} from './tacticalBrief.js'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'

const ranger={orderTarget:'ranger'}
const reload=g=>E.restoreGame(E.snapshotGame(g))
function fight(g){
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  return g.lastCombatReport
}

// No edited health, deck or roster. The hand can add the first ranger.
function pendingThree(branch,seed=3,priorWave=4,rank='8'){
  const g=E.restoreGame(tacticsCheckpoint(seed,'standard','partners',priorWave))
  fight(g)
  assert(E.chooseReward(g,g.rewards[0].id))
  assert(E.trainOrder(g,'three',branch))
  assert(E.nextWave(g))
  assert(!g.allies.some(u=>u.type==='ranger'))
  for(const c of g.hand.filter(c=>c.rank===rank))assert(E.selectCard(g,c.id))
  assert.equal(E.previewHand(g).key,'three')
  assert(!E.setOrderTarget(g,'ranger'))
  assert(E.deploy(g))
  return g
}

for(const branch of ['snipe','volley'])test('第 5 波替换上阵可将原战令交给唯一的新游侠，实战与续档 · '+branch,()=>{
  const g=pendingThree(branch)
  const before=E.snapshotGame(g), retiring=g.allies[0], {unit,preview}=g.pendingRecruit
  const option=replacementOrder(g,retiring.id)
  assert.deepEqual(option,{target:'ranger',original:'knight',remaining:4,royal:false})
  assert.match(placementImpact(g,'replace',retiring,option.target).text,/游侠受令 1 人/)
  assert.match(placementImpact(g,'replace',retiring).text,/铁卫受令 4 人/)
  assert.deepEqual(E.snapshotGame(g),before)
  const original=reload(g)
  assert(E.resolveRecruit(original,unit.id,'replace',retiring.id))
  assert.equal(original.lastDeploy.target,'knight')
  assert.match(original.combatLedger.bookEvents.at(-1).reason,/没有受令游侠/)
  const moved=reload(g)
  assert(E.resolveRecruit(moved,unit.id,'replace',retiring.id,ranger))
  assert.equal(moved.allies.length,E.FIELD_LIMIT)
  assert.equal(moved.lastDeploy.target,'ranger')
  assert.equal(moved.orderTarget,'ranger')
  assert.equal(moved.lastDeploy.score,370)
  assert.doesNotMatch(moved.lastDeploy.scoreTrace.order.branch.description,/没有受令游侠/)
  for(const k of ['gold','energy','handsLeft','hand','deck','stats','rng'])assert.deepEqual(moved[k],original[k],k)
  assert.equal(moved.allies[0].atk,unit.atk+preview.bonus.force)
  assert.equal(original.allies[0].atk,unit.atk)
  for(const [i,u] of moved.allies.entries())if(i){
    assert.equal(u.atk,before.allies[i].atk)
    assert.equal(original.allies[i].atk,u.atk+preview.bonus.force)
  }
  const after=E.snapshotGame(moved)
  const receipt=deriveDeployFacts(before,after)
  assert.deepEqual(receipt.orderRecipients.map(u=>u.id),[unit.id])
  assert.equal(receipt.order.target,'ranger')
  assert(!E.resolveRecruit(moved,unit.id,'replace',retiring.id,ranger))
  assert.deepEqual(E.snapshotGame(moved),after)
  const continued=reload(moved)
  assert(E.setFormation(continued,'spread'))
  const report=fight(continued), event=report.bookEvents.at(-1)
  assert.equal(report.orders.at(-1).target,'ranger')
  assert.deepEqual(event.armed,[unit.id])
  assert.deepEqual(event.targets,[unit.id])
  assert.equal(event.id,branch)
  assert(event.hits>0 && event.damage>0)
  if(branch==='volley')assert.equal(event.shots,1)
  assert.deepEqual(reload(continued).lastCombatReport.bookEvents,report.bookEvents)
})

test('种子 22 第 6 波同一手三条只改令，首领战狙杀真实影响胜负',()=>{
  const save=E.snapshotGame(pendingThree('snipe',22,5,'J'))
  const run=choice=>{
    const g=E.restoreGame(save)
    assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'replace','ally-60',choice))
    assert(E.setFormation(g,'hunt'))
    assert(E.beginBattle(g))
    const start=[g.rng,g.gold,g.energy,g.lastDeploy.score]
    while(g.phase==='battle')E.tick(g,.25)
    return {start,phase:g.phase,life:g.baseHp,event:g.lastCombatReport.bookEvents.at(-1)}
  }
  const original=run(), moved=run(ranger)
  assert.deepEqual(moved.start,original.start)
  assert.deepEqual([original.phase,original.life,original.event.damage],['lost',0,0])
  assert.deepEqual([moved.phase,moved.life,moved.event.hits,moved.event.damage],['shop',12,23,704.45])
})

test('改派拒绝非替换、锁定、战团伪造、未满编和收编，拒绝前后快照不变',()=>{
  const g=pendingThree('snipe')
  const {unit}=g.pendingRecruit, retiring=g.allies[0]
  const refuse=(action,choice=ranger)=>{
    const before=E.snapshotGame(g)
    assert(!E.resolveRecruit(g,g.pendingRecruit.unit.id,action,retiring.id,choice))
    assert.deepEqual(E.snapshotGame(g),before)
  }
  for(const action of ['reserve','training','fusion','quick-fusion'])refuse(action)
  for(const orderTarget of ['mage','knight','constructor',null])refuse('replace',{orderTarget})
  assert(E.toggleSoldierLock(g,retiring.id))
  assert.equal(replacementOrder(g,retiring.id),null)
  refuse('replace')
  assert(E.toggleSoldierLock(g,retiring.id))
  const last=g.allies.pop()
  refuse('replace')
  g.allies.push(last)
  assert(E.resolveRecruit(g,unit.id,'training',retiring.id))
  g.waveBonuses.active.enlistPatterns.push('twoPair')
  deliverEnlistments(g)
  assert.equal(g.pendingRecruit.source,'enlist')
  refuse('replace',{orderTarget:'knight'})
})

// Isolate interactions with a second order, a royal flush and build passives
// using real cards from the initial deck and a pre-existing five-man company.
function company(faces,extra='knight'){
  const g=E.createGame({seed:3,doctrine:'voice'})
  for(const type of ['knight','healer','knight','knight',extra])E.addUnit(g,type,'ally')
  const stock=[...g.hand,...g.deck]
  const cards=faces.map(face=>stock.find(c=>c.suit+c.rank===face))
  assert(cards.every(Boolean))
  const others=stock.filter(c=>!cards.includes(c))
  g.hand=[...cards,...others.splice(0,8-cards.length)]
  g.deck=others
  for(const card of cards)assert(E.selectCard(g,card.id))
  assert(E.setOrderTarget(g,'knight'))
  return g
}
const three=['♥8','♠8','♣8']

test('已有游侠时不能借最后一人退役绕过原战团选择',()=>{
  const g=company(three,'ranger')
  assert(E.deploy(g))
  const old=g.allies.at(-1),before=E.snapshotGame(g)
  assert.equal(replacementOrder(g,old.id),null)
  assert(!E.resolveRecruit(g,g.pendingRecruit.unit.id,'replace',old.id,ranger))
  assert.deepEqual(E.snapshotGame(g),before)
})

test('替嗓仅改派主令，复令保留半份，主将军令按实际受令者判断',()=>{
  for(const index of [0,1]){
    const g=company(three), [guard,priest]=g.allies
    assert(E.designateChampion(g,g.allies[index].id))
    assert(acquireBuildPassive(g,'captain-orders'))
    assert(acquireBuildPassive(g,'reserve-instructor'))
    assert(E.useTrick(g,'healer'))
    const {unit,preview}=g.pendingRecruit
    const atk=[guard.atk,priest.atk,unit.atk]
    assert.equal(!!preview.captainBonus,index===0)
    const echoBonus=index===1?scaleBuildOrder(E.echoOrderBonus(preview.bonus),1.3):undefined
    assert.deepEqual(preview.echoCaptainBonus,echoBonus)
    assert(E.resolveRecruit(g,unit.id,'replace',g.allies.at(-1).id,ranger))
    assert.equal(guard.atk,atk[0])
    const secondary=E.echoOrderBonus(preview.bonus)
    assert.equal(priest.atk,atk[1]+(index===1?scaleBuildOrder(secondary,1.3):secondary).force)
    assert.equal(unit.atk,atk[2]+preview.bonus.force)
    const order=g.combatLedger.orders.at(-1)
    assert.deepEqual([order.target,order.secondary],['ranger','healer'])
    assert.equal(order.scoreTrace.order.captainBonus,undefined)
    assert.deepEqual(order.scoreTrace.order.echoCaptainBonus,echoBonus)
    for(const row of order.scoreTrace.passives){
      assert.equal(row.actual.triggered,index===1 && row.id==='captain-orders')
      assert.equal(row.applied,row.actual.triggered)
    }
    assert.deepEqual(reload(g).combatLedger.orders,g.combatLedger.orders)
  }
})

test('皇家同花顺改派只给新战团加冕一次，不顺带给旧令目标加冕',()=>{
  const g=company(['♣10','♣J','♣Q','♣K','♣A'])
  assert(E.deploy(g))
  const {unit,preview}=g.pendingRecruit
  assert(preview.crownId)
  assert(replacementOrder(g,g.allies.at(-1).id).royal)
  const atk=unit.atk
  assert(E.resolveRecruit(g,unit.id,'replace',g.allies.at(-1).id,ranger))
  assert.deepEqual(g.allies.filter(u=>u.crowned).map(u=>u.id),[unit.id])
  assert.equal(unit.atk,Math.round((atk+preview.bonus.force)*1.5))
  assert.deepEqual(reload(g).allies,g.allies)
})
