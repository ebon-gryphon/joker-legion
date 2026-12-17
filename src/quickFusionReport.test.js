import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {quickFusionOffer} from './recruitOrder.js'
import {deliverEnlistments} from './campArmy.js'
import {talentContributions,contributionNumber} from './talentContributions.js'
import {fitFormation} from './formation.js'

function camp(){
  const g=E.createGame({seed:4})
  for(let i=0;i<5;i++)E.addUnit(g,'knight','ally',1,{identity:{suit:'♠',rank:'3',pattern:'high',grade:0}})
  return g
}
function play(g){g.selected=[g.hand[0].id];assert.ok(E.deploy(g));return g.pendingRecruit.unit}
test('连续满编快捷融合与手动放弃逐手完全同档，保留经验、特技及 RNG',()=>{
  let g=camp(),manual=E.restoreGame(E.snapshotGame(g))
  const id=g.allies[0].id, before=structuredClone(g.allies[0].talents)
  for(let i=0;i<2;i++){
    const donor=play(g);play(manual)
    const snap=E.snapshotGame(g)
    const offer=quickFusionOffer(g,id)
    assert.ok(offer.merge);assert.deepEqual(E.snapshotGame(g),snap)
    assert.ok(E.resolveRecruit(g,donor.id,'quick-fusion',id))
    assert.ok(E.resolveRecruit(manual,donor.id,'fusion',id,{skip:true}))
    assert.deepEqual(g.allies[0].talents,before)
    assert.equal(g.allies[0].trainingXp,offer.merge.result.trainingXp)
    assert.equal(g.lastRecruitFusionLeaderId,id)
    const settled=E.snapshotGame(g)
    assert.equal(E.resolveRecruit(g,donor.id,'quick-fusion',id),false)
    assert.deepEqual(settled,E.snapshotGame(manual));assert.deepEqual(settled,E.snapshotGame(g))
    g=E.restoreGame(settled);manual=E.restoreGame(E.snapshotGame(manual))
    assert.equal(g.lastRecruitFusionLeaderId,id)
  }
})
test('多名待收编新兵中快捷确认仅处理当前 ID，重复点击不能吞下一位',()=>{
  const g=camp();g.waveBonuses.active.enlistPatterns=['twoPair','twoPair']
  deliverEnlistments(g)
  const first=g.pendingRecruit.unit.id,id=g.allies[0].id
  assert.ok(E.resolveRecruit(g,first,'quick-fusion',id))
  assert.notEqual(g.pendingRecruit.unit.id,first)
  const snap=E.snapshotGame(g)
  assert.equal(E.resolveRecruit(g,first,'quick-fusion',id),false)
  assert.deepEqual(E.snapshotGame(g),snap)
})
for(const issue of ['离阵','死亡','锁定','未满编','不能融合','金币不足','夹带特技'])test('快捷入口遇到'+issue+'原子拒绝，不替换主兵',()=>{
  const g=camp(),donor=play(g),lead=g.allies[0]
  g.lastRecruitFusionLeaderId=lead.id
  let choice
  if(issue==='离阵')g.allies.shift()
  if(issue==='死亡')lead.hp=0
  if(issue==='锁定')lead.locked=true
  if(issue==='未满编')g.allies.pop()
  if(issue==='不能融合')donor.locked=true
  if(issue==='金币不足'){lead.jobId='priest';lead.pattern='pair';g.gold=0}
  if(issue==='夹带特技')choice={id:donor.talents[0].id}
  const snap=E.snapshotGame(g),offer=quickFusionOffer(g,lead.id)
  if(!choice){assert.ok(offer.reason);assert.equal(offer.target,undefined)}
  assert.equal(E.resolveRecruit(g,donor.id,'quick-fusion',lead.id,choice),false)
  assert.deepEqual(E.snapshotGame(g),snap)
})
test('特技总览逐特技汇总，保留成员、等级、次数、真实数额和单位',()=>{
  const row=(id,unitId,level,count,amount)=>({id,unitId,name:'同名士兵',level,count,amount})
  const events=[row('all-tempo','ally-1',1,4,.32),row('all-tempo','ally-2',2,1,.25),
    row('blade-surge','ally-1',1,3,21),row('all-support','ally-2',2,2,6.1),row('all-steady','ally-3',1,1,0)]
  const frozen=structuredClone(events)
  const groups=talentContributions(events)
  assert.deepEqual(groups.map(g=>[g.kind,g.count,g.amount]),[['time',5,.32+.25],['damage',3,21],['heal',2,6.1],['shield',1,0]])
  assert.deepEqual(groups[0].members.map(m=>[m.unitId,m.level,m.count,m.amount]),[['ally-1',1,4,.32],['ally-2',2,1,.25]])
  assert.deepEqual(talentContributions(JSON.parse(JSON.stringify(events))),groups)
  assert.deepEqual(events,frozen);assert.deepEqual(talentContributions(),[])
  assert.equal(contributionNumber(0),'0');assert.notEqual(contributionNumber(.00003),'0')
})
test('桌面右侧安置台在两种尺寸为营地留下可区分的列和纵深',()=>{
  for(const [w,h] of [[1366,900],[1920,1080]]){
    const panel={left:w*.26,top:85,right:w-12,bottom:h-85}
    const f=fitFormation(w,h,panel,[panel])
    assert.ok(f.viewport.right<=panel.left && f.viewport.bottom-f.viewport.top>h*.55)
    assert.ok(f.scale>.5 && f.depth>0)
  }
})
