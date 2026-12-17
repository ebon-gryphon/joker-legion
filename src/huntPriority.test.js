import test from 'node:test'
import assert from 'node:assert/strict'
import * as E from './engine.js'
import { huntOptions } from './tactics.js'
import { unitStep } from './combatActions.js'
import { DETACHMENTS } from './recruitment.js'
import { playMuster } from '../scripts/measure-muster.mjs'

const empty = type => ({type, strikes:0, redirected:0, damage:0, absorbed:0})
const shot = (g, unit) => unitStep(g, unit, E.STEP)

function add(g, pattern) {
  const face = DETACHMENTS[pattern].members[0]
  return E.addUnit(g, face.type, 'ally', 1, {identity:{...face, pattern}})
}

function camp(...types) {
  const g = E.createGame({seed:4, doctrine:'arcane'})
  g.schedule = types.map(type => ({type, at:0}))
  assert.ok(E.setFormation(g, 'hunt'))
  return g
}

// Use the second attack to isolate target selection from longbow opening
// damage, third-action passives and random talents.
function prepare(g, unit, type) {
  if (type) assert.ok(E.setHuntPriority(g, type))
  assert.ok(E.beginBattle(g))
  Object.assign(unit, {x:300, y:240, cooldown:0, attacks:1, atk:40, talents:[]})
  g.enemies.forEach((enemy, i) => Object.assign(enemy, {x:i ? 450 : 320, y:240}))
  return g.enemies
}

test('猎手阵只接受本波实际出现的四类威胁，至少要有一名存活的正式游侠或术士', () => {
  const g = camp('banner', 'cantor', 'hunter', 'bellkeeper', 'warlock', 'cantor', 'boss')
  assert.deepEqual(huntOptions(g.schedule), ['bellkeeper','cantor','hunter','warlock'])
  add(g, 'high')
  add(g, 'pair')
  assert.equal(E.setHuntPriority(g, 'hunter'), false)
  const unit = add(g, 'flush')
  for (const state of [{hp:0}, {dead:true}, {echoUntil:5}]) {
    const candidate = {...g, allies:[{...unit, ...state}]}
    assert.equal(E.setHuntPriority(candidate, 'hunter'), false)
  }
  assert.ok(E.setHuntPriority(g, 'hunter'))
  assert.deepEqual(g.tacticsReport.focus, empty('hunter'))
})

test('改派、撤销和换阵只变本波设置，重复点击、待安置、非法目标与开战后操作不改状态', () => {
  const g = camp('banner', 'cantor', 'bellkeeper')
  add(g, 'three')
  const before = E.snapshotGame(g)
  assert.ok(E.setHuntPriority(g, 'bellkeeper'))
  const selected = E.snapshotGame(g)
  for (const type of ['bellkeeper','warlock','banner','boss','__proto__','constructor',undefined]) {
    assert.equal(E.setHuntPriority(g, type), false)
  }
  assert.equal(E.setHuntPriority({...g, pendingRecruit:{}}, 'cantor'), false)
  assert.equal(E.setFormation(g, 'hunt'), false)
  assert.deepEqual(E.snapshotGame(g), selected)
  assert.ok(E.setHuntPriority(g, 'cantor'))
  assert.deepEqual(g.tacticsReport.focus, empty('cantor'))
  assert.ok(E.setHuntPriority(g, null))
  assert.equal(E.setHuntPriority(g, null), false)
  assert.deepEqual(E.snapshotGame(g), before)
  for (const formation of ['guard','spread']) {
    assert.ok(E.setHuntPriority(g, 'cantor'))
    assert.ok(E.setFormation(g, formation))
    assert.equal(g.tacticsReport.focus, undefined)
    assert.equal(E.setHuntPriority(g, 'cantor'), false)
    assert.ok(E.setFormation(g, 'hunt'))
    assert.equal(g.tacticsReport.focus, undefined)
  }
  assert.ok(E.setHuntPriority(g, 'bellkeeper'))
  assert.ok(E.beginBattle(g))
  const deployed = E.snapshotGame(g)
  assert.equal(E.setHuntPriority(g, null), false)
  assert.equal(E.setHuntPriority(g, 'cantor'), false)
  assert.deepEqual(E.snapshotGame(g), deployed)
})

test('游侠、术士可改打射程内指定敌军，猎巫刺客不享受后排加成', () => {
  for (const pattern of ['three','flush']) for (const type of ['bellkeeper','hunter','warlock','cantor']) {
    const g = camp('banner', type)
    const actor = add(g, pattern)
    const [flag, target] = prepare(g, actor, type)
    shot(g, actor)
    const damage = type === 'hunter' ? 40 : 52
    assert.equal(flag.hp, flag.maxHp)
    assert.equal(target.maxHp-target.hp, damage)
    assert.equal(g.tacticsReport.extraDamage, damage-40)
    assert.deepEqual(g.tacticsReport.focus, {type, strikes:1, redirected:1, damage, absorbed:0})
  }
})

