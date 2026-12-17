# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy", "imageio-ffmpeg"]
# ///
"""Render Joker Legion's written parts with the corresponding instrument ensemble. Run with uv run scripts/compose-score.py."""
import argparse
import re
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, oaconvolve, sosfilt

from combat_parts import BOSS, BOSS_CHORDS, black_seal
from standard_battle import BATTLE, BATTLE_CHORDS, sunrise_charge
from battle_ensemble import render as render_field_ensemble
from table_parts import TITLE, TITLE_CHORDS, CAMP, CAMP_CHORDS, mirror_waltz, map_room

ROOT = Path(__file__).resolve().parents[1]
RATE = 44100
TAU = 2 * np.pi

# Quarter-note BPM, eighths per measure, independent score and instrumentation,
# dry RMS target and room return. Transport timing is not used by the game.
SCORES = {
    'title': (84, 6, TITLE, TITLE_CHORDS, mirror_waltz, .125, .98),
    'camp': (92, 10, CAMP, CAMP_CHORDS, map_room, .100, .48),
    'battle': (154, 8, BATTLE, BATTLE_CHORDS, sunrise_charge, .138, 0),
    'boss': (90, 7, BOSS, BOSS_CHORDS, black_seal, .150, .82),
}


def midi(note):
    name, accidental, octave = re.fullmatch(r'([A-G])([#b]?)(\d)', note).groups()
    degree = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[name]
    return 12 * (int(octave) + 1) + degree + {'': 0, '#': 1, 'b': -1}[accidental]


def filtered_noise(rng, t, frequencies):
    noise = rng.standard_normal(len(t))
    return sosfilt(butter(2, frequencies, fs=RATE, btype='bandpass', output='sos'), noise)


def instrument(voice, pitch, length, rng):
    """A dry, articulated mono note, including its release into the room."""
    f = 440 * 2 ** ((pitch - 69) / 12)
    tail = {'keys': .82, 'pizz': .28, 'reed': .18, 'bow': .32, 'bell': 1.25,
            'drum': .22, 'brush': .12}[voice]
    t = np.arange(round((length + tail) * RATE)) / RATE
    gate = np.maximum(t - length, 0)
    phase = TAU * f * t
    if voice in ('keys', 'pizz', 'bell'):
        ratios, weights = {
            'keys': ([1, 2.001, 3.007, 4.014, 5.027, 7.06], [1, .49, .22, .12, .067, .024]),
            'pizz': ([1, 2.002, 3.008, 4.019, 5.03, 6.05], [1, .55, .31, .11, .13, .038]),
            'bell': ([1, 2.006, 3.97, 5.43], [1, .31, .24, .075]),
        }[voice]
        decay = {'keys': 1.35, 'pizz': .53, 'bell': 1.75}[voice]
        note = np.zeros_like(t)
        for r, w in zip(ratios, weights):
            partial = np.sin(phase * r)
            if voice == 'keys':
                partial = .76 * partial + .24 * np.sin(phase * r * 1.0017)
            note += w * partial * np.exp(-t * (1 + .51 * (r - 1)) / decay)
        if voice != 'bell':
            note += .19 * filtered_noise(rng, t, [370, 3200]) * np.exp(-t / .014)
        attack = .003 if voice == 'pizz' else .007
        return note * (1-np.exp(-t/attack)) * np.exp(-gate/(tail/7))
    if voice in ('reed', 'bow'):
        bowed = voice == 'bow'
        vibrato = (1-np.exp(-t/.28)) * .0028 * np.sin(TAU*rng.uniform(4.4,5.4)*t)
        phase = TAU * f / RATE * np.cumsum(1 + vibrato - .004*np.exp(-t/.025))
        weights = ([1, .53, .39, .23, .18, .12, .08, .055, .032] if bowed else
                   [1, .105, .44, .075, .17, .038, .076, .023, .038])
        note = np.zeros_like(t)
        for h, w in enumerate(weights, 1):
            # Two gently detuned desks of strings, or one centred air column.
            tone = np.sin(h*phase)
            if bowed:
                tone = .55*tone + .45*np.sin(h*(phase*1.0023 + .45))
            note += w*tone
        attack = .083 if bowed else .042
        breath = filtered_noise(rng, t, [550, 2450])
        env = (1-np.exp(-t/attack)) * np.exp(-gate/(tail/7))
        return (note + .07*breath) * env * (.88+.12*np.sin(t*3.4+rng.uniform(0,3)))
    if voice == 'drum':
        membrane = np.sin(TAU*(59*t + 1.3*(1-np.exp(-t/.023))))*np.exp(-t/.105)
        rim = np.sin(TAU*139*t)*np.exp(-t/.048)
        note = membrane+.27*rim+.54*filtered_noise(rng,t,[130,1500])*np.exp(-t/.031)
    else:
        note = filtered_noise(rng,t,[670,4500])*np.exp(-t/.042)
        note += .22*np.sin(TAU*242*t)*np.exp(-t/.032)
    return note * (1-np.exp(-t/.002))


