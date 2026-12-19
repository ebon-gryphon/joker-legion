import {pendingMerge,quickFusionOffer} from './recruitOrder.js'
import {transferSkillLabel} from './forge.js'
import {BUILD_PASSIVE_BY_ID,hasBuildPassive} from './buildPassives.js'
import {copies} from './gameState.js'
import {diamondGold} from './itemEffects.js'
import {signatureOf, SIGNATURES} from './signature.js'
import {activeProfessionJobs, usesHealingPower} from './professionFusion.js'
import {activeLessons,LESSONS,soldierValue,trainingPreview,VETERAN_MARKS} from './training.js'

// Compare the two placement choices before the common order is applied.
// Use the revealed contract, including its real grade, without replaying a hand.
export function growthCompare(game,targetId) {
  const pending=game.pendingRecruit
  const target=game.allies.find(u=>u.id===targetId && u.hp>0 && !u.dead && u.echoUntil==null)
  if(game.phase!=='ready' || !target || !pending)return null
  const instructor=pending.source!=='enlist' && hasBuildPassive(game,'reserve-instructor')
  const factor=instructor ? 1+BUILD_PASSIVE_BY_ID['reserve-instructor'].effect.percent : 1
  const training=trainingPreview(game,target,Math.floor(soldierValue(pending.unit)*factor))
  const merge=pendingMerge(game,targetId)
  if(!merge)return {training,merge}
  const {kind,result}=merge
  const fusion={
    xp:result.trainingXp-(target.trainingXp || 0),
    atk:result.atk-target.atk,
    hp:result.maxHp-target.maxHp,
    heal:(result.heal || 0)-(target.heal || 0),
  }
  const spendsWhistle=kind==='drill' && copies(game,'training-whistle')>0
  let transfer=''
  if(kind==='profession')transfer=transferSkillLabel(target,pending.unit)
  else if(kind==='drill')transfer='同职传授 · 无新增职业或传承'
  else if(kind==='ascend'){
    const previous=activeLessons(target)
    const learned=activeLessons({...target,...result}).filter(id=>!previous.includes(id))
    transfer=learned.length?'新增传承 · '+learned.map(id=>LESSONS[id].name).join('、'):'无新增职业或传承'
  }
  return {training,merge,fusion,transfer,spendsWhistle}
}

// A suggestion opens the same read-only comparison as picking this recipient.
// It must never commit a placement or assume a future order payout.
export function placementIdea(game){
  if(game.phase!=='ready' || !game.pendingRecruit)return null
  const army=game.allies.filter(u=>u.hp>0 && !u.dead && u.echoUntil==null)
  const captain=army.find(u=>u.id===game.champion?.unitId)
  const donor=game.pendingRecruit.unit
  if(usesHealingPower(donor)){
    const paladin=game.doctrine==='escape' && !army.some(u=>signatureOf(game,u))
    const missing=captain && !army.some(usesHealingPower)
    if(paladin || missing){
      let aid=null
      for(const u of army){
        if(activeProfessionJobs(u).length!==1)continue
        const {merge}=quickFusionOffer(game,u.id)
        if(merge?.kind!=='profession')continue
        const result={...u,...merge.result}
        if(paladin && signatureOf(game,result))
          return {action:'fusion',unit:u,cost:merge.cost,reason:'组成'+SIGNATURES.escape.name}
        if(missing && u!==captain && usesHealingPower(result) && (!aid || aid.unit.range<u.range))
          aid={action:'fusion',unit:u,cost:merge.cost,reason:'队友补治疗'}
      }
      if(aid)return aid
    }
  }
  if(!captain || captain.trainingXp<VETERAN_MARKS.at(-1))return null
  const unit=army.reduce((best,u)=>u.trainingXp<best.trainingXp?u:best,captain)
  if(unit===captain || unit.trainingXp>=VETERAN_MARKS.at(-1))return null
  const gain=growthCompare(game,unit.id)?.training
  return gain?.xp ? {action:'training',unit,gain,reason:'主将已到最高历练等级'} : null
}

// A pending recruit has not issued its order yet. Keep any prospective
// diamond payment separate from the gold usable to accept a paid merge.
export function fusionBudget(game,cost){
  const offer=game.pendingRecruit
  if(!offer || offer.source==='enlist' || !cost)return null
  const pending=copies(game,'diamond-bank')
    ? diamondGold(offer.cards.filter(c=>offer.preview.scoringIds.includes(c.id))) : 0
  return {left:Math.max(0,game.gold-cost),due:Math.max(0,cost-game.gold),pending}
}
