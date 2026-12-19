// node scripts/measure-gold-play.mjs [first seed] [count]
// Keep the first wave demonstration separate from the 1.14 Sleeve policy.
// Never look at future draws, simulate ahead to pick an action or edit a run.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {faceOf,slotOf} from '../src/gameState.js'
import {TRAINING_COST,MAX_ORDER_LEVEL,rankOf,scoringHand} from '../src/orders.js'
import {professionId} from '../src/professionFusion.js'
import {professionTransfer,FUSION_COST,fusionCost,materialShare} from '../src/forge.js'
import {playLines} from '../src/roleLines.js'
import {availableHands} from '../src/handRoutes.js'

const start=seed=>E.createGame({seed,difficulty:'veteran',doctrine:'sleeve'})
const faces=(g,ids)=>ids.map(id=>faceOf(g.hand.find(c=>c.id===id)))
const select=(g,ids)=>ids.forEach(id=>assert(E.selectCard(g,id)))
const total=(rows,key)=>rows.reduce((n,r)=>n+r[key],0)
const branchFor=(g,key)=>g.handLevels[key]===1?({high:'hold',pair:'rescue',three:'snipe'})[key]:undefined

export function buy(g){
  const {rng,gold,crystals,handsLeft}=g,cost=E.extraHandPrice(g)
  assert(E.buyExtraHand(g,cost))
  assert.deepEqual([g.rng,g.gold,g.crystals,g.handsLeft],[rng,gold-cost,crystals,handsLeft+1])
  return cost
}

function playWaveOne(seed,count,preferDiamond=true){
  const g=start(seed),hands=[]
  assert(Number.isInteger(count) && count>=0 && count<=E.FIELD_LIMIT)
  for(let i=0;i<count;i++){
    const before=g.gold
    const cost=g.handsLeft?0:buy(g)
    const line=preferDiamond?playLines(g).find(l=>l.id==='role'):null
    const hint=E.recommendHand(g)
    const best=availableHands(g)[0]
    const ids=line?.ids ?? hint
    const row={before,cost,source:line?'diamond':'H',cards:faces(g,ids),hint:faces(g,hint),
      highest:faces(g,best.ids),highestScore:best.plan.score.total}
    select(g,ids)
    if(line)assert(E.setOrderTarget(g,line.target))
    const p=E.previewHand(g)
    assert(p.canDeploy && p.cost>=0)
    if(cost)assert.equal(p.cost,0)
    assert(E.deploy(g))
    assert(!g.pendingRecruit)
    hands.push({...row,score:p.score.total,target:p.target,profession:p.profession,
      earned:g.gold+cost-before,balance:g.gold})
  }
  return {g,hands}
}

// At this checkpoint no extra hand has been purchased until the fourth play.
// The sample's fourth and fifth hands are NORMAL player actions, each paid once.
export function goldCheckpoint(seed=39,afterHands=3){
  return E.snapshotGame(playWaveOne(seed,afterHands).g)
}

function fight(g){
  const before=g.rng
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  const r=g.lastCombatReport
  const receipts=r.itemEvents.filter(e=>e.id==='diamond-bank' && e.triggered)
  return {phase:g.phase,before,rng:g.rng,life:g.baseHp,seconds:g.waveTime,deaths:r.totals.deaths,
    losses:total(r.lifeEvents.filter(e=>e.kind==='loss'),'amount'),
    earned:receipts.reduce((n,e)=>n+e.effects.gold,0),balance:g.gold,
    failure:r.lifeEvents.find(e=>e.failed)?.source}
}

function example(preferDiamond){
  const ways=[3,4,5].map(count=>{
    const {g,hands}=playWaveOne(39,count,preferDiamond)
    const snapshot=E.snapshotGame(g),copy=E.restoreGame(snapshot)
    assert(copy)
    const result=fight(g)
    assert.deepEqual(result,fight(copy))
    assert.equal(result.earned,total(hands,'earned'))
    return {hands,result}
  })
  const [short,four,five]=ways
  assert.deepEqual(short.hands,four.hands.slice(0,3))
  assert.deepEqual(four.hands,five.hands.slice(0,4))
  assert.deepEqual(five.hands.map(h=>h.score),preferDiamond?[284,76,15,56,108]:[284,76,84,16,60])
  assert.deepEqual(five.hands.map(h=>h.balance),preferDiamond?[9,11,12,8,1]:[9,11,11,8,1])
  assert.deepEqual(five.hands.map(h=>h.cost),[0,0,0,4,8])
  return ways
}

