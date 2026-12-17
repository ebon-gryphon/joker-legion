import { isBoss } from './bossRules.js'
import { activeProfessionJobs } from './professionFusion.js'

export const HOSTILE = {
  banner: {name:'护旗手',icon:'⚑',color:'#6ab6b3',hp:180,atk:14,range:150,speed:31,period:1.5,breach:1},
  hunter: {name:'猎巫刺客',icon:'⚔',color:'#b28cd3',hp:102,atk:18,range:36,speed:62,period:1.15,breach:1},
  splitter: {name:'分裂兽',icon:'◈',color:'#e29157',hp:155,atk:23,range:40,speed:38,period:1.45,breach:1},
  brood: {name:'小分裂兽',icon:'◇',color:'#da995f',hp:54,atk:8,range:30,speed:48,period:1.45,breach:1},
  cantor: {name:'汲魂祭司',icon:'☽',color:'#91d6ac',hp:155,atk:13,range:210,speed:30,period:1.8,breach:1},
  raider: { name: '流寇', icon: '†', color: '#e87876', hp: 96, atk: 19, range: 38, speed: 42, period: 1.2, breach: 1 },
  bat: { name: '夜翼', icon: '⌁', color: '#c08ad9', hp: 52, atk: 12, range: 33, speed: 64, period: 0.9, breach: 1 },
  archer: { name: '暗弓手', icon: '↟', color: '#d4948a', hp: 82, atk: 20, range: 195, speed: 33, period: 1.5, breach: 1 },
  brute: { name: '碎盾巨兵', icon: '♜', color: '#d68063', hp: 320, atk: 33, range: 44, speed: 28, period: 1.6, breach: 1 },
  warlock: { name: '猩红术士', icon: '✦', color: '#d17ad2', hp: 140, atk: 28, range: 215, speed: 30, period: 1.85, breach: 1 },
  bellkeeper: { name: '鸣钟使', icon: '♢', color: '#e4ad73', hp: 490, atk: 18, range: 245, speed: 29, period: 1.85, breach: 1 },
  boss: { name: '无冕之王', icon: '♛', color: '#ef667f', hp: 6200, atk: 64, range: 65, speed: 22, period: 1.5, breach: 100 },
  finalBoss: { name: '缀命皇后', icon: '♕', color: '#c89cff', hp: 12800, atk: 92, range: 175, speed: 20, period: 1.4, breach: 100 },
}

export const GUARD_REDUCTION = .20
export const FORMATIONS = [
  { id: 'guard', name: '护卫阵', color: '#9bb9df', summary: '铁卫护住前列', terms: '铁卫受直击 −'+GUARD_REDUCTION*100+'%', rule: '一名铁卫可自守。多人需一名专职铁卫带队，或最后一手给铁卫打出对子列盾。只减普通直击。' },
  { id: 'hunt', name: '猎手阵', color: '#e0bb85', summary: '远程集火后排', terms: '普攻直击后排 +30%', rule: '游侠、术士前移，射程内先打护旗手，再打鸣钟使、最近后排。刺客、神射手有专属选敌规则。' },
  { id: 'spread', name: '散兵阵', color: '#bba3e7', summary: '分散承受轰击', terms: '范围伤害 −40% · 常规治疗 −20%', rule: '全军承受的溅射与首领轰击伤害降低 40%，牧师常规治疗量降低 20%，含融合后的随击治疗。' },
]
export const FORMATION_BY_ID = Object.fromEntries(FORMATIONS.map(item => [item.id, item]))
export const DIFFICULTIES = {
  standard: { name: '标准', lifeMax:12,castle:12 },
  veteran: { name: '险境', lifeMax:8,castle:8, extraBell:{fromWave:3,slotRatio:.35} },
}
export const BELL_WINDUP = 8
export const EXTRA_BELL_DELAY = 4
export const BELL_INTERVAL = 16
export const SILENT_BOUNTY = 3
export const BELL_SUMMON=Object.freeze({type:'raider',x:1000})
// Compatibility export for old callers: ringing now summons a real enemy.
export function tollDamage() { return 0 }
export function isBackline(type) { return ['bellkeeper', 'archer', 'warlock', 'banner', 'cantor'].includes(type) }

