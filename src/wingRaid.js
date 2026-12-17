import {shieldOrder} from './tactics.js'
import {GRADES} from './quality.js'

// Only an existing pair can split off. Veteran raids no longer need a third
// bat in the centre once the cantor joins the enemy ranks.
export const WING_RAID=Object.freeze({from:7,through:11,minimum:3,veteranFrom:9,veteranMinimum:2,x:840,upper:152,lower:348})
export const BELL_FLANK=Object.freeze({from:7,through:12,threshold:GRADES[3].min})

export function wingThreat(wave,schedule,difficulty='standard') {
  const minimum=difficulty==='veteran' && wave>=WING_RAID.veteranFrom ? WING_RAID.veteranMinimum : WING_RAID.minimum
  return wave>=WING_RAID.from && wave<=WING_RAID.through &&
    schedule.filter(s=>s.type==='bat').length>=minimum
}

export function coversWings(allies,last) {
  return shieldOrder(last) && !last.emptyGuard &&
    allies.some(u=>u.type==='knight' && u.hp>0 && !u.dead && u.echoUntil==null)
}

export function bellThreat({wave,schedule}) {
  return wave>=BELL_FLANK.from && wave<=BELL_FLANK.through && schedule.some(s=>s.type==='bellkeeper')
}

// A preview replaces the last order, never the highest score already played.
// Once committed, an iron guard's death cannot reopen the flank mid-battle.
export function bellPlan(game,preview=null) {
  if (!bellThreat(game)) return null
  const locked=game.tacticsReport?.bellFlank
  if (locked) return {route:locked.route,score:locked.score,threshold:locked.threshold}
  if (game.phase!=='ready') return null
  const hand=preview?.canDeploy ? preview : null
  const score=Math.max(game.preparedScore,hand?.score.total ?? 0)
  const {threshold}=BELL_FLANK
  const last=hand || game.combatLedger.orders.at(-1)
  const covered=game.formation==='guard' && coversWings(game.allies,last)
  return {route:score>=threshold ? 'score' : covered ? 'guard' : 'flank',score,threshold}
}

// Count admitted reinforcements only. Blocked tolls do not consume a side.
export function placeBellRaider(report,unit) {
  const plan=report.bellFlank
  if (!plan) return
  if (plan.route==='flank') unit.y=plan.ids.length%2 ? WING_RAID.lower : WING_RAID.upper
  plan.ids.push(unit.id)
}

export function validBellFlank({wave,formation,tacticsReport,lifeEvents}) {
  const plan=tacticsReport?.bellFlank
  if (plan===undefined) return true // Pre-flank saves keep their original route.
  if (!plan || wave<BELL_FLANK.from || wave>BELL_FLANK.through ||
      !Number.isSafeInteger(plan.score) || plan.score<0 || plan.threshold!==BELL_FLANK.threshold ||
      !['score','guard','flank'].includes(plan.route) || (plan.route==='guard' && formation!=='guard') ||
      (plan.route==='score')!==(plan.score>=plan.threshold) ||
      !Array.isArray(plan.ids) || plan.ids.length>tacticsReport.tolls ||
      new Set(plan.ids).size!==plan.ids.length || !Array.isArray(lifeEvents)) return false
  const summons=lifeEvents.filter(e=>e.kind==='bell-summon')
  return summons.length===plan.ids.length && plan.ids.every((id,i)=>typeof id==='string' &&
    /^enemy-\d+$/.test(id) && id===summons[i].unitId && summons[i].summonedBy==='bellkeeper')
}

// Only look at the committed line once. Deaths, reloads and later summons must
// not turn another ordinary bat into a flanker. An empty pair records cover.
export function deployWings(game) {
  if (game.formation!=='guard' || !wingThreat(game.wave,game.schedule,game.difficulty)) return
  const bats=game.enemies.filter(u=>u.type==='bat')
  if (bats.length<2) return
  const covered=coversWings(game.allies,game.combatLedger.orders.at(-1))
  const pair=covered ? [] : bats.slice(0,2)
  game.tacticsReport.wings=pair.map(u=>u.id)
  pair.forEach((u,i)=>{
    u.x=WING_RAID.x
    u.y=i ? WING_RAID.lower : WING_RAID.upper
  })
}

export function validWings({wave,formation,tacticsReport}) {
  const pair=tacticsReport?.wings
  return pair===undefined || (formation==='guard' && wave>=WING_RAID.from && wave<=WING_RAID.through &&
    Array.isArray(pair) && (pair.length===0 || (pair.length===2 && pair[0]!==pair[1] &&
      pair.every(id=>typeof id==='string' && /^enemy-\d+$/.test(id)))))
}

export function wingResult(report) {
  const pair=report?.tacticsReport?.wings
  if (!pair) return ''
  if (!pair.length) return '末手列盾守住两翼，夜翼从正面进攻'
  const breaches=(report.lifeEvents || []).filter(e=>e.kind==='loss' && e.source==='breach' && pair.includes(e.unitId))
  if (!breaches.length) return '两翼均无突破'
  const sides=breaches.map(e=>e.unitId===pair[0]?'上翼':'下翼').join('、')
  const loss=breaches.reduce((sum,e)=>sum+e.amount,0)
  return sides+'突破 · 损失 '+loss+' 生命'+(breaches.some(e=>e.failed)?' · 零生命再漏敌，失守':'')
}
