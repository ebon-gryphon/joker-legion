import test from 'node:test'
import assert from 'node:assert/strict'
import {playMuster} from '../scripts/measure-muster.mjs'
import * as E from './engine.js'
import {armyIdentity, captainLine, companyRecap, fieldCompany, formationLine, regimentColors} from './armyIdentity.js'

function checkpoint(seed,policy,wave=7,difficulty='standard'){
  let save
  playMuster(seed,difficulty,policy,(g,n,done)=>{
    if(g.wave===wave && done){
      save=E.snapshotGame(g)
      return false
    }
  },true,{captain:'unlocked'})
  assert.ok(save)
  return ()=>E.restoreGame(save)
}
const specialists=checkpoint(2,'specialists')
// In the paid rotation a shortfall converts the material to training.
const partners=checkpoint(2,'rotate')
const march=checkpoint(9,'rotate')

function fight(g){
  assert.ok(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  return g.lastCombatReport
}

test('第七波同一批士兵、手牌与战令，星级与副职区分两条培养路线',()=>{
  const a=specialists(),b=partners()
  const basis=g=>[g.allies.map(u=>[u.id,u.jobId]),g.hand.map(c=>[c.rank,c.suit]),
    g.combatLedger.orders.map(o=>[o.name,o.target,o.score]),g.champion.unitId,g.rng]
  assert.deepEqual(basis(a),basis(b))
  const first=armyIdentity(a),second=armyIdentity(b)
  assert.deepEqual(first.groups,second.groups)
  assert.equal(first.standard.type,'knight')
  assert.deepEqual(first.groups.map(r=>r.count),[3,1,1])
  assert.deepEqual([first.title,first.promoted,first.partners],['全员专职',5,0])
  assert.deepEqual([second.title,second.promoted,second.partners],['全员兼修',1,5])
  assert.equal(first.captain.unit.id,a.champion.unitId)
  assert.equal(second.captain.unit.id,b.champion.unitId)
  assert.equal(formationLine(a).warning,false)
  assert.equal(formationLine(b).warning,true)
  const one=companyRecap(fight(a)),two=companyRecap(fight(b))
  assert.equal(one.formation.value,'318.8')
  assert.equal(two.formation.value,'0')
  assert.match(two.formation.note,/未给铁卫列盾/)
  assert.deepEqual([one.damage,one.healed,one.absorbed],[5430,1955,150])
  assert.deepEqual([two.damage,two.healed,two.absorbed],[5430,1446,88])
})

test('兼修只展示首个实战副职，后续传承不改变主职战团与历练',()=>{
  const g=partners()
  const {captain}=armyIdentity(g)
  assert.deepEqual(captain.unit.fusionJobs,['archer','cavalry','pike','shield'])
  assert.deepEqual([captain.job,captain.partner,captain.lessons],['archer','cavalry',2])
  assert.deepEqual([captain.xp,captain.progress.level,captain.progress.next],[28,5,40])
  assert.equal(regimentColors([captain.unit]).standard.type,'ranger')
  assert.equal(armyIdentity({...g,allies:g.allies.slice(0,2)}).title,'上阵军团')
  const mixed={...g,allies:[specialists().allies[0],...g.allies.slice(1)]}
  assert.equal(armyIdentity(mixed).title,'混编军团')
  assert.equal(armyIdentity({...g,champion:null}).captain,undefined)
})

test('空阵与并列不冒认主旗，候补、镜像、离场兵不占兵位',()=>{
  assert.deepEqual(regimentColors([]),{groups:[],standard:null})
  const g=specialists()
  const [ranger,knight,healer,discard,bench]=g.allies
  g.reserves.push(bench)
  g.allies=[knight,ranger,{...healer,echoUntil:10},{...discard,dead:true}]
  const army=armyIdentity(g)
  assert.equal(army.standard,null)
  assert.deepEqual(army.groups.map(r=>r.count),[1,1])
  assert.deepEqual(army.members.map(m=>m.unit.id),[knight.id,ranger.id])
  assert.equal(army.standing,2)
})

test('真实减员后沿用参战顺序和实战承伤，归营副本满血也不计入存活，战中续档一致',()=>{
  const g=checkpoint(2,'rotate',5,'veteran')()
  const ids=g.allies.map(u=>u.id)
  assert.ok(E.beginBattle(g))
  while(g.phase==='battle' && !g.casualties.length)E.tick(g,.25)
  assert.equal(g.phase,'battle')
  const [dead]=g.casualties
  assert.equal(dead.hp,dead.maxHp)
  for(const current of [g,E.restoreGame(E.snapshotGame(g))]){
    const army=armyIdentity(current)
    assert.equal(army.standing,4)
    assert.deepEqual(army.members.map(m=>m.unit.id),ids)
    const fallen=army.members.filter(m=>m.fallen)
    assert.equal(fallen.length,1)
    assert.equal(fallen[0].unit.id,dead.id)
    assert.ok(fallen[0].row.taken>0)
  }
})

test('旧档没有逐兵记录时仍展示现役成员，不补造战报或未结算的收益',()=>{
  const g=partners()
  const old={...g,phase:'battle',combatLedger:null,tacticsReport:null}
  assert.deepEqual(fieldCompany(old).map(m=>m.unit),g.allies)
  assert.equal(formationLine(old),null)
  for(const report of [null,g.combatLedger,{started:true,ended:true,partial:true},
    {started:true,ended:true,units:[]}])assert.equal(companyRecap(report),null)
})

test('战报只汇总正式参战者，保留零收益与阵亡贡献，在逐兵相加后取整',()=>{
  const row={type:'healer',participated:true,echo:false,damage:1.4,healed:0,absorbed:0}
  const report={started:true,ended:true,units:[row,{...row,alive:false},
    {...row,echo:true,damage:55},{...row,participated:false,healed:77}]}
  const result=companyRecap(report)
  assert.deepEqual([result.damage,result.healed,result.absorbed],[3,0,0])
  assert.equal(result.standard.count,2)
  assert.equal(result.formation,null)
})

test('亲征后将威区分可用手数与实际触发，持续读取军团信息不改变战局、存档或 RNG',()=>{
  const observed=march(),control=march()
  const before=structuredClone(observed)
  const captain=armyIdentity(observed).captain
  assert.match(captainLine(observed,captain),/已亲征.*将威最多 3 次/)
  assert.equal(formationLine(observed).warning,false)
  assert.deepEqual(observed,before)
  fight(control)
  assert.ok(E.beginBattle(observed))
  while(observed.phase==='battle'){
    const army=armyIdentity(observed)
    const {uses,orders}=observed.tacticsReport.valor
    assert.ok(captainLine(observed,army.captain).includes(uses+'/'+orders))
    assert.ok(formationLine(observed))
    assert.equal(companyRecap(observed.combatLedger),null)
    E.tick(observed,.25)
  }
  const summary=companyRecap(observed.lastCombatReport)
  assert.deepEqual([summary.valor.uses,summary.valor.orders],[2,3])
  assert.equal(Math.round(summary.valor.damage),277)
  assert.equal(summary.formation.value,'269.4')
  assert.deepEqual(E.snapshotGame(observed),E.snapshotGame(control))
  assert.deepEqual(companyRecap(E.restoreGame(E.snapshotGame(observed)).lastCombatReport),summary)
})
