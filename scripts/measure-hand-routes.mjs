// node scripts/measure-hand-routes.mjs OUTPUT_DIR
// Original playMuster advances untouched. Only the separate copies of an earned
// checkpoint try each public option, with the same first soldier trained every time.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as E from '../src/engine.js'
import {handRoutes,pickHandRoute,heldPair} from '../src/handRoutes.js'
import {wingThreat,wingResult} from '../src/wingRaid.js'
import {guardLine} from '../src/tactics.js'
import {fieldCaptain} from '../src/captainOrders.js'
import {playMuster} from './measure-muster.mjs'

const dir=resolve(process.argv[2] || 'output/hand-routes')
mkdirSync(dir,{recursive:true})
const final=[],held=[],runs=[]
const counts={finalPoints:0,twoHandPoints:0,withHold:0,sameOrders:0,unaffordableSecondScore:0}
const face=c=>c.suit+c.rank

function play(g,route,reserved){
  const rng=g.rng
  if(reserved){
    // Play the specific pair promised at the first decision, even if new
    // draws offer a higher pair. Never choose the first hand using that draw.
    for(const card of reserved)assert(E.selectCard(g,card.id))
    assert(E.setOrderTarget(g,'knight'))
  }else assert(pickHandRoute(g,route))
  assert.equal(g.rng,rng)
  const p=E.previewHand(g)
  assert(p.canDeploy)
  assert.equal(p.target,reserved?'knight':route.target)
  assert.equal(p.key,reserved?'pair':route.plan.key)
  const ids=g.selected.slice()
  const trainer=g.allies[0].id
  assert(E.deploy(g))
  assert(g.pendingRecruit)
  while(g.pendingRecruit)assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',trainer))
  assert.equal(g.lastDeploy.score,p.score.total)
  return {choice:reserved?'heldPair':route.id,ids,cards:p.scoreTrace.scoringCards.map(face),
    key:p.key,score:p.score.total,target:p.target,trainer,cost:p.cost,energy:g.energy,rng:g.rng}
}

function prepare(snapshot,route,second){
  const g=E.restoreGame(snapshot)
  assert.equal(g.phase,'ready')
  const mark=second==='hold' && {cards:route.hold,first:route.ids,at:g.stats.deploys,wave:g.wave}
  const hands=[play(g,route)]
  if(mark){
    assert.deepEqual(heldPair(g,mark),{ids:mark.cards.map(c=>c.id),ready:true})
    hands.push(play(g,null,mark.cards))
  }
  if(second==='score'){
    const next=handRoutes(g).find(r=>r.id==='score')
    if(!next)return null
    hands.push(play(g,next))
  }
  assert.equal(g.handsLeft,0)
  return {g,hands}
}

function fight({g,hands}){
  assert(E.beginBattle(g))
  const start={life:g.baseHp,rng:g.rng,gold:g.gold,energy:g.energy}
  while(g.phase==='battle')E.tick(g,.25)
  const r=g.lastCombatReport
  assert.equal(r.wave,g.wave)
  return {hands,start,phase:g.phase,life:g.baseHp,seconds:+g.waveTime.toFixed(2),deaths:r.totals.deaths,
    kills:r.totals.kills,rng:g.rng,wings:wingResult(r),march:r.tacticsReport.march?.suit??null,
    guardLine:r.tacticsReport.guardLine??null,losses:r.lifeEvents.filter(e=>e.kind==='loss').map(e=>e.source)}
}

function measure(seed,difficulty,policy){
  return playMuster(seed,difficulty,policy,(g,n,done)=>{
    if(done || g.wave<6 || g.wave>12 || g.allies.length!==E.FIELD_LIMIT ||
       (n!==2 && n!==1) || n+g.handsLeft!==3)return
    const isLast=n===2
    if(isLast)counts.finalPoints++
    else counts.twoHandPoints++
    const save=E.snapshotGame(g)
    const routes=handRoutes(g)
    const top=routes.find(r=>r.id==='score')
    const row={seed,difficulty,policy,wave:g.wave,n,hand:g.hand.map(face),army:g.allies.map(u=>u.type),
      life:g.baseHp,rng:g.rng,energy:g.energy,captain:fieldCaptain(g)?.type,
      wings:wingThreat(g.wave,g.schedule,g.difficulty),line:guardLine(g.allies,g.combatLedger.orders)}
    if(isLast){
      const options=routes.filter(r=>r.id==='guard' || r.id==='march')
      if(options.length){
        row.score=fight(prepare(save,top))
        for(const r of options)row[r.id]=fight(prepare(save,r))
        final.push(row)
      }
    }else{
      const hold=routes.find(r=>r.hold?.length===2)
      if(hold){
        counts.withHold++
        const keep=prepare(save,hold,'hold'), greedy=prepare(save,top,'score')
        const actions=x=>x.hands.map(h=>[h.ids,h.target])
        if(!greedy)counts.unaffordableSecondScore++
        else if(JSON.stringify(actions(keep))===JSON.stringify(actions(greedy)))counts.sameOrders++
        else{
          row.leave=hold.hold.map(face)
          row.hold=fight(keep)
          row.score=fight(greedy)
          held.push(row)
        }
      }
    }
    assert.deepEqual(E.snapshotGame(g),save)
  },true,{captain:'unlocked'})
}

for(const policy of ['focus','rotate','partners','spreadTraining','specialists']){
  for(const difficulty of ['standard','veteran'])for(let seed=1;seed<=36;seed++){
    runs.push(measure(seed,difficulty,policy))
  }
  console.log(policy,runs.length,final.length,held.length)
}

// Keep wins, life, deaths and speed separate. A loss at zero may have the
// same remaining life as a legal clear. Time is only compared on two clears.
function compare(rows,key,vs='score'){
  const all=rows.filter(r=>r[key] && r[vs])
  const both=all.filter(r=>r[key].phase!=='lost' && r[vs].phase!=='lost')
  const count=(where,predicate)=>where.filter(r=>predicate(r[key],r[vs])).length
  return {
    pairs:all.length,
    rescued:count(all,(x,y)=>x.phase!=='lost' && y.phase==='lost'),
    sacrificed:count(all,(x,y)=>x.phase==='lost' && y.phase!=='lost'),
    bothCleared:both.length,
    moreLife:count(both,(x,y)=>x.life>y.life),lessLife:count(both,(x,y)=>x.life<y.life),
    fewerDeaths:count(both,(x,y)=>x.deaths<y.deaths),moreDeaths:count(both,(x,y)=>x.deaths>y.deaths),
    faster4s:count(both,(x,y)=>y.seconds-x.seconds>=4),slower4s:count(both,(x,y)=>x.seconds-y.seconds>=4),
  }
}
const summary={
  guard:compare(final,'guard'),guardWings:compare(final.filter(r=>r.wings),'guard'),
  guardNoWings:compare(final.filter(r=>!r.wings),'guard'),
  march:compare(final,'march'),guardVsMarch:compare(final,'guard','march'),
  hold:compare(held,'hold'),holdWings:compare(held.filter(r=>r.wings),'hold'),
  holdNoWings:compare(held.filter(r=>!r.wings),'hold'),
}
assert.equal(counts.withHold,held.length+counts.sameOrders+counts.unaffordableSecondScore)
console.log(counts)
console.table(summary)
writeFileSync(resolve(dir,'hand-routes.json'),JSON.stringify({counts,summary,runs,final,held})+'\n')
