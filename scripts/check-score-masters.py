# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "scipy", "imageio-ffmpeg"]
# ///
"""Check the encoded releases and compare written eight-bar passages across scores."""
import hashlib
import itertools
import json
import re
import runpy
import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from scipy.signal import butter, sosfilt

ROOT = Path(__file__).resolve().parents[1]
composer = runpy.run_path(str(ROOT/'scripts'/'compose-score.py'))
rate = composer['RATE']
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()


def written_passages(name, setting):
    _, meter, score, _, _, _, _ = setting
    bars = [composer['read_measure'](line, meter) for line in score]
    roman = {'i':'F#','IV6':'B','V':'C#','VI':'D','iv':'B','III':'A','N':'G','vii':'E#','ii':'G#','VII':'E'}
    signatures = {key:set() for key in ('melody', 'roots', 'rhythm')}
    for start in range(len(bars)):
        notes, roots, onsets = [], [], []
        for step in range(8):
            symbol, events = bars[(start+step) % len(bars)]
            root = roman[symbol.split('/')[0]] if name == 'title' else re.match(r'[A-G][#b]?', symbol)[0]
            roots.append(composer['midi'](root+'3'))
            for at, pitch, held in events:
                notes.append(pitch)
                onsets.append(round(step+at/meter, 5))
        # Transposition and uniform tempo changes do not alter these signatures.
        signatures['melody'].add(tuple(np.diff(notes)))
        signatures['roots'].add(tuple(np.diff(roots) % 12))
        signatures['rhythm'].add(tuple(onsets))
    return signatures


def decibels(rms):
    return round(20*np.log10(max(rms, 1e-12)), 2)


def check_file(name, setting):
    bpm, meter, score = setting[:3]
    path = ROOT/'public'/'music'/(name+'.mp3')
    command = [ffmpeg,'-nostdin','-hide_banner','-i',str(path)]
    stats = subprocess.run(command+['-af','loudnorm=print_format=json','-f','null','-'],
                           check=True, capture_output=True, text=True).stderr
    loudness = json.loads(stats[stats.rindex('{'):stats.rindex('}')+1])
    pcm = subprocess.check_output(command+['-f','f32le','-'],stderr=subprocess.DEVNULL)
    x = np.frombuffer(pcm,np.float32).reshape(-1,2).astype(np.float64)
    assert np.isfinite(x).all() and len(x) == round(len(score)*meter*30/bpm*rate)
    near = np.concatenate((x[-4410:], x[:4410]))
    seam = abs(x[0]-x[-1])
    assert np.all(seam < np.quantile(abs(np.diff(near,axis=0)),.99,axis=0)), (name,seam)
    rms = lambda samples: np.sqrt(np.mean(samples**2))
    edges = [decibels(rms(window)) for window in (x[:441], x[-441:])]
    dc = float(np.max(abs(x.mean(axis=0))))
    air = decibels(rms(sosfilt(butter(6,12000,fs=rate,btype='highpass',output='sos'),x,axis=0)))
    true_peak = float(loudness['input_tp'])
    assert true_peak < -1 and min(edges) > -48 and dc < .001 and air < -50
    return {'bars':len(score),'seconds':len(x)/rate,'quarterBpm':bpm,
            'integratedLUFS':float(loudness['input_i']),'truePeakDbTP':true_peak,
            'rangeLU':float(loudness['input_lra']), 'maxChannelDC':dc,'above12kDbFS':air,
            'loopEdgeRmsDbFS':edges,'seamStep':seam.tolist(),
            'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}


def main():
    scores = composer['SCORES']
    signatures = {name:written_passages(name,setting) for name,setting in scores.items()}
    for first, second in itertools.combinations(scores,2):
        for key, phrases in signatures[first].items():
            assert not phrases.intersection(signatures[second][key]), (first,second,key)
    report = {name:check_file(name,setting) for name,setting in scores.items()}
    assert len({r['sha256'] for r in report.values()}) == 4
    folder = ROOT/'output'/'score-pack'
    folder.mkdir(parents=True, exist_ok=True)
    (folder/'mastering.json').write_text(json.dumps(report,indent=2)+'\n')
    for name,item in report.items():
        print(f"{name:6} {item['seconds']:.3f}s  {item['integratedLUFS']:.2f} LUFS  {item['truePeakDbTP']:.2f} dBTP")
    print('All six score pairings have distinct eight-bar melody, harmonic-root and onset sequences.')


if __name__ == '__main__':
    main()
