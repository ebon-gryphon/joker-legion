import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {TALENTS,talentFamily,talentSlots,rollTalents,inheritancePlan} from './talents.js'
import {recruitLook} from './recruitment.js'
import {FUSION_PROFESSIONS} from './professionFusion.js'
import {unitStep} from './combatActions.js'
import {damageUnit} from './combatHealth.js'
import {deliverEnlistments} from './campArmy.js'
import {mergePreview} from './forge.js'
import {soldierValue} from './training.js'
import {loadExpedition,saveExpedition,storageKey} from './expeditionStorage.js'

const add=(g,job='blade',grade=0)=>{const {type,pattern}=FUSION_PROFESSIONS.find(p=>p.id===job)
  return E.addUnit(g,type,'ally',1,{identity:{...recruitLook(pattern).design,pattern,grade}})}
const talent=(id,level=1)=>({id,level})
const fresh=()=>E.createGame({seed:1})
function full(){
  const g=fresh()
  for(let i=0;i<5;i++)add(g)
  g.selected=[g.hand[0].id]
  return g
}

test('七档品质即时填满不重复的 Lv.1 槽位，十二个征募池独立于出牌随机流',()=>{
  assert.deepEqual([...Array(7)].map((_,grade)=>talentSlots({grade})),[1,2,3,3,4,5,5])
  assert.ok(Object.values(TALENTS).filter(t=>t.family==='all').length>=6)
  for(const {id} of FUSION_PROFESSIONS)for(let grade=0;grade<7;grade++){
    const game=fresh(),unit=add(game,id,grade),before=E.snapshotGame(game)
    assert.equal(unit.talents.length,talentSlots(unit));assert.equal(new Set(unit.talents.map(t=>t.id)).size,unit.talents.length)
    assert.ok(unit.talents.every(t=>t.level===1 && ['all',id].includes(TALENTS[t.id].family)))
    assert.deepEqual(rollTalents(game,unit),unit.talents);assert.deepEqual(E.snapshotGame(game),before)
  }
})