// Same 1.14 rule for all four policies, including prepaid hands. Prefer
// scoring diamonds, then the saved card, then points within one hand type.
function selectPattern(g,held){
  const hint=E.recommendHand(g)
  if(!hint?.length)return
  const preview=ids=>E.previewHand(g,ids,{trace:false})
  const base=preview(hint)
  const cards=g.hand.filter(c=>base.scoringIds.includes(c.id))
  const rank=(cards,score)=>[cards.filter(c=>c.suit==='♦').length,Number(cards.some(c=>c.id===held)),score]
  let best={ids:base.scoringIds,values:rank(cards,base.score.total)}
  function visit(picked,start){
    if(picked.length===cards.length){
      if(scoringHand(picked).key!==base.key)return
      const ids=picked.map(c=>c.id)
      const p=preview(ids)
      if(!p.canDeploy || p.grade<base.grade || p.score.total<base.score.total*.8)return
      const values=rank(picked,p.score.total)
      const diff=values.findIndex((value,j)=>value!==best.values[j])
      if(diff>=0 && values[diff]>best.values[diff])best={ids,values}
      return
    }
    for(let i=start;i<g.hand.length;i++)visit([...picked,g.hand[i]],i+1)
  }
  visit([],0)
  return best.ids
}

// Pending recruit payments precede the order receipt. Never borrow income
// that is still pending or infer it from the net balance after a paid merge.
export function place(g,policy,hand,allowPartner=true){
  let spent=0
  while(g.pendingRecruit){
    const {unit}=g.pendingRecruit
    const same=g.allies.filter(u=>professionId(u)===professionId(unit) && u.level===unit.level && u.level<3)
      .sort((a,b)=>(a.trainingXp || 0)-(b.trainingXp || 0))[0]
    const target=(same || g.allies[policy.n % g.allies.length]).id
    policy.n++
    const merge=E.pendingMerge(g,target)
    if(hand)hand.placement={id:unit.id,job:professionId(unit),target,action:'training'}
    if(merge?.kind==='promote'){
      assert.equal(merge.cost,0)
      if(E.resolveRecruit(g,unit.id,'quick-fusion',target)){
        if(hand)hand.placement.action='quick-fusion'
        continue
      }
    }
    if(allowPartner && policy.arm==='partner' && g.pendingRecruit.source!=='enlist'){
      const partner=g.allies.find(u=>!u.locked && professionTransfer(u,unit).tier==='firstPartner' &&
        g.gold>=fusionCost(g,u,unit) && E.pendingMerge(g,u.id)?.kind==='profession' && materialShare(g,u,unit,'profession')>0)
      if(partner){
        const fee=E.pendingMerge(g,partner.id).cost
        hand.placement={id:unit.id,job:professionId(unit),target:partner.id,primary:professionId(partner),
          share:materialShare(g,partner,unit,'profession'),action:'quick-fusion'}
        assert.equal(fee,fusionCost(g,partner,unit))
        assert(fee<=g.gold)
        assert(E.resolveRecruit(g,unit.id,'quick-fusion',partner.id))
        spent+=fee
        continue
      }
    }
    const recipient=policy.trainingTarget?.(g,target) ?? target
    assert(E.resolveRecruit(g,unit.id,'training',recipient))
    if(hand)hand.placement.target=recipient
  }
  return spent
}

function play(g,policy,w,ids){
  const gold=g.gold
  select(g,ids)
  const preview=E.previewHand(g)
  assert(preview.canDeploy)
  const paid=!!g.paidHandsLeft
  if(paid)assert.equal(preview.cost,0)
  const cards=faces(g,ids)
  const slots=ids.map(id=>slotOf(g.hand.find(c=>c.id===id)))
  assert(E.deploy(g))
  const decision={ids,slots,target:preview.target,cost:preview.cost,grade:preview.grade}
  const fee=place(g,policy,decision)
  const order=g.combatLedger.orders.at(-1)
  const income=Math.min(3,order.scoreTrace.scoringCards.filter(c=>c.suit==='♦').length)
  assert.equal(g.gold,gold+income-fee)
  assert.equal(order.score,preview.score.total)
  w.fusion+=fee
  w.hands.push({...decision,key:order.key,cards,score:order.score,paid,fee,income,balance:g.gold,
    held:!!policy.held && preview.scoringIds.includes(policy.held)})
}

function next(g,policy,w){
  const reward=g.rewards[0],key=reward.payload?.handKey
  assert(E.chooseReward(g,reward.id,branchFor(g,key)))
  w.reward=reward.id
  if(policy.arm==='study' && g.gold>=TRAINING_COST){
    const eligible=Object.entries(policy.seen).filter(([key])=>g.handLevels[key]<MAX_ORDER_LEVEL)
      .sort((a,b)=>b[1]-a[1])
    if(eligible.length){
      const key=eligible[0][0],{gold,rng,crystals}=g
      assert(E.trainOrder(g,key,branchFor(g,key)))
      assert.deepEqual([g.gold,g.rng,g.crystals],[gold-TRAINING_COST,rng,crystals])
      w.study=TRAINING_COST
      w.book={key,level:g.handLevels[key]}
    }
  }
  const value=c=>rankOf(c)+(c.suit==='♦'?20:0)
  const card=g.hand.slice().sort((a,b)=>value(b)-value(a))[0]
  policy.held=card.id
  w.saved=faceOf(card)
  assert(E.useTrick(g,card.id))
  assert(E.nextWave(g))
  assert.equal(g.hand[0].id,policy.held)
  // The one-off enlistment, if any, belongs to the next wave. Do not
  // spend a partner fee there or count such a payment in the prior wave.
  assert.equal(place(g,policy),0)
}

