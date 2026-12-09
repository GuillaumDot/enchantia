#!/usr/bin/env python3
"""
Enchantia — synth_audio_reserve.py V2 (Bloc 3B, banque « réserve ») : synthèse 100 % originale numpy/scipy.

Produit les WAV sources (float32, 44,1 kHz) de la banque réserve (non branchée dans audio.js) :
  - 6 clés x 4 variantes mono :  step_cobble hit_blade hit_armor hit_crit_dismember bow_release wood_shatter
  - 8 SFX mono uniques :         door_creak spell_fire spell_frost spell_shadow grisou_detonate
                                 ui_parchment ui_iron_click ui_heartbeat_low (boucle de 2,4 s)
  - 7 ambiances stéréo bouclables de 24,000 s (1 058 400 éch.) :
        amb_z1_village amb_z2_marches amb_z3_swamp amb_z4_ruins amb_z5_peaks amb_rain_loop amb_rain
V2 : variantes = recettes distinctes (moteur de couches de synth_audio.py), SFX uniques multi-couches, ambiances en
lits superposés + évènements aléatoires rares (corbeaux, hibou, loup, cloches, grincements, gouttes, tonnerre...).
Les boucles sont construites en CIRCULAIRE (bruit coloré par FFT, LFO à nombre entier de cycles, évènements
enroulés, réverbération par convolution circulaire) : raccord fin->début continu par construction.

Déterministe (graine = crc32 du nom). Réutilise le moteur de synth_audio.py (importé, V2).
Usage :
  /workspace/enchantia/audio_src/.venv/bin/python scripts/synth_audio_reserve.py [--out DIR] [--only sfx|amb]
Puis : scripts/optimize_audio_reserve.sh
"""
import argparse, importlib.util, os
import numpy as np
from scipy import signal
from scipy.io import wavfile

_p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'synth_audio.py')
_s = importlib.util.spec_from_file_location('synth_audio_base', _p)
B = importlib.util.module_from_spec(_s); _s.loader.exec_module(B)
SR, TAU = B.SR, B.TAU
seed_of, ns, tt, filt, peak, expenv, sat, place, modal, sweep, svf_bp, room, finish = (
    B.seed_of, B.ns, B.tt, B.filt, B.peak, B.expenv, B.sat, B.place, B.modal, B.sweep, B.svf_bp, B.room, B.finish)
render = B.render
def rng(name): return np.random.default_rng(seed_of(name))
def att(n, a): return np.clip(tt(n) / a, 0, 1)

