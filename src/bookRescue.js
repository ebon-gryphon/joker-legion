import {displayName} from './soldierIdentity.js'

const healthThreshold = .5
const source = {system:'book-rescue', label:'牌谱·救护'}
export const rescueDescription = amount =>
  '列盾后留下救护令。本波首名实际受伤后仍存活且生命低于 '+healthThreshold*100+'% 的上阵友军恢复 '+amount+' 生命，每波限一次。'

function currentOrder(ledger) {
  return ledger?.bookEvents?.find(row => row.id==='rescue' &&
    ['armed','used','invalid','legacy-used'].includes(row.rescueState))
}

export function previewRescue(ledger, value) {
  const previous=currentOrder(ledger)
  if (!previous) return '本手将签发救护令。'
  if (previous.rescueState!=='armed') return '本波救护机会已关闭，本手不再签发。'
  return previous.value>=value ? '本波已持有相同或更高等级的救护令，本次不叠加。' : '本手将强化现有救护令，仍限一次。'
}

export function issueRescue(ledger, row) {
  const previous=currentOrder(ledger)
  if (previous && (previous.rescueState!=='armed' || previous.value>=row.value)) {
    row.rescueState='duplicate'
    return
  }
  if (previous) previous.rescueState='superseded'
  row.rescueState='armed'
}

export function expireRescue(ledger) {
  const row=currentOrder(ledger)
  if (row?.rescueState==='armed') row.rescueState='expired'
}

// Called at the damage event that actually took HP, before on-hit talents.
export function rescueOnInjury(game, unit, attacker, healUnit) {
  if (game.phase!=='battle' || unit.side!=='ally' || unit.echoUntil!=null ||
      unit.hp<=0 || unit.hp>=unit.maxHp*healthThreshold || !game.allies.includes(unit)) return
  const row=currentOrder(game.combatLedger)
  if (row?.rescueState!=='armed') return
  row.rescueState='used'
  row.patient=unit.id
  row.patientName=displayName(unit)
  row.triggeredAt=game.waveTime
  row.injury={hp:unit.hp,maxHp:unit.maxHp,source:attacker?.id || attacker?.system || null}
  row.healed=healUnit(game,unit,row.value,0,source)
}

export function describeRescue(row) {
  switch (row.rescueState) {
    case 'armed': return '救护令已签发，等待战斗中的合格伤员。'
    case 'expired': return '本波没有符合条件的伤员，实际治疗 0。'
    case 'duplicate': return '本波已有救护令，本次未叠加。'
    case 'superseded': return '本手救护令已由更高等级接替，本波仍限一次。'
    case 'used': return source.label+' · '+row.patientName+' · '+row.triggeredAt.toFixed(1)+' 秒 · 实际治疗 '+Number(row.healed.toFixed(2))
    case 'invalid': return '救护记录不完整，本波不再补发。'
    default: return row.reason || '旧制救护 · 实际治疗 '+Number(row.healed.toFixed(2))
  }
}

// Old orders either healed in camp or explicitly recorded zero. Never pay an old heal twice.
// Isolate damaged rescue metadata so other soldiers, orders and battle records can still resume.
export function restoreRescueLedger(ledger) {
  if (!Array.isArray(ledger?.bookEvents)) return
  const rows=ledger.bookEvents.filter(row=>row?.id==='rescue')
  if (!rows.length) return
  const legacy=[]
  for (const row of rows) {
    if (row.rescueState===undefined && ledger.ended) continue
    if (row.rescueState===undefined && row.healed>0 && typeof row.patient==='string') {
      row.rescueState='legacy-used'
    } else if (row.rescueState===undefined && row.healed===0 && row.reason==='上阵友军无需治疗，实际治疗 0。') {
      legacy.push(row)
    } else if (!validRescueRow(row)) {
      row.rescueState='invalid'
      delete row.patient
      delete row.patientName
      delete row.triggeredAt
      delete row.injury
      row.healed=0
      row.reason=''
    }
  }
  // In a partially damaged save, evidence of consumption wins over a pending charge.
  let armed=null
  const paid=Array.isArray(ledger.systems) && ledger.systems.some(s=>s?.id===source.system && s.healed>0)
  const closed=paid || rows.some(row=>['used','legacy-used','invalid'].includes(row.rescueState))
  for (const row of rows.filter(row=>row.rescueState==='armed')) {
    if (closed || armed) row.rescueState='invalid'
    else if (ledger.ended) row.rescueState='expired'
    else armed=row
  }
  for (const row of legacy) {
    row.reason=''
    if (paid) row.rescueState='duplicate'
    else issueRescue(ledger,row)
  }
}

export function validRescueRow(row) {
  if (row.rescueState==='used') return typeof row.patient==='string' && typeof row.patientName==='string' &&
    Number.isFinite(row.triggeredAt) && row.triggeredAt>=0 && Number.isFinite(row.healed) && row.healed>0 &&
    Number.isFinite(row.injury?.hp) && row.injury.hp>0 && Number.isFinite(row.injury.maxHp) &&
    row.injury.hp<row.injury.maxHp*healthThreshold &&
    row.healed<=row.injury.maxHp-row.injury.hp
  if (row.rescueState==='legacy-used') return Number.isFinite(row.healed) && row.healed>0 && typeof row.patient==='string'
  return ['armed','expired','duplicate','superseded','invalid'].includes(row.rescueState) &&
    row.healed===0 && row.patient==null && row.triggeredAt==null && row.injury==null
}
