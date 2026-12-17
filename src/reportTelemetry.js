import { JOKER_BY_ID } from './campaignRules.js'

export const ITEM_EFFECT_LABELS={chips:'筹码',gold:'实得金币',shield:'赋予护盾',healed:'友军有效治疗',lifeHealed:'生命恢复',gateRepaired:'旧制修复',
  starGain:'额外星级',materialStarGain:'材料升星',xpGain:'额外经验',damage:'实际伤害',shieldDamage:'消耗敌盾'}
const DISPLAY_EFFECT_LABELS={...ITEM_EFFECT_LABELS,energyRefund:'返还军令',actualSpent:'实际军令支出',
  attackGain:'实际攻击增加',healGain:'实际治疗力增加',healthGain:'实际生命上限增加',periodReduction:'实际行动间隔缩短',extraHealing:'其中额外有效治疗',scorePercent:'最终分加成',orderPercent:'战令加成',percent:'永久加成',
  finalScore:'本手最终分',totalXp:'实际总经验',activated:'本波能力激活',arrows:'追加箭数',targets:'实际目标'}

export function actualEffectText(effects={}) {
  return Object.entries(DISPLAY_EFFECT_LABELS).filter(([key])=>Number.isFinite(effects[key]) && effects[key]!==0)
    .map(([key,label])=>label+' '+Number((['scorePercent','orderPercent','percent'].includes(key)?effects[key]*100:effects[key]).toFixed(key==='periodReduction'?3:1))+(['scorePercent','orderPercent','percent'].includes(key)?'%':key==='periodReduction'?' 秒':'')).join(' · ') || '实际收益 0'
}

// A view over recorded effects, never a replay or a second score calculation.
export function itemEventGroups(combat) {
  const groups=new Map()
  for(const event of combat?.itemEvents || []) {
    if(!event?.id || event.quantity===0) continue
    const group=groups.get(event.id) || {id:event.id,name:JOKER_BY_ID[event.id]?.name || event.id,
      triggers:0,effective:0,effects:{},events:[]}
    // Delayed effects fulfil a hand already counted at muster.
    const sameHand = ['red-echo','iron-banner','last-laugh','blood-pact'].includes(event.id) && event.orderId && event.phase==='battle'
      ? group.events.filter(row=>row.orderId===event.orderId) : []
    group.triggers+=Number(event.triggered && !sameHand.some(row=>row.triggered))
    group.effective+=Number(event.effective && !sameHand.some(row=>row.effective))
    for(const key of Object.keys(ITEM_EFFECT_LABELS)) if(Number.isFinite(event.effects?.[key]))
      group.effects[key]=(group.effects[key] || 0)+event.effects[key]
    group.events.push(event);groups.set(event.id,group)
  }
  return [...groups.values()]
}

export function gateSourceRows(combat) {
  if(!combat?.gate?.sources) return null
  return [['bell','旧制钟击'],['breach','旧制敌军突破'],['timeout','旧制超时残敌'],['unknown','旧制未分类损伤']]
    .map(([id,label])=>({id,label,amount:combat.gate.sources[id] || 0})).filter(row=>row.amount>0)
}

export function runOutcomeText(combat) {
  const outcome=combat?.runOutcome
  if(!outcome) return null
  if(outcome.status==='retired') return '主动结束无尽挑战，守住第 '+outcome.wave+' 波。'
  if(outcome.status==='defeat') return '第 '+outcome.finalWave+' 波失守，已守住 '+outcome.clearedWaves+' 波。'
  if(outcome.status==='victory') return '第 '+outcome.finalWave+' 波完成远征，共守住 '+outcome.clearedWaves+' 波。'
  if(outcome.status==='wave-cleared') return '已守住 '+outcome.clearedWaves+' 波，远征继续。'
  return '第 '+outcome.wave+' 波进行中。'
}

// Only the benefit tied to a played hand. Casualty effects are still in
// the per-item ledger, but have no orderId and never enter this total.
export function escortSummary(combat) {
  const events=combat?.itemEvents || []
  const rows=[]
  const number=event=>combat.orders.findIndex(o=>o.id===event.orderId)+1 || event.orderOrdinal
  for(const issued of events){
    const {id,orderId,effects}=issued
    if(!orderId || !issued.triggered || issued.phase!=='ready')continue
    const orderOrdinal=number(issued)
    let result
    if(issued.linkedOrderId){
      const source=events.find(e=>e.id===id && e.phase==='ready' && e.orderId===issued.linkedOrderId)
      const paid=events.filter(e=>e.id===id && e.phase==='battle' && e.orderId===orderId)
      const sum=key=>Number(paid.reduce((total,e)=>total+(e.effects[key] || 0),0).toFixed(1))
      const prefix=source?'接第 '+number(source)+' 手 · ':''
      if(id==='blood-pact')result=prefix+'回援 '+paid.length+'/'+issued.targetIds.length+' 人 · 有效治疗 '+sum('healed')
      else result=prefix+(paid.length?paid[0].reason+'实伤 '+sum('damage')+(sum('shieldDamage')?' · 破盾 '+sum('shieldDamage'):''):
        combat.ended?'未普攻，奇袭伤害 0':'待受令成员奇袭')
    }
    else if(id==='blood-pact')result=effects.targets+' 人共得 '+effects.shield+' 盾'
    else if(id==='royal-command')result=issued.reason
    else if(id==='last-laugh'){
      const burst=events.find(e=>e.phase==='battle' && e.id===id && e.orderId===orderId)
      result=burst?'首击引爆 · '+burst.effects.targets+' 敌 · 实伤 '+Number(burst.effects.damage.toFixed(1))+
        (burst.effects.shieldDamage?' · 破盾 '+Number(burst.effects.shieldDamage.toFixed(1)):''):
        combat.ended?'受令成员未普攻，实际伤害 0':'待受令成员普攻'
    }else continue
    const extras=combat.orders.find(o=>o.id===orderId)?.scoreTrace?.nonScoringCards || []
    const cards=extras.length && !issued.linkedOrderId?'带 '+extras.map(c=>c.suit+c.rank).join(' ')+' · ':''
    rows.push({id:orderId+'/'+id,itemId:id,label:JOKER_BY_ID[id].name,text:'第 '+orderOrdinal+' 手 · '+cards+result})
  }
  return rows
}
