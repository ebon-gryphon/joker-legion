// node scripts/measure-role-play.mjs [seeds per role] [first seed] [output directory]
// node scripts/measure-role-play.mjs --pair-first [output directory]
// Three complete campaigns per actor/seed. No rollouts, edits, reshuffling,
// hidden deck reads or forced allies. Matches the no-shop arm of 1.13.
import assert from 'node:assert/strict'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {faceOf} from '../src/gameState.js'
import {rankOf,scoringHand} from '../src/orders.js'
import {professionId} from '../src/professionFusion.js'
import {PERFORMERS} from '../src/performers.js'
import {recallTarget} from '../src/lure.js'
import {run as reference} from './measure-market-builds.mjs'

const total=(rows,f)=>rows.reduce((sum,row)=>sum+Number(f(row)||0),0)
const round=n=>+n.toFixed(2)
const top=(list,score)=>list.slice().sort((a,b)=>score(b)-score(a))[0]
const select=(g,ids)=>ids.forEach(id=>assert(E.selectCard(g,id)))
const onTeam=(g,type)=>g.allies.some(u=>u.type===type)
const preview=(g,ids)=>E.previewHand(g,ids,{trace:false})

function place(g,policy){
  while(g.pendingRecruit){
    const {unit}=g.pendingRecruit
    const same=g.allies.filter(u=>professionId(u)===professionId(unit) && u.level===unit.level && u.level<3)
      .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]
    const target=(same || g.allies[policy.n%g.allies.length]).id
    policy.n++
    const merge=E.pendingMerge(g,target)
    if(merge?.kind==='promote')assert.equal(merge.cost,0)
    const promoted=merge?.kind==='promote' && E.resolveRecruit(g,unit.id,'quick-fusion',target)
    if(!promoted)assert(E.resolveRecruit(g,unit.id,'training',target))
    if(policy.actions)policy.actions.at(-1).placement={unit:unit.id,target,choice:promoted?'quick-fusion':'training'}
  }
}

// Ghost: test adjacent ranks with public previews only. In the third arm
// prefer a scored pair (banner charge) whenever it matches the original score.
function palm(g,normal,focus,avoid){
  const choices=[]
  for(const c of g.hand)for(const step of [-1,1]){
    const rank=E.shiftedRank(c.rank,step)
    if(!rank || !g.hand.some(p=>p.rank===rank))continue
    const trial=structuredClone(g)
    assert(E.useTrick(trial,c.id,step))
    const ids=E.recommendHand(trial)
    const p=preview(trial,ids)
    if(avoid?.includes(p.key))continue
    if(p.scoringIds.includes(c.id) && (p.score.total>normal.score.total ||
        (focus && p.bannerCardId && p.score.total===normal.score.total)))
      choices.push({id:c.id,step,from:faceOf(c),to:c.suit+rank,score:p.score.total,banner:!!p.bannerCardId})
  }
  const shift=top(focus && choices.some(c=>c.banner)?choices.filter(c=>c.banner):choices,c=>c.score)
  if(shift)assert(E.useTrick(g,shift.id,shift.step))
  return shift
}

// A targeted follow-up to a failure in 37–60. Apply the same decision
// in held-out seeds 61–72, recording both sides even when neither wins.
function protectPair(g){
  if(g.allies.length===E.FIELD_LIMIT || !onTeam(g,'knight') || onTeam(g,'healer'))return
  const pairs=[]
  for(const c of g.hand)for(const other of g.hand){
    if(c===other)continue
    const step=rankOf(other)-rankOf(c)
    if(Math.abs(step)!==1)continue
    const trial=structuredClone(g)
    assert(E.useTrick(trial,c.id,step))
    const ids=[c.id,other.id]
    const p=preview(trial,ids)
    if(p.canDeploy && p.key==='pair' && p.bannerCardId)
      pairs.push({ids,shift:{id:c.id,step,from:faceOf(c),to:c.suit+other.rank,score:p.score.total,banner:true}})
  }
  const choice=top(pairs,p=>p.shift.score)
  if(choice)assert(E.useTrick(g,choice.shift.id,choice.shift.step))
  return choice
}

