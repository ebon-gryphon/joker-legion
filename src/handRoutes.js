import {ambushAim,escortAvailable,escortCards,escortPlans,faceCount} from './escort.js'
import {hasBuildPassive} from './buildPassives.js'
import {FIELD_LIMIT,ESCORT} from './campaignRules.js'
import {canSelectHand,owns} from './gameState.js'
import {playedFace,selectedCards} from './deck.js'
import {previewHand,setOrderTarget} from './handPlan.js'
import {mergeKind,materialShare,professionTransfer,nextPartnerCost,fusionTierLabel,percentage} from './forge.js'
import {ORDER_BOOK,scoringHand,rankOf} from './orders.js'
import {fieldCaptain} from './captainOrders.js'
import {guardLine} from './tactics.js'
import {bellPlan,wingThreat} from './wingRaid.js'
import {displayName} from './soldierIdentity.js'
import {QUALITIES} from './quality.js'
import {JOBS,ROYAL_MARCHES} from './jobs.js'

const present=u=>u.hp>0 && !u.dead && u.echoUntil==null
const face=c=>c.suit+c.rank
const sameCards=(a,b)=>a.length===b.length && a.every(id=>b.includes(id))
// Inherit just the reads the normal preview needs. Copying a reactive game
// here would subscribe the whole comparison to the animation clock.
function previewFor(game,ids,target){
  const view=Object.create(game,{orderTarget:{value:target}})
  return previewHand(view,ids,{trace:false})
}

// Look at the printed contract, never the as-yet unrevealed unit or its talents.
// Use exactly the same matching and dilution as the actual placement preview.
export function growthOption(game,plan,includePartner=true){
  const donor=plan?.reserve?.[0]
  if(!donor || !plan.canDeploy)return null
  const choices=game.allies.filter(present).map(unit=>({unit,kind:mergeKind(unit,donor)}))
  const cards=selectedCards(game,plan.scoringIds)?.map(c=>playedFace(game,c))
  if(!cards)return null
  const view={allies:game.allies,mode:game.mode,difficulty:game.difficulty,wave:game.wave,pendingRecruit:{unit:donor,cards,preview:plan}}
  for(const kind of ['ascend','promote','profession']){
    const price=kind==='profession'?nextPartnerCost(game):0
    if(kind==='profession' && (!includePartner || game.gold<price))break
    const options=choices.filter(row=>row.kind===kind && (kind!=='profession' ||
      professionTransfer(row.unit,donor).tier==='firstPartner'))
      .map(({unit})=>({unit,share:materialShare(view,unit,donor,kind)}))
      .sort((a,b)=>b.share-a.share || Number(a.unit.locked)-Number(b.unit.locked))
    const best=options[0]
    if(!best || (kind==='profession' && !best.share))continue
    const {unit,share}=best
    const name=displayName(unit)+' #'+unit.id.split('-').pop()
    const result=kind==='ascend'?'升至'+QUALITIES[unit.grade+1].name:
      kind==='promote'?unit.level+' → '+(unit.level+1)+' 星':
      '首副职 · '+JOBS[professionTransfer(unit,donor).learned[0]].name
    return {kind,unitId:unit.id,name,result,share,locked:!!unit.locked,
      price,material:'材料属性 '+percentage(share)}
  }
  return null
}

// Only enumerate the visible eight cards, ordered as a manual selection.
// Do not simulate a draw, reveal a quality roll or run future combat.
export function availableHands(game, include=null){
  const result=[]
  const pool=game.hand.map(card=>playedFace(game,card))
  function visit(start,cards){
    if(cards.length && (!include || include(cards)) && scoringHand(cards).scoring.length===cards.length){
      const ids=cards.map(c=>c.id)
      const plan=previewHand(game,ids,{trace:false})
      if(plan.canDeploy)result.push({ids,plan})
    }
    if(cards.length<5)for(let i=start;i<pool.length;i++)visit(i+1,[...cards,pool[i]])
  }
  visit(0,[])
  return result.sort((a,b)=>b.plan.score.total-a.plan.score.total || a.plan.cost-b.plan.cost ||
    b.plan.statBonus-a.plan.statBonus || a.ids.length-b.ids.length)
}

