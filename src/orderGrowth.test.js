import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import {tacticsCheckpoint} from '../scripts/measure-tactics.mjs'
import {growthCompare} from './growthCompare.js'
import {growthOption} from './handRoutes.js'
import {orderGrowth,trainingPreview} from './training.js'
import {materialShare} from './forge.js'
import {restedSoldier} from './standingArmy.js'

const checkpoint=tacticsCheckpoint(4,'veteran','spreadTraining',4,0)
const trainee='ally-213'
function selectPair(){
  const g=E.restoreGame(checkpoint)
  for(const face of ['♥8','♠8'])assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
  return g
}

test('同一手对子改派只改变受令者与培养方向，不透支揭晓或下一次随机',()=>{
  const g=selectPair()
  const before=E.snapshotGame(g)
  for(const [type,share,hp] of [['knight',.4,51],['healer',.8,102]]){
    assert(E.setOrderTarget(g,type))
    const plan=E.previewHand(g)
    assert.equal(plan.score.total,52)
    assert.equal(plan.grade,1)
    assert.equal(plan.trainingXp,3)
    const choice=growthOption(g,plan)
    assert.equal(choice.unitId,trainee)
    assert.equal(choice.share,share)
    assert.equal(trainingPreview(g,g.allies.find(u=>u.id===trainee),plan.trainingXp,plan).hp,hp)
    assert.deepEqual(E.snapshotGame(g),{...before,orderTarget:type})
  }
})

for(const type of ['knight','healer'])for(const action of ['training','quick-fusion']){
  test('险境第四波 · '+type+' · '+action+' · 安置、战斗、读档与精确预览一致',()=>{
    const g=selectPair()
    assert(E.setOrderTarget(g,type))
    assert(E.deploy(g))
    const save=E.snapshotGame(g)
    const selected=type==='healer',star=action==='quick-fusion'
    const {unit}=g.pendingRecruit
    assert.equal(unit.grade,2)
    const offer=growthCompare(g,trainee)
    assert.deepEqual(offer.training,selected?{xp:4,hp:118,atk:20,heal:20}:{xp:4,hp:59,atk:10,heal:10})
    assert.deepEqual(offer.fusion,selected?{xp:4,hp:297,atk:33,heal:83}:{xp:4,hp:178,atk:22,heal:46})
    assert.deepEqual(E.snapshotGame(g),save)
    const resumed=E.restoreGame(save)
    for(const trial of [g,resumed]){
      const member=()=>restedSoldier(trial.allies.find(u=>u.id===trainee))
      const before=member()
      assert(E.resolveRecruit(trial,unit.id,action,trainee))
      const after=member()
      assert.equal(after.level,before.level+Number(star))
      assert.deepEqual(after.talents,before.talents)
      assert.deepEqual({hp:after.maxHp-before.maxHp,atk:after.atk-before.atk,
        heal:after.heal-before.heal,xp:after.trainingXp-before.trainingXp},star?offer.fusion:offer.training)
      const result=E.snapshotGame(trial)
      assert.equal(trial.gold,save.gold)
      assert(!E.resolveRecruit(trial,unit.id,action,trainee))
      assert.deepEqual(E.snapshotGame(trial),result)
      assert(E.beginBattle(trial))
      while(trial.phase==='battle')E.tick(trial,.25)
    }
    assert.deepEqual(E.snapshotGame(g),E.snapshotGame(resumed))
  })
}

test('险境培养只看满编本手，标准、前三波、战后收编、老兵工坊及品质融合照旧',()=>{
  const g=selectPair()
  assert(E.setOrderTarget(g,'knight'))
  assert(E.deploy(g))
  const u=g.allies.find(u=>u.id===trainee)
  const donor=g.pendingRecruit.unit
  for(const game of [{...g,difficulty:'standard'},{...g,wave:3},{...g,pendingRecruit:null},
    {...g,pendingRecruit:{source:'enlist',unit:donor}}]){
    assert.equal(orderGrowth(game,u).factor,2)
    assert.equal(materialShare(game,u,donor,'promote'),.8)
  }
  assert.equal(materialShare(g,u,{...donor,id:'workshop'},'promote'),.8)
  assert.equal(materialShare(g,u,donor,'ascend'),.5)
  assert.equal(orderGrowth(g,u).factor,1)
  assert.equal(materialShare(g,u,donor,'promote'),.4)
})

test('替嗓主副队均算受令，满编挂起与恢复后不丢失副队，不多算第三队',()=>{
  const g=E.createGame({seed:4,difficulty:'veteran',doctrine:'voice'})
  while(g.wave<4){
    for(let n=0;n<3;n++){
      for(const id of E.recommendHand(g))assert(E.selectCard(g,id))
      assert(E.deploy(g))
      if(g.pendingRecruit)assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',g.allies[n].id))
    }
    assert(E.beginBattle(g))
    while(g.phase==='battle')E.tick(g,.25)
    const reward=g.rewards[0],key=reward.payload?.handKey
    assert(E.chooseReward(g,reward.id,({high:'hold',pair:'rescue',three:'snipe'})[key]))
    assert(E.nextWave(g))
  }
  assert(E.selectCard(g,g.hand[0].id))
  const types=[...new Set(g.allies.map(u=>u.type))]
  assert(types.length>=3)
  assert(E.setOrderTarget(g,types[0]))
  assert(E.useTrick(g,types[1]))
  const trial=E.restoreGame(E.snapshotGame(g))
  for(const [i,type] of types.entries()){
    const u=trial.allies.find(u=>u.type===type)
    assert.equal(orderGrowth(trial,u).factor,i<2?2:1)
    assert.equal(orderGrowth(trial,u).share,i<2 ? .8 : .4)
  }
  const second=trial.allies.find(u=>u.type===types[1])
  const before=restedSoldier(second)
  const expected=growthCompare(trial,second.id).training
  assert(E.resolveRecruit(trial,trial.pendingRecruit.unit.id,'training',second.id))
  assert.equal(restedSoldier(second).maxHp-before.maxHp,expected.hp)
})
