import {TALENTS} from './talents.js'
import {displayName} from './soldierIdentity.js'
import {effect} from './gameState.js'

function triggers(when,unit,target,event) {
  if(event==='hit')return when==='hit' && !unit.talentHit
  switch(when){
    case 'open': return unit.attacks===1
    case 'two': return unit.attacks%2===0
    case 'three': return unit.attacks%3===0
    case 'four': return unit.attacks%4===0
    case 'healthy': return unit.hp===unit.maxHp
    case 'wounded': return unit.hp<unit.maxHp/2
    case 'guarded': return unit.shield>0
    case 'mend': return event==='heal'
    case 'finish': return event==='attack' && target.hp>0 && target.hp<target.maxHp/2
    case 'kill': return event==='attack' && target.hp<=0
    default: return false
  }
}
export function applyTalents(game,unit,target,event,{damageUnit,healUnit}) {
  if(game.phase!=='battle'||unit.side!=='ally'||unit.hp<=0||!unit.talents?.length)return
  for(const talent of unit.talents){
    const rule=TALENTS[talent.id]
    if(!triggers(rule.when,unit,target,event))continue
    const factor=rule.step*talent.level/100
    const allies=game.allies.filter(a=>a.hp>0).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)
    let recipient=unit, amount=0
    switch(rule.action){
      case 'strike':
      case 'flank':
        recipient=rule.action==='strike'?target:game.enemies.find(e=>e!==target && e.hp>0)
        if(recipient?.side==='enemy' && recipient.hp>0)amount=damageUnit(game,recipient,unit.atk*factor,0,unit)
        break
      case 'self':
      case 'aid':
        recipient=rule.action==='self'?unit:allies[0]
        if(recipient)amount=healUnit(game,recipient,(rule.action==='self'?unit.maxHp:Math.max(unit.atk,unit.heal))*factor,0,unit)
        game.waveReport[unit.type].healed+=amount
        break
      case 'cover':
      case 'ward':
      case 'bless':
        recipient=rule.action==='ward'?unit:rule.action==='bless'?target:allies.find(a=>a!==unit)
        if(recipient?.hp>0){amount=(rule.action==='bless'?unit.heal:unit.maxHp)*factor;recipient.shield+=amount}
        break
      case 'tempo':
        amount=unit.cooldown*factor
        unit.cooldown-=amount
        break
    }
    if(amount<=0)continue
    const ledger=game.combatLedger
    ledger.talentEvents ??= []
    let row=ledger.talentEvents.find(r=>r.unitId===unit.id && r.id===rule.id)
    if(!row){
      row={id:rule.id,unitId:unit.id,name:displayName(unit),level:talent.level,count:0,amount:0}
      ledger.talentEvents.push(row)
      effect(game,'burst',unit.x,unit.y-18,rule.icon,'#a3d7bf')
    }
    row.count++;row.amount+=amount;row.lastTarget=recipient.id
  }
  if(event==='hit')unit.talentHit=true
}
