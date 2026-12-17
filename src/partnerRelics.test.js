import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import { damageUnit } from './combatHealth.js'
import { itemEventGroups } from './reportTelemetry.js'
import { acquireBuildPassive } from './buildPassives.js'

const banner = row => row.id==='iron-banner'
const third = row => row.id==='third-act'
const battleHeals = game => game.combatLedger.itemEvents.filter(e=>banner(e) && e.phase==='battle')
const reload = g => E.restoreGame(E.snapshotGame(g))

function select(g, ...faces) {
  for (const face of faces) assert(E.selectCard(g,g.hand.find(c=>c.suit+c.rank===face).id))
}

function playGuard() {
  const game = E.createGame({seed:1})
  select(game,'♠2')
  assert(E.deploy(game))
  return game
}

function turnIntoNines(g) {
  const card = g.hand.find(c=>c.suit+c.rank==='♣8')
  assert(E.useTrick(g,card.id,1))
  select(g,'♣8','♦9')
}

function complete(g) {
  while (g.phase==='battle') E.tick(g,.1)
  assert.equal(g.phase,'shop')
  return E.snapshotGame(g)
}

test('鬼手以真实起手改出对子，旗手沿用授盾，战时只救当手满血铁卫一次，出战前后续档结果一致',()=>{
  const g=playGuard(), guard=g.allies[0]
  turnIntoNines(g)
  const before=E.snapshotGame(g)
  const p=E.previewHand(g)
  assert.match(p.scoreTrace.items.find(banner).reason,/改点牌参与计分.*18/)
  assert.deepEqual(E.snapshotGame(g),before)
  assert(E.deploy(g))
  const issued=g.lastDeploy.scoreTrace.items.find(banner).actual
  assert.deepEqual(issued.effects,{shield:24,healed:0,targets:1})
  assert.deepEqual(issued.queuedTargetIds,[guard.id])
  assert.equal(g.healedCharge,0)
  assert.equal(g.allies[1].shield,24)
  const ready=reload(g)
  assert(E.beginBattle(g) && E.beginBattle(ready))
  const start=reload(g)
  while (g.phase==='battle' && !battleHeals(g).length) E.tick(g,.1)
  assert.equal(g.phase,'battle')
  const event=battleHeals(g)[0], resumed=reload(g)
  assert.deepEqual(event.targetIds,[guard.id])
  assert.equal(event.orderId,g.lastDeploy.id)
  assert.ok(event.at>0 && Math.abs(event.effects.healed-2.4)<1e-8)
  const final=complete(g)
  for(const state of [ready,start,resumed]) assert.deepEqual(complete(state),final)
  const report=E.restoreGame(final).lastCombatReport
  assert.equal(report.itemEvents.filter(e=>banner(e)&&e.phase==='battle').length,1)
  const summary=itemEventGroups(report).find(banner)
  assert.deepEqual([summary.triggers,summary.effective,summary.effects.healed],[1,1,event.effects.healed])
  assert.equal(report.systems.find(banner).healed,event.effects.healed)
  assert.equal(g.jokers.find(banner).triggers,1)
})

test('鬼手未改点或改点牌未参与计分时保持原授盾和即时治疗，其他职业不获得留存治疗',()=>{
  for (const trick of [false,true]) {
    const g=playGuard()
    if (trick) assert(E.useTrick(g,g.hand.find(c=>c.suit+c.rank==='♣8').id,1))
    select(g,'♣2','♥2',...(trick?['♣8']:[]))
    assert(E.deploy(g))
    const item=g.lastDeploy.scoreTrace.items.find(banner).actual
    assert.deepEqual(item.effects,{shield:24,healed:0,targets:1})
    assert.equal(item.queuedTargetIds,undefined)
    assert(E.beginBattle(g))
    damageUnit(g,g.allies[0],g.allies[0].shield+25)
    assert.equal(battleHeals(g).length,0)
  }
  const g=E.createGame({seed:1,doctrine:'arcane'})
  g.jokers.push({...E.JOKERS.find(banner),quantity:1,triggers:0,flash:0})
  E.addUnit(g,'knight','ally').hp-=11
  E.addUnit(g,'knight','ally')
  select(g,'♠2','♣2')
  assert(E.deploy(g))
  const item=g.lastDeploy.scoreTrace.items.find(banner).actual
  assert.deepEqual(item.effects,{shield:24,healed:11,targets:2})
  assert.equal(item.queuedTargetIds,undefined)
})

