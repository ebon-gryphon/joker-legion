// node scripts/measure-signature-builds.mjs [first seed] [count] [folder]
// All seven policies see only the current hand, roster, shop and battlefield.
// No edited state, future draws, free units, saved starting positions or rerolls.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import * as E from '../src/engine.js'
import {PERFORMERS} from '../src/performers.js'
import {SIGNATURES} from '../src/signature.js'
import {MAX_ORDER_LEVEL,TRAINING_COST,rankOf} from '../src/orders.js'
import {activeProfessionJobs as jobs,professionId as job} from '../src/professionFusion.js'
import {availableHands} from '../src/handRoutes.js'
import {formationHint} from '../src/formationHint.js'
import {finaleChoices} from '../src/finale.js'
import {isBoss} from '../src/bossRules.js'
import {place,buy} from './measure-gold-play.mjs'

const routes={
  H:{name:'H 推荐'},
  formation:{name:'按阵容'},
  sustain:{name:'圣盾续航',key:'fullHouse',core:'shield',target:'knight',books:['pair','fullHouse']},
  focus:{name:'游侠集火',key:'three',core:'archer',target:'ranger',books:['three','high'],formation:'hunt'},
  fire:{name:'火焰清场',key:'flush',core:'fire',target:'mage',books:['high','flush'],formation:'hunt'},
  rush:{name:'重骑突击',key:'straight',core:'cavalry',target:'knight',books:['straight','twoPair'],finale:'rush'},
  elite:{name:'精兵主将',books:['high','pair'],finale:'elite'},
}
const choose=(g,ids)=>ids.forEach(id=>assert(E.selectCard(g,id)))
const total=(rows,f)=>rows.reduce((n,r)=>n+f(r),0)
const best=(rows,f)=>rows.slice().sort((a,b)=>f(b)-f(a))[0]
const living=u=>u.hp>0 && !u.dead && u.echoUntil==null
const hasBoth=list=>list.includes('priest') && list.includes('pike')
const warrior=g=>g.allies.find(u=>u.id===g.champion?.unitId)

// Keep cards that are one or two draws short. Take one free discard per
// wave at most, and only while still missing the main profession.
function preserve(hand,key){
  const ranks=Object.values(Object.groupBy(hand,c=>c.rank)).sort((a,b)=>b.length-a.length)
  if(key==='three')return ranks[0].slice(0,3)
  if(key==='fullHouse')return [...ranks[0].slice(0,3),...(ranks[1]||[]).slice(0,2)]
  if(key==='flush')return best(Object.values(Object.groupBy(hand,c=>c.suit)),a=>a.length)
  const unique=ranks.map(r=>r[0])
  return best(unique.map(lo=>unique.filter(c=>rankOf(c)>=rankOf(lo)&&rankOf(c)<rankOf(lo)+5)),a=>a.length)
}

function firstAction(g,w,route){
  const {key,core}=route
  if(key && g.discards && !g.allies.some(u=>job(u)===core)){
    const keep=preserve(g.hand,key)
    const need=key==='three'?3:5
    if(keep.length>=need-2 && keep.length<need){
      w.discard=g.hand.filter(c=>!keep.includes(c)).slice(0,5).map(c=>c.id)
      choose(g,w.discard)
      assert(E.discard(g))
    }
  }
  if(g.doctrine!=='iron')return
  // Turn a singleton into a match. Prefer an existing pair, then the highest rank.
  const cards=g.hand
  const count=c=>cards.filter(x=>x.rank===c.rank).length
  const adjacent=cards.filter(c=>count(c)===1).flatMap(c=>cards
    .filter(d=>Math.abs(rankOf(c)-rankOf(d))===1)
    .map(d=>({id:c.id,step:rankOf(d)-rankOf(c),dest:d})))
  const shift=best(adjacent,x=>count(x.dest)*20+rankOf(x.dest))
  if(shift){
    w.shift=[shift.id,shift.step]
    assert(E.useTrick(g,...w.shift))
  }
}

function handFor(g,p){
  const {route}=p
  if(p.hint)return p.hint(g)
  if(route.key){
    const options=availableHands(g)
    const goal=options.find(o=>o.plan.key===route.key)
    // If the desired hand is unavailable, fill a missing front line or healer.
    if(goal)return goal
    if(g.allies.length<E.FIELD_LIMIT){
      const need=!g.allies.some(u=>u.type==='knight')?'knight':!g.allies.some(u=>u.type==='healer')?'healer':null
      const fill=options.find(o=>o.plan.recruits.some(u=>u.type===need))
      if(fill)return fill
    }
  }
  const ids=E.recommendHand(g)
  return ids?.length?{ids}:null
}

