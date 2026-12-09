#!/usr/bin/env python3
"""
Enchantia — synth_audio.py V2 (Bloc 3B) : synthèse procédurale 100 % originale (numpy/scipy), « variété et détail maximum ».

Génère les WAV sources (float32, 44,1 kHz) attendus par www/src/audio.js :
  - 13 clés x 4 variantes, mono   : {key}_{1..4}.wav
      step_grass step_mud step_stone step_water step_snow step_wood
      hit crit miss clash bow_shot arrow_impact wood_break
    V2 : chaque variante est une RECETTE différente (attaque, corps/matériau, queue/réverbération, micro-hauteur,
    couches de débris/tissu/métal) -> corrélation croisée faible entre les 4 variantes (voir audio_src/tools/corr.py).
  - 2 stems stéréo bouclables     : music_explore_stem.wav, music_combat_stem.wav
      80 BPM, 4/4, ré mineur (Dm Dm Bb Gm Dm Bb Gm A), 8 mesures = 24,000 s = 1 058 400 échantillons chacun,
      rendus en buffer circulaire (queues et réverbération qui reviennent au début) -> boucle sans couture.

Déterministe : graine = crc32 du nom (+ variante). Aucune source externe. V1 : audio_src/v1_backup/.

Usage :
  python3 -m venv /workspace/enchantia/audio_src/.venv
  /workspace/enchantia/audio_src/.venv/bin/pip install numpy scipy
  /workspace/enchantia/audio_src/.venv/bin/python scripts/synth_audio.py \
      [--out /workspace/enchantia/audio_src/wav] [--only sfx|music]
Puis : scripts/optimize_audio.sh (trim, normalisation, fondus, encodage MP3 vers www/audio/).
"""
import argparse, os, zlib
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 44100
TAU = 2 * np.pi
KEYS = ['step_grass', 'step_mud', 'step_stone', 'step_water', 'step_snow', 'step_wood',
        'hit', 'crit', 'miss', 'clash', 'bow_shot', 'arrow_impact', 'wood_break']

# ----------------------------------------------------------------- utilitaires
def seed_of(name): return zlib.crc32(name.encode()) & 0xffffffff
def ns(d): return int(round(d * SR))
def tt(n): return np.arange(n) / SR
def filt(x, kind, f, order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), x)
def peak(x, eps=1e-12): return x / (np.max(np.abs(x)) + eps)
def expenv(n, tau, att=0.0):
    t = tt(n); e = np.exp(-t / tau)
    if att > 0: e *= np.clip(t / att, 0, 1) ** 2
    return e
def sat(x, drive): return np.tanh(drive * x) / np.tanh(drive)
def place(buf, x, at):
    i = max(0, ns(at)); e = min(len(buf), i + len(x))
    if e > i: buf[i:e] += x[:e - i]
def modal(r, freqs, decays, amps, n, jit=0.0):
    t = tt(n); out = np.zeros(n)
    for f, d, a in zip(freqs, decays, amps):
        f *= 1 + jit * r.uniform(-1, 1)
        out += a * np.sin(TAU * f * t) * np.exp(-t / d)
    return out
def sweep(f0, f1, n, curve=1.0):
    k = np.linspace(0, 1, n) ** curve
    return np.sin(TAU * np.cumsum(f0 + (f1 - f0) * k) / SR)
def svf_bp(x, fc, q):
    """Filtre passe-bande à état variable (Chamberlin), fréquence variable par échantillon."""
    y = np.zeros_like(x); lo = bp = 0.0; damp = 1.0 / q
    f = 2 * np.sin(np.pi * np.clip(fc, 20, SR / 6) / SR)
    for i in range(len(x)):
        hi = x[i] - lo - damp * bp; bp += f[i] * hi; lo += f[i] * bp; y[i] = bp
    return y
def room(x, r, mix=0.15, dur=0.35, tau=0.07, lp=3500):
    n = ns(dur); ir = filt(r.standard_normal(n), 'lowpass', lp) * expenv(n, tau)
    ir[:ns(0.004)] = 0; ir /= np.sqrt(np.sum(ir ** 2)) + 1e-12
    wet = signal.fftconvolve(x, ir)
    out = np.zeros(len(wet)); out[:len(x)] += x; out += mix * wet
    return out
def finish(x, fin=0.002, fout=0.03):
    x = peak(x) * 0.9
    a, b = ns(fin), ns(fout)
    x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x.astype(np.float32)
def grains(r, n, rate, lo, hi, tau=0.02):
    g = (r.random(n) < rate / SR) * r.uniform(0.2, 1, n)
    return filt(g, 'bandpass', [lo, hi]) * 1.0


# ----------------------------------------------------------------- V2 : kit de couches + recettes
def env(n, att=0.001, tau=0.05):
    t = tt(n); e = np.exp(-t / tau)
    if att > 0: e = e * np.clip(t / att, 0, 1) ** 2
    return e
def _bp(x, lo, hi, order=2):
    hi = min(hi, 19000); lo = min(lo, hi * 0.8); return filt(x, 'bandpass', [lo, hi], order)
def nb(r, n, lo, hi, tau, att=0.0005):
    """Salve de bruit filtrée (transitoire)."""
    return peak(_bp(r.standard_normal(n), lo, hi)) * env(n, att, tau)
def thump(n, fhi, flo, tauf, tau, att=0.002):
    t = tt(n); f = flo + (fhi - flo) * np.exp(-t / tauf)
    return np.sin(TAU * np.cumsum(f) / SR) * env(n, att, tau)
def crackle(r, n, rate, lo, hi, tau, dens_tau=None, att=0.003):
    """Craquements/grains aléatoires (herbe, gravier, neige, os, bois)."""
    t = tt(n); dens = np.exp(-t / dens_tau) if dens_tau else np.ones(n)
    imp = (r.random(n) < rate * dens / SR) * r.uniform(0.2, 1, n) ** 1.5 * r.choice([-1, 1], n)
    return peak(_bp(imp, lo, hi)) * env(n, att, tau)
def bubbles(r, n, count, flo, fhi, t0, t1):
    out = np.zeros(n)
    for _ in range(count):
        m = ns(r.uniform(0.012, 0.04)); f = r.uniform(flo, fhi)
        place(out, r.uniform(0.4, 1) * sweep(f, f * r.uniform(1.5, 2.4), m) * expenv(m, m / SR / 3, 0.002), r.uniform(t0, t1))
    return peak(out)
