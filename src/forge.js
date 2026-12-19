import { materialMatch } from './musterLead.js'
import { MUSTER_GROWTH } from './campaignRules.js'
import {developmentWave,ENDLESS} from './endless.js'
import { lastingStat } from './standingArmy.js'
import { combinedRewardModifiers } from './rewardModifiers.js'
import { ascendedGrade, QUALITIES } from './quality.js'
import { earnedTraining, trainingBonus, soldierValue, inheritLessons, LESSONS, orderGrowth } from './training.js'
import { professionId, combinedProfessionJobs, professionJobs, usesHealingPower, activeProfessionJobs, HEALING_JOBS } from './professionFusion.js'
import { getCardDesign } from './cardCatalog.js'
import { JOBS } from './jobs.js'
import {unmodifiedBuildStat,previewBuildUnitStats} from './buildPassives.js'
// Count only the new dual-role field slot, never a lifetime acquisition.
// Existing partners, including a donor transferring its slot, pay the base fee.
export const FUSION_PRICES = Object.freeze([5,5,12,22,36])
export const FUSION_COST = FUSION_PRICES[0]
const fieldPartner=unit=>unit.hp>0 && !unit.dead && unit.echoUntil==null && activeProfessionJobs(unit).length>1
const partnerCount=game=>game.allies.filter(fieldPartner).length
export function nextPartnerCost(game) {
  const occupied=partnerCount(game)
  return FUSION_PRICES[Math.min(occupied,FUSION_PRICES.length-1)]
}

export function fusionCost(game,leader,donor) {
  if(professionTransfer(leader,donor).tier!=='firstPartner')return FUSION_COST
  if(game.allies.some(u=>u.id===donor.id && fieldPartner(u)))return FUSION_COST
  return nextPartnerCost(game)
}
export const fusionTierLabel=(game,price)=>price>FUSION_COST ? '新增第 '+(partnerCount(game)+1)+' 名双职兵' : ''
export const ROLE_NAMES = { knight: '铁卫', healer: '牧师', ranger: '游侠', mage: '术士' }

export const FUSIONS = [
  { id: 'paladin', name: '圣盾骑士', types: ['knight', 'healer'], frame: 0, color: '#e9be87', skill: '圣盾祷言', description: '为生命比例最低的友军赋盾，盾量为 20 加自身治疗力。护盾取较高值。' },
  { id: 'warden', name: '铁棘猎卫', types: ['knight', 'ranger'], frame: 1, color: '#dbb879', skill: '猎王重矢', description: '对射程内当前生命最高的敌人追加一击，造成 140% 攻击伤害。' },
  { id: 'starblade', name: '星刃卫士', types: ['knight', 'mage'], frame: 2, color: '#b4a9fa', skill: '裂星斩', description: '以最近的敌人为中心斩击最多三名敌人，各造成 75% 攻击伤害。' },
  { id: 'bard', name: '林歌医师', types: ['healer', 'ranger'], frame: 3, color: '#abd4a2', skill: '林间和声', description: '为生命比例最低的两名伤员各恢复 12 加自身 60% 治疗力的生命。' },
  { id: 'priest', name: '绯晶司祭', types: ['healer', 'mage'], frame: 4, color: '#e99db5', skill: '绯晶汲取', description: '对最近的敌人造成 90% 攻击伤害，为一名伤员恢复 8 加实际伤害一半的生命。' },
  { id: 'frostbow', name: '霜弦游侠', types: ['ranger', 'mage'], frame: 5, color: '#93cde3', skill: '寒弦双箭', description: '向最近的两名敌人各射一箭，造成 50% 攻击伤害，并将其下次普通行动最多推迟 0.8 秒。' },
]
export const FUSION_BY_ID = Object.fromEntries(FUSIONS.map(recipe => [recipe.id, recipe]))
export function recipeFor(left, right) {
  if (left === right) return null
  return FUSIONS.find(recipe => recipe.types.includes(left) && recipe.types.includes(right)) || null
}

export function mergeKind(leader, donor) {
  if (!leader || !donor || leader.id === donor.id || leader.hp <= 0 || donor.hp <= 0 ||
      donor.locked) return null
  if (ascendedGrade(leader, donor)) return 'ascend'
  if (donor.command || donor.crowned) return null
  if (professionId(leader) !== professionId(donor)) return 'profession'
  return leader.level === donor.level && leader.level < 3 ? 'promote' : null
}

function legacyPair(leader,donor,kind) {
  const recipe=Object.hasOwn(FUSION_BY_ID,kind) && FUSION_BY_ID[kind]
  return !!recipe && leader && donor && leader.id!==donor.id && leader.hp>0 && donor.hp>0 &&
    !donor.locked && !donor.command && !donor.crowned && !leader.fusion && !donor.fusion &&
    leader.level===2 && donor.level===2 && leader.type!==donor.type &&
    recipe.types.includes(leader.type) && recipe.types.includes(donor.type) && !ascendedGrade(leader,donor)
}

