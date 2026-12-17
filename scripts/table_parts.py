"""Two independent chamber scores. Events are written as eighth:note/held-eighths."""

# 幕后的镜子 · F-sharp minor. A 3/4 waltz: an upward minor sixth, a suspended
# appoggiatura, then a disappearing third beat. Strings carry the gallery section.
TITLE_CHORDS = {
    'i': 'F#2 C#3 A3 C#4', 'i/E': 'E2 A2 C#4 F#4', 'IV6': 'D#2 B2 F#3 B3',
    'V': 'C#2 G#2 B3 E#4', 'VI': 'D2 A2 F#3 A3', 'iv': 'B1 F#2 D3 B3',
    'III': 'A2 E3 C#4 E4', 'N': 'G2 D3 B3 D4', 'vii': 'E#2 B2 G#3 D4',
    'ii': 'G#2 D3 B3 F#4', 'VII': 'E2 B2 G#3 D4', 'III/C': 'C#2 A2 C#4 E4',
}
TITLE = """
i    0:C#4/1.5 2:A4/2.75 5:G#4/.65
i/E  0:F#4/3.4 4:E4/.7 5:C#4/.8
IV6  1:B3/.8 2:F#4/1.6 4:D#4/1.4
V    0:E#4/3 4:G#4/1.2
VI   0:A4/2.6 3:F#4/1 4:D5/1.7
iv   0:B4/2.6 3:A4/.8 4:F#4/1.6
vii  1:D4/1 2:B3/2.5 5:G#3/.7
V    0:C#4/4.3
i    .5:C#4/1 2:A4/2 4.5:B4/.7 5.5:C#5/.45
III/C 0:E5/2.6 3:C#5/1.7 5:A4/.65
VI   0:F#4/2 2.5:A4/.7 4:D5/1.6
N    0:B4/2.7 3.5:G4/1.4
iv   0:D5/2.6 3:C#5/1 4:B4/1.7
ii   1:F#4/1.8 3:D4/1.8
V    0:G#4/2.6 3:B4/.8 4:E#4/1.7
i    0:F#4/4.7
III  0:E4/3.65 4:C#4/1.7
VII  0:B3/2.8 3:G#4/2.6
iv   0:F#4/3.7 4:D4/1.65
III/C 0:E4/2.75 3:C#5/2.6
VI   0:A4/3.6 4:F#4/1.65
N    0:G4/4.6 5:B3/.65
ii   0:D4/2.6 3:F#4/1.6 5:A4/.65
V    0:G#4/3.2 4:E#4/1.6
i    0:C#4/1.5 2:A4/2.5 5:C#5/.7
i/E  0:F#5/2.6 3:E5/.8 4:C#5/1.7
VI   1:A4/.8 2:D5/2.6 5:F#4/.75
iv   0:B4/3.6 4:D5/1.5
N    0:D5/2.6 3:B4/.9 4:G4/1.6
vii  1:D4/.8 2:G#4/1.7 4:B3/1.6
V    0:C#4/3.4 4:E#4/.8 5:G#4/.65
V    0:B4/1.8 2:G#4/1.7 4:E#4/2.25
""".strip().splitlines()


def mirror_waltz(bar, chord, phrase, play):
    bass, fifth, inner, high = chord
    gallery = 16 <= bar < 24
    for at, pitch, held in phrase:
        play(at, 'bow' if gallery else 'keys', pitch, held, .27 if gallery else .34, .10)
        if not gallery and held >= 2.5 and bar % 4 in (0, 2):
            play(at+.04, 'glass', pitch+12, held*.64, .107, -.27)
    if gallery:
        # Inside the gallery the waltz changes hands: pulsing keyboard arpeggios
        # underneath a long viola tune, with no three-beat bass figure.
        play(0, 'bow', bass+12, 4.5, .13, -.29)
        for at, note in [(0,fifth),(1.5,inner),(3,high),(5,inner)]:
            play(at, 'keys', note, .89, .15, .32)
    else:
        play(0, 'pizz', bass, 2.25, .33, -.12)
        play(2.06, 'bow', inner, 1.06, .14, -.38)
        play(2.10, 'keys', high, 1.06, .13, .29)
        if bar % 4 != 3:
            play(4.14, 'keys', inner, .86, .15, .30)
            if bar >= 8:
                play(4.17, 'pizz', fifth, .88, .13, -.25)
        if bar in (6, 14, 28):
            play(3, 'glass', high+12, 2.2, .09, .39)
        if bar in (3, 11, 27, 31):
            play(4.7, 'bow', fifth, 1.5, .16, -.36)


