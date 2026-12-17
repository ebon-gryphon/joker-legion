"""Stereo sampler and mix for the field score. All takes are project-local CC0 recordings."""
import csv
from collections import defaultdict
from fractions import Fraction
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

BANK = Path(__file__).resolve().parent/'score-samples'
PITCHED = {'bass','horn','trumpet','tongue','cello'}


def render(setting, parse, midi, wrap, rate):
    bpm, meter, bars, chords, orchestrate = setting[:5]
    eighth = 30/bpm
    frames = round(len(bars)*meter*eighth*rate)
    stems = {name:np.zeros((frames,2)) for name in ('kit','bass','brass','strings')}
    rng = np.random.default_rng(15452)
    with (BANK/'takes.csv').open() as stream:
        by_voice = defaultdict(list)
        for row in csv.DictReader(stream):
            by_voice[row['voice']].append((int(row['root_midi']), int(row['layer']), row['take']))
    with np.load(BANK/'field-ensemble.npz', allow_pickle=False) as archive:
        takes = {key:archive[key].astype(float)/32768 for key in archive.files}
    rotations = defaultdict(int)

    @lru_cache(None)
    def pitched_take(key, semitones):
        ratio = Fraction(rate/32000 * 2**(-semitones/12)).limit_denominator(640)
        return resample_poly(takes[key],ratio.numerator,ratio.denominator)

    kick_times = []
    for bar, line in enumerate(bars):
        symbol, phrase = parse(line, meter)
        def play(at, voice, pitch, held, velocity, pan):
            pool = by_voice[voice]
            roots = {r for r,_,_ in pool}
            root = min(roots, key=lambda r:(abs(r-pitch),r)) if voice in PITCHED else 0
            layers = sorted({v for r,v,_ in pool if r == root})
            limits = {'snare':(.28,.80),'hat':(.18,.24),'kick':(.80,.94),'horn':(.40,.60)}
            lo,hi = limits.get(voice,(.52,.73))
            layer = layers[0] if velocity < lo else layers[-1] if velocity >= hi else layers[len(layers)//2]
            group = [key for r,v,key in pool if r==root and v==layer]
            index = (voice,root,layer)
            key = group[rotations[index]%len(group)]
            rotations[index] += 1
            shift = pitch-root if voice in PITCHED else pitch-41 if voice=='tom' else 0
            sound = pitched_take(key,shift)
            gate = eighth*held
            release = {'bass':.084,'cello':.095,'horn':.098,'tongue':.10,'trumpet':.082,
                       'hat':.044,'tom':.16,'kick':.083,'snare':.13,'crash':.32}[voice]
            t = np.arange(min(len(sound),round((gate+release*5)*rate)))/rate
            note = sound[:len(t)] * np.exp(-np.maximum(0,t-gate)/release)
            if voice=='bass':
                # Parallel amp breakup adds audible upper partials to the plucked string.
                note = .65*note + .35*np.tanh(2.9*note)
            if voice=='kick':
                note *= np.exp(-t/.15)
            if voice=='snare':
                note *= np.exp(-t/.27)
            weight = {'bass':.92,'cello':.85,'horn':.79,'trumpet':1.00,'tongue':.94,
                      'kick':1.05,'snare':.92,'hat':.37,'tom':.81,'crash':.62}[voice]
            j = rng.uniform(-.004,.005)
            when = round(((bar*meter+at)*eighth+j)*rate)
            if voice=='kick':
                kick_times.append(when)
            family = 'bass' if voice=='bass' else 'strings' if voice=='cello' else 'brass' if voice in PITCHED else 'kit'
            note *= weight*velocity*rng.uniform(.955,1.035)
            angle = (1+pan)*np.pi/4
            wrap(stems[family][:,0],when,note*np.cos(angle))
            wrap(stems[family][:,1],when,note*np.sin(angle))
        orchestrate(bar,list(map(midi,chords[symbol].split())),phrase,play)

    # A short, internal kick/bass ride. The game audio buses are untouched.
    recovery = .23*np.exp(-np.arange(round(.14*rate))/(.045*rate))
    dip = np.zeros(frames)
    for start in kick_times:
        wrap(dip,start,recovery)
    stems['bass'] *= (1-np.minimum(dip,.25))[:,None]
    mix = sum(stems.values())
    # Short stereo stage reflections around the recorded attacks. Keep low bass centred.
    room_send = .54*stems['brass'] + .70*stems['strings'] + .35*stems['kit']
    room_send = sosfilt(butter(2,[250,5100],fs=rate,btype='bandpass',output='sos'),room_send,axis=0)
    for delay,gain in ((.019,.14),(.036,.115),(.061,.079),(.099,.053),(.151,.025)):
        for side in (0,1):
            mix[:,side] += gain*np.roll(room_send[:,1-side],round((delay+side*.006)*rate))
    # Blend in the clean drum attacks; the parallel bus only rounds their peaks.
    drive = .93/np.quantile(np.abs(mix),.9998)
    return .24*mix + .76*np.tanh(drive*mix)/drive
