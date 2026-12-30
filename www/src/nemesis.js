// www/src/nemesis.js — Némésis dans les deux sens (pur, 0 DOM/Three/aléa), façon Shadow of Mordor : chaque habitant que le héros a
// marqué s'en souvient. Frappé, humilié, détroussé, privé des siens, ou vainqueur du héros : il devient ennemi juré, prend un titre,
// grandit (un niveau par rang, il s'entraîne en attendant) et revient le chercher. Aidé, soigné, sauvé, épargné, compagnon de combat :
// il devient allié juré, grandit aussi, te salue et accourt quand tu te bats près de lui. Un ennemi peut se repentir, un ami se sentir
// trahi. ext.nm = [score, rang, titre, dernier acte, lieu, jour, rencontres, génération du héros, niveaux gagnés, actes hostiles,
// dernier sens franc (1 allié, 2 ennemi)].
// Les actes se lisent dans la file d'événements (s.taps, comme practice.js) ; la traque et le salut : stepNemesis (sim_core).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { inParty, foes, draft, sideOf, SIDE } from './relations.js';
import { addOpinion } from './npc_bonds.js';
import { placeAt } from './repute.js';
import { traitsOf } from './hero_traits.js';
import { learn } from './kin_know.js';
import { KINDS, KIND_ID, TITLES, T } from './nemesis_lines.js';
import { fightOf, closeFight } from './nemesis_fight.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, E0 = {};
export const NEM = Object.freeze({ max: 64, foe: -40, rival: -12, friend: 12, ally: 40, legend: 75, huntR: 14, nearR: 8, joinR: 9, levelCap: 30, train: 3 });
const PROUD = new Set(['proud', 'hot', 'grim', 'sly', 'bold']), MEEK = new Set(['gentle', 'loyal', 'pious', 'dreamy', 'jovial']);
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gen = (s) => ((s.ext[s.playerIdx] || E0).generation | 0);

// Sens du lien : −1 ennemi juré, +1 allié juré, 0 simple mémoire (rival, connaissance, ami).
export function sideOfRec(r) {
  if (!r) return 0;
  if (r[0] <= NEM.foe && r[1] >= 1) return -1;
  if (r[0] >= NEM.ally || (r[0] >= NEM.friend && r[1] >= 1)) return 1;
  return 0;
}
export const recOf = (s, i) => (s.ext[i] && s.ext[i].nm) || null;
export const bondSide = (s, i) => sideOfRec(recOf(s, i));
const rankFor = (r) => (r[0] <= -NEM.legend || r[0] >= NEM.legend ? 3 : r[0] <= NEM.foe || r[0] >= NEM.ally ? 2 : Math.abs(r[0]) >= 20 ? 1 : 0);

// Index des PNJ qui ont une histoire avec le héros (transitoire, rebâti depuis ext après un chargement).
export function nemList(s) {
  if (!s._nmi) { s._nmi = []; for (let i = 0; i < s.ext.length; i++) if (s.ext[i] && s.ext[i].nm) s._nmi.push(i); }
  return s._nmi;
}

function prune(s) { // au-delà de NEM.max : on oublie le lien le plus faible (petit score, sans rang)
  const L = nemList(s); if (L.length <= NEM.max) return;
  let w = -1, wv = 1e9;
  for (const i of L) { const r = s.ext[i].nm, v = Math.abs(r[0]) + r[1] * 40 + (r[5] | 0) * 0.1; if (v < wv) { wv = v; w = i; } }
  if (w >= 0) { delete s.ext[w].nm; L.splice(L.indexOf(w), 1); }
}

// Retenir l'acte kind (clé de KINDS) du héros envers i (ou de i envers le héros). Retourne l'enregistrement.
export function note(s, i, kind, x, y) {
  const K = KINDS[KIND_ID[kind]]; if (!K || i < 0 || i === s.playerIdx || inParty(s, i)) return null;
  const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST) return null;
  const e = ext(s, i), L = nemList(s), fresh = !e.nm, r = e.nm || (e.nm = [0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 0]); // liste bâtie avant : pas de doublon
  if (fresh) { L.push(i); prune(s); }
  r[0] = clamp(r[0] + K.w, -99, 99); r[3] = KIND_ID[kind]; r[4] = placeAt(x ?? n.gridX, y ?? n.gridY); r[5] = s.day; r[6] = Math.min(99, r[6] + 1); r[7] = gen(s);
  if (K.w < 0) r[9] = Math.min(99, (r[9] | 0) + 1);
  let rk = Math.max(r[1], rankFor(r)) + (K.up | 0); // un rang ne se perd pas : on monte en gloire comme en haine
  if (kind === 'kin' || kind === 'wounded') rk = Math.max(rk, 1);
  const side = sideOfRec(Object.assign([], r, { 1: Math.min(3, rk) }));
  let ti = K.t | 0;
  if (side < 0 && (r[9] | 0) >= 3 && kind !== 'slew' && kind !== 'kin') ti = T.revenant;
  if (side > 0 && r[6] - (r[9] | 0) >= 3 && K.w > 0 && ti !== 10) ti = T.faithful;
  const was = r[10] | 0, flip = side && was && (side > 0 ? 1 : 2) !== was; // r[10] : dernier sens franc (1 allié, 2 ennemi)
  if (flip) ti = side < 0 ? T.betrayed : T.repentant;
  if (side) r[10] = side > 0 ? 1 : 2;
  if (ti && (!r[2] || flip || TITLES[ti][2] >= TITLES[r[2]][2])) r[2] = ti;
  addOpinion(s, i, Math.round(K.w / 2)); // l'affection suit le souvenir (npc_bonds.js)
  rise(s, i, r, Math.min(3, rk));
  s.events.push({ t: 'nemesis_note', idx: i, k: kind, side, rank: r[1], tick: s.tick });
  return r;
}

