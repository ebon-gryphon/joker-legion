import {OLD_FIELD_LIMIT} from './campaignRules.js'
import {activeProfessionJobs,professionId} from './professionFusion.js'

// Only the performer knows the trick. A partner, an inherited lesson or a
// costume alone never turns the entire army into signature troops.
export const SIGNATURES = {
  iron: {name:'千术枪卫',job:'pike',base:'枪兵',pattern:'两对',factor:.65,
    cue:'改点计分，主令给铁卫',effect:'本波首次能贯穿第三人时，对第三人造成 {power} 攻击伤害。'},
  arcane: {name:'镜焰术士',job:'fire',base:'焰术师',pattern:'同花',factor:.55,radius:85,targets:3,
    cue:'复制焰术师',effect:'分身或镜附的首次攻击引爆镜焰，命中落点附近最多 {targets} 人，各造成 {power} 攻击伤害。'},
  scarlet: {name:'镇魂铁卫',job:'shield',base:'盾卫',pattern:'葫芦',factor:.65,shield:.12,
    cue:'诱敌抵达前排',effect:'获得自身生命上限 {shield} 的护盾。被引诱者第一次普攻这名盾卫时，若仍存活则反击 {power} 攻击伤害。'},
  sleeve: {name:'伏兵骑士',job:'cavalry',base:'重骑兵',pattern:'顺子',factor:.4,radius:115,
    cue:'上波藏牌参与计分',effect:'首次冲锋追击目标附近另一名敌人，造成 {power} 攻击伤害。'},
  voice: {name:'回声射手',job:'archer',base:'长弓手',pattern:'三条',factor:.55,
    cue:'用木偶向游侠复令',effect:'普攻后若目标仍存活，追加一箭，造成 {power} 攻击伤害。每人每波一次。'},
  escape: {name:'不屈圣骑士',job:'shield',base:'盾卫＋牧师',pattern:'葫芦主职＋对子副职',firstShield:.08,shield:.16,drain:.45,
    cue:'系绳后首次掉血或致命脱身',effect:'圣骑士按系绳者生命上限先给 {firstShield} 护盾，脱身时补足至累计 {shield}。本人脱身后下次普攻按实伤的 {drain} 自疗。'},
}
const percent=n=>Math.round(n*100)+'%'
export function signatureText(s){
  return s.effect.replace('{power}',percent(s.factor)).replace('{targets}',s.targets)
    .replace('{firstShield}',percent(s.firstShield)).replace('{shield}',percent(s.shield)).replace('{drain}',percent(s.drain))
}
export function signatureOf(game,unit){
  const s=SIGNATURES[game?.doctrine]
  if(!s || !unit || unit.side==='enemy' || unit.echoUntil!=null)return null
  if(game.doctrine==='escape' && unit.fusion==='paladin')return s
  if(professionId(unit)!==s.job)return null
  if(game.doctrine==='escape' && activeProfessionJobs(unit)[1]!=='priest')return null
  return s
}
export function signatureTroops(game){
  return game.allies.filter(u=>u.hp>0 && !u.dead && signatureOf(game,u))
}

// Capture the actual scoring card before consumeCards, including a pending
// placement that can be saved and resumed. Non-scoring escorts never qualify.
export function signatureCard(game,plan){
  const id=game.doctrine==='iron'?game.palmedCard?.id:game.doctrine==='sleeve'?game.returnedCardId:null
  return id && plan.scoringIds.includes(id)?id:null
}
export function signatureOrder(game,plan,secondary,cardId=signatureCard(game,plan)){
  if(game.doctrine==='voice')return secondary==='ranger'
  if(!cardId || !plan.scoringIds.includes(cardId))return false
  return game.doctrine==='sleeve' || (game.doctrine==='iron' && plan.target==='knight')
}

export function readySignature(game,units,source){
  if(!units.length || game.tacticsReport.signature)return
  const members=units.map(u=>({id:u.id,used:false,damage:0,absorbed:0,shield:0,healed:0}))
  game.tacticsReport.signature={...source,members}
  return members
}

export function signatureMember(game,unit){
  return game.tacticsReport?.signature?.members.find(m=>m.id===unit.id)
}

