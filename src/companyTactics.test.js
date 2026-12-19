import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import * as E from './engine.js'
import {guardLine,dedicatedGuard,validHuntFocus} from './tactics.js'
import {formationMatch,placementImpact,orderCue} from './tacticalBrief.js'
import {unitStep} from './combatActions.js'
import {formationRecap} from './formationRecap.js'
import {DETACHMENTS} from './recruitment.js'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'

const mixed={id:'k',type:'knight',hp:50,jobId:'blade',fusionJobs:['blade','priest']}
const wall=[mixed,{...mixed,id:'p'}]
const guard={type:'knight',id:'q',hp:100,jobId:'shield'}
const pair={key:'pair',target:'knight'}
const high={key:'high',target:'knight'}
const restore=g=>E.restoreGame(E.snapshotGame(g))

test('专职铁卫可带队，独守不限副职，镜像和倒下者不补位，单纯学传承仍是专职',()=>{
  assert.equal(guardLine([]),'absent')
  assert.equal(guardLine([mixed]),'solo')
  assert.equal(guardLine([...wall,{...guard,lessons:['priest']}]),'led')
  for(const change of [{echoUntil:8},{side:'enemy'},{hp:0},{dead:true},{type:'healer'},{fusion:'paladin'}]){
    const other={...guard,...change}
    assert(!dedicatedGuard(other))
    assert.equal(guardLine([...wall,other]),'unled')
  }
})

test('全兼修要用对子列盾收尾。有效复令可带队，非对子、空令和早先列盾不行',()=>{
  const linked={...pair,target:'healer',secondary:'knight'}
  for(const orders of [[pair],[high,linked]]){
    assert.equal(guardLine(wall,orders),'ordered')
    assert(formationMatch(wall,[],orders).guard.active)
  }
  for(const orders of [[pair,high],[{...pair,emptyGuard:true}],[{...pair,key:'twoPair'}],[{...pair,target:'healer'}]]){
    assert.equal(guardLine(wall,orders),'unled')
    assert(!formationMatch(wall,[],orders).guard.active)
  }
})

test('安置预先说明最后一名专职兼修的代价，集训、替换及当前对子按最终目标判断',()=>{
  const g={formation:'guard',schedule:[],allies:[mixed,guard],combatLedger:{orders:[]},
    pendingRecruit:{unit:{type:'healer',hp:1},preview:high}}
  const before=structuredClone(g)
  assert(placementImpact(g,'fusion',guard,'knight',{fusionJobs:['shield','blade']}).warning)
  assert.equal(placementImpact(g,'training',guard),null)
  assert.equal(placementImpact(g,'replace',guard).warning,false)
  assert.deepEqual(g,before)
  g.pendingRecruit.preview=pair
  assert.match(placementImpact(g,'fusion',guard,'knight',{fusionJobs:['shield','blade']}).text,/护卫减伤/)
})

function fight(g){
  while(g.phase==='battle')E.tick(g,.25)
  return g.lastCombatReport
}
// Recreate in 3863982 (1.15) from the repository root:
// node --input-type=module -e "import {tacticsCheckpoint as checkpoint} from './scripts/measure-tactics.mjs';console.log(JSON.stringify(checkpoint(2,'standard','rotate',12,0)))" > scripts/fixtures/mvp115-rotate-2-w12.json
// Keep the original A-pair comparison, including its RNG, on the earned old save.
const terminal=JSON.parse(readFileSync(new URL('../scripts/fixtures/mvp115-rotate-2-w12.json',import.meta.url)))
function choosePair(role){
  const g=E.restoreGame(terminal)
  for(const c of g.hand.filter(c=>c.rank==='A'))assert(E.selectCard(g,c.id))
  assert(E.setOrderTarget(g,role))
  const preview=E.previewHand(g)
  assert.equal(preview.score.total,141)
  assert.equal(orderCue(g,preview).type,'guard')
  assert.match(orderCue(g,preview).text,role==='knight'?/直击减伤 20%/:/最后一手/)
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  return g
}

