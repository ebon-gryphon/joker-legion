import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
import { SCORE_LEVELS } from '../src/music.js'
import { isBoss } from '../src/bossRules.js'
import { snapshotGame, restoreGame, tick } from '../src/engine.js'
import { BUILD_ROUTES, replayBuild, runBuildStrategy } from './verify-builds.mjs'
import { withBrowser } from './ui-browser.mjs'

const folder = new URL('../output/score-pack/', import.meta.url)
const url = process.env.LEGION_TEST_URL || 'http://127.0.0.1:5199'
// Independent lengths, derived from each authored meter/bar count and quarter tempo.
const seconds = { title:32*3*60/84, camp:24*5*60/92, battle:52*4*60/154, boss:30*3.5*60/90 }
const saves = {}
function capture(route, checkpoints) {
  return runBuildStrategy(route, { fixtures: false, onBattleStart(game) {
    const key = checkpoints[game.wave]
    if (key) saves[key] = snapshotGame(game)
  } })
}
const standard = capture(BUILD_ROUTES[0], { 5: 'ordinary', 6: 'boss' })
replayBuild(standard, { onAction({ before, action }) {
  if (action.type === 'battle-start' && before.wave === 6) saves.bossReady = before
} })
capture({ ...BUILD_ROUTES[0], difficulty: 'veteran' }, { 12: 'queen' })
capture({ ...BUILD_ROUTES[0], mode: 'endless', stopWave: 18 }, { 18: 'endless' })

// A real boss death with enough surviving escorts to hear the full handoff.
runBuildStrategy(BUILD_ROUTES[2], { fixtures: false, onBattleStart(game) {
  if (game.wave !== 6) return
  const sim = restoreGame(snapshotGame(game)), recent = []
  while (sim.phase === 'battle' && sim.enemies.some(u => u.hp > 0 && !u.dead && isBoss(u.type))) {
    recent.push(snapshotGame(sim))
    if (recent.length > 10) recent.shift()
    tick(sim, .25)
  }
  assert.equal(sim.phase, 'battle')
  saves.handoff = recent[0]
} })

// Keep the last legal tick before a real loss for the transition-to-silence check.
let lastBattle
const lossRoute = runBuildStrategy({ ...BUILD_ROUTES[2], mode: 'endless', stopWave: 80 }, {
  fixtures: false, onBattleStart(game) { lastBattle = snapshotGame(game) },
})
assert.equal(lossRoute.result.phase, 'lost')
const losing = restoreGame(lastBattle)
while (losing.phase === 'battle') {
  saves.loss = snapshotGame(losing)
  tick(losing, .25)
}

// Observe the native graph only. Short non-looping combat cues are excluded.
function probe() {
  const edges = new WeakMap(), bytes = new WeakMap(), tracks = new WeakMap(), loops = []
  const read = Response.prototype.arrayBuffer, decode = BaseAudioContext.prototype.decodeAudioData
  Response.prototype.arrayBuffer = async function(...args) {
    const result = await read.apply(this, args)
    const match = this.url.match(/\/music\/(title|camp|battle|boss)\.mp3$/)
    if (match) bytes.set(result, match[1])
    return result
  }
  BaseAudioContext.prototype.decodeAudioData = function(data, ...args) {
    const track = bytes.get(data)
    return decode.call(this, data, ...args).then(buffer => {
      if (track) tracks.set(buffer, track)
      return buffer
    })
  }
  const connect = AudioNode.prototype.connect, start = AudioBufferSourceNode.prototype.start
  AudioNode.prototype.connect = function(target, ...args) {
    const result = connect.call(this, target, ...args)
    edges.set(this, target)
    return result
  }
  AudioBufferSourceNode.prototype.start = function(...args) {
    const result = start.apply(this, args)
    if (this.loop) {
      const bus = edges.get(edges.get(this))
      const record = { track: tracks.get(this.buffer), time: args[0], offset: args[1],
        source: this, bus, output: edges.get(bus), ended: false }
      loops.push(record)
      this.addEventListener('ended', () => {
        record.ended = true
        record.endedAt = this.context.currentTime
      }, { once: true })
    }
    return result
  }
  window.mix = {
    loops,
    current() {
      const row = loops.at(-1)
      if (!row) return null
      return { started: loops.length, active: loops.filter(l => !l.ended).length,
        track: row.track, offset: row.offset,
        duration: row.source.buffer.duration, looping: row.source.loop, gain: row.bus.gain.value, master: row.output.gain.value, loop: row.source.loopEnd,
        rate: row.source.playbackRate.value, state: row.source.context.state }
    },
  }
}