test('融合校验职业、空槽、等级上限和遗忘确认，同时保留原融合经验及历练成长',()=>{
  const game=fresh(),lead=add(game),material=add(game,'priest')
  material.trainingXp=8;material.talents=[talent('all-steady')]
  lead.talents=[talent('all-steady',2)]
  const naked=E.restoreGame(E.snapshotGame(game))
  assert.ok(E.forgeUnit(naked,lead.id,material.id,'profession'))
  const old=mergePreview(game,lead.id,material.id,'profession')
  assert.ok(E.forgeUnit(game,lead.id,material.id,'profession',{id:'all-steady'}))
  assert.deepEqual(lead.talents,[talent('all-steady',3)])
  for(const k of ['trainingXp','trainingGrowth','atk','heal','maxHp','level'])assert.deepEqual(lead[k],naked.allies[0][k])
  assert.equal(lead.trainingXp,old.trainingXp);assert.equal(lead.trainingXp,8)
  const donor=add(game,'priest',2);donor.talents=[talent('priest-veil'),talent('all-steady'),talent('all-tempo',2)]
  const reject=choice=>{const before=E.snapshotGame(game);assert.equal(E.forgeUnit(game,lead.id,donor.id,'profession',choice),false);assert.deepEqual(E.snapshotGame(game),before)}
  reject({id:'priest-veil'});reject({id:'all-steady'});reject({id:'all-tempo'});reject({id:'all-tempo',replace:'all-steady'})
  assert.equal(inheritancePlan(lead,donor,{id:'all-tempo',replace:'all-steady',confirmLevel:3}).ok,true)
  assert.equal(E.forgetTalent(game,lead.id,'blade'),false);assert.equal(E.forgetTalent(game,lead.id,'all-steady'),false)
  const attrs=[lead.atk,lead.maxHp,lead.trainingXp,lead.level,lead.grade]
  assert.ok(E.forgetTalent(game,lead.id,'all-steady',3));assert.deepEqual(lead.talents,[])
  assert.deepEqual([lead.atk,lead.maxHp,lead.trainingXp,lead.level,lead.grade],attrs)
  assert.deepEqual(inheritancePlan(lead,donor,{id:'all-tempo'}).talents,[talent('all-tempo',2)])
  assert.equal(talentFamily({jobId:'medic'}),'priest')
})
test('同体系可继承职业技能，满槽替换消耗一次，战斗中不能遗忘',()=>{
  const g=fresh(),a=add(g,'priest'),b=add(g,'priest')
  a.talents=[talent('all-steady')];b.talents=[talent('priest-veil')]
  assert.ok(E.drill(g,b.id,a.id,{id:'priest-veil',replace:'all-steady'}))
  assert.deepEqual(a.talents,b.talents);assert.ok(a.trainingXp>0);assert.equal(g.allies.length,1)
  assert.ok(E.beginBattle(g));assert.equal(E.forgetTalent(g,a.id,'priest-veil'),false)
})
test('满编出牌扣款一次，四条安置分支互斥，刷新保留真实新兵及其特技',()=>{
  const g=full(),xp=g.allies.map(u=>u.trainingXp)
  assert.ok(E.deploy(g));assert.equal(g.allies.length,5);assert.deepEqual(g.allies.map(u=>u.trainingXp),xp)
  const p=g.pendingRecruit
  assert.ok(p.unit.talents.length);assert.equal(E.beginBattle(g),false);assert.equal(E.deploy(g),false)
  const snap=E.snapshotGame(g)
  function copy(){const c=E.restoreGame(snap);assert.ok(c);assert.deepEqual(c.pendingRecruit,snap.pendingRecruit);return c}
  const trained=copy(),target=trained.allies[2]
  assert.equal(E.resolveRecruit(trained,p.unit.id,'reserve'),false)
  assert.ok(E.resolveRecruit(trained,p.unit.id,'training',target.id))
  assert.equal(target.trainingXp,soldierValue(p.unit));assert.equal(trained.allies[0].trainingXp,0)
  assert.equal(E.resolveRecruit(trained,p.unit.id,'training',target.id),false)
  const replacement=copy(),old=replacement.allies[2]
  assert.ok(E.resolveRecruit(replacement,p.unit.id,'replace',old.id));assert.equal(replacement.allies[2].id,p.unit.id)
  assert.equal(replacement.allies.length,5);assert.ok(!replacement.allies.some(u=>u.id===old.id))
  const fused=copy(),lead=fused.allies[0],preview=E.pendingMerge(fused,lead.id)
  assert.ok(E.resolveRecruit(fused,p.unit.id,'fusion',lead.id));assert.equal(lead.trainingXp,preview.result.trainingXp)
  assert.equal(fused.allies.length,5);assert.equal(fused.lastDeploy.trainingXp,0);assert.ok(E.restoreGame(E.snapshotGame(fused)))
  const legend=full();legend.jokers.push({id:'score-chalk',quantity:800,triggers:0})
  assert.ok(E.deploy(legend));assert.equal(legend.pendingRecruit.unit.grade,4)
  assert.ok(E.resolveRecruit(legend,legend.pendingRecruit.unit.id,'reserve'));assert.equal(legend.reserves.length,1);assert.deepEqual(legend.allies.map(u=>u.trainingXp),xp)
})
test('旧档补录后立即写回，遗忘的空槽不会补发，异常技能档拒绝恢复',()=>{
 const g=fresh(),u=add(g,'shield',3),snap=E.snapshotGame(g);delete snap.talentVersion;delete snap.allies[0].talents
 let raw=JSON.stringify(snap),writes=0
 const storage={getItem:()=>raw,setItem:(k,v)=>{assert.equal(k,storageKey);raw=v;writes++}}
 assert.deepEqual(loadExpedition(storage).allies[0].talents,u.talents);assert.equal(writes,1)
 assert.deepEqual(loadExpedition(storage).allies[0].talents,u.talents);assert.equal(writes,1)
 u.talents=[];assert.deepEqual(E.restoreGame(E.snapshotGame(g)).allies[0].talents,[])
 u.talents=[talent('all-steady',4)];assert.equal(E.restoreGame(E.snapshotGame(g)),null)
})

for (const mode of ['standard','endless']) test(mode+' 旧档写回超额仍可继续，腾出空间后保留同一批特技',()=>{
  const game=E.createGame({seed:2,mode})
  const unit=add(game,'shield',3)
  const old=E.snapshotGame(game)
  delete old.talentVersion
  delete old.allies[0].talents
  const original=JSON.stringify(old)
  const key=mode==='standard'?storageKey:storageKey+'.endless'
  const quota=new DOMException('Storage full','QuotaExceededError')
  const errors=[],writes=[]
  let raw=original,full=true
  const storage={
    getItem:k=>k===key?raw:null,
    setItem(k,v){
      writes.push(k)
      if(full)throw quota
      raw=v
    },
  }
  const options={onSaveError:error=>errors.push(error)}
  const run=loadExpedition(storage,mode,options)
  assert.deepEqual(errors,[quota])
  assert.deepEqual(run.allies[0].talents,unit.talents)
  assert.equal(run.rng,old.rng)
  assert.equal(raw,original)
  assert.deepEqual(loadExpedition(storage,mode),run)
  assert.throws(()=>saveExpedition(storage,run),error=>error===quota)
  full=false
  saveExpedition(storage,run)
  assert.equal(JSON.parse(raw).talentVersion,1)
  assert.deepEqual(loadExpedition(storage,mode,options),run)
  assert.deepEqual(writes,[key,key,key,key])
  assert.deepEqual(errors,[quota])
})

