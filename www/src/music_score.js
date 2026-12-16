// www/src/music_score.js — Partitions de la musique de combat (pur, headless) : cinq morceaux, un par palier de danger (music_threat.js),
// écrits en grilles de 16 doubles-croches par mesure. Chaque morceau a son tempo, son mode, sa grille d'accords et ses couches
// (tambours, tambour militaire, percussions, basse, ostinato de cordes, nappe, cuivres, chœur, bourdon de vielle) ; une couche n'entre
// que si l'ardeur du combat atteint son seuil. Lecture : stepNotes(palier, mesure, pas, ardeur, out) -> [instrument, note MIDI, force, durée en pas, décalage en pas].
const MODE = { dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], phrygdom: [0, 1, 4, 5, 7, 8, 10] };
// Couches : [instrument, seuil d'ardeur, motif mesure paire, motif mesure impaire, motif de relance (4e mesure), octave]
// Motif de percussion : X fort, x moyen, o léger, r roulement (4 coups) ; motif de hauteur : 0 1 2 = notes de l'accord, 3 = fondamentale à l'octave, 5 = accord entier.
export const SCORES = Object.freeze([
  { key: 'skirmish', bpm: 104, root: 50, mode: 'dorian', prog: [0, 6, 0, 3], layers: [
    ['frame', 0, 'X..x..x.X..x.o.o', 'X..x..x.X.x.x.oo', 'X..x..x.x.x.rrrr', 0],
    ['shaker', 0, 'o.x.o.x.o.x.o.x.', 'o.x.o.x.o.x.oxx.', '', 0],
    ['bass', 0, '0.......0...2...', '0.......0...3...', '', -1],
    ['pluck', 0, '0.1.2.1.3.2.1.2.', '0.2.1.2.3.1.2.1.', '0.1.2.3.2.1.0.2.', 1],
    ['drone', 0.3, '5...............', '', '', -1],
    ['clack', 0.55, '....x.......x...', '....x.......x.x.', '', 0],
    ['ost', 0.7, '0.2.3.2.0.2.3.2.', '', '', 1]] },
  { key: 'brawl', bpm: 116, root: 45, mode: 'aeolian', prog: [0, 5, 6, 4], layers: [
    ['taiko', 0, 'X.....x.X.......', 'X.....x.X...x...', 'X.....x.X.x.rrrr', 0],
    ['snare', 0, '....x.......x...', '....x.......x..o', '....x...rrrrrrrr', 0],
    ['shaker', 0, 'o.o.x.o.o.o.x.o.', '', '', 0],
    ['bass', 0, '0.0.0.0.0.0.2.0.', '0.0.0.0.0.0.3.2.', '', 0],
    ['ost', 0.3, '0202030202020302', '0202030203020102', '', 1],
    ['pad', 0.5, '5...............', '', '', 1],
    ['brass', 0.75, 'X.......x.......', '', 'X.....x.X.......', 1]] },
  { key: 'battle', bpm: 128, root: 40, mode: 'aeolian', prog: [0, 5, 2, 6], layers: [
    ['taiko', 0, 'X..x..X.X..x.X..', 'X..x..X.X..x.xxx', 'X..x..X.rrrrXXXX', 0],
    ['tom', 0, '......x.......x.', '......x.....x.x.', '', 0],
    ['snare', 0, '....X.......X...', '....X.......X.xx', '....X...rrrrrrrr', 0],
    ['bass', 0, '0.0.0.0.0.0.0.0.', '0.0.0.0.0.0.3.2.', '', 0],
    ['ost', 0, '0213021302130213', '0213021303120312', '', 1],
    ['drone', 0.3, '5...............', '', '', 0],
    ['brass', 0.45, 'X.....x.......x.', 'X.......X.....x.', 'X.x.X.x.X.x.X...', 1],
    ['choir', 0.7, '5...............', '', '', 2],
    ['cymbal', 0.6, '', '', '............X...', 0]] },
  { key: 'peril', bpm: 138, root: 36, mode: 'harmonic', prog: [0, 5, 4, 0], layers: [
    ['taiko', 0, 'X.xX..x.X.xX..x.', 'X.xX..x.X.xX.xxx', 'X.xX..x.rrrrXXXX', 0],
    ['snare', 0, 'r...x...r...x...', 'r...x...r...x.xx', 'rrrrrrrrrrrrrrrr', 0],
    ['heart', 0, 'X..x............', '', '', 0],
    ['bass', 0, '0000000000000000', '0000000000003333', '', 0],
    ['ost', 0, '3210321032103210', '3210321032102131', '', 2],
    ['brass', 0.3, 'X.....X.....X...', 'X.....X...X.X...', 'X.X.X.X.XXXX....', 1],
    ['choir', 0.5, '5...............', '', '', 2],
    ['cymbal', 0.45, '', '', '............X...', 0]] },
  { key: 'deadly', bpm: 92, root: 38, mode: 'phrygdom', prog: [0, 1, 0, 6], layers: [
    ['taiko', 0, 'X.......X..X....', 'X.......X..X..x.', 'X.......X.X.rrrr', -1],
    ['tom', 0, '....x.x.....x...', '....x.x.....xxx.', '', 0],
    ['bass', 0, '0...............', '0.......2.......', '', 0],
    ['ost', 0, '0000000000000000', '0000000011112222', '', 1],
    ['drone', 0, '5...............', '', '', 0],
    ['choir', 0, '5...............', '', '', 2],
    ['brass', 0.35, 'X...........x...', 'X.......X.......', 'X...X...X...XXXX', 1],
    ['bell', 0.55, 'x...............', '', '', 3],
    ['cymbal', 0.4, '', '', '............X...', 0]] }
]);
const SUS = { pad: 16, choir: 16, drone: 16, bell: 12, bass: 2, ost: 1, pluck: 2, brass: 3 };
const VEL = { X: 1, x: 0.7, o: 0.42, r: 0.5 };