function settle(g,p,w){
  const {route}=p
  const unit=g.pendingRecruit?.unit
  const core=g.allies.find(u=>job(u)===route.core)
  if(unit && route.core && !core && job(unit)===route.core){
    // Late rare hand. Preserve the only healer and front line whenever possible.
    const victim=best(g.allies.filter(u=>!u.locked && !u.standard && !u.command),u=>
      (u.type===unit.type || g.allies.some(v=>u!==v && u.type===v.type)?1e5:0)-u.atk-u.maxHp)
    if(victim){
      assert(E.resolveRecruit(g,unit.id,'replace',victim.id))
      w.recruited=unit.id
    }
  }
  if(route===routes.sustain && g.pendingRecruit && core && job(unit)==='priest' && jobs(core).length===1){
    const merge=E.pendingMerge(g,core.id)
    if(merge?.kind==='profession' && merge.cost<=g.gold){
      assert(E.resolveRecruit(g,unit.id,'quick-fusion',core.id))
      w.paladin=core.id
    }
  }
  // In sustain, reserve the shield's partner slot for a priest while waiting.
  const allow=route!==routes.sustain || !core || jobs(core).length>1
  if(unit && p.placeElite)p.placeElite(g,p)
  else place(g,p,{},allow)
  assert(!g.pendingRecruit)
}

function play(g,p,w){
  const {route}=p
  const option=handFor(g,p)
  if(!option)return false
  choose(g,option.ids)
  let plan=E.previewHand(g)
  assert(plan.canDeploy)
  const team=[...g.allies,...plan.recruits]
  // For a dedicated archer route, use the puppet to address the rangers.
  const echo=route===routes.focus && g.doctrine==='voice' && !g.trickUsed &&
    team.some(u=>job(u)==='archer') && team.find(u=>u.type!=='ranger')?.type
  const wanted=option.target || echo || warrior(g)?.type || route.target
  if(wanted && team.some(u=>u.type===wanted)){
    assert(E.setOrderTarget(g,wanted))
    plan=E.previewHand(g)
  }
  if(p.hint)assert.deepEqual([plan.key,plan.score.total,plan.cost,plan.target],[option.key,option.score,option.cost,option.target])
  const secondary=g.doctrine==='voice' && !g.trickUsed &&
    best(team.filter(u=>u.type!==plan.target),u=>u.type==='ranger'?10:team.filter(v=>v.type===u.type).length)?.type
  assert(secondary?E.useTrick(g,secondary):E.deploy(g))
  settle(g,p,w)
  const order=g.combatLedger.orders.at(-1)
  assert.equal(order.key,plan.key)
  assert.equal(order.score,plan.score.total)
  if(secondary)assert.equal(order.secondary,secondary)
  w.hands.push([order.key,order.target,order.secondary,order.score])
  p.seen[order.key]=(p.seen[order.key]||0)+1
  return true
}

function ready(g,p,w){
  const {route}=p
  firstAction(g,w,route)
  while(g.handsLeft)if(!play(g,p,w))break
  for(let n=0;n<2 && g.gold>=E.extraHandPrice(g);n++){
    buy(g)
    assert(play(g,p,w))
  }
  if(route===routes.elite && !warrior(g)){
    const leader=best(g.allies.filter(u=>u.type!=='healer'),u=>u.atk) || g.allies[0]
    assert(E.designateChampion(g,leader.id))
    assert(E.toggleSoldierLock(g,leader.id)) // allow subsequent free promotions
  }
  if(route.formation && route.formation!==g.formation)assert(E.setFormation(g,route.formation))
  w.army=g.allies.map(jobs)
  w.captain=warrior(g)?.id
  const quote=route.finale && finaleChoices(g).find(q=>q.id===route.finale && !q.reason)
  if(quote && (quote.id!=='elite' || quote.targets.some(u=>u.id===w.captain))){
    const unitId=quote.id==='elite'?w.captain:null
    assert(E.beginBattle(g,{quote,unitId}))
    w.finale=quote.id
  }else assert(E.beginBattle(g))
}

function fieldAction(g,id,w){
  const alive=g.allies.filter(living)
  let target
  if(id==='mirror' && g.waveTime>=2)target=best(alive,u=>job(u)==='fire'?1e5+u.atk:u.atk)
  if(id==='escape')target=best(alive.filter(u=>u.hp/u.maxHp<.8),u=>1-u.hp/u.maxHp)
  if(id==='bell' && g.waveTime>=1 && alive.length)
    target=best(g.enemies.filter(e=>living(e) && !isBoss(e.type)),e=>e.type==='bellkeeper'?1e5:e.x)
  if(target){
    assert(E.useTrick(g,target.id))
    w.cast=[g.waveTime,target.id]
  }
}

