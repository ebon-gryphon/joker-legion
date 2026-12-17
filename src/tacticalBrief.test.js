import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reactive} from 'vue'
import * as E from './engine.js'
import {formationMatch, orderCue, placementImpact, bellStatus} from './tacticalBrief.js'
import {compareFormations, tacticsCheckpoint} from '../scripts/measure-tactics.mjs'
import {BELL_WINDUP} from './tactics.js'

test('军议按实战主战团统计，副职牧师计入普通治疗代价，阵亡、镜像与首领不充当后排目标',()=>{
  const army=[
    {type:'knight',hp:40,jobId:'blade',fusionJobs:['archer']},
    {type:'knight',hp:30,jobId:'blade',fusionJobs:['priest']},
    {type:'mage',hp:0},{type:'ranger',hp:1,dead:true},{type:'healer',hp:8,echoUntil:40},
  ]
  const info=formationMatch(army,[{type:'finalBoss'},{type:'banner'},{type:'brute'}])
  assert.match(info.guard.text,/2 名铁卫/)
  assert.equal(info.hunt.active,false)
  assert.match(info.hunt.text,/缺游侠/)
  assert.match(info.spread.text,/2 名敌军.*1 人常规治疗/)
  const archers=[{type:'ranger',hp:50},{type:'mage',hp:50}]
  assert.equal(formationMatch(archers,[{type:'boss'}]).hunt.active,false)
  const rear=formationMatch(archers,[{type:'hunter'},{type:'banner'},{type:'cantor'}])
  assert.match(rear.hunt.text,/2 人可追击.*后排 2 人/)
  assert.equal(rear.spread.active,false)
})

test('止钟只根据已签发的命令和当前能打出的牌提示，预览不预支打断',()=>{
  const g=E.restoreGame(tacticsCheckpoint(11,'standard','training',7,0))
  assert.match(bellStatus(g),/对子/)
  assert(E.selectCard(g,g.hand.find(c=>c.rank==='2').id))
  assert.match(bellStatus(g,E.previewHand(g)),/对子/)
  for(const c of g.hand.filter(c=>c.rank==='2' && !g.selected.includes(c.id)))assert(E.selectCard(g,c.id))
  const before=E.snapshotGame(g)
  const p=E.previewHand(g)
  assert.equal(bellStatus(g,p),'打出可止钟')
  assert.notEqual(bellStatus(g,{...p,canDeploy:false}),'打出可止钟')
  assert.equal(orderCue(g,p).type,'hunter')
  formationMatch(g.allies,g.schedule)
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.deploy(g))
  assert.equal(orderCue(g,p),null)
  assert.equal(bellStatus(g),'已备止钟')
  assert.equal(g.tacticsReport.interrupts,0)
})

test('满编安置预警以实际替换后的阵容为准，替换最后一个游侠会同时失去受令者与猎手阵加成',()=>{
  const g=E.restoreGame(tacticsCheckpoint(2,'veteran','focus',10,0))
  for(const c of g.hand.filter(c=>c.rank==='Q'))assert(E.selectCard(g,c.id))
  assert(E.setOrderTarget(g,'ranger'))
  assert(E.deploy(g))
  const ranger=g.allies.find(u=>u.type==='ranger')
  const before=E.snapshotGame(g)
  for(const action of ['fusion','training'])assert.equal(placementImpact(g,action,ranger),null)
  assert.equal(placementImpact(g,'replace'),null)
  const impact=placementImpact(g,'replace',ranger)
  assert(impact.warning)
  assert.match(impact.text,/游侠无人受令.*猎手阵无人受益/)
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'replace',ranger.id))
  assert.equal(formationMatch(g.allies,g.schedule).hunt.active,false)
  assert.match(g.lastDeploy.squad,/游侠 ×0/)
})

test('手牌预览只计将直接入阵的新兵，满编保留原战团，不虚构第六人',()=>{
  const g={phase:'ready',schedule:[{type:'hunter'}],allies:[{id:1,hp:50,type:'knight'}]}
  const recruit={type:'healer'}
  const plan={canDeploy:true,bonus:{shield:27},target:'knight',targetCount:1,recruits:[recruit]}
  assert.match(orderCue(g,plan).text,/追击牧师/)
  assert.match(orderCue(g,{...plan,recruits:[],reserve:[recruit]}).text,/追击铁卫/)
  assert.match(orderCue(g,{...plan,canDeploy:false}).text,/追击铁卫/)
  const pending={...g,schedule:[{type:'banner'}],pendingRecruit:{unit:{type:'mage'}}}
  assert.match(placementImpact(pending,'fusion').text,/替换上阵.*猎手阵/)
  assert.match(placementImpact(pending,'replace',g.allies[0]).text,/护卫阵无人受益.*猎手阵可用/)
})

