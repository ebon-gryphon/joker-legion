import { HOSTILE } from './tactics.js'
import { isBoss } from './bossRules.js'

// The false card marks the living front at cast time. Only an enemy already
// behind it can be pulled back. Close targets and bosses keep their old stop.
export function lurePlan(game, enemy) {
  if (!enemy || enemy.hp <= 0 || enemy.dead) return null
  const front = game.allies.reduce((lead, unit) =>
    unit.hp > 0 && !unit.dead && (!lead || unit.x > lead.x) ? unit : lead, null)
  if (!front) return null
  const recall = enemy.x < front.x && !isBoss(enemy.type)
  const toX = Math.min(recall ? 1000 : enemy.x, front.x + 25)
  return {front, toX, toY:front.y, recall}
}

// Only offer the shortcut for a real threat behind the line. Keep the roster
// and simulation order unchanged, including ties between the two wings.
export function recallTarget(game) {
  if (game.phase!=='battle' || game.doctrine!=='scarlet' || game.trickUsed) return null
  let closest=null
  for (const unit of game.enemies) {
    if ((!closest || unit.x<closest.x) && lurePlan(game,unit)?.recall) closest=unit
  }
  return closest
}

export function validLure(event,doctrine) {
  return event===undefined || (doctrine==='scarlet' && !!event &&
    typeof event.unitId==='string' && /^enemy-\d+$/.test(event.unitId) &&
    typeof event.type==='string' && Object.hasOwn(HOSTILE,event.type) &&
    typeof event.recall==='boolean' && !(event.recall && isBoss(event.type)))
}

// Identify the fate of the actual target, never credit the lure with damage.
export function lureOutcome(game,ledger) {
  const id=game.tacticsReport.lure.unitId
  if (ledger.creditedKills.includes(id)) return 'killed'
  const loss=game.lifeEvents.find(e=>e.unitId===id && (e.kind==='loss' || e.kind==='failure'))
  if (loss?.source?.includes('breach')) return 'breached'
  if (game.waveTimeout?.unitIds?.includes(id)) return 'timeout'
  return ledger.ended ? 'unresolved' : 'active'
}

export const LURE_RESULTS=Object.freeze({
  killed:'已被击退', breached:'仍然突破', timeout:'超时仍在场', active:'仍在交战', unresolved:'未确认去向',
})
