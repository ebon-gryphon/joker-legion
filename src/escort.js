import {ESCORT, ESCORT_ITEMS, JOKER_BY_ID} from './campaignRules.js'
import {owns, distance, effect, trigger} from './gameState.js'
import {recordItemEvent} from './combatStats.js'
import {isBoss} from './bossRules.js'
import {HOSTILE,isBackline} from './tactics.js'
import {REGIMENTS} from './orders.js'
import {displayName} from './soldierIdentity.js'

const guard='blood-pact', blast='last-laugh', court='royal-command'
export const faceCount=cards=>cards.filter(c=>['J','Q','K'].includes(c.rank)).length
export const escortCards=(id,extras)=>extras.filter(c=>(id===guard?'♥♦':'♠♣').includes(c.suit)).slice(0,ESCORT.limit)
const issue=(ledger,id)=>ledger?.itemEvents?.find(e=>e.id===id && e.phase==='ready' && e.triggered && e.orderId)
export const escortAvailable=(game,id)=>owns(game,id) && !issue(game.combatLedger,id)
const eligibleMember=(unit,type)=>unit.type===type && !unit.dead && unit.hp>0 && unit.echoUntil==null

// The base item description is part of the saved free reward contract.
export function escortRule(id){
  if(id===guard)return `每波首次随打未计分的红牌，每张给主令成员各 ${ESCORT.shield} 盾，最多算 ${ESCORT.limit} 张。再给同团打对子，原受令者各可在受伤存活且低于半血时回援一次，每张红牌恢复自身生命上限的 ${ESCORT.rallyPercent}%。`
  if(id===blast)return `每波首次随打未计分的黑牌，主令成员首次普攻引爆一次，每张 ${ESCORT.damage} 伤，最多算 ${ESCORT.limit} 张。半径 ${ESCORT.radius}，至多命中 ${ESCORT.targets} 名敌军。再下主令给另一团，该团首次普攻时奇袭一次，优先猎手阵指定目标，其次首领、后排、最前敌人。每张黑牌造成出手者 ${ESCORT.ambushPercent}% 攻击的伤害。`
  return ''
}

// Mark only cards used by the offer. Extras beyond the cap remain plain
// unless another effect needs them. Printed faces come from the real trace.
export function escortMarks(trace){
  const marks={}
  if(!trace?.nonScoringCards?.length)return marks
  function mark(cards,name){
    for(const c of cards)marks[c.id]=marks[c.id]?marks[c.id]+'、'+name:name
  }
  for(const item of trace.items){
    if(!item.applied || item.link || item.actual?.linkedOrderId || !ESCORT_ITEMS.includes(item.id))continue
    const extras=trace.nonScoringCards
    if(item.id===court){
      const needed=Math.max(0,3-faceCount(trace.scoringCards))
      mark(extras.filter(c=>faceCount([c])).slice(0,needed),item.label)
    }else mark(escortCards(item.id,extras),item.label)
  }
  if(trace.passives?.some(p=>p.id==='five-card-order' && p.applied))mark(trace.nonScoringCards,'五牌军势')
  return marks
}

// Follow-ups are paid by the original non-scoring cards. Resolve both
// orders from the same wave, including their final, post-placement targets.
function opening(ledger,id){
  const event=issue(ledger,id)
  if(!event?.quantity || event.linkedOrderId)return
  const order=ledger.orders.find(o=>o.id===event.orderId)
  const trace=order?.scoreTrace
  const paid=trace?.items.find(i=>i.id===id && i.quantity)?.actual
  if(!paid?.triggered || !paid.targetIds?.length || !REGIMENTS[order.target])return
  const count=escortCards(id,trace.nonScoringCards).length
  const ids=paid.targetIds.filter(key=>event.targetIds.includes(key))
  if(count && ids.length)return {order,count,ids}
}

const followUp=(ledger,id)=>ledger?.itemEvents?.find(e=>e.phase==='ready' && e.id===id && e.triggered && e.linkedOrderId)
function pending(game,id){
  if(!owns(game,id) || !game.combatLedger?.itemEvents || followUp(game.combatLedger,id))return
  return opening(game.combatLedger,id)
}

