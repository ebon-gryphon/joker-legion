import test from 'node:test'
import assert from 'node:assert/strict'
import {computed,reactive} from 'vue'
import * as E from './engine.js'
import {PERFORMERS} from './performers.js'
import {playLines,pickLine,echoPreview} from './roleLines.js'
import {diamondGold} from './itemEffects.js'
import {shopFit} from './marketBuilds.js'
import {faceOf} from './gameState.js'
import {itemEventGroups} from './reportTelemetry.js'
import {ghostBranch44,roleCheckpoint} from '../scripts/measure-role-play.mjs'
import {linkCheckpoint} from '../scripts/measure-escort-links.mjs'

function open(actor,wave=1,seed=41){
  return E.restoreGame(roleCheckpoint(actor,seed,wave,'base'))
}
function manual(g,line){
  if(line.shift)assert(E.useTrick(g,line.shift.id,line.shift.step))
  for(const id of line.ids)assert(E.selectCard(g,id))
  assert(E.setOrderTarget(g,line.target))
}
function finish(g){
  assert(E.beginBattle(g))
  while(g.phase==='battle')E.tick(g,.25)
  return g.lastCombatReport
}
const run=g=>E.snapshotGame(g)

test('六角色的本手打法只读公开牌面，逐项预选与手动点击的完整状态一致',()=>{
  for(const actor of PERFORMERS){
    const game=open(actor.id),before=run(game)
    const hidden=new Proxy(game,{get(t,key){
      assert(!['rng','seed','deck'].includes(key),'unexpected '+String(key))
      return t[key]
    }})
    const lines=playLines(hidden)
    assert.deepEqual(lines,playLines(game))
    assert.deepEqual(run(game),before)
    assert.equal(lines[0].id,'role')
    for(const line of lines){
      const a=E.restoreGame(before),b=E.restoreGame(before)
      assert(pickLine(a,line,true))
      manual(b,line)
      assert.deepEqual(run(a),run(b))
      const p=E.previewHand(a)
      assert.deepEqual([p.name,p.score.total,p.cost,p.profession,p.target,p.targetCount],
        [line.hand,line.score,line.cost,line.profession,line.target,line.count])
      assert.equal(a.rng,game.rng)
      assert.equal(a.energy,game.energy)
      assert.equal(a.handsLeft,game.handsLeft)
      const selected=run(a)
      assert(!pickLine(a,line,true))
      assert.deepEqual(run(a),selected)
      assert.deepEqual(playLines(a),[])
    }
  }
})

test('鬼手 44 的同一张 K 出现两个方向，取消、非法与过期预选不耗戏法',()=>{
  const g=E.restoreGame(roleCheckpoint('ghost',44,2))
  const before=run(g),lines=playLines(g)
  assert.deepEqual(lines.map(r=>[r.shift.from,r.shift.to,r.score,r.profession,r.cost]),
    [['♣K','♣Q',700,'刺客',6],['♣K','♣A',64,'随军牧师',3]])
  assert(!pickLine(g,lines[0]))
  assert(!pickLine(g,{...lines[1],score:700},true))
  assert.deepEqual(run(g),before)
  assert(E.selectCard(g,lines[0].shift.id))
  assert(E.discard(g))
  const changed=run(g)
  assert(!pickLine(g,lines[1],true))
  assert.deepEqual(run(g),changed)
})

for(const step of [-1,1])test('鬼手 44 实战与续档逐项一致，改点 '+step,()=>{
  const {save,wave,run:outcome,actions}=ghostBranch44(step)
  const g=E.restoreGame(save),line=playLines(g).find(r=>r.shift.step===step)
  assert(pickLine(g,line,true))
  assert(g.trickUsed)
  for(const [i,a] of actions.entries()){
    if(i)for(const id of a.ids)assert(E.selectCard(g,id))
    assert.deepEqual(g.selected,a.ids)
    assert.equal(E.previewHand(g).target,a.target)
    assert(E.deploy(g))
    if(a.placement){
      const {choice,unit,target}=a.placement
      assert.deepEqual(playLines(g),[])
      assert(E.resolveRecruit(g,unit,choice,target))
    }
  }
  const resumed=E.restoreGame(run(g))
  assert.deepEqual(finish(g),finish(resumed))
  assert.deepEqual([g.waveTime,g.baseHp,g.rng],[wave.seconds,8,4264662140])
  assert.deepEqual([outcome.phase,outcome.wave,outcome.life],step>0?['won',12,6]:['lost',5,0])
})

test('双面第三幕按整局出牌序号提示，满编也不会把材料当新上阵者',()=>{
  for(const w of [1,3]){
    const g=open('mirror',w)
    for(let i=0;i<2;i++){
      for(const id of E.recommendHand(g))assert(E.selectCard(g,id))
      assert(E.deploy(g))
      if(g.pendingRecruit)assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[0].id))
    }
    const [line]=playLines(g)
    assert.equal(line.title,'第三幕')
    assert.equal(line.overflow,w===3)
    assert(pickLine(g,line))
    const p=E.previewHand(g)
    assert.equal((p.recruits[0]||p.reserve[0]).level,2)
    assert.equal(g.trickUsed,false)
  }
})