function rise(s, i, r, rk) { // chaque rang gagné : un niveau de plus (il s'endurcit dans la haine comme dans l'amitié)
  while (r[1] < rk) {
    r[1]++; const n = getNpc(s, i, N);
    if (n.level < NEM.levelCap) { setNpc(s, i, { level: n.level + 1 }); r[8] = (r[8] | 0) + 1; }
    s.events.push({ t: 'nemesis_rise', idx: i, rank: r[1], side: sideOfRec(r), tick: s.tick });
  }
}

// Famille d'un mort : conjoint, enfants, parents (ceux qui le comptent parmi leurs enfants).
export function kinOf(s, d) {
  const e = s.ext[d] || E0, out = new Set();
  if (e.spouse != null && e.spouse >= 0) out.add(e.spouse);
  for (const c of e.children || []) out.add(c);
  for (let j = 0; j < s.ext.length; j++) { const q = s.ext[j]; if (q && q.children && q.children.includes(d)) out.add(j); }
  out.delete(d); out.delete(s.playerIdx);
  return [...out].filter((j) => { const n = getNpc(s, j, N); return n.bitFlags & FL.ALIVE && (n.ageLife & 7) >= 2; });
}

// Écoute des événements (state.drainSimEvents -> s.taps). Le combat se suit dans nemesis_fight.js (qui a frappé qui, qui a fui).
export function feedNemesis(s, ev) {
  if (s.playerIdx < 0 || !ev.length) return 0;
  const me = s.playerIdx; let k = 0;
  for (const e of ev) {
    const F = fightOf(s, e);
    if (e.t === 'combat_start') k += joinFight(s);
    else if (e.t === 'combat_end' && F) k += closeFight(s, F, note, PROUD, MEEK, traitsOf);
    else if (e.t === 'death') {
      if (e.idx === me) { if (e.by >= 0 && !inParty(s, e.by)) { note(s, e.by, 'slew'); k++; } continue; }
      const r = recOf(s, e.idx); if (r) s.events.push({ t: 'nemesis_end', idx: e.idx, side: sideOfRec(r), title: r[2], tick: s.tick });
      if (e.by >= 0 && inParty(s, e.by)) {
        const n = getNpc(s, e.idx, N); if (n.bitFlags & FL.BEAST) continue;
        if (e.cause !== 'war' && !foes.enemy(s, e.by, e.idx)) for (const j of kinOf(s, e.idx)) { note(s, j, 'kin', n.gridX, n.gridY); k++; } // la famille du mort jure vengeance
      }
    } else if (e.t === 'defeat' && e.idx === me && e.by >= 0 && e.fate !== 'dead' && !inParty(s, e.by)) { note(s, e.by, 'felled'); k++; // il t'a couché sans t'achever (defeat.js)
    } else if (e.t === 'care' && e.k === 'heal') {
      if (inParty(s, e.a) && !inParty(s, e.d)) { note(s, e.d, 'healed'); k++; } else if (e.d === me && !inParty(s, e.a)) { note(s, e.a, 'tended'); k++; }
    } else if (e.t === 'quest_done' && e.idx >= 0) { note(s, e.idx, 'helped'); k++; }
  }
  return k;
}

// Dans le dialogue : un présent accepté, une tentative de détroussement (appelé par ui_dialog après le choix).
export function noteDialog(s, i, k, res) {
  const t = (res && res.text) || '';
  if (k === 'gift' && !/mais non|déjà pris/.test(t)) return note(s, i, 'gift');
  if (k === 'rob') return note(s, i, 'robbed');
  return null;
}

// Au début d'un combat du héros : les alliés jurés tout proches accourent, les ennemis jurés tout proches s'en mêlent.
export function joinFight(s) {
  const cb = s.combat; if (!cb || s.playerIdx < 0) return 0;
  let outlaws = false; for (let k = 0; k < cb.n; k++) { const sd = sideOf(s, cb.slots[k]); if (sd >= SIDE.OUTLAW && foes(s, s.playerIdx, cb.slots[k])) outlaws = true; }
  let k = 0;
  for (const i of nemList(s)) {
    const r = recOf(s, i), side = sideOfRec(r); if (!side || r[1] < (side > 0 ? 2 : 1) || cb.slots.includes(i)) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.COMBAT) || (n.ageLife & 7) < 2) continue;
    if (Math.max(Math.abs(n.gridX - cb.cx), Math.abs(n.gridY - cb.cy)) > NEM.joinR) continue;
    if (side > 0 && (!outlaws || sideOf(s, i, n) !== SIDE.TOWN)) continue; // l'allié ne se dresse pas contre les siens
    if (side < 0) { const e = ext(s, i); e.feud = e.hunt = s.day; } // la querelle est la sienne : ni prime ni témoin contre le héros qui se défend
    if (draft(s, i) < 0) continue;
    learn(s, i, 1); s.events.push({ t: 'nemesis', idx: i, k: 'join', side, tick: s.tick }); k++;
  }
  return k;
}
nemList.reset = (s) => { s._nmi = null; };