function shieldAndFight(save,role,vue,trainee=0){
  const g=vue?reactive(E.restoreGame(save)):E.restoreGame(save)
  const rank=g.wave===7?'2':'Q'
  for(const c of g.hand.filter(c=>c.rank===rank))assert(E.selectCard(g,c.id))
  const initial=E.previewHand(g)
  assert(E.setOrderTarget(g,role))
  const preview=E.previewHand(g)
  assert.deepEqual(preview.score,initial.score)
  assert.equal(preview.cost,initial.cost)
  assert.equal(preview.profession,initial.profession)
  assert.equal(g.rng,save.rng)
  assert(E.deploy(g))
  const recipient=g.allies[trainee]
  assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',recipient.id))
  // Both runs train the same soldier. Iron Banner gives that recipient its
  // own shield even when the regiment order is sent somewhere else.
  assert.equal(preview.bonus.shield,g.wave===7?27:28)
  const banner=g.combatLedger.itemEvents.find(item=>item.id==='iron-banner')
  assert.equal(banner.effects.shield,24)
  for(const u of g.allies){
    const orderShield=u.type===role?preview.bonus.shield:0
    const itemShield=u.id===recipient.id?banner.effects.shield:0
    assert.equal(u.shield,save.allies.find(old=>old.id===u.id).shield+orderShield+itemShield)
  }
  assert(E.beginBattle(g))
  const bells=g.enemies.filter(u=>u.type==='bellkeeper')
  assert.equal(bells.length,g.wave===7?1:3)
  assert.deepEqual(bells.map(u=>u.bellTimer),bells.map((_,i)=>BELL_WINDUP+(i?4:0)))
  while(g.phase==='battle')E.tick(g,vue ? .1 : .25)
  return E.snapshotGame(g)
}

test('同一真实对子给不同战团列盾有取舍，Vue 启动单钟和多钟的时序、战报、最终快照与离线一致',()=>{
  for(const args of [[11,'standard','training',7],[2,'veteran','focus',10]]){
    const before=tacticsCheckpoint(...args,0)
    const outcomes={}
    for(const role of ['knight','healer']){
      const end=shieldAndFight(before,role,false)
      assert.deepEqual(shieldAndFight(before,role,true),end)
      outcomes[role]=end
    }
    const {knight,healer}=outcomes
    if(before.wave===7){
      assert.equal(knight.phase,'shop')
      assert.equal(healer.phase,'lost')
    }else{
      assert.equal(knight.phase,'shop')
      assert.equal(healer.phase,'shop')
      // The first soldier is a ranger. Neither of these orders doubles its drill.
      assert.equal(healer.lastCombatReport.totals.deaths,4)
      assert.equal(knight.lastCombatReport.totals.deaths,4)
      assert.ok(healer.lastCombatReport.totals.healed > knight.lastCombatReport.totals.healed)
      const priest=before.allies.findIndex(u=>u.type==='healer')
      const trained=shieldAndFight(before,'healer',false,priest)
      const diverted=shieldAndFight(before,'knight',false,priest)
      assert.deepEqual(trained,shieldAndFight(before,'healer',true,priest))
      assert.deepEqual(diverted,shieldAndFight(before,'knight',true,priest))
      assert.deepEqual([trained.phase,diverted.phase],['shop','shop'])
      assert.equal(trained.lastCombatReport.totals.deaths,3)
      assert.equal(diverted.lastCombatReport.totals.deaths,4)
      assert.ok(trained.lastCombatReport.totals.healed>diverted.lastCombatReport.totals.healed)
    }
  }
})

test('从同一备战点只变阵型，护卫守终幕、散兵抗轰击、猎手制止鸣钟均有实际案例',()=>{
  const trials=(seed,wave,difficulty='standard')=>compareFormations(tacticsCheckpoint(seed,difficulty,'spreadTraining',wave))
  const king=trials(4,6,'veteran')
  assert.deepEqual([king.guard.phase,king.hunt.phase,king.spread.phase],['lost','lost','shop'])
  assert.equal(king.spread.life,8)
  const prior=trials(12,12)
  assert.deepEqual([prior.guard.phase,prior.hunt.phase,prior.spread.phase],['lost','lost','lost'])
  const queen=trials(113,12)
  assert.deepEqual([queen.guard.phase,queen.hunt.phase,queen.spread.phase],['won','lost','lost'])
  assert.equal(queen.guard.life,12)
  const bell=trials(5,5)
  assert.deepEqual([bell.guard.tolls,bell.hunt.tolls,bell.spread.tolls],[1,0,1])
  assert.ok(bell.hunt.bounty>bell.guard.bounty && bell.hunt.seconds<bell.guard.seconds)
})
