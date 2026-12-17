import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {playMuster} from '../scripts/measure-muster.mjs'
import {CHIP_ITEMS} from './itemTrace.js'
import {shopFit,tryOrders,chipImpact,bestExample} from './marketBuilds.js'
import {applyOpeningItems} from './itemEffects.js'
import {HEART_ENGINE,JOKER_BY_ID} from './campaignRules.js'
import {grailTargets,healUnit} from './combatHealth.js'
import {bossStep,unitStep} from './combatActions.js'
import {validLantern} from './combatStats.js'
import {BELL_WINDUP} from './tactics.js'

const saved=new Map()
function shop(seed,wave,difficulty='standard'){
  const key=[seed,wave,difficulty].join('-')
  if(!saved.has(key))playMuster(seed,difficulty,'specialists',undefined,false,{onWave(g){
    if(g.wave===wave)saved.set(key,E.snapshotGame(g))
  }})
  const g=E.restoreGame(saved.get(key))
  assert.equal(g.phase,'shop')
  assert(E.chooseReward(g,g.rewards[0].id))
  return g
}
function open(g){
  assert(E.nextWave(g))
  for(let i=0;i<3 && g.handsLeft;i++){
    const ids=E.recommendHand(g)
    if(!ids?.length)break
    for(const id of ids)assert(E.selectCard(g,id))
    assert(E.deploy(g))
    while(g.pendingRecruit)assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  }
  assert(E.beginBattle(g))
}
function finish(g,dt=.25){
  while(g.phase==='battle')E.tick(g,dt)
  return [g.phase,g.baseHp,g.rng,g.lastCombatReport]
}
function own(g,id,n=1){
  g.jokers.push({...JOKER_BY_ID[id],quantity:n,triggers:0,flash:0})
}

test('活扣圣杯按受疗人而非施术者取最近三名活敌，同距保持原序，不改变敌军次序或随机流',()=>{
  const g=E.createGame({doctrine:'escape',seed:5})
  const patient=E.addUnit(g,'knight','ally'),caster=E.addUnit(g,'healer','ally')
  assert(E.beginBattle(g))
  Object.assign(patient,{x:290,y:230})
  Object.assign(caster,{x:80,y:230})
  const [far,dead,a,b,c,d]=g.enemies
  Object.assign(far,{x:85,y:230})
  Object.assign(dead,{x:290,y:230,hp:0})
  Object.assign(a,{x:280,y:230,shield:20})
  Object.assign(b,{x:300,y:230})
  Object.assign(c,{x:290,y:240})
  Object.assign(d,{x:304,y:230})
  const ids=g.enemies.map(u=>u.id),rng=g.rng,hp=g.enemies.map(u=>u.hp)
  g.healedCharge=60
  assert.equal(healUnit(g,patient,30,0,caster),0)
  assert.equal(g.healedCharge,60)
  assert.deepEqual(grailTargets(g,patient),[a,b,c])
  patient.hp-=10
  assert.equal(healUnit(g,patient,90,0,caster),10)
  assert.equal(g.healedCharge,0)
  assert.equal(g.rng,rng)
  assert.deepEqual(g.enemies.map(u=>u.id),ids)
  assert.deepEqual(g.enemies.map((u,i)=>hp[i]-u.hp),[0,0,0,15,15,0,0,0,0])
  const event=g.combatLedger.itemEvents.at(-1)
  assert.deepEqual(event.targetIds,[a.id,b.id,c.id])
  assert.deepEqual(event.effects,{damage:30,shieldDamage:15,targets:3})
  assert.equal(a.shield,5)
  assert.match(event.reason,/受疗.*最近 3 人/)
})

test('同一次治疗达到两段阈值时第二次重新选取，不打尸体，空场不虚报伤害',()=>{
  const g=E.createGame({doctrine:'escape'})
  const unit=E.addUnit(g,'knight','ally')
  unit.hp-=2*HEART_ENGINE.threshold
  assert(unit.hp>0)
  assert(E.beginBattle(g))
  const targets=grailTargets(g,unit)
  assert.equal(targets.length,3)
  const [a,b,c]=targets
  a.hp=1
  healUnit(g,unit,140)
  const [first,second]=g.combatLedger.itemEvents
  assert.deepEqual(first.targetIds,[a.id,b.id,c.id])
  assert(!second.targetIds.includes(a.id))
  assert.equal(second.targetIds.length,3)
  assert.equal(first.effects.damage,31)
  g.enemies=[]
  unit.hp-=70
  healUnit(g,unit,70)
  const last=g.combatLedger.itemEvents.at(-1)
  assert.deepEqual(last.targetIds,[])
  assert.equal(last.effective,false)
  assert.equal(last.effects.damage,0)
})

