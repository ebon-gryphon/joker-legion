import {faceCount} from './escort.js'
import {activeBranch} from './orderBranches.js'
import {previewRescue} from './bookRescue.js'
import { canSelectHand, slotOf, seedNumber, owns, inCamp } from './gameState.js'
import { REGIMENTS, scoringHand, leadingCard, ORDER_BOOK, handScore, finalScore, rankOf, orderBonusFromScore, describeBonus, echoOrderBonus } from './orders.js'
import { selectedCards, playedFace } from './deck.js'
import { FIELD_LIMIT } from './campaignRules.js'
import { recalls, recruitIdentity, muster } from './campArmy.js'
import { gradeForScore, GRADES } from './quality.js'
import { DETACHMENTS, repeatedRank, recruitLook, recruitName, musterBonus, revealGrade } from './recruitment.js'
import { championProgress, soldierValue } from './training.js'
import { captainOrder } from './captainOrders.js'
import { ROYAL_MARCHES } from './jobs.js'
import { scoreItemChips } from './itemEffects.js'
import { buildScoreTrace } from './scoreBreakdown.js'
import {scoreBuildBonuses,planBuildPassives,scaleBuildOrder,hasBuildPassive,trainingOffer,BUILD_PASSIVE_BY_ID} from './buildPassives.js'

export function setOrderTarget(game, type) {
  if (!canSelectHand(game) || !Object.hasOwn(REGIMENTS, type)) return false
  if (!game.allies.some(u => u.type === type && u.hp > 0) && !previewHand(game).recruits.some(u => u.type === type)) return false
  game.orderTarget = type
  return true
}

export function previewHand(game, cardIds = game.selected, options) {
  return planHand(game,cardIds,false,options)
}

// Score alone is safe to use on a possible next-wave opening. No recruit
// reveal, target selection or inspection of the deck is needed.
export function scorePlay(game,{key,scoring,points,containsPair}) {
  const level=game.handLevels[key]
  const extraChips = scoreItemChips(game,scoring,key,containsPair)
  const score = handScore(key, level, points + extraChips)
  const rewardPercent=game.waveBonuses?.active?.firstScorePercent || 0
  const bonusSources=[...(rewardPercent?[{id:'wave-first-score',label:'波后奖励·下波首手',percent:rewardPercent}]:[]),
    ...scoreBuildBonuses(game,key).filter(row=>row.applied).map(row=>({id:row.id,label:row.name,percent:row.percent}))]
  const totalPercent=bonusSources.reduce((sum,row)=>sum+row.percent,0)
  if(totalPercent){score.baseTotal=score.total;score.rewardPercent=totalPercent;score.bonusSources=bonusSources;score.total=finalScore(score.chips,score.mult,totalPercent);score.rewardBonus=score.total-score.baseTotal}
  return {score,extraChips}
}