export function escortPlans(game){
  const red=pending(game,guard),black=pending(game,blast)
  const plans=[]
  if(red){
    const type=red.order.target
    const count=game.allies.filter(u=>eligibleMember(u,type) && red.ids.includes(u.id)).length
    if(count)plans.push({kind:'rally',target:type,percent:red.count*ESCORT.rallyPercent,count})
  }
  if(black){
    const types=[...new Set(game.allies.filter(u=>eligibleMember(u,u.type)).map(u=>u.type))]
    for(const type of types)if(type!==black.order.target)
      plans.push({kind:'ambush',target:type,percent:black.count*ESCORT.ambushPercent})
  }
  return plans
}

const markedEnemy=game=>game.formation==='hunt' && game.tacticsReport?.focus?.type
export function ambushAim(game){
  const enemy=HOSTILE[markedEnemy(game)]
  return enemy?'优先'+enemy.name:'优先首领、后排'
}

export function ambushBrief(game){
  if(game.phase!=='ready' || game.formation!=='hunt' || !owns(game,blast))return ''
  const issued=followUp(game.combatLedger,blast)
  if(issued && !game.allies.some(u=>issued.targetIds.includes(u.id) && eligibleMember(u,u.type)))return ''
  if(!issued && !escortPlans(game).some(link=>link.kind==='ambush'))return ''
  return (issued?'奇袭已备':'换团可奇袭')+' · '+ambushAim(game)+'。指定目标已倒下时按自动顺序。'
}

export function escortHint(game){
  const plans=escortPlans(game)
  const red=plans.find(p=>p.kind==='rally'),black=plans.find(p=>p.kind==='ambush')
  if(red && black)return '对子给'+REGIMENTS[red.target].name+'回援 · 换团可奇袭'
  if(red)return '对子给'+REGIMENTS[red.target].name+' · '+red.count+' 人可回援'
  if(black)return '换团下令 · 首击奇袭 '+black.percent+'%'
  return ''
}

function linkOffer(game,id,plan,members){
  const from=pending(game,id)
  if(!from)return
  const same=from.order.target===plan.target
  const name=REGIMENTS[from.order.target].name
  const red=id===guard
  const targets=red?members.filter(u=>from.ids.includes(u.id)):members
  const remaining=red && game.allies.some(u=>eligibleMember(u,from.order.target) && from.ids.includes(u.id))
  const percent=from.count*(red?ESCORT.rallyPercent:ESCORT.ambushPercent)
  const needed=red?(!remaining?'原受令者已离阵':!same || plan.key!=='pair'?'对子再给'+name+'可回援':''):
    same?'改派其他战团可奇袭':''
  const reason=needed || (!targets.length?(red?'没有仍在阵的原受令者':'没有接令成员'):'')
  return {from:from.order.id,eligible:!reason,targets,reason:reason || (red?
    '回援 · '+targets.length+' 人各一次，受伤存活且低于半血时恢复 '+percent+'% 最大生命':
    '奇袭 · '+REGIMENTS[plan.target].name+'首个普攻追加 '+percent+'% 攻击，'+ambushAim(game))}
}

// The same quote is recalculated after disposition. Only the main order can
// issue a charge, and an empty regiment does not spend this wave's chance.
function offer(game,id,extras,type,size){
  const cards=escortCards(id,extras)
  const reason=issue(game.combatLedger,id)?'本波已用，下波可再触发。':
    !cards.length?'随打未计分的'+(id===guard?'红':'黑')+'牌可触发。':
    !size?'没有实际接到主令的成员，保留本波机会。':''
  const value=cards.length*(id===guard?ESCORT.shield:ESCORT.damage)
  return {eligible:!reason,value,reason:reason || cards.map(c=>c.suit+c.rank).join(' ')+' · '+REGIMENTS[type].name+
    (id===guard?' '+size+' 人各 +'+value+' 盾，后续对子给同团可回援':'首个普攻引爆 '+value+' 伤，至多 '+ESCORT.targets+' 敌，后续换团可奇袭')}
}

