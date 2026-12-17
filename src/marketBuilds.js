import { JOKER_BY_ID, HEART_ENGINE, FIELD_LIMIT } from './campaignRules.js'
import {escortCards,faceCount} from './escort.js'
import { remainingPaydays } from './fieldShop.js'
import { copies } from './gameState.js'
import { waveInfo } from './endless.js'
import {extraHandPrice,waveDiscards} from './deck.js'
import { CHIP_ITEMS } from './itemTrace.js'
import { oathShield, scoreItemChips } from './itemEffects.js'
import { finalScore, handScore, MAX_ORDER_LEVEL, scoringHand } from './orders.js'
import { gradeForScore, GRADES } from './quality.js'

function difference(trace,index,before,after) {
  const grade=gradeForScore(after)
  return {index,name:trace.hand.name,before,after,
    promotion:grade>gradeForScore(before)?GRADES[grade].name:null}
}

// Try the actual scoring cards in order with today's books and inventory.
// Keep that hand's final modifiers fixed. Never draw a card or reveal a recruit.
export function tryOrders(game,{item,study}={}) {
  if(item ? study || !CHIP_ITEMS.includes(item) : !study)return []
  const orders=game.lastCombatReport?.orders
  if(!orders?.length || orders.some(o=>!o.scoreTrace))return []
  const rows=[]
  const tickets=copies(game,'score-ticket')
  for(const [index,{scoreTrace:trace}] of orders.entries()){
    const {key}=trace.hand, level=game.handLevels[key]
    if(study && (key!==study || level>=MAX_ORDER_LEVEL))continue
    const cards=trace.scoringCards
    const {points,containsPair}=scoringHand(cards)
    // One ticket per successful hand. An extra ticket only changes the
    // first hand for which the current stock would have run out.
    const jokers=game.jokers.filter(j=>j.id!=='score-ticket' || index<tickets)
    const bonus=scoreItemChips({jokers},cards,key,containsPair)
    const extra=item && (item!=='score-ticket' || index===tickets)
      ? scoreItemChips({jokers:[{id:item}]},cards,key,containsPair) : 0
    const score=(lvl,chips)=>{
      const base=handScore(key,lvl,points+chips)
      return finalScore(base.chips,base.mult,trace.finalBonus?.percent)
    }
    const before=score(level,bonus)
    const after=score(study?level+1:level,bonus+extra)
    rows.push({...difference(trace,index,before,after),extra})
  }
  return rows
}

export function bestExample(rows) {
  // Prefer an actual score threshold, then the largest gain. Ties keep play order.
  return rows.filter(row=>row.after>row.before).sort((a,b)=>
    Number(!!b.promotion)-Number(!!a.promotion) || (b.after-b.before)-(a.after-a.before))[0]
}

export function sampleText(row) {
  return row.name+' '+row.before+' → '+row.after+(row.promotion?' · 达'+row.promotion:'')
}

// This is a separate view of the original receipt. Remove just one item's
// recorded contribution, leaving the other layers and actual multiplier intact.
export function chipImpact(combat) {
  const rows=[]
  for(const [index,order] of (combat?.orders || []).entries()){
    const trace=order.scoreTrace
    if(!trace)continue
    for(const {id,delta,quantity} of trace.chipBonuses){
      if(!CHIP_ITEMS.includes(id) || delta<=0 || delta>trace.chipsBeforeMult)continue
      const before=finalScore(trace.chipsBeforeMult-delta,trace.mult,trace.finalBonus?.percent)
      rows.push({...difference(trace,index,before,trace.finalScore),id,delta,quantity,item:JOKER_BY_ID[id].name})
    }
  }
  return rows
}