# =========================================================== SFX à 4 variantes (recettes du moteur de couches)
RES = {
 'step_cobble': {  # pavé : 1 talon dur, 2 pavé mouillé, 3 botte lourde + écho, 4 semelle cloutée
  1: dict(dur=.5, rev='hall', toe=(.085, .45, 1.0), layers=[(.9, 0, 'nb', 1800, 8500, .005, .0003), (.6, 0, 'modal', [420, 640, 970, 1450], [.04, .03, .02, .012], [1, .6, .4, .25]), (.5, 0, 'thump', 190, 110, .01, .03, .001)]),
  2: dict(dur=.55, rev='open', toe=(.1, .5, .95), layers=[(.7, 0, 'nb', 1500, 7000, .02, .002), (.6, 0, 'ping', 6, 1500, 3800, .015, .01, .3), (.5, 0, 'thump', 120, 68, .012, .04, .002), (.4, 0, 'svf', 1200, 500, .06, .1, .005, 2.5)]),
  3: dict(dur=.8, rev='cave', toe=(.12, .4, .92), layers=[(.9, 0, 'thump', 90, 48, .012, .09, .002), (.5, 0, 'nb', 600, 3500, .02, .001), (.6, 0, 'modal', [310, 610, 1020], [.07, .05, .03], [1, .6, .3]), (.3, 0, 'crack', 3000, 2500, 9000, .05, .04, .2)]),
  4: dict(dur=.45, rev='tin', toe=(.07, .6, 1.15), layers=[(.6, 0, 'nb', 3500, 11000, .004, .0003), (.7, 0, 'modal', [1800, 3100, 4700], [.03, .02, .012], [1, .6, .4]), (.4, 0, 'thump', 250, 170, .008, .025, .001), (.5, .01, 'nb', 2000, 8000, .003, .0002)])},
 'hit_blade': {  # 1 taille dans le tissu, 2 estoc, 3 déchirure, 4 coup tranchant dans la chair
  1: dict(dur=.5, rev='room', sat=1.5, layers=[(.7, 0, 'swish', 4800, 1800, .1, 1.4, 1.0), (.8, .06, 'nb', 600, 3500, .05, .002), (.7, .06, 'thump', 140, 85, .02, .07, .002), (.35, .06, 'svf', 900, 300, .05, .12, .004, 3), (.25, .06, 'modal', [3900, 6800], [.03, .02], [1, .5])]),
  2: dict(dur=.4, rev='dry', sat=1.4, layers=[(.8, 0, 'nb', 1800, 7000, .01, .0004), (.9, 0, 'thump', 250, 160, .01, .045, .001), (.4, .005, 'svf', 1400, 600, .04, .08, .002, 4)]),
  3: dict(dur=.55, rev='room', layers=[(.9, 0, 'crack', 6500, 1500, 9500, .16, .1, .3), (.5, 0, 'swish', 3500, 2500, .15, 1.0, .8), (.5, .1, 'thump', 330, 220, .02, .05, .002)]),
  4: dict(dur=.6, rev='cave', sat=1.7, layers=[(.7, 0, 'swish', 2400, 900, .1, 1.0, .8), (.9, .07, 'thump', 90, 45, .03, .1, .002), (.7, .07, 'svfam', 700, 250, .1, .16, .01, 3, 30, .8), (.5, .07, 'bub', 3, 200, 400, 0, .2), (.4, .07, 'nb', 250, 2000, .07, .002)])},
 'hit_armor': {  # 1 plastron, 2 mailles, 3 heaume, 4 bosse de bouclier
  1: dict(dur=.7, rev='room', sat=1.5, layers=[(.8, 0, 'modal', [560, 1299, 2380, 3713, 5096], [.11, .075, .05, .03, .02], [1, .7, .5, .35, .2]), (.6, 0, 'nb', 2500, 9000, .004, .0003), (.8, 0, 'thump', 90, 55, .02, .05, .002)]),
  2: dict(dur=.7, rev='open', layers=[(.7, 0, 'crack', 5000, 3500, 9500, .12, .09, .4), (.6, 0, 'modal', [900, 2100], [.04, .025], [1, .5]), (.7, 0, 'thump', 140, 95, .015, .05, .002), (.3, 0, 'nb', 1500, 6000, .01, .001)]),
  3: dict(dur=.9, rev='hall', layers=[(.8, 0, 'modal', [1200, 3100, 5600, 8300], [.3, .2, .12, .07], [1, .7, .45, .25]), (.6, 0, 'nb', 3000, 11000, .004, .0003), (.5, 0, 'thump', 190, 130, .01, .04, .001)]),
  4: dict(dur=.55, rev='cave', sat=1.6, layers=[(.8, 0, 'modal', [260, 610, 1040], [.07, .045, .03], [1, .6, .35]), (.6, 0, 'nb', 400, 3500, .015, .001), (.8, 0, 'thump', 70, 42, .03, .08, .002), (.3, 0, 'crack', 1500, 800, 4000, .05, .05, .2)])},
 'hit_crit_dismember': {
  1: dict(dur=1.0, rev='hall', sat=2.5, layers=[(1.0, 0, 'thump', 100, 38, .05, .3, .002), (.7, 0, 'crack', 2500, 900, 5000, .03, .15, .3), (.8, .05, 'svfam', 1000, 220, .2, .35, .03, 2.5, 28, 1.0), (.4, .4, 'bub', 6, 150, 450, 0, .5), (.5, .2, 'thump', 60, 36, .04, .2, .01)]),
  2: dict(dur=.95, rev='room', sat=2.0, layers=[(.8, 0, 'thump', 190, 110, .03, .12, .002), (1.0, 0, 'crack', 3000, 1000, 6500, .025, .1, .2), (.7, .05, 'svf', 1500, 350, .15, .25, .01, 3), (.4, .3, 'ping', 10, 1500, 3500, .015, .1, .6)]),
  3: dict(dur=1.1, rev='open', sat=1.8, layers=[(.7, 0, 'thump', 300, 150, .02, .07, .002), (.8, .08, 'crack', 3800, 500, 3200, .08, .3, .9), (.7, .05, 'bub', 14, 180, 600, 0, .8), (.7, .04, 'svf', 1700, 450, .25, .5, .04, 2.2)]),
  4: dict(dur=1.0, rev='cave', sat=2.2, layers=[(.8, 0, 'thump', 125, 75, .03, .25, .002), (.9, .02, 'crack', 800, 600, 2800, .04, .1, .4), (.8, .15, 'svfam', 500, 150, .2, .4, .05, 4, 18, 1.0), (.5, .3, 'bub', 5, 100, 260, 0, .4)])},
 'bow_release': {  # 1 corde d'arc moyen, 2 recurve aigu, 3 grand arc long + protège-bras, 4 claquement sec
  1: dict(dur=.85, rev='room', sat=1.3, layers=[(.8, 0, 'twang', 185, .05, .32, 8), (.5, 0, 'nb', 1500, 6500, .02, .001), (.5, 0, 'modal', [210, 470], [.025, .015], [1, .5]), (.25, .02, 'swish', 3500, 1700, .3, 2.0, .6)]),
  2: dict(dur=.6, rev='open', layers=[(.8, 0, 'twang', 330, .04, .22, 6), (.35, .02, 'swish', 5000, 2500, .2, 2.0, .5), (.4, 0, 'nb', 3000, 9000, .006, .0004)]),
  3: dict(dur=.9, rev='hall', sat=1.4, layers=[(.8, 0, 'twang', 110, .06, .45, 10), (.7, 0, 'thump', 85, 50, .02, .07, .002), (.6, 0, 'nb', 800, 3500, .015, .0006), (.25, .03, 'swish', 2500, 1200, .35, 2.0, .6)]),
  4: dict(dur=.5, rev='tin', layers=[(.8, 0, 'nb', 1000, 6000, .005, .0003), (.7, .0, 'crack', 4000, 1500, 7000, .04, .05, .1), (.7, 0, 'twang', 480, .03, .08, 4), (.5, 0, 'modal', [260, 520], [.03, .02], [1, .5])])},
 'wood_shatter': {  # 1 caisse, 2 grosse poutre, 3 mobilier, 4 branche + feuilles
  1: dict(dur=1.15, rev='room', sat=1.8, layers=[(.7, 0, 'modal', [200, 430, 800], [.08, .05, .03], [1, .6, .35]), (.9, 0, 'nb', 700, 4500, .015, .0004), (.7, .005, 'crack', 3000, 900, 6000, .06, .12, .5), (.4, .2, 'ping', 6, 300, 800, .04, 0, .7)]),
  2: dict(dur=1.4, rev='cave', sat=2.0, layers=[(.5, 0, 'creak', 170, .3, 28), (.9, .28, 'thump', 85, 45, .04, .15, .002), (.8, .28, 'nb', 500, 3500, .03, .001), (.7, .28, 'crack', 1500, 800, 4500, .1, .3, .9), (.3, .8, 'ping', 5, 250, 600, .05, 0, .4)]),
  3: dict(dur=1.2, rev='hall', sat=1.6, layers=[(.7, 0, 'modal', [150, 330, 520, 870], [.1, .07, .05, .03], [1, .7, .5, .3]), (.8, 0, 'nb', 900, 5500, .012, .0004), (.7, .005, 'crack', 2800, 1000, 6500, .05, .15, .6), (.35, .25, 'ping', 8, 350, 1100, .035, 0, .7)]),
  4: dict(dur=1.0, rev='open', layers=[(.9, 0, 'nb', 900, 4500, .02, .0004), (.6, 0, 'crack', 4000, 3000, 9500, .3, .35, .8), (.5, 0, 'thump', 130, 70, .02, .05, .002), (.5, .05, 'rustle', 2500, 9000, .6, 25)])},
}
SFX4 = {k: (lambda v, k=k: render(f'{k}_{v}', RES[k][v])) for k in RES}