// Look for the first mage/archer/priest before filling the roster. Spend
// at most one free discard per wave, retaining the visible near-combination.
const starters={mirror:['mage','flush'],voice:['ranger','three'],escape:['healer','pair']}
function buildStarter(g,id,wave){
  if(!starters[id] || g.allies.length===E.FIELD_LIMIT)return
  const [type,key]=starters[id]
  if(onTeam(g,type) || !onTeam(g,'knight'))return
  const n=key==='flush'?5:key==='three'?3:2
  const groups=Object.values(Object.groupBy(g.hand,c=>key==='flush'?c.suit:c.rank))
  const best=top(groups,x=>x.length*100+rankOf(x[0]))
  if(best.length>=n){
    const ids=best.slice().sort((a,b)=>rankOf(b)-rankOf(a)).slice(0,n).map(c=>c.id)
    const p=preview(g,ids)
    if(p.canDeploy && p.key===key)return ids
  }else if(best.length>=n-1 && !wave.discard && g.discards){
    const discard=g.hand.filter(c=>!best.includes(c)).sort((a,b)=>rankOf(a)-rankOf(b)).slice(0,5)
    select(g,discard.map(c=>c.id))
    assert(E.discard(g))
    wave.discard=discard.map(faceOf)
    return buildStarter(g,id,wave)
  }
}

// Bell and Sleeve play the same pattern, cost and guaranteed grade as the
// recommendation. Prefer scoring hearts/diamonds or using the actual held card.
function samePattern(g,normal,id,held){
  const suit=id==='bell'?'♥':'♦'
  const values=cards=>[cards.filter(c=>c.suit===suit).length,Number(cards.some(c=>c.id===held))]
  const cards=g.hand.filter(c=>normal.scoringIds.includes(c.id))
  let best={ids:normal.scoringIds,score:normal.score.total,preference:values(cards)}
  function scan(picked,start){
    if(picked.length===cards.length){
      if(scoringHand(picked).key!==normal.key)return
      const ids=picked.map(c=>c.id)
      const p=preview(g,ids)
      if(!p.canDeploy || p.grade<normal.grade || p.score.total<normal.score.total*.8)return
      const preference=values(picked),[n,k]=preference,[a,b]=best.preference
      if(n>a || n===a && (k>b || k===b && p.score.total>best.score))
        best={ids,score:p.score.total,preference}
      return
    }
    for(let i=start;i<g.hand.length;i++)scan([...picked,g.hand[i]],i+1)
  }
  scan([],0)
  return best.ids
}

