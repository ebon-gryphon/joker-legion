import { ROYAL_MARCHES } from './jobs.js'

// Promotions add a fixed step. Recruitment stars and earned training keep their own curves.
export const CAPTAIN = Object.freeze({
  starHealth:60, starPower:10, marchXp:8, valorXp:15,
  power:.5, shield:.18, valorTargets:4, valorDamage:.85, valorHeal:.08,
})

export function fieldCaptain(game) {
  const id=game.champion?.unitId
  return id && game.allies.find(u=>u.id===id && u.hp>0 && !u.dead && u.echoUntil==null)
}

// Pass scored faces, never all selected cards. The recipient is final only after placement.
export function captainOrder(game, scoring, target, secondary, captain=fieldCaptain(game)) {
  const receives=!!captain && (captain.type===target || captain.type===secondary)
  const king=scoring.find(card=>card.rank==='K')
  const march=receives && !!king && !game.royalMarch && captain.trainingXp>=CAPTAIN.marchXp
  return {receives, march, marchSuit:march ? king.suit : null}
}

export function prepareValor(game) {
  const captain=fieldCaptain(game)
  if (captain && captain.trainingXp>=CAPTAIN.valorXp) {
    game.tacticsReport.valor={unitId:captain.id,orders:captain.commandHands || 0,uses:0,damage:0,healed:0}
  }
}

const amount=n=>Number.isFinite(n) && n>=0
const count=n=>Number.isSafeInteger(n) && n>=0
const unitId=id=>typeof id==='string' && id.length>0
export function validCaptainReport(report) {
  const {march,valor}=report || {}
  if (march!==undefined && !(unitId(march?.unitId) && Object.hasOwn(ROYAL_MARCHES,march.suit) &&
    count(march.recipients) && march.recipients>0 && [march.shield,march.attack,march.heal].every(count))) return false
  return valor===undefined || (unitId(valor?.unitId) && count(valor.orders) && count(valor.uses) &&
    valor.uses<=valor.orders && amount(valor.damage) && amount(valor.healed) &&
    (valor.uses>0 || (!valor.damage && !valor.healed)))
}