function campaign(seed,arm,stop){
  const g=start(seed),waves=[],policy={arm,seen:{},n:0}
  while(g.phase==='ready'){
    if(stop?.wave===g.wave && !stop.beforeBattle)return E.snapshotGame(g)
    const w={wave:g.wave,opening:g.gold,buy:0,study:0,fusion:0,hands:[]}
    for(let i=0;i<3 && g.handsLeft;i++){
      const ids=selectPattern(g,policy.held)
      if(!ids)break
      play(g,policy,w,ids)
    }
    if(arm==='extra'){
      for(let i=0;i<2 && g.gold>=E.extraHandPrice(g);i++){
        w.buy+=buy(g)
        play(g,policy,w,selectPattern(g,policy.held))
      }
    }
    for(const h of w.hands)policy.seen[h.key]=(policy.seen[h.key]||0)+1
    if(stop?.wave===g.wave && stop.beforeBattle)return E.snapshotGame(g)
    Object.assign(w,fight(g))
    assert.equal(w.earned,total(w.hands,'income'))
    if(g.phase==='shop')next(g,policy,w)
    waves.push(w)
  }
  assert(['won','lost'].includes(g.phase))
  const hands=waves.flatMap(w=>w.hands)
  return {seed,arm,phase:g.phase,wave:g.wave,life:g.baseHp,rng:g.rng,balance:g.gold,
    deaths:total(waves,'deaths'),losses:total(waves,'losses'),seconds:total(waves,'seconds'),
    earned:total(waves,'earned'),buy:total(waves,'buy'),study:total(waves,'study'),fusion:total(waves,'fusion'),
    held:hands.filter(h=>h.held).length,hands:hands.length,paid:hands.filter(h=>h.paid).length,waves}
}

// Normal play creates every intermediate state. Set beforeBattle=true to see
// the result after all cards, merges and training for the requested wave.
export function goldCampaignCheckpoint(seed,arm,wave,beforeBattle=false){
  assert(['save','study','partner','extra'].includes(arm))
  const save=campaign(seed,arm,{wave,beforeBattle})
  assert.equal(save.phase,'ready')
  assert(E.restoreGame(save))
  return save
}

export function goldFork42(arm){
  assert(['save','partner'].includes(arm))
  const ready=goldCampaignCheckpoint(42,arm,5,true)
  const result=fight(E.restoreGame(ready))
  return {ready,result}
}

// A separate two-by-two replay. Hold even the choice of recipient fixed
// across all arms. Only the decisions on the two paid contracts can vary.
function fixedRecipients(plan){
  const start=goldCampaignCheckpoint(42,'save',3)
  return [[],[3],[4],[3,4]].map(paidWaves=>{
    const g=E.restoreGame(start),waves=[]
    for(const w of plan.slice(2)){
      for(const h of w.hands){
        const ids=h.slots.map(slot=>g.hand.find(c=>slotOf(c)===slot).id)
        assert.deepEqual(faces(g,ids),h.cards)
        select(g,ids)
        assert(E.setOrderTarget(g,h.target))
        const p=E.previewHand(g)
        assert.deepEqual([p.score.total,p.cost,p.grade],[h.score,h.cost,h.grade])
        assert(E.deploy(g))
        const {target,id,action}=h.placement
        const skip=h.fee && !paidWaves.includes(w.wave)
        assert(E.resolveRecruit(g,id,skip?'training':action,target))
      }
      const opening=g.gold,result=fight(g)
      assert.equal(result.before,w.before)
      waves.push({wave:w.wave,opening,...result})
      if(w.wave===5)break
      assert.equal(result.rng,w.rng)
      assert(E.chooseReward(g,w.reward))
      assert(E.useTrick(g,g.hand.find(c=>faceOf(c)===w.saved).id))
      assert(E.nextWave(g))
    }
    assert.equal(waves.at(-1).opening,plan.at(-1).hands.at(-1).balance+(2-paidWaves.length)*FUSION_COST)
    if(paidWaves.length===2)for(const key of ['phase','rng','life','deaths','seconds'])
      assert.equal(waves.at(-1)[key],plan.at(-1)[key])
    return {paidWaves,waves}
  })
}

