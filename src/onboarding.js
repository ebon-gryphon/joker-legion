import { performerOf } from './performers.js'
import { extraHandPrice, playedFace, redrawPrice } from './deck.js'
import { ORDER_BOOK, rankOf } from './orders.js'
import { FIELD_LIMIT } from './campaignRules.js'
import { LIFELINE } from './lifeline.js'

export const ONBOARDING_VERSION = 1
export const ONBOARDING_STEPS = [
  {id:'w1-front',wave:1,title:'先招一名前排',body:'点「提示」或按 H 选一张高牌。打出后招募刀兵，同时发出「整备」战令，提高受令战团的攻疗。',target:'orders',actionLabel:'打开手牌'},
  {id:'w1-healer',wave:1,title:'用对子招一名牧师',body:'打出两张同点数的牌。对子招来能治疗的牧师，「列盾」则给受令战团加盾。选铁卫就能保护前排。',target:'orders',actionLabel:'打开手牌'},
  {id:'w1-shield',wave:1,title:'把列盾发给前排',body:'打出对子时，把受令部队选为铁卫，让前排获得护盾。招来的牧师和受令的部队可以不同。',target:'orders',actionLabel:'查看战令'},
  {id:'w2-trick',wave:2,title:'试一次你的小丑戏法',body:'每位小丑每波有一次专属戏法，施放时机和目标各不相同。',target:'trick',actionLabel:'查看角色戏法'},
  {id:'w3-formation',wave:3,title:'按来敌调整阵型或站位',body:'这一波有鸣钟使。查看军情，用猎手阵优先打击后排，或拖动士兵，让近战在前、治疗与远程在后。',target:'brief',actionLabel:'查看军情与阵型'},
  {id:'w3-bell',wave:3,title:'战前备好止钟令',body:'鸣钟使会召唤流寇援军。出战前打出对子或更高牌型，可自动打断第一次召唤。开战后不能再补发战令。',target:'orders',actionLabel:'准备止钟令'},
]
const stepIds = ONBOARDING_STEPS.map(step=>step.id)
// These page-specific lessons never gate controls. The manual uses the same copy.
export const FIELD_LESSONS = {
  cards:g=>'选一至五张手牌，看牌型、计分和军令消耗，再出牌招兵。想换掉选中的牌，点「换牌」。本波还可免费换牌 '+g.discards+' 次。',
  soldier:g=>'现有 '+g.allies.length+' / '+FIELD_LIMIT+' 名上阵士兵。有空位时新兵直接入阵，满编后由你安置。点兵看职业、攻疗和特技，备战时按住拖动可以换位。',
  forge:()=>'选主兵和材料预览融合。主兵保留，材料提供经验，经验足够就升级。可选一个合适的特技继承，同名升级，满槽时由你选择替换。',
  life:g=>'当前生命 '+g.baseHp+' / '+g.maxBaseHp+'。普通敌人突破扣 1，降到 0 仍可守波，再漏一名就失败。'+(g.mode==='endless'?'无尽挑战可在战后归营。':'第十二波击败皇后并守住战场即胜利。'),
  supply:()=>'这三项补给中免费领一项。选好后才能逛商店，领取的实际效果会保存在本局。',
  market:g=>'现有 '+g.gold+' 金币、'+g.crystals+' 蓝水晶。金币用于牌与军团操作，蓝水晶买物品或刷新货架。红水晶在终局结算，用于下局传承。',
  research:()=>'出牌消耗军令，同时向选定战团发令。商店每次可研习一次。高牌、对子、三条升到二级时选一个分支，三级强化原分支。选牌看明细，战后查实效。',
}
const lessonTitles={cards:'组牌与换牌',soldier:'点兵查看详情',forge:'融合、升级与继承',life:'守住这一局',supply:'选择波后补给',market:'两种当局货币',research:'研习牌谱分支'}
export function lessonView(game,id){
  return Object.hasOwn(FIELD_LESSONS,id)?{id,title:lessonTitles[id],body:FIELD_LESSONS[id](game)}:null
}
export function fieldLesson(game,desk){
  const lessons=game.onboarding?.lessons
  if(!lessons || lessons.off || ['won','lost'].includes(game.phase))return null
  let id={supply:'supply',market:'market',forge:'forge',soldier:'soldier'}[desk]
  if(desk==='menu' && game.phase==='shop' && featureVisible(game,'college'))id='research'
  if(desk==='field' && game.phase==='ready' && game.allies.length)id=lessons.seen.includes('soldier')?'life':'soldier'
  if(desk==='orders' && game.phase==='ready' && !game.pendingRecruit)id='cards'
  return id && !lessons.seen.includes(id)?lessonView(game,id):null
}
export function learnLesson(game,id){
  const lessons=game.onboarding?.lessons
  if(!lessons || lessons.off || !Object.hasOwn(FIELD_LESSONS,id) || lessons.seen.includes(id))return false
  lessons.seen.push(id)
  return true
}
export function replayLessons(game){
  initOnboarding(game,{enabled:false})
  game.onboarding.lessons={seen:[],off:false}
}
const statuses = ['active','skipped','complete']
const featureWave = {
  trick:2,forge:2,roster:2,training:2,champion:2,fusion:2,
  brief:3,formation:3,move:3,position:3,
  feint:4,press:4,printing:4,college:4,research:4,advanced:4,
}

