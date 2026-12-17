import { JOBS } from './jobs.js'

// The twelve recruit contracts. A printed face remains the soldier's identity.
export const FUSION_PROFESSIONS = [
  {id:'blade', pattern:'high', type:'knight'},
  {id:'priest', pattern:'pair', type:'healer'},
  {id:'pike', pattern:'twoPair', type:'knight'},
  {id:'archer', pattern:'three', type:'ranger'},
  {id:'cavalry', pattern:'straight', type:'knight'},
  {id:'fire', pattern:'flush', type:'mage'},
  {id:'shield', pattern:'fullHouse', type:'knight'},
  {id:'assassin', pattern:'four', type:'ranger'},
  {id:'outrider', pattern:'straightFlush', type:'ranger'},
  {id:'duelist', pattern:'five', type:'knight'},
  {id:'ward', pattern:'flushHouse', type:'healer'},
  {id:'sovereign', pattern:'flushFive', type:'knight'},
].map(profession => ({...profession, name:JOBS[profession.id].name}))

const defaults = {knight:'blade', healer:'priest', ranger:'archer', mage:'fire'}
const patterns = Object.fromEntries(FUSION_PROFESSIONS.map(job => [job.pattern,job.id]))
export const professionId = unit => unit?.jobId || patterns[unit?.pattern] || defaults[unit?.type]
export function professionJobs(unit) {
  return [...new Set([professionId(unit), ...(unit?.fusionJobs || [])].filter(id => Object.hasOwn(JOBS,id)))]
}
// Keep the ordered history for saves, costumes, and further fusions. Only the
// first partner acts alongside the primary job. Later jobs teach lessons.
export const activeProfessionJobs = unit => professionJobs(unit).slice(0,2)
// Job descriptions for native units also describe their movement and reach.
// In a fusion those still belong to the leader.
const partnerText = {
  archer:'首次攻击伤害翻倍。',
  cavalry:'首次攻击造成三倍伤害。',
  priest:'攻击时可为范围内生命比例最低的伤员恢复生命。',
  outrider:'每第三次攻击追加一支弩矢。',
}
export function partnerJob(id) {
  return partnerText[id] ? {...JOBS[id],text:partnerText[id]} : JOBS[id]
}
export const HEALING_JOBS = ['priest','medic','bell','thorn','ward']
export function usesHealingPower(unit) {
  return unit.type==='healer' || activeProfessionJobs(unit).some(id=>HEALING_JOBS.includes(id)) ||
    [unit.fusion,...(unit.fusionSkills || [])].some(id=>id==='paladin' || id==='bard')
}
export const combinedProfessionJobs = (leader, donor) => [...new Set([...professionJobs(leader), ...professionJobs(donor)])]
export const professionName = unit => JOBS[professionId(unit)]?.name || unit?.name || '士兵'
export const fusionProfessionNames = unit => professionJobs(unit).map(id => JOBS[id].name)
export const PROFESSION_COMBINATIONS = FUSION_PROFESSIONS.flatMap((left,index) =>
  FUSION_PROFESSIONS.slice(index+1).map(right => ({id:left.id+'+'+right.id, jobs:[left.id,right.id], name:left.name+'＋'+right.name})))

export function validFusionJobs(unit) {
  if (unit.fusionJobs === undefined) return true
  const jobs=unit.fusionJobs
  return Array.isArray(jobs) && jobs.length>=2 && jobs.length<=Object.keys(JOBS).length &&
    jobs[0]===professionId(unit) && new Set(jobs).size===jobs.length && jobs.every(id=>Object.hasOwn(JOBS,id))
}
