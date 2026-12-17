export const LIFELINE = Object.freeze({threshold:.5, shield:.12, retreat:36})

// The first non-lethal pull belongs to this wave. The existing unit.lifeline
// flag still guards the next fatal strike, including after a mid-wave reload.
export function braceLifeline(game,unit) {
  if (!unit.lifeline || game.phase!=='battle' || unit.side!=='ally' || unit.dead || unit.hp<=0 || unit.hp>=unit.maxHp*LIFELINE.threshold ||
      game.tacticsReport.lifeline || unit.echoUntil!=null || !game.allies.includes(unit)) return
  const shield=Math.max(1,Math.round(unit.maxHp*LIFELINE.shield))
  const retreat=Math.max(0,Math.min(LIFELINE.retreat,unit.x-60))
  unit.x-=retreat
  unit.shield=(unit.shield || 0)+shield
  game.tacticsReport.lifeline={unitId:unit.id,shield,retreat,saved:false}
  return shield
}

export function validLifeline(report,doctrine) {
  const row=report?.lifeline
  return row===undefined || (doctrine==='escape' && typeof row?.unitId==='string' && row.unitId.length>0 &&
    typeof row.saved==='boolean' && Number.isSafeInteger(row.shield) && row.shield>=0 &&
    Number.isFinite(row.retreat) && row.retreat>=0 && row.retreat<=LIFELINE.retreat &&
    (row.shield>0 || row.saved && row.retreat===0))
}
