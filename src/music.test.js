import test from 'node:test'
import assert from 'node:assert/strict'
import { createAudio } from './audio.js'
import { createMusic, SCORE_LEVELS } from './music.js'

// Deliberately include both a short clip and fractional, longer-than-48s masters.
const durations = { title: 37.125, camp: 78.26086, battle: 72.32878, boss: 70 }

// A deterministic audio clock lets us interrupt fades and hold a decode in flight.
function studio(t, { holdTrack = null } = {}) {
  const sources = [], files = []
  let finishDecode
  const parameter = () => ({
    value: 1, targets: [], ramps: [],
    setTargetAtTime(value, time, constant) { this.targets.push({ value, time, constant }) },
    cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime(value, time) { this.ramps.push({value,time}) },
  })
  const node = () => ({
    connect(next) { this.next = next },
    disconnect() { this.next = null },
  })
  const context = {
    destination: node(), currentTime: 0, state: 'running',
    createGain: () => ({ ...node(), gain: parameter() }),
    createBufferSource() {
      const source = { ...node(),
        start(time, offset) { this.started = { time, offset } },
        stop(time) { this.stopAt = time },
      }
      sources.push(source)
      return source
    },
    decodeAudioData: async name => {
      if (name === holdTrack) await new Promise(resolve => { finishDecode = resolve })
      return { name, duration: durations[name] }
    },
    close: async () => {},
  }
  const previous = globalThis.window
  globalThis.window = { AudioContext: class { constructor() { return context } } }
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous })
  t.mock.method(globalThis, 'fetch', async url => {
    const name = url.split('/').at(-1).replace('.mp3', '')
    files.push(name)
    return { ok: true, arrayBuffer: async () => name }
  })
  function advance(seconds) {
    const end = context.currentTime + seconds
    for (;;) {
      const next = sources.filter(s => s.next && s.stopAt <= end).sort((a,b) => a.stopAt-b.stopAt)[0]
      if (!next) break
      context.currentTime = next.stopAt
      next.onended()
    }
    context.currentTime = end
  }
  return { context, sources, files, advance, finish: () => finishDecode() }
}
const flush = () => new Promise(resolve => setImmediate(resolve))
const lastTarget = param => param.targets.at(-1)?.value

test('each scene starts at its own first sample and loops to the end of its decoded buffer', async t => {
  const { context, sources, files, advance } = studio(t)
  const music = createMusic(context)
  assert.deepEqual(SCORE_LEVELS, { title: .27, camp: .185, battle: .215, boss: .205 })
  for (const [track, level] of Object.entries(SCORE_LEVELS)) {
    music.select(track, false)
    await flush()
    const source = sources.at(-1)
    assert.equal(source.buffer.name, track)
    assert.equal(source.started.offset, 0)
    assert.equal(source.loopEnd, durations[track])
    assert.equal(source.loop, true)
    assert.equal(lastTarget(source.next.next.gain), level)
    assert.equal(source.next.gain.ramps.at(-1).time, context.currentTime + (sources.length === 1 ? .24 : .42))
    advance(27)
    assert.equal(sources.filter(s => s.next).length, 1)
  }
  assert.deepEqual(files, ['title','camp','battle','boss'])
  music.select(null, false)
  advance(.1)
  assert.ok(sources.every(s => !s.next))
  music.destroy()
})

test('boss entry and exit start different introductions; pause preserves the current voice', async t => {
  const { context, sources, files, advance } = studio(t)
  const music = createMusic(context)
  music.select('battle', false)
  await flush()
  advance(51.75)
  music.select('boss', false)
  await flush()
  const [march, boss] = sources
  assert.equal(boss.buffer.name, 'boss')
  assert.equal(boss.started.offset, 0)
  assert.deepEqual(march.next.gain.ramps.at(-1), {value:0,time:52.17})
  assert.deepEqual(boss.next.gain.ramps.at(-1), {value:1,time:52.17})
  advance(1.1)
  for (const quiet of [true,false,true,false]) {
    music.select('boss', quiet)
    assert.equal(lastTarget(boss.next.next.gain), SCORE_LEVELS.boss*(quiet ? .38 : 1))
    assert.equal(sources.length, 2)
  }
  music.select('battle', false)
  await flush()
  assert.equal(sources[2].buffer.name, 'battle')
  assert.equal(sources[2].started.offset, 0)
  assert.deepEqual(files, ['battle','boss'])
  advance(1.1)
  assert.equal(boss.next, null)
  music.destroy()
})

