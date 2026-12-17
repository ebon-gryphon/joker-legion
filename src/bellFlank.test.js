import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {BELL_FLANK,bellPlan,WING_RAID} from './wingRaid.js'
import {BELL_SUMMON,BELL_INTERVAL} from './tactics.js'
import {MAX_ENEMIES} from './campaignRules.js'
import {unitStep} from './combatActions.js'
import {validCombatRecord} from './combatStats.js'
import {ENDLESS} from './endless.js'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'

const ready=tacticsCheckpoint(42,'veteran','specialists',8,2)
const save=E.snapshotGame
const restore=E.restoreGame

function play({prints=0,pair=false}={}) {
  const g=restore(ready)
  const faces=pair ? ['♠Q','♥Q'] : ['♥4','♥6','♥K','♥7','♥Q']
  const ids=faces.map(face=>g.hand.find(c=>c.suit+c.rank===face).id)
  if (prints) assert(E.printCards(g,ids[2],ids.slice(0,prints)))
  for (const id of ids) assert(E.selectCard(g,id))
  if (pair) assert(E.setOrderTarget(g,'knight'))
  const before=save(g),plan=bellPlan(g,E.previewHand(g))
  assert.deepEqual(save(g),before)
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training','ally-54'))
  assert.deepEqual(bellPlan(g),plan)
  assert(E.beginBattle(g))
  assert.deepEqual(g.tacticsReport.bellFlank,{...plan,ids:[]})
  return g
}

function finish(g,step=.25){
  while (g.phase==='battle') E.tick(g,step)
  assert.equal(g.phase,'shop')
  assert(validCombatRecord(g.lastCombatReport))
  return g.lastCombatReport
}

test('第七至十二波看实际军情，标准与无尽两档难度相同，其他波次无钟援侧袭',()=>{
  assert.deepEqual(BELL_FLANK,{from:7,through:12,threshold:320})
  for (const mode of ['standard','endless']) for (const difficulty of ['standard','veteran']) {
    const g=E.createGame({seed:42,mode,difficulty})
    for (const wave of [6,7,8,9,10,11,12,13]) {
      g.wave=wave
      g.schedule=E.waveSchedule(g.seed,wave,difficulty,mode)
      assert.equal(bellPlan(g)?.route,wave>=7 && wave<=12 ? 'flank' : undefined)
      g.schedule=g.schedule.filter(e=>e.type!=='bellkeeper')
      assert.equal(bellPlan(g),null)
    }
  }
})

test('看最高单手，不累计、不借未付费预览或招募品质，任意阵型刚好 320 可挡钟援',()=>{
  const g=restore(ready)
  const hand={key:'flush',score:{total:320},canDeploy:true}
  assert.deepEqual(bellPlan(g),{route:'flank',score:171,threshold:320})
  assert.equal(bellPlan(g,{...hand,canDeploy:false}).score,171)
  assert.equal(bellPlan(g,{...hand,score:{total:319},captainGrade:4}).route,'flank')
  for (const formation of ['guard','hunt','spread']) {
    g.formation=formation
    assert.equal(bellPlan(g,hand).route,'score')
    assert.equal(bellPlan({...g,preparedScore:321},{...hand,score:{total:12}}).score,321)
  }
})

test('只有护卫阵末手实给铁卫列盾有效，含副令，追加一手、空令与镜像不能冒领',()=>{
  const g=restore(ready),guard=g.allies.find(u=>u.type==='knight')
  const pair={key:'pair',target:'healer',secondary:'knight',canDeploy:true,score:{total:60}}
  assert.equal(bellPlan(g,pair).route,'guard')
  assert.equal(bellPlan(g,{...pair,secondary:null}).route,'flank')
  assert.equal(bellPlan({...g,formation:'hunt'},pair).route,'flank')
  assert.equal(bellPlan({...g,allies:[{...guard,echoUntil:12}]},pair).route,'flank')
  g.combatLedger.orders.push({...pair,emptyGuard:true})
  assert.equal(bellPlan(g).route,'flank')
  g.combatLedger.orders.push(pair)
  assert.equal(bellPlan(g).route,'guard')
  assert.equal(bellPlan(g,{key:'high',canDeploy:true,score:{total:12}}).route,'flank')
  const committed=play({pair:true})
  committed.allies=committed.allies.filter(u=>u.type!=='knight')
  assert.equal(bellPlan(committed).route,'guard')
})

