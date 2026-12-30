// www/src/sf_catch.js — Le Souffle, 20 : prendre vivant (pur, 0 DOM/Three ; s.rng seulement). Un coup qui abat un homme ne le tue pas toujours :
// sous une arme qui assomme il tombe évanoui, sous une lame une fois sur deux ; le Coup décisif, lui, ne pardonne pas (fall.spare). À vous
// ensuite : le lier d'un geste du souffle, l'emmener (captives.js), ou le laisser. Une bête s'apaise en plein combat : la nourriture qu'elle
// aime, ou la voix et le regard quand elle doute déjà ; assez de repas et de métier, elle change de camp sous les yeux de tous (taming.js).
//   bind    'sf:bind:<être>'  adjacent, qui ne se défend plus     soothe  la bête visée, à quatre cases
// Les gardes lient aussi les brigands couchés (guardsBind, fin du combat). Un geste coupé par un coup : CUTS (sf_moves.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { endTurn } from './combat.js';
import { fall, armOf } from './combat_body.js';
import { knockOut, koNow } from './afflict.js';
import { yieldTo } from './restraint.js';
import { inParty, foes } from './relations.js';
import { tameInfo, feedWild } from './taming.js';
import { discLevel, D } from './disciplines.js';
import { bind, canBind, guardsBind } from './captives.js';
import { elanOf, addElan } from './sf_mods.js';
import { commit } from './sf_core.js';
import { runAway, throwPurse } from './sf_quit.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {};
// chance de survivre : arme qui assomme, lame, geste fort ; coup démesuré (part des PV) ; PV gardés ; minutes sans connaissance après le combat ; portée de la voix ; soumettre d'un regard : fond, métier, élan, blessure, meute
export const CATCH = Object.freeze({ blunt: 0.95, edge: 0.5, heavy: 0.4, over: 0.55, hp: 0.08, out: 90, voice: 4, gaze: 0.12, craft: 0.006, elan: 0.06, hurt: 0.45, pack: 0.1, low: 0.45 });
const BLUNT = /fists|club|mace|hammer|staff|maul|cudgel|flail|baton/, WILL = { wolf: 0, fox: 0.2, stag: 0.15, roe: 0.25, chamois: 0.2, tarpan: 0.1, boar: -0.05, lynx: -0.08, bear: -0.15, wyrm: -0.6 };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const nearOf = (s, i, t) => cheb(getNpc(s, i, A), getNpc(s, t, B));

// Il tombe : évanoui plutôt que mort ? (combat_body.fall) Seulement sous les coups du héros et des siens, en vrai souffle.
fall.spare = (s, by, t, dmg, final) => {
  const cb = s.combat; if (!(s.settings && s.settings.souffle) || !cb || !cb.br || final || !(by >= 0) || !inParty(s, by) || t === s.playerIdx || inParty(s, t)) return false;
  const n = Object.assign({}, getNpc(s, t, B)), e = s.ext[t] || {}, a = cb.br.A[by], k = a && a.k; if (n.bitFlags & (FL.BEAST | FL.GHOST) || (n.ageLife & 7) < 3 || e.boss || n.injuryFlags & 16 || k === 'final') return false;
  const p = (BLUNT.test(armOf(s, by).base || 'fists') ? CATCH.blunt : k === 'heavy' ? CATCH.heavy : CATCH.edge) * (dmg >= n.maxHp * CATCH.over ? 0.4 : 1); if (s.rng() >= p) return false;
  setNpc(s, t, { hp: Math.max(1, Math.ceil(n.maxHp * CATCH.hp)), bitFlags: n.bitFlags & ~FL.FLEE, injuryFlags: n.injuryFlags & ~32 }); knockOut(s, t, by); cb.ko[t] = 1e6; (cb.sp || (cb.sp = {}))[t] = by; if (cb.down) delete cb.down[t]; return true;
};
const fate0 = endTurn.fate; endTurn.fate = (s, cb) => { // le combat fini, ils restent un moment sans connaissance : le temps de choisir
  const r = fate0 ? fate0(s, cb) : ''; for (const id in cb.sp || {}) { const e = s.ext[+id]; if (e && !e.bd && koNow(s, +id)) { e.ko = s.tick + CATCH.out * 10; e.calm = e.ko + 600; } } if (cb.br) guardsBind(s, cb); return r;
};