export function play(g,id,arm,policy,wave,index,active,placeRecruit=place){
  const initial=E.recommendHand(g)
  if(!initial?.length)return false
  const normal=preview(g,initial)
  const focus=arm==='role'
  const before={key:normal.key,score:normal.score.total,target:normal.target,
    faces:g.hand.filter(c=>initial.includes(c.id)).map(faceOf)}
  let ids=initial
  const avoid=g.allies.length<E.FIELD_LIMIT ? policy.avoid : undefined
  if(active && id==='ghost' && index===0){
    const pair=arm==='pair-first' && protectPair(g)
    wave.shift=pair?.shift || palm(g,normal,focus || arm==='pair-first',avoid)
    if(wave.shift)ids=pair?.ids || E.recommendHand(g)
    if(pair)wave.protectPair=true
  }
  if(focus && starters[id] && !avoid?.includes(starters[id][1])){
    ids=buildStarter(g,id,wave) || (wave.discard?E.recommendHand(g):ids)
  }
  if(focus && ['bell','sleeve'].includes(id))ids=samePattern(g,normal,id,policy.held)
  if(avoid?.includes(preview(g,ids).key))ids=policy.alternative(g)
  select(g,ids)
  let p=preview(g,ids)
  assert(p.canDeploy)
  const team=[...g.allies,...p.recruits]
  const special=starters[id]?.[0]
  const prefer=focus && (p.bonus.force || p.bonus.haste) && team.some(u=>u.type===special)
  if(prefer && p.target!==special){
    assert(E.setOrderTarget(g,special))
    p=preview(g,ids)
  }
  const secondary=active && id==='voice' && !g.trickUsed ?
    top(team.filter(u=>u.type!==p.target),u=>team.filter(a=>a.type===u.type).length)?.type:null
  if(policy.actions)policy.actions.push({ids:[...ids],faces:ids.map(c=>faceOf(g.hand.find(x=>x.id===c))),
    target:p.target,key:p.key,score:p.score.total,cost:p.cost})
  const gold=g.gold
  if(secondary)assert(E.useTrick(g,secondary))
  else assert(E.deploy(g))
  const placementCost=placeRecruit(g,policy) ?? 0
  const o=g.combatLedger.orders.at(-1)
  assert.equal(o.score,p.score.total)
  const cards=o.scoreTrace.scoringCards
  const hand={before,key:o.key,faces:cards.map(faceOf),score:o.score,target:o.target,secondary:o.secondary,
    changed:ids.length!==initial.length || initial.some(c=>!ids.includes(c)) || !!(wave.shift && !index),
    redirected:p.target!==before.target,held:!!policy.held && p.scoringIds.includes(policy.held)}
  if(secondary){
    assert.equal(secondary,o.secondary)
    hand.receivers=g.allies.filter(u=>u.type===secondary).map(u=>u.id)
    assert(hand.receivers.length)
  }
  if(id==='sleeve'){
    hand.gold=g.gold-gold+placementCost
    assert.equal(hand.gold,Math.min(3,cards.filter(c=>c.suit==='♦').length))
  }
  if(!index && wave.shift){
    assert(p.scoringIds.includes(wave.shift.id))
    assert.equal(o.score,wave.shift.score)
  }
  wave.hands.push(hand)
  return true
}

export function fieldTrick(g,id,wave){
  const alive=g.allies.filter(u=>u.hp>0 && !u.dead)
  let target
  if(id==='mirror' && g.waveTime>=3-1e-8)target=top(alive,u=>u.atk)
  if(id==='escape')target=top(alive.filter(u=>u.hp/u.maxHp<.8),u=>1-u.hp/u.maxHp)
  if(id==='bell')target=recallTarget(g) || (g.waveTime>=2 && g.enemies.find(e=>e.type==='bellkeeper' && e.hp>0 && !e.dead))
  if(!target)return
  assert(E.useTrick(g,target.id))
  wave.cast={at:round(g.waveTime),target:target.id,type:target.type}
}

export function receipts(r,id,wave){
  const events=(key,phase)=>r.itemEvents.filter(e=>e.id===key && e.triggered && (!phase || e.phase===phase))
  const paid=(key,stat,phase)=>total(events(key,phase),e=>e.effects[stat])
  const trick=r.tacticsReport
  if(id==='ghost')return {casts:+!!wave.shift,shiftScore:wave.shift?wave.shift.score-wave.hands[0].before.score:0,
    queued:total(events('iron-banner','ready'),e=>e.queuedTargetIds?.length),treated:events('iron-banner','battle').length,
    healing:paid('iron-banner','healed','battle')}
  if(id==='mirror'){
    const copies=[...r.systems.filter(s=>s.id==='mirror'),...r.units.filter(s=>s.echo)]
    return {casts:+!!wave.cast,damage:total(copies,s=>s.damage),healing:total(copies,s=>s.healed),
      kills:total(copies,s=>s.kills),star:paid('third-act','starGain'),materialStar:paid('third-act','materialStarGain'),xp:paid('third-act','xpGain')}
  }
  if(id==='bell'){
    if(wave.cast)assert.equal(trick.lure.unitId,wave.cast.target)
    return {casts:+!!wave.cast,recalled:+!!trick.lure?.recall,targetDefeated:+(r.lureResult==='killed'),
      targetBreached:+(r.lureResult==='breached'),charges:paid('red-echo','queued'),healing:paid('red-echo','healed')}
  }
  if(id==='voice')return {casts:r.orders.filter(o=>o.secondary).length,receivers:total(wave.hands,h=>h.receivers?.length),
    arrows:paid('crossfire','arrows'),damage:paid('crossfire','damage')}
  if(id==='escape')return {casts:+!!wave.cast,shield:trick.lifeline?.shield||0,saved:+!!trick.lifeline?.saved,
    grailDamage:paid('heart-engine','damage')}
  return {casts:0,scored:total(wave.hands,h=>h.held),gold:total(wave.hands,h=>h.gold)}
}