export function shopFit(game,id) {
  if(game.soldShop.includes(id))return ''
  const report=game.lastCombatReport
  if(CHIP_ITEMS.includes(id)){
    const rows=tryOrders(game,{item:id})
    if(!rows.length)return ''
    const match=bestExample(rows)
    if(!match)return id==='score-ticket'?'现有票已够这 '+rows.length+' 手':'上波 '+rows.length+' 手均不匹配'
    return '试牌 · '+sampleText(match)
  }
  const army=game.allies.filter(u=>u.hp>0 && !u.dead && u.echoUntil==null)
  const count=type=>army.filter(u=>u.type===type).length
  const orders=report?.orders || []
  const traces=orders.map(o=>o.scoreTrace).filter(Boolean)
  const complete=traces.length && traces.length===orders.length
  const cards=traces.flatMap(t=>t.scoringCards)
  const heals=report?.totals?.healed
  switch(id){
    case 'iron-banner': return '铁卫 '+count('knight')+' 人 · '+(game.doctrine==='iron'?'改点计分可留治疗':'满血不留治疗')
    case 'crossfire': return count('ranger')?'当前游侠 '+count('ranger')+' 人':'尚无游侠，三条可招'
    case 'heart-engine': return '当前蓄能 '+Number((game.healedCharge || 0).toFixed(1))+'/'+HEART_ENGINE.threshold
    case 'healer-brooch': return heals!=null?'上波有效治疗 '+Number(heals.toFixed(1)):''
    case 'red-echo': return complete?'上波计分红心 '+cards.filter(c=>c.suit==='♥').length+' 张':''
    case 'diamond-bank': return complete?'上波计分方片 '+cards.filter(c=>c.suit==='♦').length+' 张':''
    case 'flush-crown': return complete?'上波同花色五张 '+traces.filter(t=>scoringHand(t.scoringCards).containsFlush).length+' 手':''
    case 'royal-command': {
      const hits=traces.filter(t=>faceCount([...t.scoringCards,...t.nonScoringCards])>=3)
      return complete && hits.length?'随手牌也算 · 上波可成 '+hits.length+' 手':'对子带 J/Q/K 也算人头牌'
    }
    case 'third-act': return '再出 '+(3-game.stats.deploys%3)+' 手到升星位'
    case 'oath-standard': {
      const shields=army.map(oathShield).filter(n=>n>0)
      return shields.length?'当前 '+shields.length+' 人共可获 '+shields.reduce((a,b)=>a+b,0)+' 盾':'尚无异职融合兵'
    }
    case 'gate-rivet': return game.maxBaseHp===game.baseHp?'生命已满，受损后可用':'当前缺 '+(game.maxBaseHp-game.baseHp)+' 点生命'
    case 'boss-hunter': return waveInfo(game,game.wave+1)?.boss?'下一波迎战首领':'下一波没有首领'
    case 'field-pay': {
      const left=remainingPaydays(game)
      if(left===Infinity)return '每次守波都可分红'
      return left>0?'终幕前还可领 '+left+' 次':'终幕无军饷，买入收益 0'
    }
    case 'midnight-lantern': return '只延后开场敌军首击'
    case 'supply-satchel':
    case 'redraw-voucher': {
      const free=waveDiscards(game,game.waveBonuses?.next)
      return id==='supply-satchel'?'下波免费换牌 '+free+' → '+waveDiscards(game,game.waveBonuses?.next,1)+' 次':'下波先用 '+free+' 次免费换牌'
    }
    case 'silver-pass': {
      const handsBought=copies(game,id)
      const full=extraHandPrice({handsBought,jokers:[]})
      const paid=extraHandPrice({handsBought,jokers:[{id}]})
      return '下波第 '+(handsBought+1)+' 次加购 '+full+' → '+paid+' 金币'
    }
    case 'drill-badge':
    case 'training-whistle': return '仅同职传授，集训、升星、升品质和异职融合均不触发'
    case 'blade-oil': return army.length>=FIELD_LIMIT?'替换、候补或集训用一瓶，融合保留':'下次征兵用于领队'
    case 'blood-pact':
    case 'last-laugh': {
      const hit=traces.find(t=>escortCards(id,t.nonScoringCards).length)
      if(complete && hit)return '上波可用 · '+hit.hand.name+' 带 '+escortCards(id,hit.nonScoringCards).map(c=>c.suit+c.rank).join(' ')
      if(id==='blood-pact')return '随打 ♥ 或 ♦，再给同团出对子可回援'
      if(new Set(army.map(u=>u.type)).size<2)return '随打 ♠ 或 ♣ 可引爆，奇袭还需另一战团'
      return count('ranger') || count('mage')?'随打 ♠♣ 再换团奇袭 · 猎手阵点名也会改变追击':'随打 ♠♣ 再换团奇袭 · 点名另需游侠或术士'
    }
    case 'revenge-flag': return report?.totals?'上波阵亡 '+report.totals.deaths+' 人':''
    case 'ward-flask':
    case 'ward-pin':
    case 'war-drum': return '当前上阵 '+army.length+' 人'
    case 'iron-rivets': return report?.totals?'上波承伤 '+Number(report.totals.taken.toFixed(1)):''
    default: return ''
  }
}
