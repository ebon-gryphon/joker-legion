import { IRON_BANNER } from './campaignRules.js'
import { recordItemEvent } from './combatStats.js'
import { owns, trigger } from './gameState.js'
import { displayName } from './soldierIdentity.js'

const source = {system:'iron-banner',label:'铁壁旗手'}
const guard = unit => unit.side === 'ally' && unit.type === 'knight' && unit.echoUntil == null && unit.hp > 0 && !unit.dead

// Attach the promise to a soldier in the current wave. Replacing or consuming
// that soldier must not pass it to another member of the regiment.
function bannerIssued(ledger, id) {
  return ledger?.itemEvents?.find(event=>event.id===source.system && event.phase==='ready' &&
    event.triggered && event.quantity>0 && event.queuedTargetIds?.includes(id))
}

export function prepareIronBanner(game, leader, palmed, healUnit) {
  trigger(game,source.system,'领队护盾 · 铁卫救治')
  const targets = new Set(), queuedTargetIds = []
  const shield = leader ? IRON_BANNER.shield : 0
  let healed = 0
  if (leader) {
    leader.shield += shield
    targets.add(leader.id)
  }
  for (const unit of game.allies.filter(guard)) {
    if (unit.hp < unit.maxHp) {
      const gain = healUnit(game,unit,IRON_BANNER.heal,0,source)
      healed += gain
      if (gain>0) targets.add(unit.id)
    } else if (palmed && !bannerIssued(game.combatLedger,unit.id)) queuedTargetIds.push(unit.id)
  }
  const reason = (leader ? `${displayName(leader)}获得 ${shield} 护盾。` : '本手无在阵领队或集训接收者，不授盾。') +
    (queuedTargetIds.length ? `改点计分，${queuedTargetIds.length} 名满血铁卫各留一次本波受伤治疗（${IRON_BANNER.heal}）。` : '') +
    (!queuedTargetIds.length && !healed ? '没有可治疗的在阵伤兵。' : '')
  return {id:source.system,triggered:true,effective:shield>0 || healed>0,reason,
    ...(queuedTargetIds.length?{queuedTargetIds}:{}),
    effects:{shield,healed,targets:targets.size}}
}

// Rescue and Red Echo resolve first. If they filled the wound, save the
// banner for another hit. Even a partial heal consumes the entire promise.
export function ironBannerOnInjury(game, unit, delay, healUnit) {
  const ledger = game.combatLedger
  if (game.phase!=='battle' || !ledger?.started || ledger.ended || !guard(unit) ||
      unit.hp>=unit.maxHp || !game.allies.includes(unit) || !owns(game,source.system)) return
  const issued = bannerIssued(ledger,unit.id)
  if (!issued || ledger.itemEvents.some(event=>event.id===source.system &&
      event.phase==='battle' && event.targetIds.includes(unit.id))) return
  const order = ledger.orders.find(row=>row.id===issued.orderId)
  const item = order?.scoreTrace?.items.find(row=>row.id===source.system)
  if (!item?.quantity || !item.actual?.triggered || !item.actual.queuedTargetIds?.includes(unit.id)) return
  const healed = healUnit(game,unit,IRON_BANNER.heal,delay,source)
  recordItemEvent(game,{id:source.system,quantity:issued.quantity,triggered:true,effective:healed>0,
    reason:`第 ${issued.orderOrdinal} 手留存的旗手治疗了${displayName(unit)}。`,effects:{healed,targets:1}},
    {orderId:issued.orderId,orderOrdinal:issued.orderOrdinal,targetIds:[unit.id]})
}