function reservePair(game,hands,pairs){
  if(game.handsLeft<2)return
  const nextPrice=game.paidHandsLeft>1?0:ORDER_BOOK.pair.cost
  for(const first of hands){
    const {cost,buildPlan}=first.plan
    if(game.energy-cost+buildPlan.light+buildPlan.diamondRefund<nextPrice)continue
    const leave=pairs.find(p=>p.ids.every(id=>!first.ids.includes(id)))
    if(leave)return {first,leave,nextPrice}
  }
}

export function handRoutes(game){
  if(!canSelectHand(game) || game.allies.length!==FIELD_LIMIT)return []
  const hands=availableHands(game)
  if(!hands.length)return []
  const rows=[]
  // Printing updates the existing objects. A mark must remember the original
  // faces even when both cards are reprinted together into another pair.
  const faces=ids=>selectedCards(game,ids).map(card=>{
    const {id,suit,rank}=playedFace(game,card)
    return {id,suit,rank}
  })
  function add(id,title,entry,target,note,hold){
    if(!entry || rows.length===3)return
    const {ids}=entry
    const plan=previewFor(game,ids,target)
    if(!plan.canDeploy || !plan.targetCount || plan.target!==target)return
    const duplicate=rows.find(r=>sameCards(r.ids,ids) && r.target===target)
    if(duplicate){
      if(hold){duplicate.hold=hold;duplicate.note=note}
      else if(!duplicate.hold && duplicate.id==='score')duplicate.note=note
      return
    }
    rows.push({id,title,ids,faces:faces(ids),target,plan,note,hold})
  }
  const best=hands[0]
  const army=game.allies.filter(present)
  const captain=fieldCaptain(game)
  const pairs=hands.filter(h=>h.plan.key==='pair')
  const guard=game.formation==='guard' && army.some(u=>u.type==='knight')
  const wings=guard && wingThreat(game.wave,game.schedule,game.difficulty)
  const line=guard && guardLine(army,game.combatLedger.orders)
  const bell=bellPlan(game)
  const forceFront=bell && bell.route!=='score' && best.plan.score.total>=bell.threshold
  const flank=guard && bell && bell.route!=='score' && !forceFront
  const needShield=wings || line==='unled' || line==='ordered' || flank
  const goal=wings ? (flank?'拦住两路侧袭':'封住两翼') : flank?'让钟援走正面':'保住护卫减伤'
  const growth=growthOption(game,best.plan,false)
  const scoreNote=growth ? growth.name+' · '+growth.result :
    best.plan.march ? '亲征 · '+ROYAL_MARCHES[best.plan.marchSuit].name :
    best.plan.waiting ? '可进候补' : '集训经验 +'+best.plan.trainingXp+'（未计上限）'
  add('score','本手高分',best,best.plan.target,scoreNote)
  // One choice per link. Show an actual legal pair or the best visible
  // scoring hand, with an explicit regiment. Leave the normal score row intact.
  const links=escortPlans(game)
  const rally=links.find(p=>p.kind==='rally')
  const ambush=links.find(p=>p.kind==='ambush' && p.target!==best.plan.target) || links.find(p=>p.kind==='ambush')
  function continuation(link,entry,title,note){
    if(!link || !entry)return
    const match=rows.find(r=>sameCards(r.ids,entry.ids) && r.target===link.target)
    if(match){
      // A score or formation card can already make this play. Do not
      // duplicate it or lose the follow-up when its tactical note changes.
      match.continuation=title+' · '+note
    }else add(link.kind,title,entry,link.target,note)
  }
  if(rally)continuation(rally,pairs[0],'同团回援',rally.count+' 人低于半血可各回 '+rally.percent+'% 生命')
  if(ambush)continuation(ambush,best,'换团奇袭','首击追加 '+ambush.percent+'% 攻击，'+ambushAim(game))
  if(needShield && pairs.length){
    const saved=reservePair(game,hands,pairs)
    if(saved){
      const cards=faces(saved.leave.ids)
      add('hold','留对收尾',saved.first,saved.first.plan.target,
        '留 '+cards.map(face).join(' ')+' 给铁卫'+goal,cards)
      const row=rows.find(r=>r.hold)
      if(row){
        const delta=best.plan.score.total-row.plan.score.total
        row.tradeoff=(delta?'本手少 '+delta+' 分':'本手得分不变')+
          '，下手打对子'+(saved.nextPrice?'需 '+saved.nextPrice+' 军令':'免军令')
      }
    }else add('guard',wings?'列盾封翼':flank?'拦截钟援':'护卫收尾',pairs[0],'knight','此手后出战可'+goal)
  }
  if(forceFront){
    const high=rows.find(r=>r.id==='score')
    if(high)high.note='钟援走正面 · '+high.note
  }
  if(captain && !game.royalMarch){
    const kings=new Set(game.hand.filter(c=>playedFace(game,c).rank==='K').map(c=>c.id))
    const entry=hands.find(h=>h.plan.scoringIds.some(id=>kings.has(id)))
    if(entry){
      const p=previewFor(game,entry.ids,captain.type)
      if(p.march)add('march','主将亲征',entry,captain.type,p.marchSuit+'K · '+ROYAL_MARCHES[p.marchSuit].name)
    }
  }
  const volley=hands.find(h=>h.plan.key==='three' && h.plan.branch)
  if(volley && army.some(u=>u.type==='ranger'))add('ranger','游侠集火',volley,'ranger','受令游侠 · '+volley.plan.branch.name)
  for(const partner of [false,true]){
    for(const h of hands){
      if(rows.length===3)return rows
      if(rows.some(row=>sameCards(row.ids,h.ids)))continue
      const g=growthOption(game,h.plan,partner)
      if(!g || !g.share)continue
      add('grow',g.price?fusionTierLabel(game,g.price) || '首副职搭配':g.kind==='ascend'?'同品进阶':'免费升星',
        h,h.plan.target,g.name+' · '+g.result+(g.price?' · '+g.price+' 金':''))
      break
    }
    if(rows.some(row=>row.id==='grow'))break
  }
  if(!needShield && guard && pairs.length)add('guard','铁卫列盾',pairs[0],'knight',
    '受令铁卫 '+army.filter(u=>u.type==='knight').length+' 人')
  return rows
}

