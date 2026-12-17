import {extraHandPrice,playedFace,printCards,printingCost,selectedCards} from './deck.js'
import {faceOf,owns} from './gameState.js'
import {availableHands} from './handRoutes.js'
import {previewHand} from './handPlan.js'
import {diamondGold} from './itemEffects.js'
import {QUALITIES} from './quality.js'

function quote(game,ids) {
  const plan=previewHand(game,ids,{trace:false})
  const cards=selectedCards(game,ids).map(c=>playedFace(game,c))
  const scoring=cards.filter(c=>plan.scoringIds.includes(c.id))
  return {
    faces:cards.map(faceOf),name:plan.name,score:plan.score.total,profession:plan.profession,
    floor:QUALITIES[plan.grade].name,cost:plan.cost,overflow:!!plan.overflow,
    gold:owns(game,'diamond-bank') ? diamondGold(scoring) : null,
  }
}

export function printTrial(game,sourceId,targetIds) {
  if(game.phase!=='ready' || game.pendingRecruit || !Array.isArray(targetIds) || !targetIds.length)return null
  const price=printingCost(game,targetIds.length)
  // Let the real press handle palmed cards, already edited slots and legality.
  // Give this private scratchpad only the quoted fee so a shortfall can still
  // be explained. Even its log and sequence counter are local to the quote.
  const press={
    phase:game.phase,hand:game.hand.map(c=>({...c})),cardEdits:{...game.cardEdits},
    palmedCard:game.palmedCard && {...game.palmedCard},
    gold:price,printsLeft:game.printsLeft,printsBudget:game.printsBudget,
    sequence:0,time:0,logs:[],
  }
  if(!printCards(press,sourceId,targetIds))return null
  const view=Object.create(game,{
    hand:{value:press.hand},palmedCard:{value:press.palmedCard},cardEdits:{value:press.cardEdits},
  })
  // Search scored cards only, including hands that would require a paid play.
  // Requote both sides with the real hand budget before showing the result.
  const unlocked=Object.create(view,{handsLeft:{value:1},paidHandsLeft:{value:1}})
  const [sample]=availableHands(unlocked,cards=>cards.some(c=>targetIds.includes(c.id)))
  if(!sample)return null
  const {ids}=sample
  const before=quote(game,ids),after=quote(view,ids)
  const extra=!game.handsLeft || game.energy<after.cost ? extraHandPrice(game) : 0
  const shortfall=Math.max(0,price+extra-game.gold)
  return {ids,before,after,price,extra,shortfall,affordable:!shortfall}
}
