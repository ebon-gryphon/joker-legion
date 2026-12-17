import {validIssuedValue} from './orderBranches.js'
import {issueRescue,validRescueRow} from './bookRescue.js'
import {specialEnemy} from './enemyBehavior.js'
import {isBoss} from './bossRules.js'

export function beginBranchOrder(game,plan){
  if(!plan.branch)return null
  const {id,level,value}=plan.branch
  const row={key:plan.key,id,level,value,hand:game.stats.deploys,targets:[],armed:[],shots:0,hits:0,damage:0,blocked:0,shield:0,healed:0,attack:0,healPower:0,reason:''}
  const events=game.combatLedger.bookEvents ??= []
  events.push(row)
  return row
}
export function applyBranchToMember(ledger,row,unit,bonus,original){
  if(!row || unit.echoUntil!=null || row.key==='three' && unit.type!=='ranger')return
  row.targets.push(unit.id)
  if(row.id==='assault'){
    const gain=bonus.force-original.force
    row.attack+=gain
    if(unit.type==='healer')row.healPower+=gain
  }else if(row.id==='bulwark')row.shield+=bonus.shield-original.shield
  else if(row.id==='hold'){unit.shield+=row.value;row.shield+=row.value}
  else if(row.id==='volley'){
    const charges=ledger.volleyCharges ??= {}
    if(!charges[unit.id]){charges[unit.id]=row.hand;row.armed.push(unit.id)}
  }else if(row.id==='snipe'){
    const marks=ledger.snipeOrders ??= {}
    const previous=ledger.bookEvents.find(event=>event.hand===marks[unit.id])
    if(!previous || previous.value<row.value){marks[unit.id]=row.hand;row.armed.push(unit.id)}
  }
}
export function finishBranchOrder(game,row){
  if(!row)return
  if(row.id==='rescue'){
    issueRescue(game.combatLedger,row)
  }else if(!row.targets.length)row.reason=row.key==='three'?'本手没有受令游侠，分支不生效。':'本手没有在阵受令成员。'
  else if(row.id==='volley' && !row.armed.length)row.reason='受令游侠均已备箭，本手新增 0 支。'
  else if(row.id==='snipe' && !row.armed.length)row.reason='本波已获得相同或更高增幅，本手未叠加。'
}
export function snipeOrder(game,source,target){
  const hand=game.combatLedger?.snipeOrders?.[source?.id]
  return hand && target.side==='enemy' && (specialEnemy(target.type)||isBoss(target.type)) &&
    game.combatLedger.bookEvents.find(row=>row.hand===hand && row.id==='snipe')
}
export function launchBookArrow(game,unit,target,launchMissile){
  const ledger=game.combatLedger,hand=ledger?.volleyCharges?.[unit.id]
  if(!hand)return
  const row=ledger.bookEvents.find(r=>r.hand===hand)
  delete ledger.volleyCharges[unit.id]
  row.shots++
  const flight=launchMissile(game,unit,target,'attack','#d4b681')
  const arrows=ledger.bookArrows ??= []
  arrows.push({hand,actor:unit.id,target:target.id,amount:unit.atk*row.value/100,at:game.time+flight})
}
export function resolveBookArrows(game,damageUnit){
  const ledger=game.combatLedger
  if(!ledger?.bookArrows?.length)return
  ledger.bookArrows=ledger.bookArrows.filter(arrow=>{
    if(arrow.at>game.time)return true
    const target=game.enemies.find(u=>u.id===arrow.target && u.hp>0)
    if(target){
      const row=ledger.bookEvents.find(r=>r.hand===arrow.hand)
      const actor=game.allies.find(u=>u.id===arrow.actor) || game.casualties.find(u=>u.id===arrow.actor)
      const before=target.shield || 0
      const damage=damageUnit(game,target,arrow.amount,0,actor || {system:'book-volley',label:'牌谱·齐射'})
      row.hits++;row.damage+=damage;row.blocked+=before-(target.shield || 0)
      game.waveReport.ranger.damage+=damage
    }
    return false
  })
}

// Only accept runtime references that can be explained by a saved, issued order.
export function validBranchLedger(v){
  if(v?.bookEvents===undefined)return !v?.bookArrows && !v?.snipeOrders && !v?.volleyCharges
  const rows=v.bookEvents,positive=n=>Number.isFinite(n)&&n>=0
  if(!Array.isArray(rows)||rows.length>2048||!rows.every(r=>r && [2,3].includes(r.level) && Number.isFinite(r.value) &&
    validIssuedValue(r.key,r.id,r.level,r.value) && Number.isInteger(r.hand) && r.hand>0 &&
    (r.id!=='rescue' || r.rescueState===undefined || validRescueRow(r)) &&
    typeof r.reason==='string' && ['targets','armed'].every(k=>Array.isArray(r[k]) && r[k].every(id=>typeof id==='string')) &&
    ['shots','hits','damage','blocked','shield','healed','attack','healPower'].every(k=>positive(r[k]))))return false
  const byHand=new Map(rows.map(r=>[r.hand,r]))
  if(byHand.size!==rows.length)return false
  for(const [marks,id] of [[v.snipeOrders,'snipe'],[v.volleyCharges,'volley']]){
    if(marks!==undefined && (!marks || typeof marks!=='object' || Array.isArray(marks) || !Object.entries(marks).every(([unit,hand])=>byHand.get(hand)?.id===id && byHand.get(hand).armed.includes(unit))))return false
  }
  return v.bookArrows===undefined || Array.isArray(v.bookArrows) && v.bookArrows.length<=2048 && v.bookArrows.every(a=>a && byHand.get(a.hand)?.id==='volley' &&
    byHand.get(a.hand).armed.includes(a.actor) && typeof a.target==='string' && positive(a.amount) && positive(a.at))
}