# =========================================================== SFX uniques (multi-couches)
SINGLE = {
 'door_creak': dict(dur=1.95, rev='room', fout=.12, layers=[(.85, .02, 'creak', 140, 1.65, 34), (.5, .1, 'creak', 230, 1.5, 52), (.35, .4, 'creak', 95, 1.2, 22), (.5, 0, 'modal', [900, 2100, 3300], [.012, .008, .006], [1, .5, .3]), (.4, 0, 'nb', 1500, 5000, .004, .0002), (.45, 1.72, 'thump', 90, 55, .02, .15, .002), (.5, 1.72, 'modal', [95, 180], [.1, .06], [1, .5]), (.25, 1.66, 'crack', 900, 500, 2500, .05, .1, .3)]),
 'spell_fire': dict(dur=1.5, rev='room', fout=.2, layers=[(.5, 0, 'nb', 1000, 6000, .04, .004), (.7, 0, 'thump', 120, 48, .04, .25, .01), (.9, 0, 'swish', 400, 3200, .9, 1.3, .8), (.7, .05, 'swish', 150, 900, 1.2, 1.0, .9), (.6, 0, 'crack', 1800, 1500, 7500, 1.0, .9, 1.4), (.35, .4, 'ping', 10, 2000, 6000, .01, 0, 1.0)]),
 'spell_frost': dict(dur=1.6, rev='tin', fout=.25, layers=[(.5, 0, 'swish', 3000, 8000, 1.1, 1.0, .6), (.5, 0, 'ping', 16, 2000, 6500, .12, 0, .9), (.4, .1, 'ping', 10, 3500, 9000, .06, 0, 1.0), (.4, 0, 'crack', 1200, 3000, 9000, .3, .5, .9), (.5, 0, 'thump', 500, 200, .1, .15, .01), (.3, 0, 'modal', [1760, 2637, 3951], [.8, .6, .4], [1, .7, .5])]),
 'spell_shadow': dict(dur=1.7, rev='cave', fout=.25, layers=[(.8, 0, 'drone', 110, 60, .7, .25), (.5, .2, 'svfam', 1300, 700, .6, .6, .4, 5, 6, .8), (.5, 0, 'lpn', 400, .5, .4), (.45, 0, 'swish', 200, 1500, .8, 2.0, .5), (.4, 1.0, 'thump', 55, 35, .05, .5, .02), (.2, .3, 'modal', [311, 440], [.8, .8], [1, .8])]),
 'grisou_detonate': dict(dur=2.4, rev='cave', sat=2.2, fout=.5, hp=24, layers=[(.5, 0, 'swish', 500, 2500, .25, 1.0, .5), (.55, .25, 'nb', 600, 6000, .02, .0004), (1.0, .25, 'thump', 90, 28, .18, .55, .003), (.9, .25, 'lpn', 140, .9, .05), (.5, .25, 'nb', 150, 900, .35, .03), (.4, .5, 'crack', 900, 300, 3000, .3, .8, 1.8), (.3, .25, 'thump', 45, 30, .5, .9, .01), (.35, 1.1, 'thump', 60, 34, .1, .3, .01)]),
 'ui_parchment': dict(dur=.55, rev='dry', hp=120, layers=[(.9, 0, 'rustle', 1800, 9000, .5, 18), (.5, 0, 'crack', 220, 2500, 8500, .3, .5, .5), (.3, 0, 'rustle', 300, 900, .5, 14)]),
 'ui_iron_click': dict(dur=.28, rev='dry', hp=200, fout=.05, layers=[(1.0, 0, 'modal', [1150, 3174, 6210], [.03, .018, .01], [1, .6, .35]), (.6, 0, 'nb', 2500, 8000, .003, .0002), (.7, .085, 'modal', [780, 2153, 4212], [.03, .018, .01], [1, .6, .35]), (.4, .085, 'nb', 2500, 8000, .003, .0002), (.25, .0, 'thump', 300, 180, .01, .02, .001)]),
}
SFX1 = {k: (lambda k=k: render(k, SINGLE[k])) for k in SINGLE}

