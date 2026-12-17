import { REGIMENTS, leadingCard } from './orders.js'
import { professionJobs } from './professionFusion.js'

// Only the current full-roster hand supplies a lead. A shop enlistment or
// two veterans in the workshop have no hand to match.
function hasOtherPartner(game, id) {
  return game.allies.some(u => u.id !== id && u.hp > 0 && !u.echoUntil && professionJobs(u).length > 1)
}

function needsLead(game, leader, kind) {
  return (kind === 'profession' || (kind === 'promote' && professionJobs(leader).length > 1)) &&
    hasOtherPartner(game, leader.id)
}

export function materialMatch(game, leader, donor, kind) {
  const pending = game.pendingRecruit
  if (!pending || pending.unit.id !== donor.id || pending.source === 'enlist') return null
  if (!needsLead(game, leader, kind)) return null
  // Read the saved played faces (including rank shifts) in selection order.
  // Cosmetic score-trace rows on older saves need not be present.
  const lead = leadingCard(pending.cards.filter(c => pending.preview.scoringIds.includes(c.id)))
  const regiment = REGIMENTS[leader.type]
  if (!regiment || !lead) return null
  return { lead, regiment, matched:lead.suit === regiment.suit }
}

// Keep the buttons in hand order even after the player changes the tie-break.
export function leadOptions(game, plan) {
  if (!plan?.overflow || !hasOtherPartner(game)) return null
  const cards = plan.scoreTrace?.scoringCards
  const lead = leadingCard(cards)
  if (!lead) return null
  const tied = cards.filter(c => c.rank === lead.rank)
    .sort((a,b) => game.hand.findIndex(c => c.id === a.id) - game.hand.findIndex(c => c.id === b.id))
  const regiment = Object.values(REGIMENTS).find(r => r.suit === lead.suit)
  const present = game.allies.some(u => u.hp > 0 && !u.echoUntil && REGIMENTS[u.type]?.suit === lead.suit)
  const choices = new Set(tied.map(c => c.suit)).size > 1 ? tied : [lead]
  return { lead, tied:choices, regiment, present }
}

// Preview the contract at its visible grade, never roll a recruit or peek at
// its talents. Pass in the workshop's classifier to avoid a forge import cycle.
export function previewLead(game, plan, mergeKind) {
  const choice = leadOptions(game, plan)
  const donor = plan?.reserve?.[0]
  if (!choice || !donor) return null
  const affected = game.allies.filter(u => u.hp > 0 && !u.echoUntil && needsLead(game, u, mergeKind(u, donor)))
  const cards = choice.tied.map(card => ({
    card,
    regiment: Object.values(REGIMENTS).find(r => r.suit === card.suit),
    matches: affected.filter(u => REGIMENTS[u.type]?.suit === card.suit),
  }))
  const current = cards.find(c => c.card.id === choice.lead.id)
  return { ...choice, affected, cards, current,
    alternative: cards.find(c => c !== current && c.matches.length),
    mayAscend: donor.grade < 4 && affected.some(u => u.grade === 4) }
}

// Equivalent to choosing the tied card first. Do not reorder kickers or
// unrelated scoring cards, draw a new card, or store a second lead in the save.
export function preferLead(ids, cards, id) {
  const lead = leadingCard(cards)
  if (!lead || lead.id === id || !cards.some(c => c.id === id && c.rank === lead.rank)) return ids
  return ids.map(key => key === lead.id ? id : key === id ? lead.id : key)
}
