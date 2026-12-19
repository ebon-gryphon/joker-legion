import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {finaleChoices,finaleResult,finaleHint,validFinale} from './finale.js'
import {restedSoldier} from './standingArmy.js'
import {validCombatStats} from './combatStats.js'
import {campaign} from '../scripts/measure-build-diversity.mjs'

const snapshot=E.snapshotGame
const earned=new Map()
function ready(seed=38) {
  if(!earned.has(seed))earned.set(seed,snapshot(campaign('ghost',seed,'study',{stopAt:4})))
  return E.restoreGame(earned.get(seed))
}
const proposal=(g,id,unitId=null)=>({quote:finaleChoices(g).find(q=>q.id===id),unitId})
const fight=g=>{while(g.phase==='battle')E.tick(g,.25)}
const refused=(g,request)=>{
  const before=snapshot(g)
  assert.equal(E.beginBattle(g,request),false)
  assert.deepEqual(snapshot(g),before)
}

test('压轴战术仅限第四波起的真实末手。报价不改存档或随机数，旧出战不代选',()=>{
  const g=ready()
  const before=snapshot(g)
  const options=finaleChoices(g)
  assert.deepEqual(options.map(q=>[q.id,q.reason,q.price]),[['elite','',14],['reprise','',14],['rush','',14]])
  assert.deepEqual(finaleChoices(g),options)
  assert.deepEqual(snapshot(g),before)
  for (const change of [{wave:3},{pendingRecruit:{unit:g.allies[0]}},{lastDeploy:null},{gold:13}]){
    const bad={...g,...change}
    assert(finaleChoices(bad).every(q=>q.reason))
    refused(bad,proposal(bad,'rush'))
  }
  refused(g,{quote:{...options[1],price:0}})
  refused(g,{quote:{...options[2],strikes:6}})
  refused(g,{quote:options[0]})
  refused(g,{quote:options[0],unitId:'unknown'})
  refused(g,{quote:options[1],unitId:g.allies[0].id})
  assert(E.beginBattle(g))
  assert.equal(g.gold,before.gold)
  assert(!g.tacticsReport.finale)
  refused(g,{quote:options[2]})
})

test('亮旗与压轴战术合并验资。取消、过期报价、余额不足没有半笔付款',()=>{
  const g=ready()
  const request=proposal(g,'rush')
  assert(E.setFeintFlag(g,'knight'))
  refused(g,request)
  g.gold=15
  const short=proposal(g,'rush')
  assert.equal(short.quote.feeTotal,16)
  assert.match(short.quote.reason,/还差 1 金/)
  refused(g,short)
  g.gold=16
  const exact=proposal(g,'rush')
  assert(E.beginBattle(g,exact))
  assert.equal(g.feint.result,'active')
  assert.equal(g.gold,0)
  refused(g,exact)
})

test('精兵二星与稀有任选，排除副职、已倒下及镜像。只给指定人，归队不留临时属性',()=>{
  const g=ready(), [first,priest,third,fourth,last]=g.allies
  const saved=snapshot(g)
  first.grade=1
  third.fusionJobs=['blade','priest']
  fourth.dead=true
  last.echoUntil=2
  assert.deepEqual(proposal(g,'elite').quote.targets.map(t=>t.id),[priest.id])
  const a=E.restoreGame(saved), b=E.restoreGame(saved)
  assert(E.beginBattle(b))
  assert(E.beginBattle(a,proposal(a,'elite',priest.id)))
  assert.deepEqual(a.allies.filter(u=>u.id!==priest.id),b.allies.filter(u=>u.id!==priest.id))
  const [x,y]=[a,b].map(v=>v.allies.find(u=>u.id===priest.id))
  assert.deepEqual([x.atk-y.atk,x.heal-y.heal,x.shield-y.shield],[26,52,Math.round(priest.maxHp*.4)])
  assert.deepEqual(restedSoldier(x),restedSoldier(y))
  assert.equal(a.rng,b.rng)
  fight(a)
  assert.match(finaleResult(a.lastCombatReport.tacticsReport.finale),/治疗 \+52/)
  fight(b)
  // Both priests legitimately earn the veteran rank at 15 XP after this battle.
  const stats=g=>{
    const u=g.allies.find(v=>v.id===priest.id)
    return [u.atk,u.heal,u.trainingXp,u.maxHp,u.shield,u.waveBonus]
  }
  assert.deepEqual(stats(a),stats(b))
  assert.deepEqual(stats(a),[57,110,15,486,0,undefined])
  assert(E.chooseReward(a,a.rewards.find(r=>!r.payload?.handKey).id))
  assert(E.nextWave(a))
  assert.equal(a.tacticsReport.finale,undefined)
  assert(finaleChoices(a).every(q=>q.reason))
})