def cfilt(x, kind, f, order=2):
    n = len(x); return filt(np.tile(x, 3), kind, f, order)[n:2 * n]

def sfx_ui_heartbeat_low():
    """Battement grave 50 bpm, boucle circulaire de 2,400 s : 2 battements légèrement différents, clapet, souffle de sang, salle sourde."""
    r = rng('ui_heartbeat_low'); N = ns(2.4)
    def put(buf, x, at):
        idx = (np.arange(len(x)) + ns(at)) % N; np.add.at(buf, idx, x)
    def beat(f, tau, m=ns(0.6)):
        t = tt(m); ph = np.cumsum(f * (1 + 0.7 * np.exp(-t / 0.025))) / SR
        return (np.sin(TAU * ph) + 0.35 * np.sin(TAU * 2 * ph)) * np.exp(-t / tau) * np.clip(t / 0.006, 0, 1)
    out = np.zeros(N); valve = np.zeros(N); blood = np.zeros(N)
    for at, f, tau, a in [(0.0, 52, 0.07, 1.0), (0.30, 61, 0.06, 0.72), (1.25, 49, 0.075, 0.92), (1.56, 58, 0.065, 0.66)]:
        put(out, a * beat(f, tau), at)
        m = ns(0.05); put(valve, 0.5 * a * B.nb(r, m, 180, 700, 0.012, 0.001), at + 0.004)
        m = ns(0.22); put(blood, 0.35 * a * B.svfn(r, m, 350, 160, 0.08, 0.09, 0.02, 2.5), at + 0.04)
    sub = np.sin(TAU * 31 * np.arange(N) / SR * 1.0) * 0.0
    x = cfilt(out, 'lowpass', 240, 2) + 0.12 * cfilt(valve, 'lowpass', 900, 2) + 0.15 * cfilt(blood, 'lowpass', 500, 2)
    rt = filt(np.tile(r.standard_normal(N), 3), 'lowpass', 120, 2)[N:2 * N]
    x = x + 0.04 * rt / (np.std(rt) + 1e-9) * (0.6 + 0.4 * np.sin(TAU * np.arange(N) / N))
    ir = filt(r.standard_normal(ns(0.5)), 'lowpass', 400) * np.exp(-tt(ns(0.5)) / 0.15); ir[:ns(0.01)] = 0; ir /= np.sqrt((ir ** 2).sum())
    H = np.fft.rfft(ir, N); x = x + 0.3 * np.fft.irfft(np.fft.rfft(x) * H, N)  # réverbération circulaire
    return (0.9 * x / np.max(np.abs(x))).astype(np.float32)
SFX1['ui_heartbeat_low'] = sfx_ui_heartbeat_low

# =========================================================== ambiances stéréo bouclables (24 s)
LT = 24.0; NL = ns(LT); T = np.arange(NL) / SR; FQ = np.fft.rfftfreq(NL, 1 / SR)
def bmask(lo, hi, sl=2.0, sh=2.0):
    f = np.maximum(FQ, 1e-3)
    m = 1 / np.sqrt(1 + (lo / f) ** (2 * sl)) / np.sqrt(1 + (f / hi) ** (2 * sh)); m[0] = 0; return m
def cnoise(r, mask):
    x = np.fft.irfft(np.fft.rfft(r.standard_normal(NL)) * mask, NL); return x / (np.std(x) + 1e-12)
def lfo(k, ph=0.0): return np.sin(TAU * k * T / LT + ph)
def gust(r, ks=(1, 2, 3, 5), depth=0.7):
    s = sum(np.sin(TAU * k * T / LT + r.uniform(0, TAU)) / np.sqrt(k) for k in ks); s = s / np.max(np.abs(s))
    return (1 - depth) + depth * (0.5 + 0.5 * s)
def wrap_place(buf, x, at):
    i = ns(at) % NL; idx = (np.arange(len(x)) + i) % NL; np.add.at(buf, idx, x)
def pan(x, p):
    a = (p + 1) * np.pi / 4; return np.stack([np.cos(a) * x, np.sin(a) * x], 1)
def circ_rev(st, r, dur, tau, mix, lp):
    out = st.copy()
    for c in range(2):
        m = ns(dur); ir = filt(r.standard_normal(m), 'lowpass', lp) * np.exp(-tt(m) / tau); ir[:ns(0.01)] = 0
        ir /= np.sqrt(np.sum(ir ** 2)) + 1e-12
        out[:, c] += mix * np.fft.irfft(np.fft.rfft(st[:, c]) * np.fft.rfft(ir, NL), NL)
    return out
