import {isBoss} from './bossRules.js'
import {isBackline,dedicatedGuard,guardLine,shieldOrder,GUARD_REDUCTION} from './tactics.js'
import {ORDER_BOOK, REGIMENTS} from './orders.js'
import {pursuedRegiment} from './enemyBehavior.js'
import {activeProfessionJobs, HEALING_JOBS} from './professionFusion.js'
import {CAPTAIN, captainOrder, fieldCaptain} from './captainOrders.js'
import {ROYAL_MARCHES} from './jobs.js'
import {bellPlan,coversWings,wingThreat} from './wingRaid.js'

// Show the result of leaving now vs. committing this selection. Neither
// the projected score nor the proposed recipients are saved by this view.
export function bellCue(game,preview){
  const now=bellPlan(game)
  if(!now)return null
  const selected=preview?.canDeploy
  const plan=selected ? bellPlan(game,preview) : now
  const {route,score,threshold}=plan
  if(route==='score')return {route,label:'钟援走正面',text:now.route==='score'
    ? '本波单手已达 '+now.score+' 分 · 可自由收尾'
    : '打出这手 '+score+' 分，之后换令也有效'}
  if(route==='guard')return {route,label:'钟援走正面',text:selected
    ? '本手对子给铁卫后出战 · 再出牌需重新判断'
    : '末手铁卫列盾 · 现在出战有效'}
  const warning=now.route==='guard' && selected
  const help=game.formation==='guard' && game.allies.some(u=>u.type==='knight' && present(u))
    ? '或末手对子给铁卫' : '或护卫阵末手给铁卫列盾'
  return {route,label:warning?'钟援将改走侧翼':'钟援绕翼',text:
    warning?'这手会替换末手列盾 · 可取消选牌直接出战':
    (game.handsLeft ? (selected?'本手 '+preview.score.total+' / ':'单手需 ')+threshold+' 分，'+help :
      '留意上下两翼 · 布阵拦截或加一手')}
}

export function bellResult(report){
  const plan=report?.tacticsReport?.bellFlank
  if(!plan)return ''
  const {route,score,ids}=plan
  const reason=route==='score'?'单手 '+score+' 分 · 正面':route==='guard'?'铁卫列盾 · 正面':'侧翼'
  if(!ids.length)return report.ended ? '本波未召入援军' : '预计走'+(route==='flank'?'侧翼':'正面')
  const events=(report.lifeEvents || []).filter(e=>ids.includes(e.unitId))
  const kills=events.filter(e=>e.kind==='bell-kill').length
  const losses=events.filter(e=>e.kind==='loss')
  const leaks=losses.filter(e=>e.source==='breach').length
  const timeout=events.filter(e=>e.kind==='bell-timeout').length
  return reason+'来援 '+ids.length+' · 击退 '+kills+' · 突破 '+leaks+
    (timeout?' · 超时 '+timeout:'')+' · 损失 '+losses.reduce((s,e)=>s+e.amount,0)+' 生命'+
    (losses.some(e=>e.failed)?' · 零生命失守':'')
}

export function captainCue(game, plan, {target=plan?.target,secondary,xp,decided=false}={}) {
  if (!game.champion || !plan?.scoreTrace) return ''
  const unit=fieldCaptain(game) || (plan.returning && plan.recruits[0])
  if (!unit) return ''
  const trainingXp=xp ?? unit.trainingXp ?? game.champion.xp
  const {scoringCards,selectedCards}=plan.scoreTrace
  if (!Array.isArray(scoringCards) || !Array.isArray(selectedCards)) return ''
  const order=captainOrder(game,scoringCards,target,secondary,{type:unit.type,trainingXp})
  const hints=[]
  if (order.march) hints.push(order.marchSuit+'K 亲征 · '+ROYAL_MARCHES[order.marchSuit].name)
  else if (selectedCards.some(c=>c.rank==='K')) {
    if (!scoringCards.some(c=>c.rank==='K')) hints.push('K 未计分，无法亲征')
    else if (game.royalMarch) hints.push('本波已亲征')
    else if (!order.receives) hints.push('无法亲征')
    else hints.push((!decided && plan.overflow ? '安置后' : '')+'需 '+CAPTAIN.marchXp+' 经验才能亲征')
  }
  if (trainingXp>=CAPTAIN.valorXp) {
    const n=unit.commandHands || 0
    hints.push(order.receives ? '将威 '+n+' → '+(n+1)+' 次' : '将威仍为 '+n+' 次')
  }
  if (!hints.length) return ''
  return REGIMENTS[unit.type].name+'主将'+(order.receives?'':'未受令')+' · '+hints.join('　')
}

