// node scripts/lure-sweep.mjs [output.json]
// Run unchanged against either version. Cast only via the public engine API.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import * as E from '../src/engine.js'
import { lureRoute } from './lure-route.mjs'

const file=resolve(process.argv[2] ?? 'output/lure-sweep/results.json')
const rows=[]
const difficulties=['standard','veteran']
const round=n=>Number(n.toFixed(3))
function replay({snapshot,enemyId},cast) {
  const g=E.restoreGame(snapshot)
  assert(g && !g.trickUsed)
  if (cast) assert(E.useTrick(g,enemyId))
  assert.equal(g.rng,snapshot.rng)
  const toX=g.enemies.find(u=>u.id===enemyId).lure?.toX
  while (g.phase==='battle') E.tick(g,.25)
  const events=g.lastCombatReport.lifeEvents
  const breaches=events.filter(e=>e.kind==='loss' && e.source==='breach')
  const kill=events.find(e=>e.kind==='bell-kill' && e.unitId===enemyId)
  return {toX,escaped:breaches.some(e=>e.unitId===enemyId),breaches:breaches.length,
    bellKill:kill && round(kill.at),lifeLost:events.filter(e=>e.kind==='loss').reduce((s,e)=>s+e.amount,0),
    seconds:round(g.waveTime),phase:g.phase,life:g.baseHp,rng:g.rng}
}

for (const difficulty of difficulties) for (let seed=37;seed<=60;seed++) {
  for (const point of lureRoute(seed,difficulty)) {
    const {snapshot:g,enemyId,frontId}=point
    const enemy=g.enemies.find(u=>u.id===enemyId)
    rows.push({difficulty,seed,wave:g.wave,at:round(g.waveTime),enemyId,frontId,type:enemy.type,
      fromX:enemy.x,frontX:g.allies.find(u=>u.id===frontId).x,
      control:replay(point,false),cast:replay(point,true)})
  }
}
const summary=[]
for (const difficulty of [...difficulties,'all']) for (const arm of ['control','cast']) {
  const group=rows.filter(r=>difficulty==='all' || r.difficulty===difficulty).map(r=>r[arm])
  const sum=key=>group.reduce((n,r)=>n+r[key],0)
  summary.push({difficulty,arm,waves:group.length,targetBreaches:sum('escaped'),allBreaches:sum('breaches'),
    lifeLost:sum('lifeLost'),meanSeconds:group.length ? round(sum('seconds')/group.length) : null})
}
console.table(summary)
mkdirSync(dirname(file),{recursive:true})
writeFileSync(file,JSON.stringify({summary,rows},null,2)+'\n')
