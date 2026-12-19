// Read-only alternative to H. A point here is only a preference between
// legal plays. The quote always uses the actual order / score preview.
import {canSelectHand, faceOf, owns} from './gameState.js'
import {playedFace, selectedCards} from './deck.js'
import {activeProfessionJobs, HEALING_JOBS, professionId} from './professionFusion.js'
import {availableHands, growthOption} from './handRoutes.js'
import {previewHand} from './handPlan.js'
import {mergeKind, fusionCost, professionTransfer} from './forge.js'
import {FIELD_LIMIT} from './campaignRules.js'
import {REGIMENTS,ORDER_BOOK,rankOf,scoringHand} from './orders.js'
import {guardLine} from './tactics.js'
import {wingThreat} from './wingRaid.js'
import {SIGNATURES, signatureOf, signatureOrder} from './signature.js'

const clears = job => ['pike','blade','fire','alchemist'].includes(job)
const shoots = unit => unit.type==='mage' || unit.type==='ranger'
const front = unit => unit.type==='knight'

// One card short of the performer's preferred primary. Ghost can use a
// visible rank shift instead and keeps its normal scoring-only choices.
function groups(cards,key){
  const sizes=new Map()
  for(const c of cards)sizes.set(c[key],(sizes.get(c[key])||0)+1)
  return [...sizes.values()].sort((a,b)=>b-a)
}
const draws={
  fire:{key:'flush',note:'留四张等同花',near:cards=>groups(cards,'suit')[0]>=4},
  archer:{key:'three',note:'留对子等三条',near:cards=>groups(cards,'rank')[0]>=2},
  shield:{key:'fullHouse',note:'留牌等葫芦',near:cards=>{
    const [a,b]=groups(cards,'rank')
    return b>=1 && (a>=3 || b>=2)
  }},
  cavalry:{key:'straight',note:'留牌等顺子',near:cards=>{
    const ranks=new Set(cards.map(rankOf))
    if(ranks.has(14))ranks.add(1)
    for(let start=1;start<=10;start++){
      if([0,1,2,3,4].filter(step=>ranks.has(start+step)).length>=4)return true
    }
    return false
  }},
}

function company(game){
  const army=game.allies.filter(u=>u.hp>0 && !u.dead && u.echoUntil==null)
  const jobs=army.flatMap(activeProfessionJobs)
  return {
    army, front:army.some(front), ranged:army.some(shoots),
    needsGuard:army.filter(shoots).length>=2 && army.filter(front).length===1,
    area:jobs.some(clears), healing:jobs.some(job=>HEALING_JOBS.includes(job)),
    signature:army.some(u=>signatureOf(game,u)),
    guard:game.formation==='guard' && army.some(front) &&
      (wingThreat(game.wave,game.schedule,game.difficulty) ||
       ['unled','ordered'].includes(guardLine(army,game.combatLedger.orders))),
  }
}

function goalFor(game,team,hands){
  if(game.handsLeft<2 || game.allies.length+1>=FIELD_LIMIT)return null
  const job=SIGNATURES[game.doctrine]?.job, draw=draws[job]
  if(!draw || team.army.some(u=>professionId(u)===job))return null
  if(hands.some(row=>row.plan.key===draw.key || row.plan.grade>=3))return null
  const pool=game.hand.map(c=>playedFace(game,c)).sort((a,b)=>rankOf(a)-rankOf(b))
  return draw.near(pool)?{...draw,pool}:null
}