// A candidate is only a shortcut to the existing hand and order selectors.
// Stale UI must not commit a hand whose cards, price, or target changed.
export function pickHandRoute(game,route){
  if(!route?.id || !Array.isArray(route.ids) || !Array.isArray(route.faces) || !route.plan?.score)return false
  const current=(route.side?escortRoutes(game):handRoutes(game)).find(r=>r.id===route.id)
  if(!current || current.target!==route.target || current.ids.join()!==route.ids.join() ||
    current.plan.score.total!==route.plan.score.total || current.plan.cost!==route.plan.cost ||
    current.plan.targetCount!==route.plan.targetCount || current.note!==route.note || current.continuation!==route.continuation || current.tradeoff!==route.tradeoff ||
    current.hold?.map(c=>c.id).join()!==route.hold?.map(c=>c.id).join() ||
    current.faces.some((c,i)=>!route.faces[i] || face(c)!==face(route.faces[i])) ||
    !setOrderTarget(game,current.target))return false
  game.selected=current.ids.slice()
  return true
}

// A pencil mark on the current rack only. Never pin cards in the deck or
// carry a target across an intervening play without checking it again.
export function heldPair(game,mark){
  if(!mark || mark.wave!==game.wave || !canSelectHand(game) || game.formation!=='guard' ||
    game.stats.deploys<mark.at || game.stats.deploys>mark.at+1 ||
    !game.allies.some(u=>present(u) && u.type==='knight'))return null
  const ids=mark.cards.map(c=>c.id)
  const cards=selectedCards(game,ids)
  if(!cards || cards.some((c,i)=>face(playedFace(game,c))!==face(mark.cards[i])))return null
  if(game.stats.deploys===mark.at)return sameCards(game.selected,mark.first)?{ids,ready:false}:null
  const p=previewFor(game,ids,'knight')
  return p.canDeploy && p.key==='pair' && p.target==='knight'?{ids,ready:true}:null
}

