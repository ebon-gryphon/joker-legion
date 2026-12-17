// LEGION_112_ROOT=<unpacked output/mvp113-core/checks/replay112.tar.gz> \
//   node scripts/measure-hunt-options.mjs [seed count] [first seed] [out]
// node scripts/measure-hunt-options.mjs --combine <out> <range1> <range2> ...
// Replay a normal veteran run. Test just one wave at a time. The same
// opening, two hands, training recipient and hunter formation are used in
// every branch. Report the four cases separately: 1.12 / current × default /
// designated. A focus change also affects normal attacks and interception.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as current from '../src/engine.js'
import {PERFORMERS} from '../src/performers.js'
import {canFocus,huntOptions} from '../src/tactics.js'
import {faceOf,owns} from '../src/gameState.js'
import {escortRoutes} from '../src/handRoutes.js'

const combine=process.argv[2]==='--combine'
const dir=resolve((combine?process.argv[3]:process.argv[4]) || 'output/mvp114-core/hunt')
let prior
mkdirSync(dir,{recursive:true})
const save=(name,data)=>writeFileSync(resolve(dir,name+'.json'),JSON.stringify(data,null,name==='cases'?0:2)+'\n')
const item='last-laugh'
const rows=[],excluded={},runs=[]
const skip=k=>{excluded[k]=(excluded[k] || 0)+1}

function play(E,g,ids,target,receiver){
  for(const id of [...g.selected])assert(E.selectCard(g,id))
  for(const id of ids)assert(E.selectCard(g,id))
  assert(E.setOrderTarget(g,target))
  const p=E.previewHand(g)
  assert(p.canDeploy && p.target===target)
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',receiver))
  const o=g.combatLedger.orders.at(-1)
  assert.equal(o.recruitment.recipientId,receiver)
  return {cards:p.scoreTrace.selectedCards.map(faceOf),score:o.score,cost:o.cost,target,
    key:o.key,xp:o.recruitment.xpGain,grade:o.recruitment.grade}
}

// Keep the game's scoring suggestion, adding black cards via Compare.
// Do not inspect the draw pile. Choose a follow-up only after the first
// hand resolves. Keep the first soldier as trainee throughout.
function plan(g){
  const routes=escortRoutes(g)
  const opening=routes.find(r=>r.id==='blast') ||
    routes.find(r=>current.previewHand(g,r.ids).scoreTrace.items.some(i=>i.id===item && i.eligible))
  if(!opening)return skip('noBlackOffer')
  const types=[...new Set(g.allies.map(u=>u.type))]
  const size=t=>g.allies.filter(u=>u.type===t).length
  const main=types.sort((a,b)=>size(b)-size(a))[0]
  const other=['ranger','mage','knight','healer'].find(t=>types.includes(t) && t!==main)
  if(!other)return skip('oneRegiment')
  const receiver=g.allies[0].id
  const first=play(current,g,opening.ids,main,receiver)
  const pairs=[]
  for(const [i,c] of g.hand.entries())for(const d of g.hand.slice(i+1)){
    if(c.rank!==d.rank)continue
    const ids=[c.id,d.id],p=current.previewHand(g,ids)
    if(p.canDeploy && p.key==='pair')pairs.push({ids,score:p.score.total})
  }
  const follow=pairs.sort((a,b)=>b.score-a.score)[0]?.ids || current.recommendHand(g)
  if(!follow?.length)return skip('noFollowup')
  const second=play(current,g,follow,other,receiver)
  return {opening:opening.ids,main,other,receiver,follow,hands:[first,second]}
}

