import {deckFaces,slotOf,faceOf} from './gameState.js'
import {scoringHand} from './orders.js'
import {scorePlay} from './handPlan.js'
import {CHIP_ITEMS} from './itemTrace.js'
import {gradeForScore,GRADES} from './quality.js'

// Count physical slots in the public, edited deck. Never ask which seven
// cards will be dealt or take a peek at the next shuffle.
export function sleevePlan(game,id) {
  if(game.doctrine!=='sleeve' || game.phase!=='shop' || (game.trickUsed && game.keptCardId!==id))return null
  const card=game.hand.find(c=>c.id===id)
  if(!card)return null
  const rest=deckFaces.filter(s=>s!==slotOf(card)).map(s=>game.cardEdits[s] || s)
  const partners=rest.filter(face=>face.slice(1)===card.rank)
  const view={wave:game.wave+1,handLevels:game.handLevels,jokers:game.jokers,
    waveBonuses:{active:game.waveBonuses.next},buildPassives:game.buildPassives}
  // An opening pair can score differently depending on the second suit.
  // Extra copies of the same face count towards availability, not this range.
  const pairs=[...new Set(partners)].map(face=>scoringHand([card,{rank:card.rank,suit:face[0]}]))
  const high=scorePlay(view,scoringHand([card])).score.total
  const trial=jokers=>pairs.map(pair=>scorePlay({...view,jokers},pair).score.total)
  const before=trial(view.jokers)
  const range=scores=>{
    const lo=Math.min(...scores),hi=Math.max(...scores)
    return lo===hi?String(lo):lo+'–'+hi
  }
  const offers={}
  for(const item of game.shop) {
    if(!pairs.length || !CHIP_ITEMS.includes(item) || game.soldShop.includes(item))continue
    const owned=game.jokers.find(j=>j.id===item)
    const added={id:item,quantity:owned?(owned.quantity ?? 1)+1:1}
    const after=trial([...game.jokers.filter(j=>j!==owned),added])
    if(!after.some((n,i)=>n>before[i]))continue
    const floor=gradeForScore(Math.min(...after))
    const lifted=floor>gradeForScore(Math.min(...before))
    offers[item]='若首手成对 '+range(before)+' → '+range(after)+(lifted?' · 至少'+GRADES[floor].name:'')
  }
  return {id,face:faceOf(card),original:card.baseFace,rankCount:partners.length,
    suitCount:rest.filter(f=>f[0]===card.suit).length,total:rest.length,
    high,pair:pairs.length?range(before):null,offers}
}