const present = u => u.hp > 0 && !u.dead && u.echoUntil == null
const hunts = u => u.type === 'ranger' || u.type === 'mage'
const guards = u => u.type === 'knight'
const heals = u => u.type === 'healer' || activeProfessionJobs(u).some(job => HEALING_JOBS.includes(job))
const area = ({type}) => isBoss(type) || type === 'brute' || type === 'warlock'

// Only visible ranks and the published enemy schedule. No simulation or draw lookahead.
export function formationMatch(allies, schedule, orders=[]) {
  const team = allies.filter(present)
  const front = team.filter(guards).length
  const attackers = team.filter(hunts).length
  const medics = team.filter(heals).length
  const rear = schedule.filter(e => isBackline(e.type)).length
  const splash = schedule.filter(area).length
  const line=guardLine(team,orders)
  const protection={
    absent:'无铁卫受益 · 高牌可招刀兵',
    solo:'1 名铁卫可自守',
    led:front+' 名铁卫 · 专职带队',
    ordered:front+' 名铁卫 · 末手对子已列盾',
    unled:front+' 名铁卫全兼修 · 末手需对子列盾',
  }
  return {
    guard: {active:front > 0 && line!=='unled', line, text:protection[line]},
    hunt: {active:attackers > 0 && rear > 0, text:!rear ? '敌军无后排目标' :
      !attackers ? '缺游侠或术士 · 三条或同花可招' : attackers+' 人可追击 · 敌方后排 '+rear+' 人'},
    spread: {active:splash > 0, text:(splash ? splash+' 名敌军有范围攻击' : '敌军无范围攻击') +
      (medics ? ' · '+medics+' 人常规治疗减弱' : '')},
  }
}

export function bellStatus(game, preview) {
  if (game.bellReady) return '已备止钟'
  if (preview?.canDeploy && preview.key && preview.key !== 'high') return '打出可止钟'
  return game.handsLeft && (game.paidHandsLeft || game.energy >= ORDER_BOOK.pair.cost) ? '对子及以上可止钟' : '未备止钟'
}

// Never count a pending recruit as deployed. The initial pursuit is only a
// priority estimate: new recruits, placement and deaths can change the target.
export function orderCue(game, preview, secondary=preview?.secondary) {
  if (game.phase !== 'ready' || game.pendingRecruit || !game.schedule.length) return null
  const army = game.allies.filter(present)
  const plan = preview?.canDeploy ? preview : null
  const team = army.concat(plan?.recruits || [])
  // A direct recruit has a job but no combat body yet. Reserve contracts
  // cannot lead the line until placement actually puts them on the field.
  const incomingGuard = plan?.recruits?.some(guards)
  const seen = type => game.schedule.some(e => e.type === type)
  const leader = game.schedule.find(e => isBoss(e.type))?.type
  const back = ['cantor','banner','bellkeeper','warlock','archer'].find(seen)
  const shield = plan?.bonus.shield || (plan?.branch?.id === 'hold' && plan.branch.value)
  const cue = (type, text) => ({type, text})

  if(game.formation==='guard'){
    if(wingThreat(game.wave,game.schedule,game.difficulty)){
      const covered=coversWings(army,game.combatLedger?.orders?.at(-1))
      if(plan && shieldOrder({...plan,secondary}) && team.some(guards))
        return cue('bat','此手给铁卫列盾后出战，两翼转正面')
      if(covered)return cue('bat',plan ? '继续出此手会重开两翼，已有盾保留' : '末手列盾已封翼 · 直接出战')
      return cue('bat',team.some(guards) && game.handsLeft
        ? '两翼各一只 · 末手对子给铁卫，或换阵'
        : '两翼各一只 · 可换猎手阵或散兵阵')
    }
    const line=guardLine(army,game.combatLedger?.orders)
    if(line==='unled' || line==='ordered'){
      if(incomingGuard)return cue('guard','新兵入阵后专职带队 · 铁卫直击减伤 '+GUARD_REDUCTION*100+'%')
      if(plan && shieldOrder({...plan,secondary}))return cue('guard','此手列盾后出战 · 铁卫直击减伤 '+GUARD_REDUCTION*100+'%')
      if(line==='ordered' && plan)return cue('guard','继续出此手会失去护卫减伤，已有盾保留')
      if(line==='unled')return cue('guard',game.handsLeft
        ? '铁卫全兼修 · 最后一手给铁卫打对子，或换阵'
        : '铁卫全兼修 · 护卫无减伤，可换阵')
    }
  }
  if (game.formation==='hunt' && game.tacticsReport?.focus && !shield && !leader) {
    if(game.tacticsReport.focus.type==='hunter' && (incomingGuard || army.some(dedicatedGuard)) && team.some(hunts))
      return cue('hunter','专职铁卫截击 · 游侠、术士先打其他敌人')
    return cue(game.tacticsReport.focus.type, team.some(hunts)
      ? '猎手阵 · 前压追击，途中放过近敌' : '缺游侠或术士 · 无人执行追击')
  }
  if (seen('hunter') && team.length && (shield || !leader)) {
    const role = pursuedRegiment(team)
    const name = REGIMENTS[role].name
    if (shield && secondary) {
      const count=team.filter(u=>u.type===secondary && u.echoUntil==null).length
      if(count)return cue('hunter','优先追击'+name+' · '+REGIMENTS[plan.target].name+' '+plan.targetCount+' 人、'+REGIMENTS[secondary].name+' '+count+' 人获盾')
    }
    if (shield) return cue('hunter', '优先追击'+name+' · 预计给'+plan.targetCount+' 名'+REGIMENTS[plan.target].name+'加盾')
    return cue('hunter', '优先追击'+name+(game.handsLeft ? ' · 可用对子为其列盾' : ' · 可调整站位保护队友'))
  }
  if (leader) return cue(leader, leader === 'finalBoss' ?
    '震荡波及全军 · 带盾者受震伤害减半' : '轰击先前排后后排 · 散兵阵减伤')
  if (game.formation === 'guard' && team.length && !team.some(guards))
    return cue(back || game.schedule[0].type, '护卫阵缺铁卫 · 可换阵或让刀兵上阵')
  if (back && game.formation === 'hunt' && !team.some(hunts))
    return cue(back, '猎手阵缺游侠或术士 · 可换阵或换人')
  if (back && team.some(hunts) && (game.formation === 'hunt' || plan?.bonus.force)) {
    return cue(back, game.formation === 'hunt' ?
      '游侠、术士普攻直击后排有加成' : '可改用猎手阵，让游侠、术士追击后排')
  }
  if (seen('splitter') && team.some(u => u.type === 'mage'))
    return cue('splitter','击杀后分裂 · 术士溅射可清幼兽')
  if (seen('bellkeeper') && !game.bellReady)
    return cue('bellkeeper', '鸣钟会召来流寇 · 止钟仅挡首次召唤')
  if (seen('brute') || seen('warlock'))
    return cue(seen('brute')?'brute':'warlock', '溅射会波及邻兵 · 可拉开站位')
  if (back === 'banner') return cue(back, '附近敌军减伤 · 三条或同花可补后排火力')
  if (back === 'bellkeeper') return cue(back,'仅打断首次召唤 · 仍需尽快击杀')
  return null
}

