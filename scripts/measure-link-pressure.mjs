// LEGION_112_ROOT=/path/to/replay node scripts/measure-link-pressure.mjs [--hunt]
// Both hands train the same soldier. --hunt enumerates real focus options
// for the mixed black-card roster, including its automatic default.
// Life deductions include ordinary timeouts but exclude a boss-timeout forfeiture.
// Restrict to veteran wave-12 failures with an actual red or black relic.
// This grid is a deterministic sensitivity test, not independent campaigns.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import * as next from '../src/engine.js'
import {FORMATIONS,huntOptions} from '../src/tactics.js'
import {faceOf} from '../src/gameState.js'
import {escortRoutes} from '../src/handRoutes.js'
import {PERFORMERS} from '../src/performers.js'
import {diamondTrace} from '../src/itemTrace.js'
import {replayMarket112 as run} from '../scripts/measure-market-builds.mjs'
const root=process.env.LEGION_112_ROOT
assert(root,'pass LEGION_112_ROOT')
const old=await import(pathToFileURL(root+'/src/engine.js'))
const oldRun=(await import(pathToFileURL(root+'/scripts/measure-market-builds.mjs'))).run
assert.notEqual(next.deploy,old.deploy)
const red='blood-pact',black='last-laugh'
const dir=new URL('../output/mvp113-core/checks/stress/',import.meta.url)
mkdirSync(dir,{recursive:true})
const hunt=process.argv.includes('--hunt')
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'))
const cohort=['final','holdout'].flatMap(k=>read('../output/mvp112-core/checks/'+k+'/results.json').rows)
const held=cohort.filter(r=>r.phase==='lost' && r.wave===12 && r.waves.at(-1).escort?.some(e=>[red,black].includes(e.id)))
assert.equal(held.length,7)
const losses=hunt?held.filter(r=>r.waves.at(-1).escort.some(e=>e.id===black)):held

function replay(play,row){
  let save
  const control=play(PERFORMERS.find(p=>p.doctrine===row.doctrine),row.seed,row.strategy,null,g=>{
    if(g.wave===row.wave)save=next.snapshotGame(g)
  })
  assert.deepEqual(JSON.parse(JSON.stringify(control)),row)
  assert.equal(save.handsLeft,2)
  return save
}
function pairs(g){
  const valid=[]
  for(const [i,c] of g.hand.entries())for(const d of g.hand.slice(i+1)){
    if(c.rank!==d.rank)continue
    const ids=[c.id,d.id],p=next.previewHand(g,ids)
    if(p.canDeploy && p.key==='pair')valid.push({ids,score:p.score.total})
  }
  return valid.sort((a,b)=>b.score-a.score)
}
function openings(g,id){
  const offers=escortRoutes(g)
  const recommended=offers.find(r=>r.id===(id===red?'shield':'blast'))
  const options=recommended?[{kind:'recommended',ids:recommended.ids}]:[]
  const keep=pairs(g)[0].ids
  // Save the highest current pair, sending one high card with either one
  // or two eligible extras. Never inspect undrawn cards to choose the lead.
  const spare=g.hand.filter(c=>!keep.includes(c.id))
  for(const n of [1,2]){
    const legal=[]
    for(const c of spare){
      const extras=spare.filter(d=>d!==c && (id===red?'♥♦':'♣♠').includes(d.suit))
      for(const [i,d] of extras.entries())for(const e of n===1?[null]:extras.slice(i+1)){
        const ids=[c.id,d.id,...(e?[e.id]:[])]
        const p=next.previewHand(g,ids)
        if(p.canDeploy && p.key==='high' && p.scoringIds[0]===c.id && p.scoreTrace.items.some(r=>r.id===id && r.eligible))
          legal.push({ids,score:p.score.total})
      }
    }
    const top=legal.sort((a,b)=>b.score-a.score)[0]
    if(top)options.push({kind:'keep-pair-'+n,ids:top.ids})
  }
  return options
}
function play(E,g,ids,target,recipient){
  for(const key of [...g.selected])assert(E.selectCard(g,key))
  for(const key of ids)assert(E.selectCard(g,key))
  assert(E.setOrderTarget(g,target))
  const p=E.previewHand(g)
  assert(p.canDeploy && p.target===target)
  assert(E.deploy(g))
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',recipient))
  const o=g.combatLedger.orders.at(-1)
  assert.equal(o.recruitment.recipientId,recipient)
  return {cards:p.scoreTrace.selectedCards.map(faceOf),score:o.score,key:o.key,cost:o.cost,target,
    recipient,xp:o.recruitment.xpGain,grade:o.recruitment.grade}
}
function follow(g,id){
  return pairs(g)[0]?.ids || (id===black?next.recommendHand(g):null)
}
function battle(E,g,formation,id,focus){
  if(g.formation!==formation)assert(E.setFormation(g,formation))
  if(focus)assert(E.setHuntPriority(g,focus))
  assert(E.beginBattle(g))
  const fixed={energy:g.energy,life:g.baseHp,gold:g.gold,crystals:g.crystals,rng:g.rng,formation:g.formation,
    army:g.allies.map(u=>[u.id,u.level,u.trainingXp,u.hp,u.maxHp,u.shield,u.atk,u.heal,u.period,u.x,u.y])}
  while(g.phase==='battle')E.tick(g,.25)
  const r=g.lastCombatReport
  const link=r.itemEvents.find(e=>e.id===id && e.linkedOrderId)
  const payments=link?r.itemEvents.filter(e=>e.id===id && e.phase==='battle' && e.orderId===link.orderId):[]
  const paid=payments.reduce((s,e)=>s+(e.effects.healed || e.effects.damage || 0),0)
  assert(['won','lost'].includes(g.phase))
  return {fixed,receipt:{phase:g.phase,life:g.baseHp,rng:g.rng,seconds:+g.waveTime.toFixed(4),
    deaths:r.totals.deaths,kills:r.totals.kills,losses:r.lifeEvents.filter(e=>e.kind==='loss').reduce((n,e)=>n+e.amount,0),
    cause:r.lifeEvents.find(e=>e.failed)?.source || null,linked:!!link,paid,events:payments.length}}
}
// Upgrade the comparison copy only. The archived pre-second-hand snapshot
// predates receipts, but already contains the gold. Derive every new field
// from its scored cards and compare the full snapshot, including balances.
function expectedOpening(prior){
  if(!prior.jokers.some(j=>j.id==='diamond-bank'))return prior
  const save=structuredClone(prior)
  const {orders,itemEvents}=save.combatLedger
  assert.equal(orders.length,1)
  const {items,scoringCards}=orders[0].scoreTrace
  const row=diamondTrace(scoringCards)
  if(!row.applied)return prior
  const {id,quantity,reason}=row
  const actual={id,triggered:true,effective:true,reason,effects:{gold:row.potential.gold}}
  const index=items.findIndex(i=>i.id==='heart-engine')+1
  assert(index>0 && itemEvents[index-1].id==='heart-engine')
  items.splice(index,0,{id,quantity,actual})
  save.lastDeploy.scoreTrace.items.splice(index,0,{...row,actual})
  itemEvents.splice(index,0,{...itemEvents[index-1],...actual,quantity})
  itemEvents.forEach((item,i)=>{item.index=i})
  return save
}

