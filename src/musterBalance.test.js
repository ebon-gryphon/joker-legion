import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {DETACHMENTS} from './recruitment.js'
import {grantExperience,activeLessons,trainingBonus,trainingPreview,grantTraining,soldierValue} from './training.js'
import {mergePreview,mergeWarning,professionTransfer} from './forge.js'
import {activeProfessionJobs,professionJobs} from './professionFusion.js'
import {acquireBuildPassive} from './buildPassives.js'
import {unitStep} from './combatActions.js'
import {waveChange,restedSoldier} from './standingArmy.js'
import {playMuster} from '../scripts/measure-muster.mjs'

function add(g,pattern) {
  const face=DETACHMENTS[pattern].members[0]
  return E.addUnit(g,face.type,'ally',1,{identity:{...face,pattern,grade:0}})
}
function fuse(g,hero,donor) {
  const preview=mergePreview(g,hero.id,donor.id,'profession'),gold=g.gold,rng=g.rng
  assert.ok(E.forgeUnit(g,hero.id,donor.id,'profession',{skip:true}))
  assert.equal(g.gold,gold-5)
  assert.equal(g.rng,rng)
  for(const key of ['maxHp','atk','heal','trainingXp','trainingGrowth','fusionJobs','lessons'])
    assert.deepEqual(hero[key],preview[key],key)
}
test('异职融合首副职、新传承和重复副职业分别按 50%、25%、7.5% 结算，沿用主兵行动参数',()=>{
  const g=E.createGame({seed:1});g.gold=30
  const hero=add(g,'high'),pace=[hero.range,hero.period,hero.speed]
  for(const [key,tier,share] of [['pair','firstPartner',.5],['straight','newLesson',.25],['straight','knownJob',.075]]){
    const donor=add(g,key),xp=hero.trainingXp,atk=hero.atk,hp=hero.maxHp
    const value=soldierValue(donor),prev=trainingBonus(xp,1),next=trainingBonus(xp+value,1)
    const before=E.snapshotGame(g)
    assert.equal(professionTransfer(hero,donor).tier,tier)
    assert.equal(mergeWarning(g,hero.id,donor.id,'profession').share,share)
    assert.deepEqual(E.snapshotGame(g),before)
    fuse(g,hero,donor)
    assert.equal(hero.trainingXp,xp+value)
    assert.equal(hero.atk,atk+next.atk-prev.atk+Math.round(donor.atk*share))
    assert.equal(hero.maxHp,hp+next.hp-prev.hp+Math.round(donor.maxHp*share))
    assert.deepEqual([hero.range,hero.period,hero.speed],pace)
  }
  const saved=E.restoreGame(E.snapshotGame(g)).allies[0]
  assert.deepEqual(professionJobs(saved),['blade','priest','cavalry'])
  assert.deepEqual(activeProfessionJobs(saved),['blade','priest'])
  assert.deepEqual(activeLessons(saved),['cavalry'])
})

test('首个副职使用职业技，第二个副职按传承技单独出手，不再叠加完整职业技',()=>{
  const g=E.createGame({seed:3});g.gold=20
  const hero=add(g,'high')
  fuse(g,hero,add(g,'pair'));fuse(g,hero,add(g,'straight'))
  const friend=add(g,'pair')
  g.schedule=[{type:'brute',at:0}]
  assert.ok(E.beginBattle(g))
  Object.assign(hero,{x:300,y:240,atk:100,cooldown:0,attacks:0,talents:[]})
  Object.assign(friend,{x:280,y:240,hp:1})
  const enemy=g.enemies[0]
  Object.assign(enemy,{x:325,y:240,hp:10000,maxHp:10000,shield:0})
  unitStep(g,hero,1/30)
  assert.equal(enemy.hp,10000-100-65)
  assert.ok(friend.hp>1)
  hero.cooldown=0
  unitStep(g,hero,1/30)
  assert.equal(enemy.hp,10000-100-65-100)
})