test('先打最近存活同类，最后一名指定目标倒下后自动恢复破旗', () => {
  const g = camp('banner', 'bellkeeper', 'bellkeeper')
  const actor = add(g, 'three')
  const [flag, far, near] = prepare(g, actor, 'bellkeeper')
  far.x = actor.x + actor.range + 5
  shot(g, actor)
  assert.equal(near.hp, near.maxHp-52)
  assert.equal(far.hp, far.maxHp)
  near.hp = 0
  actor.cooldown = 0
  shot(g, actor)
  assert.equal(far.hp, far.maxHp-52)
  far.hp = 0
  actor.cooldown = 0
  shot(g, actor)
  assert.equal(flag.hp, flag.maxHp-52)
  assert.deepEqual(g.tacticsReport.focus, {type:'bellkeeper', strikes:2, redirected:2, damage:104, absorbed:0})
})

test('追击途中放弃攻击近处护旗手，保持原移速和射程，进入正常攻击距离后才开火', () => {
  const g = camp('banner', 'cantor')
  const actor = add(g, 'three')
  const [flag, target] = prepare(g, actor, 'cantor')
  const {range, speed, x, attacks} = actor
  target.x = x + range + 5 + speed * E.STEP * 4.5
  for (let step = 1; step <= 5; step++) {
    shot(g, actor)
    assert.ok(Math.abs(actor.x - (x + step * speed * E.STEP)) < 1e-8)
    assert.equal(actor.attacks, attacks)
    assert.equal(target.hp, target.maxHp)
    assert.equal(flag.hp, flag.maxHp)
    assert.deepEqual(g.tacticsReport.focus, empty('cantor'))
  }
  assert.equal(actor.range, range)
  assert.equal(actor.speed, speed)
  const firingX = actor.x
  shot(g, actor)
  assert.equal(actor.x, firingX)
  assert.equal(actor.attacks, attacks + 1)
  assert.equal(target.hp, target.maxHp-52)
  assert.deepEqual(g.tacticsReport.focus, {type:'cantor', strikes:1, redirected:1, damage:52, absorbed:0})
})

test('自动选敌原本就会命中时不记作改派，冷却期间也不提前记账', () => {
  const g = camp('raider','bellkeeper')
  const actor = add(g, 'three')
  prepare(g, actor, 'bellkeeper')
  actor.cooldown = .2
  shot(g, actor)
  assert.deepEqual(g.tacticsReport.focus, empty('bellkeeper'))
  actor.cooldown = 0
  shot(g, actor)
  assert.deepEqual(g.tacticsReport.focus, {type:'bellkeeper', strikes:1, redirected:0, damage:52, absorbed:0})
})

test('指定目标覆盖刺客、神射手及兼修索敌，撤销后沿用原职业选择', () => {
  for (const job of ['assassin','sniper','partner']) for (const assigned of [true,false]) {
    const g = camp('archer','hunter')
    const actor = job === 'sniper' ? E.addUnit(g, 'ranger', 'ally', 1, {identity:{suit:'♣', rank:'9'}})
      : add(g, job === 'partner' ? 'three' : 'four')
    if (job === 'partner') {
      assert.ok(E.forgeUnit(g, actor.id, add(g, 'four').id, 'profession', {skip:true}))
      assert.deepEqual(actor.fusionJobs, ['archer','assassin'])
    } else assert.equal(actor.jobId, job)
    assert.ok(E.setHuntPriority(g, 'hunter'))
    assert.ok(E.setHuntPriority(g, null))
    const [archer, hunter] = prepare(g, actor, assigned ? 'hunter' : null)
    hunter.x = 330
    shot(g, actor)
    assert.equal(archer.maxHp-archer.hp, assigned ? 0 : 52)
    assert.equal(hunter.maxHp-hunter.hp, assigned ? 40 : 0)
  }
})

test('双面的真实镜像与兼修游侠的铁卫不执行猎手改派，也不贡献命中', () => {
  const g = camp('banner','hunter')
  const knight = add(g, 'straight')
  assert.ok(E.forgeUnit(g, knight.id, add(g, 'three').id, 'profession', {skip:true}))
  const actor = add(g, 'three')
  const [flag, hunter] = prepare(g, actor, 'hunter')
  hunter.x = 340
  assert.ok(E.useTrick(g, actor.id))
  const echo = g.allies.find(u => u.echoUntil != null)
  Object.assign(knight,{x:300, y:240, attacks:1, cooldown:0, talents:[]})
  for (const unit of [echo, knight]) {
    const before = flag.hp
    shot(g, unit)
    assert.ok(flag.hp < before)
    assert.equal(hunter.hp, hunter.maxHp)
    assert.deepEqual(g.tacticsReport.focus, empty('hunter'))
  }
})