export function planHand(game, cardIds, reveal, {trace=true,secondary=null}={}) {
  const cards = selectedCards(game, cardIds)?.map(card => playedFace(game, card))
  if (!cards) return { name: '选择你的手牌', key: null, cost: 0, power: 0, recruits: [], scoringIds: [], combo: [], canDeploy: false, reason: '请选择 1–5 张手牌' }
  const { key, scoring, points, royal, containsPair, containsFlush } = scoringHand(cards)
  const hand = ORDER_BOOK[key], level = game.handLevels[key]
  const {score,extraChips} = scorePlay(game,{key,scoring,points,containsPair})
  const prepaid=game.paidHandsLeft>0,cost=prepaid?0:hand.cost
  const lead = leadingCard(scoring)
  const sourceSlot = card => slotOf(game.hand.find(c => c.id === card.id))
  const legacyCard = game.champion && !game.champion.pattern && scoring.find(c=>sourceSlot(c)===game.champion.slot)
  const signature = sourceSlot(legacyCard || lead)
  const returning = game.allies.length < FIELD_LIMIT && recalls(game.champion, { source:'card', pattern:key, cardSlot:signature })
  const grade = Math.max(gradeForScore(score.total),returning ? game.champion.grade : 0)
  const squad = DETACHMENTS[key]
  const variantRank = repeatedRank(key,scoring)
  const look = recruitLook(key,variantRank,grade)
  const statBonus = musterBonus(scoring)
  const house = key === 'fullHouse' || key === 'flushHouse'
  const supportingPair = house ? scoring.find(card => card.rank !== variantRank) : null
  const strengthDetail = supportingPair ? '三张 ' + variantRank + ' 贡献 ' + (3 * rankOf({rank:variantRank})) + '%，一对 ' + supportingPair.rank + ' 贡献 ' + (2 * rankOf(supportingPair)) + '%' : ''
  // The draw belongs to the accepted order's ordinal. Inspecting, reselecting, or reloading never rerolls it.
  let captainGrade = grade
  if (reveal) {
    let hash = seedNumber(game.seed + '/muster/' + game.stats.deploys)
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
    captainGrade = revealGrade(grade,((hash ^ (hash >>> 16)) >>> 0) / 4294967296 * 100)
  }
  look.name = recruitName(key,captainGrade)
  const echo = owns(game,'third-act') && (game.stats.deploys+1)%3 === 0
  const royalOrder = owns(game,'royal-command') && faceCount(cards)>=3
  const firstStar = Math.max(returning ? game.champion.level : 1, royalOrder ? 3 : 1 + Number(echo))
  const recruit = {...recruitIdentity(look.design,firstStar), name:look.name, variantRank, statBonus,
    cardId:lead.id, cardSlot:signature, pattern:key, grade:captainGrade}
  const present = game.allies.filter(u=>u.hp>0)
  const combo = []
  if (hand.secret && !game.discoveredHands.includes(key)) combo.push('首次打出将解锁' + hand.name + '研习')
  const bannerCardId = game.palmedCard && containsPair && owns(game,'iron-banner') &&
    scoring.find(card=>card.id===game.palmedCard.id)?.id
  if (owns(game,'iron-banner') && containsPair) combo.push(bannerCardId
    ? '铁壁旗手 · 改点计分，满血铁卫留一次治疗' : '铁壁旗手 · 领队得盾，铁卫恢复')
  if (echo) combo.push('第三幕 · 领队升星')
  if (royalOrder) combo.push('皇家密令 · 三星领队')
  const {recruits,reserve,trainer,xp,waiting} = muster(game,recruit)
  const buildPlan=planBuildPassives(game,{key,cards,scoring,cost,trainingXp:xp,waiting,trainer})
  const trainingXp=buildPlan.trainingXp
  const projected = [...present,...recruits]
  const type = projected.some(u=>u.type===game.orderTarget) ? game.orderTarget :
    projected.find(u=>u.type===recruit.type)?.type || projected[0]?.type || recruit.type
  const boosted = owns(game, 'flush-crown') && containsFlush
  const branch=activeBranch(game,key)
  const originalBonus=scaleBuildOrder(orderBonusFromScore(key,score.total,boosted),buildPlan.orderFactor)
  const bonus=branch ? scaleBuildOrder(orderBonusFromScore(key,score.total,boosted,branch),buildPlan.orderFactor) : originalBonus
  const overflow = reserve.length
  const recipients = [...present, ...recruits].filter(u => u.type === type)
  // Changing the selection can remove the incoming regiment or make it the primary.
  if (secondary && (game.doctrine!=='voice' || game.trickUsed || secondary===type ||
    !projected.some(u=>u.type===secondary))) secondary=null
  if(branch){
    const members=projected.filter(u=>(u.type===type || u.type===secondary) && u.echoUntil==null)
    if(key==='three'){
      const rangers=members.filter(u=>u.type==='ranger')
      branch.description+=rangers.length?' 本手预计受令游侠 '+rangers.length+' 名。':' 本手没有受令游侠，分支不生效。'
      if(branch.id==='volley' && rangers.length){
        const available=rangers.filter(u=>!game.combatLedger.volleyCharges?.[u.id]).length
        branch.description+=' 预计新增 '+available+' 支备箭。'
      }
    }else if(branch.id==='rescue'){
      branch.description+=' '+previewRescue(game.combatLedger,branch.value)
    }else if(branch.id==='hold')branch.description+=' 本手预计受令 '+members.length+' 名。'
  }
  const crown = royal ? recipients.filter(u => !u.crowned).sort((a,b) => rankOf(b) - rankOf(a))[0] : null
  if (boosted) combo.push('同花王冠 · 战令效果 +25%，每波首次五张计分同花尝试恢复 1 玩家生命')
  if (crown) combo.push('皇家加冕 · ' + crown.name + ' 生命、攻击与治疗 +50%')
  if (owns(game, 'red-echo') && scoring.some(card => card.suit === '♥')) combo.push('红心回响 · 满血留待交战')
  if (returning) combo.push('主将归队 · ' + championProgress(game.champion))
  let reason = ''
  if(game.pendingRecruit)reason='请先安置上手新兵'
  else if (!inCamp(game)) reason = '当前不能出牌'
  else if (game.handsLeft <= 0) reason = '本波出牌次数已用完'
  else if (game.energy < cost) reason = '军令不足'

  const returningCaptain=returning ? {...recruit,trainingXp:game.champion.xp} : undefined
  const {march,marchSuit}=captainOrder(game,scoring,type,secondary,returningCaptain)
  if (march) combo.push(marchSuit + 'K 御驾亲征 · ' + ROYAL_MARCHES[marchSuit].name + ' · ' + ROYAL_MARCHES[marchSuit].text)
  const power = Object.values(bonus).reduce((total, v) => total + v, 0)
  const captainType=returning?recruit.type:present.find(unit=>unit.id===game.champion?.unitId)?.type
  const captainEligible=hasBuildPassive(game,'captain-orders') && !!captainType && (captainType===type || captainType===secondary)
  const captainPercent=BUILD_PASSIVE_BY_ID['captain-orders'].effect.percent
  // A replacement can redirect the main order but not the puppet's echo.
  const captainBonus=captainEligible && captainType===type?scaleBuildOrder(bonus,1+captainPercent):null
  const echoCaptainBonus=captainEligible && captainType===secondary?scaleBuildOrder(echoOrderBonus(bonus),1+captainPercent):null
  const captainRow=buildPlan.rows.find(row=>row.id==='captain-orders')
  if(captainRow)Object.assign(captainRow,{eligible:captainEligible,applied:captainEligible,potential:{orderPercent:captainEligible?captainPercent:0},reason:captainEligible?(captainType===secondary?'副队主将按复令折半后':'主队主将按本手战令')+'逐项 +'+captainPercent*100+'%，行动间隔仍受下限限制。':'本手主将不在受令战团。'})
  const plan = { ...(branch?{branch,originalBonus}:{}),key, name: royal ? '皇家同花顺' : hand.name, level, order: hand.order, points, score, extraChips, waiting:!!waiting, returning, royalOrder, bonus, containsPair, containsFlush,
    ...(bannerCardId?{bannerCardId}:{}),scoringIds: scoring.map(card => card.id), target: type, targetCount: recipients.length, crownId: crown?.id, crownRecruit: recruits.indexOf(crown),
    cost, prepaid, power, grade, captainGrade, variantRank, look, statBonus, strengthDetail, profession:squad.name, count:squad.count, recruits, reserve, trainingXp, trainerName:trainer?.name, trainerId:trainer?.id, trainerRecruit:recruits.indexOf(trainer), march, marchSuit, actualUnits: recruits.length, overflow,buildPlan,captainBonus,
    ...(!reveal && secondary?{secondary}:{}),...(echoCaptainBonus?{echoCaptainBonus}:{}),description: describeBonus(bonus), combo, canDeploy: !reason, reason }
  if(trace) plan.scoreTrace=buildScoreTrace(game,plan,{cards,scoring,mode:reveal?'resolved':'preview'})
  return plan
}

