// node scripts/court-route.mjs
// Reach the shop through ordinary play. Never insert cards or a joker.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {faceOf} from '../src/gameState.js'
import {playMuster} from './measure-muster.mjs'

export const courtCases={
  38:{wave:4,doctrine:'iron',reward:'fusion-code',scoring:['♦Q','♥Q'],extra:['♠J'],recipient:'ally-54',
    base:[136,1101],upgraded:[164,1265]},
  44:{wave:10,doctrine:'scarlet',reward:'next-discards',scoring:['♣Q','♠Q'],extra:['♥K','♦J','♥7'],recipient:'ally-59',
    base:[194,1277],upgraded:[212,1383]},
  52:{wave:6,doctrine:'iron',reward:'army-health',scoring:['♠K'],extra:['♦Q','♠J'],recipient:'ally-54',
    base:[115,1051],upgraded:[133,1165]},
}

export function courtCheckpoint(seed=38){
  const {wave,doctrine,reward}=courtCases[seed]
  let snapshot
  playMuster(seed,'veteran','specialists',g=>g.wave<=wave,false,{doctrine,onWave(g){
    if(g.wave===wave)snapshot=E.snapshotGame(g)
  }})
  assert.equal(snapshot?.phase,'shop')
  assert.equal(snapshot.rewardChosen,false)
  assert.equal(snapshot.rewards[0].id,reward)
  assert(snapshot.shop.includes('royal-command'))
  assert(!snapshot.jokers.some(j=>j.id==='royal-command'))
  return snapshot
}

export function courtOpening(snapshot,buy=true){
  const g=E.restoreGame(snapshot)
  assert(g && E.chooseReward(g,courtCases[g.seed].reward))
  const {rng,crystals,gold}=g
  if(buy)assert(E.buyJoker(g,'royal-command'))
  assert.deepEqual([g.rng,g.crystals,g.gold],[rng,crystals-(buy?10:0),gold])
  assert(E.nextWave(g))
  assert.equal(g.allies.length,E.FIELD_LIMIT)
  return g
}

export function courtTraining(g){
  const {recipientId,xpGain,level,grade,status}=g.combatLedger.orders[0].recruitment
  assert.equal(status,'training')
  const unit=g.allies.find(u=>u.id===recipientId)
  return {recipientId,xpGain,level,grade,xp:unit.trainingXp,attack:unit.atk,hp:unit.maxHp,
    shields:g.allies.filter(u=>u.type==='knight').map(u=>u.shield),energy:g.energy,rng:g.rng}
}

export function courtReport(g){
  assert.equal(g.phase,'shop')
  const {orders,totals,lifeEvents,tacticsReport}=g.lastCombatReport
  assert.equal(orders.length,1)
  const {key,target,score,cost,energyLeft,scoreTrace,recruitment}=orders[0]
  return {wave:g.wave,life:g.baseHp,seconds:g.waveTime,rng:g.rng,totals,lifeEvents,tacticsReport,
    key,target,score,cost,energyLeft,shield:scoreTrace.order.bonus.shield,recruitment,
    scoring:scoreTrace.scoringCards.map(faceOf),extra:scoreTrace.nonScoringCards.map(faceOf)}
}

export function courtTrial(seed=38,route='royal',snapshot=courtCheckpoint(seed),selection){
  const {scoring,extra,recipient,base,upgraded}=courtCases[seed]
  assert(['skip','score','royal','five'].includes(route))
  const g=courtOpening(snapshot,route!=='skip')
  const hand=g.hand.map(faceOf)
  const faces=selection ?? scoring.concat(route==='score'?[]:route==='five'?extra:extra.slice(0,3-scoring.length))
  const royal=route==='royal' || route==='five',five=route==='five'
  const expected=seed===52
    ? {key:'high',score:15,cost:2,grade:0,level:royal?3:1,xp:royal?12:3,energy:14}
    : {key:'pair',score:60,cost:3,grade:1,level:royal?3:1,xp:royal?10:4,shield:five?35:28,
        energy:seed===44 && route==='score'?14:13}
  assert.equal(faces.length,five?5:route==='score'?scoring.length:3)
  for(const f of faces)assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===f).id))
  assert(E.setOrderTarget(g,'knight'))
  const p=E.previewHand(g)
  assert.deepEqual([p.key,p.score.total,p.cost,p.royalOrder,p.trainingXp,p.bonus.shield],
    [expected.key,expected.score,expected.cost,royal,expected.xp,expected.shield])
  assert(E.deploy(g))
  assert.equal(g.pendingRecruit.unit.level,expected.level)
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',recipient))
  const training=courtTraining(g)
  assert.deepEqual([training.recipientId,training.xpGain,training.level,training.grade,training.energy],
    [recipient,expected.xp,expected.level,expected.grade,expected.energy])
  assert.deepEqual([training.attack,training.hp],royal?upgraded:base)
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  const report=courtReport(g)
  assert.deepEqual([...report.scoring].sort(),[...scoring].sort())
  assert.equal(report.extra.length,faces.length-scoring.length)
  assert.equal(report.shield,expected.shield)
  assert.equal(report.totals.deaths,seed===38 && !royal?1:0)
  if(seed===52){
    assert.equal(report.life,royal?8:7)
    assert.deepEqual(report.lifeEvents.filter(e=>e.kind==='loss').map(e=>[e.source,e.summonedBy,e.amount]),
      royal?[]:[['breach','bellkeeper',1]])
    assert.equal(report.lifeEvents.filter(e=>e.kind==='bell-kill').length,royal?2:1)
  }
  assert.deepEqual(courtReport(E.restoreGame(E.snapshotGame(g))),report)
  return {seed,route,hand,faces,training,report}
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const dir=new URL('../output/mvp112-core/court/',import.meta.url)
  const results=[]
  for(const seed of [38,44,52]){
    const checkpoint=courtCheckpoint(seed)
    const routes=['skip','score','royal']
    if(seed===44)routes.push('five')
    const rows=routes.map(route=>courtTrial(seed,route,checkpoint))
    for(const row of rows){
      assert.deepEqual(row.hand,rows[0].hand)
      assert.equal(row.training.rng,rows[0].training.rng)
      // A purchased unique joker leaves the next shelf's shuffle pool. Seed 52
      // also changes combat (one more kill), so only compare the pre-fight RNG.
      if(row.route!=='skip' && seed!==52)assert.equal(row.report.rng,rows[1].report.rng)
      console.log(seed,row.route,row.faces.join(' '),row.training.xpGain,row.report.shield??0,row.report.totals.deaths,
        row.report.seconds.toFixed(2),row.report.life,row.report.rng)
    }
    results.push(...rows)
  }
  await mkdir(dir,{recursive:true})
  await writeFile(new URL('engine.json',dir),JSON.stringify(results,null,2)+'\n')
}