for(const rule of Object.values(TALENTS))test('真实战斗触发 '+rule.name+' · '+rule.id,()=>{
 const g=fresh(),actor=add(g,rule.family==='all'?'blade':rule.family),friend=add(g,'shield')
 actor.talents=[talent(rule.id)];friend.talents=[]
 g.schedule=[{type:'raider',at:0},{type:'raider',at:0}];assert.ok(E.beginBattle(g))
 for(const [i,u] of [...g.allies,...g.enemies].entries()){u.x=300+i*3;u.y=225}
 const target=g.enemies[0];actor.cooldown=0;actor.attacks=({two:1,three:2,four:3})[rule.when] || 0
 if(rule.action==='aid' || rule.when==='mend')friend.hp*=.3
 if(rule.when==='wounded' || rule.action==='self')actor.hp*=.45
 if(rule.when==='guarded')actor.shield=8
 for(const e of g.enemies)e.hp=e.maxHp=10000
 if(rule.when==='kill')target.hp=1
 if(rule.when==='finish')target.hp=4500
 if(rule.when==='hit')damageUnit(g,actor,10,0,target)
 else unitStep(g,actor,0)
 const row=g.combatLedger.talentEvents?.find(t=>t.id===rule.id)
 assert.ok(row?.amount>0,rule.id);assert.equal(row.count,1);assert.equal(row.unitId,actor.id)
 assert.ok(E.snapshotGame(g).combatLedger.talentEvents.length);assert.equal(g.phase,'battle')
})


test('满编收编枪兵逐名待安置，恢复存档后不重复发经验或签发战令',()=>{
  const g=full(),xp=g.allies[1].trainingXp
  g.waveBonuses.active.enlistPatterns=['twoPair','twoPair']
  deliverEnlistments(g)
  assert.equal(g.allies[1].trainingXp,xp);assert.equal(g.stats.deploys,0)
  const restored=E.restoreGame(E.snapshotGame(g));assert.ok(restored)
  const first=restored.pendingRecruit.unit,receiver=restored.allies[1]
  assert.ok(E.resolveRecruit(restored,first.id,'training',receiver.id))
  assert.equal(receiver.trainingXp,xp+soldierValue(first))
  assert.notEqual(restored.pendingRecruit.unit.id,first.id)
  assert.equal(E.resolveRecruit(restored,first.id,'training',receiver.id),false)
  assert.ok(E.resolveRecruit(restored,restored.pendingRecruit.unit.id,'replace',restored.allies[2].id))
  assert.equal(restored.pendingRecruit,null);assert.equal(restored.lastDeploy,null);assert.equal(restored.allies.length,5)
})

test('升品质的新槽立即允许继承；保留 Lv.3 材料的等级且不重复结算',()=>{
 const g=fresh(),leader=add(g,'blade',4),donor=add(g,'blade',4)
 const pool=Object.keys(TALENTS).filter(id=>id.startsWith('all-'))
 leader.talents=pool.slice(0,4).map(id=>talent(id));donor.talents=[talent(pool[4],3)]
 assert.ok(E.forgeUnit(g,leader.id,donor.id,'ascend',{id:pool[4]}))
 assert.equal(leader.grade,5);assert.equal(leader.talents.length,5);assert.equal(leader.talents.at(-1).level,3)
 assert.ok(leader.trainingXp>0);assert.equal(E.forgeUnit(g,leader.id,donor.id,'ascend',{id:pool[4]}),false)
})

test('受击特技按三档递增，战斗中途恢复保留已触发次数和后续 RNG',()=>{
 for(let level=1;level<=3;level++){
  const g=fresh(),u=add(g);u.talents=[talent('all-steady',level)]
  assert.ok(E.beginBattle(g));damageUnit(g,u,10,0,g.enemies[0])
  assert.equal(g.combatLedger.talentEvents[0].amount,u.maxHp*(3*level/100))
  const resumed=E.restoreGame(E.snapshotGame(g));assert.ok(resumed)
  for(const run of [g,resumed]){
    damageUnit(run,run.allies[0],2,0,run.enemies[0])
    assert.equal(run.combatLedger.talentEvents[0].count,1)
    while(run.phase==='battle')E.tick(run,.25)
  }
  assert.equal(g.rng,resumed.rng);assert.deepEqual(g.lastCombatReport,resumed.lastCombatReport)
 }
})