function shop(g,p,w){
  const branch=k=>g.handLevels[k]===1?({high:p.route.books?.[0]==='high'?'assault':'hold',pair:'rescue',three:'snipe'})[k]:undefined
  const reward=g.rewards[0]
  assert(E.chooseReward(g,reward.id,branch(reward.payload?.handKey)))
  w.reward=reward.id
  if(g.gold>=TRAINING_COST){
    const key=[...(p.route.books||[]),...Object.keys(p.seen).sort((a,b)=>p.seen[b]-p.seen[a])]
      .find(k=>p.seen[k] && g.handLevels[k]<MAX_ORDER_LEVEL)
    if(key){
      assert(E.trainOrder(g,key,branch(key)))
      w.study=key
    }
  }
  if(p.id==='sleeve'){
    w.held=best(g.hand,c=>rankOf(c)+(c.suit==='♦'?20:0)).id
    assert(E.useTrick(g,w.held))
  }
  assert(E.nextWave(g))
  if(w.held)assert.equal(g.hand[0].id,w.held)
  settle(g,p,w)
}

export function campaign(id,seed,name,{onTick,placeElite}={}){
  const route=routes[name],{doctrine}=PERFORMERS.find(a=>a.id===id)
  const g=E.createGame({seed,difficulty:'veteran',doctrine})
  const p={id,route,n:0,seen:{},arm:route===routes.elite?'save':'partner'}
  if(name==='formation')p.hint=formationHint
  if(route===routes.elite){
    p.trainingTarget=(game,normal)=>warrior(game)?.id || normal
    p.placeElite=placeElite
  }
  const waves=[]
  while(g.phase==='ready'){
    const w={wave:g.wave,hands:[]}
    ready(g,p,w)
    while(g.phase==='battle'){
      if(!g.trickUsed)fieldAction(g,id,w)
      E.tick(g,.25)
      onTick?.(g,w)
    }
    const r=g.lastCombatReport
    assert.equal(r.wave,g.wave)
    assert.deepEqual(r.tacticsReport.signature,g.tacticsReport.signature)
    Object.assign(w,{seconds:g.waveTime,deaths:r.totals.deaths,phase:g.phase,life:g.baseHp,rng:g.rng,
      signature:r.tacticsReport.signature,eliteXp:r.tacticsReport.finale?.eliteXp,losses:total(r.lifeEvents.filter(e=>e.kind==='loss'),e=>e.amount)})
    waves.push(w)
    if(g.phase==='shop')shop(g,p,w)
  }
  assert(g.phase==='lost' || (g.phase==='won' && g.wave===12))
  const army=waves.at(-1).army
  const sig=waves.flatMap(w=>w.signature?.members || [])
  return {id,seed,name,won:g.phase==='won',wave:g.wave,rng:g.rng,gold:g.gold,
    both:hasBoth(army.flat()),primary:hasBoth(army.map(j=>j[0])),
    core:route===routes.elite?!!waves.at(-1).captain:route.core?army.some(j=>j[0]===route.core):undefined,
    used:sig.filter(m=>m.used).length,effective:sig.filter(m=>m.damage>0 || m.absorbed>0 || m.shield>0 || m.healed>0).length,
    ...Object.fromEntries(['seconds','deaths','losses'].map(k=>[k,total(waves,w=>w[k])])),waves}
}