// finishOrder applies the order *after* placement. A partner does not change
// its leader's regiment. Expose a lost last recipient before a swap is paid.
export function placementImpact(game, action, retiring, orderTarget, mergeResult) {
  const pending = game.pendingRecruit
  if (!pending || !action || (action === 'replace' && !retiring)) return null
  const troops = game.allies.filter(present)
  const next = troops.map(u => {
    if(u.id!==retiring?.id)return u
    if(action==='replace')return pending.unit
    return action==='fusion' && mergeResult ? {...u,...mergeResult} : u
  })
  const lost = [], effects = []
  const target = orderTarget ?? pending.preview?.target
  if(game.formation==='guard' && (action!=='fusion' || mergeResult)){
    const before=guardLine(troops,game.combatLedger?.orders)
    const orders=pending.preview ? [{key:pending.preview.key,target,secondary:pending.secondary}] : game.combatLedger?.orders
    const after=guardLine(next,orders)
    if(wingThreat(game.wave,game.schedule,game.difficulty)){
      if(coversWings(next,orders?.at(-1)))effects.push('末手列盾 · 直接出战可封翼')
      else lost.push('两翼夜袭 · 出战前可换阵')
    }
    if(after==='unled' && before!=='unled')lost.push('护卫减伤失效 · 可用对子给铁卫收尾')
    if(after==='ordered')effects.push('此后直接出战可获护卫减伤')
    if(before==='unled' && after==='led')effects.push('专职带队 · 护卫减伤恢复')
  }
  for (const type of [target,pending.secondary].filter(Boolean)) {
    const count = next.filter(u => u.type === type).length
    if (!count) lost.push(REGIMENTS[type].name+'无人受令')
    else if (count !== troops.filter(u => u.type === type).length)
      effects.push(REGIMENTS[type].name+'受令 '+count+' 人')
  }
  const checks = [[guards,'护卫阵']]
  if (game.schedule.some(e => isBackline(e.type))) checks.push([hunts,'猎手阵'])
  for (const [eligible,formation] of checks) {
    if (troops.some(eligible) && !next.some(eligible)) lost.push(formation+'无人受益')
    if (!troops.some(eligible) && next.some(eligible)) effects.push(formation+'可用')
    if (!next.some(eligible) && eligible(pending.unit) && action !== 'replace' &&
        troops.some(u => !u.locked && !u.standard && !u.command))
      effects.push('改选替换上阵可让'+formation+'生效')
  }
  const text = [...lost,...effects].join(' · ')
  return text ? {warning:lost.length > 0,text} : null
}
