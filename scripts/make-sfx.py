#!/usr/bin/env python3
"""Efectos de sonido hechos por síntesis física (madera por modos, crujido por granos, golpes por capas, sala corta).
No usa bibliotecas de sonidos: todo es nuestro. Franco puede pisar cualquiera grabando <id>.wav/.ogg/.mp3.
Uso:  python3 scripts/make-sfx.py [id ...]     (numpy, scipy y ffmpeg)
Después: node scripts/audio-probe.mjs --write  (mide y nivela)."""
import subprocess, sys, zlib
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100
R = np.random.default_rng(7)

def t(d): return np.arange(int(d * SR)) / SR
def noise(d): return R.standard_normal(int(d * SR))
def band(x, lo, hi, o=2): return sosfilt(butter(o, [max(20, lo), min(hi, 20000)], 'band', fs=SR, output='sos'), x)
def low(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def high(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def env(d, a, k): x = t(d); return np.minimum(1, x / max(a, 1e-4)) * np.exp(-x * k)
def norm(x): return x / (np.max(np.abs(x)) + 1e-9)
def mix(*parts):
    """(señal, demora s, ganancia) …"""
    n = max(int(dl * SR) + len(x) for x, dl, _ in parts)
    y = np.zeros(n)
    for x, dl, g in parts:
        i = int(dl * SR); y[i:i + len(x)] += x * g
    return y
def thump(d, f0, f1, k, drive=1.5):
    """Cuerpo del golpe: tono grave que cae rápido, saturado."""
    x = t(d); f = f1 + (f0 - f1) * np.exp(-x * 38)
    return np.tanh(drive * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * k))
def snap(d, lo, hi, k): return norm(band(noise(d), lo, hi)) * env(d, 0.0006, k)
def modes(d, f, ratios, k, amps=None):
    """Objeto que resuena (madera, campana): suma de modos con su caída."""
    x = t(d); y = np.zeros(len(x))
    for i, r in enumerate(ratios):
        a = (amps[i] if amps else 1 / (1 + i * 0.7)); y += a * np.sin(2 * np.pi * f * r * x + R.uniform(0, 6)) * np.exp(-x * k * (0.6 + r * 0.4))
    return norm(y)
WOOD = [1, 2.76, 5.4, 8.93, 11.3]
BELL = [0.5, 1, 1.19, 1.5, 2, 2.52, 3.01, 4.2, 5.4]
def knock(f, k=38, d=0.22): return norm(modes(d, f, WOOD, k) + 0.5 * np.pad(snap(0.012, 1500, 9000, 400), (0, int(d * SR) - int(0.012 * SR))))
def crunch(d, n, lo=900, hi=7000, front=2.0, size=(0.002, 0.012)):
    """Crujido de snack: cientos de fracturas chicas, amplitud de cola pesada, cada una con su resonancia."""
    y = np.zeros(int(d * SR) + SR // 10)
    for _ in range(n):
        at = d * R.random() ** front; L = R.uniform(*size); f = np.exp(R.uniform(np.log(lo), np.log(hi)))
        g = band(noise(L), f * 0.7, f * 1.45) * env(L, 0.0003, 4 / L); i = int(at * SR)
        y[i:i + len(g)] += norm(g) * min(4, R.pareto(1.6) + 0.15)
    return norm(np.tanh(norm(y) * 2.2))
def whoosh(d, f0, f1, f2, q=0.9, peak=0.45):
    """Aire: ruido con la banda que sube y baja (por cuadros solapados)."""
    n = int(d * SR); src = noise(d + 0.1); y = np.zeros(n + 4096); H = 1024; win = np.hanning(2 * H)
    fr = np.fft.rfftfreq(2 * H, 1 / SR)
    for i in range(0, n, H // 2):
        p = i / n; f = f0 + (f1 - f0) * min(1, p / peak) if p < peak else f1 + (f2 - f1) * (p - peak) / (1 - peak)
        S = np.fft.rfft(src[i:i + 2 * H] * win, 2 * H) if i + 2 * H <= len(src) else np.zeros(H + 1)
        y[i:i + 2 * H] += np.fft.irfft(S * np.exp(-(np.log((fr + 1) / f) / (0.5 / q)) ** 2)) * np.exp(-((p - peak) / 0.24) ** 2)
    return norm(y[:n])
def splat(d, n=26, lo=250, hi=1800):
    """Blando y mojado: burbujas (tonos que suben) sobre ruido opaco."""
    y = np.pad(snap(0.07, 200, 1800, 45), (0, int(d * SR)))[:int(d * SR)]
    for _ in range(n):
        L = R.uniform(0.012, 0.05); x = t(L); f = np.exp(R.uniform(np.log(lo), np.log(hi))); i = int(R.random() ** 1.8 * (d - L) * SR)
        y[i:i + len(x)] += 0.5 * R.random() * np.sin(2 * np.pi * f * (x + 9 * x * x)) * np.sin(np.pi * x / L)
    return norm(y)
def room(x, d=0.22, wet=0.22, dark=5500):
    ir = low(R.standard_normal(int(d * SR)), dark) * np.exp(-t(d) * 6 / d); ir /= np.sqrt(np.sum(ir ** 2))
    y = np.pad(x, (0, len(ir) - 1)); return y + wet * fftconvolve(x, ir)

def boing(d=0.35, f=170):
    x = t(d); return norm(np.sin(2 * np.pi * np.cumsum(f * (1 + 0.9 * np.exp(-x * 9)) * (1 + 0.16 * np.sin(2 * np.pi * 21 * x))) / SR) * np.exp(-x * 9))
def arp(notes, step, d, k=7):
    """Campanitas de marimba (madera + octava)."""
    return mix(*[(modes(d, f, [1, 3.93, 9.2], k, [1, 0.35, 0.12]), i * step, 1) for i, f in enumerate(notes)])

VOW = {'a': (800, 1250, 2700), 'e': (480, 1950, 2600), 'i': (300, 2350, 3000), 'o': (480, 880, 2500), 'u': (330, 720, 2400), 'm': (240, 900, 2100)}
def voice(d, f0, vows, size=1.0, vib=(5.5, .015), breath=.04, rough=0.0, wah=False):
    """Voz por suma de armónicos: `f0` = [(s, Hz)…], `vows` = [(s, vocal)…], `size` agranda (<1) o achica (>1) la cabeza."""
    x = t(d); f = np.interp(x, *zip(*f0)) * (1 + vib[1] * np.sin(2 * np.pi * vib[0] * x) + rough * low(noise(d), 60) * 8)
    ph = 2 * np.pi * np.cumsum(f) / SR
    F = [np.interp(x, [a for a, _ in vows], [VOW[v][k] * size for _, v in vows]) for k in range(3)]
    y = np.zeros(len(x))
    for h in range(1, 60):
        fh = f * h
        if fh.min() > 9000: break
        g = sum(A / (1 + ((fh - Fk) / (B * size)) ** 2) for Fk, A, B in zip(F, (1, .7 if not wah else .15, .28 if not wah else 0), (90, 120, 180)))
        y += g / h ** .55 * np.sin(h * ph + h) * (fh < 9000)
    return norm(norm(y) + breath * norm(band(noise(d), 1500, 7000)))
def syl(d, beats, a=.025, r=.05):
    """Envolvente por sílabas: [(inicio, largo, fuerza)…]."""
    x = t(d); return sum(g * np.clip((x - i) / a, 0, 1) * np.clip((i + L - x) / r, 0, 1) for i, L, g in beats)
def babble(n, base, size, step=.11, wah=False, seed=0):
    r = np.random.default_rng(100 + seed); d = n * step + .12
    f0 = [(i * step / 2, base * (1 + .16 * r.uniform(-1, 1) + .1 * np.sin(i * 1.3))) for i in range(2 * n + 3)]
    v = [(i * step / 2, ('u' if wah else 'm') if i % 2 == 0 else r.choice(list('aeoa'))) for i in range(2 * n + 3)]
    return voice(d, f0, v, size, wah=wah) * syl(d, [(i * step, step * .95, .7 + .3 * r.random()) for i in range(n)])

def crowd(d, f0, vows, n=16, size=1.7, spread=.07, k=0):
    """Muchos chizitos a la vez: cada uno con su tono, su demora y su cabeza."""
    r = np.random.default_rng(300 + k)
    return room(mix(*[(voice(d, [(a, f * 2 ** (r.uniform(-6, 6) / 12)) for a, f in f0], vows, size * r.uniform(.85, 1.2), (r.uniform(4, 7), .02), .1, .003) * syl(d, [(0, d * r.uniform(.75, 1), 1)], .05, d * .45), r.uniform(0, spread), r.uniform(.4, 1)) for _ in range(n)]), .5, .4)

S = {
    'hinchada-uh': lambda: crowd(.95, [(0, 520), (.2, 610), (.95, 330)], [(0, 'o'), (.3, 'u'), (.95, 'u')]),
    'hinchada-eh': lambda: crowd(1.25, [(0, 480), (.25, 720), (.8, 760), (1.25, 600)], [(0, 'e'), (.8, 'e'), (1.25, 'a')], 20, k=1),
    'quejido': lambda: voice(.26, [(0, 760), (.05, 940), (.26, 520)], [(0, 'a'), (.12, 'a'), (.26, 'i')], 1.9, (9, .02), .12, .008) * syl(.26, [(0, .25, 1)], .008, .12),
    'grunido': lambda: mix((voice(.3, [(0, 190), (.06, 165), (.3, 95)], [(0, 'o'), (.3, 'u')], .85, (12, .03), .2, .03) * syl(.3, [(0, .29, 1)], .008, .16), 0, 1), (band(noise(.12), 300, 1600) * env(.12, .004, 30), 0, .12)),
    'aire': lambda: whoosh(0.15, 600, 2600, 1200, 1, .55),
    'retumbe': lambda: room(mix((thump(1.1, 110, 30, 3.6, 3), 0, 1), (low(noise(.9), 140) * env(.9, .004, 5), 0, .9)), .5, .25),
    'remate': lambda: room(mix((snap(.07, 600, 9000, 60), 0, 1.1), (thump(1.2, 210, 30, 3.2, 3.4), 0, 1.5), (crunch(.4, 420, 700, 7500, 2.6), 0, .8), (knock(150, 12, .6), .004, .7), (modes(1.2, 420, BELL, 3), 0, .3)), .7, .45),
    # ── Voces de la historia (los grandes hablan como trombón con sordina: no se les entiende, para eso están los subtítulos) ──
    'chizito-voz': lambda: babble(5, 560, 1.9, .095),
    'madre-voz': lambda: babble(6, 265, 1.05, .15, True, 1),
    'padre-voz': lambda: babble(6, 118, .82, .17, True, 2),
    'tio-voz': lambda: babble(6, 150, .86, .15, True, 5),
    'madre-grito': lambda: room(voice(1.15, [(0, 330), (.18, 520), (.5, 560), (.7, 430), (1.15, 300)], [(0, 'i'), (.5, 'i'), (.66, 'o'), (1.15, 'o')], 1.08, (6, .02), .06, .004) * syl(1.15, [(0, .58, 1), (.62, .5, .9)], .02, .12), .4, .3),
    'nene-grito': lambda: room(voice(1.35, [(0, 420), (.12, 820), (.9, 980), (1.35, 640)], [(0, 'a'), (1.35, 'a')], 1.3, (8, .03), .12, .012) * syl(1.35, [(0, 1.32, 1)], .015, .25), .4, .3),
    'nene-llora': lambda: room(mix(*[(voice(.62, [(0, 640 - 40 * i), (.1, 760 - 50 * i), (.62, 430)], [(0, 'u'), (.08, 'a'), (.62, 'a')], 1.28, (7, .035), .08, .008) * syl(.62, [(0, .6, 1)], .03, .2) * (1 + .35 * np.sin(2 * np.pi * 8 * t(.62))), i * .66, 1 - .12 * i) for i in range(3)]), .35, .25),
    'tabla': lambda: room(mix((snap(0.05, 700, 6000, 80), 0, .9), (thump(0.6, 150, 40, 7, 2.6), 0, 1.4), (knock(170, 14, .5), 0, 1), (knock(255, 20, .4), 0.006, .6), (knock(210, 24, .3), .13, .4), (knock(230, 30, .3), .21, .22)), .5, .4),
    'pisada': lambda: mix((thump(.3, 90, 38, 14, 2), 0, 1), (band(noise(.12), 200, 1200) * env(.12, .002, 40), 0, .25)),
    'roce': lambda: crunch(0.14, 26, 500, 2600, 1, (.003, .01)),
    'boing': lambda: boing(.4, 190),
    # ── La cocina ──
    'cuchillo': lambda: room(mix((snap(.02, 2500, 11000, 260), 0, .5), (crunch(.05, 14, 1500, 6000, 1, (.002, .006)), 0, .5), (knock(310, 34, .4), .018, 1), (thump(.12, 170, 80, 26), .018, .5)), .25, .2),
    'tueste': lambda: mix((band(noise(4.2), 2500, 9000) * np.interp(t(4.2), [0, .4, 3.2, 4.2], [.05, .22, .3, 0]) * (1 + .5 * low(noise(4.2), 9) * 30), 0, 1), *[(knock(900 + 700 * R.random(), 120, .3), .6 + 3.2 * R.random() ** .7, .35 + .5 * R.random()) for _ in range(34)]),
    # "Cumpleaños feliz" (dominio público) en cajita de música: lenta, le faltan dientes y se queda sin cuerda.
    'cajita': lambda: room(mix(*[(modes(1.6, 1046.5 * 2 ** (n / 12), [1, 2, 6.27], 3.2, [1, .22, .12]), at, .8 - .02 * at) for n, at in zip([-5, -5, -3, -5, 0, -1, -5, -5, -3, -5, 2, 0, -5, -5, 7, 4, 0, -1, -3], np.cumsum([0, .52, .3, .66, .68, .72, 1.25, .54, .33, .7, .76, .82, 1.5, .62, .38, .86, .96, 1.08, 1.25]))]), .9, .45),
    # ── Pelea: siempre capas (aire → chasquido → cuerpo → crujido del chizito → sala) ──
    'golpe': lambda: room(mix((snap(0.03, 1800, 9000, 180), 0, .8), (thump(0.2, 230, 78, 22), 0, 1), (knock(420, 60), 0, .35), (crunch(0.09, 60), 0.004, .55))),
    'golpe-pesado': lambda: room(mix((snap(0.05, 900, 7000, 90), 0, .9), (thump(0.42, 190, 46, 9, 2.6), 0, 1.25), (knock(210, 26, .35), 0.002, .5), (crunch(0.2, 170), 0.006, .75), (thump(0.3, 90, 38, 11), 0.05, .6)), .32, .3),
    'bloqueo': lambda: room(mix((knock(640, 30), 0, 1), (knock(910, 42), 0.012, .6), (thump(0.12, 190, 110, 34), 0, .5)), .16, .25),
    'atajada': lambda: room(mix((knock(980, 16, .4), 0, 1), (modes(0.6, 1960, [1, 2.4, 3.8], 8), 0.004, .45), (snap(0.02, 3000, 12000, 220), 0, .6)), .3, .35),
    'pifio': lambda: whoosh(0.32, 350, 1500, 420, .8),
    'zumbido': lambda: mix((whoosh(0.42, 140, 620, 200, .8), 0, 1), (whoosh(0.36, 500, 2200, 700, 1), 0.04, .35)),
    'escudo': lambda: room(mix((crunch(0.34, 420, 1200, 9000, 2.6), 0, 1), (snap(0.03, 1200, 8000, 120), 0, .9), (thump(0.16, 240, 90, 24), 0, .5)), .2, .2),
    'guardia-rota': lambda: room(mix((knock(330, 20, .4), 0, 1), (knock(250, 20, .4), 0.05, .9), (crunch(0.25, 200), 0.01, .6), (thump(0.4, 150, 50, 9), 0, .9)), .3, .3),
    'barrida': lambda: room(mix((whoosh(0.24, 300, 1100, 400), 0, .7), (thump(0.24, 160, 60, 14), 0.2, 1), (knock(300, 34), 0.205, .6), (crunch(0.1, 50), 0.21, .4))),
    'pasito': lambda: mix((whoosh(0.13, 700, 1700, 900, .9), 0, .6), (knock(520, 90, .08), 0.09, .4)),
    'ko': lambda: room(mix((snap(0.06, 700, 7000, 70), 0, 1), (thump(0.9, 170, 34, 4.2, 3), 0, 1.4), (crunch(0.5, 420, 700, 7000, 2.2), 0.01, .8), (knock(180, 14, .5), 0.42, .8), (thump(0.4, 110, 45, 10), 0.42, .9), (knock(260, 26, .3), 0.62, .4), (knock(300, 30, .3), 0.74, .22)), .6, .4),
    # «¡Ahí-te-né!»: chizito agrandado (la t es un golpecito de aire; la n, un murmullo).
    'ahi-tene': lambda: room(mix((voice(.62, [(0, 330), (.1, 470), (.24, 400), (.34, 380), (.46, 560), (.62, 330)], [(0, 'a'), (.07, 'a'), (.13, 'i'), (.23, 'i'), (.27, 'e'), (.36, 'e'), (.39, 'm'), (.42, 'm'), (.46, 'e'), (.62, 'e')], 1.45, (7, .012), .06, .006) * syl(.62, [(0, .23, .9), (.265, .12, .75), (.385, .22, 1)], .012, .04), 0, 1), (snap(.02, 2500, 9000, 160), .245, .28), (thump(.16, 230, 80, 22), .0, .35)), .2, .22),
    'tuki': lambda: room(mix((knock(560, 30), 0, .9), (knock(840, 26), 0.075, 1), (thump(0.14, 200, 90, 26), 0.075, .7)), .15, .2),
    'pimba': lambda: room(mix((thump(0.26, 260, 70, 15), 0, 1.1), (snap(0.03, 1500, 9000, 160), 0, .7), (boing(.4, 150), 0.02, .45), (crunch(0.08, 40), 0, .4))),
    'soplamoco': lambda: room(mix((snap(0.045, 900, 6500, 95), 0, 1.2), (snap(0.03, 2500, 11000, 170), 0.004, .6), (thump(0.14, 210, 95, 26), 0, .7), (splat(0.16, 8), 0.02, .25)), .26, .35),
    'japish': lambda: room(mix((whoosh(0.14, 900, 4200, 5200, .9, .8), 0, .5), (snap(0.03, 2500, 12000, 150), 0.12, 1), (thump(0.22, 250, 80, 18), 0.12, 1), (crunch(0.12, 80), 0.125, .6)), .24, .25),
    'combo': lambda: room(mix((snap(0.05, 3000, 12000, 80), 0, .4), (arp([523, 659, 784, 1047], .045, .4, 8), 0, .8), (thump(0.2, 180, 80, 18), 0, .6))),
    'apagon': lambda: room(mix((snap(0.02, 1500, 9000, 260), 0, 1), (thump(0.5, 120, 40, 8), 0, .9), (modes(0.7, 100, [1, 2, 3, 5], 6), 0, .35)), .5, .4),
    # ── Poderes ──
    'poder-carga': lambda: mix((whoosh(0.9, 200, 1400, 2600, .8, .85), 0, .8), (modes(0.9, 110, [1, 1.5, 2, 3], 1.4) * np.linspace(0.05, 1, int(.9 * SR)) ** 2, 0, .5)),
    'poder-raices': lambda: room(mix((crunch(0.7, 420, 180, 2600, 1.1, (.004, .03)), 0, 1), (thump(0.7, 75, 38, 4, 2.4), 0.05, 1), (knock(190, 18, .4), 0.4, .5)), .4, .3),
    'poder-cascaras': lambda: room(mix(*[(crunch(0.05, 14, 2500, 9000), i * .055, .5 + .5 * R.random()) for i in range(8)]), .2, .25),
    'poder-arbolitos': lambda: room(mix((whoosh(0.4, 300, 1300, 700), 0, .6), *[(mix((thump(.09, 220, 130, 40), 0, .8), (crunch(.05, 14, 1200, 5000), 0, .5)), .18 + i * .07, .7) for i in range(7)]), .2, .2),
    'poder-avalancha': lambda: room(mix((low(noise(1.5), 420) * np.interp(t(1.5), [0, .8, 1, 1.5], [0, .25, .4, 0]), 0, 1), (crunch(1.3, 1300, 1800, 8000, .7, (.001, .005)), 0, .7), (thump(0.7, 95, 34, 5, 2.6), .82, 1.3)), .5, .35),
    'poder-trompo': lambda: mix(*[(whoosh(0.34, 300, 1500 + 200 * i, 380), i * .24, .8) for i in range(4)]),
    'poder-metralla': lambda: room(mix(*[(snap(0.012, 1800, 8000, 330), i * .022, .4 + .6 * R.random()) for i in range(22)]), .18, .2),
    'poder-olor': lambda: mix((low(noise(0.9), 900) * env(.9, .12, 3.4), 0, .8), (splat(0.8, 26, 90, 420), 0, .9)),
    'poder-rodada': lambda: room(mix((low(noise(1.1), 260) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t(1.1))) * env(1.1, .08, 1.4), 0, 1.6), *[(knock(170 + 20 * (i % 2), 44, .16), i * .11, .5) for i in range(9)])),
    # ── Constructor y aventura ──
    'pick': lambda: mix((knock(880, 80, .1), 0, 1), (snap(0.012, 2500, 9000, 300), 0, .4)),
    'drop': lambda: mix((knock(420, 60, .12), 0, 1), (thump(.08, 160, 100, 45), 0, .4)),
    'crack': lambda: room(mix((snap(0.014, 1600, 10000, 330), 0, 1), (crunch(0.075, 46, 1200, 7500, 2.6), 0, .9), (thump(0.06, 230, 130, 55), 0, .5)), .1, .12),
    'crunch': lambda: crunch(0.05, 14, 1100, 6500, 1.2),
    'out': lambda: mix((crunch(0.06, 26, 1500, 7000, .8), 0, .6), (modes(.12, 520, [1, 2.1], 42) * 1, 0.05, .9)),
    'paso': lambda: mix((thump(0.05, 210, 130, 70), 0, .8), (knock(620, 130, .05), 0, .5)),
    'salto': lambda: whoosh(0.2, 420, 1300, 1700, .9, .6),
    'mano': lambda: mix((thump(.07, 190, 120, 50), 0, .9), (crunch(.05, 16, 700, 3500), 0, .5)),
    'escalada-resbala': lambda: crunch(0.5, 220, 500, 3200, .8, (.003, .014)),
    'arandano': lambda: room(splat(.22, 14, 260, 1300), .1, .12),
    'rompe': lambda: room(mix((crunch(0.5, 620, 700, 8000, 2.4), 0, 1), (snap(0.04, 900, 8000, 110), 0, .9), (thump(0.3, 170, 60, 13), 0, .9), *[(knock(500 + 160 * i, 70, .1), .16 + i * .07, .22) for i in range(4)]), .24, .25),
    'derrite': lambda: mix((splat(1.4, 70, 80, 520), 0, 1), (low(noise(1.4), 500) * env(1.4, .3, 1.8), 0, .5)),
    'caja': lambda: room(mix((thump(.2, 170, 80, 18), 0, 1), (band(noise(.12), 300, 2500) * env(.12, .001, 34), 0, .35), (knock(240, 40, .2), .01, .4))),
    'papel': lambda: norm(crunch(.42, 260, 2500, 12000, .9, (.001, .006)) + 0),
    'aro': lambda: arp([784, 1175], .06, .5, 7),
    'logro': lambda: room(arp([523, 659, 784, 1047, 1319], .085, .8, 5), .4, .3),
    'latido': lambda: mix((thump(.2, 78, 48, 17, 2), 0, 1), (thump(.24, 66, 42, 15, 2), .2, .8)),
    'apaga': lambda: mix((whoosh(.35, 900, 2600, 500, .7, .25), 0, 1), (band(noise(.5), 4000, 11000) * env(.5, .05, 9), .1, .12)),
    'avion': lambda: whoosh(0.9, 260, 900, 340, .9, .5),
}

for name in sys.argv[1:] or S:
    R = np.random.default_rng(zlib.crc32(name.encode()))
    y = norm(S[name]()); n = min(len(y), 300); y[-n:] *= np.linspace(1, 0, n)
    pcm = (y * 0.9 * 32767).astype('<i2').tobytes()
    out = f'public/assets/sounds/{name}.ogg'  # ogg y no mp3: el mp3 agrega ~50 ms de silencio adelante y el golpe llega tarde
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '3', out], input=pcm, check=True)
print(len(sys.argv[1:] or S), 'sonidos')
