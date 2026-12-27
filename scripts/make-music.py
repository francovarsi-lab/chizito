#!/usr/bin/env python3
"""Las tres canciones propias del juego, compuestas y sintetizadas acá (ukelele, bajo, silbido, marimba, palmas): nada de bibliotecas.
  musica-cumple  título, historieta y zona de armado     musica-mesa  cruzar la mesa a escondidas     musica-torta  trepar, bajar, correr
Franco puede pisar cualquiera con <id>.mp3/.wav (borrar el .ogg). Uso: python3 scripts/make-music.py [id…]  (numpy y ffmpeg)
Después: node scripts/audio-probe.mjs --write."""
import subprocess, sys
from functools import lru_cache
import numpy as np

SR = 44100
R = np.random.default_rng(3)
NAMES = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)


def hz(n):  # 'C#4' → Hz
    s = NAMES[n[0]] + (n[1] == '#') - (n[1] == 'b')
    return 440 * 2 ** ((s - 9) / 12 + int(n[-1]) - 4)


def T(d): return np.arange(int(d * SR)) / SR


def filt(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / (1 + (f / hi) ** 4) * (1 - 1 / (1 + (f / lo) ** 4)), len(x))


@lru_cache(None)
def pluck(f, d, bright=0.5, damp=0.996):
    """Cuerda pulsada (Karplus-Strong, por períodos)."""
    n = max(2, round(SR / f))
    y = np.zeros(int(d * SR) + 2 * n + 2)
    e = R.uniform(-1, 1, n)
    for _ in range(int(3 * (1 - bright)) + 1):
        e = (e + np.roll(e, 1)) / 2
    y[1:n + 1] = e
    for i in range(n + 1, len(y) - n, n):
        y[i:i + n] = damp * 0.5 * (y[i - n:i] + y[i - n - 1:i - 1])
    x = np.arange(int(d * SR)) * (f * n / SR)
    y = np.interp(x, np.arange(len(y)), y)
    return y * np.minimum(1, (d - T(d)) / 0.03) / (np.abs(y).max() + 1e-9)


@lru_cache(None)
def whistle(f, d):
    x = T(d)
    p = 2 * np.pi * np.cumsum(f * (1 - 0.05 * np.exp(-x * 40)) * (1 + 0.012 * np.minimum(1, x * 5) * np.sin(2 * np.pi * 5.6 * x))) / SR
    y = np.sin(p) + 0.06 * np.sin(2 * p) + 0.05 * filt(R.standard_normal(len(x)), f * 0.8, f * 1.3)
    return y * np.minimum(1, x / 0.03) * np.minimum(1, (d - x) / 0.05)


@lru_cache(None)
def marimba(f, d=0.6):
    x = T(d)
    return (np.sin(2 * np.pi * f * x) * np.exp(-x * 7) + 0.3 * np.sin(2 * np.pi * f * 3.93 * x) * np.exp(-x * 22) + 0.12 * np.sin(2 * np.pi * f * 9.2 * x) * np.exp(-x * 60)) * np.minimum(1, x / 0.002) * np.minimum(1, (d - x) / 0.02)


@lru_cache(None)
def horn(f, d):
    """Trombón de fiesta: diente de sierra que se abre."""
    x = T(d)
    y = sum(np.sin(2 * np.pi * k * f * x + 0.2 * np.sin(2 * np.pi * 5 * x)) / k * np.exp(-k * (0.25 + 0.3 * np.exp(-x * 9))) for k in range(1, 9))
    return y * np.minimum(1, x / 0.03) * np.minimum(1, (d - x) / 0.06) * 1.6


@lru_cache(None)
def bass(f, d):
    x = T(d)
    return (np.sin(2 * np.pi * f * x) + 0.35 * np.sin(4 * np.pi * f * x) * np.exp(-x * 6) + 0.15 * np.sin(6 * np.pi * f * x) * np.exp(-x * 12)) * np.exp(-x * 2.6) * np.minimum(1, x / 0.006) * np.minimum(1, (d - x) / 0.04)