test('改派直击按长弓首箭、阵型与护旗减伤后实算，破盾与掉血分开且不过量', () => {
  for (const [shield,hp,absorbed,damage] of [[15,100,15,63],[90,100,78,0],[15,11,15,11]]) {
    const g = camp('banner','bellkeeper')
    const actor = add(g, 'three')
    const [flag, target] = prepare(g, actor, 'bellkeeper')
    actor.attacks = 0
    flag.x = 350
    Object.assign(target,{shield, hp})
    shot(g, actor)
    // 40 × 2 × 1.3 × 0.75 = 78 before the actual shield and HP caps.
    assert.equal(target.hp, hp-damage)
    assert.equal(target.shield, shield-absorbed)
    assert.deepEqual(g.tacticsReport.focus, {type:'bellkeeper', strikes:1, redirected:1, damage, absorbed})
  }
})

test('术士溅射、第三击引燃和副职追加弩矢不算指定目标的普通直击', () => {
  const g = camp('raider','bellkeeper')
  const actor = add(g, 'flush')
  assert.ok(E.forgeUnit(g, actor.id, add(g, 'straightFlush').id, 'profession', {skip:true}))
  const [other, target] = prepare(g, actor, 'bellkeeper')
  other.x = target.x - 20
  actor.attacks = 2
  shot(g, actor)
  assert.equal(target.maxHp-target.hp, 52 + 40)
  assert.equal(other.maxHp-other.hp, 22 + 32)
  assert.equal(g.stats.damage, 146)
  assert.deepEqual(g.tacticsReport.focus, {type:'bellkeeper', strikes:1, redirected:0, damage:52, absorbed:0})
})

test('无指定目标的旧快照照常恢复，非法阵型、名单外目标和损坏的计数不能进入战斗', () => {
  const g = camp('bellkeeper')
  add(g, 'three')
  assert.deepEqual(E.snapshotGame(E.restoreGame(E.snapshotGame(g))), E.snapshotGame(g))
  assert.ok(E.setHuntPriority(g, 'bellkeeper'))
  assert.equal(E.restoreGame({...E.snapshotGame(g), formation:'guard'}), null)
  for (const fields of [{type:'hunter'}, {type:'constructor'}, {strikes:1}, {damage:5}]) {
    const snapshot = E.snapshotGame(g)
    Object.assign(snapshot.tacticsReport.focus, fields)
    assert.equal(E.restoreGame(snapshot), null)
  }
  assert.ok(E.beginBattle(g))
  for (const fields of [{strikes:-1},{strikes:1.1},{strikes:1,redirected:2},{absorbed:-1},{damage:'0'}]) {
    const snapshot = E.snapshotGame(g)
    Object.assign(snapshot.tacticsReport.focus, fields)
    assert.equal(E.restoreGame(snapshot), null)
  }
})

test('险境种子 1 第四波正常交战，战前、改派命中后和战报读档不重算，下波保留阵型但清空指定', () => {
  let g
  playMuster(1, 'veteran', 'partners', (state, index, done) => {
    if (!done || state.wave !== 4) return
    g = state
    return false
  }, true)
  assert.ok(E.setFormation(g, 'hunt'))
  assert.ok(E.moveInCamp(g, g.allies.find(u => u.type === 'ranger').id, 500, 255))
  assert.ok(E.setHuntPriority(g, 'bellkeeper'))
  const reload = () => E.restoreGame(E.snapshotGame(g))
  assert.deepEqual(reload().tacticsReport.focus, empty('bellkeeper'))
  assert.ok(E.beginBattle(g))
  while (g.phase === 'battle' && !g.tacticsReport.focus.redirected) E.tick(g,.1)
  assert.equal(g.phase, 'battle')
  assert.ok(g.tacticsReport.focus.damage > 0)
  const resumed = reload()
  assert.deepEqual(resumed.tacticsReport, g.tacticsReport)
  for (const run of [g,resumed]) {
    while (run.phase === 'battle') E.tick(run,.25)
    assert.equal(run.phase, 'shop')
    assert.deepEqual(run.lastCombatReport.tacticsReport.focus, run.tacticsReport.focus)
  }
  assert.deepEqual(E.snapshotGame(resumed), E.snapshotGame(g))
  const shop = reload()
  assert.deepEqual(shop.lastCombatReport, g.lastCombatReport)
  // The persisted report is optional metadata. Invalid counters must not
  // propagate to the UI or invalidate a healthy expedition.
  const damaged = E.snapshotGame(g)
  damaged.lastCombatReport.tacticsReport.focus.redirected = -1
  const recovered = E.restoreGame(damaged)
  assert.equal(recovered.lastCombatReport.partial, true)
  assert.deepEqual(recovered.lastCombatReport.tacticsReport.focus, g.tacticsReport.focus)
  assert.equal(recovered.rng, g.rng)
  assert.equal(E.setHuntPriority(shop,null), false)
  assert.ok(E.chooseReward(shop, shop.rewards.find(r => !r.payload?.handKey).id))
  assert.ok(E.nextWave(shop))
  assert.equal(shop.formation, 'hunt')
  assert.equal(shop.tacticsReport.focus, undefined)
  assert.equal(E.restoreGame(E.snapshotGame(shop)).tacticsReport.focus, undefined)
})
