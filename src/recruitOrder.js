import {readySignature,signatureCard,signatureOrder,signatureTroops} from './signature.js'
import {issueEscort} from './escort.js'
import {beginBranchOrder,applyBranchToMember,finishBranchOrder} from './orderBranchCombat.js'
import {FIELD_LIMIT, HEART_ENGINE} from './campaignRules.js'
import { waveChange, addOrderStats } from './standingArmy.js'
import { planHand } from './handPlan.js'
import { selectedCards, playedFace, replenish } from './deck.js'
import { ORDER_BOOK, REGIMENTS, describeBonus, scoringHand, echoOrderBonus } from './orders.js'
import { log, effect, uid, owns, spendCharge, trigger, gainGold } from './gameState.js'
import { addUnit, arrangeCamp, forgeUnit, drill, drillPreview,contractedUnit,deliverEnlistments } from './campArmy.js'
import {mergeKind,mergePreview,fusionCost} from './forge.js'
import {inheritancePlan} from './talents.js'
import { grantTraining, soldierValue } from './training.js'
import { CAPTAIN, fieldCaptain, captainOrder } from './captainOrders.js'
import { QUALITIES } from './quality.js'
import { settleDeaths, healUnit } from './combatHealth.js'
import { prepareRedEcho } from './redEcho.js'
import { prepareIronBanner } from './ironBanner.js'
import { ROYAL_MARCHES } from './jobs.js'
import { applyRecruitItems,applyLifeRecruitItems } from './itemEffects.js'
import { diamondGold, diamondTrace } from './itemTrace.js'
import { recordOrder, recruitmentOutcome } from './combatStats.js'
import { resolveScoreTrace } from './scoreBreakdown.js'
import { displayName } from './soldierIdentity.js'
import {commitBuildPassives,hasBuildPassive,scaleBuildOrder,recordBuildPassiveEvent,withBuildStatMutation,trainingOffer,BUILD_PASSIVE_BY_ID} from './buildPassives.js'

export function deploy(game) {
  return issueOrder(game, null)
}

export {echoOrderBonus}

export function issueOrder(game, secondary) {
  const preview = planHand(game,game.selected,true,{secondary})
  if (!preview.canDeploy) return false
  const scored=signatureCard(game,preview)
  if(scored)preview.signatureCardId=scored
  const passiveCursor=game.buildPassives?.events.length || 0
  const cards = selectedCards(game, game.selected).map(card => playedFace(game, card))
  spendCharge(game,'score-ticket')
  game.handsLeft--
  if(game.waveBonuses?.active)game.waveBonuses.active.firstScorePercent=0
  if (preview.prepaid) game.paidHandsLeft--
  game.energy = Math.max(0, game.energy - preview.cost)
  game.preparedScore = Math.max(game.preparedScore,preview.score.total)
  if (preview.key !== 'high') game.bellReady = true
  game.deployCooldown = 0
  game.chain = 1
  game.chainTimer = 3
  game.stats.deploys++
  if (ORDER_BOOK[preview.key].secret && !game.discoveredHands.includes(preview.key)) {
    game.discoveredHands.push(preview.key)
    log(game, '发现' + preview.name + ' · 已解锁手册研习', 'epic')
  }
  const shapes = Object.values(ORDER_BOOK).flatMap(hand => hand === ORDER_BOOK.straightFlush ? [hand.name, '皇家同花顺'] : [hand.name])
  const order = shapes.indexOf(preview.name), best = shapes.indexOf(game.stats.bestHand)
  if (order > best || (order === best && preview.power > game.stats.bestPower)) {
    game.stats.bestPower = preview.power
    game.stats.bestHand = preview.name
  }
  const joined = preview.recruits.map(recruit => addUnit(game, recruit.type, 'ally', recruit.level, { identity: recruit }))
  if(!joined.length){
    const recruit=preview.reserve[0]
    const unit=contractedUnit(game,recruit,'contract-'+game.stats.deploys,preview.waiting)
    game.pendingRecruit={unit,preview,secondary,cards,passiveCursor}
    consumeCards(game)
    return true
  }
  return finishOrder(game,preview,cards,joined,{secondary,passiveCursor})
}

function consumeCards(game){
  const ids = new Set(game.selected)
  if (ids.has(game.palmedCard?.id)) game.palmedCard = null
  if (ids.has(game.returnedCardId)) delete game.returnedCardId
  game.hand = game.hand.filter(card => !ids.has(card.id))
  game.selected = []
  replenish(game)
}

