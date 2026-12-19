// Full-factorial gold policies. The chosen policy is fixed before the first draw.
// node scripts/measure-build-diversity.mjs <actor id> [first seed] [count] [directory] [--once|--directed|--roster]
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {finaleChoices} from '../src/finale.js'
import {PERFORMERS} from '../src/performers.js'
import {MAX_ORDER_LEVEL,TRAINING_COST,rankOf} from '../src/orders.js'
import {orderGrowth} from '../src/training.js'
import {availableHands} from '../src/handRoutes.js'
import {activeProfessionJobs,professionId} from '../src/professionFusion.js'
import {play,fieldTrick,receipts} from './measure-role-play.mjs'
import {place,buy} from './measure-gold-play.mjs'

export const arms=['save','study','partner','extra','study+partner','study+extra','partner+extra','study+partner+extra']
// Optional sensitivity check. Take only one paid action in the entire run.
export const single=['once:study','once:partner','once:extra']
export const directed=['directed','directed+partner']
export const roster=['partner:noPriest','partner:noPike','partner:neither']
// No rerolls. Before the roster fills, replace only a forbidden recruit
// with the highest scoring visible legal hand outside the exclusion.
// Later these hands may still issue orders and train, never add that job.
function restrictRoster(policy,arm){
  const omitted=arm.split(':')[1]
  const jobs=omitted==='noPriest'?['priest']:omitted==='noPike'?['pike']:['priest','pike']
  policy.avoid=jobs.map(job=>job==='priest'?'pair':'twoPair')
  policy.excludes=job=>jobs.includes(job)
  policy.alternative=g=>availableHands(g).find(h=>!policy.avoid.includes(h.plan.key)).ids
}
// Leave the cards, targets of orders, promotions and fusion priority untouched.
// Change only an off-order trainee after the veteran penalty becomes active.
function trainingTarget(g,original){
  const unit=g.allies.find(u=>u.id===original)
  const {scoped,receives}=orderGrowth(g,unit)
  if(!scoped || receives)return original
  return g.allies.filter(u=>orderGrowth(g,u).receives)
    .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]?.id ?? original
}
const sum=(rows,key)=>rows.reduce((s,r)=>s+r[key],0)
const branch=(g,key)=>g.handLevels[key]===1?({high:'hold',pair:'rescue',three:'snipe'})[key]:undefined

function supply(g,w,policy){
  const reward=g.rewards.find(r=>!(r.id==='enlist' && g.allies.length<E.FIELD_LIMIT && policy.excludes?.('pike')))
  w.reward=reward.id
  assert(E.chooseReward(g,reward.id,branch(g,reward.payload?.handKey)))
  if(policy.study && g.gold>=TRAINING_COST){
    const key=Object.keys(policy.seen).filter(k=>g.handLevels[k]<MAX_ORDER_LEVEL)
      .sort((a,b)=>policy.seen[b]-policy.seen[a])[0]
    if(key){
      const {gold,rng,crystals}=g
      assert(E.trainOrder(g,key,branch(g,key)))
      assert.deepEqual([g.gold,g.rng,g.crystals],[gold-TRAINING_COST,rng,crystals])
      if(policy.once)policy.study=false
      w.study=TRAINING_COST
      w.book=key
    }
  }
  if(policy.id==='sleeve'){
    const value=c=>rankOf(c)+(c.suit==='♦'?20:0)
    policy.held=g.hand.slice().sort((a,b)=>value(b)-value(a))[0].id
    assert(E.useTrick(g,policy.held))
  }
  assert(E.nextWave(g))
  if(policy.held)assert.equal(g.hand[0].id,policy.held)
  assert.equal(place(g,policy,{}),0)
}

export const finales={'save+elite':'save','study+reprise':'study','partner:noPriest+rush':'partner:noPriest'}
export const limitedFinales={
  'study+two+extra+elite':'study+partner+extra',
  'study+two+reprise':'study+partner',
  'study+two+extra+rush':'study+partner+extra',
}
function launch(g,w,finale){
  const quote=finale && finaleChoices(g).find(q=>q.id===finale)
  if(!quote || quote.reason){
    if(quote)w.unavailable=quote.reason
    assert(E.beginBattle(g))
    return
  }
  const candidates=g.allies.filter(u=>quote.targets.some(t=>t.id===u.id))
  const unitId=finale==='elite'?candidates.sort((a,b)=>b.atk-a.atk)[0].id:null
  const gold=g.gold
  assert(E.beginBattle(g,{quote,unitId}))
  assert.equal(g.gold,gold-quote.feeTotal)
  assert.equal(g.tacticsReport.finale.id,finale)
}

