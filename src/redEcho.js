import { RED_ECHO_HEAL } from './campaignRules.js'
import { recordItemEvent } from './combatStats.js'
import { owns, trigger } from './gameState.js'
import { displayName } from './soldierIdentity.js'

const source = {system:'red-echo',label:'红心回响'}
const eligible = unit => unit.side === 'ally' && unit.echoUntil == null && unit.hp > 0 && unit.hp < unit.maxHp

export function prepareRedEcho(game, hearts, healUnit) {
  trigger(game, source.system, `计分红心 ×${hearts} · 满血留待交战`)
  const targets = new Set()
  let healed = 0, queued = hearts
  while (queued > 0) {
    const weakest = game.allies.filter(eligible).sort((a,b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    if (!weakest) break
    const gain = healUnit(game, weakest, RED_ECHO_HEAL, 0, source)
    if (gain <= 0) break
    healed += gain
    targets.add(weakest.id)
    queued-- // A partial heal spends its entire heart.
  }
  const reason = (healed > 0 ? '战前按实际缺血治疗。' : '全员满血，战前有效治疗为 0。') +
    (queued ? `本波留存 ${queued} 次治疗，友军受伤存活后每次用一次。` : '')
  return {id:source.system,triggered:true,effective:healed>0,reason,effects:{healed,targets:targets.size,queued}}
}

// The resolved hand issues whole heals. Each combat event spends one. Both live
// in the wave ledger, so a reload never has to rebuild a queue from the deck.
function nextCharge(ledger) {
  const spent = new Map()
  for (const event of ledger.itemEvents || []) {
    if (event.id === source.system && event.phase === 'battle')
      spent.set(event.orderId,(spent.get(event.orderId) || 0) + 1)
  }
  for (const order of ledger.orders) {
    const trace = order.scoreTrace
    const item = trace?.items.find(row => row.id === source.system)
    const queued = item?.actual?.effects.queued
    // Legacy hands have no queued count. Do not retroactively grant charges
    // or accept a corrupt count larger than the number of scoring hearts.
    if (!item?.actual?.triggered || !item.quantity || !Number.isSafeInteger(queued) ||
        queued <= (spent.get(order.id) || 0) || queued > trace.scoringCards.filter(card => card.suit === '♥').length) continue
    const issued = ledger.itemEvents?.find(e => e.id === source.system && e.phase === 'ready' && e.orderId === order.id)
    if (issued?.triggered && issued.effects.queued === queued) return issued
  }
}

export function redEchoOnInjury(game, unit, delay, healUnit) {
  const ledger = game.combatLedger
  if (game.phase !== 'battle' || !ledger?.started || ledger.ended || !eligible(unit) ||
      !game.allies.includes(unit) || !owns(game,source.system)) return
  const issued = nextCharge(ledger)
  if (!issued) return
  const healed = healUnit(game,unit,RED_ECHO_HEAL,delay,source)
  recordItemEvent(game,{id:source.system,quantity:issued.quantity,triggered:true,effective:healed>0,
    reason:`第 ${issued.orderOrdinal} 手留存的红心治疗了${displayName(unit)}。`,effects:{healed,targets:1}},
    {orderId:issued.orderId,orderOrdinal:issued.orderOrdinal,targetIds:[unit.id]})
}