test('真实商店种子 2 第四波，提灯在首次可出手时增加 24 步，停在行军和首击等待中均能续档',()=>{
  const base=shop(2,3),lit=shop(2,3)
  assert(E.buyJoker(lit,'midnight-lantern'))
  open(base);open(lit)
  assert.equal(lit.rng,base.rng)
  assert.deepEqual(lit.enemies.map(u=>[u.type,u.x,u.y]),base.enemies.map(u=>[u.type,u.x,u.y]))
  const march=E.snapshotGame(lit)
  const bell=g=>g.enemies.find(u=>u.type==='bellkeeper')
  const first=g=>{
    const unit=bell(g)
    let steps=0
    while(g.phase==='battle' && !unit.attacks && ++steps<400)E.tick(g,E.STEP)
    assert.equal(unit.attacks,1)
    return steps
  }
  const ordinary=first(base)
  for(let i=0;i<ordinary;i++)E.tick(lit,E.STEP)
  assert.equal(bell(lit).attacks,0)
  assert.equal(bell(lit).lanternPending,undefined)
  assert.equal(lit.tacticsReport.lantern.delayed,1)
  const wait=E.snapshotGame(lit)
  assert.equal(first(lit),24)
  const actual=finish(lit)
  assert.deepEqual(actual[3].tacticsReport.lantern,{eligible:10,delayed:8,seconds:.8})
  assert.deepEqual(finish(E.restoreGame(march),E.STEP),actual)
  assert.deepEqual(finish(E.restoreGame(wait)),actual)
  assert.deepEqual(E.restoreGame(E.snapshotGame(lit)).lastCombatReport,actual[3])
  assert(actual[3].totals.taken<finish(base)[3].totals.taken)
})

test('旧提灯战斗档不追补延迟，坏标志和不合法的计数会被拒绝',()=>{
  const g=shop(2,3)
  assert(E.buyJoker(g,'midnight-lantern'))
  open(g)
  const s=E.snapshotGame(g)
  assert(!validLantern({eligible:2,delayed:3,seconds:.8}))
  s.enemies[0].lanternPending='false'
  assert.equal(E.restoreGame(s),null)
  for(const u of s.enemies)delete u.lanternPending
  delete s.tacticsReport.lantern
  const old=E.restoreGame(s)
  assert(old)
  finish(old)
  assert.equal(old.lastCombatReport.tacticsReport.lantern,undefined)
})

test('提灯不延后鸣钟、汲魂祭司蓄力或首领技能，也不补给后续钟援',()=>{
  function timelines(lamp){
    const g=E.createGame({seed:4})
    if(lamp)own(g,'midnight-lantern')
    E.addUnit(g,'knight','ally')
    g.phase='battle'
    const [bell,cantor,boss]=['bellkeeper','cantor','finalBoss'].map(type=>E.addUnit(g,type,'enemy'))
    applyOpeningItems(g)
    g.bossTimer=1
    const at={}
    for(let i=0;i<Math.ceil(BELL_WINDUP/E.STEP)+2;i++){
      g.time=g.waveTime=(i+1)*E.STEP
      bossStep(g,E.STEP)
      for(const u of [bell,cantor,boss])unitStep(g,u,E.STEP)
      if(g.tacticsReport.tolls)at.bell??=i
      if(cantor.chanting)at.rite??=i
      if(g.bossTelegraph)at.boss??=i
    }
    const aid=g.enemies.find(u=>u.summonedBy==='bellkeeper')
    assert(aid && !aid.lanternPending)
    assert.equal(Object.keys(at).length,3)
    return at
  }
  assert.deepEqual(timelines(true),timelines(false))
})