@lru_cache(None)
def hit(kind):
    d = dict(kick=0.3, clap=0.22, shaker=0.07, snap=0.12, tom=0.35, tick=0.05)[kind]
    x = T(d)
    n = R.standard_normal(len(x))
    if kind == 'kick': return np.sin(2 * np.pi * (48 * x + 90 / 35 * (1 - np.exp(-x * 35)))) * np.exp(-x * 13)
    if kind == 'tom': return np.sin(2 * np.pi * (95 * x + 70 / 25 * (1 - np.exp(-x * 25)))) * np.exp(-x * 11) + 0.08 * n * np.exp(-x * 60)
    if kind == 'clap': return filt(n, 900, 5000) * sum(np.exp(-np.maximum(0, x - a) * 45) * (x >= a) for a in (0, 0.011, 0.022)) * 1.6
    if kind == 'snap': return (filt(n, 1600, 5200) * np.exp(-x * 70) * 3 + np.sin(2 * np.pi * 1900 * x) * np.exp(-x * 90)) * 0.7
    if kind == 'tick': return np.sin(2 * np.pi * 1250 * x) * np.exp(-x * 120) + 0.5 * np.sin(2 * np.pi * 3300 * x) * np.exp(-x * 160)
    return filt(n, 5000, 14000) * np.minimum(1, x / 0.02) * np.exp(-x * 45) * 2