def scatter(r, fn, count, t0=0.0, t1=LT, pans=(-0.9, 0.9), gain=(0.5, 1.0), lp=None):
    """Évènements aléatoires rares (position, panoramique, gain tirés), enroulés sur la boucle."""
    ev = np.zeros((NL, 2))
    for _ in range(count):
        x = fn(r)
        if lp: x = filt(x, 'lowpass', lp)
        b = np.zeros(NL); wrap_place(b, r.uniform(*gain) * x, r.uniform(t0, t1)); ev += pan(b, r.uniform(*pans))
    return ev
def wind(r, mid, lowlp=380, gk=(1, 2, 3), depth=0.7, midamt=0.6):
    ch = []
    for c in range(2):
        g = gust(r, gk, depth)
        low = cnoise(r, bmask(25, lowlp, 2, 3)); md = cnoise(r, bmask(mid[0], mid[1], 2, 3))
        ch.append(low * (0.55 + 0.45 * g) + midamt * md * g ** 2)
    return np.stack(ch, 1)
def howl(r, freqs, depth=0.9, amt=1.0):
    ch = []
    for c in range(2):
        s = np.zeros(NL)
        for f in freqs:
            fc = f * r.uniform(0.97, 1.03); m = np.exp(-0.5 * ((FQ - fc) / (fc * 0.018)) ** 2)
            s += cnoise(r, m) * (0.5 + 0.5 * depth * lfo(int(r.integers(1, 6)), r.uniform(0, TAU)))
        ch.append(s / np.sqrt(len(freqs)))
    return amt * np.stack(ch, 1)
def sig(x): return x / (np.max(np.abs(x)) + 1e-12)
# --- évènements
def crow(r, f0=None, dur=None, lp=2600):
    f0 = f0 or r.uniform(430, 560); dur = dur or r.uniform(0.26, 0.38); n = ns(dur); t = tt(n)
    ph = np.cumsum(f0 * (1 - 0.25 * t / dur) * (1 + 0.03 * np.sin(TAU * 38 * t))) / SR
    y = sig(filt(2 * (ph % 1) - 1, 'bandpass', [800, 1900])) * np.clip(np.sin(np.pi * t / dur), 0, 1) ** 0.6
    out = np.zeros(ns(1.2))
    for i in range(int(r.integers(2, 5))): place(out, (0.9 ** i) * y, i * (dur + r.uniform(0.12, 0.22)))
    return filt(out, 'lowpass', lp)
def bell(r, f0=196, dur=5.5):
    m = ns(dur); return sig(modal(r, f0 * np.array([0.5, 1, 1.19, 1.56, 2.0, 2.52, 3.1]), np.array([3.4, 2.8, 1.9, 1.5, 1.0, .7, .5]), [.6, 1, .5, .6, .4, .25, .15], m)) * att(m, 0.003)
def drip(r):
    m = ns(0.4); f = r.uniform(900, 2300); t = tt(m)
    return np.sin(TAU * np.cumsum(f * (1 + 0.6 * (1 - np.exp(-t / 0.012)))) / SR) * np.exp(-t / r.uniform(0.03, 0.07))
def creak_ev(r, dur=None, f0=None): return B.creak(r, ns(dur or r.uniform(0.7, 1.4)), f0 or r.uniform(110, 190), r.uniform(20, 40))
def owl(r):
    out = np.zeros(ns(2.0)); f = r.uniform(330, 400)
    for i, (at, d) in enumerate([(0.0, 0.32), (0.55, 0.28), (1.1, 0.7)]):
        m = ns(d); t = tt(m); ph = np.cumsum(f * (1 + 0.1 * np.sin(np.pi * t / d) - 0.12 * t / d)) / SR
        place(out, (np.sin(TAU * ph) + 0.3 * np.sin(TAU * 2 * ph)) * np.sin(np.pi * t / d) ** 1.5, at)
    return filt(out, 'lowpass', 1500)
def wolf(r):
    n = ns(r.uniform(3.4, 4.2)); t = tt(n); u = t / t[-1]
    ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    f = (270 + 170 * ss(t / 1.0) - 150 * ss((t - 0.6 * t[-1]) / 1.2)) * (1 + 0.012 * np.sin(TAU * 5.2 * t) * ss(t / 1.2))
    ph = np.cumsum(f) / SR; y = sum(np.sin(k * ph) / k ** 1.2 for k in range(1, 7))
    y = filt(y, 'bandpass', [250, 2400]) * np.clip(np.sin(np.pi * u), 0, 1) ** 0.8 + 0.03 * filt(r.standard_normal(n), 'bandpass', [600, 2500]) * np.sin(np.pi * u)
    return filt(sig(y), 'lowpass', 1800)
def hawk(r):
    n = ns(0.9); t = tt(n); ph = np.cumsum(2700 - 800 * (t / t[-1]) ** 0.6 + 60 * np.sin(TAU * 12 * t)) / SR
    return filt(sig(np.sin(ph) + 0.35 * np.sin(2 * ph)) * np.sin(np.pi * t / t[-1]) ** 1.5 * np.exp(-t / 0.5), 'lowpass', 5000)
def cricket_chirp(r):
    f = r.uniform(3700, 4700); n = ns(0.12); t = tt(n)
    return np.sin(TAU * f * t) * (0.5 + 0.5 * np.sign(np.sin(TAU * 78 * t))) * np.sin(np.pi * t / t[-1])