test('标准 2 终幕同一对 A 换受令战团，预览、实战、波中续档与终幕战报一致',()=>{
  for(const role of ['knight','ranger']){
    const g=restore(choosePair(role))
    const line=role==='knight'?'ordered':'unled'
    assert.equal(guardLine(g.allies,g.combatLedger.orders),line)
    assert(E.setFormation(g,'spread'))
    assert(E.setFormation(g,'guard'))
    assert(E.beginBattle(g))
    assert.deepEqual([g.gold,g.energy,g.rng],[124,14,2969770852])
    assert.equal(g.tacticsReport.guardLine,line)
    for(let i=0;i<40;i++)E.tick(g,.25)
    const resumed=restore(g)
    const report=fight(g)
    fight(resumed)
    assert.deepEqual(E.snapshotGame(g),E.snapshotGame(resumed))
    const recap=formationRecap(report)
    assert.deepEqual(formationRecap(restore(g).lastCombatReport),recap)
    assert.deepEqual([g.phase,g.baseHp,report.totals.deaths,recap.value],
      role==='knight'?['won',12,1,'1164']:['lost',0,5,'0'])
    assert.match(recap.note,role==='knight'?/列盾生效/:/未给铁卫列盾/)
  }
})

test('新价下标准 2 轮换融合到终幕，末手对子 5 不改金币和随机数，只有派给铁卫才生效',()=>{
  const current=tacticsCheckpoint(2,'standard','rotate',12,0)
  for(const role of ['knight','ranger']){
    const g=E.restoreGame(current)
    const fives=g.hand.filter(c=>c.rank==='5')
    assert.equal(fives.length,2)
    for(const c of fives)assert(E.selectCard(g,c.id))
    assert(E.setOrderTarget(g,role))
    assert.equal(E.previewHand(g).score.total,40)
    assert(E.deploy(g))
    assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
    assert.deepEqual([g.gold,g.rng],[current.gold,current.rng])
    assert(E.beginBattle(g))
    assert.deepEqual([g.gold,g.energy,g.rng],[89,14,1770040709])
    const report=fight(g)
    assert.equal(g.phase,'won')
    assert.equal(formationRecap(report).value,role==='knight'?'1047.8':'0')
  }
})

test('末手预警只读，改选、弃选不撤销原令，打出高牌后已有护盾不消失',()=>{
  const g=choosePair('knight')
  const shield=g.allies.map(u=>u.shield)
  const c=g.hand[0]
  assert(E.selectCard(g,c.id))
  const before=E.snapshotGame(g)
  assert.match(orderCue(g,E.previewHand(g)).text,/已有盾保留/)
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.selectCard(g,c.id))
  assert.equal(guardLine(g.allies,g.combatLedger.orders),'ordered')
  assert(E.selectCard(g,c.id))
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
  assert.deepEqual(g.allies.map(u=>u.shield),shield)
  assert(E.beginBattle(g))
  assert.equal(g.tacticsReport.guardLine,'unled')
})

test('工坊合编后直接入阵的专职铁卫能接替末手对子带队，满编待安置时不提前许诺',()=>{
  const g=choosePair('knight')
  const card=g.hand[0].id
  assert(E.selectCard(g,card))
  assert.match(orderCue(g,E.previewHand(g)).text,/失去护卫减伤/)
  assert(E.selectCard(g,card))
  assert(E.forgeUnit(g,'ally-54','ally-67','profession',{skip:true}))
  assert(E.selectCard(g,card))
  const before=E.snapshotGame(g)
  assert.match(orderCue(g,E.previewHand(g)).text,/专职带队/)
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.deploy(g))
  assert.equal(guardLine(g.allies,g.combatLedger.orders),'led')
  assert(E.beginBattle(g))
  assert(fight(g).tacticsReport.prevented>0)
})

test('截击预览只计直接上阵的铁卫与远程，不把待安置者计入',()=>{
  const shooter={type:'ranger',hp:10}
  const g={phase:'ready',formation:'hunt',schedule:[{type:'hunter'}],allies:[shooter],tacticsReport:{focus:{type:'hunter'}}}
  const preview={canDeploy:true,bonus:{},recruits:[{type:'knight'}]}
  assert.match(orderCue(g,preview).text,/铁卫截击/)
  assert.doesNotMatch(orderCue(g,{...preview,recruits:[],reserve:preview.recruits}).text,/铁卫截击/)
  g.allies=[guard]
  assert.match(orderCue(g,{...preview,recruits:[{type:'ranger'}]}).text,/铁卫截击/)
})