class Song:
    """Pistas en estéreo sobre un bucle exacto: lo que se pasa del final vuelve al principio."""
    def __init__(self, bpm, bars, swing=0.0):
        self.beat = 60 / bpm
        self.swing = swing
        self.n = int(bars * 4 * self.beat * SR)
        self.y = np.zeros((2, self.n))

    def at(self, beat):
        b, f = divmod(beat, 1)
        return (b + (f + self.swing * (f == 0.5))) * self.beat

    def put(self, beat, x, g=1.0, pan=0.0):
        i = (int(self.at(beat) * SR) + np.arange(len(x))) % self.n
        np.add.at(self.y[0], i, x * g * np.sqrt((1 - pan) / 2))
        np.add.at(self.y[1], i, x * g * np.sqrt((1 + pan) / 2))

    def tune(self, line, ins, g, pan=0.0, start=0.0, hold=0.95):
        """'E5:1 -:0.5 G5:0.5 …' (nota:tiempos)"""
        b = start
        for tok in line.split():
            n, d = tok.split(':')
            d = float(d)
            if n != '-': self.put(b, ins(hz(n), round(d * self.beat * hold, 4)), g, pan)
            b += d
        return b

    def strum(self, beat, chord, g, up=False, d=0.5):
        for k, n in enumerate(chord[::-1] if up else chord):
            self.put(beat + k * 0.018 / self.beat, pluck(hz(n), d, 0.7, 0.985), g, -0.25 + 0.12 * k)

    def save(self, name):
        n = self.n  # sala corta, también en bucle
        ir = R.standard_normal((2, int(0.5 * SR))) * np.exp(-T(0.5) * 11)
        ir = np.stack([filt(c, 200, 5000) for c in ir])
        ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
        y = self.y + 0.16 * np.fft.irfft(np.fft.rfft(self.y, n) * np.fft.rfft(ir, n), n)
        y = np.tanh(y / np.quantile(np.abs(y), 0.999) * 1.1) * 0.9
        pcm = (y.T * 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libvorbis', '-q:a', '3', f'public/assets/sounds/{name}.ogg'], input=pcm, check=True)
        print(name, round(n / SR, 1), 's')


UKE = dict(C=['G4', 'C4', 'E4', 'C5'], Am=['A4', 'C4', 'E4', 'A4'], F=['A4', 'C4', 'F4', 'A4'], G=['G4', 'D4', 'G4', 'B4'], Em=['G4', 'E4', 'G4', 'B4'], D=['A4', 'D4', 'F#4', 'A4'], Bm=['B4', 'D4', 'F#4', 'B4'], A=['A4', 'C#4', 'E4', 'A4'], E7=['G#4', 'D4', 'E4', 'B4'], Dm=['A4', 'D4', 'F4', 'A4'])
ROOT = dict(C='C2', Am='A1', F='F2', G='G2', Em='E2', D='D2', Bm='B1', A='A1', E7='E2', Dm='D2')
FIFTH = dict(C='G2', Am='E2', F='C2', G='D2', Em='B1', D='A1', Bm='F#2', A='E2', E7='B1', Dm='A1')


def cumple():
    """Fiesta en casa: ukelele, bajo que salta, palmas y alguien que silba."""
    s = Song(112, 16, 0.08)
    for i, c in enumerate('C Am F G C Am F G F G Em Am F G C C'.split()):
        b = i * 4
        for q, up, g in [(0, 0, 1), (1, 0, .8), (1.5, 1, .6), (2.5, 1, .65), (3, 0, .85), (3.5, 1, .6)]: s.strum(b + q, UKE[c], .24 * g, up)
        s.put(b, bass(hz(ROOT[c]), 1.0), .8); s.put(b + 2, bass(hz(FIFTH[c]), .8), .7)
        if i % 4 == 3: s.put(b + 3, bass(hz(ROOT[c]) * 1.122, .4), .55)
        for q in (0, 2): s.put(b + q, hit('kick'), .55)
        for q in (1, 3): s.put(b + q, hit('clap'), .26, .3)
        for q in range(8): s.put(b + q / 2, hit('shaker'), .16 if q % 2 else .1, .5)
    a = 'E5:1 G5:0.5 E5:0.5 D5:1 C5:1  -:0.5 A4:0.5 C5:0.5 D5:0.5 E5:2  F5:1 A5:0.5 F5:0.5 E5:1 D5:1  G5:1.5 F5:0.5 D5:2 '
    b = 'E5:1 G5:0.5 E5:0.5 D5:1 C5:1  -:0.5 A4:0.5 C5:0.5 D5:0.5 C5:2  F5:1 E5:0.5 F5:0.5 A5:1 G5:1  B5:1 A5:1 G5:2 '
    c = 'A5:1.5 G5:0.5 F5:1 E5:1  G5:1.5 F5:0.5 E5:1 D5:1  E5:1 G5:1 B5:1 G5:1  C6:1.5 B5:0.5 A5:2 '
    d = 'A5:1 G5:0.5 F5:0.5 E5:1 F5:1  G5:1 F5:0.5 E5:0.5 D5:1 B4:1  C5:1.5 E5:0.5 G5:1 E5:1  C5:2 -:2'
    s.tune(a + b + c + d, whistle, .2, .15)
    s.tune((a + b).replace('5:', '6:').replace('4:', '5:'), lambda f, _: marimba(f / 2), .16, -.4)
    s.save('musica-cumple')


def mesa():
    """En puntas de pie: contrabajo pellizcado, chasquidos y una marimba que se asoma."""
    s = Song(104, 16, 0.14)
    walk = dict(Am='A2:1 C3:1 E3:1 C3:1', E7='E2:1 G#2:1 B2:1 D3:1', Dm='D3:1 F3:1 A2:1 F2:1', F='F2:1 A2:1 C3:1 A2:1', C='C3:1 E3:1 G2:1 E2:1')
    for i, c in enumerate('Am Am Dm Am Am F E7 E7 Am C F E7 Dm Am E7 Am'.split()):
        b = i * 4
        s.tune(walk[c], lambda f, d: pluck(f, d + .15, .35, .994), .75, 0, b)
        for q in (1, 3): s.put(b + q, hit('snap'), .3, .35)
        for q in (0, 1.5, 2, 3.5): s.put(b + q, hit('tick'), .1, -.5)
        for q in (1.5, 3.5): s.strum(b + q, UKE[c], .13, True, .16)
        s.put(b, hit('kick'), .3)
    a = 'A4:0.5 -:0.5 C5:0.5 B4:0.5 A4:0.5 -:1.5  E5:0.5 -:0.5 D5:0.5 C5:0.5 A4:0.5 -:1.5  F5:0.5 -:0.5 E5:0.5 D5:0.5 A4:0.5 -:0.5 D5:1  C5:0.5 -:3.5 '
    b = 'A4:0.5 -:0.5 C5:0.5 E5:0.5 A5:0.5 -:1.5  A5:0.5 G5:0.5 F5:0.5 -:0.5 C5:0.5 -:1.5  B4:0.5 -:0.5 D5:0.5 -:0.5 G#5:0.5 -:0.5 F5:0.5 E5:0.5  -:4 '
    c = 'E5:0.5 -:0.5 E5:0.5 -:0.5 A5:0.5 G5:0.5 E5:1  G5:0.5 -:0.5 E5:0.5 -:0.5 C5:1 -:1  A5:0.5 -:0.5 F5:0.5 C5:0.5 A4:0.5 -:1.5  G#4:0.5 B4:0.5 D5:0.5 E5:0.5 -:2 '
    d = 'F5:0.5 -:0.5 D5:0.5 A4:0.5 F4:0.5 -:1.5  E5:0.5 -:0.5 C5:0.5 A4:0.5 E4:0.5 -:1.5  D5:0.5 C5:0.5 B4:0.5 G#4:0.5 E4:0.5 -:1.5  A4:0.5 -:3.5'
    s.tune(a + b + c + d, lambda f, _: marimba(f), .5, .2)
    s.tune(c + d, lambda f, d: whistle(f, d), .07, -.4, 32)
    s.save('musica-mesa')


def torta():
    """La hazaña: rasgueo rápido, tambores y un trombón que empuja."""
    s = Song(144, 24)
    prog = 'D D G A D Bm G A Bm G D A Bm G A A G A D Bm G A D D'.split()
    for i, c in enumerate(prog):
        b = i * 4
        for q in range(8): s.strum(b + q / 2, UKE[c], (.24 if q in (0, 3, 6) else .13), q % 2 == 1, .25)
        for q in (0, 1.5, 2, 3): s.put(b + q, bass(hz(ROOT[c] if q != 3 else FIFTH[c]), .4), .8)
        for q in (0, 1.5, 2): s.put(b + q, hit('kick'), .7)
        for q in (1, 3): s.put(b + q, hit('clap'), .34, .1)
        for q in range(8): s.put(b + q / 2, hit('shaker'), .17, .5)
        if i % 4 == 3:
            for k in range(4): s.put(b + 2 + k / 2, hit('tom'), .55 + .1 * k, -.3 + .2 * k)
    a = 'D4:1 F#4:0.5 A4:1.5 F#4:1  A4:1 B4:0.5 A4:0.5 F#4:2  G4:1 B4:0.5 D5:1.5 B4:1  A4:3 -:1 '
    b = 'D5:1 A4:0.5 F#4:1.5 A4:1  B4:1.5 A4:0.5 F#4:2  G4:1 A4:1 B4:1 D5:1  C#5:2 A4:2 '
    c = 'B4:1.5 D5:0.5 F#5:2  G5:1 F#5:0.5 E5:0.5 D5:2  F#5:1.5 E5:0.5 D5:1 A4:1  C#5:3 -:1  B4:1.5 D5:0.5 F#5:2  G5:1 A5:1 B5:1 G5:1  A5:4  -:4 '
    d = 'G4:1 B4:1 D5:1 B4:1  A4:1 C#5:1 E5:1 C#5:1  F#5:1.5 E5:0.5 D5:2  D5:1 C#5:1 B4:2  G4:1 B4:0.5 D5:1.5 G5:1  A5:1 G5:0.5 E5:0.5 C#5:2  D5:3 -:1  -:4'
    end = s.tune(a + b, horn, .26, -.1)
    end = s.tune(c, lambda f, d: whistle(f, d), .2, .15, end)
    s.tune(c, lambda f, _: marimba(f), .3, -.3, 32)
    s.tune(d, horn, .24, -.1, end)
    s.tune(d, lambda f, d: whistle(f * 2, d), .1, .2, end)
    s.save('musica-torta')


S = dict(zip(('musica-cumple', 'musica-mesa', 'musica-torta'), (cumple, mesa, torta)))
for name in sys.argv[1:] or S: S[name]()
