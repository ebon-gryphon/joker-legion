"""Field scores, independently composed. Pitch events use eighth-note offsets."""

# 黑印裁决 · C Phrygian. 7/8 (2+2+3). Falling Gb–F–Eb–Db over an
# unmoving C. Six-bar summons, eight-bar argument, six-bar vigil, six-bar
# judgment and a four-bar low-string exit. Deliberately no regular snare backbeat.
BOSS_CHORDS = {
    'C': 'C2 G2 Eb3 C4', 'Db/C': 'C2 Ab2 Db3 F3', 'Gb': 'Gb1 Db2 Bb2 Gb3',
    'Fm': 'F2 C3 Ab3 Eb4', 'Db': 'Db2 Ab2 F3 C4', 'Ab': 'Ab1 Eb2 C3 G3',
    'Eb/Bb': 'Bb1 Eb2 G3 Bb3', 'Gdim': 'G1 Db2 Bb2 F3', 'Eb': 'Eb2 Bb2 Gb3 Bb3',
    'Bb': 'Bb1 F2 Db3 Ab3', 'C/G': 'G1 C2 Eb3 G3', 'Gb/C': 'C2 Gb2 Bb2 Db3',
}
BOSS = """
C     0:Gb3/1.7 2:F3/1.25 4:Eb3/.8 5:Db3/1.85
Db/C  0:C3/4.6
Gb    2:Db3/1.6 4:Gb3/2.7
Fm    0:Ab3/2.6 4:F3/2.4
Db    1:C4/.85 2:Ab3/1.6 4:F3/2.65
Gdim  0:Db3/3.5 5:G2/1.7
Ab    0:Eb4/2.4 3:C4/.9 5:G3/1.6
Eb/Bb 1:Bb3/1.65 4:G3/2.7
Db    0:Ab3/.85 1:Ab3/1.65 4:F4/2.4
Gb    0:Db4/2.7 4:Bb3/2.6
Fm    0:C4/1.65 2:Eb4/1.65 5:Ab3/1.6
Bb    0:F3/2.7 4:Db4/2.6
Gb/C  0:Gb3/1.7 2:F3/.9 4:Db3/2.6
C     0:Eb3/3.7 5:C3/1.7
Db/C  1:Db4/3.4 5:C4/1.6
C     0:G3/4.6
Fm    2:Ab3/1.65 4:C4/2.65
Eb    0:Bb3/3.6 5:Gb3/1.65
Db    1:F3/2.65 5:Db3/1.65
Gdim  0:Bb2/4.65
C     0:Gb3/1.7 2:F3/1.3 4:Eb3/.8 5:Db3/1.85
Gb/C  0:C3/2.6 4:Gb3/2.6
Ab    0:C4/1.65 2:Eb4/1.65 5:Ab3/1.6
Fm    0:F4/2.7 4:Eb4/.8 5:C4/1.7
Db    0:Db4/2.7 4:Ab3/2.65
Gdim  0:G3/1.7 2:F3/.85 4:Db3/2.7
Bb    1:F3/2.65 5:Db3/1.65
Gb    0:Gb2/2.65 4:Bb2/2.6
C/G   0:Eb3/3.65 5:G2/1.65
Db/C  0:Db3/2.6 4:Ab2/1.5 6:C3/1.25
""".strip().splitlines()


def black_seal(bar, chord, phrase, play):
    bass, fifth, inner, high = chord
    vigil = 14 <= bar < 20
    verdict = 20 <= bar < 26
    for at, pitch, held in phrase:
        voice = 'bow' if vigil or bar >= 26 or (6 <= bar < 14 and bar % 2) else 'horn'
        play(at, voice, pitch, held, .31 if vigil else .37, .13)
        if verdict and at == 0:
            play(.045, 'bow', pitch-12, held*.87, .20, -.38)
    if vigil:
        # Pull the drum and horn completely out. A minor second rings in the gap.
        play(0, 'bow', bass+12, 3.15, .17, -.30)
        if bar % 2 == 0:
            play(4.2, 'bell', high+12, 1.8, .077, .36)
            play(4.34, 'glass', high+13, 1.4, .037, -.27)
    else:
        play(0, 'bow', bass, 3.4 if bar % 2 else 1.75, .31, -.28)
        if bar < 6 or verdict:
            play(0, 'kettle', bass, 1.8, .50, -.08)
            play(4, 'kettle', fifth, 1.25, .32, .19)
            if bar % 3 == 0:
                play(2, 'pizz', bass+12, .94, .26, -.22)
        elif bar < 14:
            play(2, 'kettle', fifth, 1.16, .34, .16)
            play(5, 'bow', inner, 1.84, .20, -.34)
        else:
            play(4.1, 'pizz', fifth, 1.5, .28, -.06)
        if bar in (0,5,12,20,25):
            play(4.03, 'bell', high+6, 2.1, .093, .37)
        if verdict:
            play(4.04, 'horn', inner, 2.4, .15, -.17)
        if bar in (3, 9, 13, 24, 29):
            play(5.55, 'bow', fifth+12, 1.85, .16, -.4)