export function escortTrace(game,plan,cards){
  const rows=[]
  for(const id of ESCORT_ITEMS){
    if(!owns(game,id))continue
    const item=JOKER_BY_ID[id]
    const base={id,label:item.name,quantity:1,condition:escortRule(id)+item.description,actual:null}
    if(id===court){
      const count=faceCount(cards)
      rows.push({...base,phase:'muster',eligible:plan.royalOrder,applied:plan.royalOrder,potential:{},
        reason:plan.royalOrder?count+' 张人头牌 · 三星应召，第三幕不叠加。':'还差 '+(3-count)+' 张 J/Q/K，未计分也算。'})
      continue
    }
    const members=game.allies.filter(u=>eligibleMember(u,plan.target)).concat(plan.recruits.filter(u=>u.type===plan.target))
    const link=linkOffer(game,id,plan,members)
    if(link){
      rows.push({...base,phase:'afterOrder',link:link.from,eligible:link.eligible,applied:link.eligible,reason:link.reason,potential:{}})
      continue
    }
    const extras=cards.filter(c=>!plan.scoringIds.includes(c.id))
    const size=members.length
    const {eligible,value,reason}=offer(game,id,extras,plan.target,size)
    rows.push({...base,phase:'afterOrder',eligible,applied:eligible,reason,
      potential:!eligible?{}:id===guard?{shield:value*size}:{damagePerTarget:value}})
  }
  return rows
}

export function issueEscort(game,plan,cards,items){
  for(const id of [guard,blast]){
    // Keep a pre-update pending recruit on the original contract.
    if(!items.has(id) || !owns(game,id))continue
    const members=game.allies.filter(u=>eligibleMember(u,plan.target))
    const row=items.get(id)
    const link=linkOffer(game,id,plan,members)
    if(link){
      // A pre-update pending placement never quoted a second effect.
      if(plan.scoreTrace?.items.find(i=>i.id===id)?.link!==link.from)continue
      row.reason=link.reason
      if(!link.eligible)continue
      trigger(game,id,link.reason)
      row.triggered=true
      row.linkedOrderId=link.from
      row.targetIds=link.targets.map(u=>u.id)
      continue
    }
    const extras=cards.filter(c=>!plan.scoringIds.includes(c.id))
    const {eligible,value,reason}=offer(game,id,extras,plan.target,members.length)
    row.reason=reason
    if(!eligible)continue
    trigger(game,id,reason)
    row.triggered=true
    row.targetIds=members.map(u=>u.id)
    if(id===guard){
      for(const member of members)member.shield+=value
      row.effective=true
      row.effects={shield:value*members.length,targets:members.length}
    }
  }
}

// Use the recorded deal, not current hand, current regiment or a saved
// multiplier. A replacement or mirror cannot inherit another soldier's charge.
export function detonateEscort(game,unit,target,delay,damageUnit){
  const ledger=game.combatLedger
  if(game.phase!=='battle' || !ledger?.started || ledger.ended || !owns(game,blast) ||
    unit.side!=='ally' || unit.echoUntil!=null || !unit.attacks)return
  const start=issue(ledger,blast)
  if(!start?.targetIds.includes(unit.id) || ledger.itemEvents.some(e=>e.id===blast &&
    e.phase==='battle' && e.orderId===start.orderId))return
  const order=ledger.orders.find(o=>o.id===start.orderId)
  const trace=order?.scoreTrace
  const actual=trace?.items.find(i=>i.id===blast && i.quantity)?.actual
  if(!actual?.triggered || !actual.targetIds?.includes(unit.id) || order.target!==unit.type)return
  const amount=escortCards(blast,trace.nonScoringCards).length*ESCORT.damage
  if(!amount)return
  const enemies=game.enemies.filter(e=>e.hp>0 && !e.dead && distance(e,target)<=ESCORT.radius)
    .sort((a,b)=>distance(a,target)-distance(b,target)).slice(0,ESCORT.targets)
  const reason=displayName(unit)+'首击引爆'+(enemies.length?'，命中 '+enemies.length+' 敌。':'时范围内已无存活敌军，伤害 0。')
  resolveBlast(game,enemies,amount,delay,damageUnit,reason,start)
  effect(game,'burst',target.x,target.y,'引爆',JOKER_BY_ID[blast].color,{life:.45+delay,maxLife:.45})
}

