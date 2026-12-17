import {professionId} from './professionFusion.js'
import {random,seedNumber} from './gameState.js'

export const TALENT_SLOTS = Object.freeze([1,2,3,3,4,5,5])
export const talentSlots = unit => TALENT_SLOTS[unit.grade ?? 0]
const families = {axeman:'blade',hammer:'shield',banner:'sovereign',medic:'priest',bell:'priest',thorn:'ward',
  scout:'outrider',crossbow:'archer',sniper:'archer',frost:'fire',oracle:'fire',mirror:'duelist',alchemist:'fire'}
export const talentFamily = unit => families[professionId(unit)] || professionId(unit)

// Conditions refer to completed basic actions (attacks and treatments share the existing action counter).
const conditions = {open:'首次行动',three:'每第三次行动',four:'每第四次行动',two:'每第二次行动',
  wounded:'行动时自身生命低于一半',finish:'攻击后目标存活且生命低于一半',healthy:'行动时自身满血',
  mend:'每次普通治疗后',kill:'普通攻击击杀目标',hit:'首次受到生命伤害',guarded:'行动时自身有护盾'}
const verbs = {strike:'对本次敌人追加攻击力的',flank:'对另一名存活敌人造成攻击力的',
  aid:'为生命比例最低的伤员恢复攻疗较高值的',self:'为自己恢复生命上限的',ward:'为自己增加生命上限的',
  cover:'为生命比例最低的队友增加自身生命上限的',tempo:'缩短本次行动后的剩余间隔',bless:'为本次受疗者增加治疗力的'}
const suffix = {strike:'伤害',flank:'伤害',aid:'生命',self:'生命',ward:'护盾',cover:'护盾',tempo:'',bless:'护盾'}
const rows = {
  all:[['steady','坚忍','hit','ward',3],['breath','调息','four','self',2],['tempo','疾行','three','tempo',6],
    ['support','战地援手','four','aid',12],['salute','同袍致意','open','cover',3],['resolve','背水','wounded','ward',1]],
  blade:[['finish','斩决','finish','strike',8],['leech','饮血','kill','self',5],['surge','勇进','three','strike',9]],
  shield:[['guard','护卫','three','cover',3],['bulwark','铁壁','open','ward',5],['rally','坚守','wounded','self',2]],
  archer:[['volley','连射','three','strike',13],['split','分矢','four','flank',20],['pursuit','击杀追击','kill','flank',25]],
  priest:[['choir','疗愈和声','three','aid',18],['veil','祷盾','mend','bless',8],['vigil','守夜','open','cover',5]],
  pike:[['pierce','穿阵','three','flank',17],['brace','架枪','hit','ward',5],['rout','破势','finish','strike',7]],
  cavalry:[['charge','冲阵','open','strike',20],['reins','换辔','two','tempo',4],['escort','护驾','three','cover',2]],
  fire:[['ember','余烬','finish','strike',9],['flare','飞焰','three','flank',16],['spark','引火','healthy','tempo',3]],
  assassin:[['ambush','伏击','open','strike',18],['escape','脱身','hit','ward',4],['chain','连猎','kill','flank',28]],
  outrider:[['sweep','掠阵','two','flank',8],['ride','驰援','four','aid',15],['spur','催马','guarded','tempo',4]],
  duelist:[['riposte','回剑','guarded','strike',6],['flurry','剑舞','four','flank',22],['breath','定息','kill','self',6]],
  ward:[['seal','圣印','mend','bless',10],['mercy','怜悯','wounded','aid',12],['aegis','庇护','three','cover',3]],
  sovereign:[['edict','王令','open','cover',6],['reward','论功','kill','aid',28],['onslaught','亲征','three','strike',14]],
}
const marks={strike:'♠',flank:'♣',aid:'♥',self:'♥',ward:'▣',cover:'▣',tempo:'»',bless:'✦'}
export const TALENTS=Object.fromEntries(Object.entries(rows).flatMap(([family,entries])=>entries.map(([key,name,when,action,step])=>{
  const id=family+'-'+key
  return [id,{id,name,family,when,action,step,icon:marks[action]}]
})))
export function talentText({id,level}) {
  const rule=TALENTS[id]
  return conditions[rule.when]+'，'+verbs[rule.action]+(level*rule.step)+'%'+suffix[rule.action]+'。'
}
export function rollTalents(game,unit) {
  const stream={rng:seedNumber(game.seed+'/talents/'+unit.id+'/'+talentFamily(unit))}
  const pool=Object.values(TALENTS).filter(t=>t.family==='all'||t.family===talentFamily(unit))
  return Array.from({length:talentSlots(unit)},()=>({id:pool.splice(Math.floor(random(stream)*pool.length),1)[0].id,level:1}))
}
export function validTalents(unit) {
  return Array.isArray(unit.talents) && unit.talents.length<=talentSlots(unit) &&
    new Set(unit.talents.map(t=>t?.id)).size===unit.talents.length &&
    unit.talents.every(t=>t && Object.hasOwn(TALENTS,t.id) && ['all',talentFamily(unit)].includes(TALENTS[t.id].family) && Number.isInteger(t.level) && t.level>=1 && t.level<=3)
}
export function inheritancePlan(leader,donor,choice={},grade=leader.grade) {
  const talents=(leader.talents || []).map(t=>({...t}))
  if(!choice?.id)return {ok:true,talents,reason:'保留原特技'}
  const incoming=donor.talents?.find(t=>t.id===choice.id),rule=incoming && TALENTS[incoming.id]
  if(!rule || !['all',talentFamily(leader)].includes(rule.family))return {ok:false,reason:'职业体系不符'}
  const existing=talents.find(t=>t.id===rule.id)
  if(existing){
    if(existing.level>=3)return {ok:false,reason:'已达 Lv.3'}
    existing.level++
    return {ok:true,talents,reason:'升至 Lv.'+existing.level}
  }
  if(talents.length<TALENT_SLOTS[grade]){talents.push({...incoming});return {ok:true,talents,reason:'填入空槽'}}
  const index=talents.findIndex(t=>t.id===choice.replace)
  if(index<0)return {ok:false,needsSlot:true,reason:'请选择被替换的特技'}
  if(talents[index].level>1 && choice.confirmLevel!==talents[index].level)return {ok:false,needsConfirm:true,reason:'请确认遗忘高等级特技'}
  talents[index]={...incoming}
  return {ok:true,talents,reason:'替换并继承'}
}
export function forgetTalent(game,unitId,id,confirmedLevel=0) {
  if(game.phase!=='ready')return false
  const unit=[...game.allies,...game.reserves].find(u=>u.id===unitId)
  const old=unit?.talents?.find(t=>t.id===id)
  if(!old || old.level>1 && confirmedLevel!==old.level)return false
  unit.talents=unit.talents.filter(t=>t!==old)
  return true
}