// Missing capabilities are counted only once, including a functioning
// secondary. Reach belongs to the main profession, never its partner.
function recruitFit(game,team,plan){
  const recruit=plan.recruits[0]
  const donor=plan.reserve[0]
  const job=professionId(recruit || donor)
  const healing=HEALING_JOBS.includes(job)
  const healNeed=!team.healing && healing
  const areaNeed=!team.area && clears(job)
  if(plan.returning)return [90,'主将归队']
  if(game.doctrine==='escape' && !team.signature){
    if(job==='shield' && recruit && !team.army.some(u=>professionId(u)==='shield'))
      return [28,'留盾卫主职配牧师']
    if(job==='priest'){
      const priest=recruit || donor
      const leader=team.army.find(u=>professionId(u)==='shield' && !u.locked &&
        mergeKind(u,priest)==='profession' && professionTransfer(u,priest).tier==='firstPartner')
      if(leader){
        const cost=fusionCost(game,leader,priest)
        if(cost<=game.gold)return [32,cost+' 金可融圣骑士','knight']
      }
    }
  }
  if(!recruit){
    // A full roster doesn't receive the new job just for playing the cards.
    // Use the workshop's actual availability, cost, lead and guaranteed grade.
    const grow=growthOption(game,plan)
    if(grow?.kind==='ascend')return [55,'保底可同品进阶']
    if(grow?.kind==='promote' && grow.share){
      const unit=team.army.find(u=>u.id===grow.unitId)
      return [15,'可给'+plan.profession+'升星',unit.type]
    }
    if(grow?.kind==='profession' && (healNeed || areaNeed))
      return [18,'可花 '+grow.price+' 金融合补'+(healNeed?'治疗':'群攻')]
    if(!team.ranged && shoots(donor) && team.army.some(u=>!u.locked && !u.standard && !u.command))
      return [16,'可替换上阵补后排']
    return [0,'']
  }
  if(!team.front && front(recruit))return [11,'补前排']
  if(front(recruit) && team.needsGuard)return [24,'补第二名前排']
  if(healNeed && team.front)
    return [owns(game,'heart-engine')?16:owns(game,'red-echo')?2:9,'补持续治疗']
  if(shoots(recruit) && !team.ranged)
    return [game.formation==='hunt'?32:24,'补后排火力']
  if(areaNeed)return [10,'补群攻']
  const copies=team.army.filter(u=>professionId(u)===job).length
  // A healer partner can already sustain a small company. An additional
  // healer costs a slot that could hold an attacker.
  if(healing && team.healing)return [-10*(1+copies),'']
  if(copies)return [-14*copies,'']
  if(clears(job) && team.area && front(recruit))return [-12,'']
  return [0,'']
}

// Cycle only low cards that keep the exact scoring faces and do not forfeit
// Light March. Never discard a held, palmed or reprinted card as a kicker.
function takeExtras(game,draw,plan,ids){
  if(plan.buildPlan.light || ids.length>=5)return ids
  const {pool}=draw
  const picked=selectedCards(game,ids).map(c=>playedFace(game,c)),out=ids.slice()
  for(const card of pool){
    if(ids.includes(card.id) || card.id===game.palmedCard?.id || card.id===game.returnedCardId || card.baseFace)continue
    const result=scoringHand([...picked,card])
    if(result.key!==plan.key || result.scoring.some(c=>!ids.includes(c.id)))continue
    if(!draw.near(pool.filter(c=>c!==card && !out.includes(c.id))))continue
    picked.push(card)
    out.push(card.id)
    if(out.length===5)break
  }
  return out
}