export function resolveBlast(game,enemies,amount,delay,damageUnit,reason,start){
  let damage=0,shieldDamage=0
  for(const enemy of enemies){
    const shield=enemy.shield || 0
    damage+=damageUnit(game,enemy,amount,delay,{system:blast,label:JOKER_BY_ID[blast].name})
    shieldDamage+=shield-(enemy.shield || 0)
  }
  recordItemEvent(game,{id:blast,quantity:1,triggered:true,effective:damage+shieldDamage>0,reason,
    effects:{damage,shieldDamage,targets:enemies.length}},
    {orderId:start?.orderId,orderOrdinal:start?.orderOrdinal,targetIds:enemies.map(e=>e.id)})
}

// Battle events spend the linked order, never a charge on the unit. A
// replacement, a mirror or a previous wave cannot borrow either effect.
function outstanding(game,id,unit){
  const ledger=game.combatLedger
  if(game.phase!=='battle' || !ledger?.started || ledger.ended || unit.side!=='ally' ||
    !owns(game,id) || !game.allies.includes(unit))return
  const link=followUp(ledger,id)
  if(!link?.targetIds.includes(unit.id) || ledger.itemEvents.some(e=>e.phase==='battle' &&
    e.id===id && e.orderId===link.orderId && (id===blast || e.targetIds.includes(unit.id))))return
  const order=ledger.orders.find(o=>o.id===link.orderId)
  const actual=order?.scoreTrace?.items.find(i=>i.id===id && i.quantity)?.actual
  if(!actual?.triggered || actual.linkedOrderId!==link.linkedOrderId ||
    !actual.targetIds?.includes(unit.id) || !eligibleMember(unit,order.target))return
  const from=opening(ledger,id)
  if(!from || from.order.id!==link.linkedOrderId || ledger.orders.indexOf(order)<=ledger.orders.indexOf(from.order))return
  if(id===guard ? (order.key!=='pair' || order.target!==from.order.target || !from.ids.includes(unit.id))
    : order.target===from.order.target)return
  return {count:from.count,link}
}

export function rallyOnInjury(game,unit,delay,healUnit){
  if(unit.side!=='ally' || unit.hp<=0 || unit.hp*2>=unit.maxHp)return
  const offer=outstanding(game,guard,unit)
  if(!offer)return
  const {link,count}=offer
  const healed=healUnit(game,unit,Math.round(unit.maxHp*count*ESCORT.rallyPercent/100),delay,
    {system:guard,label:JOKER_BY_ID[guard].name})
  recordItemEvent(game,{id:guard,quantity:1,triggered:true,effective:healed>0,
    reason:displayName(unit)+'低于半血，触发回援。',effects:{healed,targets:1}},
    {orderId:link.orderId,orderOrdinal:link.orderOrdinal,targetIds:[unit.id]})
}

const priority=enemy=>isBoss(enemy.type)?0:isBackline(enemy.type)?1:2
export function ambushOnAttack(game,unit,delay,damageUnit){
  if(!unit.attacks || !owns(game,blast))return
  const offer=outstanding(game,blast,unit)
  if(!offer)return
  const {link,count}=offer
  // The marked class only redirects the item hit. It grants neither
  // a basic attack nor a hit in the hunters' own combat ledger.
  const mark=markedEnemy(game)
  const rank=e=>e.type===mark?-1:priority(e)
  const target=game.enemies.filter(e=>e.hp>0 && !e.dead && !e.breached)
    .sort((a,b)=>rank(a)-rank(b) || a.x-b.x)[0]
  const reason=displayName(unit)+(target?'奇袭'+target.name+'。':'出手后已无存活目标，奇袭伤害 0。')
  const amount=Math.round(unit.atk*count*ESCORT.ambushPercent/100)
  resolveBlast(game,target?[target]:[],amount,delay,damageUnit,reason,link)
  if(target)effect(game,'burst',target.x,target.y,'奇袭',JOKER_BY_ID[blast].color,{life:.45+delay,maxLife:.45})
}