test('免费集训只翻倍当次历练属性，叠加教官时经验先取整，确认、预览和存档一致',()=>{
  const g=E.createGame({seed:4})
  const hero=add(g,'pair')
  for(let i=0;i<4;i++)add(g,'high')
  acquireBuildPassive(g,'reserve-instructor')
  assert.ok(E.selectCard(g,g.hand[0].id))
  const hand=E.previewHand(g)
  assert.ok(E.deploy(g))
  const donor=g.pendingRecruit.unit,gold=g.gold,rng=g.rng
  const xp=Math.floor(soldierValue(donor)*1.5),expected=trainingBonus(xp,1)
  const before=E.snapshotGame(g),gain=trainingPreview(g,hero,xp)
  assert.deepEqual(gain,{xp,hp:expected.hp*2,atk:expected.atk*2,heal:expected.atk*2})
  assert.equal(hand.trainingXp,xp)
  assert.deepEqual(before,E.snapshotGame(g))
  const manual=E.restoreGame(before)
  for(const state of [g,manual]){
    assert.ok(E.resolveRecruit(state,donor.id,'training',hero.id))
    assert.ok(!E.resolveRecruit(state,donor.id,'training',hero.id))
    assert.equal(state.gold,gold)
    assert.equal(state.rng,rng)
    const trained=restedSoldier(state.allies[0]),old=before.allies[0]
    assert.equal(trained.trainingXp,xp)
    assert.equal(trained.atk,old.atk+gain.atk)
    assert.equal(trained.heal,old.heal+gain.heal)
    assert.equal(trained.maxHp,old.maxHp+gain.hp)
    assert.deepEqual(trained.talents,old.talents)
  }
  assert.deepEqual(E.snapshotGame(g),E.snapshotGame(manual))
  assert.deepEqual(E.restoreGame(E.snapshotGame(g)).allies,g.allies)
})

test('集训不重复转让已得属性，保留临时战令与构筑被动的边界',()=>{
  const g=E.createGame({seed:4});g.gold=25
  const hero=add(g,'high'),donor=add(g,'three')
  const raw=donor.atk
  grantTraining(g,donor,5)
  grantExperience(g,donor,3)
  assert.equal(donor.atk,raw+trainingBonus(5,1).atk+trainingBonus(8,1).atk)
  waveChange(donor,()=>{donor.atk+=80;donor.period*=.5})
  const atk=hero.atk,period=hero.period
  fuse(g,hero,donor)
  assert.equal(hero.atk,atk+Math.round(raw*.5)+trainingBonus(8,1).atk)
  assert.equal(hero.period,period)
  acquireBuildPassive(g,'fusion-code')
  const gain=trainingPreview(g,hero,10),base=hero.atk
  grantTraining(g,hero,10)
  assert.equal(hero.atk-base,gain.atk)
  assert.deepEqual(E.restoreGame(E.snapshotGame(g)).allies,g.allies)
  grantTraining(g,hero,1000)
  assert.equal(hero.trainingXp,999)
  assert.deepEqual(trainingPreview(g,hero,1),{xp:0,atk:0,hp:0,heal:0})
})

test('固定操作重放整局的波次、时间、收支、战果及 RNG 一致',()=>{
  for(const policy of ['focus','partners','spreadTraining']){
    const run=playMuster(1,'standard',policy)
    assert.deepEqual(run,playMuster(1,'standard',policy))
    if(policy==='partners'){assert.equal(run.phase,'won');assert.equal(run.spent,5+5+12+22+36)}
    if(policy==='spreadTraining')assert.equal(run.spent,0)
  }
})

test('牧师在第三职业只按祈愈术回复，不把无用治疗力列作融合或集训收益',()=>{
  const game=E.createGame({seed:2});game.gold=20
  const hero=add(game,'high')
  fuse(game,hero,add(game,'three'))
  fuse(game,hero,add(game,'pair'))
  assert.deepEqual(activeLessons(hero),['priest'])
  assert.equal(hero.heal,0)
  assert.equal(trainingPreview(game,hero,8).heal,0)
  grantTraining(game,hero,8)
  assert.equal(hero.heal,0)
  const ally=add(game,'high')
  game.schedule=[{type:'brute',at:0}]
  assert.ok(E.beginBattle(game))
  Object.assign(hero,{x:300,y:240,atk:100,cooldown:0,attacks:2,talents:[]})
  Object.assign(ally,{x:280,y:240,hp:1})
  Object.assign(game.enemies[0],{x:325,y:240,hp:10000,maxHp:10000})
  unitStep(game,hero,1/30)
  assert.equal(ally.hp,1+6+15)
})

test('同职传授带来的旧传承不能再次按新职业计价，但无副职时仍能升级为首副职',()=>{
  for(const armed of [true,false]){
    const game=E.createGame({seed:2});game.gold=25
    const a=add(game,'high'),b=add(game,'high')
    if(armed)fuse(game,a,add(game,'three'))
    fuse(game,b,add(game,'pair'))
    assert.ok(E.drill(game,b.id,a.id,{skip:true}))
    assert.deepEqual(activeLessons(a),['priest'])
    const newPriest=add(game,'pair')
    assert.equal(professionTransfer(a,newPriest).tier,armed?'knownJob':'firstPartner')
    fuse(game,a,newPriest)
    assert.deepEqual(activeLessons(a),armed?['priest']:[])
    assert.deepEqual(activeProfessionJobs(a),['blade',armed?'archer':'priest'])
  }
})