export function pendingMerge(game,targetId){
  const unit=game.pendingRecruit?.unit,target=game.allies.find(u=>u.id===targetId)
  if(!unit||!target)return null
  const kind=mergeKind(target,unit) || 'drill'
  if(kind==='drill'){
    const plan=drillPreview(game,unit.id,targetId)
    return plan?{kind,cost:0,result:plan.result}:null
  }
  const result=mergePreview(game,target.id,unit.id,kind)
  return result?{kind,cost:kind==='profession'?fusionCost(game,target,unit):0,result}:null
}

// A shortcut is an explicit decision about this recruit, never a standing order.
export function quickFusionOffer(game,targetId) {
  if(!targetId)return {reason:'请选择本次融合的主兵。'}
  const target=game.allies.find(u=>u.id===targetId)
  if(!target || target.hp<=0 || target.echoUntil)return {reason:'上次主兵已离阵，请重新选择。'}
  if(target.locked)return {reason:'主兵已锁定，请重新选择。'}
  if(game.phase!=='ready' || !game.pendingRecruit || game.allies.length<FIELD_LIMIT)return {reason:'当前没有满编融合可处理。'}
  const merge=pendingMerge(game,targetId)
  if(!merge)return {reason:'这两名士兵当前无法融合，请重新选择。'}
  if(game.gold<merge.cost)return {reason:'融合还缺 '+(merge.cost-game.gold)+' 金币。'}
  return {target,merge}
}

// Only a newly fielded regiment that could not be selected before playing
// the hand may take the original order. Never add an order or move the echo.
export function replacementOrder(game,retiringId){
  const pending=game.pendingRecruit
  if(game.phase!=='ready' || !pending?.preview || pending.source==='enlist')return null
  const {unit,preview,secondary,cards}=pending
  const army=game.allies.filter(u=>u.hp>0 && !u.dead && u.echoUntil==null)
  const retiring=army.find(u=>u.id===retiringId)
  if(!retiring || retiring.locked || retiring.standard || retiring.command || army.length<FIELD_LIMIT ||
    unit.hp<=0 || unit.dead || unit.echoUntil!=null || !Object.hasOwn(REGIMENTS,unit.type) ||
    unit.type===secondary || unit.type===preview.target || army.some(u=>u.type===unit.type))return null
  return {
    target:unit.type,original:preview.target,
    remaining:army.filter(u=>u.id!==retiringId && u.type===preview.target).length,
    royal:scoringHand(cards).royal,
  }
}

export function resolveRecruit(game,id,action,targetId,choice){
  const pending=game.pendingRecruit
  if(game.phase!=='ready'||!pending||pending.unit.id!==id)return false
  const {unit,preview,secondary,cards}=pending
  const target=game.allies.find(u=>u.id===targetId && u.hp>0 && !u.echoUntil)
  let redirect
  if(choice && Object.hasOwn(choice,'orderTarget')){
    if(action!=='replace')return false
    redirect=replacementOrder(game,targetId)
    if(!redirect || choice.orderTarget!==redirect.target)return false
  }
  const xpBefore=target?.trainingXp || 0
  const starBefore=target?.level
  if(action==='quick-fusion'){
    if(choice?.id || choice?.replace || quickFusionOffer(game,targetId).reason)return false
    action='fusion'
    choice={skip:true}
  }
  if(action==='reserve'){if(unit.grade!==4)return false}
  else if(!target)return false
  else if(action==='replace'){
    if(target.locked || target.standard || target.command)return false
  }else if(action==='fusion'){
    const merge=pendingMerge(game,targetId)
    if(!merge || game.gold<merge.cost || !inheritancePlan(target,unit,choice,merge.result.grade ?? target.grade).ok)return false
    if(!(merge.kind==='drill'?drill(game,id,targetId,choice,true):forgeUnit(game,targetId,id,merge.kind,choice,true)))return false
    game.lastRecruitFusionLeaderId=targetId
  }else if(action!=='training')return false
  game.pendingRecruit=null
  let joined=[]
  if(action==='reserve' || action==='replace')game.stats.summoned++
  if(action==='reserve')game.reserves.push(unit)
  if(action==='replace'){
    const index=game.allies.indexOf(target)
    unit.campSpot=target.campSpot || {x:target.x,y:target.y}
    game.allies.splice(index,1,unit)
    joined=[unit]
  }
  if(pending.source==='enlist'){
    if(action==='training')grantTraining(game,target,soldierValue(unit))
    log(game,'收编'+displayName(unit)+' · '+({replace:'替换上阵',training:'集训',fusion:'用作融合材料'}[action])+' → '+displayName(target),'good')
    arrangeCamp(game);deliverEnlistments(game)
    return true
  }
  const plan={...preview,waiting:action==='reserve',trainingXp:0,trainerName:null,buildPlan:{...preview.buildPlan,instructor:false}}
  if(redirect){
    plan.target=redirect.target
    // The incoming soldier is the only member of this regiment. Its order
    // may crown it, but it cannot inherit the outgoing regiment's captain.
    plan.crownId=redirect.royal ? unit.id : undefined
    plan.crownRecruit=-1
    plan.captainBonus=null
  }
  if(action==='training'){
    const base=soldierValue(unit)
    plan.buildPlan.instructor=hasBuildPassive(game,'reserve-instructor')
    plan.buildPlan.baseTrainingXp=base
    plan.trainingXp=trainingOffer(base,plan.buildPlan.instructor)
    plan.trainerName=target.name
  }
  plan.targetCount=game.allies.filter(u=>u.hp>0 && u.type===plan.target).length
  return finishOrder(game,plan,cards,joined,{pending,secondary,action,target,starBefore,passiveCursor:pending.passiveCursor,fusionXp:action==='fusion'?target.trainingXp-xpBefore:0})
}