// Notes de l'accord du degré d (triade dans le mode), en demi-tons au-dessus de la tonique.
export function chordOf(sc, bar) {
  const m = MODE[sc.mode], d = sc.prog[bar % sc.prog.length], at = (k) => m[(d + k) % 7] + 12 * Math.floor((d + k) / 7);
  return [at(0), at(2), at(4)];
}

// Événements du pas (0..15) de la mesure bar, pour une ardeur heat ; out est vidé puis rempli. Retourne out.
export function stepNotes(tier, bar, step, heat, out = []) {
  out.length = 0;
  const sc = SCORES[Math.max(0, Math.min(4, tier | 0))], ch = chordOf(sc, bar), fill = bar % 4 === 3;
  for (const [inst, need, a, b, f, oct] of sc.layers) {
    if (heat < need) continue;
    const pat = fill && f ? f : bar % 2 && b ? b : a, c = pat[step];
    if (!c || c === '.') continue;
    const base = sc.root + 12 * oct;
    if (c in VEL) { // percussion (ou cuivres frappés : X x o sur l'accord)
      const v = VEL[c] * (0.75 + heat * 0.25);
      if (inst === 'brass') for (const n of ch) out.push([inst, base + n, v, SUS.brass, 0]);
      else if (c === 'r') for (let k = 0; k < 4; k++) out.push([inst, base, v * (0.6 + k * 0.12), 0, k / 4]); // roulement : 4 coups dans la double-croche
      else out.push([inst, base, v, 0, 0]);
      continue;
    }
    const k = +c;
    if (k === 5) { for (const n of ch) out.push([inst, base + n, 0.55 + heat * 0.3, SUS[inst] || 4, 0]); continue; }
    const n = k === 3 ? ch[0] + 12 : ch[k] ?? ch[0];
    out.push([inst, base + n, (step % 4 === 0 ? 0.85 : 0.6) * (0.8 + heat * 0.2), SUS[inst] || 1, 0]);
  }
  return out;
}
stepNotes.secPerStep = (tier) => 60 / SCORES[Math.max(0, Math.min(4, tier | 0))].bpm / 4;
