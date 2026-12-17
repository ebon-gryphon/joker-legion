// Paired, single-wave interventions. Only the no-trick arm advances the run.
// Same specialists policy as the role audit, without a dependency on old RNG files.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as E from '../src/engine.js'
import {PERFORMERS} from '../src/performers.js'

const out=new URL('../output/field-tricks/',import.meta.url)
mkdirSync(out,{recursive:true})
const round=n=>Number(n.toFixed(3))

function place(g,policy){
  while(g.pendingRecruit){
    const {unit}=g.pendingRecruit
    const best=g.allies.filter(u=>u.jobId===unit.jobId && u.level===unit.level && u.level<3)
      .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]
    const target=best || g.allies[policy.n%g.allies.length]
    policy.n++
    const promote=best && E.pendingMerge(g,target.id)?.kind==='promote'
    assert(E.resolveRecruit(g,unit.id,promote?'quick-fusion':'training',target.id))
  }
}

// A higher scoring recommendation alone is insufficient: the changed card has to score.
function palm(g){
  const first=x=>E.previewHand(x,E.recommendHand(x))
  let best=first(g).score.total,move
  for(const card of g.hand)for(const step of [-1,1]){
    if(!E.shiftedRank(card.rank,step))continue
    const x=structuredClone(g)
    assert(E.useTrick(x,card.id,step))
    const p=first(x)
    if(p.score.total>best && p.scoringIds.includes(card.id)){
      move={id:card.id,step,from:card.suit+card.rank,to:E.playedFace(x,card).rank}
      best=p.score.total
    }
  }
  if(move)assert(E.useTrick(g,move.id,move.step))
  return move
}

function play(g,policy,active,info={}){
  if(active==='ghost')info.change=palm(g)
  for(let hand=0;hand<3 && g.handsLeft;hand++){
    const ids=E.recommendHand(g)
    if(!ids?.length)break
    for(const id of ids)assert(E.selectCard(g,id))
    const p=E.previewHand(g)
    if(!p.canDeploy)break
    if(!hand && info.change)assert(p.scoringIds.includes(info.change.id))
    assert(E.deploy(g))
    place(g,policy)
  }
  assert(E.beginBattle(g))
  if(active==='mirror'){
    while(g.phase==='battle' && g.waveTime<3-1e-8)E.tick(g,E.STEP)
    if(g.phase==='battle' && g.allies.length===E.FIELD_LIMIT){
      const target=g.allies.slice().sort((a,b)=>b.atk-a.atk)[0]
      assert(E.useTrick(g,target.id) && target.mirrorUntil)
      assert.equal(g.allies.length,E.FIELD_LIMIT)
      info.target=target.id
    }
  }
  if(active==='escape'){
    const front=g.allies.slice().sort((a,b)=>b.x-a.x)[0]
    assert(E.useTrick(g,front.id) && front.lifeline)
    info.target=front.id
  }
  while(g.phase==='battle')E.tick(g,E.STEP)
  const r=g.lastCombatReport
  if(active==='mirror'){
    const row=r.systems.find(s=>s.id==='mirror')
    info.damage=row?.damage || 0
    info.healed=row?.healed || 0
    info.kills=row?.kills || 0
    info.effective=info.damage>0 || info.healed>0
  }
  if(active==='escape'){
    const rope=r.tacticsReport.lifeline
    if(rope)assert.equal(rope.unitId,info.target)
    info.shield=rope?.shield || 0
    info.saved=!!rope?.saved
    info.effective=info.shield>0 || info.saved
  }
  if(active==='ghost'){
    const events=r.itemEvents.filter(e=>e.id==='iron-banner')
    const queued=events.flatMap(e=>e.queuedTargetIds || [])
    const used=events.filter(e=>e.phase==='battle')
    assert.equal(new Set(used.flatMap(e=>e.targetIds)).size,used.length)
    for(const e of used)assert(queued.includes(e.targetIds[0]))
    info.queued=queued.length
    info.used=used.length
    info.healed=used.reduce((n,e)=>n+e.effects.healed,0)
    info.effective=info.healed>0
  }
  return {end:g.phase,time:round(g.waveTime),life:g.baseHp,first:r.orders[0].key,score:r.orders[0].score,
    deaths:r.units.filter(u=>u.participated&&!u.echo).reduce((n,u)=>n+u.deaths,0)}
}

function paired(actor,difficulty,seed){
  const g=E.createGame({seed,difficulty,doctrine:actor.doctrine}),policy={n:0},rows=[]
  while(g.phase==='ready'){
    const alt=E.restoreGame(E.snapshotGame(g)),info={}
    assert(alt)
    const action=play(alt,{...policy},actor.id,info),control=play(g,policy)
    info.cast=!!(info.target || info.change)
    if(!info.cast)assert.deepEqual(action,control)
    if(info.change)assert(action.score>control.score)
    rows.push({seed,difficulty,wave:g.wave,control,action,info})
    if(g.phase!=='shop')break
    const reward=g.rewards[0],k=reward.payload?.handKey
    const branch=g.handLevels[k]===1?({high:'hold',pair:'rescue',three:'snipe'})[k]:undefined
    assert(E.chooseReward(g,reward.id,branch))
    assert(E.nextWave(g))
    place(g,policy)
  }
  return rows
}

function summarize(hero,rows){
  const sum=f=>round(rows.reduce((total,row)=>total+Number(f(row.info,row)),0))
  const casts=sum(i=>i.cast),effective=sum(i=>i.effective)
  return {hero,waves:rows.length,casts,notCast:rows.length-casts,effective,castWithoutBenefit:casts-effective,
    ...(hero==='mirror'?{damage:sum(i=>i.damage),healing:sum(i=>i.healed),kills:sum(i=>i.kills)}
    :hero==='escape'?{shieldWaves:sum(i=>i.shield>0),shieldGranted:sum(i=>i.shield),fatalPulls:sum(i=>i.saved)}
    :{firstScoreGain:sum((i,r)=>r.action.score-r.control.score),queuedWaves:sum(i=>i.queued>0),
      queuedSoldiers:sum(i=>i.queued),treated:sum(i=>i.used),healing:sum(i=>i.healed)}),
    faster:sum((i,r)=>r.action.time<r.control.time),slower:sum((i,r)=>r.action.time>r.control.time),
    deathsAvoided:sum((i,r)=>r.control.deaths-r.action.deaths),lifeDelta:sum((i,r)=>r.action.life-r.control.life),
    lossesAvoided:sum((i,r)=>r.control.end==='lost' && r.action.end!=='lost'),
    extraLosses:sum((i,r)=>r.control.end!=='lost' && r.action.end==='lost')}
}

for(const hero of ['mirror','escape','ghost']){
  if(process.argv[2] && !process.argv.slice(2).includes(hero))continue
  const actor=PERFORMERS.find(a=>a.id===hero)
  const rows=[],summary={}
  for(const difficulty of ['standard','veteran']){
    const sample=[]
    for(let seed=37;seed<=60;seed++)sample.push(...paired(actor,difficulty,seed))
    rows.push(...sample)
    summary[difficulty]=summarize(hero,sample)
  }
  summary.all=summarize(hero,rows)
  console.log(summary.all)
  writeFileSync(new URL('measure-'+hero+'.json',out),JSON.stringify({summary,rows})+'\n')
}