# 绘图桌 · G major with C-sharp as a recurrent colour. 5/4 split 3+2.
# Little phrases leave a beat for an answering instrument, sometimes a whole bar.
CAMP_CHORDS = {
    'G6': 'G2 D3 E3 B3', 'Am9': 'A2 E3 G3 B3', 'Bm': 'B2 F#3 A3 D4',
    'D/A': 'A2 D3 F#3 E4', 'Em': 'E2 B2 G3 D4', 'Cmaj': 'C3 G3 B3 E4',
    'G/B': 'B2 D3 G3 A3', 'A9': 'A2 E3 G3 C#4', 'Ds': 'D2 A2 E3 G3',
    'C/D': 'D2 G3 B3 E4', 'F/C': 'C3 F3 A3 E4',
}
CAMP = """
G6   1:B3/1 3:D4/.9 6:A3/2.4
Am9  2:G3/1.7 5:B3/.9 7:E4/1.7
Bm   0:F#4/2.7 5:D4/1.8
D/A  3:E4/1.7 6:A3/1.8
G6   1:B3/1 3:D4/1 6:E4/1.6 8:D4/.8
Em   0:G4/2.4 4:B3/1.7
Cmaj 2:E4/1.7 5:G4/.8 7:B3/1.9
Ds   1:A3/2 6:G3/2
Cmaj 0:E4/3.4 4:B4/1.5 7:A4/1.6
G/B  1:G4/2.5 5:D4/2.6
A9   0:C#4/3.5 4:E4/1.8 7:G4/1.7
C/D  2:B3/2.7 6:E4/2.6
Em   0:D4/2.6 3:G4/1.7 6:B4/2.5
Bm   1:A4/2 4:F#4/2.4 8:D4/1.4
F/C  0:C4/3.6 6:A3/1.7
Ds   3:A3/1.6 6:E4/2.6
G6   1:B3/.9 3:D4/1.1 6:A3/2.2
Am9  0:E4/2.5 4:B3/1.6 7:G3/1.8
Cmaj 2:B3/.8 4:E4/.8 7:G4/1.7
A9   0:C#4/2.6 5:G3/1.8
G/B  1:D4/.9 3:G4/1.7 6:B3/2.4
C/D  2:E4/1.8 6:D4/1.7
G6   0:G3/3.6 6:B3/1.8
Ds   1:E4/1.6 4:A3/1.7 8:D3/2.15
""".strip().splitlines()


def map_room(bar, chord, phrase, play):
    bass, fifth, inner, high = chord
    wind_solo = 8 <= bar < 16
    for at, pitch, held in phrase:
        play(at, 'flute' if wind_solo else 'pizz', pitch, held*.91, .27 if wind_solo else .35, -.17)
    play(.04 if bar % 2 else 0, 'pizz', bass, 2.15, .28, -.13)
    if wind_solo:
        play(3.5, 'pizz', inner, 1.15, .16, .32)
        play(6.5, 'keys', high, 1.65, .11, .23)
        if bar % 4 == 0:
            play(8.5, 'wood', 74, .4, .07, .42)
    else:
        play(6, 'pizz', fifth, 1.54, .19, .06)
        if bar % 4 in (0, 2):
            play(4.5, 'reed', inner, 1.16, .13, .26)
            play(8.25, 'reed', high, 1.36, .13, .26)
        elif bar % 4 == 1:
            play(3.5, 'wood', 72, .42, .08, .32)
            play(8, 'pizz', high, 1.25, .15, .28)
        if bar >= 16 and bar % 2 == 0:
            play(2.1, 'flute', high+12, 2.25, .077, .34)