def add_wrapped(bus, start, samples):
    start %= len(bus)
    split = min(len(samples), len(bus)-start)
    bus[start:start+split] += samples[:split]
    bus[:len(samples)-split] += samples[split:]


def room(mix, level):
    """Stereo early reflections and a short diffuse tail; wrap the tail over bar one."""
    rng = np.random.default_rng(411)
    t = np.arange(int(.94*RATE)) / RATE
    result = mix.copy()
    for side in range(2):
        ir = filtered_noise(rng,t,[180,3900]) * np.exp(-t/.147)
        ir[:int(.024*RATE)] = 0
        ir *= .17 / np.sqrt(np.sum(ir*ir))
        for delay, level in [(0.026,.103),(.043,.083),(.069,.058),(.109,.037)]:
            ir[int((delay+.006*side)*RATE)] += level
        wet = oaconvolve(.67*mix[:,side]+.33*mix[:,1-side],ir)
        add_wrapped(result[:,side],0,level*wet[:len(mix)])
        add_wrapped(result[:,side],0,level*wet[len(mix):])
    return result


def play_note(voice, pitch, length, rng):
    """Original wind/brass articulations and struck membranes; no sampled instruments."""
    if voice in ('glass', 'wood', 'flute'):
        f = 440 * 2 ** ((pitch-69)/12)
        t = np.arange(round((length+.65)*RATE))/RATE
        phase = TAU*f*t
        if voice == 'wood':
            skin = np.sin(phase)*np.exp(-t/.023) + .38*np.sin(phase*2.74)*np.exp(-t/.011)
            return (1-np.exp(-t/.0018))*skin
        if voice == 'glass':
            ring = sum(w*np.sin(phase*r)*np.exp(-t/d) for r,w,d in
                       [(1,.85,.84), (2.004,.34,.44), (3.11,.19,.19), (5.72,.083,.12)])
            return ring*(1-np.exp(-t/.005))*np.exp(-np.maximum(t-length,0)/.105)
        phase += .05*np.sin(TAU*4.8*t)*(1-np.exp(-t/.28))
        air = filtered_noise(rng,t,[880,2750])
        tube = np.sin(phase)+.18*np.sin(2*phase)+.056*np.sin(3*phase)
        return (tube+.085*air)*(1-np.exp(-t/.036))*np.exp(-np.maximum(t-length,0)/.042)
    if voice not in ('bassoon', 'horn', 'muted', 'spiccato', 'snare', 'kettle'):
        return instrument(voice, pitch, length, rng)
    f = 440 * 2 ** ((pitch-69)/12)
    t = np.arange(round((length + (.66 if voice == 'kettle' else .23))*RATE))/RATE
    noise = lambda band: filtered_noise(rng, t, band)
    if voice == 'kettle':
        f = np.clip(f, 54, 130)
        phase = TAU*f*(t + .007*(1-np.exp(-t/.031)))
        skin = sum(w*np.sin(r*phase)*np.exp(-t/tau) for r,w,tau in
                   [(1,1,.22), (1.50,.43,.17), (2.03,.21,.11), (2.65,.14,.09)])
        mallet = .43*noise([170,1300])*np.exp(-t/.026)
        return (skin+mallet)*(1-np.exp(-t/.0025))
    if voice == 'snare':
        body = .40*np.sin(TAU*192*t)*np.exp(-t/.056) + .16*np.sin(TAU*298*t)*np.exp(-t/.038)
        wires = 1.23*noise([1150,5600])*np.exp(-t/.067) + .45*noise([340,1780])*np.exp(-t/.036)
        return (body+wires)*(1-np.exp(-t/.0019))
    # The horn opens over the attack; the bassoon carries a separate nasal formant.
    # Each new bow stroke changes phase and desk tuning slightly.
    attack, release, vibrato = {
        'bassoon': (.022,.031,.0020), 'horn': (.046,.055,.0012),
        'muted': (.018,.035,.0008), 'spiccato': (.011,.025,.0014),
    }[voice]
    sweep = .006*np.exp(-t/.025)
    pitch_curve = 1-sweep+vibrato*(1-np.exp(-t/.22))*np.sin(TAU*rng.uniform(4.5,5.5)*t)
    phase = TAU*f*np.cumsum(pitch_curve)/RATE
    tone = np.zeros_like(t)
    opening = 1-np.exp(-t/.065)
    for h in range(1, 15):
        hz = f*h
        if voice == 'bassoon':
            weight = (1.1 if h%2 else .48)/h + .26*np.exp(-((hz-540)/250)**2)/np.sqrt(h)
            partial = np.sin(h*phase)
        elif voice == 'spiccato':
            weight = (1+.62*np.exp(-((hz-1300)/650)**2))/h**1.20
            partial = .64*np.sin(h*phase) + .36*np.sin(h*phase*1.0021 + .28*h)
        else:
            center = 1250 if voice == 'muted' else 630
            weight = (1+.84*np.exp(-((hz-center)/350)**2))/h**1.28
            partial = np.sin(h*phase) * (.48+.52*opening**(h/4)) if h>1 else np.sin(phase)
        tone += weight*partial
    breath = noise([600,2700])*(.025+.12*np.exp(-t/.026))
    env = (1-np.exp(-t/attack))*np.exp(-np.maximum(t-length,0)/release)
    if voice == 'spiccato':
        env *= .40+.60*np.exp(-t/.084)
    return (tone+breath)*env


