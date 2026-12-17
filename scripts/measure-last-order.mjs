// node scripts/measure-last-order.mjs
// Replay only the 1.12 losses. Rebuild the source files from 1.12 if needed with
// node scripts/measure-market-builds.mjs output/mvp112-core/checks/final 24 37
// node scripts/measure-market-builds.mjs output/mvp112-core/checks/holdout 12 61
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {faceOf} from '../src/gameState.js'
import {REGIMENTS} from '../src/orders.js'
import {PERFORMERS} from '../src/performers.js'
import {replayMarket112 as run} from './measure-market-builds.mjs'

const source='output/mvp112-core/checks'
let losses
function baseline(){
  if(!losses){
    const rows=['final','holdout'].flatMap(key=>JSON.parse(readFileSync(source+'/'+key+'/results.json','utf8')).rows)
    assert.equal(rows.length,648)
    losses=rows.filter(r=>r.phase==='lost')
    assert.equal(losses.length,29)
  }
  return losses
}

// Every last hand in this cohort went to one trainee. Use the original
// rotation to determine who, then keep that exact placement across forks.
function trial(snapshot,assign,target){
  const g=E.restoreGame(snapshot)
  assert(g)
  if(target && !E.setOrderTarget(g,target))return null
  const p=E.previewHand(g)
  assert(p.canDeploy)
  if(target)assert.equal(p.target,target)
  assert(E.deploy(g))
  const id=g.pendingRecruit.unit.id
  assign(g)
  const o=g.combatLedger.orders.at(-1)
  assert.equal(o.recruitment.status,'training')
  assert.equal(o.target,p.target)
  const placement={id,action:'training',target:o.recruitment.recipientId}
  const fixed={placement,recruitment:o.recruitment,key:o.key,score:o.score,cost:o.cost,
    scoring:o.scoreTrace.scoringCards.map(faceOf),energy:g.energy,gold:g.gold,crystals:g.crystals}
  const recipients=g.allies.filter(u=>u.type===o.target).map(u=>u.id)
  assert(E.beginBattle(g))
  fixed.battleRng=g.rng
  while(g.phase==='battle')E.tick(g,.25)
  const r=g.lastCombatReport
  const failure=r.lifeEvents.find(e=>e.failed)
  assert.equal(Boolean(failure),g.phase==='lost')
  return {fixed,failure:failure?.source ?? null,target:o.target,recipients,phase:g.phase,life:g.baseHp,seconds:g.waveTime,
    deaths:r.totals.deaths,losses:r.lifeEvents.filter(e=>e.kind==='loss').reduce((n,e)=>n+e.amount,0),rng:g.rng}
}

export function lastOrderCheckpoint(seed,doctrine,strategy,sourceRows){
  // The standalone UI check does not require any previous output files.
  const row=sourceRows ? sourceRows.find(r=>r.seed===seed && r.doctrine===doctrine && r.strategy===strategy)
    : run(PERFORMERS.find(p=>p.doctrine===doctrine),seed,strategy)
  assert(row?.phase==='lost','Expected a recorded veteran loss from 1.12')
  const {actor,wave}=row
  let checkpoint
  const control=run(PERFORMERS.find(p=>p.doctrine===doctrine),seed,strategy,(g,assign)=>{
    if(g.wave!==wave)return
    const snapshot=E.snapshotGame(g)
    const {fixed,...base}=trial(snapshot,assign)
    const alternatives=[]
    for(const target of Object.keys(REGIMENTS)){
      if(target===base.target)continue
      const fork=trial(snapshot,assign,target)
      if(!fork)continue
      const {fixed:other,...result}=fork
      assert.deepEqual(other,fixed)
      alternatives.push(result)
    }
    const {placement,...hand}=fixed
    checkpoint={snapshot,actor,seed,doctrine,strategy,wave,target:base.target,assign:[placement],hand,base,alternatives}
  })
  assert.deepEqual(JSON.parse(JSON.stringify(control)),JSON.parse(JSON.stringify(row)))
  const {base}=checkpoint
  for(const key of ['phase','life','seconds','rng'])assert.equal(base[key],row[key])
  for(const key of ['deaths','losses'])assert.equal(base[key],row.waves.at(-1)[key])
  return checkpoint
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const rows=baseline().map(({seed,doctrine,strategy})=>{
    const {snapshot,...row}=lastOrderCheckpoint(seed,doctrine,strategy,baseline())
    return row
  })
  const trials=rows.flatMap(r=>r.alternatives)
  const summary={losses:rows.length,withoutAlternative:rows.filter(r=>!r.alternatives.length).length,
    alternatives:trials.length,wins:trials.filter(t=>t.phase==='won').length,
    rescuedRuns:rows.filter(r=>r.alternatives.some(t=>t.phase==='won')).length}
  const dir='output/mvp113-core/checks'
  mkdirSync(dir,{recursive:true})
  writeFileSync(dir+'/last-order.json',JSON.stringify({source,summary,rows},null,2)+'\n')
  console.log(summary)
  console.table(rows.flatMap(r=>r.alternatives.filter(t=>t.phase==='won').map(t=>({
    actor:r.actor,seed:r.seed,strategy:r.strategy,wave:r.wave,from:r.target,to:t.target,
    seconds:+t.seconds.toFixed(2),life:t.life,
  }))))
}
