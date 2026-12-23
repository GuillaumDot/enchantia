// www/src/stealth.js — Ce que chacun voit de qui, pour tout le monde (pur, 0 DOM/Three/aléa). La règle est dans perceive.js :
// détection = l'œil de l'un contre la discrétion de l'autre ; celui qui se cache n'est remarqué que par plus fort que lui. Ici, ce
// qu'en font les autres fils : le héros ne voit pas l'assassin qui le file tant que son œil ne l'emporte pas (heroSees, lu par le rendu),
// un frisson quand il s'en faut de peu (stepStealth), ceux qui le remarquent quand il agit (eyesOn : un voleur, un assassin, le héros),
// un habitant qui s'est senti suivi reste sur ses gardes le reste du jour (wary : ext.wy). Transitoire : s.wt.hs, s.wt.hc ; sauvé : ext.wy.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { hiding, noticed, noticeR, inCover } from './perceive.js'; import { lightAt } from './light.js';
import { inParty } from './relations.js';
import { witnesses } from './repute.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
// keep : vu une fois, il reste à l'œil (ticks) ; chill : un frisson au plus toutes les … ; near : rayon du frisson ; edge : il s'en faut de … ; eye : cases où l'on suit des yeux qui se baisse
export const STEALTH = Object.freeze({ keep: 80, chill: 1200, near: 4, edge: 1, eye: 12 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const wt = (s) => s.wt || (s.wt = {});

// Le héros voit-il l'être i ? Qui ne se cache pas : oui (la vue ordinaire). Qui se cache (assassin, rôdeur, bête à l'affût) : seulement si
// l'œil du héros l'emporte ; une fois repéré, il le garde à l'œil un moment. Une menace suivie par threat.js : ce que le héros en a vu.
export function heroSees(s, i) {
  const h = s.playerIdx; if (h < 0 || i === h || i >= s.npcCount) return true;
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.COMBAT || s.combat || inParty(s, i) || !hiding(s, i, n)) return true;
  const t = s.th && s.th[i]; if (t) return t.see >= 1 || (t.st >= 2 && t.m !== 'stalk');
  if (heroSees.open && heroSees.open(s, i)) return true; // il se baisse au vu de tous (chasse, jeu, peur : stance.js)
  const W = wt(s), H = W.hs || (W.hs = new Map()), k = H.get(i);
  if (k !== undefined && (k > s.tick || k === -s.tick - 1)) { if (k > 0 && k - s.tick < 10 && heroSees.plain(s, i, n)) H.set(i, s.tick + STEALTH.keep); return k > 0; } // déjà tranché à ce pas ; à découvert et en pleine lumière, on ne perd pas des yeux celui qu'on a repéré
  const v = noticed(s, h, i); H.set(i, v ? s.tick + STEALTH.keep : -s.tick - 1); return v;
}

// Le héros l'a sous les yeux au moment où il se baisse (stance.js, infiltrate.js) : il le garde à l'œil un moment. Encore visible : proche,
// à découvert, en pleine lumière.
heroSees.keep = (s, i) => { const h = s.playerIdx; if (h < 0 || i === h) return; const n = getNpc(s, i, N); if (hiding(s, i, n) || cheb(n, getNpc(s, h, P)) > STEALTH.eye) return; const W = wt(s); (W.hs || (W.hs = new Map())).set(i, s.tick + STEALTH.keep); };
heroSees.plain = (s, i, n) => cheb(n, getNpc(s, s.playerIdx, P)) <= STEALTH.eye && !inCover(s, n.gridX, n.gridY) && lightAt(s, n.gridX, n.gridY) > 0.6;
heroSees.open = null; // (s, i) -> vrai : posé par sneak_life.js

// L'être o a-t-il failli remarquer i (il s'en faut de STEALTH.edge cases) sans le voir ?
export function almost(s, o, i) {
  const a = getNpc(s, o, P), b = getNpc(s, i, N), d = cheb(a, b);
  return d <= STEALTH.near && !noticed(s, o, i) && noticeR(s, o, i) >= d - STEALTH.edge;
}

// Ceux qui remarquent l'être a à sa place : habitants éveillés qui le voient (repute.witnesses, avec la comparaison des forces s'il se cache).
export function eyesOn(s, a, skip = -1) { const n = getNpc(s, a, N); return witnesses(s, n.gridX, n.gridY, skip, 0, a).filter((i) => i !== a); }

// i s'est senti suivi, a entendu quelque chose : sur ses gardes jusqu'à la fin du jour (+2 d'attention, perceive.attnOf).
export function wary(s, i, by = -1) {
  const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  const was = (e.wy | 0) >= (s.day | 0) && !!e.wy; e.wy = Math.max(1, s.day | 0);
  if (!was) s.events.push({ t: 'wary', idx: i, by, tick: s.tick });
  return !was;
}
export const isWary = (s, i) => { const e = s.ext[i]; return !!e && !!e.wy && e.wy >= (s.day | 0); };

// Une fois par seconde : ceux qui se cachent près du héros et qu'il ne voit pas ; s'il s'en faut de peu, un frisson (« On t'observe… »).
// Le soir, ext.wy d'un autre jour s'efface (sauvegarde bornée).
export function stepStealth(s) {
  const h = s.playerIdx; if (h < 0 || s.combat) return 0;
  const W = wt(s), p = getNpc(s, h, P); let k = 0;
  if (W.hs && W.hs.size > 64) W.hs.clear();
  for (let i = 0; i < s.npcCount; i++) {
    if (i === h) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || cheb(n, p) > STEALTH.near || !hiding(s, i, n) || heroSees(s, i)) continue;
    k++;
    if ((W.hc | 0) <= s.tick && almost(s, h, i)) { W.hc = s.tick + STEALTH.chill; s.events.push({ t: 'chill', idx: i, tick: s.tick }); }
  }
  return k;
}
stepStealth.day = (s) => { for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.wy && e.wy < (s.day | 0)) delete e.wy; } };