function rank(game,team,{ids,plan:p}){
  const [fit,note,growType]=recruitFit(game,team,p)
  const army=team.army.concat(p.recruits)
  const targets=[...new Set(army.map(u=>u.type))]
  const left=game.energy-p.cost+p.buildPlan.light+p.buildPlan.diamondRefund
  const next=game.handsLeft>1 && game.paidHandsLeft<2
  const signature=p.recruits.some(u=>signatureOf(game,u))
  const hand=6*p.grade + .45*p.statBonus + 2*Math.log2(p.score.total+1)
  const cost=next && left<2 ? 20 : p.cost
  let best
  const suits=selectedCards(game,ids)
  const draw=team.draw
  const duplicateBlade=p.key==='high' && team.army.some(u=>professionId(u)==='blade')
  const keeps=draw && !p.returning && !duplicateBlade && (game.paidHandsLeft>1 || left>=ORDER_BOOK[draw.key].cost) &&
    draw.near(draw.pool.filter(c=>!ids.includes(c.id)))
  const play=keeps?takeExtras(game,draw,p,ids):ids
  for(const target of targets){
    const count=army.filter(u=>u.type===target).length
    let points=hand-cost
    let priority=0,why=p.order+'给'+REGIMENTS[target].name+' '+count+' 人'
    function prefer(n,reason){
      points+=n
      if(n>priority){priority=n;why=reason}
    }
    if(!growType || growType===target)prefer(fit,note)
    if(owns(game,'red-echo') && suits.some(c=>c.suit==='♥'))prefer(9,'红心计分触发回响')
    if(owns(game,'diamond-bank') && suits.some(c=>c.suit==='♦'))prefer(8,'方片计分赚金')
    if(owns(game,'crossfire') && target==='ranger' && p.bonus.force)prefer(9,'强化双生箭')
    if(p.level>1)prefer(3*(p.level-1),p.order+' Lv.'+p.level)
    if(game.champion?.unitId && army.some(u=>u.id===game.champion.unitId && u.type===target))
      prefer(5,'主将受令')
    if(p.key==='three' && p.branch && target==='ranger')
      prefer(18,'游侠受令 · '+p.branch.name)
    if(game.formation==='hunt' && ['mage','ranger'].includes(target) && (p.bonus.force || p.bonus.haste))
      prefer(10,'猎手阵强化后排')
    if(p.key==='pair' && target==='knight' && team.guard && (!next || left<2))
      prefer(26,'列盾收尾护卫')
    // Once the five seats are filled, drawing a rare contract won't field
    // that job automatically. Value a complete hand while there is a seat.
    const recruit=p.recruits[0]
    if(recruit && !team.army.some(u=>professionId(u)===professionId(recruit))){
      if(p.scoringIds.length===5)prefer(20,'五张计分补新职业')
      if(shoots(recruit) && !game.trickUsed && game.doctrine==='arcane' && recruit.level>=2)
        prefer(12,'复制升星后的火力')
      if(shoots(recruit) && !team.ranged && !game.trickUsed && game.doctrine==='voice' && team.front)
        prefer(12,'为复令补后排')
    }
    if(keeps)prefer(14+6*play.length,draw.note)
    if(signature && !team.signature)prefer(26,'招牌主职入阵')
    if(!game.tacticsReport.signature && (team.signature || signature) && signatureOrder(game,{...p,target}))
      prefer(18,'招牌兵可蓄势')
    const protect=p.bonus.shield || p.bonus.vitality
    points+=count*3+(protect && target==='knight'?5:0)
    if(play.length>ids.length)why='随打 '+(play.length-ids.length)+' 张，'+draw.note
    if(!best || points>best.points)best={points,why,ids:play,target}
  }
  return best
}

export function formationHint(game){
  if(!canSelectHand(game) || game.selected.length)return null
  const team=company(game)
  let best
  const hands=availableHands(game)
  team.draw=goalFor(game,team,hands)
  for(const row of hands){
    const option=rank(game,team,row)
    if(option && (!best || option.points>best.points))best=option
  }
  if(!best)return null
  const {ids,target,why}=best
  const view=Object.create(game,{orderTarget:{value:target}})
  const p=previewHand(view,ids,{trace:false})
  if(!p.canDeploy || p.target!==target || !p.targetCount)return null
  return {id:'formation',wave:game.wave,at:game.stats.deploys,ids,target,why,
    faces:selectedCards(game,ids).map(c=>faceOf(playedFace(game,c))),
    key:p.key,hand:p.name,score:p.score.total,cost:p.cost,profession:p.profession,overflow:!!p.overflow}
}

export function pickFormationHint(game,hint){
  const live=formationHint(game)
  if(!live || JSON.stringify(live)!==JSON.stringify(hint))return false
  game.selected=live.ids.slice()
  game.orderTarget=live.target
  return true
}
