import { activeProfessionJobs, usesHealingPower } from './professionFusion.js'
import { displayName } from './soldierIdentity.js'
import { describeBonus } from './orders.js'
import { addOrderStats, waveChange, MIN_ORDER_PERIOD } from './standingArmy.js'
import { FEINT, feintPreview } from './battlePlans.js'
import { RUSH_RADIUS } from './rushCombat.js'
import { grantExperience } from './training.js'

export const FINALE = Object.freeze({
  fromWave:4, price:14, elitePower:.5, eliteShield:.4, eliteXp:2,
  reprise:Object.freeze({2:2,3:3}), maxBlack:3, factor:1, healing:.5,
})
export const FINALE_NAMES = Object.freeze({elite:'精兵',reprise:'重奏',rush:'快攻'})

const field = g => g.allies.filter(u=>u.hp>0 && !u.dead && u.echoUntil==null)
const blackCards = trace => trace?.scoringCards?.filter(c=>c.suit==='♣' || c.suit==='♠').length || 0
const rushCount = black => 1+Math.min(FINALE.maxBlack,black)

function describeReprise(bonus) {
  if(!bonus.haste)return describeBonus(bonus)
  const {haste,...rest}=bonus
  const speed=(haste>=100?'间隔降至 ':('间隔 −'+haste+'%，最快 '))+MIN_ORDER_PERIOD+' 秒'
  return [describeBonus(rest),speed].filter(Boolean).join(' · ')
}

// The selection suggests possible finishing plays. Only the resolved
// order, after placement, can authorize a purchase.
export function finaleHint(game,trace) {
  if(game.phase!=='ready' || game.wave<FINALE.fromWave || !trace)return ''
  const black=blackCards(trace)
  const bonus=!game.handsBought && repriseBonus(trace)
  const options=[]
  if(bonus)options.push('重奏可追加'+describeReprise(bonus))
  if(black)options.push('快攻每人最多补击 '+rushCount(black)+' 次，常规治疗降至 '+FINALE.healing*100+'%')
  return options.length?'用这手收尾，压轴战术每波限选一项（'+FINALE.price+' 金）。'+options.join('。')+'。':''
}

function repriseBonus(trace) {
  const factor=FINALE.reprise[trace?.hand?.level]
  const bonus=trace?.order?.bonus
  if (!factor || !bonus) return null
  const scaled={}
  for(const k of ['force','shield','vitality','haste']) {
    if (!bonus[k]) continue
    if (!Number.isSafeInteger(bonus[k]) || bonus[k]<0 || bonus[k]>10000) return null
    scaled[k]=Math.round(bonus[k]*factor)
  }
  return scaled
}

function eliteBonus(u) {
  if (!(u.grade>=2 || u.level>=2) || activeProfessionJobs(u).length!==1 || u.fusion || u.fusionSkills?.length) return null
  return {attack:Math.round(u.atk*FINALE.elitePower),heal:usesHealingPower(u)?Math.round(u.heal*FINALE.elitePower):0,
    shield:Math.round(u.maxHp*FINALE.eliteShield)}
}

// Leave room for the normal +1 earned on regroup, even near the XP cap.
const eliteXpRoom = u => Math.max(0,Math.min(FINALE.eliteXp,999-(u.trainingXp || 0)-1))
const earnedElite = row => row?.participated && !row.echo && row.alive && (row.kills>0 || row.absorbed>0)

// Called during a successful endWave before the report freezes and casualties
// return. Only the paid specialist's own ledger row can earn this award.
export function settleElite(game) {
  const record=game.tacticsReport?.finale
  if(record?.id!=='elite' || record.eliteXp!==undefined || game.phase!=='battle' ||
      game.combatLedger.ended || game.stats.wavesCleared!==game.wave)return
  const id=record.members[0].id
  const unit=field(game).find(u=>u.id===id)
  const row=game.combatLedger.units.find(r=>r.unitId===id)
  record.eliteXp=unit && earnedElite(row)?eliteXpRoom(unit):0
  if(record.eliteXp)grantExperience(game,unit,record.eliteXp)
}