// The automatic order already prioritizes a nearby banner. Each override
// trades that priority for one specific threat, without changing reach.
export const HUNT_PRIORITIES = Object.freeze({
  bellkeeper:'止钟后，射程内优先打即将鸣钟者，同步时先打近处。',
  cantor:'蓄力中击倒可打断治疗。',
  hunter:'拦截追兵。刺客不算后排，直击无额外加成。',
  warlock:'先清远处的范围攻击。',
})
export const huntOptions = schedule => Object.keys(HUNT_PRIORITIES).filter(type => schedule.some(e => e.type === type))
export const canFocus = unit => (unit.type === 'mage' || unit.type === 'ranger') &&
  unit.side !== 'enemy' && unit.hp > 0 && !unit.dead && unit.echoUntil == null

const fieldGuard = u => u.type==='knight' && u.hp>0 && !u.dead && u.side!=='enemy' && u.echoUntil==null
export const dedicatedGuard = u => fieldGuard(u) && !u.fusion && activeProfessionJobs(u).length===1
export const shieldOrder = o => o?.key==='pair' && (o.target==='knight' || o.secondary==='knight')

// Guard is earned by the regiment during preparation. Deaths must not make
// the last surviving soldier suddenly gain or lose formation protection.
export function guardLine(allies,orders=[]) {
  const front=allies.filter(fieldGuard)
  if(!front.length)return 'absent'
  if(front.length===1)return 'solo'
  if(front.some(dedicatedGuard))return 'led'
  const last=orders.at(-1)
  return shieldOrder(last) && !last.emptyGuard ? 'ordered' : 'unled'
}

export function commitFormation(game) {
  const report=game.tacticsReport
  if(game.formation==='guard'){
    const line=guardLine(game.allies,game.combatLedger.orders)
    if(line==='unled' || line==='ordered')report.guardLine=line
  }
  if(game.formation==='hunt' && report.focus?.type==='hunter' &&
     game.allies.some(dedicatedGuard) && game.allies.some(canFocus)){
    report.focus.intercept={strikes:0,diverted:0}
  }
}

export function validGuardLine(report,formation) {
  return report?.guardLine===undefined || (formation==='guard' &&
    (report.guardLine==='ordered' || (report.guardLine==='unled' && report.prevented===0)))
}

export function setHuntPriority(game, type) {
  if (game.phase !== 'ready' || game.pendingRecruit || game.formation !== 'hunt') return false
  const report = game.tacticsReport
  if ((report.focus?.type ?? null) === type) return false
  if (type === null) delete report.focus
  else {
    if (!huntOptions(game.schedule).includes(type) || !game.allies.some(canFocus)) return false
    report.focus = {type, strikes:0, redirected:0, damage:0, absorbed:0}
  }
  return true
}

export function validHuntFocus(focus, formation) {
  if (focus === undefined) return true
  const cover=focus?.intercept
  if(cover!==undefined && (focus.type!=='hunter' || !cover || ![cover.strikes,cover.diverted].every(n=>Number.isSafeInteger(n)&&n>=0) ||
      cover.strikes>focus.strikes))return false
  return formation === 'hunt' && !!focus && Object.hasOwn(HUNT_PRIORITIES, focus.type) &&
    typeof focus.type === 'string' && [focus.strikes,focus.redirected].every(n => Number.isSafeInteger(n) && n >= 0) &&
    focus.redirected <= focus.strikes && [focus.damage,focus.absorbed].every(n => Number.isFinite(n) && n >= 0 && n <= 1e12) &&
    (focus.strikes > 0 || (focus.damage === 0 && focus.absorbed === 0))
}

export function nextChime(game) {
  let first = null
  for (const enemy of game.enemies) {
    if (enemy.type !== 'bellkeeper' || enemy.hp <= 0 || enemy.bellTimer > BELL_WINDUP) continue
    if (!first || enemy.bellTimer < first.bellTimer) first = enemy
  }
  return first
}

export function scoutWave(schedule) {
  const counts = new Map(), bells = []
  let bossAt = null
  for (const spawn of schedule) {
    counts.set(spawn.type, (counts.get(spawn.type) || 0) + 1)
    if (spawn.type === 'bellkeeper') bells.push(spawn.at)
    if (isBoss(spawn.type)) bossAt = spawn.at
  }
  const enemies = [...counts].map(([type, count]) => ({ type, count, name: HOSTILE[type].name }))
  return { enemies, total: schedule.length, bells, bossAt }
}
