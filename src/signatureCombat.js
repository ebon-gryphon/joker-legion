import {SIGNATURES,readySignature,signatureTroops,signatureMember} from './signature.js'
import {professionId} from './professionFusion.js'
import {effect,distance} from './gameState.js'

// All bonuses are one-shot consequences of an existing action. They never
// issue another attack, roll talents, advance the attack counter or change AI.
function hit(game,unit,row,foe,delay,damageUnit){
  const s=SIGNATURES[game.doctrine]
  const shield=foe.shield || 0
  row.damage+=damageUnit(game,foe,Math.round(unit.atk*s.factor),delay,unit)
  row.absorbed+=shield-(foe.shield || 0)
}

function living(enemy){
  return enemy.hp>0 && !enemy.dead && !enemy.breached && !enemy.timedOut
}
function nearby(game,target,s){
  return game.enemies.filter(e=>living(e) && distance(e,target)<s.radius)
    .sort((a,b)=>distance(a,target)-distance(b,target))
}

export function thirdPikeHit(game,unit,third,flight,damageUnit){
  if(game.doctrine!=='iron' || !third || !living(third))return
  const row=signatureMember(game,unit)
  if(!row || row.used)return
  row.used=true
  hit(game,unit,row,third,flight,damageUnit)
  effect(game,'burst',third.x,third.y,'贯阵','#f1cc87')
}

export function onSignatureAttack(game,unit,target,primaryDamage,flight,{damageUnit,healUnit,launchMissile}){
  if(unit.hp<=0)return
  // The active copy / attachment already has its own identity and expiry in
  // the save. A copy that never attacked has no explosion to report.
  if(game.doctrine==='arcane' && (unit.echoUntil!=null || unit.mirrorUntil!=null) && professionId(unit)==='fire'){
    readySignature(game,[unit],{})
  }
  const sig=game.tacticsReport.signature
  if(!sig)return
  const row=signatureMember(game,unit)
  if(!row)return
  const s=SIGNATURES[game.doctrine]
  if(game.doctrine==='escape' && game.tacticsReport.lifeline?.saved && sig.targetId===unit.id && !row.drained){
    row.drained=true
    row.healed=healUnit(game,unit,primaryDamage*s.drain,flight,unit)
    game.waveReport[unit.type].healed+=row.healed
    return
  }
  if(row.used)return
  let foes
  if(game.doctrine==='arcane'){
    if(unit.echoUntil==null && unit.mirrorUntil==null)return
    foes=nearby(game,target,s).slice(0,s.targets)
  }else if(game.doctrine==='sleeve'){
    foes=nearby(game,target,s).filter(e=>e!==target).slice(0,1)
  }else if(game.doctrine==='voice'){
    if(!living(target))return
    foes=[target]
  }else return
  row.used=true
  for(const foe of foes){
    const delay=game.doctrine==='voice'?launchMissile(game,unit,foe,'attack','#9de0bb'):flight
    hit(game,unit,row,foe,delay,damageUnit)
  }
  if(foes.length)effect(game,'burst',foes[0].x,foes[0].y,s.name.slice(0,2),'#f1cc87')
}

function protect(game,unit,row,fraction=SIGNATURES[game.doctrine].shield){
  // The second pull can grant only the unpaid share, even if the first
  // shield was exhausted or other sources contributed more shields.
  const extra=Math.max(1,Math.round(unit.maxHp*fraction))-row.shield
  if(extra<=0)return
  row.shield+=extra
  unit.shield+=extra
  row.used=true
  effect(game,'burst',unit.x,unit.y,'护盾 +'+extra,'#91dbbe')
}

export function onLureArrival(game,enemy){
  if(game.doctrine!=='scarlet' || game.tacticsReport.lure?.unitId!==enemy.id)return
  const units=signatureTroops(game)
  const rows=readySignature(game,units,{targetId:enemy.id})
  rows?.forEach((row,i)=>protect(game,units[i],row))
}
export function onLuredAttack(game,enemy,target,damageUnit){
  if(game.doctrine!=='scarlet' || enemy.id!==game.tacticsReport.signature?.targetId || !living(enemy) || target.hp<=0)return
  const row=signatureMember(game,target)
  if(!row || row.countered)return
  row.countered=true
  hit(game,target,row,enemy,0,damageUnit)
  game.waveReport[target.type].damage+=row.damage
  effect(game,'burst',target.x,target.y,'镇魂','#f1cc87')
}

export function onRopeInjury(game,unit){
  if(game.doctrine!=='escape' || game.phase!=='battle' || unit.side!=='ally' ||
      unit.echoUntil!=null || unit.dead || unit.hp<=0 || !game.allies.includes(unit))return
  const saved=game.tacticsReport.lifeline?.saved
  const previous=game.tacticsReport.signature
  if(previous && (!saved || previous.targetId!==unit.id))return
  const guards=signatureTroops(game)
  const guard=previous ? guards.find(u=>u.id===previous.members[0].id)
    : guards.find(u=>u.id===unit.id) || guards[0]
  if(!guard)return
  const row=previous?.members[0] || readySignature(game,[guard],{targetId:unit.id})[0]
  const s=SIGNATURES.escape
  protect(game,unit,row,saved?s.shield:s.firstShield)
  if(!saved)row.firstShield=row.shield
}
