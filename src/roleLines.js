// Alternatives to H, never an auto-player. Only inspect the visible rack,
// current army, public wave and already issued orders. Don't peek at draws.
import {canSelectHand, faceOf, owns} from './gameState.js'
import {playedFace, selectedCards, shiftedRank} from './deck.js'
import {availableHands, escortRoutes} from './handRoutes.js'
import {previewHand} from './handPlan.js'
import {ambushAim, escortAvailable, escortPlans} from './escort.js'
import {diamondGold} from './itemEffects.js'
import {lifeItemPreview} from './playerLife.js'
import {FIELD_LIMIT, HEART_ENGINE, IRON_BANNER, MIRROR_SECONDS, RED_ECHO_HEAL} from './campaignRules.js'
import {REGIMENTS, ORDER_BOOK, echoOrderBonus, describeBonus} from './orders.js'
import {performerOf} from './performers.js'
import {useTrick} from './performerActions.js'
import {pickFormationHint} from './formationHint.js'

const name=type=>REGIMENTS[type].name
const living=u=>u.hp>0 && !u.dead && u.echoUntil==null
const types=(game,hand)=>[...new Set([...game.allies.filter(living), ...hand.plan.recruits].map(u=>u.type))]
const viewOf=(game,key,value)=>Object.create(game,{[key]:{value}})
const cardsOf=(game,row)=>selectedCards(game,row.ids).map(c=>playedFace(game,c))
const offensive=h=>h.plan.bonus.force || h.plan.bonus.haste
const firstType=(team,...choices)=>choices.find(t=>team.includes(t)) || team[0]

// Return a small, serializable quote. The action below derives it again
// before selecting anything. No speculative unit, talent or roll survives.
function quote(game,row,id,title,why,{target=row.plan.target,secondary,shift}={}){
  const view=viewOf(game,'orderTarget',target)
  const p=previewHand(view,row.ids,{trace:false,secondary})
  if(!p.canDeploy || !p.targetCount || p.target!==target || p.secondary!==secondary)return
  const cards=cardsOf(game,row)
  return {wave:game.wave,at:game.stats.deploys,actor:game.doctrine,id,title,why,
    ids:row.ids,faces:cards.map(c=>({rank:c.rank,suit:c.suit,extra:!p.scoringIds.includes(c.id)})),
    target,count:p.targetCount,secondary,shift,key:p.key,hand:p.name,score:p.score.total,
    cost:p.cost,profession:p.profession,gain:p.description,overflow:!!p.overflow}
}

// Only propose a one-step change if the moved card itself scores in a
// repeated rank. Offer a second route to an understaffed front line.
function palm(game,hands){
  const team=game.allies.filter(living)
  const gap=team.length<FIELD_LIMIT && team.some(u=>u.type==='knight') && !team.some(u=>u.type==='healer')
  if(game.trickUsed || game.palmedCard)return {}
  let best,medic
  for(const card of game.hand)for(const step of [-1,1]){
    const rank=shiftedRank(card.rank,step)
    if(!rank || !game.hand.some(c=>c.rank===rank))continue
    const shift={id:card.id,step,from:faceOf(card),to:card.suit+rank}
    const view=viewOf(game,'palmedCard',shift)
    const choices=availableHands(view,cards=>cards.some(c=>c.id===card.id) &&
      cards.some(c=>c.id!==card.id && c.rank===rank))
    const row=choices[0]
    if(!row)continue
    const pair=gap && choices.find(h=>h.plan.key==='pair')
    if(pair && (!medic || pair.plan.score.total>medic.row.plan.score.total))medic={row:pair,view,shift}
    if(!best || row.plan.score.total>best.row.plan.score.total ||
      (row.plan.score.total===best.row.plan.score.total && row.plan.cost<best.row.plan.cost))
      best={row,view,shift}
  }
  if(!best)return {}
  const {row,view,shift}=best
  const front=types(game,row).includes('knight')
  const hint=row.plan.bannerCardId && front?'满血铁卫可留 '+IRON_BANNER.heal+' 治疗':'改点牌参与计分'
  const primary=quote(view,row,'role','袖里换点',shift.from+' → '+shift.to+' · '+hint,{shift})
  const natural=gap && hands.find(h=>h.plan.key==='pair')
  if(medic && row.plan.key!=='pair' && (!natural || medic.row.plan.score.total>natural.plan.score.total)){
    const {shift,row,view}=medic
    const pair={...row,ids:[shift.id,...row.ids.filter(id=>id!==shift.id)]}
    return {primary,alternative:quote(view,pair,'medic','补入牧师',shift.from+' → '+shift.to+' · 队中还缺治疗',{shift})}
  }
  if(natural && row.plan.key!=='pair')return {primary,alternative:
    quote(game,natural,'medic','补入牧师','保留戏法 · 列盾给铁卫',{target:'knight'})}
  return {primary}
}