def read_measure(line, eighths):
    symbol, *events = line.split()
    phrase = []
    for token in events:
        offset, note = token.split(':')
        pitch, length = note.split('/')
        at, held = float(offset), float(length)
        # Pickups may ring across the following bar.
        if not (0 <= at < eighths and held > 0):
            raise ValueError(token)
        phrase.append((at, midi(pitch), held))
    return symbol, phrase


def arrange(scene):
    bpm, meter, score, chords, orchestration, target, room_level = SCORES[scene]
    if scene == 'battle':
        signal = render_field_ensemble(SCORES[scene], read_measure, midi, add_wrapped, RATE)
    else:
        eighth = 30/bpm
        rng = np.random.default_rng({'title': 601, 'camp': 702, 'boss': 904}[scene])
        mix = np.zeros((round(len(score)*meter*eighth*RATE), 2))
        for bar, line in enumerate(score):
            symbol, phrase = read_measure(line, meter)
            def play(at, voice, pitch, held, level, pan):
                start = round(((bar*meter+at)*eighth+rng.uniform(.001,.007))*RATE)
                note = play_note(voice, pitch, held*eighth, rng)
                strength = level*rng.uniform(.95,1.045)
                angle = (1+pan)*np.pi/4
                add_wrapped(mix[:,0],start,note*strength*np.cos(angle))
                add_wrapped(mix[:,1],start,note*strength*np.sin(angle))
            orchestration(bar, list(map(midi,chords[symbol].split())), phrase, play)
        signal = room(mix, room_level)
    signal -= signal.mean(axis=0)
    # Preserve the wrapped note and room tails, with a short zero crossing for
    # MP3 decoders that resample the first and last frames against zero padding.
    splice = np.sin(np.linspace(0, np.pi/2, round(.002*RATE)))[:,None]**2
    signal[:len(splice)] *= splice
    signal[-len(splice):] *= splice[::-1]
    signal *= min(target/np.sqrt(np.mean(signal**2)), .83/np.max(np.abs(signal)))
    return signal


def encode(path, stereo, tmp):
    pcm = np.round(np.clip(stereo,-.999,.999)*32767).astype('<i2')
    wavfile.write(tmp,RATE,pcm)
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y',
                    '-i',str(tmp),'-codec:a','libmp3lame','-q:a','3','-map_metadata','-1',
                    str(path)],check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scenes', nargs='*', help='Tracks to render. Omit to render all four tracks and the audition.')
    requested = parser.parse_args().scenes
    scenes = requested or ['title', 'camp', 'battle', 'boss']
    if set(scenes) - {'title','camp','battle','boss'}:
        parser.error('Unknown track')
    tracks = ROOT/'public'/'music'
    tracks.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        tmp = Path(temp)/'render.wav'
        excerpts = []
        for scene in scenes:
            signal = arrange(scene)
            encode(tracks/(scene+'.mp3'),signal,tmp)
            if not requested:
                excerpts.append(signal[:12*RATE].copy())
        if excerpts:
            # Preview each independent introduction; no score inherits another's phase.
            fade = np.linspace(0, 1, round(.45*RATE))[:,None]
            preview = excerpts[0]
            for incoming in excerpts[1:]:
                preview[-len(fade):] = preview[-len(fade):]*(1-fade) + incoming[:len(fade)]*fade
                preview = np.concatenate((preview,incoming[len(fade):]))
            preview[-len(fade):] *= 1-fade
            (ROOT/'output').mkdir(exist_ok=True)
            encode(ROOT/'output'/'暗线-配乐试听.mp3',preview,tmp)


if __name__ == '__main__':
    main()