function finishOrder(game,preview,cards,joined,{secondary,pending,action,target,starBefore,passiveCursor,fusionXp=0}){
  const actualItems=new Map((preview.scoreTrace?.items || []).map(item=>[item.id,{id:item.id,triggered:false,effective:false,reason:item.reason,effects:{}}]))
  const itemCursor=game.combatLedger?.itemEvents?.length || 0
  const returningStar=preview.returning?game.champion?.level || 1:1
  const baseStar=Math.max(returningStar,preview.royalOrder?3:1)
  const reserveUnit=action==='reserve'?pending.unit:null
  const trainer=action==='training'?target:null
  const trainingBefore = trainer?.trainingXp || 0
  if (preview.trainingXp && trainer) {
    grantTraining(game,trainer,preview.trainingXp,preview,secondary)
    const gained=trainer.trainingXp-trainingBefore
    effect(game,'burst',trainer.x,trainer.y, gained?'+'+gained+'经验':'经验已满','#efce81')
  }
  commitBuildPassives(game,preview,{trainer,trainingBefore,trainingAfter:trainer?.trainingXp || 0})
  const captain=fieldCaptain(game)
  if (captain) {
    const order=captainOrder(game,scoringHand(cards).scoring,preview.target,secondary,captain)
    if (order.receives) captain.commandHands=(captain.commandHands || 0)+1
    if (order.march) applyRoyalMarch(game,captain,order.marchSuit)
  }
  const echo = secondary && echoOrderBonus(preview.bonus)
  const branchOutcome=applyRegimentOrder(game, preview, joined, secondary, echo)
  applyRecruitRelics(game, preview, cards, joined[0] || trainer,actualItems)
  issueEscort(game,preview,cards,actualItems)
  const itemRecipient=joined[0] || (preview.waiting ? game.reserves.at(-1) : trainer)
  if(itemRecipient)withBuildStatMutation(game,itemRecipient,()=>applyRecruitItems(game,itemRecipient))
  if(!pending)consumeCards(game)
  arrangeCamp(game)
  for (const unit of joined) effect(game, 'summon', unit.x, unit.y, unit.level > 1 ? '★' + unit.level : '', unit.color)
  let squad = REGIMENTS[preview.target].name + ' ×' + preview.targetCount + ' · ' + preview.description
  if (preview.trainingXp) squad += ' · ' + preview.trainerName + ' 实得 ' + ((trainer?.trainingXp || 0)-trainingBefore) + '经验'
  if (secondary) squad += ' / ' + REGIMENTS[secondary].name + '复令 · ' + describeBonus(echo)
  game.lastDeploy = { variantName:preview.look.name, variantRank:preview.variantRank, statBonus:preview.statBonus, grade:preview.grade, captainGrade:preview.captainGrade, profession:preview.profession, trainingXp:preview.trainingXp, trainerName:preview.trainerName,
    waiting:preview.waiting, contracted:preview.count, squad, target: preview.target, id: uid(game, 'deploy'), name: preview.name, key: preview.key, count: joined.length,
    leadFace: (preview.recruits[0] || preview.reserve[0])?.appearanceId ?? null,
    score: preview.score.total, power: preview.power, chain: game.chain, time: game.time }
  const recruited=joined[0] || pending?.unit
  game.lastDeploy.talents=recruited?.talents?.map(t=>({...t})) || []
  game.lastDeploy.disposition=action || 'fielded'
  const recruitResult=recruitmentOutcome(preview,{joined,reserve:reserveUnit,trainer,xpGain:(trainer?.trainingXp || 0)-trainingBefore})
  if(action==='fusion')Object.assign(recruitResult,{status:'fusion',recipientId:target.id,recipientName:displayName(target),xpGain:fusionXp,plannedXp:fusionXp})
  const passiveEvents=(game.buildPassives?.events || []).slice(passiveCursor)
  for(const event of passiveEvents)event.orderId=game.lastDeploy.id
  const source=preview.recruits[0] || preview.reserve[0]
  const third=actualItems.get('third-act')
  // Attribute only the difference over the other source of stars. A star
  // on a donor is not also a star granted to its fusion recipient.
  const royal=actualItems.get('royal-command')
  if(royal && preview.royalOrder){
    const without=Math.max(returningStar,third?.triggered?2:1)
    const stars=Math.max(0,source.level-without)
    const gain=trainer?Math.max(0,recruitResult.xpGain-Math.min(999-trainingBefore,
      trainingOffer(soldierValue({...pending.unit,level:without}),preview.buildPlan.instructor))):0
    const effects=trainer?{xpGain:gain}:action==='fusion'?{materialStarGain:stars}:{starGain:stars}
    Object.assign(royal,{triggered:true,effective:trainer?gain>0:stars>0,effects,
      reason:trainer?'三星材料集训实得 '+recruitResult.xpGain+' 经验，其中密令额外 '+gain+'。':
        !stars?'归队已达三星，不额外升星。':action==='fusion'?'三星材料用于融合，主兵星级按融合规则结算。':'三星领队'+(reserveUnit?'进入候补。':'入阵。')})
  }
  if(third?.triggered) {
    const extraStar=Math.max(0,(source?.level || 1)-baseStar)
    const xpWithout=trainer ? Math.floor(soldierValue({...pending.unit,level:baseStar})*
      (preview.buildPlan.instructor?1+BUILD_PASSIVE_BY_ID['reserve-instructor'].effect.percent:1)) : 0
    const actualXp=trainer?Math.max(0,recruitResult.xpGain-Math.min(999-trainingBefore,xpWithout)):0
    const starGain=joined.length || reserveUnit?extraStar:0
    // A fused recruit contributes its star as material. The recipient's XP
    // and promotion belong to the fusion, not to a second training payout.
    if (action==='fusion' && extraStar>0) {
      Object.assign(third,{effective:true,effects:{materialStarGain:extraStar},
        reason:`第三幕将材料从 ${baseStar} 星升至 ${source.level} 星。${displayName(target)}融合前后 ${starBefore} → ${target.level} 星，融合实得 ${fusionXp} 经验。`})
    } else Object.assign(third,{effective:starGain>0 || actualXp>0,effects:{starGain,xpGain:actualXp},
      reason:starGain>0?'第三手生效，领队实际提高 '+starGain+' 星。':actualXp>0?'第三手升星转为满编集训，本次额外获得 '+actualXp+' 经验。':extraStar>0?'已满编且接收者经验达到上限，本次没有新增培养收益。':'已有返场星级或皇家密令，未额外提高星级。'})
  }
  for(const item of preview.scoreTrace?.items || []) if(item.phase==='chips') actualItems.set(item.id,{id:item.id,
    triggered:item.quantity>0 && item.applied,effective:item.quantity>0 && item.potential.chips>0,
    reason:item.reason,effects:{chips:item.potential.chips || 0}})
  const heart=actualItems.get('heart-engine')
  if(heart && (preview.scoreTrace.items.find(item=>item.id==='heart-engine')?.quantity || 0)>0) {
    const events=(game.combatLedger?.itemEvents || []).slice(itemCursor).filter(event=>event.id==='heart-engine')
    const damage=events.reduce((sum,event)=>sum+(event.effects.damage || 0),0)
    const shieldDamage=events.reduce((sum,event)=>sum+(event.effects.shieldDamage || 0),0)
    Object.assign(heart,{triggered:events.length>0,effective:damage>0 || shieldDamage>0,
      reason:events.length?damage>0?'本手治疗触发 '+events.length+' 次圣杯，伤害按实际生命损失记录。':events[0].reason:`本手未触发圣杯，当前蓄能 ${Number(game.healedCharge.toFixed(1))}/${HEART_ENGINE.threshold}。`,
      effects:{damage,shieldDamage,targets:new Set(events.flatMap(event=>event.targetIds)).size}})
  }
  const redirected=action==='replace' && pending.preview.target!==preview.target
  game.lastDeploy.scoreTrace=resolveScoreTrace(preview.scoreTrace,{branchOutcome,redirected,recruit:{actualCount:joined.length,reserve:!!reserveUnit,overflow:joined.length===0,
    xp:recruitResult.xpGain,plannedXp:recruitResult.plannedXp,receiver:recruitResult.recipientId?{id:recruitResult.recipientId,name:recruitResult.recipientName}:null,
    summary:action==='fusion'?'新兵作为融合材料，'+displayName(target)+'获得 '+fusionXp+' 融合经验。':joined.length?preview.profession+' ×'+joined.length+' 实际入阵，征召属性 +'+preview.statBonus+'%。':reserveUnit?'上阵已满，传说领队已进入候补，保留身份、品质与星级。':'上阵已满，本手实际提供 '+recruitResult.xpGain+' 经验给'+(trainer?displayName(trainer):'接收者')+'。'},items:[...actualItems.values()],passiveEvents})
  recordOrder(game,preview,secondary,{recruit:recruitResult,scoreTrace:game.lastDeploy.scoreTrace,items:[...actualItems.values()]})
  if(signatureOrder(game,preview,secondary,preview.signatureCardId)){
    readySignature(game,signatureTroops(game),{orderId:game.lastDeploy.id})
  }
  game.stats.maxChain = Math.max(game.stats.maxChain, game.chain)
  if (preview.captainGrade>preview.grade || preview.captainGrade===4) {
    const stars = QUALITIES[preview.captainGrade].name + preview.profession
    log(game,stars+'应召'+(joined.length ? '' : (preview.waiting ? ' · 已在候补席等候上阵或融合' : action==='fusion'?' · 用作融合材料':' · 化为集训经验')),'epic')
    const bearer = joined[0] || trainer
    if (bearer) effect(game,'burst',bearer.x,bearer.y-20,stars,QUALITIES[preview.captainGrade].color)
  }
  log(game, preview.name + ' · 征兵 ' + joined.length + ' 名 · ' + preview.order + ' → ' + squad, 'good')
  effect(game, 'burst', 220, 180, preview.order, '#e5c995')
  settleDeaths(game)
  return true
}