function suitLine(game,hands,red){
  const suit=red?'♥':'♦'
  const count=h=>cardsOf(game,h).filter(c=>c.suit===suit).length
  // Prioritize the second heart only when it actually restores a life.
  const entries=hands.filter(count)
  if(!entries.length)return
  if(red){
    const life=h=>lifeItemPreview(game,{scoring:cardsOf(game,h)}).redEchoLife.restored
    const h=entries.find(life) || entries[0]
    const gain=life(h)
    return quote(game,h,'role','红心回响',count(h)+' 张计分红心 × '+RED_ECHO_HEAL+' 治疗'+
      (gain?' · 玩家生命 +'+gain:' · 满血留到战中'))
  }
  const yieldOf=h=>diamondGold(cardsOf(game,h))
  const [h]=entries.sort((a,b)=>yieldOf(b)-yieldOf(a))
  const gold=yieldOf(h)
  const keep=game.hand.find(c=>!h.ids.includes(c.id) && c.baseFace)
  const next=game.mode==='endless' || game.wave<game.campaignLength
  const note=next && keep?' · 留到战后可藏 '+faceOf(keep):' · 仅计分方片生效'
  return quote(game,h,'role','贪婪镀金','金币 +'+gold+note)
}

function mirror(game,hands){
  const third=owns(game,'third-act') && (game.stats.deploys+1)%3===0
  if(!third && game.trickUsed)return
  const row=third?hands[0]:hands.find(offensive)
  if(!row)return
  const team=types(game,row)
  const target=firstType(team,'mage','ranger','knight','healer')
  const recruit=row.plan.recruits[0] || row.plan.reserve[0]
  const before=Math.max(row.plan.returning?game.champion.level:1,row.plan.royalOrder?3:1)
  const star=third && recruit.level>before
  const note=star?(row.plan.overflow?'待安置新兵':'新兵')+'升至 '+recruit.level+' 星':
    row.plan.description
  if(game.trickUsed && !star)return
  return quote(game,row,'role',star?'第三幕':'镜中替身',note+
    (game.trickUsed?'':' · 接战再复制'+name(target)+' '+MIRROR_SECONDS+' 秒'),{target})
}

export function echoPreview(plan){
  if(!plan.bonus)return ''
  const hold=plan.branch?.id==='hold' ? plan.branch.value : 0
  const show=b=>describeBonus(hold?{...b,shield:(b.shield || 0)+hold}:b)
  const base=show(echoOrderBonus(plan.bonus))
  return plan.echoCaptainBonus?'副队 '+base+' · 主将 '+show(plan.echoCaptainBonus):'副队每人'+base
}

function puppet(game,hands){
  if(game.trickUsed)return
  for(const h of hands){
    const team=types(game,h)
    if(team.length<2)continue
    const main=offensive(h)?firstType(team,'ranger','mage','knight'):firstType(team,'knight')
    const other=team.filter(t=>t!==main)
    const secondary=firstType(other,'healer','ranger','mage')
    const p=previewHand(viewOf(game,'orderTarget',main),h.ids,{trace:false,secondary})
    return quote(game,h,'role','木偶复令',name(secondary)+' · '+echoPreview(p),{target:main,secondary})
  }
  // First hand or a single regiment. Don't suggest echo without a recipient.
  const first=hands.find(h=>h.plan.key==='three' && h.plan.actualUnits)
  if(first)return quote(game,first,'role','先招游侠',owns(game,'crossfire')?'双生箭需另有存活目标':'凑齐两团后可复令')
  const high=!game.allies.length && hands.find(h=>h.plan.key==='high' && h.plan.actualUnits &&
    hands.some(p=>p.plan.key==='pair' && !p.ids.includes(h.ids[0]) &&
      game.energy-h.plan.cost+h.plan.buildPlan.light+h.plan.buildPlan.diamondRefund>=(game.paidHandsLeft>1?0:ORDER_BOOK.pair.cost)))
  if(high && game.handsLeft>1)
    return quote(game,high,'role','先立前排','留对子招牧师，再试双团复令')
}