function fight(E,snapshot,focus){
  const g=E.restoreGame(snapshot)
  assert(g)
  if(focus)assert(E.setHuntPriority(g,focus))
  assert(E.beginBattle(g))
  // The new link's notification advances the UI ID counter. Keep the
  // actual IDs for within-version comparisons, match waves by spawn order.
  const enemyIds=g.enemies.map(e=>e.id)
  const fixed={rng:g.rng,life:g.baseHp,gold:g.gold,crystals:g.crystals,energy:g.energy,
    formation:g.formation,army:g.allies.map(u=>[u.id,u.type,u.level,u.trainingXp,u.hp,u.maxHp,u.shield,u.atk,u.heal,u.period,u.x,u.y]),
    enemies:g.enemies.map(u=>[u.type,u.hp,u.shield,u.atk,u.period,u.x,u.y])}
  while(g.phase==='battle')E.tick(g,.25)
  const report=g.lastCombatReport
  const events=report.itemEvents.filter(e=>e.id===item)
  const link=events.find(e=>e.linkedOrderId && e.phase==='ready')
  assert.equal(!!link,E===current)
  assert(!report.itemEvents.some(e=>e.id==='blood-pact' && e.linkedOrderId))
  const hits=events.filter(e=>link && e.phase==='battle' && e.orderId===link.orderId)
  assert(hits.length<=1)
  const e=hits[0],matched=report.tacticsReport.focus
  const p={enemyIds,phase:g.phase,life:g.baseHp,deaths:report.totals.deaths,seconds:+g.waveTime.toFixed(4),rng:g.rng,
    losses:report.lifeEvents.filter(e=>e.kind==='loss').reduce((s,e)=>s+e.amount,0),
    failure:report.lifeEvents.find(e=>e.failed)?.source || null,
    directHits:matched?.strikes || 0,interceptions:matched?.intercept?.diverted || 0,
    redirects:matched?.redirected || 0,
    ambush:e?{at:e.at,reason:e.reason,target:e.targetIds[0] || null,damage:e.effects.damage,absorbed:e.effects.shieldDamage}:null}
  return {fixed,p}
}

function examine(actor,seed,start){
  if(!owns(start,item) || start.handsLeft<2)return
  if(!start.allies.some(canFocus))return skip('noFocusUnit')
  const options=huntOptions(start.schedule)
  if(!options.length)return skip('noTarget')
  const snap=prior.snapshotGame(start)
  const a=prior.restoreGame(snap),b=current.restoreGame(snap)
  assert(a && b)
  const route=plan(b)
  if(!route)return
  const {opening,main,other,receiver,follow,hands}=route
  assert.deepEqual(play(prior,a,opening,main,receiver),hands[0])
  assert.deepEqual(play(prior,a,follow,other,receiver),hands[1])
  assert(prior.setFormation(a,'hunt') && current.setFormation(b,'hunt'))
  const old=prior.snapshotGame(a),now=current.snapshotGame(b)
  assert(!old.tacticsReport.focus && !now.tacticsReport.focus)
  const results={}
  let fixed
  for(const focus of [null,...options]){
    const x=fight(prior,old,focus),y=fight(current,now,focus)
    fixed??=x.fixed
    assert.deepEqual(x.fixed,fixed)
    assert.deepEqual(y.fixed,fixed)
    if(focus){
      assert.deepEqual(x.p.enemyIds,results.auto.prior.enemyIds)
      assert.deepEqual(y.p.enemyIds,results.auto.current.enemyIds)
    }
    results[focus || 'auto']={prior:x.p,current:y.p}
  }
  rows.push({actor:actor.name,doctrine:actor.doctrine,seed,wave:start.wave,receiver,hands,fixed,results})
}

