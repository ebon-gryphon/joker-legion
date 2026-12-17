// node scripts/measure-market-builds.mjs [output directory] [seeds per role] [first seed]
// node scripts/measure-market-builds.mjs --explore  (after 1.12 final + holdout)
// Veteran, no captain/trick, up to three recommendations per wave. Same
// policy as measure-order-growth (default), varying only the shop purchase.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {PERFORMERS} from '../src/performers.js'
import {professionId} from '../src/professionFusion.js'
import {ESCORT_ITEMS,JOKER_BY_ID} from '../src/campaignRules.js'
import {faceCount} from '../src/escort.js'
import {escortRoutes,pickHandRoute} from '../src/handRoutes.js'
import {shopActionAvailability} from '../src/fieldShop.js'
import {copies,faceOf} from '../src/gameState.js'
import {GRADES} from '../src/quality.js'
import {itemEventGroups} from '../src/reportTelemetry.js'

const strategies=['none','matched','first']
const threshold=GRADES[3].min
const sum=(rows,key)=>rows.reduce((s,r)=>s+r[key],0)
const mean=(rows,key)=>rows.length?+(sum(rows,key)/rows.length).toFixed(2):null

// A fixed shopping list using only the last report and current roster.
// Do not shop for rerolls, extra plays or manual drills we will never use.
function preferred(g){
  const {orders,totals}=g.lastCombatReport
  const hands=orders.map(o=>o.scoreTrace.scoringCards)
  const cards=hands.flat()
  const has=role=>g.allies.some(u=>u.type===role)
  const pairs=hands.some(h=>new Set(h.map(c=>c.rank)).size<h.length)
  const flush=hands.some(h=>h.length===5 && h.every(c=>c.suit===h[0].suit))
  const face=c=>['J','Q','K'].includes(c.rank)
  const red=cards.filter(c=>['♥','♦'].includes(c.suit)).length
  return [
    g.baseHp<g.maxBaseHp && 'gate-rivet',
    (has('healer') || totals.healed>0) && 'heart-engine',
    has('ranger') && 'crossfire',
    cards.some(c=>c.suit==='♥') && 'red-echo',
    pairs && has('knight') && 'iron-banner',
    flush && 'flush-crown',
    hands.some(h=>h.filter(face).length>=3) && 'royal-command',
    'third-act','war-drum','midnight-lantern','iron-rivets','boss-hunter',
    pairs && 'pair-ink',
    orders.some(o=>['straight','straightFlush'].includes(o.key)) && 'straight-compass',
    cards.some(face) && 'court-seal','score-chalk',
    red>=cards.length/2?'red-thread':'black-wax',
    totals.deaths && 'blood-pact',totals.deaths && 'revenge-flag',totals.deaths && 'last-laugh',
    'ward-pin',has('healer') && 'healer-brooch',
    has('mage') && 'diamond-bank','blade-oil','ward-flask','score-ticket',
    red>0 && 'red-thread',red<cards.length && 'black-wax',
  ]
}

function shop(g,strategy,paid){
  const reward=g.rewards[0],k=reward.payload?.handKey
  const branch=g.handLevels[k]===1?({high:'hold',pair:'rescue',three:'snipe'})[k]:undefined
  assert(E.chooseReward(g,reward.id,branch))
  const offers=g.shop.filter(id=>shopActionAvailability(g,'buy',id).available)
  const id=strategy==='matched'?preferred(g).find(i=>offers.includes(i)):strategy==='first'?offers[0]:null
  const receipt={reward:reward.id,shelf:[...g.shop],offers,id:id || null,cost:0}
  if(id){
    const {crystals,gold,rng}=g
    assert(E.buyJoker(g,id))
    receipt.cost=crystals-g.crystals
    assert.equal(receipt.cost,JOKER_BY_ID[id].price)
    assert.equal(g.gold,gold)
    assert.equal(g.rng,rng)
    paid[id]=(paid[id] || 0)+1
  }
  return receipt
}