def pings(r, n, count, flo, fhi, tau, t0, t1):
    out = np.zeros(n)
    for _ in range(count):
        m = ns(min(0.5, tau * 7)); f = r.uniform(flo, fhi)
        place(out, r.uniform(0.3, 1) * np.sin(TAU * f * tt(m)) * np.exp(-tt(m) / tau) * np.clip(tt(m) / 0.0005, 0, 1), r.uniform(t0, t1))
    return peak(out)
def svfn(r, n, fc0, fc1, tsw, tau, att, q, am=0.0, amd=0.0):
    t = tt(n); fc = fc1 + (fc0 - fc1) * np.exp(-t / tsw)
    x = r.standard_normal(n)
    if am: x = x * (1 + amd * np.sign(np.sin(TAU * am * t)))
    return peak(svf_bp(x, fc, q)) * env(n, att, tau)
def swish(r, n, fc0, fc1, q, curve=1.0):
    k = np.linspace(0, 1, n)
    return peak(svf_bp(r.standard_normal(n), fc0 + (fc1 - fc0) * k, q)) * np.sin(np.pi * k ** curve) ** 1.5
def twang(n, f0, drop, tau, nh):
    t = tt(n); ph = np.cumsum(f0 * (1 + drop * np.exp(-t / 0.06))) / SR
    return peak(sum(np.sin(TAU * k * ph + 0.7 * k) / k ** 1.1 * np.exp(-t / (tau / k ** 0.5)) for k in range(1, nh + 1))) * np.clip(t / 0.0008, 0, 1)
def creak(r, n, f0, rate):
    t = tt(n); f = f0 * (1 + 0.5 * np.sin(np.pi * t / t[-1])) + 8 * np.sin(TAU * 4.7 * t)
    saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
    stick = filt(0.5 + 0.5 * np.sign(np.sin(TAU * np.cumsum(rate * (1 + 0.5 * np.sin(TAU * 0.9 * t))) / SR)), 'lowpass', 70)
    x = svf_bp(saw * (0.3 + 0.7 * stick), 450 + 650 * np.sin(np.pi * t / t[-1]), 6)
    return peak(x) * np.clip(np.sin(np.pi * t / t[-1]), 0, 1) ** 0.7
def squeak(n, f0, f1, tau, am):
    t = tt(n); f = f1 + (f0 - f1) * np.exp(-t / (tau * 0.5))
    return np.sin(TAU * np.cumsum(f) / SR) * (0.55 + 0.45 * np.sin(TAU * am * t)) * env(n, 0.01, tau)
def quiv(n, f, am, tau):
    t = tt(n); return np.sin(TAU * f * t) * (0.5 + 0.5 * np.sin(TAU * am * t)) * env(n, 0.003, tau)

def build(kind, r, P, a):
    if kind == 'nb':
        lo, hi, tau, att = a; return nb(r, ns(min(0.7, tau * 8 + 0.01)), lo * P, hi * P, tau, att)
    if kind == 'thump':
        fhi, flo, tauf, tau, att = a; return thump(ns(min(1.3, tau * 6 + 0.02)), fhi * P, flo * P, tauf, tau, att)
    if kind == 'modal':
        fr, de, am = a; n = ns(min(1.5, max(de) * 6 + 0.02))
        return peak(modal(r, [f * P for f in fr], de, am, n, 0.015)) * np.clip(tt(n) / 0.0004, 0, 1)
    if kind == 'crack':
        rate, lo, hi, tau, dt, ln = a; return crackle(r, ns(ln), rate, lo * P, hi * P, tau, dt)
    if kind == 'bub':
        c, lo, hi, t0, t1 = a; return bubbles(r, ns(t1 + 0.06), c, lo * P, hi * P, t0, t1)
    if kind == 'ping':
        c, lo, hi, tau, t0, t1 = a; return pings(r, ns(t1 + tau * 7 + 0.02), c, lo * P, hi * P, tau, t0, t1)
    if kind == 'svf':
        f0, f1, tsw, tau, att, q = a; return svfn(r, ns(min(1.3, tau * 5 + 0.03)), f0 * P, f1 * P, tsw, tau, att, q)
    if kind == 'svfam':
        f0, f1, tsw, tau, att, q, am, amd = a; return svfn(r, ns(min(1.3, tau * 5 + 0.03)), f0 * P, f1 * P, tsw, tau, att, q, am, amd)
    if kind == 'swish':
        f0, f1, d, q, cv = a; return swish(r, ns(d), f0 * P, f1 * P, q, cv)
    if kind == 'twang':
        f0, dr, tau, nh = a; return twang(ns(min(1.3, tau * 5 + 0.02)), f0 * P, dr, tau, nh)
    if kind == 'creak':
        f0, d, rate = a; return creak(r, ns(d), f0 * P, rate)
    if kind == 'squeak':
        f0, f1, tau, am = a; return squeak(ns(min(0.6, tau * 5)), f0 * P, f1 * P, tau, am)
    if kind == 'quiv':
        f, am, tau = a; return quiv(ns(min(0.8, tau * 6)), f * P, am, tau)
    if kind == 'lpn':
        fc, tau, att = a; n = ns(min(3.0, tau * 5 + 0.02)); return peak(filt(r.standard_normal(n), 'lowpass', fc * P, 3)) * env(n, att, tau)
    if kind == 'drone':
        f0, f1, tau, att = a; n = ns(min(2.5, tau * 4 + 0.1)); t = tt(n); fs = (f1 + (f0 - f1) * np.exp(-t / (tau * 0.8))) * P
        return peak(sum(np.sin(TAU * np.cumsum(fs * q) / SR) for q in (1.0, 1.014, 1.4142))) * env(n, att, tau)
    if kind == 'rustle':
        lo, hi, d, rate = a; n = ns(d); t = tt(n)
        g = np.clip(np.abs(filt(r.standard_normal(n), 'lowpass', rate)) * 6, 0, 1.2)
        return peak(_bp(r.standard_normal(n), lo * P, hi * P)) * g * np.clip(t / 0.03, 0, 1) * np.clip((d - t) / (d * 0.4), 0, 1)
    raise ValueError(kind)

REV = {'dry': (0.04, 0.12, 0.03, 6000), 'room': (0.12, 0.3, 0.07, 3800), 'hall': (0.24, 0.6, 0.16, 3000),
       'cave': (0.3, 0.85, 0.25, 2200), 'open': (0.06, 0.45, 0.12, 2500), 'tin': (0.18, 0.35, 0.08, 7000)}

