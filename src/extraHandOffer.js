import {buyExtraHand, extraHandPrice, playedFace, selectedCards} from './deck.js'
import {inCamp, owns} from './gameState.js'
import {previewHand, recommendHand} from './handPlan.js'
import {availableHands, growthOption} from './handRoutes.js'
import {diamondGold} from './itemEffects.js'
import {QUALITIES} from './quality.js'
import {REGIMENTS} from './orders.js'
import {FUSION_COST} from './forge.js'

// Only at the end of normal play. The usual purchase button still works
// independently, including if the player already has a selection.
function atDecision(g){
  return inCamp(g) && !g.pendingRecruit && !g.selected.length && !g.paidHandsLeft &&
    (!g.handsLeft || g.energy<2)
}

function offer(g,ids,route){
  const plan=previewHand(g,ids,{trace:false})
  if(!plan.canDeploy || !plan.prepaid || !plan.targetCount)return null
  const cards=selectedCards(g,ids).map(c=>playedFace(g,c))
  const scored=cards.filter(c=>plan.scoringIds.includes(c.id))
  const earned=owns(g,'diamond-bank') ? diamondGold(scored) : null
  const growth=growthOption(g,plan)
  // Placement is made before the order's diamond payout. Never include
  // that prospective income in the cost check for the material.
  const blocked=plan.overflow && !growth && g.gold<FUSION_COST &&
    growthOption(Object.create(g,{gold:{value:FUSION_COST}}),plan)?.kind==='profession'
  let placement='入阵'
  if(plan.overflow)placement=blocked?'满编 · 首副职还差 '+(FUSION_COST-g.gold)+' 金':
    growth ? '满编 · 按保底可'+growth.result+(growth.price?'（另付 '+growth.price+' 金）':'') : '满编 · 需安置'
  return {route,ids,earned,placement,hand:plan.name,score:plan.score.total,
    profession:plan.profession,grade:QUALITIES[plan.grade].name,
    order:REGIMENTS[plan.target].name+' · '+plan.description,
    faces:cards.map(c=>({rank:c.rank,suit:c.suit,extra:!plan.scoringIds.includes(c.id)}))}
}

export function extraHandOffer(g){
  if(!atDecision(g))return null
  const price=extraHandPrice(g)
  const banked=g.combatLedger.itemEvents.reduce((n,e)=>n+(e.id==='diamond-bank' && e.effective ? e.effects.gold : 0),0)
  const quote={wave:g.wave,ordinal:g.stats.deploys,bought:g.handsBought,price,balance:g.gold,
    discounted:owns(g,'silver-pass'),banked,options:[]}
  if(g.gold<price)return quote

  // Use the original hint and the score-only alternative on the exact rack.
  // Silver passes affect price alone. No simulated purchase, draw or reveal.
  const paid=Object.create(g,{gold:{value:g.gold-price},handsLeft:{value:g.handsLeft+1},paidHandsLeft:{value:1}})
  const hint=recommendHand(paid)
  if(!hint)return null
  const first=offer(paid,hint,'hint')
  if(!first)return null
  quote.options.push(first)
  const hands=availableHands(paid)
  const top=hands[0]
  if(top && (top.plan.score.total>first.score || top.plan.profession!==first.profession)){
    quote.options.push(offer(paid,top.ids,'score'))
  }else if(first.earned!==null){
    const bank=hands.map(h=>({h,gold:diamondGold(selectedCards(paid,h.ids).map(c=>playedFace(paid,c)))}))
      .sort((a,b)=>b.gold-a.gold)[0]
    if(bank && bank.gold>first.earned)quote.options.push(offer(paid,bank.h.ids,'bank'))
  }
  return quote
}

// Buy only the requested hand. The subsequent action can be changed,
// discarded, re-targeted or left unused, just as with the normal button.
export function buyAndSelect(g,quote,route){
  if(!quote || !atDecision(g))return false
  const fresh=extraHandOffer(g)
  const option=fresh?.options.find(o=>o.route===route)
  if(!option || JSON.stringify(fresh)!==JSON.stringify(quote))return false
  if(!buyExtraHand(g,fresh.price))return false
  g.selected=option.ids.slice()
  return true
}