test('铁壁留存不转给后来的铁卫、候补或镜像，破盾、致命伤与红心已补满的伤口不消耗',()=>{
  const g=playGuard(), guard=g.allies[0]
  g.jokers.push({...E.JOKERS.find(row=>row.id==='red-echo'),quantity:1,triggers:0,flash:0})
  const fallen=E.addUnit(g,'knight','ally')
  turnIntoNines(g)
  assert(E.deploy(g))
  const source=g.lastDeploy.id
  select(g,'♥2','♣2')
  assert(E.deploy(g))
  const late=E.addUnit(g,'knight','ally')
  assert(E.beginBattle(g))
  damageUnit(g,guard,guard.shield)
  damageUnit(g,guard,8)
  assert.equal(guard.hp,guard.maxHp)
  const echo={...guard,echoUntil:6}, reserve={...guard}
  g.allies.push(echo)
  g.reserves.push(reserve)
  for(const unit of [echo,reserve,late]) damageUnit(g,unit,30)
  damageUnit(g,fallen,fallen.shield+fallen.maxHp+100)
  assert.equal(battleHeals(g).length,0)
  damageUnit(g,guard,25)
  damageUnit(g,guard,25)
  assert.deepEqual(battleHeals(g).map(e=>[e.orderId,e.effects.healed]),[[source,18]])
  assert.equal(g.combatLedger.itemEvents.find(e=>e.id==='red-echo'&&e.phase==='battle').effects.healed,8)
})

test('铁壁按铁卫分别留存，救护先判断受伤生命，一手多名铁卫仍只计算一次触发',()=>{
  const g=playGuard(), a=g.allies[0]
  g.handLevels.pair=2
  g.handBranches.pair='rescue'
  const b=E.addUnit(g,'knight','ally')
  turnIntoNines(g)
  assert(E.deploy(g))
  assert(E.beginBattle(g))
  const damage=Math.ceil(a.maxHp/2)+1
  damageUnit(g,a,a.shield+damage)
  const rescue=g.combatLedger.bookEvents.find(e=>e.id==='rescue')
  assert.equal(rescue.injury.hp,a.maxHp-damage)
  assert.equal(rescue.healed,18)
  assert.equal(a.hp,rescue.injury.hp+18+18)
  damageUnit(g,b,b.shield+30)
  damageUnit(g,a,30)
  damageUnit(g,b,30)
  assert.deepEqual(battleHeals(g).map(e=>e.targetIds),[[a.id],[b.id]])
  const summary=itemEventGroups(g.combatLedger).find(banner)
  assert.deepEqual([summary.triggers,summary.effective,summary.effects.healed],[1,1,36])
})

test('满血铁卫未兑现的治疗在波末清除，下一波同一士兵受伤不再触发',()=>{
  const g=playGuard(), guard=g.allies[0]
  turnIntoNines(g)
  assert(E.deploy(g))
  guard.shield=5000
  assert(E.beginBattle(g))
  complete(g)
  assert.equal(battleHeals(g).length,0)
  const reward=g.rewards[0]
  assert(E.chooseReward(g,reward.id,({high:'hold',pair:'rescue',three:'snipe'})[reward.payload?.handKey]))
  assert(E.nextWave(g))
  assert(E.beginBattle(g))
  const same=g.allies.find(u=>u.id===guard.id)
  damageUnit(g,same,same.shield+30)
  assert.equal(battleHeals(g).length,0)
  assert.equal(same.hp,same.maxHp-30)
})

