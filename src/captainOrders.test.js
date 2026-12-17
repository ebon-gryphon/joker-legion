import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {advanceChampion,grantExperience} from './training.js'
import {captainCue} from './tacticalBrief.js'
import {captainOrder,fieldCaptain} from './captainOrders.js'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'
import {playMuster} from '../scripts/measure-muster.mjs'
import {getCardDesign} from './cardCatalog.js'
import {issueOrder} from './recruitOrder.js'

const save=E.snapshotGame
const reload=g=>E.restoreGame(save(g))
const start5=tacticsCheckpoint(2,'standard','focus',5,0)
const start6=tacticsCheckpoint(2,'standard','focus',6,0)
function start(snapshot=start6,index=0) {
  const g=E.restoreGame(snapshot)
  assert(E.designateChampion(g,g.allies[index].id))
  return g
}
function select(g,faces,type='ranger') {
  for (const face of faces) assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
  assert(E.setOrderTarget(g,type))
  return E.previewHand(g)
}
function train(g,index=0) {
  const id=g.pendingRecruit.unit.id
  assert(E.resolveRecruit(g,id,'training',g.allies[index].id))
  assert(!E.resolveRecruit(g,id,'training',g.allies[index].id))
}
function fight(g) {
  while(g.phase==='battle') E.tick(g,.25)
  return g.lastCombatReport.tacticsReport
}

test('主将晋升固定加成，不按既有历练重复放大',()=>{
  for (const face of ['♠3','♥3']) for (const xp of [0,120]) {
    const g=E.createGame(),identity=getCardDesign(face)
    const u=E.addUnit(g,identity.type,'ally',1,{identity})
    assert(E.designateChampion(g,u.id))
    grantExperience(g,u,xp)
    const before=save(g).allies[0]
    for (let i=1;i<=6;i++) {
      advanceChampion(g,u)
      const steps=i<2?0:i<5?1:2
      assert.equal(u.level,1+steps)
      assert.equal(u.maxHp-before.maxHp,60*steps)
      assert.equal(u.hp-before.hp,60*steps)
      assert.equal(u.atk-before.atk,10*steps)
      assert.equal(u.heal-before.heal,face==='♥3'?10*steps:0)
      assert.deepEqual(u.trainingGrowth,before.trainingGrowth)
      assert.equal(u.trainingXp,xp)
    }
  }
})

test('未计分 K 不亲征，安置、重复确认与刷新都不能偷换计分牌',()=>{
  const g=start()
  const p=select(g,['♥K','♥3','♠3'])
  assert.equal(p.key,'pair')
  assert.equal(p.march,false)
  assert.match(captainCue(g,p),/K 未计分/)
  assert(E.deploy(g))
  const loaded=reload(g)
  train(loaded)
  assert.equal(loaded.royalMarch,false)
  assert.equal(loaded.tacticsReport.march,undefined)
  assert.equal(fieldCaptain(loaded).commandHands,1)
  assert(E.beginBattle(loaded))
  assert.equal(fight(loaded).valor.uses,1)
})

test('不预支集训经验，同一对 K 在安置给主将与给别人时分别按真实经验结算',()=>{
  const g=start(start5,1)
  const p=select(g,['♣K','♦K'],'knight')
  assert.equal(g.champion.xp,4)
  assert.equal(p.march,false)
  assert.match(captainCue(g,p),/安置后需 8 经验/)
  assert.match(captainCue(g,p,{xp:8,decided:true}),/♣K 亲征/)
  assert(E.deploy(g))
  const other=reload(g)
  train(g,1)
  train(other)
  assert.deepEqual([g.champion.xp,other.champion.xp],[8,4])
  assert.equal(g.tacticsReport.march.suit,'♣')
  assert.equal(other.royalMarch,false)
  assert.equal(other.rng,g.rng)
  assert.deepEqual(reload(g).tacticsReport,g.tacticsReport)
})

test('主将未受令不能亲征或用将威，复令命中该团只记一次',()=>{
  const g=start()
  const p=select(g,['♥K'],'knight')
  assert.equal(p.march,false)
  assert.match(captainCue(g,p),/未受令/)
  const echo=reload(g)
  assert(E.deploy(g))
  train(g)
  assert(!g.royalMarch)
  assert(E.beginBattle(g))
  assert.deepEqual(fight(g).valor,{unitId:g.champion.unitId,orders:0,uses:0,damage:0,healed:0})
  assert.match(captainCue(echo,p,{secondary:'ranger'}),/♥K 亲征/)
  assert(issueOrder(echo,'ranger'))
  train(echo)
  assert.equal(echo.tacticsReport.march.suit,'♥')
  assert.equal(fieldCaptain(echo).commandHands,1)
})