def render(name, spec):
    """spec : dur, rev, layers=[(gain, at_s, kind, *args)], toe=(delay, gain, pitch_ratio), P, hp, sat, fout."""
    r = np.random.default_rng(seed_of(name)); P = spec.get('P', 1.0) * r.uniform(0.97, 1.03)
    dur = spec['dur']; buf = np.zeros(ns(dur + 0.6))
    passes = [(0.0, 1.0, 1.0)] + ([spec['toe']] if spec.get('toe') else [])
    for dl, gg, pr in passes:
        for lay in spec['layers']:
            g, at, kind = lay[:3]
            place(buf, gg * g * build(kind, r, P * pr, lay[3:]), at + dl)
    buf = filt(buf, 'highpass', spec.get('hp', 45))
    if spec.get('sat'): buf = sat(buf, spec['sat'])
    m, d, ta, lp = REV[spec.get('rev', 'room')]
    buf = room(buf, r, m, d, ta, lp)[:ns(dur)]
    return finish(buf, fout=spec.get('fout', 0.06))

# --- pas : 6 surfaces x 4 recettes (impact talon + appui pointe « toe »)
STEP = {
 'grass': {
  1: dict(dur=.42, rev='open', toe=(.07, .5, 1.1), layers=[(.9, 0, 'nb', 3000, 9000, .04, .004), (.5, 0, 'crack', 1600, 2500, 8500, .08, .05, .3), (.25, 0, 'thump', 150, 75, .01, .03, .002)]),
  2: dict(dur=.5, rev='open', toe=(.11, .55, .9), layers=[(.5, 0, 'nb', 900, 4500, .07, .006), (.8, 0, 'crack', 900, 1200, 5000, .1, .12, .4), (.9, 0, 'thump', 115, 52, .02, .07, .002), (.3, .03, 'nb', 5000, 11000, .02, .002)]),
  3: dict(dur=.5, rev='room', toe=(.09, .5, 1.05), layers=[(.7, 0, 'nb', 400, 2600, .08, .012), (.45, 0, 'bub', 4, 500, 1500, 0, .18), (.4, 0, 'thump', 170, 100, .015, .045, .002), (.2, .01, 'nb', 6000, 12000, .02, .002)]),
  4: dict(dur=.6, rev='open', layers=[(.85, 0, 'swish', 5200, 1500, .3, 1.2, .5), (.3, 0, 'crack', 1200, 2000, 6000, .15, .1, .35), (.4, 0, 'thump', 220, 140, .015, .04, .002)])},
 'mud': {
  1: dict(dur=.55, rev='room', toe=(.1, .45, .9), layers=[(.9, 0, 'thump', 100, 58, .03, .13, .004), (.5, .02, 'bub', 5, 120, 320, 0, .25), (.6, 0, 'svf', 700, 150, .08, .16, .01, 3.5)]),
  2: dict(dur=.45, rev='open', layers=[(.7, 0, 'nb', 300, 1900, .06, .003), (.2, 0, 'ping', 7, 1500, 3600, .01, .01, .35), (.7, 0, 'thump', 190, 115, .01, .05, .002), (.3, 0, 'nb', 3500, 9000, .02, .002)]),
  3: dict(dur=.7, rev='room', toe=(.16, .4, .85), layers=[(.85, 0, 'svf', 250, 950, .25, .3, .05, 4.0), (.5, .2, 'bub', 3, 200, 500, 0, .3), (.5, 0, 'thump', 62, 34, .03, .08, .004)]),
  4: dict(dur=.6, rev='cave', toe=(.12, .5, 1.0), layers=[(.7, 0, 'thump', 125, 75, .04, .16, .004), (.55, 0, 'crack', 700, 800, 3200, .14, .1, .4), (.5, 0, 'nb', 100, 520, .14, .01)])},
 'stone': {
  1: dict(dur=.5, rev='hall', toe=(.085, .45, 1.0), layers=[(.9, 0, 'nb', 1500, 7000, .008, .0004), (.6, 0, 'modal', [430, 980, 1650], [.03, .02, .01], [1, .5, .3]), (.4, 0, 'thump', 170, 100, .01, .035, .001)]),
  2: dict(dur=.5, rev='open', toe=(.07, .7, 1.0), layers=[(.8, 0, 'crack', 5000, 2000, 9000, .08, .05, .35), (.5, 0, 'nb', 800, 3200, .04, .004), (.3, 0, 'thump', 130, 80, .01, .03, .002)]),
  3: dict(dur=.65, rev='cave', toe=(.1, .4, .92), layers=[(.9, 0, 'thump', 125, 62, .012, .07, .002), (.5, 0, 'nb', 500, 2800, .02, .001), (.6, 0, 'modal', [240, 520, 810], [.06, .04, .025], [1, .6, .3])]),
  4: dict(dur=.4, rev='tin', toe=(.075, .55, 1.1), layers=[(.7, 0, 'nb', 3000, 10000, .004, .0003), (.6, 0, 'thump', 220, 140, .008, .025, .001), (.35, 0, 'modal', [1250, 2900], [.02, .012], [1, .5]), (.4, .004, 'ping', 2, 3200, 4800, .02, 0, .01)])},
 'water': {
  1: dict(dur=.55, rev='open', toe=(.08, .5, 1.05), layers=[(.8, 0, 'nb', 700, 4500, .09, .008), (.5, 0, 'bub', 9, 600, 1800, 0, .3), (.4, 0, 'thump', 330, 160, .02, .05, .002)]),
  2: dict(dur=.7, rev='cave', layers=[(.9, 0, 'thump', 200, 70, .05, .12, .004), (.7, .03, 'bub', 2, 140, 260, 0, .1), (.5, 0, 'nb', 200, 1500, .14, .01)]),
  3: dict(dur=.5, rev='room', toe=(.1, .5, .95), layers=[(.8, 0, 'nb', 1500, 6500, .035, .002), (.6, .02, 'ping', 7, 1800, 4200, .018, 0, .4), (.5, 0, 'thump', 160, 85, .012, .035, .002)]),
  4: dict(dur=.75, rev='open', toe=(.2, .6, .9), layers=[(.8, 0, 'svfam', 500, 2600, .2, .28, .03, 1.5, 14, .5), (.4, 0, 'bub', 6, 300, 900, 0, .5), (.3, 0, 'thump', 120, 70, .02, .05, .002)])},
 'snow': {
  1: dict(dur=.45, rev='open', toe=(.08, .5, 1.0), layers=[(.9, 0, 'crack', 4500, 2500, 8000, .06, .05, .3), (.25, 0, 'thump', 150, 90, .02, .04, .003)]),
  2: dict(dur=.5, rev='open', toe=(.1, .5, 1.05), layers=[(.5, 0, 'squeak', 2300, 1800, .2, 28), (.7, 0, 'crack', 3500, 2000, 7500, .07, .08, .3), (.4, 0, 'thump', 110, 60, .02, .05, .003)]),
  3: dict(dur=.55, rev='room', toe=(.09, .45, .95), layers=[(.7, 0, 'nb', 200, 1500, .11, .015), (.45, 0, 'crack', 800, 1000, 4000, .1, .1, .35), (.7, 0, 'thump', 80, 42, .03, .09, .004)]),
  4: dict(dur=.5, rev='open', toe=(.1, .4, 1.0), layers=[(.8, 0, 'nb', 1200, 5200, .006, .0004), (.6, .035, 'nb', 1500, 6000, .008, .0004), (.5, .07, 'nb', 900, 4000, .01, .0004), (.5, .02, 'crack', 3500, 2000, 7500, .08, .08, .3), (.3, 0, 'thump', 190, 110, .015, .04, .002)])},
 'wood': {
  1: dict(dur=.55, rev='room', toe=(.1, .6, 1.08), layers=[(.9, 0, 'modal', [110, 253, 430, 670], [.09, .05, .03, .015], [1, .6, .35, .2]), (.6, 0, 'nb', 300, 4000, .004, .0004)]),
  2: dict(dur=.75, rev='room', toe=(.12, .5, 1.0), layers=[(.9, .02, 'creak', 260, .45, 38), (.6, 0, 'modal', [95, 215], [.08, .04], [1, .5]), (.4, 0, 'nb', 500, 3000, .005, .0004)]),
  3: dict(dur=.7, rev='hall', toe=(.12, .5, 1.0), layers=[(.8, 0, 'modal', [170, 272, 500, 750], [.14, .1, .06, .03], [1, .7, .4, .25]), (.4, 0, 'crack', 700, 1500, 4500, .12, .15, .4)]),
  4: dict(dur=.35, rev='dry', toe=(.07, .7, 1.2), layers=[(.8, 0, 'modal', [310, 740, 1250], [.03, .02, .012], [1, .5, .3]), (.6, 0, 'nb', 2000, 7000, .004, .0003)])},
}
def footstep(surf, v): return render(f'step_{surf}_{v}', STEP[surf][v])