export function validOnboarding(value) {
  if (value === undefined) return true
  if (!value || typeof value!=='object' || Array.isArray(value) || value.version!==ONBOARDING_VERSION || !statuses.includes(value.status)) return false
  if (Object.keys(value).some(key=>!['version','status','done','skipped','lessons'].includes(key))) return false
  if(value.lessons!==undefined){
    const l=value.lessons
    if(!l || typeof l.off!=='boolean' || !Array.isArray(l.seen) || new Set(l.seen).size!==l.seen.length ||
      !l.seen.every(id=>typeof id==='string' && Object.hasOwn(FIELD_LESSONS,id)))return false
  }
  if (![value.done,value.skipped].every(list=>Array.isArray(list) && list.length<=stepIds.length && new Set(list).size===list.length && list.every(id=>stepIds.includes(id)))) return false
  if (value.done.some(id=>value.skipped.includes(id))) return false
  return value.status==='active' || value.done.length+value.skipped.length===stepIds.length
}

// Missing tutorial data belongs to an older save and must never lock its interface.
export function migrateOnboarding(value) {
  if (value === undefined || !validOnboarding(value)) return undefined
  return {version:ONBOARDING_VERSION,status:value.status,done:[...value.done],skipped:[...value.skipped],
    ...(value.lessons?{lessons:{seen:[...value.lessons.seen],off:value.lessons.off}}:
      value.status==='active'?{lessons:{seen:[],off:false}}:{})}
}

export function initOnboarding(game,{enabled=true}={}) {
  if (!game) return null
  if (game.onboarding!==undefined && validOnboarding(game.onboarding)) return game.onboarding
  game.onboarding={version:ONBOARDING_VERSION,status:enabled?'active':'skipped',done:[],skipped:enabled?[]:[...stepIds],lessons:{off:!enabled,seen:[]}}
  return game.onboarding
}

function active(game) {
  return !!game && validOnboarding(game.onboarding) && game.onboarding?.status==='active'
}

function stateEvidence(game) {
  const done=[]
  const army=[...(game.allies || []),...(game.casualties || [])].filter(unit=>unit.echoUntil==null)
  if (game.wave===1) {
    const frontline=army.filter(unit=>unit.pattern==='high' || unit.jobId==='blade')
    if (frontline.length) done.push('w1-front')
    if (army.some(unit=>unit.pattern==='pair' || unit.jobId==='priest')) done.push('w1-healer')
    if (army.some(unit=>unit.type==='knight' && unit.shield>0) &&
        (done.includes('w1-healer') || game.lastDeploy?.key==='pair' && game.lastDeploy?.target==='knight')) done.push('w1-shield')
  }
  if (game.wave===2 && game.trickUsed===true) done.push('w2-trick')
  if (game.wave===3) {
    if (game.bellReady===true || game.tacticsReport?.interrupts>0) done.push('w3-bell')
  }
  return done
}

