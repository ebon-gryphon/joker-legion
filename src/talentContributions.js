import {TALENTS} from './talents.js'

export const contributionKinds={
  damage:{label:'实际伤害',unit:'点'},heal:{label:'有效治疗',unit:'点'},
  shield:{label:'实际赋盾',unit:'点'},time:{label:'缩短间隔',unit:'秒'},
}
const kinds={strike:'damage',flank:'damage',aid:'heal',self:'heal',ward:'shield',cover:'shield',bless:'shield',tempo:'time'}

// Only read the frozen wave ledger. The current roster can include other soldiers or talents.
export function talentContributions(events=[]) {
  const groups=new Map()
  for(const row of events){
    const rule=TALENTS[row.id]
    if(!rule)continue
    let group=groups.get(row.id)
    if(!group){
      group={id:row.id,kind:kinds[rule.action],count:0,amount:0,members:[]}
      groups.set(row.id,group)
    }
    group.count+=row.count
    group.amount+=row.amount
    group.members.push({unitId:row.unitId,name:row.name,level:row.level,count:row.count,amount:row.amount})
  }
  return [...groups.values()].sort((a,b)=>Number(b.amount>0)-Number(a.amount>0))
}

export function contributionNumber(amount) {
  if(amount>0 && amount<.01)return Number(amount.toPrecision(2)).toString()
  return Number(amount.toFixed(2)).toString()
}