def frog_low(r):
    m = ns(r.uniform(0.18, 0.3)); t = tt(m); f = r.uniform(330, 520)
    y = np.sin(TAU * np.cumsum(f * (1 + 0.25 * np.sin(TAU * 3 * t))) / SR) * (0.55 + 0.45 * np.sign(np.sin(TAU * r.uniform(22, 34) * t)))
    return sig(filt(y, 'bandpass', [250, 1600])) * np.clip(np.sin(np.pi * t / t[-1]), 0, 1) ** 0.7
def frog_peep(r):
    out = np.zeros(ns(0.5)); f = r.uniform(1500, 2100)
    for i in range(int(r.integers(2, 5))):
        m = ns(0.06); t = tt(m); place(out, np.sin(TAU * np.cumsum(f * (1 + 0.3 * t / t[-1])) / SR) * np.sin(np.pi * t / t[-1]), i * 0.11)
    return out
def bubble(r):
    m = ns(r.uniform(0.03, 0.09)); f = r.uniform(120, 360); return sweep(f, f * r.uniform(1.8, 3), m) * expenv(m, m / SR / 3, 0.002)
def plop(r):
    m = ns(0.12); return sweep(r.uniform(350, 500), r.uniform(120, 180), m) * expenv(m, 0.03, 0.002) + 0.5 * filt(r.standard_normal(m), 'bandpass', [500, 2500]) * expenv(m, 0.015)
def bat(r):
    n = ns(0.45); t = tt(n); return sig(filt(r.standard_normal(n), 'bandpass', [1800, 6500])) * (0.5 + 0.5 * np.sign(np.sin(TAU * r.uniform(18, 26) * t))) * np.sin(np.pi * t / t[-1]) ** 2
def stone_settle(r):
    m = ns(0.6); return 0.7 * sig(modal(r, [48, 96, 170], [.22, .14, .08], [1, .6, .3], m)) * att(m, 0.004) + 0.25 * sig(filt(r.standard_normal(m), 'lowpass', 900)) * expenv(m, 0.2, 0.002)
def rubble(r):
    return 0.6 * B.crackle(r, ns(1.4), 500, 600, 3200, 0.8, 0.35)
def ice_groan(r):
    m = ns(r.uniform(1.0, 1.8)); t = tt(m)
    y = np.sin(TAU * np.cumsum(1300 - 550 * t / t[-1] + 25 * np.sin(TAU * 7 * t)) / SR) * np.exp(-t / 0.45) * (0.5 + 0.5 * np.sign(np.sin(TAU * 38 * t)))
    return filt(y, 'lowpass', 2400)
def clink(r):
    m = ns(0.6); f = r.uniform(1300, 2300); return sig(modal(r, [f, f * 2.76, f * 5.4], [0.3, 0.15, 0.07], [1, .5, .25], m)) * att(m, 0.0004)
def thunder(r, near=0.4, dur=7.0):
    n = ns(dur); t = tt(n); env = np.zeros(n)
    for i in range(int(r.integers(4, 8))):
        c = r.uniform(0.05, 0.55) * dur; w = r.uniform(0.25, 0.7); env += (1 - 0.1 * i) * np.exp(-0.5 * ((t - c) / w) ** 2)
    env = np.clip(env, 0, None) * np.exp(-t / (dur * 0.38)) * att(n, 0.15 + 0.3 * (1 - near))
    low = sig(filt(r.standard_normal(n), 'lowpass', 130 + 100 * near, 3)) * env
    mid = sig(filt(r.standard_normal(n), 'bandpass', [140, 900])) * env ** 2 * 0.45
    cr = near * (sig(filt(r.standard_normal(n), 'bandpass', [800, 6000])) * np.exp(-t / 0.05) + 0.5 * sig(filt(r.standard_normal(n), 'bandpass', [400, 3000])) * np.exp(-np.maximum(t - 0.05, 0) / 0.3) * np.exp(-t / 0.8))
    return sig(low + mid + cr)
def banner(r):
    n = ns(6.0); t = tt(n); am = 0.5 + 0.5 * np.sign(np.sin(TAU * np.cumsum(7 + 2 * np.sin(TAU * 0.4 * t)) / SR))
    return sig(filt(r.standard_normal(n), 'bandpass', [400, 2600])) * filt(am, 'lowpass', 40) * np.sin(np.pi * t / t[-1]) ** 1.3

def amb_z1_village():
    r = rng('amb_z1_village'); st = 0.5 * wind(r, (200, 900), 320, (1, 2, 3), 0.5, 0.45)
    st += 0.14 * howl(r, [880, 1320], 0.9, 1.0) * np.stack([gust(r, (1, 2), 0.9)] * 2, 1)  # sifflement dans les avant-toits
    imp = (r.random(NL) < 70 * (0.5 + 0.5 * lfo(3, 1.0)) / SR) * r.random(NL) ** 3 * r.choice([-1, 1], NL)
    fire = 0.5 * sig(cfilt(imp, 'bandpass', [900, 6500])) + 0.5 * sig(cfilt(imp * (r.random(NL) < .2), 'lowpass', 400)) + 0.15 * cnoise(r, bmask(60, 220, 2, 3)) * (0.6 + 0.4 * lfo(7, 0.3))
    st += pan(0.2 * fire / (np.std(fire) * 4 + 1e-9), -0.55)
    st += np.stack([0.06 * cnoise(r, bmask(1800, 6500, 2, 3)) * gust(r, (2, 3, 4), 0.9) ** 2 for _ in range(2)], 1)  # feuilles mortes
    bl = np.zeros(NL)
    t0 = r.uniform(2, 6)
    for i in range(3): wrap_place(bl, 0.3 * cfilt(bell(r, 196), 'lowpass', 1700), t0 + i * 4.3)  # glas : trois coups
    st += pan(bl, 0.45)
    st += scatter(r, lambda r: creak_ev(r, None, None), 3, pans=(-0.8, -0.4), gain=(.25, .4), lp=3500)
    st += scatter(r, lambda r: crow(r), 3, pans=(-0.9, 0.9), gain=(.2, .32), lp=2300)
    st += scatter(r, owl, 1, pans=(0.3, 0.8), gain=(.2, .28))
    st += scatter(r, clink, 4, 10, 18, pans=(-0.7, -0.5), gain=(.07, .12), lp=5000)  # forge lointaine
    return circ_rev(st, r, 1.4, 0.45, 0.28, 3000)