function battle(g,id,arm,policy,active){
  const w={wave:g.wave,hands:[]}
  if(policy.held)assert.equal(g.hand[0].id,policy.held)
  for(let i=0;i<3 && g.handsLeft;i++)if(!play(g,id,arm,policy,w,i,active))break
  w.types=g.allies.map(u=>u.type)
  assert(E.beginBattle(g))
  while(g.phase==='battle'){
    if(!g.trickUsed && active && ['mirror','bell','escape'].includes(id))fieldTrick(g,id,w)
    E.tick(g,.25)
  }
  const r=g.lastCombatReport
  Object.assign(w,{seconds:g.waveTime,phase:g.phase,life:g.baseHp,rng:g.rng,deaths:r.totals.deaths,
    losses:total(r.lifeEvents.filter(e=>e.kind==='loss'),e=>e.amount),
    reason:r.lifeEvents.find(e=>e.failed)?.source})
  return w
}

function outcome(w){
  const {phase,life,losses,deaths,seconds,rng,reason}=w
  return {phase,life,losses,deaths,seconds,rng,reason}
}

// Capture the same ready state in the browser without editing the hand,
// actor, team, placements or RNG. E.restoreGame(roleCheckpoint('ghost',44,2)).
export function roleCheckpoint(id,seed,wave,arm='role'){
  const actor=PERFORMERS.find(p=>p.id===id)
  assert(actor && Number.isSafeInteger(wave) && wave>0 && wave<=12)
  assert(['base','trick','role'].includes(arm) || (arm==='pair-first' && id==='ghost'))
  const save=campaign(actor,seed,arm,wave)
  assert.equal(save.phase,'ready','The requested wave was never reached')
  return save
}

// These two routes share their entire wave 2 opening. The trace uses
// unaltered card faces and IDs in click order, including the shifted ♣K.
export function ghostBranch44(step){
  assert(step===1 || step===-1)
  const arm=step===1?'pair-first':'role'
  const save=roleCheckpoint('ghost',44,2,arm)
  const g=E.restoreGame(save),policy={n:0,actions:[]}
  assert.equal(g.stats.deploys,3)
  assert.equal(g.allies.length,3)
  const wave=battle(g,'ghost',arm,policy,true)
  assert.equal(wave.shift.step,step)
  assert.equal(wave.shift.from,'♣K')
  const run=campaign(PERFORMERS.find(a=>a.id==='ghost'),44,arm)
  assert.deepEqual(outcome(wave),outcome(run.waves[1]))
  return {save,shift:wave.shift,actions:policy.actions,wave:run.waves[1],run}
}