export function recommendHand(game) {
  if (!canSelectHand(game) || (!game.paidHandsLeft && game.energy < 2)) return null
  let best = null, bestScore = -Infinity
  const targets = game.allies.filter(u => u.type === game.orderTarget && u.hp > 0)
  const numbers = Object.fromEntries(Object.keys(REGIMENTS).map(type => [type, game.allies.filter(u => u.type === type).length]))
  const first = targets[0], underFire = targets.some(u => u.hp < u.maxHp)
  // Reserve is optional. Compare the same training alternative at every
  // guaranteed grade, without rolling the recruit or committing a placement.
  const instructor = hasBuildPassive(game,'reserve-instructor')
  const xpRoom = Math.max(0,...game.allies.filter(u=>u.hp>0 && u.echoUntil==null).map(u=>999-(u.trainingXp || 0)))
  const consider = (index, ids) => {
    if (ids.length) {
      const hand = planHand(game,ids,false,{trace:false})
      if (hand.canDeploy) {
        const b = hand.bonus
        const strength = (b.force || 0) * (hand.target === 'healer' ? 2 : 1.6) +
          (b.shield || 0) * (hand.target === 'knight' || underFire ? .8 : .34) +
          (b.vitality || 0) * .72 + (b.haste || 0) * ((first?.atk || 20) + (first?.heal || 0)) / 22
        const stars = hand.recruits.reduce((sum, unit) => sum + unit.level, 0)
        const availableXp = hand.waiting ? trainingOffer(soldierValue(hand.reserve[0]),instructor) : hand.trainingXp
        const counts = { ...numbers }
        let balance = 0
        for (const member of hand.recruits) {
          const n = counts[member.type]++
          const needed = member.type === 'healer' ? 2 : member.type === 'knight' ? 3 : 4
          balance += n < needed ? 16 : -8
        }
        const score = (strength * (1 + Math.min(5, hand.targetCount) * .12) + stars * 16 * (1 + GRADES[Math.min(hand.grade,4)].boost / 100) * (1 + hand.statBonus / 100) + balance + Math.min(xpRoom,availableXp) * 8 + (hand.march ? 70 : 0) + (game.champion && !game.champion.unitId && hand.recruits.some(u=>recalls(game.champion,u)) ? 500 : 0) +
          (hand.crownId || hand.crownRecruit >= 0 ? 35 : 0)) / (1 + hand.cost * .13)
        if (score > bestScore || (score === bestScore && ids.length < best.length)) { bestScore = score; best = ids.slice() }
      }
    }
    if (ids.length < 5) for (let i = index; i < game.hand.length; i++) consider(i + 1, [...ids, game.hand[i].id])
  }
  consider(0, [])
  return best
}