test('满编安置存档保留改点牌来源，结算后缺失或损坏的旧数据不凭空补发',()=>{
  const g=playGuard()
  for(let i=0;i<4;i++) E.addUnit(g,'knight','ally')
  turnIntoNines(g)
  assert(E.deploy(g))
  assert.equal(g.palmedCard,null)
  assert.ok(g.pendingRecruit.preview.bannerCardId)
  const saved=reload(g)
  for(const state of [g,saved]) {
    assert(E.resolveRecruit(state,state.pendingRecruit.unit.id,'training',state.allies[0].id))
    assert.deepEqual(state.lastDeploy.scoreTrace.items.find(banner).actual.queuedTargetIds,state.allies.map(u=>u.id))
  }
  assert.deepEqual(E.snapshotGame(saved),E.snapshotGame(g))
  const invalid=E.snapshotGame(g)
  invalid.combatLedger.itemEvents.find(e=>banner(e)&&e.triggered).queuedTargetIds='bad'
  const recovered=E.restoreGame(invalid)
  assert.deepEqual(recovered.combatLedger.orders,saved.combatLedger.orders)
  assert.equal(recovered.combatLedger.itemEvents.find(e=>banner(e)&&e.triggered).queuedTargetIds,undefined)
  assert(E.beginBattle(recovered))
  damageUnit(recovered,recovered.allies[0],recovered.allies[0].shield+25)
  assert.equal(battleHeals(recovered).length,0)
  const legacy=E.snapshotGame(g)
  delete legacy.combatLedger.itemEvents.find(e=>banner(e)&&e.triggered).queuedTargetIds
  const old=E.restoreGame(legacy)
  assert(E.beginBattle(old))
  damageUnit(old,old.allies[0],old.allies[0].shield+25)
  assert.equal(battleHeals(old).length,0)
})

test('双面第十五手的二星材料令牧师升三星，第三幕与融合实得经验分开记账',()=>{
  const g=E.createGame({seed:37,doctrine:'arcane'})
  let n=0
  for(let wave=1;wave<=5;wave++) {
    for(let i=0;i<3;i++) {
      for (const id of E.recommendHand(g)) assert(E.selectCard(g,id))
      assert(E.deploy(g))
      if (!g.pendingRecruit) continue
      const {unit}=g.pendingRecruit
      const best=g.allies.filter(u=>u.jobId===unit.jobId && u.level===unit.level && u.level<3)
        .sort((a,b)=>(a.trainingXp||0)-(b.trainingXp||0))[0]
      const target=best || g.allies[n%g.allies.length]
      n++
      const action=best && E.pendingMerge(g,target.id)?.kind==='promote'?'quick-fusion':'training'
      const before=[target.level,target.trainingXp]
      assert(E.resolveRecruit(g,unit.id,action,target.id))
      if(g.stats.deploys===15) {
        assert.deepEqual([action,target.jobId,unit.level,...before,target.level,target.trainingXp],
          ['quick-fusion','priest',2,2,20,3,27])
        assert.equal(g.combatLedger.orders.at(-1).recruitment.xpGain,7)
        assert.match(g.lastDeploy.scoreTrace.steps.find(s=>s.itemId==='third-act').label,/材料升星/)
      }
    }
    assert(E.beginBattle(g))
    complete(g)
    if(wave===5) break
    const reward=g.rewards[0]
    assert(E.chooseReward(g,reward.id,({high:'hold',pair:'rescue',three:'snipe'})[reward.payload?.handKey]))
    assert(E.nextWave(g))
  }
  const group=itemEventGroups(reload(g).lastCombatReport).find(third)
  assert.deepEqual([group.triggers,group.effective,group.effects],[1,1,{materialStarGain:1}])
  const event=group.events.find(e=>e.triggered)
  assert.match(event.reason,/2 → 3 星.*7 经验/)
  assert.doesNotMatch(event.reason,/上限/)
})

test('第三幕改为集训时只记实际新增经验，包括候补教官加成和经验上限截断',()=>{
  // Seed 1 rolls a legendary recruit. A one-star recruit plus the instructor
  // is worth 10, its two-star counterpart 13, clipped to 11 at 988 XP.
  for(const [before,expected] of [[0,3],[988,1],[999,0]]) {
    const g=E.createGame({seed:1,doctrine:'arcane'})
    for(let i=0;i<5;i++) E.addUnit(g,'knight','ally')
    assert(acquireBuildPassive(g,'reserve-instructor'))
    g.stats.deploys=2
    const target=g.allies[0]
    target.trainingXp=before
    select(g,'♠2')
    assert(E.deploy(g))
    assert(E.resolveRecruit(g,g.pendingRecruit.unit.id,'training',target.id))
    const actual=g.lastDeploy.scoreTrace.items.find(third).actual
    assert.deepEqual(actual.effects,{starGain:0,xpGain:expected})
    assert.equal(actual.effective,expected>0)
  }
})