function progressOf(game,event,payload={}) {
  const state=migrateOnboarding(game.onboarding)
  if (!state || state.status!=='active') return state
  const done=new Set(state.done),skipped=new Set(state.skipped)
  for (const id of stateEvidence(game)) if (!skipped.has(id)) done.add(id)
  if (game.wave===1 && event==='deploy' && payload.success!==false) {
    const deal=game.lastDeploy
    if (deal?.key==='high' && deal.count>0) done.add('w1-front')
    if (deal?.key==='pair' && deal.count>0) done.add('w1-healer')
    if (deal?.key==='pair' && deal.target==='knight' && (game.allies || []).some(unit=>unit.type==='knight' && unit.shield>0)) done.add('w1-shield')
  }
  if (game.wave===3 && game.phase==='ready' && payload.success!==false) {
    if (event==='formation' && payload.previous!==game.formation && ['guard','hunt','spread'].includes(game.formation)) done.add('w3-formation')
    if (event==='move' && (game.allies || []).some(unit=>unit.campSpot && (!payload.id || unit.id===payload.id))) done.add('w3-formation')
  }
  // Advancing past an opportunity is a skip, never fabricated completion.
  for (const step of ONBOARDING_STEPS) if (step.wave<game.wave && !done.has(step.id)) skipped.add(step.id)
  for (const id of skipped) done.delete(id)
  state.done=stepIds.filter(id=>done.has(id))
  state.skipped=stepIds.filter(id=>skipped.has(id))
  if (state.done.length+state.skipped.length===stepIds.length) state.status='complete'
  return state
}

export function updateOnboarding(game,event='state',payload={}) {
  if (!active(game)) return false
  const next=progressOf(game,event,payload)
  const changed=JSON.stringify(next)!==JSON.stringify(game.onboarding)
  if (changed) game.onboarding=next
  return changed
}

export function skipOnboarding(game,scope='step') {
  if(scope==='all' && game?.onboarding?.lessons && !active(game) && !game.onboarding.lessons.off){
    game.onboarding.lessons.off=true
    return true
  }
  if (!active(game) || !['step','all'].includes(scope)) return false
  const state=progressOf(game,'state')
  if (scope==='all') {
    if(state.lessons)state.lessons.off=true
    state.skipped=stepIds.filter(id=>!state.done.includes(id));state.status='skipped'
  } else {
    const step=ONBOARDING_STEPS.find(item=>item.wave<=game.wave && !state.done.includes(item.id) && !state.skipped.includes(item.id))
    if (!step) return false
    state.skipped=stepIds.filter(id=>state.skipped.includes(id) || id===step.id)
    if (state.done.length+state.skipped.length===stepIds.length) state.status='complete'
  }
  game.onboarding=state
  return true
}

export function featureVisible(game,key) {
  if (!active(game)) return true
  const progress=progressOf(game,'state')
  return progress.status!=='active' || game.wave>=(Object.hasOwn(featureWave,key)?featureWave[key]:1)
}

export function handRestHint(game) {
  if (game.handsLeft>0) return '可继续组牌，或集结完毕后出战'
  return game.gold>=extraHandPrice(game) ? '本波出牌次数已用完。可加一手或出战。' : '本波出牌次数已用完。可调整站位后出战。'
}

// Only the first-wave coach narrows the hint. Never change the deck, order target or general strategy.
function firstWaveHint(game,step) {
  const hasFront=game.allies.some(unit=>unit.type==='knight' && unit.hp>0)
  const needsFront=step.id==='w1-shield' && !hasFront
  const key=step.id==='w1-front' || needsFront?'high':'pair'
  if (game.handsLeft<=0) return {hint:handRestHint(game),suggestedIds:[]}
  if (!game.paidHandsLeft && game.energy<ORDER_BOOK[key].cost)
    return {hint:ORDER_BOOK[key].name+'需要 '+ORDER_BOOK[key].cost+' 军令。军令不足，可跳过本步后出战。',suggestedIds:[]}
  const groups=new Map()
  const cards=game.hand.map(card=>playedFace(game,card)).sort((a,b)=>rankOf(b)-rankOf(a))
  for(const card of cards){
    if(!groups.has(card.rank))groups.set(card.rank,[])
    groups.get(card.rank).push(card.id)
  }
  const hands=[...groups.values()]
  if (key==='high') {
    // Prefer a singleton so the next lesson still has a pair.
    const single=hands.find(ids=>ids.length===1) || hands[0]
    return {hint:needsFront?'先用高牌招刀兵，再给铁卫列盾。按 H 选高牌。':FIELD_LESSONS.cards(game),suggestedIds:single.slice(0,1)}
  }
  const pair=hands.find(ids=>ids.length>=2)
  if (!pair) {
    const fee=redrawPrice(game)
    const action=game.gold<fee?'金币不足以换牌，可跳过本步。':'选中不想保留的牌，点「换牌」'+(fee?'花 '+fee+' 金币':'免费')+'找对子，或跳过本步。'
    return {hint:'现在没有对子。'+action,suggestedIds:[]}
  }
  const target=hasFront && game.orderTarget!=='knight'?'在「战令详情」里把战团选为铁卫。':''
  return {hint:'点「提示」或按 H 选中对子。'+target,suggestedIds:pair.slice(0,2)}
}

