// node scripts/measure-bell-flanks.mjs [output-directory]
// Same 1.8 control as measure-muster's specialists. No captain, trick, reroll,
// items, paid fusions or bought hands. Decisions see only the current rack.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {GRADES} from '../src/quality.js'
import {handRoutes} from '../src/handRoutes.js'

const threshold=GRADES[3].min
const policies=[
  {id:'recommended'},
  {id:'last-pair',guard:true},
  {id:'study',study:true},
  {id:'study-score',study:true,score:true},
  {id:'study-score-pair',study:true,score:true,guard:true},
]

// Don't spend a real 320+ recommendation to manufacture a lower-scoring pair.
// "Last" means the third planned play or the last available hand, not a
// look-ahead into the next deal. Never add up smaller scores across hands.
function alternative(g,policy,index,recommended){
  if(!policy.guard && !policy.score)return
  if(g.wave<7 || g.wave>12 || g.formation!=='guard' || !g.schedule.some(s=>s.type==='bellkeeper'))return
  if(g.combatLedger.orders.some(o=>o.score>=threshold) || recommended.score.total>=threshold)return
  const last=index===2 || g.handsLeft===1
  if(!policy.score && !last)return
  if(policy.score){
    const high=handRoutes(g).find(c=>c.id==='score' && c.plan.score.total>=threshold)
    if(high)return high
  }
  if(!policy.guard || !last || !g.allies.some(u=>u.type==='knight' && u.hp>0))return
  // In 1.8 a pair could be below the three suggested routes. Select the
  // highest legal pair manually so placement in that list cannot bias A/B.
  let best
  for(let i=0;i<g.hand.length;i++)for(let j=i+1;j<g.hand.length;j++){
    const ids=[g.hand[i].id,g.hand[j].id]
    const p=E.previewHand(g,ids,{trace:false})
    if(p.canDeploy && p.key==='pair' && (!best || p.score.total>best.score))
      best={ids,target:'knight',score:p.score.total}
  }
  return best
}

function shop(g,policy,counts){
  const reward=g.rewards[0],k=reward.payload?.handKey
  const branch=g.handLevels[k]===1?({high:'hold',pair:'rescue',three:'snipe'})[k]:undefined
  assert(E.chooseReward(g,reward.id,branch))
  if(!policy.study)return null
  // Most played legal study first, breaking equal counts by first use.
  for(const key of Object.keys(counts).sort((a,b)=>counts[b]-counts[a])){
    const path=g.handLevels[key]===1?({high:'assault',pair:'bulwark',three:'snipe'})[key]:undefined
    const before=g.gold
    if(E.trainOrder(g,key,path))return {key,level:g.handLevels[key],cost:before-g.gold}
  }
  return null
}

function combat(g){
  const {orders,lifeEvents,tacticsReport}=g.lastCombatReport
  const plan=tacticsReport.bellFlank
  const calls=lifeEvents.filter(e=>e.kind==='bell-summon').map(e=>e.unitId)
  const flanks=plan?.route==='flank'?plan.ids:[]
  if(plan)assert.deepEqual(plan.ids,calls)
  const losses=lifeEvents.filter(e=>e.kind==='loss')
  const breaches=losses.filter(e=>e.source==='breach' && calls.includes(e.unitId))
  const score=Math.max(0,...orders.map(o=>o.score))
  if(plan){
    assert.equal(plan.score,score)
    assert.equal(plan.threshold,threshold)
    assert.equal(plan.route==='score',score>=threshold)
  }
  return {wave:g.wave,seconds:g.waveTime,losses:losses.reduce((n,e)=>n+e.amount,0),
    score,route:plan?.route??null,orders:orders.map(({key,target,score})=>({key,target,score})),
    summoned:calls.length,bellBreaches:breaches.length,flankSummons:flanks.length,
    flankBreaches:breaches.filter(e=>flanks.includes(e.unitId)).length}
}

export function runBellRoute(seed,difficulty,policy,checkpointWave){
  const g=E.createGame({seed,difficulty,doctrine:'iron'})
  const waves=[],counts={}
  let n=0
  function assign(){
    while(g.pendingRecruit){
      const {unit}=g.pendingRecruit
      const same=g.allies.filter(u=>u.jobId===unit.jobId && u.level===unit.level && u.level<3)
        .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]
      const target=(same || g.allies[n%g.allies.length]).id
      n++
      const plan=E.pendingMerge(g,target)
      if(plan?.kind==='promote'){
        assert.equal(plan.cost,0)
        if(E.resolveRecruit(g,unit.id,'quick-fusion',target))continue
      }
      assert(E.resolveRecruit(g,unit.id,'training',target))
    }
  }
  while(g.phase==='ready'){
    if(g.wave===checkpointWave)return E.snapshotGame(g)
    for(let i=0;i<3 && g.handsLeft;i++){
      const ids=E.recommendHand(g)
      if(!ids?.length)break
      const recommended=E.previewHand(g,ids,{trace:false})
      if(!recommended.canDeploy)break
      const choice=alternative(g,policy,i,recommended)
      for(const id of choice?.ids || ids)assert(E.selectCard(g,id))
      if(choice)assert(E.setOrderTarget(g,choice.target))
      const preview=E.previewHand(g)
      assert(E.deploy(g))
      assign()
      assert.equal(g.combatLedger.orders.at(-1).score,preview.score.total)
      counts[preview.key]=(counts[preview.key] || 0)+1
    }
    assert(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    const row=combat(g)
    waves.push(row)
    if(g.phase!=='shop')break
    row.study=shop(g,policy,counts)
    assert(E.nextWave(g))
    assign()
  }
  assert(['won','lost'].includes(g.phase))
  return {seed,difficulty,policy:policy.id,phase:g.phase,wave:g.wave,life:g.baseHp,rng:g.rng,
    seconds:g.waveTime,losses:waves.reduce((sum,w)=>sum+w.losses,0),waves}
}

function summarize(rows){
  const wins=rows.filter(r=>r.phase==='won')
  const waves=rows.flatMap(r=>r.waves)
  const sum=key=>waves.reduce((n,w)=>n+w[key],0)
  // On 1.8 there is no route recorded. Never infer defenses from a score
  // or a shield which had no effect on the bell reinforcements in that build.
  const defenses=route=>waves.filter(w=>w.route===route).length
  const routed=route=>waves.reduce((n,w)=>n+(w.route===route?w.summoned:0),0)
  return {difficulty:rows[0].difficulty,policy:rows[0].policy,games:rows.length,wins:wins.length,
    noLossWins:wins.filter(r=>!r.losses).length,losses:sum('losses'),
    meanFinalSeconds:wins.length?+(wins.reduce((s,r)=>s+r.seconds,0)/wins.length).toFixed(2):null,
    summoned:sum('summoned'),bellBreaches:sum('bellBreaches'),flankSummons:sum('flankSummons'),
    flankBreaches:sum('flankBreaches'),guard:defenses('guard'),score:defenses('score'),flank:defenses('flank'),
    guardCalls:routed('guard'),scoreCalls:routed('score')}
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const rows=[],summary=[]
  for(const difficulty of ['standard','veteran'])for(const policy of policies){
    const group=Array.from({length:24},(_,i)=>runBellRoute(37+i,difficulty,policy))
    rows.push(...group)
    summary.push(summarize(group))
  }
  console.table(summary)
  const dir=resolve(process.argv[2] || 'output/bell-flanks')
  mkdirSync(dir,{recursive:true})
  writeFileSync(resolve(dir,'results.json'),JSON.stringify({threshold,summary,rows})+'\n')
}