function lifeline(game,hands){
  const priest=game.allies.some(u=>living(u) && u.type==='healer')
  const grail=owns(game,'heart-engine')
  if(!priest){
    const pair=hands.find(h=>h.plan.key==='pair')
    if(!pair)return
    return quote(game,pair,'role','补入牧师',pair.plan.overflow?'满编需替换上阵，集训不会增加牧师':
      grail?'有效治疗可给荆棘圣杯蓄能':'有伤员时牧师可治疗',
      {target:firstType(types(game,pair),'knight','healer')})
  }
  if(!grail && game.trickUsed)return
  const h=hands.find(offensive)
  if(!h)return
  const note=grail?'圣杯约差 '+Math.ceil(HEART_ENGINE.threshold-game.healedCharge)+' 有效治疗':'开战后可给前排系绳'
  return quote(game,h,'role','强化牧师',h.plan.description+' · '+note,{target:'healer'})
}

function character(game,hands,actor){
  switch(actor.id){
    case 'mirror': return mirror(game,hands)
    case 'bell': return owns(game,'red-echo') && suitLine(game,hands,true)
    case 'sleeve': return owns(game,'diamond-bank') && suitLine(game,hands,false)
    case 'voice': return puppet(game,hands)
    case 'escape': return lifeline(game,hands)
  }
}

function follow(game,hands){
  for(const link of escortPlans(game)){
    if(link.kind==='rally'){
      const pair=hands.find(h=>h.plan.key==='pair')
      if(pair)return quote(game,pair,'rally','同团回援',link.count+' 人低于半血可各回 '+link.percent+'% 生命',link)
    }else{
      return quote(game,hands[0],'ambush','换团奇袭','首击追加 '+link.percent+'% 攻击 · '+ambushAim(game),link)
    }
  }
  if(game.allies.length!==FIELD_LIMIT ||
    !escortAvailable(game,'blood-pact') && !escortAvailable(game,'last-laugh'))return
  const row=escortRoutes(game).find(r=>r.id==='shield' || r.id==='blast')
  if(row)return quote(game,row,row.id,row.title,row.note)
}

// Up to two choices. Merge the ordinary score option into an identical
// role line. A continuation of an earlier hand takes priority over score.
export function playLines(game){
  if(!canSelectHand(game) || game.selected.length)return []
  const hands=availableHands(game)
  if(!hands.length)return []
  const actor=performerOf(game.doctrine)
  const {primary:role,alternative}=actor.id==='ghost'?palm(game,hands):{primary:character(game,hands,actor)}
  const link=follow(game,hands)
  if(!role && !link)return []
  const best=hands[0]
  const base=quote(game,best,'score','计分牌最高分',best.plan.description)
  const rows=[]
  for(const candidate of [link,role,alternative,base]){
    if(!candidate || rows.length===2)continue
    if(rows.some(r=>r.target===candidate.target && r.ids.join()===candidate.ids.join() &&
      r.secondary===candidate.secondary && r.shift?.id===candidate.shift?.id && r.shift?.step===candidate.shift?.step))continue
    rows.push(candidate)
  }
  return rows
}

// Explicit confirmation is needed for a shift. A voice selection only
// stages the two groups. The existing 复令出牌 action pays and commits.
export function pickLine(game,line,confirmShift=false){
  if(!line || !canSelectHand(game) || game.selected.length)return false
  if(line.id==='formation')return pickFormationHint(game,line)
  const live=playLines(game).find(r=>r.id===line.id)
  if(!live || JSON.stringify(live)!==JSON.stringify(line))return false
  // quote validated the post-selection regiment, including incoming units.
  if(live.shift && (!confirmShift || !useTrick(game,live.shift.id,live.shift.step)))return false
  game.selected=live.ids.slice()
  game.orderTarget=live.target
  return true
}
