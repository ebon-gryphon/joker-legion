// Two deliberately played hands on top of a legal campaign. Run the same
// player in both checkouts. --compare requires equal pre-battle receipts.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {PERFORMERS} from '../src/performers.js'
import {faceOf,owns} from '../src/gameState.js'
import {escortRoutes} from '../src/handRoutes.js'
import {run} from './measure-market-builds.mjs'

const red='blood-pact',black='last-laugh'
const read=path=>JSON.parse(readFileSync(path,'utf8'))

// Keep the suggested scoring cards, add the smallest set giving the
// largest available colour bonus, then choose the next order after drawing.
function trial(start,id){
  const g=E.restoreGame(start)
  assert(g)
  const routes=escortRoutes(g)
  const first=routes.find(r=>r.id===(id===red?'shield':'blast')) ||
    routes.find(r=>E.previewHand(g,r.ids).scoreTrace.items.some(i=>i.id===id && i.eligible))
  if(!first)return
  const army=g.allies
  const types=[...new Set(army.map(u=>u.type))]
  const count=t=>army.filter(u=>u.type===t).length
  const main=types.sort((a,b)=>count(b)-count(a))[0]
  const other=['ranger','mage','knight','healer'].find(t=>types.includes(t) && t!==main)
  if(!other && id===black)return
  const receiver=army[0].id
  const hands=[]
  function play(ids,target){
    for(const key of [...g.selected])assert(E.selectCard(g,key))
    for(const key of ids)assert(E.selectCard(g,key))
    assert(E.setOrderTarget(g,target))
    const plan=E.previewHand(g)
    assert(plan.canDeploy)
    const cards=plan.scoreTrace.selectedCards.map(faceOf)
    assert(E.deploy(g))
    assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',receiver))
    const order=g.combatLedger.orders.at(-1)
    hands.push({cards,target,score:order.score,cost:order.cost,xp:order.recruitment.xpGain})
  }
  play(first.ids,main)
  if(!g.handsLeft)return
  const pairs=[]
  for(const [index,c] of g.hand.entries())for(const other of g.hand.slice(index+1)){
    if(c.rank!==other.rank)continue
    const ids=[c.id,other.id],plan=E.previewHand(g,ids)
    if(plan.canDeploy && plan.key==='pair')pairs.push({ids,score:plan.score.total})
  }
  const pair=pairs.sort((a,b)=>b.score-a.score)[0]
  const ids=pair?.ids || (id===black?E.recommendHand(g):null)
  if(!ids?.length)return
  play(ids,id===red?main:other)
  const fixed={hands,receiver,energy:g.energy,gold:g.gold,life:g.baseHp,
    units:g.allies.map(u=>[u.id,u.hp,u.shield,u.atk,u.heal,u.period])}
  assert(E.beginBattle(g))
  fixed.rng=g.rng
  while(g.phase==='battle')E.tick(g,.25)
  const r=g.lastCombatReport
  const link=r.itemEvents.find(e=>e.id===id && e.linkedOrderId)
  const events=r.itemEvents.filter(e=>e.phase==='battle' && e.orderId===link?.orderId)
  return {fixed,linked:!!link,events:events.length,paid:events.reduce((n,e)=>n+(e.effects.healed||e.effects.damage||0),0),
    seconds:g.waveTime,deaths:r.totals.deaths,losses:r.lifeEvents.filter(e=>e.kind==='loss').reduce((s,e)=>s+e.amount,0),
    phase:g.phase,life:g.baseHp,rng:g.rng}
}

export function linkCheckpoint({seed,doctrine,strategy,wave}){
  let snapshot
  run(PERFORMERS.find(p=>p.doctrine===doctrine),seed,strategy,null,g=>{
    if(g.wave===wave)snapshot=E.snapshotGame(g)
  })
  assert(snapshot)
  return snapshot
}

function measure(source,play){
  const rows=['final','holdout'].flatMap(k=>read(source+'/'+k+'/results.json').rows)
  const pairs=[]
  for(const row of rows){
    if(!row.waves.some(w=>w.escort?.some(e=>[red,black].includes(e.id))))continue
    const {seed,doctrine,strategy}=row
    const control=play(PERFORMERS.find(p=>p.doctrine===doctrine),seed,strategy,null,g=>{
      for(const id of [red,black]){
        if(!owns(g,id) || g.handsLeft<2)continue
        const result=trial(E.snapshotGame(g),id)
        if(result)pairs.push({seed,doctrine,strategy,wave:g.wave,id,...result})
      }
    })
    assert.deepEqual(JSON.parse(JSON.stringify(control)),row)
  }
  return pairs
}

function compare(before,after){
  assert.equal(before.length,after.length)
  const rows=after.map(({seed,doctrine,strategy,wave,id,fixed,...next},i)=>{
    const {fixed:prior,seed:s,doctrine:d,strategy:t,wave:w,id:k,...old}=before[i]
    assert.deepEqual([seed,doctrine,strategy,wave,id,fixed],[s,d,t,w,k,prior])
    assert(!old.linked && next.linked)
    return {seed,doctrine,strategy,wave,id,fixed,old,next}
  })
  const summary=[red,black].map(id=>{
    const same=rows.filter(r=>r.id===id)
    const diff=key=>['old','next'].map(k=>same.reduce((n,r)=>n+r[k][key],0))
    return {id,n:same.length,effective:same.filter(r=>r.next.paid>0).length,
      saved:same.filter(r=>r.old.phase==='lost' && r.next.phase!=='lost').length,
      lost:same.filter(r=>r.old.phase!=='lost' && r.next.phase==='lost').length,
      deaths:diff('deaths'),losses:diff('losses'),seconds:diff('seconds')}
  })
  console.log(summary)
  return {summary,rows}
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const [source,dir]=process.argv.slice(2)
  assert(source && dir,'Provide previous checks directory and output directory')
  mkdirSync(dir,{recursive:true})
  if(source==='--compare'){
    const summary=compare(read(dir+'/before.json'),read(dir+'/after.json'))
    writeFileSync(dir+'/comparison.json',JSON.stringify(summary,null,2)+'\n')
  }else{
    // Use the same pre-update player to reach every fork even when an
    // earlier relay now changes combat and the following shop.
    const player=process.env.LEGION_112_ROOT?
      (await import(pathToFileURL(process.env.LEGION_112_ROOT+'/scripts/measure-market-builds.mjs'))).run:run
    const results=measure(source,player)
    assert(['before','after'].includes(process.argv[4]))
    console.log(results.length,'trials')
    writeFileSync(dir+'/'+process.argv[4]+'.json',JSON.stringify(results)+'\n')
  }
}