# --- combat : recettes par variante
COMBAT = {
 'hit': {  # 1 taille, 2 estoc, 3 hache lourde, 4 masse sur cuir/mailles
  1: dict(dur=.5, rev='room', sat=1.6, layers=[(.6, 0, 'swish', 4500, 1500, .12, 1.4, 1.0), (.9, .07, 'thump', 175, 105, .02, .07, .002), (.5, .07, 'svf', 900, 300, .05, .12, .004, 3), (.25, .07, 'modal', [4200, 6900], [.03, .02], [1, .5])]),
  2: dict(dur=.38, rev='dry', sat=1.4, layers=[(.85, 0, 'nb', 1500, 6500, .012, .0005), (.9, 0, 'thump', 270, 175, .01, .04, .001), (.4, .005, 'svf', 1200, 500, .04, .08, .002, 4)]),
  3: dict(dur=.8, rev='hall', sat=2.0, layers=[(.5, 0, 'swish', 2500, 500, .18, 1.0, 1.0), (1.0, .1, 'thump', 110, 56, .03, .14, .002), (.7, .1, 'crack', 2500, 600, 3500, .05, .08, .3), (.6, .1, 'nb', 300, 2000, .06, .003), (.5, .13, 'modal', [330, 700], [.06, .04], [1, .5])]),
  4: dict(dur=.6, rev='room', sat=1.6, layers=[(.8, 0, 'crack', 5000, 4000, 9500, .1, .08, .3), (.8, 0, 'thump', 125, 70, .02, .08, .002), (.6, 0, 'nb', 400, 2200, .03, .002), (.3, .02, 'modal', [1900, 3100], [.04, .03], [1, .6])])},
 'crit': {  # 1 membre tranché, 2 os broyés, 3 gerbe de sang, 4 empalement
  1: dict(dur=1.0, rev='hall', sat=2.0, layers=[(.9, 0, 'thump', 140, 62, .03, .12, .002), (.5, 0, 'nb', 2500, 9000, .025, .012), (.9, .05, 'svfam', 900, 250, .25, .3, .04, 3, 40, 1.0), (.5, .012, 'nb', 250, 2200, .07, .001)]),
  2: dict(dur=.9, rev='room', sat=2.2, layers=[(.8, 0, 'thump', 60, 34, .03, .2, .002), (1.0, .02, 'crack', 1500, 1200, 5500, .03, .12, .25), (.5, 0, 'nb', 1000, 4000, .05, .001), (.4, .2, 'bub', 4, 200, 500, 0, .3)]),
  3: dict(dur=1.0, rev='open', sat=1.8, layers=[(.7, 0, 'thump', 230, 120, .02, .08, .002), (.7, .1, 'crack', 3500, 400, 2800, .06, .25, .7), (.6, .05, 'bub', 10, 200, 600, 0, .6), (.6, .03, 'svf', 1400, 400, .2, .45, .04, 2.5)]),
  4: dict(dur=.95, rev='cave', sat=2.0, layers=[(.8, 0, 'svf', 300, 1300, .18, .25, .04, 3.5), (.9, .15, 'thump', 150, 85, .02, .09, .002), (.6, .15, 'modal', [1650, 2800, 4300], [.07, .05, .03], [1, .6, .4]), (.5, .2, 'bub', 3, 150, 300, 0, .2)])},
 'miss': {
  1: dict(dur=.35, rev='open', layers=[(.9, 0, 'swish', 3600, 1500, .18, 2.5, 1.0)]),
  2: dict(dur=.6, rev='open', layers=[(.9, 0, 'swish', 700, 300, .4, 2.0, 1.2), (.3, 0, 'nb', 80, 300, .15, .1)]),
  3: dict(dur=.5, rev='room', layers=[(.8, 0, 'swish', 2800, 1800, .1, 3, 1.0), (.8, .15, 'swish', 3400, 2200, .1, 3, 1.0)]),
  4: dict(dur=.45, rev='room', layers=[(.7, 0, 'swish', 1800, 900, .22, 2.0, .8), (.6, .2, 'nb', 3000, 10000, .006, .0003), (.3, .2, 'modal', [2200], [.02], [1])])},
 'clash': {
  1: dict(dur=1.0, rev='hall', sat=1.5, layers=[(.6, 0, 'modal', [480, 486, 1157, 1886, 2626, 3418, 4464], [.35, .33, .22, .14, .09, .06, .04], [1, .7, .55, .45, .3, .2, .12]), (.7, 0, 'nb', 2000, 12000, .006, .0005), (.25, 0, 'nb', 2500, 7500, .06, .01), (.4, 0, 'thump', 200, 120, .01, .02, .001)]),
  2: dict(dur=.6, rev='room', sat=1.5, layers=[(.8, 0, 'modal', [240, 560, 930, 1900], [.12, .08, .05, .03], [1, .7, .5, .3]), (.7, 0, 'nb', 200, 4000, .01, .0005), (.6, 0, 'thump', 140, 90, .01, .04, .001)]),
  3: dict(dur=.8, rev='tin', layers=[(.7, 0, 'modal', [1100, 3036, 5940, 9790], [.25, .17, .1, .06], [1, .6, .4, .25]), (.6, 0, 'nb', 4000, 12000, .004, .0003), (.3, .01, 'swish', 6500, 3000, .12, 1.5, .5)]),
  4: dict(dur=.95, rev='cave', sat=1.8, layers=[(.7, 0, 'modal', [215, 460, 835, 1330], [.3, .2, .12, .07], [1, .8, .5, .3]), (.5, 0, 'nb', 800, 5000, .02, .001), (.5, .02, 'swish', 6000, 2500, .25, 1.0, .6), (.7, 0, 'thump', 100, 60, .015, .05, .001)])},
 'bow_shot': {
  1: dict(dur=.4, rev='dry', sat=1.3, layers=[(.8, 0, 'twang', 140, .08, .08, 6), (.45, 0, 'modal', [215, 370, 690], [.05, .03, .02], [1, .6, .3]), (.35, 0, 'nb', 2500, 9000, .004, .0003)]),
  2: dict(dur=.6, rev='open', sat=1.3, layers=[(.8, 0, 'twang', 78, .1, .2, 8), (.5, 0, 'thump', 95, 55, .02, .08, .002), (.3, .03, 'swish', 1800, 3400, .25, 2.0, .6)]),
  3: dict(dur=.35, rev='tin', layers=[(.8, 0, 'modal', [1400, 2600], [.01, .008], [1, .6]), (.9, .015, 'nb', 2000, 8000, .01, .0005), (.6, .015, 'twang', 330, .05, .04, 4), (.6, .015, 'thump', 240, 150, .01, .03, .001)]),
  4: dict(dur=.7, rev='open', layers=[(.8, 0, 'twang', 100, .09, .09, 6), (.6, .02, 'swish', 4000, 1800, .4, 3.0, .5), (.3, 0, 'nb', 2000, 8000, .004, .0003)])},
 'arrow_impact': {
  1: dict(dur=.5, rev='room', sat=1.4, layers=[(.9, 0, 'modal', [180, 340, 560], [.05, .03, .02], [1, .6, .3]), (.8, 0, 'nb', 1500, 6000, .004, .0003), (.18, 0, 'quiv', 800, 28, .12)]),
  2: dict(dur=.4, rev='open', sat=1.3, layers=[(.9, 0, 'thump', 130, 70, .02, .06, .002), (.5, 0, 'crack', 300, 800, 2500, .04, .05, .2), (.2, 0, 'nb', 2000, 6000, .008, .0005)]),
  3: dict(dur=.6, rev='tin', sat=1.4, layers=[(.7, 0, 'modal', [420, 880, 1450], [.12, .07, .04], [1, .6, .35]), (.7, 0, 'nb', 1000, 5000, .006, .0004), (.3, 0, 'quiv', 1100, 32, .2), (.5, 0, 'thump', 150, 100, .01, .03, .001)]),
  4: dict(dur=.45, rev='room', sat=1.4, layers=[(.9, 0, 'thump', 90, 50, .02, .05, .002), (.6, 0, 'svf', 800, 300, .04, .08, .004, 3), (.25, 0, 'nb', 1500, 5000, .004, .0004), (.3, .04, 'bub', 2, 150, 300, 0, .1)])},
 'wood_break': {
  1: dict(dur=1.0, rev='room', sat=1.8, layers=[(1.0, 0, 'nb', 700, 5000, .015, .0004), (.9, 0, 'thump', 130, 60, .02, .09, .002), (.7, .01, 'crack', 2500, 900, 5500, .05, .12, .4), (.2, .35, 'ping', 4, 350, 800, .04, 0, .5)]),
  2: dict(dur=1.15, rev='cave', sat=1.8, layers=[(.8, 0, 'modal', [118, 260, 470], [.12, .08, .05], [1, .6, .35]), (.7, .005, 'crack', 1800, 700, 4500, .06, .2, .6), (.7, 0, 'nb', 400, 3000, .03, .001), (.3, .3, 'ping', 7, 300, 800, .04, 0, .7)]),
  3: dict(dur=1.3, rev='hall', sat=1.8, layers=[(.7, 0, 'creak', 190, .35, 30), (.9, .33, 'nb', 600, 4500, .02, .0004), (.9, .33, 'thump', 100, 52, .03, .13, .002), (.7, .33, 'crack', 1500, 1000, 4500, .08, .25, .7), (.25, .75, 'ping', 5, 300, 700, .05, 0, .4)]),
  4: dict(dur=.85, rev='dry', sat=1.5, layers=[(.9, 0, 'nb', 1200, 6000, .01, .0004), (.8, .005, 'crack', 3500, 1500, 7000, .06, .1, .35), (.5, 0, 'thump', 240, 140, .015, .05, .002), (.3, .2, 'ping', 8, 600, 1500, .03, 0, .5)])},
}
def combat(key, v): return render(f'{key}_{v}', COMBAT[key][v])
SFX = {k: (lambda v, k=k: combat(k, v)) for k in COMBAT}