// Same selection, same current army/bonuses, removing only purchased layers.
// This isolates the direct score change; it is NOT an alternative full run.
// For mixed consumables exhaust free copies first in both previews.
function compare(g,paid){
  const jokers=g.jokers.flatMap(j=>{
    const quantity=Math.max(0,(j.quantity ?? 1)-(paid[j.id] || 0))
    return quantity>0?[{...j,quantity}]:[]
  })
  const base=E.previewHand(Object.create(g,{jokers:{value:jokers}}),g.selected)
  const actual=E.previewHand(g)
  assert.equal(base.key,actual.key)
  assert(base.canDeploy && actual.canDeploy)
  const free=new Map(base.scoreTrace.chipBonuses.map(b=>[b.id,b.delta]))
  const bonuses=actual.scoreTrace.chipBonuses.filter(b=>b.delta>(free.get(b.id) || 0)).map(b=>b.id)
  return {key:actual.key,before:base.score.total,score:actual.score.total,
    gradeBefore:base.grade,grade:actual.grade,extraChips:actual.score.chips-base.score.chips,bonuses}
}

function audit(report,held,legacy){
  // Use one source per effect. Never sum a scored bonus twice or attribute
  // free gifts / mixed stacks to a purchase. Unmetered passives stay null.
  const groups=itemEventGroups(report)
  const bonuses=report.orders.flatMap(o=>o.scoreTrace.chipBonuses)
  return held.filter(h=>h.paid).map(({item,prior,quantity,paid})=>{
    const id=item.id,group=groups.find(a=>a.id===id)
    if(id==='diamond-bank'){
      // Validate the new receipt independently of the UI and item event totals.
      const gold=report.orders.map(o=>Math.min(3,o.scoreTrace.scoringCards.filter(c=>c.suit==='♦').length))
      const triggers=item.triggers-prior
      assert.equal(triggers,gold.filter(n=>n>0).length)
      assert.equal(group?.triggers ?? 0,triggers)
      assert.equal(group?.effective ?? 0,triggers)
      assert.equal(group?.effects.gold ?? 0,gold.reduce((a,b)=>a+b,0))
      // Frozen 1.12 controls had the trigger counter but no receipt fields.
      if(legacy)return {id,paid,quantity,triggers,effective:null,effects:{}}
    }
    const effects={...group?.effects}
    const passive=['boss-hunter','healer-brooch','iron-rivets','drill-badge','supply-satchel'].includes(id)
    let triggers=group?.triggers ?? (passive?null:item.triggers-prior)
    let effective=group?.effective ?? null
    const chips=bonuses.filter(b=>b.id===id)
    if(chips.length){
      triggers=effective=chips.filter(b=>b.delta>0).length
      effects.chips=sum(chips,'delta')
    }
    const heal=report.lifeEvents.filter(e=>e.kind==='heal' && e.source===id)
    if(heal.length)effects.lifeHealed=sum(heal,'amount')
    if(id==='gate-rivet'){
      triggers=heal.length
      effective=heal.filter(e=>e.amount>0).length
    }
    if(id==='field-pay')effects.gold=report.economy?.gold.wages || 0
    const system=report.systems.find(s=>s.id===id)
    if(system?.damage)effects.damage=system.damage
    if(system?.healed)effects.healed=system.healed
    return {id,paid,quantity,triggers,effective,effects}
  })
}

// The same partner can be starting equipment, a gift, or a purchase. Count
// real targets per activation, including zero, never damage from nominal hits.
function grail(report,source){
  const events=report.itemEvents.filter(e=>e.id==='heart-engine' && e.triggered)
  return {source,triggers:events.length,effective:events.filter(e=>e.effective).length,
    targets:events.reduce((n,e)=>n+e.targetIds.length,0),
    damage:events.reduce((n,e)=>n+e.effects.damage,0)}
}

