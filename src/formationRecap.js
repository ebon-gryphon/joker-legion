// Both counters are capped by remaining health + shield in combatActions.
// Armor, enemy protection and other modifiers still resolve afterwards.
const effects = {
  guard: { key: 'prevented', label: '铁卫直击减免', note: '不减溅射与轰击',
    roles: ['knight'], missing: '本波没有铁卫参战' },
  hunt: { key: 'extraDamage', label: '对后排直击增伤', note: '仅游侠、术士普攻',
    roles: ['ranger', 'mage'], missing: '本波没有游侠或术士参战' },
  spread: { key: 'prevented', label: '溅射与轰击减免', note: '常规治疗量 −20%' },
}

export function formationRecap(report) {
  if (!report?.started || !Object.hasOwn(effects, report.formation)) return null
  const effect = effects[report.formation]
  const amount = report.tacticsReport?.[effect.key]
  if (!Number.isFinite(amount) || amount < 0) return null
  let note = effect.note
  if(report.tacticsReport.guardLine==='unled')note='铁卫全兼修，最后一手未给铁卫列盾'
  if(report.tacticsReport.guardLine==='ordered')note='最后一手对子列盾生效 · 只减直击'
  if (amount === 0 && effect.roles && report.ended && !report.partial) {
    const fought = report.units.filter(unit => unit.participated)
    if (fought.length && !fought.some(unit => effect.roles.includes(unit.type))) note = effect.missing
  }
  const value = amount > 0 && amount < .1 ? '<0.1' : String(Number(amount.toFixed(1)))
  return {label: effect.label, value, note}
}
