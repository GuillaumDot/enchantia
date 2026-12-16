// www/src/music_inst.js — Instruments de la musique de combat, synthétisés en Web Audio (aucun fichier) : grands tambours (taiko),
// toms, tambour militaire, tambour sur cadre, hochet, bâtons, cymbale, cœur ; basse, ostinato de cordes, luth, nappe de cordes,
// cuivres, chœur (formants « a »), bourdon de vielle à roue, cloche. Chaque instrument : (M, dest, t, note MIDI, force, durée s).
// M = { ctx, noise } ; tout nœud créé s'arrête de lui-même (stop programmé), rien ne reste en mémoire après la note.
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function amp(c, dest, t, a, peak, hold, rel) { // enveloppe attaque / tenue / relâche
  const g = c.createGain(), v = Math.max(0.0002, peak);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
  if (hold > 0) g.gain.setValueAtTime(v, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + Math.max(0, hold) + rel); g.connect(dest); return g;
}
function osc(c, type, f, t, end, det = 0) { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.start(t); o.stop(end + 0.05); return o; }
function hit(M, dest, t, f0, f1, dec, v, type = 'sine') { // membrane : hauteur qui tombe, chute exponentielle
  const c = M.ctx, o = osc(c, type, f0, t, t + dec); o.frequency.exponentialRampToValueAtTime(f1, t + dec * 0.6); o.connect(amp(c, dest, t, 0.004, v, 0, dec));
}
function nz(M, dest, t, dec, type, f, q, v, att = 0.002) { // bruit filtré (peau, métal, souffle)
  const c = M.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(); s.buffer = M.noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  s.connect(fl); fl.connect(amp(c, dest, t, att, v, 0, dec)); s.start(t, (t * 7.31) % 0.9); s.stop(t + att + dec + 0.05);
}
function lowpass(c, dest, t, f0, f1, at, q = 1) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.Q.value = q; l.frequency.setValueAtTime(f0, t); l.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + at); l.connect(dest); return l; }

