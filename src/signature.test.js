import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {SIGNATURES,signatureText,signatureOf,signatureOrder,signatureHint,signatureResult} from './signature.js'
import {availableHands} from './handRoutes.js'
import {pickLine,playLines} from './roleLines.js'
import {claimAvailableReward} from './rewardFixtures.js'
import {campaign} from '../scripts/measure-signature-builds.mjs'

const load=g=>{
  const restored=E.restoreGame(E.snapshotGame(g))
  assert.ok(restored,'restore '+g.doctrine+' wave '+g.wave+' '+g.phase)
  return restored
}
function finish(g){
  while(g.phase==='battle')E.tick(g,.25)
  assert(g.lastCombatReport)
  return E.snapshotGame(g)
}
function choose(g,ids){
  for(const id of ids)assert(E.selectCard(g,id))
  assert(E.deploy(g))
}

test('小丑招牌仅看主职与实际出战组合，副职、传承、临时分身和反向融合不冒认',()=>{
  for(const [doctrine,s] of Object.entries(SIGNATURES)){
    const u={jobId:s.job}
    if(doctrine==='escape')u.fusionJobs=['shield','priest']
    assert.equal(signatureOf({doctrine},u),s)
    assert.doesNotMatch(signatureText(s),/NaN|undefined|[{}]/)
    assert(!signatureOf({doctrine},{jobId:'blade',fusionJobs:['blade',s.job]}))
    assert(!signatureOf({doctrine},{...u,echoUntil:1}))
    assert(!signatureOf({doctrine},{...u,side:'enemy'}))
  }
  const g={doctrine:'escape'}
  assert(!signatureOf(g,{jobId:'priest',fusionJobs:['priest','shield']}))
  assert(!signatureOf(g,{jobId:'shield',fusionJobs:['shield','blade','priest']}))
  assert(signatureOf(g,{jobId:'blade',fusion:'paladin'}))
})

test('鬼手种子 5，改点计分与铁卫派令都要满足。只给当时的枪兵，预览不发令，打透第三人仅一次',()=>{
  const g=E.createGame({seed:5,doctrine:'iron'})
  const role=playLines(g).find(l=>l.id==='role')
  const before=E.snapshotGame(g)
  assert(!pickLine(g,role,false))
  assert.deepEqual(E.snapshotGame(g),before)
  assert(pickLine(g,role,true))
  const p=E.previewHand(g)
  assert.equal(p.score.total,116)
  assert(!signatureOrder(g,{...p,target:'mage'}))
  assert(!signatureOrder(g,{...p,scoringIds:[]}))
  assert.match(signatureHint(g,p),/千术枪卫.*1 人/)
  assert(!g.tacticsReport.signature)
  assert(E.deploy(g))
  for(let i=0;i<2;i++)choose(g,E.recommendHand(g))
  assert.equal(g.allies.filter(u=>u.jobId==='pike').length,2)
  const sig=g.tacticsReport.signature
  assert.equal(sig.members.length,1)
  assert.equal(sig.members[0].id,g.allies[0].id)
  assert.equal(sig.orderId,g.combatLedger.orders[0].id)
  assert.deepEqual(load(g).tacticsReport.signature,sig)
  for(const edit of [s=>s.members.push(s.members[0]),s=>s.members[0].used=true,
    s=>s.orderId='no-hand',s=>s.members[0].damage=-1,s=>s.members[0].id='absent']){
    const invalid=E.snapshotGame(g)
    edit(invalid.tacticsReport.signature)
    assert.equal(E.restoreGame(invalid),null)
  }
  assert(E.beginBattle(g))
  const saved=load(g)
  const done=finish(g)
  assert.deepEqual(done,finish(saved))
  assert.equal(g.tacticsReport.signature.members[0].damage,46)
  assert(g.lastCombatReport.units.find(u=>u.unitId===sig.members[0].id).damage>=46)
  assert(claimAvailableReward(g))
  assert(E.nextWave(g))
  assert.equal(g.tacticsReport.signature,undefined)
})

test('满编安置先保留鬼手改点的来牌，结清之后按实际在场枪兵签发，读档不可重复签发',()=>{
  const g=E.createGame({seed:5,doctrine:'iron'})
  for(const pattern of ['twoPair','high','high','high','high'])
    E.addUnit(g,'knight','ally',1,{identity:{suit:'♠',rank:'5',pattern}})
  const line=playLines(g).find(l=>l.id==='role')
  assert(pickLine(g,line,true))
  assert(E.deploy(g))
  assert(g.pendingRecruit.preview.signatureCardId)
  assert(!g.tacticsReport.signature)
  const copy=load(g)
  const target=copy.allies[0].id,id=copy.pendingRecruit.unit.id
  assert(E.resolveRecruit(copy,id,'training',target))
  assert(!E.resolveRecruit(copy,id,'training',target))
  assert.deepEqual(load(copy).tacticsReport.signature.members.map(m=>m.id),[target])
  const swap=load(g)
  assert(E.resolveRecruit(swap,id,'replace',target))
  assert.deepEqual(load(swap).tacticsReport.signature.members.map(m=>m.id),[id])
})