export function workshopPairs(game) {
  const pairs = { promote: [], ascend: [], profession: [] }
  for (const recipe of FUSIONS) pairs[recipe.id] = []
  if (game.phase !== 'ready') return pairs
  const members = [...game.allies, ...(game.reserves || [])]
  for (const leader of members) for (const donor of members) {
    const kind = mergeKind(leader, donor)
    if (kind && (kind === 'ascend' || (!game.reserves?.includes(leader) && !game.reserves?.includes(donor)))) pairs[kind].push({ leader, donor })
    if (!game.reserves?.includes(leader) && !game.reserves?.includes(donor)) for (const recipe of FUSIONS) {
      if (legacyPair(leader,donor,recipe.id)) pairs[recipe.id].push({leader,donor})
    }
  }
  return pairs
}

export function professionTransfer(leader,donor) {
  const known=professionJobs(leader)
  // A same-job drill may already have taught the lesson. It can still be
  // promoted to a full first partner if the main soldier has none yet.
  const learned=professionJobs(donor).filter(id=>!known.includes(id) &&
    (known.length===1 || !leader.lessons?.includes(id)))
  const tier=!learned.length?'knownJob':known.length===1?'firstPartner':'newLesson'
  return {tier,learned,share:MUSTER_GROWTH[tier]}
}

export function materialShare(game,leader,donor,kind) {
  // This changes only the material's rolled base stats. XP, lessons, star
  // rank, talents and the original profession are settled independently.
  if (materialMatch(game,leader,donor,kind)?.matched === false) return 0
  const transfer=kind==='profession'?professionTransfer(leader,donor):null
  const promotion=kind==='promote' && game.pendingRecruit?.unit.id===donor.id && game.pendingRecruit.source!=='enlist'
    ? orderGrowth(game,leader).share : MUSTER_GROWTH.promoteShare
  const base=transfer?.share ?? (kind==='ascend'?.5:kind==='promote'?promotion:.6)
  if(game.mode!=='endless' || game.wave<=12 || transfer?.learned.length)return base
  const force=Math.max(unmodifiedBuildStat(leader,'atk'),unmodifiedBuildStat(leader,'heal'))
  return base/Math.sqrt(Math.max(1,force/ENDLESS.veteranAttack))
}

export const percentage = share => Number((share*100).toFixed(2))+'%'

export function transferSkillLabel(leader,donor) {
  const {tier,learned}=professionTransfer(leader,donor)
  return tier==='firstPartner'?'首副职 · '+JOBS[learned[0]].skill:
    tier==='newLesson'?'传承 · '+(LESSONS[learned[0]]?.name || JOBS[learned[0]].name):'已有职业 · 能力不叠加'
}

export function transferLabel(game,leader,donor) {
  return transferSkillLabel(leader,donor)+' · 属性 '+percentage(materialShare(game,leader,donor,'profession'))
}