const amount=v=>Number.isFinite(v) && v>=0 && v<=1e12
export function validSignature(sig,ledger,phase,rope=ledger?.tacticsReport?.lifeline){
  if(sig===undefined)return true
  const doctrine=ledger?.doctrine
  if(!Object.hasOwn(SIGNATURES,doctrine) || !Array.isArray(sig?.members) || !sig.members.length ||
    sig.members.length>OLD_FIELD_LIMIT || new Set(sig.members.map(r=>r?.id)).size!==sig.members.length)return false
  if(['iron','voice','sleeve'].includes(doctrine)){
    const order=ledger.orders.find(o=>o.id===sig.orderId)
    if(!order || (doctrine==='iron' && order.target!=='knight') || (doctrine==='voice' && order.secondary!=='ranger'))return false
  }else {
    if(phase==='ready' || (doctrine!=='scarlet' && sig.members.length!==1))return false
    if(doctrine==='scarlet' && !/^enemy-\d+$/.test(sig.targetId))return false
    if(doctrine==='escape' && !ledger.units.some(u=>u.unitId===sig.targetId && u.participated && !u.echo))return false
  }
  return sig.members.every(r=>{
    if(!r)return false
    const actor=ledger.units.find(u=>u.unitId===r.id)
    if(!actor || (doctrine!=='escape' && actor.jobId!==SIGNATURES[doctrine].job) || (actor.echo && doctrine!=='arcane') || typeof r.used!=='boolean' ||
      ![r.damage,r.absorbed,r.shield,r.healed].every(amount))return false
    if((phase==='ready' && r.used) || (r.used && !actor.participated) || (doctrine==='arcane' && !r.used))return false
    if(['scarlet','escape'].includes(doctrine)){
      if(!r.used || r.shield<=0)return false
    }else if(r.shield || r.countered!==undefined || r.drained!==undefined)return false
    if(r.countered!==undefined && (r.countered!==true || doctrine!=='scarlet'))return false
    if(r.drained!==undefined && (r.drained!==true || doctrine!=='escape' || r.id!==sig.targetId))return false
    if(r.firstShield!==undefined && (doctrine!=='escape' || !Number.isSafeInteger(r.firstShield) ||
      r.firstShield<=0 || r.firstShield>r.shield))return false
    if(doctrine==='escape'){
      if(rope && rope.unitId!==sig.targetId)return false
      if(!Number.isSafeInteger(r.shield) || (!rope?.saved && (r.drained || r.firstShield!==r.shield)))return false
    }
    if(r.healed && !r.drained)return false
    if((!r.used || doctrine==='escape' || doctrine==='scarlet' && !r.countered) && (r.damage || r.absorbed))return false
    return true
  })
}

export function signatureHint(game,plan){
  const s=SIGNATURES[game.doctrine]
  if(!s || !plan?.canDeploy || game.tacticsReport.signature)return ''
  const count=signatureTroops(game).length+plan.recruits.filter(u=>signatureOf(game,u)).length
  if(game.doctrine==='voice' && count && !game.trickUsed && plan.target==='ranger'){
    const another=[...game.allies,...plan.recruits].some(u=>u.type!=='ranger')
    return s.name+(another?' · 主令改派其他战团，副令给游侠':' · 先招另一战团，再向游侠复令')
  }
  if(signatureOrder(game,plan,plan.secondary)){
    if(plan.overflow)return s.name+' · 安置后按在场'+s.base+'结算'
    return s.name+(count?' · 将为 '+count+' 人蓄势':' · 缺少'+s.base+'主职')
  }
  if(game.doctrine==='iron' && count && signatureCard(game,plan))return s.name+' · 改派铁卫可蓄势'
  if(game.doctrine==='voice' && count && !game.trickUsed && plan.target!=='ranger')return s.name+' · 副令给游侠可蓄势'
  if(plan.recruits.some(u=>signatureOf(game,u))){
    if(game.doctrine==='sleeve' && !game.returnedCardId)return s.name+' · 战后藏牌，下一波计分可蓄势'
    if(game.trickUsed && !game.palmedCard)return s.name+' · 本波戏法已用'
    return s.name+' · '+s.cue
  }
  return ''
}

export function signatureStatus(game){
  const sig=game.tacticsReport.signature
  if(!sig || game.phase==='shop')return ''
  const name=SIGNATURES[game.doctrine].name
  const used=sig.members.filter(m=>m.used).length
  if(game.doctrine==='escape' && used){
    const row=sig.members[0]
    return name+' · '+(row.drained?'自疗 '+rounded(row.healed):'发盾 '+row.shield)
  }
  if(used)return name+' · 已发动'+(sig.members.length>1?' '+used+'/'+sig.members.length:'')
  return name+(game.allies.some(u=>u.hp>0 && signatureMember(game,u))?' · 已蓄势':' · 已离阵')
}

const rounded=n=>Number(n.toFixed(2))
export function signatureResult(doctrine,row){
  if(!row.used)return '本波未发动'
  const result=[]
  if(row.firstShield){
    result.push('首次受伤发盾 '+row.firstShield)
    if(row.shield>row.firstShield)result.push('脱身补盾 '+(row.shield-row.firstShield))
  }else if(row.shield)result.push((doctrine==='escape'?'脱身发盾 ':'发盾 ')+rounded(row.shield))
  if(doctrine==='scarlet')result.push(row.countered?'反击':'未反击')
  if(doctrine!=='escape' && (doctrine!=='scarlet' || row.countered)){
    result.push('实伤 '+rounded(row.damage),'破盾 '+rounded(row.absorbed))
  }
  if(row.drained)result.push('自疗 '+rounded(row.healed))
  return result.join(' · ')
}
