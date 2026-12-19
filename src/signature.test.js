import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {SIGNATURES,signatureText,signatureOf,signatureOrder,signatureHint,signatureResult} from './signature.js'
import {availableHands} from './handRoutes.js'
import {pickLine,playLines} from './roleLines.js'
import {claimAvailableReward} from './rewardFixtures.js'
import {damageUnit} from './combatHealth.js'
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

function paladinOpening(){
  const g=E.createGame({seed:10,doctrine:'escape',difficulty:'veteran'})
  for(const key of ['fullHouse','pair'])choose(g,availableHands(g).find(o=>o.plan.key===key).ids)
  const [guard,priest]=g.allies
  assert(E.forgeUnit(g,guard.id,priest.id,'profession'))
  assert(signatureOf(g,guard))
  assert(E.beginBattle(g))
  assert(E.useTrick(g,guard.id))
  return g
}

test('活扣险境 10 首伤预支护盾，致命脱身只补差额，自疗仍只取脱身后的下一击',()=>{
  const g=paladinOpening(),[guard]=g.allies
  assert(!g.tacticsReport.signature)
  finish(g)
  const first=g.lastCombatReport.tacticsReport.signature.members[0]
  assert.deepEqual([first.shield,first.firstShield,first.healed,first.drained],[51,51,0,undefined])
  assert.equal(g.tacticsReport.lifeline.saved,false)
  assert.deepEqual(load(g).tacticsReport.signature,g.tacticsReport.signature)
  assert(claimAvailableReward(g))
  assert(E.nextWave(g))
  assert(!g.tacticsReport.signature)
  assert(E.beginBattle(g))
  assert(E.useTrick(g,guard.id))
  const fresh=load(g)
  while(g.phase==='battle' && !g.tacticsReport.signature)E.tick(g,E.STEP)
  assert.equal(g.tacticsReport.signature.targetId,guard.id)
  assert.equal(g.tacticsReport.signature.members[0].firstShield,47)
  assert(!g.tacticsReport.lifeline)
  const early=load(g)
  while(g.phase==='battle' && !g.tacticsReport.lifeline?.saved)E.tick(g,E.STEP)
  assert.equal(g.allies[0].shield,48)
  const snapshot=load(g)
  const [{shield,drained}]=g.tacticsReport.signature.members
  assert.equal(shield,95)
  assert(!drained)
  const done=finish(g)
  for(const from of [fresh,early,snapshot])assert.deepEqual(finish(from),done)
  const [m]=g.lastCombatReport.tacticsReport.signature.members
  assert.equal(signatureResult('escape',m),'首次受伤发盾 47 · 脱身补盾 48 · 自疗 20.7')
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

test('圣骑士不会因纯挡伤发盾，非致命反复受伤不叠加，直接脱身仍领全额',()=>{
  const g=paladinOpening(),[u]=g.allies
  const {rng}=g
  assert(u.shield>0)
  assert.equal(damageUnit(g,u,u.shield),0)
  assert(!g.tacticsReport.signature)
  damageUnit(g,u,1)
  const steady=g.combatLedger.talentEvents.find(t=>t.id==='all-steady')
  assert.equal(steady.amount,19.02)
  assert.equal(u.shield,51+steady.amount)
  assert(!g.tacticsReport.lifeline)
  damageUnit(g,u,u.shield+1)
  assert.equal(u.shield,0)
  assert.equal(g.tacticsReport.signature.members[0].shield,51)
  assert.equal(g.rng,rng)
  for(const patch of [{firstShield:-1},{firstShield:50},{firstShield:undefined},{drained:true}]){
    const bad=E.snapshotGame(g)
    Object.assign(bad.tacticsReport.signature.members[0],patch)
    assert.equal(E.restoreGame(bad),null)
  }
  const direct=paladinOpening(),[v]=direct.allies
  damageUnit(direct,v,v.hp+v.shield)
  assert.equal(v.hp,1)
  assert.equal(v.shield,101+steady.amount)
  const old=load(direct)
  assert.equal(signatureResult('escape',old.tacticsReport.signature.members[0]),'脱身发盾 101')
  assert.deepEqual(finish(old),finish(direct))
})

test('替嗓改变手牌后复令失效时立即撤下蓄势预览',()=>{
  const g=E.createGame({seed:8,doctrine:'voice'})
  const ids=rank=>g.hand.filter(c=>c.rank===rank).slice(0,3).map(c=>c.id)
  const first=ids('10')
  assert.equal(first.length,3)
  assert.match(signatureHint(g,E.previewHand(g,first)),/先招另一战团/)
  choose(g,first)
  const next=ids('4')
  for(const id of next.slice(0,2))assert(E.selectCard(g,id))
  assert(E.setOrderTarget(g,'healer'))
  const plan=()=>E.previewHand(g,g.selected,{secondary:'ranger'})
  assert.match(signatureHint(g,plan()),/将为 1 人蓄势/)
  assert(E.selectCard(g,next[2]))
  assert.equal(plan().secondary,undefined)
  assert.match(signatureHint(g,plan()),/先招另一战团/)
  assert(!E.useTrick(g,'ranger'))
  assert(!g.tacticsReport.signature)
})

test('旧档六名枪兵同时蓄势可续存，超编额度不扩大普通档容量',()=>{
  const g=E.createGame({seed:5,doctrine:'iron'})
  const u=E.addUnit(g,'knight','ally',1,{identity:{suit:'♠',rank:'5',pattern:'twoPair'}})
  while(g.allies.length<6)g.allies.push({...u,id:'legacy-'+g.allies.length})
  const before=E.snapshotGame(g)
  delete before.squadRules
  const old=E.restoreGame(before)
  assert.equal(old.legacyFieldSize,6)
  assert(pickLine(old,playLines(old).find(o=>o.id==='role'),true))
  assert(E.deploy(old))
  assert(E.resolveRecruit(old,old.pendingRecruit.unit.id,'training',u.id))
  assert.equal(load(old).tacticsReport.signature.members.length,6)
  const forged=E.snapshotGame(old)
  forged.legacyFieldSize=0
  assert.equal(E.restoreGame(forged),null)
  assert(E.beginBattle(old))
  const copy=load(old)
  assert.deepEqual(finish(old),finish(copy))
  assert.equal(load(old).lastCombatReport.tacticsReport.signature.members.length,6)
})