test('夹层的藏牌跨波后必须实际参与计分，弃掉不会回溯发放，替嗓只看副令',()=>{
  const g=E.createGame({seed:5,doctrine:'sleeve'})
  for(let i=0;i<3;i++)choose(g,E.recommendHand(g))
  assert(E.beginBattle(g))
  finish(g)
  assert(claimAvailableReward(g))
  const id=g.hand[0].id
  assert(E.useTrick(g,id))
  assert(E.nextWave(g))
  assert.equal(load(g).returnedCardId,id)
  assert(signatureOrder(g,{scoringIds:[id]}))
  assert(!signatureOrder(g,{scoringIds:[g.hand[1].id]}))
  assert(E.selectCard(g,id))
  assert(E.discard(g))
  assert(!signatureOrder(load(g),{scoringIds:[id]}))
  assert(!signatureOrder({doctrine:'voice'},{target:'ranger'},'knight'))
  assert(signatureOrder({doctrine:'voice'},{target:'knight'},'ranger'))
})

test('活扣险境 10 正常打出葫芦＋对子融合，致命脱身后自保一次，额外治疗仅取下一次普攻实伤',()=>{
  const g=E.createGame({seed:10,doctrine:'escape',difficulty:'veteran'})
  for(const key of ['fullHouse','pair'])choose(g,availableHands(g).find(o=>o.plan.key===key).ids)
  const [guard,priest]=g.allies
  assert(E.forgeUnit(g,guard.id,priest.id,'profession'))
  assert(signatureOf(g,guard))
  assert(E.beginBattle(g))
  assert(E.useTrick(g,guard.id))
  finish(g)
  assert(!g.tacticsReport.signature)
  assert(claimAvailableReward(g))
  assert(E.nextWave(g))
  assert(E.beginBattle(g))
  assert(E.useTrick(g,guard.id))
  while(g.phase==='battle' && !g.tacticsReport.signature)E.tick(g,E.STEP)
  assert.equal(g.tacticsReport.signature.targetId,guard.id)
  const snapshot=load(g)
  const [{shield,drained}]=g.tacticsReport.signature.members
  assert.equal(shield,95)
  assert(!drained)
  const done=finish(g)
  assert.deepEqual(finish(snapshot),done)
  const [m]=g.lastCombatReport.tacticsReport.signature.members
  assert.equal(m.healed,20.7)
  assert(m.drained)
  assert.equal(g.phase,'shop')
})

for(const [actor,seed,route,wave,damage,shield] of [
  ['mirror',73,'fire',1,138,0],['mirror',73,'fire',2,26.5,0],
  ['bell',75,'sustain',3,71,112],['sleeve',73,'rush',3,24,0],
  ['voice',73,'focus',4,42.75,0],['escape',104,'sustain',9,0,176],
])test(actor+' 险境 '+seed+' 第 '+wave+' 波真实交战，发动前后恢复存档与原战报及随机状态一致',()=>{
  let before,after,ended
  const result=campaign(actor,seed,route,{onTick(g){
    if(g.wave!==wave)return
    if(g.phase!=='battle'){ended=E.snapshotGame(g);return}
    if(!g.trickUsed && actor!=='sleeve')return
    const m=g.tacticsReport.signature?.members[0]
    if(!m?.used && !before)before=load(g)
    if(m?.used && !after)after=load(g)
  }})
  assert(result.won)
  assert(before && after && ended)
  const sig=ended.lastCombatReport.tacticsReport.signature
  const [m]=sig.members
  assert(m.used)
  assert(Math.abs(m.damage-damage)<1e-6)
  assert.equal(m.shield,shield)
  if(actor==='bell')assert(m.countered)
  if(actor==='escape')assert.notEqual(sig.targetId,m.id)
  if(actor==='mirror')assert.equal(m.id.startsWith('echo-'),wave===1)
  if(actor==='voice')assert.equal(sig.members[1].damage,48)
  assert.deepEqual(finish(before),ended)
  assert.deepEqual(finish(after),ended)
  assert.deepEqual(load(ended).lastCombatReport.tacticsReport.signature,sig)
})

test('零伤害与未发动在战报中明确区分',()=>{
  assert.equal(signatureResult('iron',{used:false}),'本波未发动')
  assert.equal(signatureResult('arcane',{used:true,damage:0,absorbed:0}),'实伤 0 · 破盾 0')
})