// Keep the purchase-only audit intact. Also track free holdings and separate
// order-linked payouts from the original on-death triggers on these relics.
function escortAudit(report,held,starting){
  const items=[]
  for(const {item:{id},paid,quantity} of held){
    if(!ESCORT_ITEMS.includes(id))continue
    const source=paid?(paid===quantity?'purchased':'mixed'):starting.has(id)?'starting':'gift'
    const itemEvents=report.itemEvents.filter(e=>e.id===id && e.orderId)
    const [order]=itemEventGroups({itemEvents})
    const row={id,source,triggers:order?.triggers ?? 0,effective:order?.effective ?? 0,effects:order?.effects ?? {}}
    if(id==='royal-command'){
      const deals=report.orders.filter(o=>itemEvents.some(e=>e.orderId===o.id && e.triggered))
      assert.equal(deals.length,row.triggers)
      row.neededExtras=deals.filter(o=>faceCount(o.scoreTrace.scoringCards)<3).length
    }
    items.push(row)
  }
  return items
}

export const replayMarket112=(actor,seed,strategy,onThird,onSecond)=>
  run(actor,seed,strategy,onThird,onSecond,true)

export function run(actor,seed,strategy,onThird,onSecond,legacy=false){
  const g=E.createGame({seed,difficulty:'veteran',doctrine:actor.doctrine})
  const waves=[],paid={},startsGrail=copies(g,'heart-engine')>0
  const starting=new Set(g.jokers.map(j=>j.id))
  let n=0
  function assign(g,n){
    while(g.pendingRecruit){
      const {unit}=g.pendingRecruit
      const same=g.allies.filter(u=>professionId(u)===professionId(unit) && u.level===unit.level && u.level<3)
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
    return n
  }
  while(g.phase==='ready'){
    // Keep object references: consuming the last charge removes it from inventory.
    const held=g.jokers.map(item=>({item,prior:item.triggers,quantity:item.quantity ?? 1,paid:paid[item.id]}))
    const hands=[]
    for(let i=0;i<3 && g.handsLeft;i++){
      const ids=E.recommendHand(g)
      if(!ids?.length)break
      for(const id of ids)assert(E.selectCard(g,id))
      const hand=compare(g,paid)
      if(i===1 && g.allies.length===E.FIELD_LIMIT)onSecond?.(g)
      if(i===2 && g.allies.length===E.FIELD_LIMIT)onThird?.(g,fork=>assign(fork,n))
      assert(E.deploy(g))
      n=assign(g,n)
      const order=g.combatLedger.orders.at(-1)
      assert.equal(order.score,hand.score)
      assert.equal(order.scoreTrace.quality.floor,hand.grade)
      hands.push(hand)
    }
    assert(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    const r=g.lastCombatReport
    waves.push({wave:g.wave,seconds:g.waveTime,deaths:r.totals.deaths,hands,
      losses:sum(r.lifeEvents.filter(e=>e.kind==='loss'),'amount'),
      bell:r.tacticsReport.bellFlank?.route,items:audit(r,held,legacy)})
    if(copies(g,'heart-engine'))waves.at(-1).grail=grail(r,startsGrail?'starting':paid['heart-engine']?'purchased':'gift')
    const escort=escortAudit(r,held,starting)
    if(escort.length)waves.at(-1).escort=escort
    if(g.phase!=='shop')break
    for(const id of Object.keys(paid))paid[id]=Math.min(paid[id],copies(g,id))
    waves.at(-1).shop=shop(g,strategy,paid)
    assert(E.nextWave(g))
    n=assign(g,n)
  }
  assert(['won','lost'].includes(g.phase))
  return {actor:actor.name,doctrine:actor.doctrine,seed,strategy,phase:g.phase,wave:g.wave,life:g.baseHp,
    seconds:g.waveTime,rng:g.rng,losses:sum(waves,'losses'),deaths:sum(waves,'deaths'),waves}
}

function purchases(waves){
  const buys=waves.map(w=>w.shop).filter(b=>b?.id)
  const observations=waves.flatMap(w=>w.items)
  return [...new Set(buys.map(b=>b.id))].sort().map(id=>{
    const sold=buys.filter(b=>b.id===id)
    const items=observations.filter(i=>i.id===id)
    const onlyPaid=items.filter(i=>i.paid===i.quantity)
    const effects={}
    for(const row of onlyPaid)for(const [k,v] of Object.entries(row.effects))effects[k]=(effects[k]||0)+v
    const observed=key=>onlyPaid.some(i=>i[key]!==null)?sum(onlyPaid,key):null
    return {id,name:JOKER_BY_ID[id].name,bought:sold.length,cost:sum(sold,'cost'),
      observedWaves:onlyPaid.length,mixedWaves:items.length-onlyPaid.length,
      triggers:observed('triggers'),effective:observed('effective'),effects}
  })
}

function summarize(rows){
  const wins=rows.filter(r=>r.phase==='won'),waves=rows.flatMap(r=>r.waves)
  const shop=purchases(waves),hands=waves.flatMap(w=>w.hands)
  const crosses=h=>h.before<threshold && h.score>=threshold
  const reached=waves.filter(w=>w.hands.some(crosses) && w.hands.every(h=>h.before<threshold))
  return {games:rows.length,wins:wins.length,noLossWins:wins.filter(r=>!r.losses).length,
    losses:sum(waves,'losses'),deaths:sum(waves,'deaths'),meanWaveSeconds:mean(waves,'seconds'),
    meanFinalSeconds:mean(wins,'seconds'),spent:sum(shop,'cost'),bought:sum(shop,'bought'),kinds:shop.length,
    crossed:hands.filter(crosses).length,raised:hands.filter(h=>h.grade>h.gradeBefore).length,
    firstCross: waves.filter(w=>w.hands.find(h=>h.score>=threshold)?.before<threshold).length,
    crossedWaves:reached.length,bellScoreWaves:reached.filter(w=>w.bell==='score').length}
}

// A one-wave counterfactual, not a replacement strategy. Both plays start
// from one saved selection, including the assignment rotation and RNG.
const redBlack=id=>id==='blood-pact' || id==='last-laugh'
function trial(snapshot,row,assign){
  const g=E.restoreGame(snapshot)
  assert(g && pickHandRoute(g,row))
  const {scoringIds,royalOrder,buildPlan:{five,light,diamondRefund}}=E.previewHand(g)
  assert(E.deploy(g))
  assign(g)
  const {id,target,score,cost,recruitment,scoreTrace}=g.combatLedger.orders.at(-1)
  const {status,recipientId,grade,level,xpGain}=recruitment
  assert(E.beginBattle(g))
  const battleRng=g.rng
  while(g.phase==='battle')E.tick(g,.25)
  const r=g.lastCombatReport
  const itemEvents=r.itemEvents.filter(e=>e.orderId===id && redBlack(e.id) && e.triggered)
  const payouts=itemEventGroups({itemEvents}).map(({id,effective,effects})=>({id,effective,effects}))
  return {scoringIds,scoring:scoreTrace.scoringCards.map(faceOf),extras:scoreTrace.nonScoringCards.map(faceOf),
    target,score,cost,status,recipientId,grade,level,xpGain,royalOrder,five,light,diamondRefund,battleRng,payouts,
    losses:sum(r.lifeEvents.filter(e=>e.kind==='loss'),'amount'),deaths:r.totals.deaths,
    seconds:+g.waveTime.toFixed(4),phase:g.phase}
}

function explore(){
  const dir='output/mvp112-core/checks'
  const rows=['final','holdout'].flatMap(k=>JSON.parse(readFileSync(resolve(dir,k,'results.json'),'utf8')).rows)
  assert.equal(rows.length,648)
  const holds=w=>w.escort?.some(item=>redBlack(item.id))
  const held=rows.filter(r=>r.waves.some(holds))
  const pairs=[],excluded=[]
  let thirdHands=0,eligible=0
  for(const r of held){
    const {actor,seed,doctrine,strategy}=r
    const control=replayMarket112(PERFORMERS.find(p=>p.doctrine===doctrine),seed,strategy,(g,assign)=>{
      if(!holds(r.waves[g.wave-1]))return
      thirdHands++
      const [bare,...choices]=escortRoutes(g)
      // A royal or five-card row can also carry the red/black effect.
      const options=choices.filter(row=>E.previewHand(g,row.ids).scoreTrace.items.some(e=>redBlack(e.id)&&e.eligible))
      if(!options.length)return
      eligible++
      const snapshot=E.snapshotGame(g)
      const base=trial(snapshot,bare,assign)
      assert.equal(base.extras.length+base.payouts.length,0)
      for(const row of options){
        const variant=trial(snapshot,row,assign)
        assert(variant.payouts.length)
        for(const k of ['scoringIds','target','score','cost','grade'])assert.deepEqual(variant[k],base[k])
        const changed=['royalOrder','five','light','diamondRefund','battleRng','level','xpGain'].filter(k=>base[k]!==variant[k])
        const label=variant.payouts.map(p=>p.id).join('+')
        const item={actor,seed,strategy,wave:g.wave,route:row.id,label,changed,base,variant}
        if(base.status!==variant.status || base.recipientId!==variant.recipientId)excluded.push(item)
        else pairs.push(item)
      }
    })
    assert.deepEqual(JSON.parse(JSON.stringify(control)),r)
  }
  const summary=[]
  for(const label of new Set(pairs.map(p=>p.label)))for(const mixed of [false,true]){
    const group=pairs.filter(p=>p.label===label && Boolean(p.changed.length)===mixed)
    if(!group.length)continue
    const stats={label,mixed,count:group.length,effective:group.filter(p=>p.variant.payouts.some(e=>e.effective)).length}
    for(const k of ['losses','deaths','seconds']){
      const diff=group.map(p=>p.variant[k]-p.base[k])
      stats[k]={lower:diff.filter(n=>n<0).length,higher:diff.filter(n=>n>0).length,
        before:mean(group.map(p=>p.base),k),after:mean(group.map(p=>p.variant),k)}
    }
    summary.push(stats)
  }
  const counts={runs:rows.length,withItems:held.length,heldWaves:held.flatMap(r=>r.waves.filter(holds)).length,
    thirdHands,eligible,pairs:pairs.length,differentPlacement:excluded.length}
  console.log(counts,JSON.stringify(summary))
  writeFileSync(resolve(dir,'explore.json'),JSON.stringify({counts,summary,pairs,excluded},null,2)+'\n')
}

function main(){
  const dir=resolve(process.argv[2] || 'output/market-builds')
  const count=Number(process.argv[3] ?? 8),first=Number(process.argv[4] ?? 37)
  assert(Number.isSafeInteger(count) && count>0 && Number.isSafeInteger(first) && first>0)
  if(process.argv[2]==='--explore')return explore()

  const rows=[],summary=[],byRole=[],items={},grails=[]
  for(const strategy of strategies){
    const group=[]
    for(const actor of PERFORMERS){
      const runs=Array.from({length:count},(_,i)=>run(actor,first+i,strategy))
      byRole.push({strategy,actor:actor.name,...summarize(runs)})
      group.push(...runs)
    }
    summary.push({strategy,...summarize(group)})
    const waves=group.flatMap(r=>r.waves)
    items[strategy]=purchases(waves)
    for(const source of ['starting','purchased','gift']){
      const obs=waves.filter(w=>w.grail?.source===source).map(w=>w.grail)
      grails.push({strategy,source,waves:obs.length,triggers:sum(obs,'triggers'),
        effective:sum(obs,'effective'),targets:sum(obs,'targets'),damage:sum(obs,'damage')})
    }
    rows.push(...group)
  }
  console.table(summary)
  console.table(byRole)
  console.table(grails)
  mkdirSync(dir,{recursive:true})
  writeFileSync(resolve(dir,'results.json'),JSON.stringify({first,count,threshold,summary,byRole,items,grails,rows})+'\n')
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)main()