function applyRoyalMarch(game, captain, suit) {
  const attack=Math.ceil(captain.atk*CAPTAIN.power), heal=Math.ceil((captain.heal || 0)*CAPTAIN.power)
  const shield=Math.ceil(captain.maxHp*CAPTAIN.shield*(suit==='♠'?2:1))
  game.tacticsReport.march={unitId:captain.id,suit,shield,recipients:game.allies.length,attack,heal}
  game.royalMarch = true
  captain.marching = true
  waveChange(captain, () => {
    captain.atk += attack
    captain.heal += heal
  })
  for (const ally of game.allies) {
    ally.shield += shield
    if (suit === '♥') ally.royalWard = true
    if (suit === '♣') {
      waveChange(ally, () => {
        const previous = ally.period
        ally.period = Math.max(.35,previous*.8)
        ally.cooldown *= ally.period/previous
      })
    }
  }
  if (suit === '♦') captain.royalStars = 3
  effect(game,'burst',captain.x,captain.y-32,'御驾亲征','#ffe18e')
  log(game,captain.name + '御驾亲征 · ' + ROYAL_MARCHES[suit].name,'epic')
}

function applyRegimentOrder(game, preview, joined, secondary, echo) {
  const branch=beginBranchOrder(game,preview)
  const crownId = preview.crownId || joined[preview.crownRecruit]?.id
  game.orderTarget = preview.target
  for (const unit of game.allies) {
    const baseBonus = unit.type === preview.target ? preview.bonus : unit.type === secondary && echo
    const captain=unit.id===game.champion?.unitId&&hasBuildPassive(game,'captain-orders')
    const captainPercent=BUILD_PASSIVE_BY_ID['captain-orders'].effect.percent
    const bonus=baseBonus && captain?scaleBuildOrder(baseBonus,1+captainPercent):baseBonus
    if (!bonus || unit.hp <= 0) continue
    if(branch){
      let original=preview.originalBonus || preview.bonus
      if(unit.type!==preview.target)original=echoOrderBonus(original)
      if(captain)original=scaleBuildOrder(original,1+captainPercent)
      applyBranchToMember(game.combatLedger,branch,unit,bonus,original)
    }
    waveChange(unit, () => {
      const periodBefore=unit.period
      addOrderStats(unit, bonus)
      if(captain){
        const attackGain=(bonus.force || 0)-(baseBonus.force || 0),healGain=unit.type==='healer'?attackGain:0,
          shield=(bonus.shield || 0)-(baseBonus.shield || 0),healthGain=(bonus.vitality || 0)-(baseBonus.vitality || 0),
          periodReduction=Math.max(0,Math.max(.35,periodBefore*(1-(baseBonus.haste || 0)/100))-unit.period)
        recordBuildPassiveEvent(game,'captain-orders',{effective:attackGain>0||healGain>0||shield>0||healthGain>0||periodReduction>0,unitId:unit.id,targetIds:[unit.id],
          reason:'仅主将收到本次战令的额外'+captainPercent*100+'%；行动间隔收益按实际下限截断，不归因其他加冕。',effects:{attackGain,healGain,shield,healthGain,periodReduction}})
      }
      if (unit.id === crownId) {
        unit.crowned = true
        const extra = Math.round(unit.maxHp * .5)
        unit.maxHp += extra; unit.hp += extra
        unit.atk = Math.round(unit.atk * 1.5); unit.heal = Math.round(unit.heal * 1.5)
        log(game, unit.name + '加冕为王牌统帅', 'epic')
      }
    })
  }
  finishBranchOrder(game,branch)
  return branch
}

