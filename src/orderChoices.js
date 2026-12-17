import { canSelectHand, owns } from './gameState.js'
import { escortPlans } from './escort.js'
import { previewHand } from './handPlan.js'
import { REGIMENTS } from './orders.js'
import { ROYAL_MARCHES } from './jobs.js'
import { activeProfessionJobs } from './professionFusion.js'
import { dedicatedGuard, guardLine, HOSTILE, isBackline, shieldOrder } from './tactics.js'
import { bellPlan, wingThreat } from './wingRaid.js'
import { pursuedRegiment, specialEnemy } from './enemyBehavior.js'
import { isBoss } from './bossRules.js'

// Quote the main order only. Equipment, training, the puppet's echo and a
// possible replacement are separate decisions. The captain replaces one
// ordinary share, whereas 坚守 is a flat grant after per-member rounding.
function orderGain(plan, count) {
  const { bonus, captainBonus, branch, target } = plan
  const total = key => (bonus[key] || 0) * (count - 1) + ((captainBonus || bonus)[key] || 0)
  const shield = total('shield') + (branch?.id === 'hold' ? count * branch.value : 0)
  const power = target === 'healer' ? '攻疗' : '攻'
  if (shield && !bonus.force && !bonus.vitality) return '合计 +' + shield + ' 盾'
  if (bonus.force && !shield && !bonus.vitality)
    return (captainBonus ? '合计 +' + total('force') : '各 +' + bonus.force) + ' ' + power
  const gains = []
  if (bonus.force) gains.push(total('force') + power)
  if (shield) gains.push(shield + '盾')
  if (bonus.vitality) gains.push(total('vitality') + '生命')
  // Haste is capped by each unit's action interval, never summed across troops.
  return gains.length ? '合计 +' + gains.join(' / +') : '间隔最多 −' + (captainBonus || bonus).haste + '%'
}

function rangerBranch(game, branch, team) {
  const ledger = game.combatLedger
  if (branch.id === 'volley') {
    const available = team.filter(u => u.type === 'ranger' && !ledger.volleyCharges?.[u.id]).length
    return available ? '齐射可新备 ' + available + ' 箭' : '齐射已备，不叠加'
  }
  const enemy = game.schedule.find(e => isBoss(e.type)) || game.schedule.find(e => specialEnemy(e.type))
  if (!enemy) return '本波无狙杀目标'
  const available = team.some(u => {
    if (u.type !== 'ranger') return false
    const hand = ledger.snipeOrders?.[u.id]
    return !hand || ledger.bookEvents.find(e => e.hand === hand)?.value < branch.value
  })
  return available ? '狙杀对' + HOSTILE[enemy.type].name + ' +' + branch.value + '%' : '已有狙杀，不叠加'
}

function orderNote(game, plan, team) {
  const { target, branch } = plan
  const seen = type => game.schedule.some(e => e.type === type)
  if (plan.march) return '主将可亲征 · ' + ROYAL_MARCHES[plan.marchSuit].name
  if (target === 'ranger' && plan.key === 'three' && branch) return rangerBranch(game, branch, team)
  if (target === 'knight' && game.formation === 'guard') {
    if (shieldOrder(plan)) {
      const wings = wingThreat(game.wave, game.schedule, game.difficulty)
      const bell = bellPlan(game, plan)?.route === 'guard'
      if (wings || bell) return '收尾让' + (wings && bell ? '夜翼、钟援' : wings ? '夜翼' : '钟援') + '走正面'
    }
    const line = guardLine(game.allies, [plan])
    if (line === 'ordered') return '收尾可获护卫减伤'
    if (line === 'unled' && !plan.recruits.some(u => u.type === 'knight')) return '全兼修，需对子收尾'
  }
  if (seen('hunter') && pursuedRegiment(team) === target) return '猎巫刺客优先追击'
  if (plan.key === 'three' && branch) return branch.name + '需游侠受令'
  if (plan.captainBonus) return '含主将军令加成'
  if (plan.bonus.force && plan.bonus.haste) return '另可缩短行动间隔'
  if (target === 'healer') {
    if (owns(game, 'heart-engine')) return '有效治疗为圣杯蓄能'
    if (game.formation === 'spread') return '散兵阵削弱常规治疗'
    if (plan.bonus.haste) return '可加快治疗节奏'
    return plan.bonus.force ? '同时提高攻击和治疗力' : '保护队中治疗者'
  }
  if (game.formation === 'hunt') {
    const focus = game.tacticsReport.focus?.type
    const intercept = focus === 'hunter' && team.some(u => u.type === 'ranger' || u.type === 'mage') &&
      (game.allies.some(dedicatedGuard) || plan.recruits.some(u => u.type === 'knight'))
    if (intercept && target === 'knight') return '专职铁卫可截击刺客'
    if (target === 'ranger' || target === 'mage') {
      if (focus && !intercept && seen(focus)) return '猎手阵优先追击' + HOSTILE[focus].name
      if (game.schedule.some(e => isBackline(e.type))) return '猎手阵直击后排有加成'
    }
  }
  if (target === 'ranger') {
    if (owns(game, 'crossfire')) return '每第三击可触发双生箭'
    const jobs = team.filter(u => u.type === target).flatMap(activeProfessionJobs)
    if (jobs.includes('assassin')) return '刺客首击三倍伤害'
    if (jobs.includes('cavalry')) return '骑兵冲锋首击三倍'
    if (jobs.includes('archer')) return '长弓手首击伤害翻倍'
    if (jobs.includes('outrider')) return '弩骑兵每第三击可追射'
    return REGIMENTS[target].role
  }
  if (target === 'mage') return seen('splitter') ? '溅射可清分裂幼兽' : '普攻可溅射邻敌'
  return game.formation === 'guard' ? '护卫阵减免普通直击' : '近战前排'
}

// Evaluate exactly what selecting each legal main regiment would quote. Do
// not reveal recruits, simulate a placement or change the player's selection.
export function orderChoices(game) {
  if (!canSelectHand(game) || !game.selected.length) return []
  const rows = []
  const links = escortPlans(game)
  for (const type of Object.keys(REGIMENTS)) {
    const view = Object.create(game, {orderTarget:{value:type}})
    const plan = previewHand(view, game.selected, {trace:false})
    if (!plan.canDeploy) return []
    if (plan.target !== type) continue // previewHand falls back when the regiment is absent.
    const team = game.allies.filter(u => u.hp > 0 && !u.dead && u.echoUntil == null).concat(plan.recruits)
    const count = team.filter(u => u.type === type).length
    if (!count) continue
    const link = links.find(p => p.target === type && (p.kind === 'ambush' || plan.key === 'pair'))
    const note = link?.kind === 'ambush' ? '首击奇袭 ' + link.percent + '%'
      : link ? link.count + ' 人可回援 ' + link.percent + '%' : orderNote(game, plan, team)
    rows.push({type, count, gain:orderGain(plan, count), note})
  }
  return rows
}