test('重奏追加已研习的主令数值，不再派令、征兵、治疗或触发一次性效果',()=>{
  for (const [seed,bonus] of [[38,{shield:96}],[39,{force:24,shield:84}],[41,{shield:60}]]){
    const a=ready(seed), b=ready(seed)
    const request=proposal(a,'reprise')
    assert.deepEqual(request.quote.bonus,bonus)
    assert(E.beginBattle(a,request))
    assert(E.beginBattle(b))
    for(const key of ['rng','hand','energy','lastDeploy','stats','buildPassives','combatLedger'])assert.deepEqual(a[key],b[key])
    const record=a.tacticsReport.finale
    assert.equal(record.members.length,5)
    for(const [i,u] of a.allies.entries()){
      const original=b.allies[i]
      assert.equal(u.shield-original.shield,bonus.shield)
      assert.equal(u.atk-original.atk,bonus.force || 0)
      assert.equal(u.heal-original.heal,u.type==='healer'?bonus.force || 0:0)
      assert.deepEqual(restedSoldier(u),restedSoldier(original))
    }
  }
  for(const g of [ready(37),campaign('ghost',38,'study+partner+extra',{stopAt:4})]){
    const request=proposal(g,'reprise')
    assert.match(request.quote.reason,/研习|加购/)
    refused(g,request)
  }
})

test('快攻只认计分黑牌，上限四次，未计分黑牌与下一手选牌不能开启',()=>{
  const g=ready(41)
  g.combatLedger.orders.at(-1).scoreTrace.nonScoringCards.push({suit:'♠',rank:'3'})
  assert(proposal(g,'rush').quote.reason)
  refused(g,proposal(g,'rush'))
  assert.equal(proposal(ready(38),'rush').quote.strikes,2)
  assert.equal(proposal(ready(43),'rush').quote.strikes,3)
  assert.equal(proposal(ready(39),'rush').quote.strikes,4)
})

test('三条压轴路线中途存取后继续交战，读档不重放，战报逐人与引擎快照一致',()=>{
  for(const id of ['elite','reprise','rush']){
    const g=ready()
    const request=proposal(g,id,id==='elite'?g.allies[0].id:null)
    assert(E.beginBattle(g,request))
    for(let i=0;i<21;i++)E.tick(g,.25)
    assert(validCombatStats(g))
    const restored=E.restoreGame(snapshot(g))
    assert(restored)
    assert.deepEqual(restored.tacticsReport.finale,g.tacticsReport.finale)
    if(id==='rush')assert(g.tacticsReport.finale.members.some(m=>m.used>0 && m.damage>0))
    fight(g)
    fight(restored)
    assert.equal(g.phase,'shop')
    assert(validCombatStats(g))
    const after=E.restoreGame(snapshot(g))
    assert(after)
    for(const other of [restored,after]){
      assert.equal(other.rng,g.rng)
      assert.equal(other.gold,g.gold)
      assert.deepEqual(other.lastCombatReport,g.lastCombatReport)
      assert.deepEqual(other.allies,g.allies)
      assert.deepEqual(other.rewards,g.rewards)
      assert.deepEqual(other.shop,g.shop)
    }
  }
})

test('拒绝无效来源、伪造快攻强度、越界次数及重复受益成员',()=>{
  const g=ready()
  assert(E.beginBattle(g,proposal(g,'rush')))
  for(const mutate of [r=>r.orderId='old',r=>r.factor=100,r=>r.healing=1,r=>r.price=0,
    r=>r.members[0].used=3,r=>r.members[0].absorbed=-1,r=>r.members.push(r.members[0])]){
    const data=snapshot(g)
    mutate(data.tacticsReport.finale)
    assert(!validFinale(data.tacticsReport.finale,data.combatLedger))
    assert.equal(E.restoreGame(data),null)
  }
})

test('选牌只预告可用的收尾打法，加购前后不预扣，不覆盖真正已完成的末手',()=>{
  const g=ready()
  const order=g.combatLedger.orders.at(-1)
  assert.match(finaleHint(g,order.scoreTrace),/护盾 \+96.*补击 2 次/)
  assert(E.buyExtraHand(g))
  const black=g.hand.find(c=>c.suit==='♣')
  const before=snapshot(g)
  const trace=E.previewHand(g,[black.id]).scoreTrace
  const hint=finaleHint(g,trace)
  assert.match(hint,/快攻.*补击 2 次/)
  assert(!hint.includes('重奏'))
  assert.equal(proposal(g,'rush').quote.orderId,order.id)
  assert.deepEqual(snapshot(g),before)
})

test('顺子重奏沿用行动下限，实际间隔与每人记录相符，满速不再收费',()=>{
  for (const [seed,stopAt] of [[37,5],[38,12]]){
    const g=campaign('bell',seed,'study+reprise',{stopAt})
    const periods=g.allies.map(u=>u.period)
    const request=proposal(g,'reprise')
    assert.match(request.quote.summary,/顺子.*0.35 秒/)
    assert(E.beginBattle(g,request))
    g.allies.forEach((u,i)=>{
      assert.equal(u.period,.35)
      assert.equal(g.tacticsReport.finale.members[i].interval,periods[i]-.35)
    })
    assert(E.restoreGame(snapshot(g)))
  }
  const capped=campaign('bell',37,'study+reprise',{stopAt:5})
  for(const u of capped.allies)u.period=.35
  assert.match(proposal(capped,'reprise').quote.reason,/无可追加/)
  refused(capped,proposal(capped,'reprise'))
})