const rows=[],omitted=[]

for(const row of [...losses].reverse()){
  const {seed,doctrine,strategy}=row
  const id=row.waves.at(-1).escort.find(e=>[red,black].includes(e.id)).id
  const prior=replay(oldRun,row),current=replay(run,row)
  // The two relics' recorded help texts describe different rules.
  const stripHelp=save=>JSON.parse(JSON.stringify(save,function(k,v){
    return k==='condition' && [red,black].includes(this.id) ? undefined : v
  }))
  assert.deepEqual(stripHelp(expectedOpening(prior)),stripHelp(current))
  const types=[...new Set(prior.allies.map(u=>u.type))]
  const units=prior.allies.map(u=>u.id)
  const n=rows.length
  const modes=hunt?[null,...huntOptions(prior.schedule)].map(focus=>({id:'hunt',focus})):FORMATIONS
  for(const {kind,ids} of openings(prior,id))for(const target of types)for(const trainer of units){
    const a=old.restoreGame(prior),b=next.restoreGame(current)
    const one=play(old,a,ids,target,trainer)
    assert.deepEqual(one,play(next,b,ids,target,trainer))
    const last=follow(a,id)
    assert.deepEqual(last,follow(b,id))
    if(!last?.length){omitted.push({seed,doctrine,strategy,id,kind,target,trainer,reason:'no follow-up pair'});continue}
    const other=id===red?target:types.find(t=>t!==target)
    const a2=old.restoreGame(old.snapshotGame(a)),b2=next.restoreGame(next.snapshotGame(b))
    const two=play(old,a2,last,other,trainer)
    assert.deepEqual(two,play(next,b2,last,other,trainer))
    for(const {id:formation,focus} of modes){
      const x=battle(old,old.restoreGame(old.snapshotGame(a2)),formation,id,focus)
      const y=battle(next,next.restoreGame(next.snapshotGame(b2)),formation,id,focus)
      assert.deepEqual(x.fixed,y.fixed)
      const before=x.receipt,after=y.receipt
      assert(!before.linked && after.linked)
      rows.push({seed,doctrine,strategy,id,kind,formation,...(hunt?{focus}:{}),hands:[one,two],battleRng:x.fixed.rng,before,after})
    }
  }
  const part=rows.slice(n)
  console.log(seed,doctrine,id,part.length,'changed',part.filter(r=>r.before.phase!==r.after.phase).length)
}
function stats(items){
  const n=fn=>items.filter(({before:b,after:a})=>fn(b,a)).length
  return {cases:items.length,effective:n((b,a)=>a.paid>0),winsBefore:n(b=>b.phase==='won'),winsAfter:n((b,a)=>a.phase==='won'),
    gain:n((b,a)=>b.phase==='lost' && a.phase==='won'),loss:n((b,a)=>b.phase==='won' && a.phase==='lost'),
    fewerDeaths:n((b,a)=>a.deaths<b.deaths),moreDeaths:n((b,a)=>a.deaths>b.deaths),
    lowerLifeDeductions:n((b,a)=>a.losses<b.losses),higherLifeDeductions:n((b,a)=>a.losses>b.losses),rngChanged:n((b,a)=>a.rng!==b.rng)}
}
const summary={cohort:losses.length,omitted:omitted.length,all:stats(rows),red:stats(rows.filter(r=>r.id===red)),black:stats(rows.filter(r=>r.id===black)),
  byStart:losses.map(({seed,doctrine,strategy})=>({seed,doctrine,strategy,...stats(rows.filter(r=>r.seed===seed && r.doctrine===doctrine))}))}
const changes=rows.filter(r=>r.before.phase!==r.after.phase)
for(const [name,data] of Object.entries({summary,changes,all:{summary,omitted,rows}}))writeFileSync(new URL((hunt?'hunt-':'same-')+name+'.json',dir),JSON.stringify(data,null,name==='all'?0:2)+'\n')
console.log(summary)