test('所有商品使用现有牌谱和阵容，试算不动原档、库存、战报、牌序和 RNG',()=>{
  const g=shop(39,11,'veteran'),before=E.snapshotGame(g)
  assert.equal(E.JOKERS.length,34)
  for(const {id} of E.JOKERS){
    const hint=shopFit(g,id)
    assert(hint && !/undefined|NaN/.test(hint),id)
  }
  assert.match(shopFit(g,'field-pay'),/终幕无军饷.*0/)
  assert.match(shopFit(g,'boss-hunter'),/下一波迎战首领/)
  assert.match(shopFit({...g,mode:'endless'},'field-pay'),/每次守波/)
  assert.deepEqual(tryOrders(g,{item:'red-thread'}).map(r=>[r.index,r.before,r.after]),[[0,268,276],[1,412,427],[2,172,180]])
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.buyJoker(g,'red-thread'))
  assert.equal(shopFit(g,'red-thread'),'')
  assert.deepEqual(tryOrders(g,{item:'red-thread'}).map(r=>r.before),[276,427,180])
  assert.equal(g.rng,before.rng)
  assert.deepEqual(g.lastCombatReport,before.lastCombatReport)
})

test('演出票只作用于缺票的第一手，研习只模拟匹配牌型，已满级和无旧轨迹不编造对照',()=>{
  const g=shop(39,11,'veteran')
  own(g,'score-ticket')
  assert.deepEqual(tryOrders(g,{item:'score-ticket'}).map(r=>r.extra),[0,10,0])
  const sample=bestExample(tryOrders(g,{study:'fullHouse'}))
  assert.equal(sample.name,'葫芦')
  assert(E.trainOrder(g,'fullHouse'))
  assert.equal(tryOrders(g,{item:'score-chalk'})[sample.index].before,sample.after)
  g.handLevels.fullHouse=3
  assert.deepEqual(tryOrders(g,{study:'fullHouse'}),[])
  delete g.lastCombatReport.orders[0].scoreTrace
  assert.deepEqual(tryOrders(g,{item:'score-ticket'}),[])
  assert.equal(shopFit(g,'score-chalk'),'')
})

test('七种筹码道具共用真实计分，单项回看保留其他所有层，波后加分只取整一次',()=>{
  assert.equal(CHIP_ITEMS.length,7)
  const seen=new Set()
  for(const seed of [4,11])for(const id of CHIP_ITEMS){
    const g=E.createGame({seed})
    g.waveBonuses.active.firstScorePercent=.25
    const ids=E.recommendHand(g)
    const before=E.previewHand(g,ids)
    own(g,id,2)
    const current=E.previewHand(g,ids)
    for(const card of ids)assert(E.selectCard(g,card))
    assert(E.deploy(g))
    const receipt=g.combatLedger.orders[0].scoreTrace
    const row=chipImpact(g.combatLedger).find(r=>r.id===id)
    if(current.extraChips){
      seen.add(id)
      assert.equal(row.before,before.score.total)
      assert.equal(row.after,receipt.finalScore)
      assert.equal(row.delta,current.extraChips)
    }else assert.equal(row,undefined)
  }
  assert.deepEqual(seen,new Set(CHIP_ITEMS))
})

test('险境 39 同手顺子，火漆保留，红线 304 → 320 分改变钟援路线，终局读档保留凭据',()=>{
  const starts=[]
  for(const buy of [false,true]){
    const g=shop(39,11,'veteran')
    if(buy)assert(E.buyJoker(g,'red-thread'))
    assert(E.nextWave(g))
    starts.push([g.hand.map(c=>c.suit+c.rank),g.rng,g.gold])
    for(const face of ['♥10','♦J','♥9','♦7','♠8'])assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
    assert(E.setOrderTarget(g,'knight'))
    assert(E.deploy(g))
    assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
    assert(E.beginBattle(g))
    const [phase,life,,report]=finish(g)
    assert.deepEqual([phase,life,report.tacticsReport.bellFlank.route],[ 'won',buy?8:5,buy?'score':'flank' ])
    const rows=chipImpact(report)
    assert.deepEqual(rows.map(r=>[r.id,r.delta,r.before,r.after]),buy?
      [['red-thread',4,304,320],['court-seal',2,312,320]]:[['court-seal',2,296,304]])
    assert.deepEqual(chipImpact(E.restoreGame(E.snapshotGame(g)).lastCombatReport),rows)
  }
  assert.deepEqual(starts[0],starts[1])
})