test('rapid reversals and terminal transitions never leave duplicates or more than two music sources', async t => {
  const { context, sources, advance } = studio(t)
  const music = createMusic(context)
  for (const track of ['battle','boss','battle','camp','boss','title',null,'battle','boss','camp']) {
    music.select(track, false)
    await flush()
    advance(.02)
    const live = sources.filter(s => s.next).map(s => s.buffer.name)
    assert.ok(live.length <= 2)
    assert.equal(new Set(live).size, live.length)
  }
  advance(3)
  assert.deepEqual(sources.filter(s => s.next).map(s => s.buffer.name), ['camp'])
  music.select('boss', false)
  await flush()
  music.select(null, false)
  advance(.1)
  assert.ok(sources.every(s => !s.next))
  music.destroy()
})

test('delayed decoding cannot start stale music after mute, a scene change or disposal', async t => {
  const { context, sources, finish, files, advance } = studio(t, {holdTrack:'boss'})
  const music = createMusic(context)
  music.select('boss', false)
  await flush()
  for (const scene of [null,'camp','battle','title',null]) music.select(scene, false)
  finish()
  await flush()
  assert.equal(sources.length, 0)
  music.select('boss', true)
  await flush()
  assert.equal(sources[0].buffer.name, 'boss')
  assert.equal(lastTarget(sources[0].next.next.gain), SCORE_LEVELS.boss*.38)
  assert.equal(files.filter(f => f === 'boss').length, 1)
  music.select('camp', false)
  music.destroy()
  await flush()
  advance(.1)
  assert.equal(sources.length, 1)
  assert.equal(sources[0].next, null)
})

test('restored boss keeps its selected track when decoding finishes under pause', async t => {
  const { context, sources, finish } = studio(t, {holdTrack:'boss'})
  const music = createMusic(context)
  music.select('boss', false)
  await flush()
  music.select('boss', true)
  finish()
  await flush()
  assert.equal(sources.length, 1)
  assert.equal(sources[0].buffer.name, 'boss')
  assert.equal(lastTarget(sources[0].next.next.gain), SCORE_LEVELS.boss*.38)
  music.destroy()
})

test('unlock, mute, master volume and the FX switch are independent of boss file selection', async t => {
  const { sources, advance } = studio(t)
  const audio = createAudio()
  audio.setScore('boss', false)
  audio.setEnabled(false)
  audio.setVolume(.4)
  audio.unlock()
  await flush()
  const bus = sources[0].next.next, output = bus.next
  assert.equal(sources[0].buffer.name, 'boss')
  assert.equal(output.gain.value, .4)
  audio.setEnabled(true)
  audio.setVolume(.65)
  assert.equal(lastTarget(output.gain), .65)
  assert.equal(lastTarget(bus.gain), SCORE_LEVELS.boss)
  audio.setScore(null, false)
  advance(.1)
  assert.ok(sources.every(s => !s.next))
  audio.setScore('boss', true)
  await flush()
  assert.equal(lastTarget(bus.gain), SCORE_LEVELS.boss*.38)
  assert.equal(sources[1].started.offset, 0)
  audio.destroy()
})

test('same-scene state updates past multiple loop boundaries never retrigger the intro', async t => {
  const { context, sources, advance } = studio(t)
  const music = createMusic(context)
  music.select('title', false)
  await flush()
  advance(durations.title*3 + 7)
  for (const quiet of [true, false, true]) music.select('title', quiet)
  assert.equal(sources.length, 1)
  assert.equal(sources[0].stopAt, undefined)
  music.select('camp', false)
  await flush()
  assert.equal(sources[1].started.offset, 0)
  assert.equal(sources[1].loopEnd, durations.camp)
  music.destroy()
})
