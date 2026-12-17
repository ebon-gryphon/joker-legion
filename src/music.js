// Calibrated against the four separately mastered recordings.
export const SCORE_LEVELS = Object.freeze({ title: .27, camp: .185, battle: .215, boss: .205 })
const CROSSFADE_SECONDS = .42

export function createMusic(context,destination=context.destination) {
  const buffers = new Map()
  const bus = context.createGain()
  bus.gain.value = 0
  bus.connect(destination)
  const voices = new Set()
  let wanted = null, decoded = null, active = null, disposed = false

  function bufferFor(scene) {
    if (!buffers.has(scene)) {
      const url = window.__LEGION_ASSETS__?.['music-' + scene] ||
        (import.meta.env?.BASE_URL || './') + 'music/' + scene + '.mp3'
      const pending = fetch(url)
        .then(response => {
          if (!response.ok) throw new Error('无法读取配乐 ' + scene)
          return response.arrayBuffer()
        })
        .then(bytes => context.decodeAudioData(bytes))
        .catch(error => { buffers.delete(scene); throw error })
      buffers.set(scene, pending)
    }
    return buffers.get(scene)
  }

  function retire(voice, seconds) {
    const now = context.currentTime
    if (voice.ending && voice.until <= now + seconds) return
    // Interrupt either an incoming or an outgoing ramp at its current amplitude.
    const fraction = Math.min(1, Math.max(0, (now-voice.began)/(voice.until-voice.began)))
    const current = voice.from + fraction * ((voice.ending ? 0 : 1) - voice.from)
    const param = voice.gain.gain
    param.cancelScheduledValues(now)
    param.setValueAtTime(current, now)
    param.linearRampToValueAtTime(0, now + seconds)
    Object.assign(voice, { began: now, until: now + seconds, from: current, ending: true })
    voice.source.stop(voice.until + .01)
  }

  function startWanted() {
    // A third request during a crossfade waits for the outgoing voice to end.
    // Its onended callback checks the latest selection, never a queued playlist.
    if (disposed || !decoded || voices.size >= 2) return
    if ([...voices].some(voice => voice.track === wanted)) return
    const now = context.currentTime, fade = active ? CROSSFADE_SECONDS : .24
    if (active) retire(active, fade)
    const source = context.createBufferSource(), gain = context.createGain()
    const voice = { track: wanted, source, gain, began: now, until: now+fade, from: 0, ending: false }
    source.buffer = decoded
    source.loop = true
    source.loopEnd = decoded.duration
    source.connect(gain); gain.connect(bus)
    source.onended = () => {
      voices.delete(voice)
      source.disconnect(); gain.disconnect()
      startWanted()
    }
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(1, now + fade)
    source.start(now, 0)
    voices.add(voice)
    active = voice
  }

  function select(track, subdued) {
    if (disposed) return
    const level = track ? SCORE_LEVELS[track] * (subdued ? .38 : 1) : 0
    bus.gain.setTargetAtTime(level, context.currentTime, track ? .11 : .012)
    if (wanted === track) return
    wanted = track
    decoded = null
    if (!track) {
      for (const voice of voices) retire(voice, .06)
      active = null
      return
    }
    bufferFor(track).then(buffer => {
      if (disposed || wanted !== track) return
      decoded = buffer
      startWanted()
    }).catch(() => {
      if (wanted === track) select(null, false)
    })
  }

  return {
    select,
    destroy() {
      disposed = true
      for (const voice of voices) retire(voice, .01)
      bus.disconnect(); buffers.clear()
      decoded = null; active = null
    },
  }
}