function applyRecruitRelics(game, preview, cards, leader,actualItems) {
  const scoring = cards.filter(c => preview.scoringIds.includes(c.id))
  if (owns(game, 'iron-banner') && preview.containsPair) {
    // Full-roster decisions consume the hand before placement. Use the
    // accepted scoring card rather than a new or no longer held palmedCard.
    const palmed = game.doctrine==='iron' && game.trickUsed && scoring.some(card=>card.id===preview.bannerCardId)
    actualItems.set('iron-banner',prepareIronBanner(game,leader,palmed,healUnit))
  }
  if (owns(game, 'third-act') && game.stats.deploys % 3 === 0) {
    trigger(game,'third-act','本手领队升星')
    actualItems.set('third-act',{id:'third-act',triggered:true,effective:false,reason:'第三手星级结算待记录。',effects:{}})
  }
  if (owns(game, 'red-echo')) {
    const hearts = scoring.filter(card => card.suit === '♥').length
    if (hearts) actualItems.set('red-echo',prepareRedEcho(game,hearts,healUnit))
  }
  if (owns(game, 'diamond-bank')) {
    // Recompute from the accepted cards, never pay a saved preview amount.
    const gold=diamondGold(scoring)
    if (gold) {
      trigger(game, 'diamond-bank', `金币 +${gold}`)
      gainGold(game, gold)
      const row=diamondTrace(scoring)
      actualItems.set(row.id,{id:row.id,triggered:true,effective:true,reason:row.reason,effects:{gold}})
      // A pre-1.14 pending contract has not paid yet. Leave settled orders alone.
      if (!preview.scoreTrace.items.some(item=>item.id===row.id))
        preview.scoreTrace={...preview.scoreTrace,items:[...preview.scoreTrace.items,row]}
    }
  }
  if (preview.royalOrder && owns(game, 'royal-command')) {
    trigger(game,'royal-command','三星领队应召')
  }
  if (owns(game, 'flush-crown') && preview.containsFlush) {
    trigger(game, 'flush-crown', '战令强化 · 本波生命恢复按首次机会结算')
  }
  const life=applyLifeRecruitItems(game,{scoring,containsFlush:preview.containsFlush})
  const red=actualItems.get('red-echo')
  if(red && life.redEchoLife){red.effects.lifeHealed=life.redEchoLife.restored;red.effective ||= life.redEchoLife.restored>0;red.reason+=' '+life.redEchoLife.reason}
}