// Compare the same scoring faces, in the same lead order. The player may
// pin a hand by selecting it first. No cards are drawn or automatically added.
export function escortRoutes(game){
  if(!canSelectHand(game) || game.allies.length!==FIELD_LIMIT)return []
  const red=escortAvailable(game,'blood-pact'),black=escortAvailable(game,'last-laugh')
  const court=owns(game,'royal-command'),five=hasBuildPassive(game,'five-card-order')
  if(!red && !black && !court && !five)return []
  const selected=previewHand(game,game.selected,{trace:false})
  const bases=selected.key?[{ids:selected.scoringIds}]:availableHands(game)
  for(const {ids} of bases){
    if(ids.length>=5)continue
    const base=previewHand(game,ids,{trace:false})
    if(!base.canDeploy || !base.targetCount)continue
    const faces=ids=>selectedCards(game,ids).map(c=>{
      const {id,suit,rank}=playedFace(game,c)
      return {id,suit,rank}
    })
    const main=faces(ids)
    const pool=game.hand.filter(c=>!ids.includes(c.id)).map(c=>playedFace(game,c))
    const net=p=>p.cost-p.buildPlan.light-p.buildPlan.diamondRefund
    function row(id,title,cards,plan,note){
      return {id,title,ids:cards.map(c=>c.id),faces:faces(cards.map(c=>c.id)),target:plan.target,plan,note,side:true,
        tradeoff:'余 '+(game.energy-net(plan))+' 军令'+(plan.buildPlan.light?' · 含轻装返还':'')}
    }
    const options=[]
    function visit(start,extra){
      if(extra.length){
        const cards=main.concat(extra)
        const hand=scoringHand(cards)
        if(hand.key!==base.key || !sameCards(hand.scoring.map(c=>c.id),ids))return
        const shield=red?escortCards('blood-pact',extra).length*ESCORT.shield:0
        const blast=black?escortCards('last-laugh',extra).length*ESCORT.damage:0
        if(shield || blast || court && !base.royalOrder && faceCount(cards)>=3 || five && cards.length===5){
          const plan=previewFor(game,cards.map(c=>c.id),base.target)
          const royal=plan.royalOrder && !base.royalOrder
          if(plan.canDeploy && plan.score.total===base.score.total && (royal || plan.buildPlan.five || shield || blast)){
            const benefits=[]
            if(royal)benefits.push('三星应召')
            if(plan.buildPlan.five)benefits.push('五牌军势')
            if(shield)benefits.push('每人 +'+shield+' 盾')
            if(blast)benefits.push('首击引爆 '+blast+' 伤')
            if(royal && !plan.waiting)benefits.push('集训 '+base.trainingXp+' → '+plan.trainingXp+' 经验')
            options.push({cards,plan,royal,five:plan.buildPlan.five,shield,blast,benefits,
              spent:extra.reduce((n,c)=>n+rankOf(c),0)})
          }
        }
      }
      if(main.length+extra.length<5)for(let i=start;i<pool.length;i++)visit(i+1,[...extra,pool[i]])
    }
    visit(0,[])
    if(!options.length)continue
    const rows=[row('score','只出计分牌',main,base,'保留 '+(game.hand.length-main.length)+' 张原牌'+
      (base.waiting?' · 可候补':' · 集训 '+base.trainingXp+' 经验'))]
    for(const [id,title] of [['royal','皇家密令'],['five','五牌军势'],['shield','谢幕献礼'],['blast','最后的笑声']]){
      const pick=options.filter(o=>o[id]).sort((a,b)=>b[id]-a[id] ||
        (id==='five'?Number(b.royal)-Number(a.royal):0) || a.cards.length-b.cards.length ||
        b.benefits.length-a.benefits.length || a.spent-b.spent)[0]
      if(!pick || rows.some(r=>sameCards(r.ids,pick.cards.map(c=>c.id))))continue
      rows.push(row(id,title,pick.cards,pick.plan,pick.benefits.filter(b=>b!==title).join(' · ') || '五张出牌强化战令'))
    }
    return rows
  }
  return []
}