export function grantedStats(row) {
  return [row.attack && '攻击 +'+row.attack,row.heal && '治疗 +'+row.heal,row.shield && '护盾 +'+row.shield,
    row.health && '生命及上限 +'+row.health,row.interval && '间隔 −'+Number(row.interval.toFixed(3))+' 秒'].filter(Boolean).join(' · ')
}

// A quote is a read-only view of the last completed play. Neither highlighted
// cards nor a pending choice can create a second trigger or change the RNG.
export function finaleChoices(game) {
  const units=field(game), order=game.combatLedger?.orders.at(-1)
  const trace=order?.scoreTrace, level=trace?.hand?.level
  const black=blackCards(trace), strikes=rushCount(black)
  const bonus=repriseBonus(trace)
  const targets=[]
  for(const u of units){
    const gains=eliteBonus(u)
    if(gains)targets.push({id:u.id,name:displayName(u),detail:grantedStats(gains),gains,eliteXp:eliteXpRoom(u)})
  }
  const flagCost=game.feint && !feintPreview(game,game.feint.flag).blocked ? FEINT.stake : 0
  const price=FINALE.price, feeTotal=price+flagCost
  const closed=game.phase!=='ready' || game.wave<FINALE.fromWave ? '第 '+FINALE.fromWave+' 波起，备战时可用' :
    game.pendingRecruit ? '先安置新兵' : !units.length ? '先派士兵上阵' :
    !order || order.id!==game.lastDeploy?.id || trace?.mode!=='resolved' ? '本波先打出一手牌' : ''
  const roster=units.map(u=>u.id)
  const offer=(id,rule,reason,summary,extra={})=>({
    id,name:FINALE_NAMES[id],wave:game.wave,battleId:game.battleId,orderId:order?.id,balance:game.gold,
    price,flagCost,feeTotal,flag:flagCost?game.feint.flag:null,roster,targets:[],rule,summary,...extra,
    reason:closed || reason || (game.gold<feeTotal?'还差 '+(feeTotal-game.gold)+' 金'+(flagCost?'（含亮旗）':''):''),
  })
  const effective=bonus && (bonus.force || bonus.shield || bonus.vitality || (bonus.haste && units.some(u=>u.period>MIN_ORDER_PERIOD)))
  return [
    offer('elite','二星或稀有以上专职兵，本波攻疗 +'+FINALE.elitePower*100+'%，按生命上限 '+FINALE.eliteShield*100+'% 加盾。击杀或用盾挡伤，存活守波额外 +'+FINALE.eliteXp+' 经验。',
      targets.length?'':'没有合格专职兵，双职与融合兵不可选',targets.length+' 名可选，点选查看增量',{targets}),
    offer('reprise','本波不加购出牌，末手牌谱 Lv.2 / 3 的主战令数值以 '+FINALE.reprise[2]+' / '+FINALE.reprise[3]+' 倍额外传给全军。',
      game.handsBought?'本波已加购出牌':!(level>=2)?'末手需为已研习的牌型':!effective?'本手无可追加的属性':'',
      bonus?order.name+' Lv.'+level+' · '+describeReprise(bonus):'',{bonus}),
    offer('rush','末手需有计分黑牌。补击次数为黑牌数加一（最多 '+(1+FINALE.maxBlack)+' 次），本波常规治疗降至 '+FINALE.healing*100+'%。',
      !black?'末手没有计分黑桃或梅花':'',black+' 张黑牌 · 前 '+strikes+' 次普攻各补一击，按攻击力 '+FINALE.factor*100+'%',{strikes}),
  ]
}

export function checkFinale(game, request) {
  const fresh=finaleChoices(game).find(q=>q.id===request?.quote?.id)
  if(!fresh || fresh.reason || JSON.stringify(fresh)!==JSON.stringify(request.quote))return null
  const target=fresh.targets.find(t=>t.id===request.unitId)
  if(fresh.id==='elite'?!target:request.unitId!=null)return null
  return {offer:fresh,target}
}