test('一次受令只用一次将威，亲征、首领战中途与波后重读一致，下一波重新领令',()=>{
  const g=start()
  const p=select(g,['♥K'])
  const old=save(g)
  assert.match(captainCue(g,p),/将威 0 → 1 次/)
  assert.deepEqual(save(g),old)
  assert(E.deploy(g))
  train(g)
  assert.equal(fieldCaptain(g).commandHands,1)
  assert.deepEqual(g.tacticsReport.march,{unitId:g.champion.unitId,suit:'♥',recipients:5,shield:330,attack:129,heal:0})
  assert(E.beginBattle(g))
  const early=reload(g)
  while(g.phase==='battle' && !g.tacticsReport.valor.uses) E.tick(g,.25)
  assert.equal(g.phase,'battle')
  const late=reload(g)
  const report=fight(g)
  assert.deepEqual(report.valor,{unitId:g.champion.unitId,orders:1,uses:1,damage:331.5,healed:0})
  for(const game of [early,late]) {
    fight(game)
    assert.deepEqual(save(game),save(g))
  }
  assert.deepEqual(reload(g).lastCombatReport.tacticsReport,report)
  assert(E.chooseReward(g,g.rewards[0].id))
  assert(E.nextWave(g))
  assert(!g.royalMarch)
  assert.equal(g.tacticsReport.march,undefined)
  assert.equal(g.tacticsReport.valor,undefined)
  assert.equal(fieldCaptain(g).commandHands,undefined)
})

test('集中培养后连续三手受令，三次将威实伤和自疗只计入一次，快慢模拟一致',()=>{
  let ready
  playMuster(4,'standard','focus',(game,n,complete)=>{
    if (game.wave===5 && complete) {
      ready=save(game)
      return false
    }
  },true,{captain:'unlocked'})
  const g=E.restoreGame(ready)
  assert.equal(fieldCaptain(g).commandHands,3)
  assert(E.beginBattle(g))
  const slow=reload(g)
  const {valor}=fight(g)
  assert.deepEqual([valor.orders,valor.uses,valor.damage,valor.healed],[3,3,586.5,20])
  const hero=g.lastCombatReport.units.find(u=>u.unitId===valor.unitId)
  assert(hero.damage>=valor.damage && hero.healed>=valor.healed)
  while(slow.phase==='battle') E.tick(slow,E.STEP)
  assert.deepEqual(save(slow),save(g))
})

test('主将换人不能转授旧手数，倒下和镜像无受令资格',()=>{
  const g=start()
  select(g,['♥K'])
  assert(E.deploy(g))
  train(g)
  const leader=fieldCaptain(g)
  assert.equal(leader.commandHands,1)
  assert(E.designateChampion(g,g.allies[1].id))
  assert.equal(fieldCaptain(g).commandHands,undefined)
  assert(E.designateChampion(g,leader.id))
  for(const change of [{echoUntil:4},{hp:0},{dead:true}]) {
    const temp={...g,allies:[{...leader,...change}]}
    assert.equal(captainOrder(temp,[{rank:'K'}],leader.type).receives,false)
  }
  assert.equal(fieldCaptain(g).commandHands,1)
})

test('新档拒绝负数、非法花色与超额次数，旧波中档不重发已结算的亲征',()=>{
  const g=start()
  select(g,['♥K'])
  assert(E.deploy(g))
  train(g)
  assert(E.beginBattle(g))
  for(const bad of [s=>s.tacticsReport.march.suit='*',s=>s.tacticsReport.march.shield=-1,
    s=>s.tacticsReport.valor.uses=2,s=>s.tacticsReport.valor.damage=-1,s=>s.allies[0].commandHands=.5,
    s=>s.tacticsReport.valor.orders=2]) {
    const state=save(g)
    bad(state)
    assert.equal(E.restoreGame(state),null)
  }
  const legacy=save(g)
  delete legacy.allies[0].commandHands
  delete legacy.tacticsReport.march
  delete legacy.tacticsReport.valor
  const resumed=E.restoreGame(legacy)
  assert.equal(resumed.allies[0].shield,g.allies[0].shield)
  assert.equal(resumed.royalMarch,true)
  assert.equal(fight(resumed).valor,undefined)
  assert.equal(resumed.phase,'shop')
})
