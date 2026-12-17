"""破晓举旗 — 52 bars in 4/4, quarter=154. All notes and grooves are original.
Events are eighth:concert-pitch/length. Four chord voices are bass, fifth,
middle and upper. Brass harmony in the final refrain is separately voiced.
"""

BATTLE_CHORDS = {
    'D':'D2 A2 F#3 D4', 'G/B':'B1 G2 D3 G3', 'Em7':'E2 B2 G3 D4',
    'A':'A1 E2 C#3 A3', 'G':'G1 D2 B2 G3', 'C':'C2 G2 E3 G3',
    'Bm':'B1 F#2 D3 B3', 'D/A':'A1 D2 F#3 A3', 'Gm6':'G1 D2 Bb2 E3',
    'Bb':'Bb1 F2 D3 F3', 'A/C#':'C#2 E2 A3 E4', 'D/F#':'F#1 A2 D3 A3',
    'B7':'B1 F#2 D#3 A3', 'E':'E2 B2 G#3 B3', 'A/Cs':'C#2 E2 A3 C#4',
    'F#m':'F#1 C#2 A2 E3', 'Bs':'B1 F#2 E3 B3', 'C#m':'C#2 G#2 E3 B3',
    'G#m':'G#1 D#2 B2 F#3', 'Am':'A1 E2 C3 E3',
}
BATTLE = """
D     0:D4/1.4 3:A3/.7 6:D4/1.6
G/B   0:G4/2.6 4:D4/1.4 7:B3/.8
Em7   0:E4/1.4 3:G4/1 5:B4/2
A     0:A4/2.4 4:E4/.7 5.5:F#4/.65 7:E4/.7
D     0:F#4/1.55 2:A4/.85 3:B4/.85 4:D5/3.4
G/B   0:B4/2.5 3:A4/.85 4:G4/1.6 6:D4/1.6
Em7   0:E4/1.55 2:G4/.85 3:A4/.85 4:B4/2.6 7:G4/.75
A     0:A4/3 4:C#5/.85 5:B4/1.2 7:A4/.8
D     0:F#4/1.55 2:A4/.85 3:B4/.85 4:D5/2.4 7:E5/.75
C     0:G5/2.5 3:E5/.85 4:D5/1.6 6:C5/1.6
G     0:B4/1.65 2:D5/1.45 4:G4/3.2
A     1:A4/1.5 3:B4/.85 4:C#5/2.4 7:E4/.8
Bm    0:F#4/2.65 3:D5/.85 4:C#5/1.65 6:B4/1.65
G     0:D5/2.55 3:B4/.85 4:A4/1.65 6:G4/1.6
Em7   0:E4/.85 1:G4/.85 2:B4/1.45 4:D5/2.6
A     0:C#5/2.6 4:A4/1.5 7:E4/.7
D     .5:A4/1.3 2.5:D5/1.2 5:F#4/1.65
C     0:G4/.8 1:E4/.8 3:C5/2 6:G4/1.3
G/B   .5:B4/1.3 2.5:D5/1.2 5:G4/1.65
D/A   0:A4/.8 1:F#4/.8 3:D5/2 6:E4/1.3
Em7   .5:G4/1.3 2.5:B4/1.2 5:E5/1.65
G     0:D5/.8 1:B4/.8 3:G4/2 6:D4/1.3
Bb    .5:F4/1.3 2.5:Bb4/1.2 5:D5/1.65
A     0:E5/2 3:C#5/.8 4:A4/2.6
Bm    0:D4/3.4 5:F#4/2.4
D/A   0:A4/3.5 5:F#4/2.25
G     0:G4/2.4 3:D4/1.5 6:B3/1.55
Gm6   0:Bb3/2.6 4:E4/3.4
D/F#  0:F#4/3.6 5:A4/2.4
Em7   0:G4/2.5 4:B4/2.4 7:A4/.8
G     0:G4/1.65 2:B4/.8 4:D5/2.5
A     0:A4/1.65 2:C#5/.8 4:E5/2.5
Bm    0:B4/1.65 2:D5/.8 4:F#5/2.5
D/A   0:D5/2.6 4:A4/.7 5:D5/.7 6:F#5/1.5
G     0:B4/2.6 4:D5/.85 5:E5/.85 6:G5/1.5
Em7   0:E5/1.65 2:D5/1.65 4:B4/2.65
Bs    0:F#4/.8 1:B4/1.6 3:C#5/.85 4:E5/2.6
B7    0:D#5/2.5 4:F#4/.7 5:A4/.7 7:B4/.7
E     0:G#4/1.55 2:B4/.85 3:C#5/.85 4:E5/3.5
A/Cs  0:C#5/2.5 3:B4/.85 4:A4/1.65 6:E4/1.65
F#m   0:F#4/1.55 2:A4/.85 3:B4/.85 4:C#5/2.6 7:A4/.8
B7    0:B4/3 4:D#5/.85 5:C#5/1.2 7:B4/.8
E     0:G#4/1.55 2:B4/.85 3:C#5/.85 4:E5/2.4 7:F#5/.8
C#m   0:G#5/3 4:E5/1.55 6:C#5/1.55
A     0:E5/1.6 2:C#5/1.55 4:A4/2.6
G#m   0:B4/1.6 2:D#5/1.55 4:F#5/2.6
F#m   0:A4/.85 1:C#5/.85 2:E5/1.5 4:F#5/2.6
B7    0:D#5/2.6 4:B4/1.5 7:F#4/.75
E     0:E5/3.55 5:B4/1.55
Am    0:C5/2.55 4:A4/2.5
Em7   0:B4/2 3:G4/.85 4:E4/2.5
A/C#  0:A4/2.5 4:E4/.75 6:C#4/2.25
""".strip().splitlines()