export function summary(rows,first,count){
  const lines=['# 1.18 · 六名小丑与五种军团打法','',
    '险境，种子 '+first+'–'+(first+count-1)+'，六个小丑，逐一重放七种策略，共 '+rows.length+' 局。表中的局数含同一种子换角色的情况，不能当作独立玩家胜率。','',
    '## 同开局对照','',
    '| 策略 | 通关 / 局数 | 终战带核心 | 终战牧枪双主职 | 终战牧枪含副职 | 有招牌发动 | 累计阵亡 | 累计失血 | 共同胜局均时（秒） |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|']
  const groups=Object.groupBy(rows,r=>r.id+':'+r.seed)
  const paired=Object.values(groups).filter(group=>group.every(r=>r.won))
  const wins=arr=>arr.length?arr.filter(r=>r.won).length+'/'+arr.length:'—'
  const mean=(arr,key)=>arr.length?(total(arr,r=>r[key])/arr.length).toFixed(2):'—'
  for(const [key,route] of Object.entries(routes)){
    const all=rows.filter(r=>r.name===key)
    assert.equal(all.length,PERFORMERS.length*count)
    const shared=paired.map(group=>group.find(r=>r.name===key))
    const countIf=f=>all.filter(f).length
    const core=all[0].core===undefined?'—':countIf(r=>r.core)
    lines.push('| '+[route.name,wins(all),core,countIf(r=>r.primary),countIf(r=>r.both),countIf(r=>r.used),
      total(all,r=>r.deaths),total(all,r=>r.losses),mean(shared,'seconds')].join(' | ')+' |')
  }
  const comparison=Object.values(groups).map(group=>[group.find(r=>r.name==='H'),group.find(r=>r.name==='formation')])
  const bothWon=comparison.filter(([a,b])=>a.won && b.won)
  const firstTurn=comparison.filter(([a,b])=>a.waves[0].hands[0][0]!==b.waves[0].hands[0][0]).length
  const changed=comparison.filter(([a,b])=>a.waves.at(-1).army.map(j=>j[0]).sort().join()!==b.waves.at(-1).army.map(j=>j[0]).sort().join()).length
  lines.push('', '同一个开局，改用按阵容推荐后，首手牌型变化 '+firstTurn+' 局，终战主职组合变化 '+changed+' 局（忽略站位）。两者共同通关 '+bothWon.length+' 组，其中按阵容更快 '+bothWon.filter(([a,b])=>b.seconds<a.seconds-.001).length+' 组，更慢 '+bothWon.filter(([a,b])=>b.seconds>a.seconds+.001).length+' 组。')
  const elite=rows.flatMap(r=>r.waves.filter(w=>w.finale==='elite'))
  const sustain=rows.filter(r=>r.name==='sustain' && r.waves.at(-1).army.some(([a,b])=>a==='shield' && b==='priest'))
  lines.push('',
    '终战按最后一次出战的阵容计数，含失败局。核心依次指盾卫、长弓手、焰术师、重骑兵主职和实际指定的主将。圣盾续航中有 '+sustain.length+' 局以盾卫主职、随军牧师副职参加终战。精兵战术实际支付 '+elite.length+' 次，额外经验共 '+total(elite,w=>w.eliteXp||0)+'。','',
    '均时仅统计七条路线全部获胜的 '+paired.length+' 个同角色同种子开局，计十二波交战时间。阵亡和生命损失按所有战报累计，不抵扣回血。','',
    '## 招牌实战','',
    '| 小丑 | 曾发动时通关 / 局数 | 从未发动时通关 / 局数 | 发动人次 | 有非零记录人次 | 实伤 | 破盾 | 赋盾 | 治疗 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|')
  for(const {id,name} of PERFORMERS){
    const actor=rows.filter(r=>r.id===id)
    const events=actor.flatMap(r=>r.waves.flatMap(w=>w.signature?.members || []))
    lines.push('| '+[name,wins(actor.filter(r=>r.used)),wins(actor.filter(r=>!r.used)),
      total(actor,r=>r.used),total(actor,r=>r.effective),
      ...['damage','absorbed','shield','healed'].map(k=>total(events,e=>e[k]).toFixed(2))].join(' | ')+' |')
  }
  const {firstShield,shield}=SIGNATURES.escape
  lines.push('', '发动以逐波战报 signature.members 的 used 为准。只有非零实伤、破盾、赋盾或治疗才计入有记录人次，赋盾不代表实际挡伤。',
    `活扣有圣骑士在场时，系绳者首次实际掉血先获得生命上限 ${firstShield*100}% 的护盾，致命脱身补足至累计 ${shield*100}%。若第一击就脱身，直接发放 ${shield*100}%。同次系绳的两段护盾只记一次发动。自然分组不能证明胜负由招牌造成。`)
  return lines.join('\n')+'\n'
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const [first='73',count='12',out='output/mvp118-routes']=process.argv.slice(2)
  assert([first,count].every(n=>Number.isSafeInteger(+n)&&+n>0))
  const rows=[]
  mkdirSync(out,{recursive:true})
  for(const {id} of PERFORMERS){
    for(let seed=+first;seed<+first + +count;seed++){
      for(const name of Object.keys(routes)){
        const row=campaign(id,seed,name)
        if(seed===+first)assert.deepEqual(campaign(id,seed,name),row)
        rows.push(row)
      }
    }
    console.log(id,rows.length)
  }
  const report=summary(rows,+first,+count)
  writeFileSync(resolve(out,'runs.json'),JSON.stringify(rows)+'\n')
  writeFileSync(resolve(out,'summary.md'),report)
  console.log(report)
}