def amb_z2_marches():
    r = rng('amb_z2_marches'); st = 0.8 * wind(r, (300, 2000), 450, (1, 2, 3, 4), 0.85, 0.75)
    for c in range(2):
        st[:, c] += 0.28 * cnoise(r, bmask(3200, 9500, 2, 3)) * gust(r, (1, 2, 3, 6), 0.9) ** 2.5
    st += np.stack([0.25 * cnoise(r, bmask(22, 90, 2, 3)) * (0.6 + 0.4 * lfo(1, ph)) for ph in (0, 1.3)], 1)
    st += 0.1 * howl(r, [420, 640], 0.9, 1.0) * np.stack([gust(r, (1, 3), 0.9)] * 2, 1)
    st += scatter(r, banner, 2, pans=(-0.8, -0.3), gain=(.12, .2), lp=3000)
    st += scatter(r, lambda r: crow(r), 3, pans=(-0.9, 0.9), gain=(.2, .3), lp=2300)
    st += scatter(r, wolf, 1, 3, 15, pans=(-0.5, 0.5), gain=(.22, .3))
    st += scatter(r, lambda r: thunder(r, 0.1, 8.0), 1, pans=(-0.2, 0.2), gain=(.3, .4))
    st += scatter(r, hawk, 1, pans=(-0.7, 0.7), gain=(.08, .14))
    return circ_rev(st, r, 1.6, 0.6, 0.32, 3500)

def amb_z3_swamp():
    r = rng('amb_z3_swamp'); st = np.stack([0.5 * cnoise(r, bmask(35, 220, 2, 3)) * (0.7 + 0.3 * lfo(1, p)) for p in (0, 2.0)], 1)
    st += 0.12 * wind(r, (200, 700), 260, (1, 2), 0.4, 0.3)
    for c in range(2):
        am = 0.5 + 0.5 * np.sin(TAU * int(r.integers(900, 1300)) * T / LT)
        st[:, c] += 0.15 * cnoise(r, bmask(3000, 6200, 3, 3)) * am * (0.5 + 0.5 * lfo(2, r.uniform(0, TAU))) * (0.6 + 0.4 * lfo(3, 2.0))
        st[:, c] += 0.1 * cnoise(r, bmask(1500, 2600, 3, 3)) * (0.5 + 0.5 * np.sin(TAU * int(r.integers(2400, 3200)) * T / LT)) * (0.5 + 0.5 * lfo(1, r.uniform(0, TAU)))  # moustiques
        st[:, c] += 0.08 * cnoise(r, bmask(2500, 7000, 2, 3)) * gust(r, (2, 3, 5), 0.9) ** 2  # roseaux
    st += scatter(r, cricket_chirp, 70, pans=(-0.9, 0.9), gain=(.05, .1))
    st += scatter(r, frog_low, 11, pans=(-0.9, 0.9), gain=(.15, .35))
    st += scatter(r, frog_peep, 9, pans=(-0.9, 0.9), gain=(.06, .14))
    st += scatter(r, bubble, 26, pans=(-0.8, 0.8), gain=(.15, .4))
    st += scatter(r, plop, 4, pans=(-0.8, 0.8), gain=(.2, .4))
    st += scatter(r, owl, 1, pans=(-0.8, 0.8), gain=(.15, .22))
    return circ_rev(st, r, 1.8, 0.7, 0.35, 2800)

def amb_z4_ruins():
    r = rng('amb_z4_ruins')
    st = 0.35 * wind(r, (200, 700), 220, (1, 2), 0.6, 0.3) + 0.55 * howl(r, [310, 465, 700, 1050], 0.9, 0.9)
    st += np.stack([0.5 * cnoise(r, bmask(20, 90, 2, 3)) * (0.7 + 0.3 * lfo(1, p)) for p in (0, 1.5)], 1)
    st += scatter(r, drip, 16, pans=(-0.8, 0.8), gain=(.3, .8))
    st += scatter(r, stone_settle, 3, pans=(-0.5, 0.5), gain=(.6, .9))
    st += scatter(r, rubble, 2, pans=(-0.8, 0.8), gain=(.15, .3))
    st += scatter(r, bat, 3, pans=(-0.9, 0.9), gain=(.1, .2))
    st += scatter(r, lambda r: creak_ev(r, r.uniform(1.0, 1.8), r.uniform(80, 120)), 2, pans=(-0.7, 0.7), gain=(.2, .3), lp=2500)
    st += scatter(r, lambda r: 0.8 * cfilt(bell(r, 147, 6.0), 'lowpass', 1400), 1, 4, 18, pans=(-0.4, 0.4), gain=(.18, .25))
    return circ_rev(st, r, 3.0, 1.0, 0.6, 3500)