function summarize(pairs){
  const n=test=>pairs.filter(([a,b])=>test(a,b)).length
  return {n:pairs.length,saved:n((a,b)=>a.phase==='lost' && b.phase!=='lost'),
    reversed:n((a,b)=>a.phase!=='lost' && b.phase==='lost'),
    deathsDown:n((a,b)=>a.deaths>b.deaths),deathsUp:n((a,b)=>a.deaths<b.deaths),
    lossesDown:n((a,b)=>a.losses>b.losses),lossesUp:n((a,b)=>a.losses<b.losses),
    faster:n((a,b)=>a.phase!=='lost' && b.phase!=='lost' && a.seconds>b.seconds+.5),
    slower:n((a,b)=>a.phase!=='lost' && b.phase!=='lost' && a.seconds+.5<b.seconds),
    realHits:n((a,b)=>b.ambush?.damage>0),targetChanged:n((a,b)=>a.ambush && b.ambush && a.ambush.target!==b.ambush.target)}
}
function analyze(group){
  const targets={}
  for(const focus of [...new Set(group.flatMap(row=>Object.keys(row.results)))]){
    const offered=group.filter(r=>r.results[focus]).map(r=>r.results)
    targets[focus]={sameFocus:summarize(offered.map(r=>[r[focus].prior,r[focus].current]))}
    if(focus!=='auto'){
      targets[focus].prior=summarize(offered.map(r=>[r.auto.prior,r[focus].prior]))
      targets[focus].current=summarize(offered.map(r=>[r.auto.current,r[focus].current]))
    }
  }
  return {waves:group.length,seeds:new Set(group.map(x=>x.seed)).size,
    campaigns:new Set(group.map(x=>x.doctrine+'/'+x.seed)).size,targets}
}
if(combine){
  assert(process.argv.length>=6,'Provide at least two sets to combine')
  const read=file=>JSON.parse(readFileSync(file,'utf8'))
  for(const input of process.argv.slice(4)){
    assert.notEqual(resolve(input),dir)
    const part=read(resolve(input,'cases.json')),record=read(resolve(input,'summary.json'))
    runs.push(...part.runs)
    rows.push(...part.rows)
    for(const [reason,n] of Object.entries(record.excluded))excluded[reason]=(excluded[reason]||0)+n
  }
}else{
  const root=process.env.LEGION_112_ROOT
  assert(root,'Provide LEGION_112_ROOT pointing at the archived 1.12 rules')
  const get=file=>import(pathToFileURL(resolve(root,file)))
  prior=await get('src/engine.js')
  const {run}=await get('scripts/measure-market-builds.mjs')
  assert.notEqual(prior.deploy,current.deploy)
  const count=Number(process.argv[2] || 60),first=Number(process.argv[3] || 37)
  assert([count,first].every(v=>Number.isSafeInteger(v) && v>0))
  for(const actor of PERFORMERS){
    for(let seed=first;seed<first+count;seed++){
      const start=rows.length
      const r=run(actor,seed,'first',null,g=>examine(actor,seed,g))
      runs.push({actor:actor.name,seed,hasItem:r.waves.some(w=>w.escort?.some(e=>e.id===item)),cases:rows.length-start})
    }
    console.log(actor.name,rows.length,'cumulative wave starts')
  }
}
const seeds=new Set(runs.map(r=>r.seed))
const first=Math.min(...seeds),count=seeds.size
assert.equal(Math.max(...seeds)-first+1,count,'Non-contiguous seed ranges')
assert.equal(runs.length,PERFORMERS.length*count)
assert.equal(new Set(runs.map(r=>r.actor+'/'+r.seed)).size,runs.length,'Duplicate campaign')
assert.equal(runs.reduce((n,r)=>n+r.cases,0),rows.length)
const groupBy=key=>Object.fromEntries([...new Set(rows.map(r=>r[key]))].map(k=>[k,analyze(rows.filter(r=>r[key]===k))]))
const summary={first,count,runs:runs.length,withItem:runs.filter(r=>r.hasItem).length,excluded,
  all:analyze(rows),except64:analyze(rows.filter(r=>r.seed!==64)),fresh:analyze(rows.filter(r=>r.seed>72)),byRole:groupBy('actor'),byWave:groupBy('wave')}
const examples=rows.filter(r=>new Set(Object.values(r.results).flatMap(v=>[v.current.phase,v.prior.phase])).size>1)
save('summary',summary)
save('cases',{runs,rows})
save('flips',examples)
console.log(JSON.stringify(summary.all,null,2))