export function mergePreview(game, leaderId, donorId, kind) {
  if (game.phase !== 'ready') return null
  const members = [...game.allies, ...(game.reserves || []), ...(game.pendingRecruit?[game.pendingRecruit.unit]:[])]
  const leader = members.find(unit => unit.id === leaderId)
  const donor = members.find(unit => unit.id === donorId)
  if ((game.reserves?.includes(leader) || game.reserves?.includes(donor)) && kind !== 'ascend') return null
  if (!kind || (mergeKind(leader, donor) !== kind && !legacyPair(leader,donor,kind))) return null
  const ascending = kind === 'ascend'
  const profession = kind === 'profession'
  const share=materialShare(game,leader,donor,kind)
  const trained = earnedTraining(donor, game.wave)
  const retained = earnedTraining(leader, game.wave)
  // A fresh fusion material has a training value even before its first battle.
  // Veterans transfer the stored XP under the existing forge rule. Ascension uses their full value.
  const materialXp=ascending || !donor.trainingXp ? soldierValue(donor) : donor.trainingXp
  const xp=Math.min(999,(leader.trainingXp || 0)+materialXp)
  const before = trainingBonus(leader.trainingXp || 0,developmentWave(game)), after = trainingBonus(xp,developmentWave(game))
  const gainHp = after.hp-before.hp, gainAtk=after.atk-before.atk
  const maxHp = leader.maxHp + gainHp + Math.round((lastingStat(donor,'maxHp') - trained.hp) * share)
  const skills=[...new Set([leader.fusion,donor.fusion,...(leader.fusionSkills || []),...(donor.fusionSkills || [])].filter(Boolean))]
  const jobs=profession || leader.fusionJobs || donor.fusionJobs ? {fusionJobs:combinedProfessionJobs(leader,donor)} : {}
  // A priest's light lesson scales with attack. Do not sell unused healing
  // power as a gain when no active job or inherited fusion skill uses it.
  const canHeal=usesHealingPower({...leader,...jobs,fusionSkills:skills,fusion:FUSION_BY_ID[kind]?.id || leader.fusion})
  // A same-job star promotion trains the main soldier's existing active partner.
  // A lesson or a partner arriving with the material does not qualify.
  const trainsPartner=kind==='promote' && HEALING_JOBS.includes(activeProfessionJobs(leader)[1])
  const trainingHeal=canHeal && (leader.type==='healer' || profession || trainsPartner) ? gainAtk : 0
  const inheritedHeal=canHeal ? Math.round(Math.max(0,unmodifiedBuildStat(donor,'heal')-trained.atk)*share) : 0
  const result={
    ...combinedRewardModifiers(leader,donor),
    ...(ascending ? {grade:leader.grade + 1} : {}),
    ...jobs,
    ...(skills.length && (profession || leader.fusionSkills || donor.fusionSkills || donor.fusion) ? {fusionSkills:skills,skillCharge:leader.skillCharge || 0} : {}),
    // Range, speed and cadence stay with the main job, including its temporary orders.
    ...(profession ? {range:leader.range, speed:leader.speed, period:leader.period} : {}),
    lessons:inheritLessons(leader, donor),
    trainingXp:xp, trainingGrowth:{hp:retained.hp + gainHp, atk:retained.atk + gainAtk}, level: ascending ? Math.max(leader.level, donor.level) : profession ? leader.level : leader.level + 1, maxHp, hp: Math.min(maxHp, leader.hp + gainHp + Math.round(Math.max(0,donor.hp-trained.hp) * share)),
    atk: leader.atk-(leader.buildPassiveStats?.atk || 0) + gainAtk + Math.round((unmodifiedBuildStat(donor,'atk')-trained.atk) * share),
    heal: leader.heal-(leader.buildPassiveStats?.heal || 0) + trainingHeal + inheritedHeal,
  }
  Object.assign(result,previewBuildUnitStats(game,{...leader,...result,...(FUSION_BY_ID[kind]?{fusion:kind}:{})},{clean:true}))
  return result
}

export function materialIdentity(unit) {
  const skills=[...new Set([
    ...professionJobs(unit).map(id=>JOBS[id].name+' · '+JOBS[id].skill),
    ...(unit.lessons || []).map(id=>LESSONS[id]?.name).filter(Boolean),
    ...[unit.fusion,...(unit.fusionSkills || [])].filter(Boolean).map(id=>FUSION_BY_ID[id]?.skill).filter(Boolean),
  ])]
  return {id:unit.id,name:getCardDesign(unit)?.name || unit.name,quality:QUALITIES[unit.grade || 0].name,
    grade:unit.grade || 0,level:unit.level,xp:unit.trainingXp || 0,skills}
}

// Presentation only. Calling this helper never reserves or spends a material.
export function mergeWarning(game, leaderId, donorId, kind='promote') {
  const preview=mergePreview(game,leaderId,donorId,kind)
  if(!preview) return null
  const members=[...game.allies,...(game.reserves || []),...(game.pendingRecruit?[game.pendingRecruit.unit]:[])]
  const leader=members.find(u=>u.id===leaderId),donor=members.find(u=>u.id===donorId)
  const main=materialIdentity(leader),material=materialIdentity(donor)
  const share=materialShare(game,leader,donor,kind)
  const lostXp=Math.max(0,main.xp+material.xp-preview.trainingXp)
  const quality=QUALITIES[preview.grade ?? main.grade].name
  const warning={kind,leader:main,donor:material,share,retainedQuality:quality,
    title:kind==='promote'?'升星会消耗一名副兵':'合编会消耗一名副兵',
    identity:kind==='ascend'?'保留主兵身份，品质升为'+quality+'。':'保留主兵身份与'+quality+'品质，副兵的'+material.quality+'品质不会转移。',
    attributes:'副兵永久基础属性按 '+percentage(share)+' 并入'+(share<1?'，其余 '+percentage(1-share)+' 不保留（按项取整）。':'；临时战令加成不会转成永久属性。'),
    training:'主兵经验 '+main.xp+' → '+preview.trainingXp+'（实得 '+(preview.trainingXp-main.xp)+'）。首个副职随主职业出手，其余按传承技触发，同名不叠加。',lostXp,
    requiresConfirmation:kind==='promote' && (share<1 || material.grade>0 || material.xp>0 || material.skills.length>1),
    highValue:material.grade>main.grade || material.grade>=2 || material.xp>0 || material.skills.length>1,
    nextLevel:preview.level}
  const terms=[main,material,preview]
  if(kind==='profession')terms.push(fusionCost(game,leader,donor))
  warning.fingerprint=JSON.stringify(terms)
  return warning
}