def amb_z5_peaks():
    r = rng('amb_z5_peaks'); st = 1.0 * wind(r, (500, 3500), 600, (1, 2, 3, 5), 0.9, 1.0)
    st += 0.55 * howl(r, [520, 780, 1180], 1.0, 1.0) * np.stack([gust(r, (1, 2), 0.8)] * 2, 1)
    st += 0.3 * howl(r, [330, 1700], 1.0, 1.0) * np.stack([gust(r, (3, 4), 0.9)] * 2, 1)
    for c in range(2): st[:, c] += 0.16 * cnoise(r, bmask(5000, 11000, 2, 3)) * gust(r, (1, 3, 4), 0.9) ** 3
    av = np.zeros(NL); n = ns(7.0); t = tt(n)
    wrap_place(av, 0.5 * sig(filt(r.standard_normal(n), 'lowpass', 160, 3)) * np.sin(np.pi * t / t[-1]) ** 2 + 0.2 * B.crackle(r, n, 300, 100, 600, 3.0, None) * np.sin(np.pi * t / t[-1]), r.uniform(4, 14))
    st += pan(av, 0.0) * 0.5
    st += scatter(r, ice_groan, 3, pans=(-0.7, 0.7), gain=(.12, .2))
    st += scatter(r, hawk, 1, pans=(-0.7, 0.7), gain=(.1, .16))
    st += scatter(r, lambda r: thunder(r, 0.05, 8.0), 1, pans=(-0.2, 0.2), gain=(.2, .3))
    return circ_rev(st, r, 2.5, 1.2, 0.45, 4500)

def amb_rain(name):
    r = rng(name); st = np.zeros((NL, 2))
    for c in range(2):
        dens = 1 + 0.12 * lfo(1, r.uniform(0, TAU)) + 0.08 * lfo(3, r.uniform(0, TAU))
        hiss = cnoise(r, bmask(1500, 9500, 1.5, 2.5)); pat = cnoise(r, bmask(400, 2600, 2, 3))
        imp = (r.random(NL) < 5500 * dens / SR) * r.random(NL) ** 2
        drop = sig(cfilt(imp, 'highpass', 3000)) / 3
        leaves = cnoise(r, bmask(2500, 7000, 2, 2.5)) * (0.5 + 0.5 * lfo(2, r.uniform(0, TAU)))
        gutter = cnoise(r, bmask(700, 3200, 2, 3)) * (0.6 + 0.4 * lfo(5, r.uniform(0, TAU))) * (0.5 + 0.5 * lfo(1, r.uniform(0, TAU)))
        st[:, c] = (0.75 * hiss + 0.5 * pat + 0.6 * drop + 0.18 * leaves + (0.12 if c == 0 else 0.07) * gutter) * dens + 0.35 * cnoise(r, bmask(30, 220, 2, 3))
        st[:, c] *= gust(r, (1, 2), 0.25)  # rafales
    def hd(r):
        m = ns(0.05); f = r.uniform(1800, 4200); return modal(r, [f, f * 1.7], [0.008, 0.005], [1, .4], m) * att(m, 0.0003)
    ev = scatter(r, hd, 75, pans=(-0.9, 0.9), gain=(.15, .45))
    ev += scatter(r, drip, 14, pans=(-0.8, 0.8), gain=(.08, .2), lp=6000)  # gouttières
    ev += scatter(r, plop, 8, pans=(-0.8, 0.8), gain=(.05, .12))  # flaques
    th = scatter(r, lambda r: thunder(r, r.uniform(0.1, 0.5), 7.5), 2, pans=(-0.3, 0.3), gain=(.45, .75))
    return circ_rev(st + 0.6 * ev + 0.5 * th, r, 0.9, 0.3, 0.2, 5000)

AMBS = {'amb_z1_village': amb_z1_village, 'amb_z2_marches': amb_z2_marches, 'amb_z3_swamp': amb_z3_swamp,
        'amb_z4_ruins': amb_z4_ruins, 'amb_z5_peaks': amb_z5_peaks,
        'amb_rain_loop': lambda: amb_rain('amb_rain_loop'), 'amb_rain': lambda: amb_rain('amb_rain')}

def write(path, x): wavfile.write(path, SR, np.asarray(x, dtype=np.float32))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/workspace/enchantia/audio_src/wav_reserve')
    ap.add_argument('--only', choices=['sfx', 'amb'])
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    if a.only != 'amb':
        for key, fn in SFX4.items():
            for v in range(1, 5): write(os.path.join(a.out, f'{key}_{v}.wav'), fn(v))
            print('sfx', key, 'x4')
        for key, fn in SFX1.items():
            write(os.path.join(a.out, f'{key}.wav'), fn()); print('sfx', key)
    if a.only != 'sfx':
        for key, fn in AMBS.items():
            x = fn(); x = 0.8 * x / np.max(np.abs(x)); assert len(x) == NL == 1058400
            write(os.path.join(a.out, f'{key}.wav'), x); print('amb', key, len(x), 'samples', f'{len(x)/SR:.3f}s')

if __name__ == '__main__':
    main()
