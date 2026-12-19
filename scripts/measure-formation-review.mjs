// Replay the same roster advice policy through two fixed sets of openings.
// Usage: node scripts/measure-formation-review.mjs [folder] [prior runs.json ...]
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {PERFORMERS} from '../src/performers.js'
import {campaign} from './measure-signature-builds.mjs'

const [out='output/mvp118/formation',...baselines]=process.argv.slice(2)
const previous=baselines.flatMap(path=>JSON.parse(readFileSync(path,'utf8'))).filter(r=>r.name==='formation')
const runs=[]
const keys=rows=>rows.map(r=>r.id+'-'+r.seed).sort()
function describe(rows){
  const count=f=>rows.filter(f).length
  const sum=k=>rows.reduce((n,r)=>n+r[k],0)
  const lineups=Object.groupBy(rows,r=>r.waves.at(-1).army.map(([job])=>job).sort().join(','))
  const byActor=Object.fromEntries(PERFORMERS.map(({id})=>[id,count(r=>r.id===id && r.used)]))
  const wins=rows.filter(r=>r.won)
  return {runs:rows.length,wins:wins.length,primary:count(r=>r.primary),both:count(r=>r.both),
    compositions:Object.keys(lineups).length,mostCommon:Math.max(...Object.values(lineups).map(a=>a.length)),
    activated:count(r=>r.used),effective:count(r=>r.effective),byActor,deaths:sum('deaths'),losses:sum('losses'),
    meanWinSeconds:wins.length?Number((wins.reduce((s,r)=>s+r.seconds,0)/wins.length).toFixed(2)):null}
}
function review(rows){
  if(!previous.length)return {current:describe(rows)}
  const sample=new Set(keys(rows))
  const prior=previous.filter(r=>sample.has(r.id+'-'+r.seed))
  assert.deepEqual(keys(prior),keys(rows),'supply one prior formation run per opening for a paired comparison')
  return {prior:describe(prior),current:describe(rows)}
}
const report={}
for(const start of [73,109]){
  const group=[]
  for(const {id} of PERFORMERS)
    for(let seed=start;seed<start+12;seed++)group.push(campaign(id,seed,'formation'))
  runs.push(...group)
  report[start+'–'+(start+11)]=review(group)
}
report.combined=review(runs)
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'runs.json'),JSON.stringify(runs)+'\n')
writeFileSync(join(out,'comparison.json'),JSON.stringify(report,null,2)+'\n')
console.log(report)