# Countermelody on second desk, with some contrary motion and held thirds.
DESCANT = [
    (0,71,3.6,4,68), (0,69,3.6,4,73), (0,69,3.6,4,76), (0,66,3.6,4,69),
    (0,71,3.6,4,80), (0,76,3.6,4,71), (0,73,3.6,4,69), (0,71,3.6,4,75),
    (0,73,3.6,4,69), (0,71,3.6,4,66),
]


def sunrise_charge(bar, chord, phrase, play):
    bass, fifth, middle, top = chord
    half = 24 <= bar < 30
    climb = 30 <= bar < 38
    peak = 38 <= bar < 48
    for at, pitch, held in phrase:
        voice = 'horn' if half or bar < 4 else 'tongue' if held < 1.4 else 'trumpet'
        play(at, voice, pitch, held, .76 if peak else .62, -.09)
    if peak:
        a, p, h, b, q = DESCANT[bar-38]
        play(a+.07,'horn',p,h,.45,.28)
        play(b+.07,'horn',q,3.2,.43,.28)
    elif 4 <= bar < 16 and bar % 4 == 1:
        play(5.05,'horn',top,2.3,.37,.25)

    if half:
        line = [(0,bass,2.8),(4.5,fifth,1.1),(6.5,bass+12,.8)]
    elif peak:
        line = [(0,bass,1.3),(1.5,bass,.85),(3,fifth,.8),(4,bass+12,1.4),
                (5.5,fifth,.8),(7,middle,.85)]
    elif bar % 2:
        line = [(0,bass,1.75),(2.5,fifth,1.12),(4,bass,1.4),(6,bass+12,.75),(7,fifth,.76)]
    else:
        line = [(0,bass,1.45),(1.5,bass,.8),(3,fifth,.83),(4,bass+12,1.7),(6.5,fifth,1.0)]
    for at,pitch,held in line:
        play(at+.022,'bass',pitch,held,.81 if at==0 else .60,-.02)

    if not half:
        offbeats = (1,2.5,4,5,6.5,7.5) if peak or climb else (1.5,3,5.5,7)
        for i,at in enumerate(offbeats):
            play(at,'cello',(middle,fifth+12,top,middle)[i%4],.7,.33 if peak else .26,-.32)
    if half:
        kicks, snares, hats = (0,6.5), (4,), (2,6)
    elif climb:
        kicks, snares, hats = (0,3,4.5,7), (2,6), (0,1.5,2,3,4,5.5,6,7)
    elif peak:
        kicks, snares, hats = (0,1.5,3.5,4,6.5), (2,6), range(8)
    else:
        kicks, snares, hats = (0,3,4.5) if bar%2 else (0,1.5,4,7), (2,6), range(8)
    downbeat, pickup = (.76, .63) if half else (.97, .75)
    snare_level = .57 if half else .84 if peak else .73
    for at in kicks:
        play(at,'kick',36,1.6,downbeat if at==0 else pickup,0)
    for at in snares:
        play(at+.026,'snare',38,1.8,snare_level,.08)
    for at in hats:
        play(at,'hat',42,.8,.26 if at%2==0 else .15,.38)
    if bar in (1,7,13,18,33,40,44):
        play(5.45,'snare',38,.5,.22,.08)
    if bar in (3,15,23,29,35,37,47,51):
        for i,at in enumerate((4.5,5,6,7,7.5)):
            play(at,'tom' if i in (1,3) else 'snare',41 if i<3 else 36,
                 1.1,.39+i*.077,-.24 if i%2 else .15)
    if bar in (0,4,16,30,38,42,48):
        play(0,'crash',49,5.8,.39 if peak else .27,.36)