// La bête doute-t-elle ? Chance de l'apaiser sans rien lui donner.
export function gazeOdds(s, i, t, x = tameInfo(s, t, i)) {
  if (!x) return 0; const n = getNpc(s, t, B), cb = s.combat; let pack = 0; for (let k = 0; k < cb.n; k++) { const j = cb.slots[k]; if (j !== t && s.ext[j] && s.ext[t] && s.ext[t].grp !== undefined && s.ext[j].grp === s.ext[t].grp && getNpc(s, j, A).bitFlags & FL.ALIVE) pack++; }
  const r = getNpc(s, t, B).hp / Math.max(1, n.maxHp); return Math.max(0.02, Math.min(0.9, CATCH.gaze + (WILL[x.kind] || 0) + discLevel(s, i, D.TRAQUE) * CATCH.craft + (elanOf(s, i) - elanOf(s, t)) * CATCH.elan * 0.5 + (1 - r) * CATCH.hurt - Math.min(3, pack) * CATCH.pack));
}
export function soothe(s, i, t) {
  const x = tameInfo(s, t, i), cb = s.combat; if (!x) return { ok: false, k: 'wild' }; const say = (k, text = '') => { s.events.push({ t: 'sf_tame', idx: i, d: t, k, text, tick: s.tick }); return { ok: k !== 'no', k, text }; };
  if (x.food) { // elle mange : elle ne mord plus ; à genoux devant plus fort qu'elle, un repas en vaut deux
    const n = getNpc(s, t, B); if (x.skilled && n.hp < n.maxHp * CATCH.low) s.ext[t].tame = (s.ext[t].tame | 0) + 1; const r = feedWild(s, i, t); if (!r.ok) return say('no', r.text); addElan(s, i, 1, 'apaisée');
    if (r.tamed) { if (cb.el) cb.el[t] = 0; delete (s.ext[t] || {}).grp; return say('tamed', r.text); } yieldTo.leave(s, t); return say('fed', r.text);
  }
  if (s.rng() < gazeOdds(s, i, t, x)) { yieldTo.leave(s, t); s.ext[t].calm = s.tick + x.T.calm; addElan(s, i, 1, 'apaisée'); return say('calm'); } addElan(s, i, -1, 'sourde'); return say('no');
}
// La bête que la voix peut atteindre : la cible si c'en est une, sinon la plus proche. -1 : aucune.
export function soothable(s, i, tg = -1) {
  const cb = s.combat, ok = (t) => t >= 0 && getNpc(s, t, B).bitFlags & FL.BEAST && B.bitFlags & FL.ALIVE && foes(s, i, t) && !(cb.out && cb.out.has(t)) && nearOf(s, i, t) <= CATCH.voice && !!tameInfo(s, t, i); if (ok(tg)) return tg;
  let b = -1, bd = 99; for (let k = 0; k < cb.n; k++) { const t = cb.slots[k]; if (t !== i && ok(t)) { const d = nearOf(s, i, t); if (d < bd) { bd = d; b = t; } } } return b;
}
// Le vaincu à lier, à deux pas au plus.
export function bindable(s, i) { const cb = s.combat; let b = -1, bd = 3; for (let k = 0; k < cb.n; k++) { const t = cb.slots[k]; if (t === i || !foes(s, i, t) || !/^(far)?$/.test(canBind(s, i, t))) continue; const d = nearOf(s, i, t); if (d < bd) { bd = d; b = t; } } return b; }

// Les gestes de ces deux fichiers, tels que sf_core.js les joue : r (portée en cases, 0 : aucune), dead (sa cible peut être à terre), f (le geste).
Object.assign(commit.plays, { bind: { r: 1, dead: 1, f: (s, i, a) => { const r = bind(s, i, a.t); if (!r.ok) s.events.push({ t: 'sf_void', idx: i, k: 'bind', why: r.why, tick: s.tick }); } }, soothe: { r: CATCH.voice, f: (s, i, a) => soothe(s, i, a.t) }, purse: { r: 0, f: (s, i) => throwPurse(s, i) } });
commit.run = runAway;