test('铃铛和夹层只认计分花色，售出起始搭档后不再提示失效的加成',()=>{
  for(const id of ['bell','sleeve']){
    const g=open(id)
    const view=reactive(g),lines=computed(()=>playLines(view))
    const [line]=lines.value
    assert(line)
    const [removed]=view.jokers.splice(0)
    assert.deepEqual(lines.value,[])
    assert(!pickLine(g,line))
    view.jokers.push(removed)
    assert(pickLine(g,line))
    const p=E.previewHand(g),scoring=p.scoreTrace.scoringCards
    const gold=g.gold
    assert(E.deploy(g))
    if(id==='bell'){
      const row=g.combatLedger.itemEvents.find(e=>e.id==='red-echo')
      assert.equal(row.effects.queued,scoring.filter(c=>c.suit==='♥').length)
      assert.equal(row.effects.healed,0)
    }else{
      assert.equal(g.gold-gold,diamondGold(scoring))
      assert.match(line.why,/金币 \+1/)
    }
  }
})

test('替嗓首波两团成形后才能复令，预选不代为支付，已有分支和主将额外量可读',()=>{
  const g=open('voice')
  const [front]=playLines(g)
  assert.equal(front.secondary,undefined)
  assert(pickLine(g,front))
  assert(E.deploy(g))
  const [line]=playLines(g)
  assert.equal(line.target,'knight')
  assert.equal(line.secondary,'healer')
  assert(pickLine(g,line))
  const energy=g.energy
  assert(!g.trickUsed)
  assert(E.useTrick(g,line.secondary))
  assert.equal(g.energy,energy-line.cost)
  assert.equal(g.combatLedger.orders.at(-1).secondary,line.secondary)
  assert(!E.useTrick(g,line.secondary))
  assert.equal(g.combatLedger.orders.length,2)
  const echo=echoPreview({bonus:{force:6},branch:{id:'hold',value:10},echoCaptainBonus:{force:4}})
  assert.match(echo,/副队 .*\+3.*护盾 \+10.*主将 .*\+4.*护盾 \+10/)
})

test('活扣有空位先补牧师，有牧师后才展示圣杯余量与治疗战令，未开战不会系绳',()=>{
  const first=open('escape')
  assert.equal(playLines(first)[0].profession,'随军牧师')
  const g=open('escape',2)
  const [line]=playLines(g)
  assert.equal(line.target,'healer')
  assert.match(line.why,/圣杯约差 43/)
  assert(pickLine(g,line))
  assert(!g.trickUsed)
  assert(E.deploy(g))
  const report=finish(g)
  assert(itemEventGroups(report).some(r=>r.id==='heart-engine' && r.effects.damage>0))
})

test('预选不占用已选手牌，军令、次数、阶段、换牌和售出搭档变化后无旧提示残留',()=>{
  const g=reactive(open('sleeve'))
  let calls=0
  const view=computed(()=>{calls++;return playLines(g)})
  const [old]=view.value
  E.tick(g,.25)
  assert.deepEqual(view.value[0],old)
  assert.equal(calls,1)
  g.energy=0
  assert.deepEqual(view.value,[])
  g.paidHandsLeft=1
  assert.equal(view.value[0].cost,0)
  assert(!pickLine(g,old))
  g.handsLeft=0
  assert.deepEqual(view.value,[])
  g.handsLeft=1
  g.phase='battle'
  assert.deepEqual(view.value,[])
})

for(const isRed of [false,true])test('从真实购买档直接续接'+(isRed?'回援':'奇袭')+'，手牌与战报一致',()=>{
  const start=linkCheckpoint({seed:isRed?66:64,doctrine:'iron',wave:12,strategy:isRed?'matched':'first'})
  const g=E.restoreGame(start)
  for(const card of isRed?['♦7','♥5']:['♣J'])assert(E.selectCard(g,g.hand.find(c=>faceOf(c)===card).id))
  const place=()=>assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',isRed?'ally-60':'ally-54'))
  assert(E.setOrderTarget(g,'knight'))
  assert(E.deploy(g));place()
  if(!isRed){
    assert(E.setFormation(g,'hunt'))
    assert(E.setHuntPriority(g,'hunter'))
  }
  const [next]=playLines(g)
  assert.equal(next.id,isRed?'rally':'ambush')
  assert.equal(next.target,isRed?'knight':'ranger')
  assert.match(next.why,isRed?/5 人.*24%/:/优先猎巫刺客/)
  assert(pickLine(g,next))
  assert(E.deploy(g));place()
  assert(!g.trickUsed)
  const report=finish(g)
  const last=report.orders.at(-1)
  const itemId=isRed?'blood-pact':'last-laugh'
  const events=report.itemEvents.filter(e=>e.phase==='battle' && e.orderId===last.id && e.id===itemId)
  if(!isRed)assert.equal(report.itemEvents.find(e=>e.phase==='battle' && e.orderId===last.id && e.id==='red-echo').effects.healed,16)
  assert.equal(g.phase,'won')
  assert.equal(events.reduce((sum,e)=>sum+(e.effects.healed || e.effects.damage || 0),0),isRed?1669:289)
})

test('换团奇袭与猎手阵点名的条件分开，单团、无射手、可点名各有提示',()=>{
  const g=E.createGame()
  for(const t of ['knight','healer','ranger']){
    E.addUnit(g,t,'ally')
    assert.match(shopFit(g,'last-laugh'),{knight:/另一战团/,healer:/另需游侠或术士/,ranger:/改变追击/}[t])
  }
})