function checkPartners(rows){
  const pick=arm=>rows.find(r=>r.arm===arm && r.seed===42).waves.slice(0,5)
  const a=pick('save'),b=pick('partner')
  assert.equal(a.length,5)
  // Different battle event counts advance the global object serial, so
  // compare physical deck slots and faces. Preserve both sets of IDs in runs.
  const deal=w=>w.hands.map(({slots,cards,key,target,score,cost,grade})=>({slots,cards,key,target,score,cost,grade}))
  for(const [i,w] of a.entries()){
    assert.deepEqual(deal(w),deal(b[i]))
    assert.equal(w.before,b[i].before)
    if(i<4)assert.deepEqual([w.rng,w.reward,w.saved],[b[i].rng,b[i].reward,b[i].saved])
  }
  assert.deepEqual(b.map(w=>w.fusion),[0,0,FUSION_COST,FUSION_COST,0])
  assert.deepEqual([a[4].phase,a[4].failure,b[4].phase,b[4].deaths],['lost','timeout','shop',0])
  const ready={}
  for(const arm of ['save','partner']){
    const {ready:g,result}=goldFork42(arm)
    const expected=pick(arm)[4]
    for(const key of Object.keys(result))assert.equal(result[key],expected[key])
    ready[arm]={gold:g.gold,crystals:g.crystals,formation:g.formation,rng:g.rng,energy:g.energy,
      life:g.baseHp,hand:g.hand.map(faceOf),army:g.allies.map(u=>({id:u.id,job:professionId(u),
        jobs:u.fusionJobs,level:u.level,hp:u.hp,atk:u.atk,heal:u.heal,shield:u.shield}))}
  }
  const {gold,army,...common}=ready.save
  for(const key of Object.keys(common))assert.deepEqual(ready.partner[key],common[key])
  assert.deepEqual(ready.partner.army.map(u=>u.id),army.map(u=>u.id))
  assert.equal(gold-ready.partner.gold,2*FUSION_COST)
  return {save:a,partner:b,ready,fixedRecipients:fixedRecipients(b)}
}

function measure(){
  const first=Number(process.argv[2]??37),count=Number(process.argv[3]??36)
  assert([first,count].every(n=>Number.isSafeInteger(n) && n>0))
  const out=new URL('../output/mvp116-core/gold/',import.meta.url)
  mkdirSync(out,{recursive:true})
  const write=(name,value)=>writeFileSync(new URL(name+'.json',out),JSON.stringify(value,null,2)+'\n')
  const ways=example(true),fallback=example(false)
  write('seed39',ways)
  write('seed39-H',fallback)
  console.table(ways.map(({hands,result})=>({hands:hands.length,...result})))
  const baseline=new URL('../output/mvp114-core/roles/sleeve.json',import.meta.url)
  const reference=existsSync(baseline)?JSON.parse(readFileSync(baseline,'utf8')).filter(r=>r.arm==='role'):[]
  const rows=[],summary=[]
  let verified=0
  for(const arm of ['save','study','partner','extra']){
    const group=[]
    for(let i=0;i<count;i++){
      const row=campaign(first+i,arm)
      const old=reference.find(o=>o.seed===row.seed)
      if(old && arm==='save'){
        for(const k of ['wave','phase','rng','life','deaths','losses'])assert.equal(row[k],old[k],k+' '+row.seed)
        assert.deepEqual(row.waves.map(w=>w.hands.map(h=>h.score)),old.waves.map(w=>w.hands.map(h=>h.score)))
        assert.equal(row.earned,old.waves.reduce((n,w)=>n+w.effects.gold,0))
        verified++
      }
      group.push(row)
    }
    const pairs=group.map((r,i)=>[rows[i] || r,r])
    const flips=(phase)=>pairs.filter(([a,b])=>a.phase!==b.phase && b.phase===phase).map(([,b])=>b.seed)
    // Same-wave cash constraint only. This cannot establish that the
    // subsequent outcome is caused by coins rather than by the extra plays.
    const aboveOpening=group.flatMap(r=>r.waves.filter(w=>w.buy>w.opening)
      .map(w=>({seed:r.seed,wave:w.wave,gap:w.buy-w.opening})))
    const result={arm,games:count,wins:group.filter(r=>r.phase==='won').length,
      ...Object.fromEntries(['deaths','losses','hands','held','paid','buy','study','fusion','earned','balance'].map(k=>[k,total(group,k)])),
      wonInstead:flips('won'),lostInstead:flips('lost'),aboveOpening}
    rows.push(...group)
    summary.push(result)
    console.log(JSON.stringify(result))
  }
  if(first<=42 && first+count>42)write('seed42',checkPartners(rows))
  write('runs',rows)
  write('summary',{first,count,verified,summary})
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)measure()
