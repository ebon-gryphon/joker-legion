// node scripts/compare-flanks.mjs BEFORE_DIR AFTER_DIR [CSV]
// Use the same measure-flanks.mjs on both trees. A changed fight can change
// later rewards and hands, so only pair checkpoints before the first split.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {wingThreat} from '../src/wingRaid.js'

const [before,after]=process.argv.slice(2,4).map(dir=>JSON.parse(readFileSync(join(dir,'flanks.json'),'utf8')))
const key=r=>[r.seed,r.difficulty,r.policy].join('/')
const prior=new Map(before.runs.map(r=>[key(r),r]))
const earlier=new Map(before.rows.map(r=>[key(r)+'/'+r.wave,r]))
const field=(r)=>wingThreat(r.wave,r.enemies.map(type=>({type})),r.difficulty)
const seen=new Set()
const eligible=new Set(after.rows.filter(field).map(key))
const lines=[['seed','difficulty','policy','wave','bats','lifeStart','rngStart','covered','oldLoss','newLoss',
  'wingBreaches','guardDeaths','huntDeaths','spreadDeaths','oldSeconds','guardSeconds','huntSeconds','spreadSeconds','sameStart']]
const seconds=w=>w.seconds.toFixed(2)
for(const row of after.rows){
  const old=earlier.get(key(row)+'/'+row.wave)
  if(!seen.has(key(row))){
    assert(old)
    for(const k of ['life','rng','enemies','army','hunt','spread'])assert.deepEqual(row[k],old[k])
    if(!field(row))assert.deepEqual(row.guard,old.guard)
  }
  if(!field(row))continue
  const {guard,hunt,spread}=row
  assert([0,2].includes(guard.wings.length))
  lines.push([row.seed,row.difficulty,row.policy,row.wave,row.bats,row.life,row.rng,
    guard.wings.length===0,old?.guard.losses??'',guard.losses,guard.batBreaches,guard.deaths,hunt.deaths,
    spread.deaths,old?seconds(old.guard):'',seconds(guard),seconds(hunt),seconds(spread),!seen.has(key(row))])
  if(guard.wings.length)seen.add(key(row))
}
assert.equal(prior.size,after.runs.length)
const unaffected=after.runs.filter(r=>!eligible.has(key(r)))
for(const r of unaffected)assert.deepEqual(r,prior.get(key(r)))
for(const sample of [before,after]){
  const wins=sample.runs.filter(r=>r.phase==='won')
  const rows=sample.rows.filter(field)
  const raids=rows.filter(r=>r.guard.wings?.length)
  console.log({games:sample.runs.length,wins:wins.length,noLoss:wins.filter(r=>!r.losses).length,
    eligible:rows.length,raids:raids.length,
    batBreaches:rows.reduce((s,r)=>s+r.guard.batBreaches,0),
    batLifeLost:rows.reduce((s,r)=>s+r.guard.batLosses,0),
    guardSeconds:(rows.reduce((s,r)=>s+r.guard.seconds,0)/rows.length).toFixed(2)})
}
console.log({unchanged:unaffected.length,firstRaids:seen.size,changedOutcomes:after.runs.filter(r=>r.phase!==prior.get(key(r)).phase).length})
writeFileSync(process.argv[4] || 'docs/balance/wings-mvp15.csv',lines.map(row=>row.join(',')).join('\n')+'\n')