function campaign(actor,seed,arm,stopAt){
  const g=E.createGame({seed,doctrine:actor.doctrine,difficulty:'veteran'})
  const policy={n:0}
  const {id}=actor,waves=[]
  let previousShop
  while(g.phase==='ready'){
    if(g.wave===stopAt)return E.snapshotGame(g)
    // For each role run, fork one wave without its active trick. All prior
    // actions are shared. Sleeve has to fork in the shop BEFORE the new draw.
    const fork=arm!=='role'?null:id==='sleeve'?previousShop:{game:structuredClone(g),policy:{...policy}}
    const w=battle(g,id,arm,policy,arm!=='base')
    const r=g.lastCombatReport
    w.effects=receipts(r,id,w)
    if(fork){
      const control=battle(fork.game,id,arm,fork.policy,false)
      w.passiveOnly=outcome(control)
      if(id!=='sleeve' && !w.effects.casts)assert.deepEqual(outcome(w),w.passiveOnly)
      if(['mirror','bell','escape'].includes(id))assert.deepEqual(w.hands,control.hands)
    }
    if(g.phase==='shop'){
      const reward=g.rewards[0],key=reward.payload?.handKey
      const branch=g.handLevels[key]===1?({high:'hold',pair:'rescue',three:'snipe'})[key]:undefined
      assert(E.chooseReward(g,reward.id,branch))
      if(id==='sleeve' && arm!=='base'){
        if(arm==='role'){
          previousShop={game:structuredClone(g),policy:{n:policy.n}}
          assert(E.nextWave(previousShop.game))
          place(previousShop.game,previousShop.policy)
        }
        const card=top(g.hand,c=>rankOf(c)+(arm==='role' && c.suit==='♦'?20:0))
        assert(E.useTrick(g,card.id))
        w.keep=faceOf(card)
        w.effects.casts=1
        policy.held=card.id
      }
      assert(E.nextWave(g))
      place(g,policy)
    }
    assert(w.effects.casts<=1)
    waves.push(w)
  }
  assert(['won','lost'].includes(g.phase))
  return {actor:actor.name,id,seed,arm,wave:g.wave,phase:g.phase,life:g.baseHp,rng:g.rng,seconds:g.waveTime,
    deaths:total(waves,w=>w.deaths),losses:total(waves,w=>w.losses),waves}
}

function summarize(rows){
  const waves=rows.flatMap(r=>r.waves),hands=waves.flatMap(w=>w.hands)
  const effects=Object.fromEntries(Object.keys(waves[0].effects).map(k=>[k,round(total(waves,w=>w.effects[k]))]))
  const pairs=waves.filter(w=>w.passiveOnly && (rows[0].id==='sleeve' || w.effects.casts))
  const diff=f=>total(pairs,w=>f(w)-f(w.passiveOnly))
  const paired=pairs.length?{count:pairs.length,
    saved:total(pairs,w=>w.phase!=='lost' && w.passiveOnly.phase==='lost'),
    extraLosses:total(pairs,w=>w.phase==='lost' && w.passiveOnly.phase!=='lost'),
    fewerDeaths:total(pairs,w=>w.deaths<w.passiveOnly.deaths),
    moreDeaths:total(pairs,w=>w.deaths>w.passiveOnly.deaths),
    deathsDelta:diff(w=>w.deaths),lifeCostDelta:diff(w=>w.losses),
    bothCleared:pairs.filter(w=>w.phase!=='lost' && w.passiveOnly.phase!=='lost').length,
    clearSecondsDelta:round(total(pairs,w=>w.phase!=='lost' && w.passiveOnly.phase!=='lost'?w.seconds-w.passiveOnly.seconds:0))
  }:undefined
  return {actor:rows[0].actor,arm:rows[0].arm,games:rows.length,wins:rows.filter(r=>r.phase==='won').length,
    losses:total(rows,r=>r.losses),deaths:total(rows,r=>r.deaths),waves:waves.length,
    averageTime:round(total(waves,w=>w.seconds)/waves.length),
    hands:hands.length,changed:hands.filter(h=>h.changed).length,redirected:hands.filter(h=>h.redirected).length,
    discarded:waves.filter(w=>w.discard).length,effects,paired,
    failures:rows.filter(r=>r.phase==='lost').map(r=>({seed:r.seed,wave:r.wave,reason:r.waves.at(-1).reason}))}
}

