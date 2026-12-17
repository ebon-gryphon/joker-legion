import test from 'node:test'
import assert from 'node:assert/strict'
import { computed, reactive } from 'vue'
import * as E from './engine.js'
import { acquireBuildPassive } from './buildPassives.js'
import { orderChoices } from './orderChoices.js'

function muster(types = ['knight','knight','healer','ranger','mage'], doctrine = 'escape') {
  const g = E.createGame({seed:4, doctrine})
  for (const type of types) E.addUnit(g, type, 'ally')
  return g
}

function deal(g, ...faces) {
  const cards = [...g.hand,...g.deck]
  const selected = faces.map(face => cards.find(c => c.suit + c.rank === face))
  const others = cards.filter(c => !selected.includes(c))
  g.hand = [...selected,...others.slice(0, 8 - faces.length)]
  g.deck = others.slice(8 - faces.length)
  g.selected = selected.map(c => c.id)
}

const row = (g, type) => orderChoices(g).find(r => r.type === type)

test('改派比较只读当前选择，主令变化不改实际战团、不预抽牌或揭晓品质', () => {
  const g = muster()
  g.selected = g.hand.filter(c => c.rank === 'Q').map(c => c.id)
  assert(E.setOrderTarget(g, 'ranger'))
  const before = structuredClone(g)
  const quoted = orderChoices(g)
  assert.deepEqual(quoted.map(r => [r.type, r.count, r.gain]), [
    ['knight',2,'合计 +56 盾'], ['healer',1,'合计 +28 盾'], ['ranger',1,'合计 +28 盾'], ['mage',1,'合计 +28 盾'],
  ])
  assert.deepEqual(orderChoices({...g, deck:[], rng:77, seed:1}), quoted)
  for (const {type,count} of quoted) {
    const manual = structuredClone(g)
    assert(E.setOrderTarget(manual, type))
    assert.equal(E.previewHand(manual).targetCount, count)
  }
  assert.deepEqual(g, before)
})

test('满编不预支替换或候补，未满编计入直接入阵者，不能出牌时不报收益', () => {
  const g = muster(['knight','knight','mage','ranger','mage'])
  assert.deepEqual(orderChoices(g), [])
  deal(g, '♠Q','♥Q')
  assert.equal(row(g, 'healer'), undefined)
  assert.equal(row({...g,allies:g.allies.slice(0,4)}, 'healer').count, 1)
  for (const change of [{phase:'battle'}, {selected:['lost']}, {handsLeft:0}, {energy:0}])
    assert.deepEqual(orderChoices({...g,...change}), [])
  assert(E.deploy(g))
  assert(g.pendingRecruit)
  assert.deepEqual(orderChoices(g), [])
})

test('主将只加成自身，铁壁按项取整，实际安置后全团列盾与报价一致', () => {
  const g = muster()
  deal(g, '♠Q','♥Q')
  assert(E.designateChampion(g, g.allies[0].id))
  acquireBuildPassive(g, 'captain-orders')
  assert.equal(row(g,'knight').gain, '合计 +64 盾')
  g.handLevels.pair = 2
  g.handBranches.pair = 'bulwark'
  assert.equal(row(g,'knight').gain, '合计 +85 盾')
  assert.equal(row(g,'healer').gain, '合计 +37 盾')
  assert(E.setOrderTarget(g, 'knight'))
  assert(E.deploy(g))
  assert(E.resolveRecruit(g, g.pendingRecruit.unit.id, 'training', g.allies[2].id))
  assert.deepEqual(g.allies.map(u => u.shield), [48,37,0,0,0])
})

test('主将坚守固定盾不放大，计分 K 可亲征，随手 K 不算', () => {
  const g = muster()
  g.handLevels.high = 3
  g.handBranches.high = 'hold'
  g.allies[0].trainingXp = 8
  assert(E.designateChampion(g, g.allies[0].id))
  acquireBuildPassive(g, 'captain-orders')
  deal(g, '♠K')
  assert.equal(row(g,'knight').gain, '合计 +9攻 / +36盾')
  assert.equal(row(g,'healer').gain, '合计 +4攻疗 / +18盾')
  assert.match(row(g,'knight').note, /亲征/)
  assert.doesNotMatch(row(g,'mage').note, /亲征/)
  deal(g, '♠K','♦Q','♥Q')
  assert.doesNotMatch(row(g,'knight').note, /亲征/)
})

test('仅护卫阵末手对子给铁卫可改道夜翼与钟援，达分后不冒领钟援收益', () => {
  const g = muster()
  g.wave = 8
  g.schedule = ['bat','bat','bat','bellkeeper','hunter'].map(type => ({type}))
  deal(g, '♠Q','♥Q')
  assert.match(row(g,'knight').note, /收尾.*夜翼、钟援.*正面/)
  assert.match(row(g,'healer').note, /猎巫刺客/)
  g.preparedScore = 500
  assert.match(row(g,'knight').note, /夜翼走正面/)
  assert.doesNotMatch(row(g,'knight').note, /钟援/)
  g.formation = 'hunt'
  assert.doesNotMatch(row(g,'knight').note, /夜翼|钟援/)
  assert.match(row(g,'mage').note, /直击后排/)
})

test('齐射按每个实际受令游侠新增备箭，重复出牌不报双份', () => {
  const g = muster(['knight','knight','mage','ranger','ranger'])
  g.handLevels.three = 2
  g.handBranches.three = 'volley'
  deal(g,'♠8','♥8','♣8')
  assert.match(row(g,'ranger').note, /新备 2 箭/)
  assert.match(row(g,'knight').note, /需游侠受令/)
  assert(E.setOrderTarget(g,'ranger'))
  assert(E.deploy(g))
  assert(E.resolveRecruit(g, g.pendingRecruit.unit.id, 'training', g.allies[2].id))
  deal(g,'♠9','♥9','♣9')
  assert.match(row(g,'ranger').note, /不叠加/)
})

test('狙杀只报真实目标，圣杯提示需有效治疗，换牌和调整阵型后更新', () => {
  const g = reactive(muster())
  const rows = computed(() => orderChoices(g))
  const note = type => rows.value.find(r => r.type === type).note
  g.handLevels.three = 3
  g.handBranches.three = 'snipe'
  deal(g,'♠8','♥8','♣8')
  assert.match(note('ranger'), /无狙杀目标/)
  g.schedule = [{type:'splitter'},{type:'finalBoss'}]
  assert.match(note('ranger'), /缀命皇后 \+40%/)
  deal(g,'♠9')
  assert.match(note('healer'), /有效治疗.*圣杯/)
  assert.match(note('mage'), /溅射.*幼兽/)
  g.formation = 'hunt'
  g.schedule.push({type:'cantor'})
  assert(E.setHuntPriority(g, 'cantor'))
  assert.match(note('mage'), /追击汲魂祭司/)
})