// Called once, after all checks and before the first enemy spawns.
export function commitFinale(game,{offer,target}) {
  const {id,price,orderId,bonus,strikes}=offer
  const record={id,price,orderId,hand:game.combatLedger.orders.at(-1).name,members:[]}
  if(id==='rush')Object.assign(record,{strikes,factor:FINALE.factor,healing:FINALE.healing})
  for(const u of field(game)){
    if(id==='elite' && u.id!==target.id)continue
    const row={id:u.id,name:displayName(u)}
    if(id==='rush')Object.assign(row,{used:0,damage:0,absorbed:0})
    else if(id==='elite'){
      Object.assign(row,target.gains)
      waveChange(u,()=>{
        u.atk+=row.attack
        if(row.heal)u.heal+=row.heal
        u.shield=(u.shield || 0)+row.shield
      })
    }else{
      const {atk,heal,period,maxHp,shield}=u
      waveChange(u,()=>addOrderStats(u,bonus))
      Object.assign(row,{attack:u.atk-atk,heal:u.heal-heal,health:u.maxHp-maxHp,
        shield:u.shield-(shield || 0),interval:period-u.period})
    }
    record.members.push(row)
  }
  game.gold-=price
  game.tacticsReport.finale=record
}

export const rushRule='补击优先命中原目标。若其已倒下，转向距其 '+RUSH_RADIUS+' 内最近的敌人，无人可打也消耗一次。'

const amount=n=>Number.isFinite(n) && n>=0 && n<=1e12
export function validFinale(record,ledger,phase) {
  if(record===undefined)return true
  if(!record || phase==='ready' || !ledger?.started || ledger.wave<FINALE.fromWave ||
    !Array.isArray(ledger.orders) || !Array.isArray(ledger.units) ||
    !Object.hasOwn(FINALE_NAMES,record.id) || record.price!==FINALE.price ||
    !Array.isArray(record.members) || !record.members.length)return false
  const order=ledger.orders.findLast(o=>o.phase==='ready')
  if(!order || order.id!==record.orderId || order.name!==record.hand || order.scoreTrace?.mode!=='resolved')return false
  const ids=new Set(ledger.units.filter(u=>u.participated && !u.echo).map(u=>u.unitId))
  if(record.id==='rush'){
    const black=blackCards(order.scoreTrace)
    if(!black || record.strikes!==rushCount(black) ||
      record.factor!==FINALE.factor || record.healing!==FINALE.healing)return false
  }
  if(record.id==='reprise' && !repriseBonus(order.scoreTrace))return false
  if(record.id==='elite' && record.members.length!==1)return false
  if(record.eliteXp!==undefined){
    if(record.id!=='elite' || !ledger.ended || ledger.result!=='cleared' ||
      !Number.isSafeInteger(record.eliteXp) || record.eliteXp<0 || record.eliteXp>FINALE.eliteXp)return false
    const row=ledger.units.find(r=>r.unitId===record.members[0]?.id)
    if(record.eliteXp && !earnedElite(row))return false
  }
  return record.members.every(m=>{
    if(!m || !ids.delete(m.id) || typeof m.name!=='string' || !m.name || m.name.length>100)return false
    if(record.id==='rush')return Number.isSafeInteger(m.used) && m.used>=0 && m.used<=record.strikes && amount(m.damage) && amount(m.absorbed)
    return amount(m.attack) && amount(m.heal) && amount(m.shield) &&
      (record.id==='elite' || (amount(m.health) && amount(m.interval)))
  })
}

export const strikeAmount = amount => Number(amount.toFixed(2))

export function finaleResult(record) {
  const sum=key=>record.members.reduce((total,m)=>total+m[key],0)
  if(record.id==='rush')return '消耗 '+sum('used')+' 次补击 · 实伤 '+strikeAmount(sum('damage'))+' · 破盾 '+strikeAmount(sum('absorbed'))
  if(record.id==='elite')return record.members[0].name+' · '+grantedStats(record.members[0])+
    (record.eliteXp===undefined?'':' · 额外经验 +'+record.eliteXp)
  return record.hand+'主令传给 '+record.members.length+' 人'
}