function comparePair(dir){
  const actor=PERFORMERS.find(a=>a.id==='ghost')
  const results=[]
  for(const [first,count] of [[37,24],[61,12]]){
    const group=arm=>Array.from({length:count},(_,i)=>campaign(actor,first+i,arm))
    const before=group('role')
    const after=group('pair-first')
    const changes=[]
    for(const [i,run] of after.entries()){
      const w=run.waves.find(w=>w.protectPair)
      if(w){
        const alt=before[i].waves[w.wave-1]
        assert.deepEqual(run.waves.slice(0,w.wave-1).map(outcome),before[i].waves.slice(0,w.wave-1).map(outcome))
        assert.deepEqual(alt.hands[0].before,w.hands[0].before)
        assert(w.types.includes('healer'))
        changes.push({seed:run.seed,wave:w.wave,original:alt.hands[0],kept:w.hands[0],
          before:outcome(before[i].waves.at(-1)),after:outcome(run.waves.at(-1))})
      }else assert.deepEqual(before[i].waves.map(outcome),run.waves.map(outcome))
    }
    const compare=rows=>({wins:rows.filter(r=>r.phase==='won').length,deaths:total(rows,r=>r.deaths),
      noPriest:rows.filter(r=>r.waves[1] && !r.waves[1].types.includes('healer')).length})
    console.log({first,count,affected:changes.length,before:compare(before),after:compare(after)})
    results.push({first,count,before:compare(before),after:compare(after),changes})
    writeFileSync(resolve(dir,'pair-first-'+first+'.json'),JSON.stringify({before,after})+'\n')
  }
  const [four,pair]=[-1,1].map(ghostBranch44)
  assert.deepEqual(four.save,pair.save)
  writeFileSync(resolve(dir,'seed44-ready.json'),JSON.stringify(four.save)+'\n')
  for(const {actions,shift,wave,run} of [four,pair]){
    const route={actions,shift,wave,run}
    writeFileSync(resolve(dir,'seed44-'+run.arm+'.json'),JSON.stringify(route,null,2)+'\n')
  }
  writeFileSync(resolve(dir,'pair-first.json'),JSON.stringify(results,null,2)+'\n')
}

function main(){
  if(process.argv[2]==='--pair-first'){
    const dir=resolve(process.argv[3] || 'output/mvp114-core/roles')
    mkdirSync(dir,{recursive:true})
    return comparePair(dir)
  }
  const count=Number(process.argv[2]??24),first=Number(process.argv[3]??37)
  assert([count,first].every(n=>Number.isSafeInteger(n) && n>0))
  const dir=resolve(process.argv[4] || 'output/mvp114-core/roles')
  mkdirSync(dir,{recursive:true})
  const file='output/mvp113-core/checks/final/results.json'
  const old=existsSync(file)?JSON.parse(readFileSync(file,'utf8')).rows.filter(r=>r.strategy==='none'):[]
  const summary=[]
  let compared=0,regenerated=0
  for(const actor of PERFORMERS){
    const rows=[]
    for(const arm of ['base','trick','role']){
      const group=Array.from({length:count},(_,i)=>campaign(actor,first+i,arm))
      if(arm==='base')for(const row of group){
        const recorded=old.find(r=>r.seed===row.seed && r.actor===row.actor)
        const previous=recorded || reference(actor,row.seed,'none')
        if(!recorded)regenerated++
        for(const key of ['wave','phase','life','rng','seconds','deaths','losses'])assert.equal(row[key],previous[key])
        row.waves.forEach((w,i)=>assert.deepEqual(w.hands.map(h=>[h.key,h.score]),previous.waves[i].hands.map(h=>[h.key,h.score])))
        compared++
      }
      rows.push(...group)
      const result=summarize(group)
      console.log(JSON.stringify(result))
      summary.push(result)
    }
    writeFileSync(resolve(dir,actor.id+'.json'),JSON.stringify(rows)+'\n')
  }
  writeFileSync(resolve(dir,'summary.json'),JSON.stringify({compared,regenerated,summary},null,2)+'\n')
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)main()