// Measure both channels of the actual playing decoder buffer, including the
// loop boundary. Compare the seam against sample steps already in its vicinity.
function measureTrack() {
  const row = window.mix.loops.at(-1), buffer = row.source.buffer
  let peak = 0, squares = 0
  const edges = []
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch)
    for (const x of data) { peak = Math.max(peak, Math.abs(x)); squares += x*x }
    const near = Math.round(buffer.sampleRate*.10), steps = []
    for (let i=1; i<near; i++) {
      steps.push(Math.abs(data[i]-data[i-1]), Math.abs(data[data.length-i]-data[data.length-i-1]))
    }
    steps.sort((a,b)=>a-b)
    const window = Math.round(buffer.sampleRate*.01)
    const rms = segment => Math.sqrt(segment.reduce((sum,x)=>sum+x*x,0)/segment.length)
    edges.push({ seam: Math.abs(data[0]-data.at(-1)), nearby99: steps[Math.floor(steps.length*.99)],
      headRms: rms(data.subarray(0,window)), tailRms: rms(data.subarray(-window)) })
  }
  return { duration: buffer.duration, peak, rms: Math.sqrt(squares/(buffer.length*buffer.numberOfChannels)), edges }
}

// A silent observer captures the very same stereo master sent to the output.
// A second input is the music bus; their difference measures actual game cues.
async function recordBattleMix() {
  const row = mix.loops.at(-1), ctx = row.source.context
  const gain = row.output.gain.value
  const url = URL.createObjectURL(new Blob([`
    class MixTap extends AudioWorkletProcessor {
      constructor() {
        super()
        this.length = Math.round(sampleRate*7)
        this.pcm = new Int16Array(this.length*2)
        this.cursor = 0
        this.peak = this.music = this.cues = 0
      }
      process([master, music]) {
        if (!master[0]?.length || !music[0]?.length) return true
        const count = Math.min(master[0].length, this.length-this.cursor)
        for (let i=0; i<count; i++) for (let ch=0; ch<2; ch++) {
          const value = master[ch][i], score = music[ch][i]*${gain}
          this.peak = Math.max(this.peak, Math.abs(value))
          this.music += score*score
          this.cues += (value-score)**2
          this.pcm[(this.cursor+i)*2+ch] = Math.round(Math.max(-1,Math.min(1,value))*32767)
        }
        this.cursor += count
        if (this.cursor < this.length) return true
        this.port.postMessage({pcm:this.pcm, peak:this.peak, cueRms:Math.sqrt(this.cues/this.pcm.length),
          scoreRms:Math.sqrt(this.music/this.pcm.length)}, [this.pcm.buffer])
        return false
      }
    }
    registerProcessor('legion-mix-tap', MixTap)
  `], {type:'text/javascript'}))
  try { await ctx.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
  const tap = new AudioWorkletNode(ctx, 'legion-mix-tap', {numberOfInputs:2})
  mix.recording = new Promise(resolve => {
    tap.port.onmessage = ({data:{pcm, ...measurements}}) => {
      row.output.disconnect(tap); row.bus.disconnect(tap); tap.disconnect(); tap.port.close()
      const bytes = new Uint8Array(pcm.buffer)
      let text = ''
      for (let i=0; i<bytes.length; i+=8192) text += String.fromCharCode(...bytes.subarray(i,i+8192))
      resolve({base64:btoa(text), sampleRate:ctx.sampleRate, ...measurements})
    }
  })
  row.output.connect(tap, 0, 0); row.bus.connect(tap, 0, 1); tap.connect(ctx.destination)
}

// Sample two native render quanta across the first real wrap, without seeking,
// accelerating the source, or routing the test signal to the speakers.
async function observeFullLoop() {
  const row = mix.loops.at(-1), source = row.source, ctx = source.context
  const samples = source.buffer.getChannelData(0), rate = source.buffer.sampleRate
  const endFrame = Math.round(row.time * rate) + samples.length
  const url = URL.createObjectURL(new Blob([`
    class LoopTap extends AudioWorkletProcessor {
      constructor(options) {
        super()
        const end = options.processorOptions.endFrame
        this.marks = [end - 8192, end + 8192]
      }
      process(inputs) {
        const data = inputs[0]?.[0]
        if (data?.length && currentFrame >= this.marks[0]) {
          this.port.postMessage({ frame: currentFrame, data: data.slice() })
          this.marks.shift()
        }
        return this.marks.length > 0
      }
    }
    registerProcessor('legion-loop-tap', LoopTap)
  `], {type:'text/javascript'}))
  try { await ctx.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
  const tap = new AudioWorkletNode(ctx, 'legion-loop-tap', {processorOptions:{endFrame}})
  const observed = []
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Timed out waiting for the native loop')), (source.loopEnd + 8)*1000)
      tap.port.onmessage = ({data:{frame, data}}) => {
        const elapsed = frame / rate - row.time
        const offset = ((frame - Math.round(row.time*rate)) % samples.length + samples.length) % samples.length
        let referenceEnergy = 0, recordedEnergy = 0, dot = 0
        for (let i=0; i<data.length; i++) {
          const ref = samples[(offset+i)%samples.length]
          referenceEnergy += ref*ref
          recordedEnergy += data[i]*data[i]
          dot += ref*data[i]
        }
        observed.push({elapsed, correlation:dot/Math.sqrt(referenceEnergy*recordedEnergy)})
        if (observed.length === 2) { clearTimeout(timeout); resolve() }
      }
      // The worklet reads the input and leaves its output buffer silent.
      source.connect(tap); tap.connect(ctx.destination)
    })
  } finally { source.disconnect(tap); tap.disconnect(); tap.port.close() }
  return {duration:source.loopEnd, observed, sameVoice:mix.loops.at(-1) === row, active:mix.current().active}
}

