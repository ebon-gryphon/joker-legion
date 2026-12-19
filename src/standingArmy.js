// Orders and commissions can modify the same four attributes as permanent training.
const attributes = ['maxHp', 'atk', 'heal', 'period']

export function lastingStat(unit, key) {
  return (unit[key] || 0) - (unit.waveBonus?.[key] || 0)
}

export function waveChange(unit, change) {
  const before = attributes.map(key => unit[key] || 0)
  change()
  for (const [i,key] of attributes.entries()) {
    const delta = (unit[key] || 0) - before[i]
    if (delta) {
      unit.waveBonus ??= {}
      unit.waveBonus[key] = (unit.waveBonus[key] || 0) + delta
    }
  }
}

export function restedSoldier(unit) {
  const rested = { ...unit }
  for (const key of attributes) rested[key] = lastingStat(unit,key)
  for (const key of ['talentHit','waveBonus','echoUntil','mirrorUntil','command','commandHands','crowned','marching','royalWard','royalStars',
    'legendGuard','lifeline','aim','motion','impactAt','lure']) delete rested[key]
  return Object.assign(rested, { hp:rested.maxHp, shield:0, attacks:0, cooldown:0, hitTimer:0, attackTimer:0, skillCharge:0 })
}

export const MIN_ORDER_PERIOD=.35

// Numeric part only. Calling this cannot issue a second order or replay an item.
export function addOrderStats(unit, bonus) {
  unit.shield = (unit.shield || 0) + (bonus.shield || 0)
  unit.atk += bonus.force || 0
  if (unit.type === 'healer') unit.heal += bonus.force || 0
  unit.maxHp += bonus.vitality || 0
  unit.hp += bonus.vitality || 0
  if (bonus.haste) {
    const previous = unit.period
    unit.period = Math.max(MIN_ORDER_PERIOD, unit.period * (1 - bonus.haste / 100))
    unit.cooldown *= unit.period / previous
  }
}