test('种子 42 险境第八波实战，同花改印只封钟援，末手铁卫对子兼顾夜翼，均止钟一次',()=>{
  for (const [choice,route,score,losses] of [
    [{},'flank',288,3],[{prints:1},'flank',312,3],[{prints:2},'score',328,2],[{pair:true},'guard',171,0],
  ]) {
    const g=play(choice)
    assert.equal(g.tacticsReport.wings.length,choice.pair ? 0 : 2)
    const {tacticsReport:t,lifeEvents,enemyForce}=finish(g)
    assert.deepEqual([t.interrupts,t.tolls,enemyForce.summoned],[1,2,2])
    const ids=lifeEvents.filter(e=>e.kind==='bell-summon').map(e=>e.unitId)
    assert.deepEqual(t.bellFlank,{route,score,threshold:320,ids})
    const lost=lifeEvents.filter(e=>e.kind==='loss')
    assert.equal(lost.length,losses)
    assert.equal(lost.filter(e=>ids.includes(e.unitId)).length,route==='flank'?1:0)
    assert.equal(lost.filter(e=>t.wings.includes(e.unitId)).length,choice.pair?0:2)
  }
})

test('容量不足不占侧别，成功才上、下交替。与正面钟援同时机同属性同随机序列',()=>{
  const g=play(),bell=g.enemies.find(u=>u.type==='bellkeeper')
  while (g.enemies.length<MAX_ENEMIES) assert(E.addUnit(g,'raider','enemy'))
  function ring(game,caster) {
    caster.bellTimer=E.STEP
    unitStep(game,caster,E.STEP)
    assert.equal(caster.bellTimer,BELL_INTERVAL)
    return game.enemies.at(-1)
  }
  const {rng,waveSpawned}=g
  ring(g,bell)
  assert.equal(g.lifeEvents.at(-1).kind,'bell-blocked')
  assert.deepEqual([g.rng,g.waveSpawned,g.tacticsReport.bellFlank.ids],[rng,waveSpawned,[]])
  g.enemies.splice(-3)
  const legacy=save(g)
  delete legacy.tacticsReport.bellFlank
  const old=restore(legacy),caster=old.enemies.find(u=>u.id===bell.id)
  assert.equal(bellPlan(old),null)
  for (const y of [WING_RAID.upper,WING_RAID.lower,WING_RAID.upper]) {
    const first=ring(g,bell),second=ring(old,caster)
    assert.equal(first.x,BELL_SUMMON.x)
    assert.equal(first.y,y)
    assert.deepEqual(first,{...second,y})
    assert.equal(g.rng,old.rng)
    assert.equal(g.tacticsReport.bellFlank.ids.at(-1),first.id)
  }
})

test('钟援仅在原拦截宽度内停下交锋，诈阵生效时仍追旗',()=>{
  const g=play(),bell=g.enemies.find(u=>u.type==='bellkeeper')
  bell.bellTimer=E.STEP
  unitStep(g,bell,E.STEP)
  const u=g.enemies.at(-1),a=g.allies[0],{x,y}=u
  Object.assign(a,{x:x-5,y:y+ENDLESS.wingLane+1})
  unitStep(g,u,E.STEP)
  assert(u.x<x)
  assert.equal(u.y,y)
  // The lane is 32 high, but the original 1.35 vertical distance factor
  // puts a raider just outside strike range at exactly 32.
  a.y=y+ENDLESS.wingLane
  const outside=u.x
  unitStep(g,u,E.STEP)
  assert(u.x<outside)
  a.y=y+ENDLESS.wingLane-1
  const pinned=u.x
  u.cooldown=0
  unitStep(g,u,E.STEP)
  assert.equal(u.x,pinned)
  assert.equal(u.attacks,1)
  a.y=y+100
  g.waveTime=E.FEINT.opens
  g.feint={result:'active',target:a.type}
  unitStep(g,u,E.STEP)
  assert(u.y>y)
})

test('钟援进场后快慢重放、读档战报一致，伪造路线与冒用 ID 被拒绝，换波重置',()=>{
  const g=play()
  while (g.phase==='battle' && !g.tacticsReport.bellFlank.ids.length) E.tick(g,.25)
  const mid=save(g),slow=restore(mid)
  assert.equal(slow.phase,'battle')
  const {ids}=mid.tacticsReport.bellFlank
  assert.deepEqual(ids.map(id=>mid.enemies.find(u=>u.id===id).y),[152,348])
  for (const patch of [{ids:ids.slice().reverse()},{ids:[ids[0],ids[0]]},{ids:['ally-54']},
    {score:171},{threshold:1},{route:'score'},{route:'unknown'}]) {
    const bad=structuredClone(mid)
    Object.assign(bad.tacticsReport.bellFlank,patch)
    assert.equal(restore(bad),null)
  }
  const report=finish(g)
  finish(slow,E.STEP)
  assert.deepEqual(save(slow),save(g))
  const shop=restore(save(g))
  assert.deepEqual(shop.lastCombatReport,report)
  assert(E.chooseReward(shop,shop.rewards[0].id))
  assert(E.nextWave(shop))
  assert.equal(shop.tacticsReport.bellFlank,undefined)
  assert.equal(bellPlan(shop).score,0)
})