function trickStep(game,step) {
  const hero=performerOf(game.doctrine)
  const army=(game.allies || []).filter(unit=>unit.hp>0)
  const description={
    ghost:{body:'战前选一张手牌，把点数升或降一级，再围绕它组牌。离手后改点失效。',hint:'点角色戏法，再选手牌。实际改点成功后，这一步会自动完成。'},
    mirror:{body:'交战中点戏法，再选一名友军。有空位时召唤分身，满编时镜像附身，持续六秒。',hint:army.length>=FIELD_LIMIT?'已满编。等友军接敌后使用，镜像对同一目标追加基础攻击或治疗。':'有空位。选择强化过的友军，分身会保留他当前的战力。'},
    bell:{body:'交战中选一名敌人，让假牌把它引向己方前排，进入军团的火力范围。',hint:'也可以等敌人越过前排，再用戏法引回一名非首领。已经突破就来不及了。'},
    sleeve:{body:'夹层在战后商店藏一张余牌，下一波起手会取回同一张，改印也保留。',hint:game.phase==='shop'?'点戏法，再选一张手牌。确认收入袖底前可以改选。':'先完成第二波战斗，进入战后商店再留牌；这一步会一直等到战后。'},
    voice:{body:'战前用同一手牌向两种部队发令。主队得到全部加成，副队得到一半，只结算一次消耗。',hint:new Set(army.map(unit=>unit.type)).size<2?'先准备两个不同战团，例如铁卫与牧师；同属铁卫的刀兵和枪兵不算两个战团。':'选好要打出的牌和主受令部队，再用木偶复令选择另一战团。'},
    escape:{body:`系绳后首次受伤存活且生命低于 ${LIFELINE.threshold*100}% 时，短撤并获得最大生命 ${LIFELINE.shield*100}% 的护盾。遇致命伤仍可保留 1 生命退到后排。`,hint:'出战后点戏法，再选一名重要友军。系上逃生绳就能完成这一步。'},
  }[hero.id]
  const usable=hero.id==='sleeve'?game.phase==='shop':['ghost','voice'].includes(hero.id)?game.phase==='ready':game.phase==='battle'
  return {...step,title:hero.name+' · '+hero.skill,...description,actionLabel:usable?'使用角色戏法':'查看角色戏法',usable}
}

// Read-only view derives completed actions too, so a missed UI callback cannot strand the coach.
export function onboardingView(game) {
  if (!active(game) || ['won','lost'].includes(game.phase)) return null
  const progress=progressOf(game,'state')
  if (progress.status!=='active') return null
  const next=ONBOARDING_STEPS.find(step=>step.wave<=game.wave && !progress.done.includes(step.id) && !progress.skipped.includes(step.id))
  let step=next && {...next}
  if (step?.id==='w2-trick') step=trickStep(game,step)
  else if (step && game.phase!=='ready') step={...step,target:null,actionLabel:null,hint:'备战已经结束，可以先观察这一波战斗。跳过本步或进入下一波，都不会阻止正常远征。'}
  else if (step?.wave===1 && !game.pendingRecruit) Object.assign(step,firstWaveHint(game,step))
  else if (step?.id==='w3-bell') {
    step.hint=game.handsLeft<=0?handRestHint(game):'没有对子也能用顺子等更高牌型止钟。选牌时查看军令消耗。'
  }
  if (!step) step={id:null,wave:game.wave,title:'这一波的准备已学会',body:game.phase==='ready'?'准备好就可以出战。下一波会介绍一个新操作，所有当前可用功能都能照常使用。':'观察军团自动交战，战后继续补给与商店。下一波会介绍一个新操作。',target:game.phase==='ready'?'field':null,actionLabel:game.phase==='ready'?'回到战场':null,hint:'也可以随时结束本轮引导，立即开放全部系统。'}
  return {...step,stepId:step.id,current:step.id,completed:progress.done.length,resolved:progress.done.length+progress.skipped.length,total:stepIds.length,
    done:[...progress.done],skipped:[...progress.skipped],stage:Math.min(3,game.wave),status:progress.status,canSkipStep:!!next,
    action:step.target?{target:step.target,label:step.actionLabel}:null}
}