# ----------------------------------------------------------------- musique
BPM, BARS = 80, 8
BEAT = 60.0 / BPM
NLOOP = ns(BARS * 4 * BEAT)  # 1 058 400 échantillons = 24,000 s
CHORDS = [(50, 'm'), (50, 'm'), (46, 'M'), (43, 'm'), (50, 'm'), (46, 'M'), (43, 'm'), (45, 'M')]  # Dm Dm Bb Gm Dm Bb Gm A
def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def tones(root, q): return [root, root + 7, root + 12, root + 12 + (3 if q == 'm' else 4), root + 19]

def cadd(buf, x, at_beats):
    """Addition circulaire (la traîne de fin de boucle revient au début)."""
    i = ns(at_beats * BEAT) % NLOOP; x = np.asarray(x)
    while len(x):
        m = min(len(x), NLOOP - i); buf[i:i + m] += x[:m]; x = x[m:]; i = 0

def bowed(r, f, dur, att=0.3, rel=0.4, vib=0.004, bright=2600, trem=0.0):
    n = ns(dur); t = tt(n)
    drift = filt(r.standard_normal(n), 'lowpass', 3) * 0.002 * 30
    fr = f * (1 + vib * np.sin(TAU * r.uniform(4.6, 5.6) * t + r.uniform(0, TAU)) * np.clip(t / 0.5, 0, 1) + drift * 0.05)
    ph = TAU * np.cumsum(fr) / SR
    K = int(min(24, 7000 // f)); x = sum(np.sin(k * ph) / k for k in range(1, K + 1))
    x = filt(x, 'lowpass', bright) + 0.8 * filt(x, 'bandpass', [250, 320]) + 0.5 * filt(x, 'bandpass', [550, 700])
    x += 0.04 * filt(r.standard_normal(n), 'bandpass', [1800, 4500])  # grain d'archet
    e = np.ones(n); a, b = ns(att), ns(rel)
    e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2; e[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    e *= 1 + 0.15 * np.sin(np.pi * t / dur)
    if trem: e *= 1 - 0.35 * (0.5 + 0.5 * np.sin(TAU * trem * t))
    return peak(x) * e

def pluck(r, f, dur=2.6, t60=1.6, bright=0.5):
    L = max(2, int(round(SR / f))); n = ns(dur)
    y = np.zeros(n + 2 * L)
    exc = filt(r.uniform(-1, 1, L + 1), 'lowpass', 1500 + 3500 * bright)
    exc -= np.roll(exc, max(1, L // 6)); y[:L + 1] = exc
    d = 10 ** (-3 / (f * t60))
    s = L + 1
    while s < n:
        e = min(s + L, n); y[s:e] = d * 0.5 * (y[s - L:e - L] + y[s - L - 1:e - L - 1]); s = e
    y = y[:n]
    y = filt(y, 'highpass', 70) + 0.6 * filt(y, 'bandpass', [100, 140]) + 0.4 * filt(y, 'bandpass', [220, 280])
    return peak(filt(y, 'lowpass', 3200)) * np.clip(tt(n) / 0.002, 0, 1)

def drum(r, f0, tau, skin=0.35):
    n = ns(min(1.4, tau * 5)); t = tt(n)
    ph = TAU * np.cumsum(f0 * (1 + 1.3 * np.exp(-t / 0.025))) / SR
    body = np.sin(ph) * np.exp(-t / tau) + 0.3 * np.sin(2.01 * ph) * np.exp(-t / (tau * 0.5))
    sk = peak(filt(r.standard_normal(n), 'bandpass', [90, 700])) * expenv(n, 0.05)
    clk = peak(filt(r.standard_normal(n), 'highpass', 1500)) * expenv(n, 0.004)
    return sat(body + skin * sk + 0.15 * clk, 1.6)

def circ_reverb(st, r, wet=0.3, dur=3.0, tau=0.5, lp=2800, pre=0.025):
    out = np.zeros_like(st)
    for c in range(2):
        n = ns(dur); ir = filt(r.standard_normal(n), 'lowpass', lp) * expenv(n, tau, 0.02)
        ir = np.concatenate([np.zeros(ns(pre)), ir]); ir /= np.sqrt(np.sum(ir ** 2))
        h = np.zeros(NLOOP); h[:len(ir)] = ir
        out[:, c] = st[:, c] + wet * np.real(np.fft.ifft(np.fft.fft(st[:, c]) * np.fft.fft(h)))
    return out

def pan(x, p):  # p -1..1 (puissance constante)
    a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1)

def viol_drone(r, level=1.0):
    buf = np.zeros(NLOOP)
    for b, (root, q) in enumerate(CHORDS):
        x = bowed(r, mtof(root - 12), 4 * BEAT + 0.6, 0.5, 0.6, 0.003, 1800)
        x += 0.5 * bowed(r, mtof(root - 5), 4 * BEAT + 0.6, 0.7, 0.6, 0.003, 1600)
        cadd(buf, level * x, b * 4 - 0.4 / BEAT)
    return buf

def circ_hp(st, f):
    """Passe-haut périodique : filtré sur 2 périodes, on garde la 2e (état IIR établi -> raccord parfait)."""
    x2 = np.concatenate([st, st], 0)
    return np.stack([filt(x2[:, c], 'highpass', f)[NLOOP:] for c in range(2)], 1)

def write(path, x):
    wavfile.write(path, SR, x.astype(np.float32))


# ----------------------------------------------------------------- musique V2 (enrichie)
def dyn_curve(levels):
    """Courbe de dynamique périodique : un niveau par mesure, interpolation linéaire circulaire."""
    bars = np.arange(BARS) + 0.5
    xs = np.concatenate([bars - BARS, bars, bars + BARS]); ys = np.tile(levels, 3)
    return np.interp(np.arange(NLOOP) / SR / (4 * BEAT), xs, ys)

def cnoise_band(r, lo, hi, lfo_k=0, depth=0.0, ph=0.0):
    """Bruit de bande périodique (FFT circulaire) modulé par un LFO à nombre entier de cycles par boucle."""
    f = np.fft.rfftfreq(NLOOP, 1 / SR); f[0] = 1e-3
    m = 1 / np.sqrt(1 + (lo / f) ** 4) / np.sqrt(1 + (f / hi) ** 4); m[0] = 0
    x = np.fft.irfft(np.fft.rfft(r.standard_normal(NLOOP)) * m, NLOOP); x /= np.std(x)
    if lfo_k: x = x * (1 - depth + depth * (0.5 + 0.5 * np.sin(TAU * lfo_k * np.arange(NLOOP) / NLOOP + ph)))
    return x

def snare(r, tau=0.09):
    n = ns(0.35); t = tt(n)
    return sat(peak(filt(r.standard_normal(n), 'bandpass', [220, 7500])) * np.exp(-t / tau) + 0.5 * np.sin(TAU * 185 * t) * np.exp(-t / 0.05), 1.4)
def shaker(r, a=1.0):
    n = ns(0.07); return a * peak(filt(r.standard_normal(n), 'bandpass', [5000, 13000])) * expenv(n, 0.014, 0.003)
def riser(r, beats, lo=600, hi=9000):
    n = ns(beats * BEAT); k = np.linspace(0, 1, n)
    return peak(svf_bp(r.standard_normal(n), lo + (hi - lo) * k ** 2, 1.5)) * k ** 2.2
def crash(r, tau=1.1):
    n = ns(3.0); return peak(filt(r.standard_normal(n), 'bandpass', [2500, 11000])) * expenv(n, tau, 0.003)

def music_explore():
    r = np.random.default_rng(seed_of('music_explore'))
    dyn = dyn_curve([0.86, 0.9, 0.94, 0.98, 1.0, 1.04, 1.0, 0.92])
    drone = np.zeros(NLOOP)
    for b, (root, q) in enumerate(CHORDS):
        x = bowed(r, mtof(root - 12), 4 * BEAT + 0.6, 0.5, 0.6, 0.003, 1800) + 0.5 * bowed(r, mtof(root - 5), 4 * BEAT + 0.6, 0.7, 0.6, 0.003, 1600)
        if b in (2, 6): x += 0.35 * bowed(r, mtof(root), 4 * BEAT + 0.6, 0.8, 0.7, 0.004, 1300)
        cadd(drone, [1, .9, 1, 1, .95, 1.05, 1, .9][b] * x, b * 4 - 0.5)
    lute = np.zeros(NLOOP); bass = np.zeros(NLOOP); harp = np.zeros(NLOOP)
    pats = [[(0, 0), (2, 1), (3, 2), (5, 3), (6, 2)], [(0, 0), (3, 1), (4, 3), (6, 2)],
            [(0, 0), (2, 2), (3, 1), (5, 4), (7, 3)], [(0, 0), (1, 1), (4, 2), (6, 3), (7, 2)],
            [(0, 0), (2, 1), (3, 2), (4, 3), (5, 2), (6, 1), (7, 2)], [(0, 0), (1, 1), (2, 2), (3, 3), (5, 4), (6, 3)],
            [(0, 0), (2, 2), (3, 3), (4, 4), (6, 3), (7, 2)], [(0, 0), (2, 1), (4, 3), (5, 2), (6, 1), (7, 0)]]
    for b, (root, q) in enumerate(CHORDS):
        tn = tones(root, q)
        for e8, ti in pats[b]:
            if b in (1, 5) and e8 > 4 and r.random() < 0.5: continue  # respirations
            hum = r.uniform(-0.012, 0.012) / BEAT
            cadd(lute, r.uniform(0.55, 1.0) * (0.75 if ti else 1.0) * pluck(r, mtof(tn[ti]), 2.6, r.uniform(1.3, 2.0), r.uniform(0.35, 0.6)), b * 4 + e8 * 0.5 + hum)
            if r.random() < 0.18:  # appoggiature : note d'agrément 1/16 avant
                cadd(lute, 0.35 * pluck(r, mtof(tn[min(ti + 1, 4)]), 1.2, 1.0, 0.5), b * 4 + e8 * 0.5 - 0.25)
        cadd(bass, 0.9 * pluck(r, mtof(root - 12), 2.4, 2.0, 0.25), b * 4)
        if b % 2 == 0: cadd(bass, 0.55 * pluck(r, mtof(root - 5), 2.0, 1.6, 0.25), b * 4 + 2.5)
        if b >= 4:  # harpe aiguë : seulement dans la 2e moitié (montée en densité)
            for k, e8 in enumerate([1, 3, 5, 7]):
                if r.random() < 0.8: cadd(harp, 0.3 * pluck(r, mtof(tn[[2, 3, 4, 3][k]] + 12), 2.2, 1.4, 0.7), b * 4 + e8 * 0.5 + 0.02 * r.random())
    mel = np.zeros(NLOOP)
    for m, st, d in [(57, 6, 2), (65, 8, 3), (64, 11, 1), (62, 12, 4), (65, 18, 2), (62, 20, 3), (60, 23, 1),
                     (58, 24, 4), (61, 28, 2), (57, 30, 2)]:
        cadd(mel, bowed(r, mtof(m), d * BEAT + 0.35, 0.18, 0.35, 0.006, 3000), st - 0.05)
    for m, st, d in [(69, 14, .5), (67, 15, .5), (74, 22, 1), (72, 26, .5), (70, 27, .5)]:  # ornements aigus de la reprise
        cadd(mel, 0.35 * bowed(r, mtof(m), d * BEAT + 0.3, 0.06, 0.25, 0.008, 3500), st)
    ctr = np.zeros(NLOOP)
    for m, st, d in [(65, 0, 7), (62, 8, 3.6), (58, 12, 3.8), (57, 16, 3.6), (62, 20, 3.8), (58, 24, 3.6), (61, 28, 3.8)]:
        cadd(ctr, bowed(r, mtof(m), d * BEAT + 0.8, 0.6, 0.8, 0.005, 2000), st)
    glass = np.zeros(NLOOP)
    for b in (2, 6): cadd(glass, bowed(r, mtof(CHORDS[b][0] + 24), 8 * BEAT, 1.2, 1.4, 0.002, 5200, trem=5.0), b * 4 - 1)
    fd = np.zeros(NLOOP)
    for b in range(4, 8):
        cadd(fd, (0.5 + 0.08 * (b - 4)) * drum(r, 68, 0.22, 0.15), b * 4)
        cadd(fd, 0.38 * drum(r, 74, 0.18, 0.15), b * 4 + 2.5)
    cadd(fd, 0.32 * drum(r, 80, 0.14, 0.15), 3 * 4 + 3.5); cadd(fd, 0.4 * drum(r, 78, 0.14, 0.15), 7 * 4 + 3.5)
    air = np.stack([cnoise_band(r, 500, 2400, 2, 0.8, p) for p in (0.0, 2.1)], 1)
    air = air * (0.5 + 0.5 * np.sin(TAU * np.arange(NLOOP) / NLOOP * 1 + 1.0))[:, None]
    st = (pan(0.30 * peak(drone), -0.15) + pan(0.55 * peak(lute), 0.3) + pan(0.38 * peak(mel), -0.35) + pan(0.30 * peak(bass), 0.0)
          + pan(0.20 * peak(harp), -0.55) + pan(0.22 * peak(ctr), 0.4) + pan(0.07 * peak(glass), 0.2) + pan(0.22 * peak(fd), 0.1)
          + 0.035 * air)
    st = st * dyn[:, None]
    st = circ_reverb(st, r, 0.42, 3.2, 0.55, 2600)
    return circ_hp(st, 35)

def music_combat():
    r = np.random.default_rng(seed_of('music_combat'))
    dyn = dyn_curve([0.86, 0.92, 0.98, 1.02, 0.96, 1.02, 1.08, 1.12])
    drone = np.zeros(NLOOP)
    for b, (root, q) in enumerate(CHORDS):
        x = bowed(r, mtof(root - 12), 4 * BEAT + 0.6, 0.5, 0.6, 0.003, 1800) + 0.5 * bowed(r, mtof(root - 5), 4 * BEAT + 0.6, 0.7, 0.6, 0.003, 1600)
        cadd(drone, x, b * 4 - 0.5)
    drums = np.zeros(NLOOP); toms = np.zeros(NLOOP); sn = np.zeros(NLOOP); sh = np.zeros(NLOOP); mt = np.zeros(NLOOP)
    patt = [(0, 1.0), (1.5, 0.45), (2, 0.85), (3, 0.5), (3.5, 0.4)]
    for b in range(BARS):
        for at, vel in patt:
            cadd(drums, vel * drum(r, r.uniform(52, 58), 0.3 if at else 0.45), b * 4 + at + r.uniform(-0.004, 0.004) / BEAT)
        if b in (1, 5): cadd(drums, 0.5 * drum(r, 56, 0.25), b * 4 + 2.75)  # syncope
        if b in (2, 6): cadd(drums, 0.6 * drum(r, 62, 0.2), b * 4 + 1.0); cadd(drums, 0.4 * drum(r, 50, 0.3), b * 4 + 2.5)
        if b in (0, 4): cadd(drums, 0.9 * drum(r, 40, 0.8, 0.2), b * 4)  # grosse caisse de guerre
        if b in (3, 7):
            for i, f in enumerate([150, 135, 120, 108, 96, 86]):
                cadd(toms, (0.45 + 0.1 * i) * drum(r, f, 0.16, 0.5), b * 4 + 1 + i * 0.5)
        # caisse claire / cadre : contre-temps, roulement accéléré en mesure 8
        for at, vel in [(1.0, .5), (3.0, .6)] if b >= 2 else [(3.0, .35)]:
            cadd(sn, vel * snare(r), b * 4 + at)
        if b == 7:
            for k in range(8): cadd(sn, (0.25 + 0.09 * k) * snare(r, 0.06), 7 * 4 + 2 + k * 0.25 * (1 - 0.04 * k))
        for s16 in range(16):  # shaker : accents mobiles, crescendo sur 8 mesures
            if b < 1 and s16 % 2: continue
            acc = 1.0 if s16 % 4 == 0 else (0.55 if s16 % 2 == 0 else 0.3)
            cadd(sh, (0.15 + 0.03 * b) * acc * r.uniform(0.8, 1.0) * shaker(r), b * 4 + s16 * 0.25 + r.uniform(-0.003, 0.003))
    # chaînes / enclume : frappes métalliques éparses
    for at, f in [(2 * 4 + 1.5, 1450), (2 * 4 + 3.5, 1930), (6 * 4 + 1.5, 1450), (6 * 4 + 2.5, 2200), (6 * 4 + 3.5, 1930)]:
        cadd(mt, 0.5 * peak(modal(r, [f, f * 2.76, f * 5.4], [0.25, 0.14, 0.07], [1, .5, .25], ns(1.0), 0.01)) * np.clip(tt(ns(1.0)) / 0.0004, 0, 1), at)
    osti = np.zeros(NLOOP); cel = np.zeros(NLOOP)
    for b, (root, q) in enumerate(CHORDS):
        for e8 in range(8):
            if b in (3, 7) and e8 in (5, 6): continue  # trous avant les fills
            acc = 1.0 if e8 in (0, 3, 6) else 0.55
            f = mtof(root - 12) * (2.0 if (b >= 4 and e8 == 7) else 1.0)  # saut d'octave en 2e moitié
            cadd(osti, acc * bowed(r, f, 0.34, 0.012, 0.12, 0.0, 2200), b * 4 + e8 * 0.5)
            if b >= 4 and e8 in (2, 5): cadd(cel, 0.6 * bowed(r, mtof(root), 0.28, 0.01, 0.1, 0.0, 3000), b * 4 + e8 * 0.5)  # contre-chant col legno
    clus = np.zeros(NLOOP)
    for b in range(0, BARS, 2):
        root = CHORDS[b][0]
        for iv, p in [(7, 0), (8, 0)]:  # quinte + sixte mineure : battement inquiet
            cadd(clus, bowed(r, mtof(root + iv + 12), 8 * BEAT + 0.8, 2.0, 1.2, 0.002, 3200, trem=6.5), b * 4 - 0.5)
    trem = np.zeros(NLOOP)
    for b in (2, 6): cadd(trem, bowed(r, mtof(CHORDS[b][0] + 19), 8 * BEAT + 0.5, 3.0, 1.0, 0.003, 3800, trem=7.5), b * 4 - 1)
    horn = np.zeros(NLOOP)
    for b, ln in [(0, 3.0), (4, 3.0), (2, 2.0), (6, 2.0)]:
        cadd(horn, bowed(r, mtof(CHORDS[b][0]), ln * BEAT, 0.12, 0.6, 0.002, 1400), b * 4)
    sub = np.zeros(NLOOP)
    for b, (root, q) in enumerate(CHORDS):
        for k in range(4): cadd(sub, (1.0 if k == 0 else 0.6) * np.sin(TAU * mtof(root - 24) * tt(ns(0.6))) * expenv(ns(0.6), 0.25, 0.01), b * 4 + k)
    rs = np.zeros(NLOOP); cadd(rs, riser(r, 8), -8); cadd(rs, 0.9 * crash(r), 0); cadd(rs, 0.6 * crash(r, 0.8), 16)
    st = (pan(0.62 * peak(drums), 0.0) + pan(0.38 * peak(toms), 0.25) + pan(0.40 * peak(osti), -0.25)
          + pan(0.22 * peak(drone), 0.1) + pan(0.16 * peak(clus), -0.4) + pan(0.22 * peak(sn), 0.15)
          + pan(0.14 * peak(sh), -0.3) + pan(0.18 * peak(cel), 0.45) + pan(0.15 * peak(trem), -0.5)
          + pan(0.18 * peak(horn), 0.0) + pan(0.14 * peak(sub), 0.0) + pan(0.12 * peak(mt), 0.5) + pan(0.18 * peak(rs), 0.0))
    st = st * dyn[:, None]
    st = circ_reverb(st, r, 0.28, 2.6, 0.42, 2400)
    return circ_hp(st, 32)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/workspace/enchantia/audio_src/wav')
    ap.add_argument('--only', choices=['sfx', 'music'])
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    if a.only != 'music':
        for key in KEYS:
            for v in range(1, 5):
                x = footstep(key[5:], v) if key.startswith('step_') else SFX[key](v)
                write(os.path.join(a.out, f'{key}_{v}.wav'), x)
            print('sfx', key, 'x4')
    if a.only != 'sfx':
        for name, fn in [('music_explore_stem', music_explore), ('music_combat_stem', music_combat)]:
            st = fn(); st = 0.8 * st / np.max(np.abs(st))
            assert len(st) == NLOOP == 1058400
            write(os.path.join(a.out, name + '.wav'), st); print('stem', name, len(st), 'samples')

if __name__ == '__main__':
    main()
