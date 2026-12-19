export const RUSH_RADIUS = 90

// Apply the same modifiers to primary, inherited and mirrored field healing.
// Other sources (rescue orders, items and triggered skills) call healUnit directly.
export function regularHealing(game, amount) {
  const finale = game.tacticsReport?.finale
  const normal = amount * (game.formation === 'spread' ? .8 : 1)
  return finale?.id === 'rush' ? normal * finale.healing : normal
}

function rushTarget(enemies, target, distance) {
  if (target.hp > 0) return target
  let closest = null, best = Infinity
  for (const enemy of enemies) {
    if (enemy.hp <= 0 || enemy.dead || enemy.breached || enemy.timedOut) continue
    const gap = distance(target, enemy)
    if (gap <= RUSH_RADIUS && gap < best) {
      closest = enemy
      best = gap
    }
  }
  return closest
}

// One charge per basic attack, even if there is no living target left nearby.
// The ordinary action has already been tallied. Only add this hit's actual HP
// damage to the regiment; damageUnit handles individual attribution and kills.
export function rushStrike(game, unit, target, flight, damageUnit, distance) {
  const finale = game.tacticsReport?.finale
  if (finale?.id !== 'rush' || game.phase !== 'battle' || unit.echoUntil != null || unit.hp <= 0) return
  const member = finale.members.find(row => row.id === unit.id)
  if (!member || member.used >= finale.strikes) return
  member.used++
  const foe = rushTarget(game.enemies, target, distance)
  if (!foe) return
  const shield = foe.shield || 0
  const dealt = damageUnit(game, foe, Math.round(unit.atk * finale.factor), flight, unit)
  member.damage += dealt
  member.absorbed += shield - (foe.shield || 0)
  game.waveReport[unit.type].damage += dealt
}
