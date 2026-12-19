import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame, addUnit} from './engine.js'
import {unitStep} from './combatActions.js'
import {damageUnit, settleDeaths} from './combatHealth.js'
import {beginBranchOrder, finishBranchOrder} from './orderBranchCombat.js'
import {RUSH_RADIUS} from './rushCombat.js'

function field() {
  const game = createGame({seed:4})
  game.phase = 'battle'
  game.jokers = []
  return game
}
function ally(game, type='knight') {
  return Object.assign(addUnit(game,type,'ally'), {
    x:200,y:230,hp:100,maxHp:100,atk:20,heal:20,range:100,
    jobId:type==='healer'?'priest':'shield',talents:[],
  })
}
function foe(game, x=220, type='raider') {
  return Object.assign(addUnit(game,type,'enemy'),{x,y:230,hp:1000,maxHp:1000})
}
function rush(game, strikes=2, factor=1) {
  const members = game.allies.map(({id,name})=>({id,name,used:0,damage:0,absorbed:0}))
  game.tacticsReport.finale = {id:'rush',strikes,factor,healing:.5,members}
  return members
}
function act(game, unit) {
  unit.cooldown = 0
  unitStep(game,unit,1/30)
}

test('快攻只按开战时每人前几次普攻计算，四舍五入，不复制职业首击，不取随机数',()=>{
  for (const strikes of [2,3,4]) {
    const game=field(), first=ally(game), second=ally(game), target=foe(game)
    Object.assign(first,{jobId:'cavalry',atk:21})
    const [a,b]=rush(game,strikes,.5)
    const later=ally(game), rng=game.rng
    for (let i=0;i<=strikes;i++) act(game,first)
    act(game,second)
    act(game,later)
    assert.deepEqual([a.used,a.damage,b.used,b.damage],[strikes,11*strikes,1,10])
    const total=21*(3+strikes)+11*strikes+20+10+20
    assert.equal(target.hp,1000-total)
    assert.equal(game.waveReport.knight.damage,total)
    assert.equal(game.stats.damage,total)
    assert.equal(game.rng,rng)
  }
})

test('快攻经过护旗和敌盾，击杀只计一次，补击不再触发普攻击杀特技',()=>{
  const game=field(), unit=ally(game), target=foe(game)
  foe(game,300,'banner')
  Object.assign(unit,{jobId:'blade',hp:40,talents:[{id:'blade-leech',level:1}]})
  Object.assign(target,{shield:20,hp:6})
  const [row]=rush(game)
  act(game,unit)
  settleDeaths(game)
  assert.deepEqual([row.used,row.damage,row.absorbed],[1,6,5])
  assert.deepEqual([target.hp,target.shield,unit.hp],[0,0,40])
  const credit=game.combatLedger.units.find(r=>r.unitId===unit.id)
  assert.deepEqual([credit.damage,credit.kills,game.stats.kills,game.waveReport.knight.damage],[6,1,1,6])
  assert.equal(game.combatLedger.enemyEvents.filter(r=>r.kind==='guard').length,2)
  assert.equal(game.combatLedger.talentEvents?.length || 0,0)
})

test('原目标死亡才转击，按战场距离择近，90 含边界，无目标也用掉本次机会',()=>{
  assert.equal(RUSH_RADIUS,90)
  for (const gap of [60,90,91]) {
    const game=field(), unit=ally(game), target=foe(game)
    target.hp=10
    const farther=foe(game,target.x+gap+1), nearer=foe(game,target.x+gap)
    const [row]=rush(game)
    act(game,unit)
    const extra=gap<=90?20:0
    assert.deepEqual([row.used,row.damage,row.absorbed],[1,extra,0])
    assert.deepEqual([target.hp,farther.hp,nearer.hp],[0,1000,1000-extra])
    nearer.x=230
    act(game,unit)
    act(game,unit)
    assert.equal(row.used,2)
    assert.equal(nearer.hp,1000-extra-60)
    assert.equal(farther.hp,1000)
  }
})

test('镜附跟打和回响不消耗额外次数，不把镜像伤害计入快攻或士兵',()=>{
  const game=field(), unit=ally(game), echo=ally(game), target=foe(game)
  unit.mirrorUntil=5
  echo.echoUntil=5
  const [row,copy]=rush(game)
  act(game,unit)
  act(game,echo)
  assert.deepEqual([row.used,row.damage,copy.used,copy.damage],[1,20,0,0])
  assert.equal(target.hp,920)
  assert.equal(game.combatLedger.units.find(r=>r.unitId===unit.id).damage,40)
  assert.equal(game.combatLedger.systems.find(r=>r.id==='mirror').damage,20)
})

test('快攻治疗代价与散兵阵叠用，普疗、镜附与副职随击均生效，救护令照常结算',()=>{
  const game=field(), priest=ally(game,'healer'), unit=ally(game), target=foe(game)
  game.formation='spread'
  priest.mirrorUntil=5
  unit.hp=20
  unit.fusionJobs=['shield','priest']
  const [healer,warrior]=rush(game)
  act(game,priest)
  assert.equal(unit.hp,36)
  assert.equal(game.waveReport.healer.healed,8)
  assert.equal(game.combatLedger.systems.find(r=>r.id==='mirror').healed,8)
  assert.deepEqual([healer.used,target.hp],[0,1000])
  act(game,unit)
  assert.deepEqual([unit.hp,game.waveReport.knight.healed,warrior.used],[44,8,1])
  const rescue=beginBranchOrder(game,{key:'pair',branch:{id:'rescue',level:2,value:18}})
  finishBranchOrder(game,rescue)
  damageUnit(game,unit,4,0,target)
  assert.deepEqual([rescue.patient,rescue.healed,unit.hp],[unit.id,18,58])
  unit.hp=unit.maxHp
  act(game,priest)
  assert.deepEqual([healer.used,healer.damage],[1,20])
})

test('未选择快攻时，原普攻与散兵阵治疗量不变',()=>{
  for (const finale of [undefined,{id:'other',healing:.5}]) {
    const game=field(), priest=ally(game,'healer'), unit=ally(game), target=foe(game)
    game.formation='spread'
    game.tacticsReport.finale=finale
    unit.hp=10
    act(game,priest)
    act(game,unit)
    assert.deepEqual([unit.hp,target.hp],[26,980])
  }
})
