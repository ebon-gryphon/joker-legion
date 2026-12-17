// node scripts/measure-flanks.mjs DIR
// Natural decisions as in measure-captain. Only guard advances the campaign.
// Spread/hunt are single-wave counterfactuals from the same final ready state.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as E from '../src/engine.js'
import {playMuster,summarize} from './measure-muster.mjs'

const dir=resolve(process.argv[2] || 'output/flank-review')
mkdirSync(dir,{recursive:true})
const rows=[], runs=[], summary=[]
const policies=['focus','rotate','partners','spreadTraining','specialists']

function outcome(g) {
  const report=g.lastCombatReport
  assert.equal(report.wave,g.wave)
  assert.deepEqual(report.lifeEvents,g.lifeEvents)
  const events=report.lifeEvents.filter(e=>e.wave===g.wave && e.kind==='loss')
  const batBreaches=events.filter(e=>e.unitType==='bat' && e.source==='breach')
  // A fatal escape at zero counts as a breach, but not another point of life.
  const losses=events.reduce((sum,e)=>sum+e.amount,0)
  return {phase:g.phase,won:g.phase!=='lost',life:g.baseHp,losses,seconds:g.waveTime,
    wings:report.tacticsReport.wings,interrupts:report.tacticsReport.interrupts,tolls:report.tacticsReport.tolls,
    deaths:report.totals.deaths,rng:g.rng,batBreaches:batBreaches.length,
    batLosses:batBreaches.reduce((sum,e)=>sum+e.amount,0),batTimes:batBreaches.map(e=>e.at),
    failure:report.lifeEvents.find(e=>e.failed)?.source ?? null,events}
}

function replay(snapshot,formation) {
  const g=E.restoreGame(snapshot)
  assert.equal(g?.phase,'ready')
  assert(E.setFormation(g,formation))
  assert.equal(g.formation,formation)
  assert(!g.tacticsReport.focus)
  assert.equal(g.rng,snapshot.rng)
  assert.deepEqual(g.schedule,snapshot.schedule)
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  return outcome(g)
}

function measure(seed,difficulty,policy) {
  let point
  function onReady(g,n,complete) {
    if(!complete || g.wave<7 || g.wave>11)return
    assert.equal(g.formation,'guard')
    const enemies=g.schedule.map(e=>e.type)
    const bats=enemies.filter(type=>type==='bat').length
    point={seed,difficulty,policy,wave:g.wave,life:g.baseHp,rng:g.rng,
      army:g.allies.map(u=>u.jobId),enemies,bats}
    if(bats<2)return
    const snapshot=E.snapshotGame(g)
    for(const formation of ['spread','hunt'])point[formation]=replay(snapshot,formation)
    assert.deepEqual(E.snapshotGame(g),snapshot)
  }
  function onWave(g,losses) {
    if(!point)return
    assert.equal(g.wave,point.wave)
    point.guard=outcome(g)
    assert.equal(point.guard.losses,losses)
    rows.push(point)
    point=null
  }
  return playMuster(seed,difficulty,policy,onReady,true,{captain:'unlocked',onWave})
}

function metrics(sample,formation) {
  const outcomes=sample.map(row=>row[formation])
  const sum=key=>outcomes.reduce((total,w)=>total+w[key],0)
  return {formation,waves:sample.length,failed:outcomes.filter(w=>!w.won).length,
    lostLife:outcomes.filter(w=>w.losses).length,losses:sum('losses'),deaths:sum('deaths'),
    batWaves:outcomes.filter(w=>w.batBreaches).length,batBreaches:sum('batBreaches'),
    batLosses:sum('batLosses'),meanSeconds:sample.length?Number((sum('seconds')/sample.length).toFixed(2)):null,
    fewerBats:sample.filter(r=>r[formation].batBreaches<r.guard.batBreaches).length,
    moreBats:sample.filter(r=>r[formation].batBreaches>r.guard.batBreaches).length}
}

for(const policy of policies){
  for(const difficulty of ['standard','veteran'])for(let seed=1;seed<=36;seed++){
    runs.push(measure(seed,difficulty,policy))
  }
  console.log(summarize(runs.filter(r=>r.policy===policy)))
}

for(const policy of [...policies,'all']){
  const paired=rows.filter(r=>r.bats>=2 && (policy==='all' || policy===r.policy))
  for(const formation of ['guard','spread','hunt'])summary.push({policy,...metrics(paired,formation)})
}
console.log('All reached waves 7–11',metrics(rows,'guard'))
console.log('Matched waves with at least two bats')
console.table(summary)
writeFileSync(resolve(dir,'flanks.json'),JSON.stringify({summary,runs,rows})+'\n')