export const INST = Object.freeze({
  taiko(M, d, t, m, v) { hit(M, d, t, 125, 46, 0.75, v * 0.95); hit(M, d, t, 260, 90, 0.12, v * 0.25, 'triangle'); nz(M, d, t, 0.06, 'lowpass', 900, 0.7, v * 0.45); },
  tom(M, d, t, m, v) { hit(M, d, t, 190, 95, 0.32, v * 0.6); nz(M, d, t, 0.04, 'bandpass', 1400, 1, v * 0.2); },
  snare(M, d, t, m, v) { nz(M, d, t, 0.13, 'bandpass', 2600, 0.8, v * 0.42); nz(M, d, t, 0.05, 'highpass', 5200, 0.7, v * 0.2); hit(M, d, t, 240, 170, 0.07, v * 0.22, 'triangle'); },
  frame(M, d, t, m, v) { hit(M, d, t, 105, 68, 0.28, v * 0.6); nz(M, d, t, 0.05, 'bandpass', 950, 1.4, v * 0.3); },
  shaker(M, d, t, m, v) { nz(M, d, t, 0.05, 'highpass', 6500, 0.7, v * 0.16, 0.012); },
  clack(M, d, t, m, v) { nz(M, d, t, 0.03, 'bandpass', 2400, 6, v * 0.5); hit(M, d, t, 1250, 1180, 0.03, v * 0.12, 'triangle'); },
  cymbal(M, d, t, m, v) { nz(M, d, t, 1.8, 'highpass', 4200, 0.6, v * 0.2, 0.004); nz(M, d, t, 1.1, 'bandpass', 8000, 1.5, v * 0.12); },
  heart(M, d, t, m, v) { hit(M, d, t, 62, 40, 0.22, v * 0.7); },
  bass(M, d, t, m, v, dur) {
    const c = M.ctx, f = hz(m), end = t + dur + 0.12, l = lowpass(c, amp(c, d, t, 0.008, v * 0.32, Math.max(0, dur - 0.05), 0.12), t, 520, 220, dur + 0.1, 2);
    osc(c, 'sawtooth', f, t, end).connect(l); osc(c, 'sine', f / 2, t, end).connect(l);
  },
  ost(M, d, t, m, v, dur) {
    const c = M.ctx, f = hz(m), r = Math.min(0.16, dur + 0.04), l = lowpass(c, amp(c, d, t, 0.006, v * 0.12, 0, r), t, 2400, 500, r, 1.4);
    osc(c, 'sawtooth', f, t, t + r, -6).connect(l); osc(c, 'sawtooth', f, t, t + r, 7).connect(l);
  },
  pluck(M, d, t, m, v) {
    const c = M.ctx, f = hz(m), l = lowpass(c, amp(c, d, t, 0.003, v * 0.16, 0, 0.55), t, 3200, 420, 0.45, 2);
    osc(c, 'sawtooth', f, t, t + 0.6).connect(l); osc(c, 'triangle', f * 2, t, t + 0.3).connect(amp(c, d, t, 0.002, v * 0.04, 0, 0.18));
  },
  pad(M, d, t, m, v, dur) {
    const c = M.ctx, f = hz(m), end = t + dur + 0.9, l = lowpass(c, amp(c, d, t, 0.45, v * 0.05, Math.max(0, dur - 0.45), 0.9), t, 900, 1500, dur, 0.7);
    for (const det of [-9, 0, 8]) osc(c, 'sawtooth', f, t, end, det).connect(l);
  },
  brass(M, d, t, m, v, dur) {
    const c = M.ctx, f = hz(m), end = t + dur + 0.25, g = amp(c, d, t, 0.03, v * 0.1, Math.max(0, dur - 0.05), 0.22), l = c.createBiquadFilter();
    l.type = 'lowpass'; l.Q.value = 1.2; l.frequency.setValueAtTime(350, t); l.frequency.linearRampToValueAtTime(2600 * (0.7 + v * 0.3), t + 0.06); l.frequency.exponentialRampToValueAtTime(1100, t + 0.3); l.connect(g);
    osc(c, 'sawtooth', f, t, end).connect(l); osc(c, 'sawtooth', f, t, end, 5).connect(l);
  },
  choir(M, d, t, m, v, dur) { // « aah » : dent de scie + trois formants, vibrato lent
    const c = M.ctx, f = hz(m), end = t + dur + 1, g = amp(c, d, t, 0.6, v * 0.09, Math.max(0, dur - 0.6), 1), o = osc(c, 'sawtooth', f, t, end), lf = osc(c, 'sine', 4.8, t, end), lg = c.createGain();
    lg.gain.value = f * 0.012; lf.connect(lg); lg.connect(o.frequency);
    for (const [fm, k] of [[760, 1], [1150, 0.5], [2600, 0.25]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = fm; b.Q.value = 6; bg.gain.value = k * 2.6; o.connect(b); b.connect(bg); bg.connect(g); }
  },
  drone(M, d, t, m, v, dur) { // vielle à roue : corde frottée nasale, quinte, grésillement du chien
    const c = M.ctx, f = hz(m), end = t + dur + 0.6, g = amp(c, d, t, 0.25, v * 0.045, Math.max(0, dur - 0.25), 0.6), b = c.createBiquadFilter(), tr = c.createGain(), lf = osc(c, 'square', 9, t, end);
    b.type = 'peaking'; b.frequency.value = 1100; b.gain.value = 9; b.Q.value = 1.5; b.connect(tr); tr.connect(g); tr.gain.value = 0.85; const lg = c.createGain(); lg.gain.value = 0.15; lf.connect(lg); lg.connect(tr.gain);
    osc(c, 'sawtooth', f, t, end).connect(b); osc(c, 'sawtooth', f * 1.5, t, end, 3).connect(b);
  },
  bell(M, d, t, m, v) { const f = hz(m); [1, 2.76, 5.4].forEach((k, i) => osc(M.ctx, 'sine', f * k, t, t + 2.6 / (i + 1)).connect(amp(M.ctx, d, t, 0.003, v * 0.1 / (i + 1), 0, 2.5 / (i + 1)))); }
});

// Petites phrases hors grille : entrée en combat (coup de semonce), victoire, défaite, fuite.
export const STINGS = Object.freeze({
  start(M, d, t, root) { INST.taiko(M, d, t, root, 1); INST.brass(M, d, t + 0.02, root + 12, 0.9, 0.5); INST.brass(M, d, t + 0.02, root + 19, 0.8, 0.5); INST.cymbal(M, d, t, root, 0.7); },
  win(M, d, t, root) { [0, 7, 12].forEach((n, i) => INST.brass(M, d, t + i * 0.16, root + 12 + n, 0.7, i === 2 ? 1.2 : 0.14)); INST.taiko(M, d, t + 0.32, root, 0.8); INST.pad(M, d, t + 0.32, root + 16, 0.9, 1.4); },
  lose(M, d, t, root) { INST.bell(M, d, t, root + 12, 0.9); INST.choir(M, d, t, root + 12, 0.7, 2.2); INST.choir(M, d, t, root + 15, 0.6, 2.2); INST.heart(M, d, t + 0.5, root, 0.6); INST.heart(M, d, t + 1.4, root, 0.4); },
  fled(M, d, t, root) { INST.snare(M, d, t, root, 0.4); INST.ost(M, d, t + 0.1, root + 24, 0.5, 0.1); INST.ost(M, d, t + 0.2, root + 22, 0.4, 0.1); }
});
