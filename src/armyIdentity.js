import { CARD_SUITS } from './cardCatalog.js'
import { FIELD_LIMIT } from './campaignRules.js'
import { CAPTAIN } from './captainOrders.js'
import { activeProfessionJobs, partnerJob } from './professionFusion.js'
import { soldierIdentity } from './soldierIdentity.js'
import { activeLessons, trainingProgress } from './training.js'
import { FORMATION_BY_ID, GUARD_REDUCTION } from './tactics.js'
import { formationMatch } from './tacticalBrief.js'
import { formationRecap } from './formationRecap.js'
import { REGIMENTS } from './orders.js'
import { coversWings, wingThreat } from './wingRaid.js'

// An emblem describes the main jobs in this lineup. A second profession
// does not enlist the same soldier in another regiment.
export function regimentColors(units){
  const groups=CARD_SUITS.map(({type,suit,color})=>({
    type,suit,color,name:REGIMENTS[type].name,count:units.filter(u=>u.type===type).length,
  })).filter(r=>r.count).sort((a,b)=>b.count-a.count)
  const leaders=groups.filter(r=>r.count===groups[0].count)
  return {groups,standard:leaders.length===1?leaders[0]:null}
}

// Casualties are stored rested. Never infer their battlefield health from
// that copy. Preserve their original place using the combat register.
export function fieldCompany(game){
  const living=game.allies.filter(u=>u.hp>0 && !u.dead && u.echoUntil==null)
  if(game.phase!=='battle')return living.map(unit=>({unit,fallen:false}))
  const roster=new Map(living.map(unit=>[unit.id,{unit,fallen:false}]))
  const rows=game.combatLedger?.units || []
  const registered=[]
  for(const row of rows){
    if(!row.participated || row.echo)continue
    const live=roster.get(row.unitId)
    const unit=live?.unit || game.casualties?.find(u=>u.id===row.unitId && u.echoUntil==null)
    if(unit)registered.push({unit,fallen:!live,row})
    roster.delete(row.unitId)
  }
  return registered.concat([...roster.values()])
}

export function armyIdentity(game){
  const members=fieldCompany(game).map(({unit,fallen,row})=>{
    const [job,partner]=activeProfessionJobs(unit)
    const identity=soldierIdentity(unit)
    const xp=unit.trainingXp || 0
    return {
      unit,fallen,row,job,partner,identity,progress:trainingProgress(xp),xp,
      sideJob:partner?partnerJob(partner):null,lessons:activeLessons(unit).length,
      captain:unit.id===game.champion?.unitId,
    }
  })
  const partners=members.filter(m=>m.partner).length
  const promoted=members.filter(m=>m.unit.level>=2).length
  const legacy=members.some(m=>m.unit.fusion)
  const title=members.length<FIELD_LIMIT?'上阵军团':
    partners===members.length?'全员兼修':!partners && !legacy?'全员专职':'混编军团'
  return {
    ...regimentColors(members.map(m=>m.unit)),title,members,partners,promoted,
    standing:members.filter(m=>!m.fallen).length,
    captain:members.find(m=>m.captain),
  }
}

export function formationLine(game){
  const name=FORMATION_BY_ID[game.formation]?.name
  if(!name)return null
  if(game.phase==='battle'){
    // Read the committed formation. Deaths never re-evaluate guard coverage.
    const rec=formationRecap({started:true,formation:game.formation,tacticsReport:game.tacticsReport})
    return rec && {name,text:rec.label+' '+rec.value,warning:game.tacticsReport.guardLine==='unled'}
  }
  const orders=game.combatLedger?.orders || []
  const match=formationMatch(game.allies,game.schedule,orders)[game.formation]
  if(game.formation!=='guard')return {name,text:match.text,warning:!match.active}
  const warning=!match.active
  const reduction='铁卫直击减伤 '+Math.round(GUARD_REDUCTION*100)+'%'
  const wings=wingThreat(game.wave,game.schedule,game.difficulty)
  if(wings && match.line!=='absent' && !coversWings(game.allies,orders.at(-1))){
    return {name,text:(warning?'铁卫全兼修':'两翼夜袭')+' · '+(game.handsLeft?'末手给铁卫列盾可封翼':'未封翼，可换阵'),warning:true}
  }
  const text={
    solo:'单人自守 · '+reduction,
    led:'专职带队 · '+reduction,
    ordered:'末手列盾 · '+reduction,
    unled:game.handsLeft?'铁卫全兼修 · 末手对子给铁卫':'未列盾 · 无阵型减伤',
    absent:match.text,
  }[match.line]
  return {name,text,warning}
}

export function captainLine(game,member){
  if(!member)return ''
  const {unit,xp,fallen}=member
  const role=REGIMENTS[unit.type].name
  if(game.phase==='battle'){
    const valor=game.tacticsReport?.valor
    if(valor?.unitId===unit.id){
      if(!valor.orders)return role+'未受令 · 本波无将威'
      return '将威 '+valor.uses+'/'+valor.orders+' 次 · 伤害 '+Math.round(valor.damage)
    }
    return fallen?'本波倒下':game.royalMarch?'本波已亲征':'本波受令 '+(unit.commandHands || 0)+' 次'
  }
  if(xp<CAPTAIN.marchXp)return '再得 '+(CAPTAIN.marchXp-xp)+' 经验可亲征'
  if(xp<CAPTAIN.valorXp)return (game.royalMarch?'已亲征':'计分 K 给'+role+'可亲征')+' · 距将威 '+(CAPTAIN.valorXp-xp)+' 经验'
  const charges=unit.commandHands || 0
  if(!charges)return game.handsLeft?'战令给'+role+'可蓄将威':role+'未受令 · 将威未蓄'
  return (game.royalMarch?'已亲征 · ':'')+'受令 '+charges+' 手 · 将威最多 '+charges+' 次'
}

// A report has no historical star, partner or experience data. Only the
// participants and contributions actually recorded in that wave belong here.
export function companyRecap(combat){
  if(!combat?.started || !combat.ended || combat.partial)return null
  const people=combat.units.filter(row=>row.participated && !row.echo)
  if(!people.length)return null
  const sum=key=>Math.round(people.reduce((total,row)=>total+row[key],0))
  return {...regimentColors(people),damage:sum('damage'),healed:sum('healed'),
    absorbed:sum('absorbed'),formation:formationRecap(combat),valor:combat.tacticsReport?.valor}
}