await mkdir(folder, { recursive: true })
const evidence = []
for (const [width, height] of [[1366, 900], [1920, 1080]]) {
  await withBrowser(folder, async ({ send, run, wait, click, button, shot, errors }) => {
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + probe + ')()' })
    async function verifyRecording(track) {
      const row = await run('mix.current()')
      assert.equal(row.track, track)
      assert.equal(row.looping, true)
      assert.equal(row.loop, row.duration)
      assert.ok(Math.abs(row.duration - seconds[track]) < .00005)
      assert.equal(row.offset, 0)
      assert.equal(row.rate, 1)
      const media = await run('performance.getEntriesByType("resource").filter(r=>new URL(r.name).pathname.endsWith("/music/'+track+'.mp3")).map(r=>r.responseStatus)')
      assert.deepEqual(media, [200])
      const recording = await run('(' + measureTrack + ')()')
      assert.ok(recording.peak < 1 && recording.rms > .06)
      for (const edge of recording.edges) {
        assert.ok(edge.seam < edge.nearby99 && edge.headRms > .004 && edge.tailRms > .004, JSON.stringify({track,edge}))
      }
      return {mix:row, media, recording}
    }
    await send('Page.navigate', {url})
    await click('.cover-score')
    await click('button[aria-label="关闭设置"]')
    await wait('mix.current()?.track==="title" && Math.abs(mix.current().gain-'+SCORE_LEVELS.title+')<.001 && document.querySelector(".cover-start")')
    evidence.push({width,height,name:'cover',...await verifyRecording('title')})
    await click('.cover-start')
    await click('.intro-start')
    await wait('document.querySelector(".scene-shell").dataset.phase==="ready" && mix.current()?.track==="camp" && mix.current().active===1')
    evidence.push({width,height,name:'preparation',...await verifyRecording('camp')})
    async function boot(name) {
      const save = saves[name]
      const key = 'joker.legion.demo.v1' + (save.mode === 'endless' ? '.endless' : '')
      const seed = await send('Page.addScriptToEvaluateOnNewDocument', { source:
        'localStorage.clear(); localStorage.setItem(' + JSON.stringify(key) + ',' + JSON.stringify(JSON.stringify(save)) + ')' })
      await send('Page.navigate', { url })
      await wait('document.activeElement?.matches(".deal-resume")')
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seed.identifier })
      await click('.deal-resume')
      const track = save.phase === 'ready' ? 'camp' : save.enemies.some(u=>u.hp>0 && !u.dead && isBoss(u.type)) ? 'boss' : 'battle'
      await wait('mix.current()?.track===' + JSON.stringify(track) + ' && Math.abs(mix.current().gain-' + SCORE_LEVELS[track]*(save.phase === 'ready' ? 1 : .38) + ')<.002 && mix.current().active===1')
      assert.ok((await run('document.querySelector(".battle-canvas").ariaLabel')).startsWith('第'+save.wave+'波战场'))
      return save
    }
    const togglePause = '.field-controls button:nth-child(2)'
    if (width === 1366) {
      await boot('bossReady')
      await click('.scene-action .field-advance')
      await wait('mix.current()?.track==="boss" && mix.current().active===1 && document.querySelector(".boss-health")')
      const entry = await run('mix.loops.slice(-2).map(r=>({track:r.track,offset:r.offset,ended:r.ended}))')
      assert.deepEqual(entry, [{track:'camp', offset:0, ended:true}, {track:'boss', offset:0, ended:false}])
      evidence.push({width, height, name:'boss-entry', wave:6, entry})
    }
    for (const name of width === 1366 ? ['ordinary','boss','handoff','queen','endless','loss'] : ['ordinary','boss']) {
      const save = await boot(name)
      const paused = await run('mix.current()')
      const initialSeconds = await run('Number(document.querySelector(".battle-timer b").textContent)')
      const track = paused.track, level = SCORE_LEVELS[track]
      if (name === 'ordinary' && width === 1366) await run('(' + recordBattleMix + ')()')
      await click(togglePause)
      if (name === 'loss') {
        await wait('document.querySelector(".scene-shell").dataset.phase==="lost" && mix.current().active===0')
        evidence.push({ width, height, name, wave: save.wave, result: 'lost', activeLoops: 0 })
        continue
      }
      const boss = name !== 'ordinary'
      assert.equal(track, boss ? 'boss' : 'battle')
      await wait('mix.current().state==="running" && Math.abs(mix.current().gain-' + level + ')<.001')
      if (boss) assert.ok(await run('document.querySelector(".boss-health")?.getBoundingClientRect().width>0'))
      await wait('Number(document.querySelector(".battle-timer b").textContent)<'+initialSeconds)
      const mix = await run('mix.current()')
      assert.equal(mix.started, paused.started)
      assert.equal(mix.active, 1)
      assert.equal(mix.loop, mix.duration)
      assert.ok(Math.abs(mix.loop-seconds[track])<.00005)
      assert.equal(mix.offset, 0)
      assert.equal(mix.rate, 1)
      const media = await run('performance.getEntriesByType("resource").filter(r=>new URL(r.name).pathname.endsWith("/music/'+track+'.mp3")).map(r=>r.responseStatus)')
      assert.deepEqual(media, [200])
      const item = { width, height, name, mode: save.mode, wave: save.wave, difficulty: save.difficulty, mix, media }
      if (name === 'ordinary' && width === 1366) {
        const {base64, sampleRate, ...metrics} = await run('mix.recording')
        const pcm = Buffer.from(base64, 'base64'), header = Buffer.alloc(44)
        header.write('RIFF'); header.writeUInt32LE(pcm.length+36, 4); header.write('WAVEfmt ', 8)
        header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22)
        header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate*4, 28)
        header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34); header.write('data', 36)
        header.writeUInt32LE(pcm.length, 40)
        assert.equal(pcm.length, sampleRate*7*4)
        assert.ok(metrics.peak < 1 && metrics.cueRms > .0001 && metrics.scoreRms > .001, JSON.stringify(metrics))
        await writeFile(new URL('ordinary-game-mix.wav', folder), Buffer.concat([header, pcm]))
        item.outputCapture = {seconds:7, sampleRate, ...metrics}
      }
      if (name === 'boss' || name === 'ordinary') {
        await shot(name + '-' + width + 'x' + height)
        await click(togglePause)
        await wait('Math.abs(mix.current().gain-'+level*.38+')<.002')
        await click(togglePause)
        await wait('Math.abs(mix.current().gain-'+level+')<.001')
        assert.equal(await run('mix.current().started'), mix.started)
      }
      if ((name === 'ordinary' || name === 'boss') && width === 1366) {
        Object.assign(item, await verifyRecording(track))
      }
      if (name === 'boss' && width === 1366) {
        await click('.muster-roll .key-portrait')
        await wait('document.querySelector(".scene-shell").dataset.desk==="soldier" && mix.current().track==="boss" && Math.abs(mix.current().gain-'+SCORE_LEVELS.boss*.38+')<.002')
        await click('.scene-menu-key')
        await button('.menu-actions','战报与本地历史')
        await wait('document.querySelector(".scene-shell").dataset.desk==="report" && mix.current().track==="boss" && Math.abs(mix.current().gain-'+SCORE_LEVELS.boss*.38+')<.002')
        assert.equal(await run('mix.current().started'), mix.started)
        await click('.scene-menu-key')
        await run('const slider=document.querySelector(".settings-volume input");slider.value=45;slider.dispatchEvent(new Event("input",{bubbles:true}))')
        await wait('Math.abs(mix.current().master-.45)<.002')
        await run('(()=>{const toggle=document.querySelector(".ui-settings [data-music-switch]"); for(let i=0;i<6;i++) toggle.click()})()')
        await wait('mix.current().active===1 && mix.current().track==="boss"')
        await click('.ui-settings [data-music-switch]')
        await wait('mix.current().active===0')
        await click('.ui-settings [data-music-switch]')
        await wait('mix.current().active===1 && mix.current().track==="boss"')
        const tab = await send('Target.createTarget', { url: 'about:blank', background: false })
        try {
          await wait('document.hidden && mix.current().active===0')
        } finally {
          await send('Target.closeTarget', { targetId: tab.targetId })
          await send('Page.bringToFront')
        }
        await wait('!document.hidden && mix.current().active===1 && mix.current().track==="boss"')
        await click(togglePause)
        item.controls = ['soldier details', 'combat report', 'master volume 45%', 'music off/on', 'hidden tab and return']
      }
      if (name === 'handoff') {
        await wait('mix.current().track==="battle" && mix.current().active===2')
        item.handoff = await run(`(()=>{
          const [outgoing,incoming]=mix.loops.slice(-2)
          return {from:outgoing.track,to:incoming.track,offset:incoming.offset,
            outgoingAge:incoming.time-outgoing.time}
        })()`)
        assert.equal(item.handoff.from, 'boss')
        // Distinguish the decoded performances regardless of MP3 metadata or gain.
        item.handoff.correlation = await run(`(()=>{
          const [a,b]=mix.loops.slice(-2).map(row=>row.source.buffer.getChannelData(0))
          let aa=0,bb=0,ab=0
          for(let i=0;i<Math.min(a.length,b.length);i+=13){aa+=a[i]*a[i];bb+=b[i]*b[i];ab+=a[i]*b[i]}
          return ab/Math.sqrt(aa*bb)
        })()`)
        assert.ok(Math.abs(item.handoff.correlation)<.85)
        assert.ok(item.handoff.outgoingAge>1)
        assert.equal(item.handoff.offset,0)
        await wait('mix.current().track==="battle" && mix.current().active===1')
        item.handoff.overlapSeconds = await run('mix.loops.at(-2).endedAt-mix.loops.at(-1).time')
        assert.ok(item.handoff.overlapSeconds>=.419 && item.handoff.overlapSeconds<.56)
      }
      if (name === 'queen' || name === 'endless') {
        await click('.field-controls button:first-child')
        const phase = name === 'queen' ? 'won' : 'shop'
        await wait('document.querySelector(".scene-shell").dataset.phase===' + JSON.stringify(phase))
        if (phase === 'won') await wait('mix.current().active===0')
        else await wait('mix.current().active===1 && mix.current().track==="camp" && Math.abs(mix.current().gain-'+SCORE_LEVELS.camp+')<.002')
        item.result = phase
        item.finalMix = await run('mix.current()')
      }
      assert.equal(await run('document.documentElement.scrollWidth>innerWidth'), false)
      evidence.push(item)
      console.log(width, height, name, 'wave', save.wave, 'music gain', mix.gain.toFixed(3), 'file', mix.track+'.mp3')
    }
    if (width === 1366) {
      await boot('ordinary')
      console.log('Playing the ordinary score through its full native loop')
      const loop = await run('(' + observeFullLoop + ')()')
      assert.equal(loop.sameVoice, true)
      assert.equal(loop.active, 1)
      assert.ok(loop.observed[0].elapsed < loop.duration && loop.observed[1].elapsed > loop.duration)
      for (const sample of loop.observed) assert.ok(sample.correlation > .995, JSON.stringify(loop))
      evidence.push({width, height, name:'ordinary-full-loop', ...loop})
    }
    assert.deepEqual(errors, [])
    evidence.push({ width, height, browserErrors: [...errors] })
  })
}
await writeFile(new URL('verification.json', folder), JSON.stringify(evidence, null, 2) + '\n')