test('旧交战档不重新判定护卫资格，伪造的备战结果及错误阵型快照拒绝恢复',()=>{
  const g=choosePair('ranger')
  const fake=E.snapshotGame(g)
  fake.tacticsReport.guardLine='ordered'
  assert(!E.restoreGame(fake))
  assert(E.beginBattle(g))
  const snap=E.snapshotGame(g)
  snap.tacticsReport.guardLine='invalid'
  assert(!E.restoreGame(snap))
  delete snap.tacticsReport.guardLine
  const legacy=E.restoreGame(snap)
  assert(legacy)
  assert(fight(legacy).tacticsReport.prevented>0)
})

function add(g,pattern) {
  const card=DETACHMENTS[pattern].members[0]
  return E.addUnit(g,card.type,'ally',1,{identity:{...card,pattern}})
}

test('猎手阵指定猎巫刺客时专职铁卫迎击，射手转攻其他敌人，铁卫倒下后射手重新接手',()=>{
  const g=E.createGame({seed:4,doctrine:'iron'})
  const iron=add(g,'high'),archer=add(g,'three')
  g.schedule=['hunter','raider'].map(type=>({type,at:0}))
  assert(E.setFormation(g,'hunt'))
  assert(E.setHuntPriority(g,'hunter'))
  assert(E.beginBattle(g))
  const [hunter,raider]=g.enemies
  for(const u of [hunter,raider,iron,archer])Object.assign(u,{y:210,x:300,cooldown:0,attacks:1,talents:[],atk:10})
  hunter.x=320
  raider.x=310
  archer.x=330
  const focus=g.tacticsReport.focus
  unitStep(g,iron,E.STEP)
  unitStep(g,archer,E.STEP)
  assert.equal(hunter.maxHp-hunter.hp,10)
  // The blade's 80% sweep hits the nearby raider in addition to the
  // redirected arrow. It never belongs to the interception total.
  assert.equal(raider.maxHp-raider.hp,18)
  assert.deepEqual(focus.intercept,{strikes:1,diverted:1})
  assert.equal(focus.damage,10)
  assert.equal(focus.redirected,1)
  unitStep(g,archer,E.STEP)
  assert.equal(focus.intercept.diverted,1)
  iron.hp=0
  archer.cooldown=0
  unitStep(g,archer,E.STEP)
  assert.equal(focus.strikes,2)
  assert.equal(focus.intercept.strikes,1)
  assert.equal(focus.damage,20)
  for(const invalid of [{strikes:3,diverted:0},{strikes:-1,diverted:1},{strikes:1,diverted:Infinity}])
    assert(!validHuntFocus({...focus,intercept:invalid},'hunt'))
})

test('标准 2 第九波单核阵容，截击实战分工与战报续档无重记',()=>{
  const saved=tacticsCheckpoint(2,'standard','focus',9)
  for(const engage of [true,false]){
    const g=E.restoreGame(saved)
    assert(E.setFormation(g,'hunt'))
    if(engage)assert(E.setHuntPriority(g,'hunter'))
    assert.equal(g.rng,saved.rng)
    assert(E.beginBattle(g))
    for(let i=0;i<24;i++)E.tick(g,.25)
    const resumed=restore(g)
    const report=fight(g)
    fight(resumed)
    assert.deepEqual(E.snapshotGame(g),E.snapshotGame(resumed))
    assert.equal(report.totals.deaths,engage?0:1)
    if(engage)assert.deepEqual(report.tacticsReport.focus.intercept,{strikes:2,diverted:1})
    else assert.equal(report.tacticsReport.focus,undefined)
    assert.equal(restore(g).tacticsReport.focus?.damage,report.tacticsReport.focus?.damage)
    assert(E.chooseReward(g,g.rewards[0].id))
    assert(E.nextWave(g))
    assert.equal(g.tacticsReport.focus,undefined)
  }
})