export function campaign(id,seed,strategy,{stopAt}={}){
  const limit=limitedFinales[strategy]?2:Infinity
  const arm=limitedFinales[strategy] || finales[strategy] || strategy
  const finale=arm!==strategy?strategy.split('+').at(-1):null
  assert(arms.includes(arm) || single.includes(arm) || directed.includes(arm) || roster.includes(arm))
  const {doctrine}=PERFORMERS.find(p=>p.id===id)
  const g=E.createGame({seed,difficulty:'veteran',doctrine})
  const once=single.includes(arm),flags=arm.replace(/^once:/,'').split('+')
  const policy={id,once,n:0,arm:flags.includes('partner')?'partner':'save',study:flags.includes('study'),seen:{}}
  if(directed.includes(arm))policy.trainingTarget=trainingTarget
  if(roster.includes(arm)){
    policy.arm='partner'
    restrictRoster(policy,arm)
  }
  const waves=[]
  while(g.phase==='ready'){
    const w={wave:g.wave,opening:g.gold,hands:[],buy:0,study:0,fusion:0,partners:[]}
    function deploy(){
      const cost=(game,p)=>{
        const row={}
        const excluded=game.pendingRecruit && p.excludes?.(professionId(game.pendingRecruit.unit))
        const canAdd=limit===Infinity || game.allies.filter(u=>activeProfessionJobs(u).length>1).length<limit
        const fee=place(game,p,row,!excluded && canAdd)
        if(fee){
          const {primary,job,target}=row.placement
          w.partners.push({hand:w.hands.length+1,primary,job,target,fee})
          if(once)p.arm='save'
          w.fusion+=fee
        }
        return fee
      }
      return play(g,id,'role',policy,w,w.hands.length,true,cost)
    }
    // Keep the same three-hand policy as 1.14 and 1.15, including reward waves.
    for(let i=0;i<3 && g.handsLeft;i++)if(!deploy())break
    if(flags.includes('extra')){
      for(let i=0;i<2 && g.gold>=E.extraHandPrice(g);i++){
        w.buy+=buy(g)
        assert(deploy())
        if(once){flags.length=0;break}
      }
    }
    for(const {key} of w.hands)policy.seen[key]=(policy.seen[key]||0)+1
    w.army=g.allies.map(activeProfessionJobs)
    assert(w.army.filter(j=>j.length>1).length<=limit)
    if(policy.excludes)assert(!w.army.flat().some(policy.excludes))
    if(stopAt===g.wave)return g
    w.before=g.rng
    launch(g,w,finale)
    while(g.phase==='battle'){
      if(!g.trickUsed && ['mirror','bell','escape'].includes(id))fieldTrick(g,id,w)
      E.tick(g,.25)
    }
    const r=g.lastCombatReport
    if(finale && !w.unavailable){
      w.finale=r.tacticsReport.finale
      assert.equal(w.finale.id,finale)
      assert.deepEqual(w.finale,g.tacticsReport.finale)
    }else assert(!r.tacticsReport.finale)
    w.effects=receipts(r,id,w)
    w.hands=w.hands.map(h=>[h.key,h.score,h.target])
    Object.assign(w,{phase:g.phase,life:g.baseHp,seconds:g.waveTime,deaths:r.totals.deaths,
      losses:sum(r.lifeEvents.filter(e=>e.kind==='loss'),'amount'),
      failure:r.lifeEvents.find(e=>e.failed)?.source,rng:g.rng,balance:g.gold})
    if(g.phase==='shop')supply(g,w,policy)
    waves.push(w)
  }
  assert(['won','lost'].includes(g.phase))
  return {id,seed,arm:strategy,phase:g.phase,wave:g.wave,life:g.baseHp,rng:g.rng,balance:g.gold,
    ...Object.fromEntries(['deaths','losses','seconds','study','fusion','buy'].map(k=>[k,sum(waves,k)])),waves}
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const [id,first='37',count='72',output='output/mvp116-core/diversity',mode]=process.argv.slice(2)
  const suite=mode==='--directed'?directed:mode==='--once'?single:mode==='--roster'?roster:arms
  assert(mode===undefined || suite!==arms)
  assert(PERFORMERS.some(p=>p.id===id) && [first,count].every(n=>Number.isSafeInteger(+n)&&+n>0))
  mkdirSync(output,{recursive:true})
  const start=Date.now(),rows=[]
  for(let seed=+first;seed<+first + +count;seed++){
    for(const arm of suite)rows.push(campaign(id,seed,arm))
    if((seed-first+1)%6===0 || seed===+first + +count-1){
      writeFileSync(resolve(output,id+(mode?.slice(1) || '')+'.json'),JSON.stringify(rows)+'\n')
      console.log(id,seed,rows.length,Math.round((Date.now()-start)/1000)+'s')
    }
  }
}
