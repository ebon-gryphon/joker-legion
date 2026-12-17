import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame, addUnit, snapshotGame, restoreGame, deploy, resolveRecruit, forgeUnit, pendingMerge, forgetTalent} from './engine.js'
import {mergePreview} from './forge.js'
import {recruitLook} from './recruitment.js'
import {inheritancePlan} from './talents.js'

const skill=(id,level=1)=>({id,level})
const steady=skill('all-steady'), tempo=skill('all-tempo'), foreign=skill('blade-surge')
const growth=u=>[u.level,u.grade,u.trainingXp,u.trainingGrowth,u.atk,u.heal,u.maxHp]

function fixture(pending,leaderSkills,donorSkills) {
  const game=createGame({seed:4})
  const add=(type,pattern,grade)=>addUnit(game,type,'ally',1,{identity:{...recruitLook(pattern).design,pattern,grade}})
  const leader=add('healer','pair',0)
  let donor
  if(pending){
    for(let i=0;i<4;i++)add('knight','high',0)
    game.jokers.push({id:'score-chalk',quantity:100,triggers:0})
    game.selected=[game.hand[0].id]
    assert.ok(deploy(game))
    donor=game.pendingRecruit.unit
  } else donor=add('knight','high',2)
  // Exact talent combinations isolate the two decision paths. The normal engine
  // still computes the cost, experience, stat growth and final hand order.
  assert.ok(donor.grade>=2)
  leader.talents=structuredClone(leaderSkills)
  donor.talents=structuredClone(donorSkills)
  assert.ok(restoreGame(snapshotGame(game)))
  return {game,leader,donor}
}
for(const pending of [false,true]){
  const entry=pending?'满编安置':'军团工坊'
  const apply=(game,leader,donor,choice)=>pending?resolveRecruit(game,donor.id,'fusion',leader.id,choice):forgeUnit(game,leader.id,donor.id,'profession',choice)
  for(const [name,initial,material,choice,expected] of [
    ['无特技材料直接融合',[steady],[],{},[steady]],
    ['主动放弃多项材料特技',[steady],[tempo,foreign],{skip:true},[steady]],
    ['空槽仅接收一项',[],[tempo,steady,foreign],{id:tempo.id},[tempo]],
    ['满槽同技升级',[steady],[steady,tempo],{id:steady.id},[skill(steady.id,2)]],
    ['满槽指定遗忘后继承',[skill(steady.id,2)],[tempo,foreign],{id:tempo.id,replace:steady.id,confirmLevel:2},[tempo]],
  ])test(entry+' · '+name+'，经验属性等同放弃继承且只结算一次',()=>{
    const {game,leader,donor}=fixture(pending,initial,material)
    const before=snapshotGame(game)
    const preview=pending?pendingMerge(game,leader.id).result:mergePreview(game,leader.id,donor.id,'profession')
    assert.ok(inheritancePlan(leader,donor,choice,preview.grade ?? leader.grade).ok)
    assert.deepEqual(snapshotGame(game),before,'选择、预览、取消都只读')
    const control=restoreGame(before)
    assert.ok(apply(control,control.allies[0],donor,{skip:true}))
    assert.ok(apply(game,leader,donor,choice))
    assert.deepEqual(leader.talents,expected)
    assert.equal(leader.trainingXp,preview.trainingXp)
    assert.ok(leader.trainingXp>before.allies[0].trainingXp)
    assert.deepEqual(growth(leader),growth(control.allies[0]))
    assert.equal(game.gold,control.gold);assert.equal(game.rng,control.rng)
    const after=snapshotGame(game)
    assert.equal(apply(game,leader,donor,choice),false)
    assert.deepEqual(snapshotGame(game),after)
    assert.deepEqual(restoreGame(after).allies[0].talents,expected)
  })
  test(entry+' · 职业不符、未选替换、高等级未确认和同技满级均原子拒绝',()=>{
    const {game,leader,donor}=fixture(pending,[skill(steady.id,3)],[tempo,steady,foreign])
    for(const [choice,reason] of [
      [{id:foreign.id,replace:steady.id,confirmLevel:3},'职业体系不符'],
      [{id:tempo.id},'请选择被替换的特技'],
      [{id:tempo.id,replace:steady.id},'请确认遗忘高等级特技'],
      [{id:steady.id},'已达 Lv.3'],
    ]){
      const before=snapshotGame(game)
      assert.equal(inheritancePlan(leader,donor,choice).reason,reason)
      assert.equal(apply(game,leader,donor,choice),false)
      assert.deepEqual(snapshotGame(game),before)
    }
  })
}
test('士兵详情确认遗忘后，读档和下一次融合预览使用同一空槽',()=>{
  const {game,leader,donor}=fixture(false,[skill(steady.id,2)],[tempo])
  const previous=growth(leader)
  assert.equal(forgetTalent(game,leader.id,steady.id,1),false)
  assert.ok(forgetTalent(game,leader.id,steady.id,2))
  const restored=restoreGame(snapshotGame(game))
  assert.deepEqual(restored.allies[0].talents,[])
  assert.deepEqual(growth(restored.allies[0]),previous)
  assert.equal(inheritancePlan(restored.allies[0],donor,{id:tempo.id}).reason,'填入空槽')
})
