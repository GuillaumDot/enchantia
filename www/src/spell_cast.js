// www/src/spell_cast.js — La magie, 2 : un sort dans la mêlée (pur, 0 DOM/Three ; s.rng seulement). Le geste est le plus long du souffle : les
// mains se chargent à la vue de tous, et un coup reçu avant la fin brise tout (sf_core.after). On peut le RETENIR un souffle ou deux : il en sort
// bien plus fort, mais s'il casse alors, il se retourne. La rune ne s'use pas, elle prend votre force ; le parchemin tombe en cendres.
//   castSpell(s, i, a)     le geste a = { sp, src, hold, t } porte (commit.plays.cast)       breakSpell(s, a, d, T)  a vient de couper le sort de d
//   strikeWith(s, i, k, t, pow) effet sur une cible (aussi hors combat : spell_out.js)       wantCast(s, i, t, d)    le choix d'un PNJ mage (sf_mind)
// Le monde répond : l'herbe et l'huile prennent, la pluie étouffe la flamme, l'eau porte le gel et la foudre, le vide achève une bourrasque.
//   événements : sf_charge { idx, sp, n }   spell { idx, sp, d, x, y, ok, held, src, hit }   sf_broke { idx, a, sp, n }
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { discLevel, D } from './disciplines.js';
import { traitsOf } from './hero_traits.js';
import { foes, inParty, stillFighting } from './relations.js';
import { harm, stun } from './combat_body.js';
import { envExec, shoveInto, sight } from './combat_env.js';
import { ignite, putEl, elAt, EL } from './combat_chem.js';
import { knockOut } from './afflict.js';
import { ARMOR_MATRIX } from './data_gear.js';
import { emitSound } from './npc_sense.js';
import { addElan, elanOf } from './sf_mods.js';
import { commit } from './sf_core.js';
import { intend } from './sf_mind.js';
import { clarity } from './sf_read.js';
import { SPELLS, MAGE, spellsOf, spellPower, spellCost, scrollKey, orderOf, hiddenMage } from './spells.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, O = {};
// PA d'un sort ; part évitée (esquive, bouclier) ; contrecoup d'un sort retenu brisé (part des PV par souffle) ; volonté : fond, par niveau ; peur ; clarté d'une lueur, souffles ; ce qu'un PNJ ose (loin, au contact, de le retenir) ; bruit
export const CAST = Object.freeze({ ap: 3, dodge: 0.6, shield: 0.5, back: 0.09, will: 0.62, lvl: 0.035, held: 0.18, metal: 1.35, wet: 1.5, chill: 3, awe: 3, glow: 30, lum: 2, far: 0.75, near: 0.14, keep: 0.3, low: 0.5, loud: 14, spent: 0.08 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)), alive = (s, i) => i >= 0 && !!(getNpc(s, i, O).bitFlags & FL.ALIVE);
const ev = (s, t, x) => s.events.push(Object.assign({ t, tick: s.tick }, x)), wetAt = (s, x, y) => (getCell(s.grid, x, y) & 15) === 4 || elAt(s, x, y) === EL.WATER || s.weather === 2 || s.weather === 3;
const wears = (s, t) => { const g = (s.ext[t] || {}).gear || {}, a = ARMOR_MATRIX[g.armor]; return !!(a && /iron|steel|bronze|silver|star/.test(a.mat || '')); };

// Ce qu'il en coûte : la force pour une rune, le papier pour un parchemin ; à bout, c'est la vie qui paie. La Nuit laisse sa marque (mage_order.js).
export function pay(s, i, k, src) {
  const n = getNpc(s, i, A), e = s.ext[i] || {}, f = Math.min(255, n.fatigue + spellCost(s, i, k, src)); if (src === 'scroll' && e.inv && e.inv[scrollKey(k)] > 0 && !--e.inv[scrollKey(k)]) delete e.inv[scrollKey(k)];
  setNpc(s, i, { fatigue: f }); if (src !== 'scroll' && f >= MAGE.tired) harm(s, -1, i, Math.min(n.hp - 1, Math.max(1, Math.round(n.maxHp * CAST.spent))), 'spent'); if (SPELLS[k].ord === 'n' && pay.mark) pay.mark(s, i, k);
}
pay.mark = null;
// L'esprit de t cède-t-il à i ? Chance 0..1.
export function yields(s, i, t, held = 0) {
  const d = Object.assign({}, getNpc(s, t, B)), T = d.bitFlags & FL.BEAST ? '' : traitsOf(s, t).temper.k, e = s.ext[t] || {}; if (e.boss) return 0.08;
  return Math.max(0.05, Math.min(0.95, CAST.will + discLevel(s, i, D.CERCLE) * 0.004 + held * CAST.held - d.level * CAST.lvl - (d.moral - 128) / 500 + (d.fatigue > 130 ? 0.12 : 0) - (/^(stoic|grim|proud|hardy)$/.test(T) ? 0.15 : /^(dreamy|gentle)$/.test(T) ? -0.12 : 0) - (s.combat ? elanOf(s, t) * 0.04 : 0)));
}
function push(s, i, t, steps) { // il est emporté, et ce qu'il rencontre le reçoit
  const cb = s.combat; for (let k = 0; k < steps && alive(s, t); k++) { const to = shoveInto(s, getNpc(s, i, A), getNpc(s, t, B), t), m = { fire: [10, 17], drop: [3, 12], wall: [6, 11], body: [3, 5] }[to.into] || [0, 0]; const n0 = s.events.length, r = envExec(s, cb, 0, i, { kind: 'shove', targetIdx: t }, { hit: 101, min: m[0], max: m[1] }); for (let q = n0; q < s.events.length; q++) if (s.events[q].t === 'shove') s.events[q].sp = 'gust'; if (r.lethal || to.into) return to.into || 'dead'; } return '';
}
// L'effet du sort k de i sur t, à la force pow (spells.spellPower). Rend { hit, dmg?, into?, sl? }.
export function strikeWith(s, i, k, t, pow, held = 0) {
  const c = SPELLS[k], d = Object.assign({}, getNpc(s, t, B)), cb = s.combat; let dmg = c.pow * pow * (0.85 + s.rng() * 0.3); const wet = wetAt(s, d.gridX, d.gridY);
  if (cb) { s.memory.set(t, s.tick + MATH_CAPS.COMBAT_MEMORY_S); (cb.hitBy || (cb.hitBy = {}))[t] = i; }
  if (k === 'spark') { if (!alive(s, t)) return { hit: false }; harm(s, i, t, Math.max(1, Math.round(dmg)), 'fire', i); ignite(s, i, d.gridX, d.gridY); return { hit: true, dmg }; }
  if (k === 'ice') { if (wet) dmg *= CAST.wet; harm(s, i, t, Math.max(1, Math.round(dmg)), 'frost', i); if (cb) stun(s, t, CAST.chill + (wet ? 2 : 0) + held); setNpc(s, t, { fatigue: Math.min(255, d.fatigue + 30), cold: Math.min(255, (d.cold | 0) + 60) }); if (cb) addElan(s, t, -1, 'transi'); return { hit: true, dmg, wet }; }
  if (k === 'gust') return { hit: true, into: push(s, i, t, 2 + Math.min(1, held)) };
  if (k === 'glow') { if (cb) { stun(s, t, 2); addElan(s, t, -1, 'ébloui'); } return { hit: true }; }
  if (k === 'sleep') { if (s.rng() < yields(s, i, t, held)) return { hit: knockOut(s, t, i, 1), sl: 1 }; setNpc(s, t, { fatigue: Math.min(255, d.fatigue + 40) }); if (cb) addElan(s, t, -1, 'engourdi'); return { hit: false }; }
  if (k === 'bolt') { const m = (wet ? CAST.wet : 1) * (wears(s, t) ? CAST.metal : 1); harm(s, i, t, Math.max(1, Math.round(dmg * m)), 'storm', i); if (cb && alive(s, t)) stun(s, t, 2); ignite(s, i, d.gridX, d.gridY); return { hit: true, dmg: dmg * m, wet }; }
  if (k === 'dead') { const w = yields(s, i, t, held + (nearDead(s, d) ? 2 : 0)); if (/^(ghoul|vampire|golem)$/.test((s.ext[t] || {}).kind || '')) { stun(s, t, 6); return { hit: true, rout: 1 }; } setNpc(s, t, { moral: Math.max(0, d.moral - 45) }); if (cb) { stun(s, t, CAST.awe); addElan(s, t, -2, 'terrifié'); }
    if (s.rng() < w * 0.6 && t !== s.playerIdx && !inParty(s, t) && !(s.ext[t] || {}).boss) { setNpc(s, t, { bitFlags: getNpc(s, t, B).bitFlags | FL.FLEE }); (s.ext[t] || (s.ext[t] = {})).calm = s.tick + 1800; ev(s, 'rout', { idx: t }); return { hit: true, rout: 1 }; } return { hit: true }; }
  if (k === 'leech') { const v = Math.max(1, Math.round(Math.min(d.hp, dmg))); harm(s, i, t, v, 'leech', i); const m = getNpc(s, i, A); setNpc(s, i, { hp: Math.min(m.maxHp, m.hp + Math.round(v * 0.7)) }); return { hit: true, dmg: v }; }
  return { hit: false };
}
export const nearDead = (s, p, r = 4) => { for (let j = 0; j < s.npcCount; j++) { const n = getNpc(s, j, O); if (n.bitFlags & FL.DEAD && !(n.bitFlags & FL.BEAST) && cheb(n, p) <= r && (n.gridX || n.gridY)) return j + 1; } return 0; };

// Qui le sort prend avec la cible : la lueur et la foudre dans l'eau débordent, la voix des morts porte à tous.
function others(s, i, k, t, held) {
  const cb = s.combat, d = Object.assign({}, getNpc(s, t, B)), me = Object.assign({}, getNpc(s, i, A)), L = [], R = k === 'glow' ? SPELLS.glow.r : k === 'dead' ? 2 + held : k === 'gust' ? (held ? 1 : 0) : k === 'bolt' && wetAt(s, d.gridX, d.gridY) ? 2 : k === 'ice' && held ? 1 : 0; if (!R) return L;
  for (let q = 0; q < cb.n; q++) { const j = cb.slots[q]; if (j === t || j === i || !alive(s, j) || stillFighting.spared(cb, i, j)) continue; const n = getNpc(s, j, O), near = cheb(n, k === 'glow' ? me : d) <= R; if (near && (foes(s, i, j) || (k === 'bolt' && (getCell(s.grid, n.gridX, n.gridY) & 15) === 4))) L.push(j); } return L; // la foudre dans l'eau ne choisit pas
}
export function castSpell(s, i, a) {
  const cb = s.combat, k = a.sp, c = SPELLS[k]; if (!c) return; const G = cb.chg || (cb.chg = {}), h = G[i] && G[i].sp === k ? G[i] : null, slot = Array.prototype.indexOf.call(cb.slots, i); cb.ap[slot] = Math.max(0, cb.ap[slot] - CAST.ap); (cb.mg || (cb.mg = {}))[i] = c.ord === 'n' || cb.mg[i] === 2 ? 2 : 1;
  if (a.hold && (h ? h.n : 0) < MAGE.most) { G[i] = { sp: k, src: a.src, n: (h ? h.n : 0) + 1 }; ev(s, 'sf_charge', { idx: i, sp: k, n: G[i].n }); if (G[i].n >= MAGE.most) for (let q = 0; q < cb.n; q++) { const j = cb.slots[q]; if (alive(s, j) && foes(s, i, j) && getNpc(s, j, O).level < getNpc(s, i, A).level) addElan(s, j, -1, 'le sort gonfle'); } castSpell.seen(s, i, k); return; }
  const held = h ? h.n : 0, src = h ? h.src : a.src, me = Object.assign({}, getNpc(s, i, A)), t = a.t, self = k === 'glow' && t < 0; delete G[i]; if (!spellsOf(s, i).some((q) => q.k === k && q.src === src)) { ev(s, 'sf_void', { idx: i, k: 'cast', why: 'supplies' }); return; }
  pay(s, i, k, src); const pow = spellPower(s, i, k, held, src), T = cb.br && cb.br.A[t], d = t >= 0 ? Object.assign({}, getNpc(s, t, B)) : me, hit = []; if (castSpell.dud && castSpell.dud(s, i, k, src)) { ev(s, 'spell', { idx: i, sp: k, d: t, x: d.gridX, y: d.gridY, ok: false, held, src, dud: 1, hit }); return; }
  const dodged = T && T.k === 'dodge' && /^(spark|bolt|leech)$/.test(k) && s.rng() < CAST.dodge * (held ? 0.7 : 1), shield = T && T.k === 'guard' && k === 'spark' && ((s.ext[t] || {}).gear || {}).off;
  ev(s, 'spell', { idx: i, sp: k, d: t, x: d.gridX, y: d.gridY, ok: !dodged, held, src, hit }); emitSound(s, me.gridX, me.gridY, k === 'bolt' ? CAST.loud * 2 : CAST.loud, 'noise', i);
  if (k === 'glow') cb.lum = { by: i, r: cb.round + CAST.lum + held }; const L = self ? [] : dodged ? [] : [t]; if (t >= 0 && !dodged || k === 'glow') L.push(...others(s, i, k, self ? i : t, held));
  for (const j of L) { const r = strikeWith(s, i, k, j, pow * (j === t ? (shield ? CAST.shield : 1) : 0.6), held); if (r.hit) { hit.push(j); const X = cb.br && cb.br.A[j]; if (X && X.st === 'go' && /^(ice|glow|dead)$/.test(k)) X.n = 99; } else ev(s, 'sf_resist', { idx: j, a: i, sp: k }); if (!s.combat) return; }
  addElan(s, i, hit.length ? 1 : -1, hit.length ? 'sort' : 'sort perdu'); if (dodged) { addElan(s, t, 1, 'esquive'); if (k !== 'leech') ignite(s, i, d.gridX, d.gridY); } castSpell.seen(s, i, k, held, 1);
}
castSpell.seen = () => 0; castSpell.dud = null; // la foule, la loi, la contrefaçon (mage_order.js)
// Un sort coupé en plein geste : retenu, il éclate dans les mains.
export function breakSpell(s, a, d, T) {
  const cb = s.combat, G = cb.chg || {}, h = G[d], k = (h && h.sp) || T.sp; delete G[d]; if (!k) return; const n = h ? h.n : 0; ev(s, 'sf_broke', { idx: d, a, sp: k, n }); if (breakSpell.seen) breakSpell.seen(s, a, d, n); if (!n || !alive(s, d)) return;
  const m = getNpc(s, d, B); setNpc(s, d, { fatigue: Math.min(255, m.fatigue + 20 * n) }); harm(s, -1, d, Math.max(1, Math.round(m.maxHp * CAST.back * n)), 'spent', a);
}
// Qui change d'idée laisse filer ce qu'il retenait (sans mal).
export function dropCharges(s) { const cb = s.combat, G = cb && cb.chg; for (const id in G || {}) { const a = cb.br && cb.br.A[id]; if (!a || a.k !== 'cast' || a.sp !== G[id].sp) { ev(s, 'sf_fade', { idx: +id, sp: G[id].sp }); delete G[id]; } } }

// Un PNJ mage : à distance il incante, au contact il pousse ou s'en garde ; un sorcier caché n'ose que lorsqu'il se voit mourir.
export function wantCast(s, i, t, d) {
  const cb = s.combat, L = spellsOf(s, i); if (!L.length) return null; const me = Object.assign({}, getNpc(s, i, A)), h = cb.chg && cb.chg[i], J = (q, x) => Object.assign({ k: 'cast', t, via: '', sp: q.k, src: q.src, hold: 0 }, x); if (me.fatigue >= MAGE.tired - 10 && !h) return null;
  if (h) return s.rng() < CAST.keep && d > 2 && h.n < MAGE.most ? J({ k: h.sp, src: h.src }, { hold: 1 }) : J({ k: h.sp, src: h.src }); if (hiddenMage(s, i) && me.hp > me.maxHp * CAST.low) return null; const low = me.hp < me.maxHp * CAST.low, has = (k) => L.find((q) => q.k === k), f = Object.assign({}, getNpc(s, t, B));
  if (d <= 1) { const g = has('gust'); if (g && s.rng() < 0.3) return J(g); if (low && has('leech') && s.rng() < 0.5) return J(has('leech')); if (s.rng() >= CAST.near) return null; } else if (s.rng() >= CAST.far) return null;
  const wet = wetAt(s, f.gridX, f.gridY), W = L.map((q) => { const c = SPELLS[q.k]; if (d > c.r + 2) return 0; return { spark: 3 * (wet ? 0.4 : 1), bolt: 3.5 * (wet ? 1.6 : 1), ice: 2.4 * (wet ? 1.6 : 1), leech: low ? 4 : 1.6, sleep: f.hp > f.maxHp * 0.6 ? 1.6 : 0.4, dead: (cb.fear || {})[i] === cb.round - 1 ? 0.2 : 2, glow: cb.lum ? 0 : 0.6, gust: shoveInto(s, me, f, t).into ? 2 : 0.3 }[q.k] * (q.src === 'scroll' ? 0.5 : 1); });
  let sum = 0; for (const w of W) sum += w; if (!(sum > 0)) return null; let r = s.rng() * sum, q = L[0]; for (let j = 0; j < L.length; j++) if ((r -= W[j]) <= 0) { q = L[j]; break; } if (q.k === 'dead') (cb.fear || (cb.fear = {}))[i] = cb.round; return J(q, { hold: d > 5 && s.rng() < CAST.keep ? 1 : 0 });
}
intend.cast = wantCast; commit.plays.cast = { r: 0, f: castSpell, far: (s, i, a) => { if (a.hold || a.t < 0 || !SPELLS[a.sp]) return false; const p = getNpc(s, i, A), q = getNpc(s, a.t, B); return cheb(p, q) > SPELLS[a.sp].r || !sight(s, p.gridX, p.gridY, q.gridX, q.gridY).clear; } }; commit.broke = breakSpell; commit.drop = dropCharges;
const more0 = clarity.more; clarity.more = (s, me, t) => { const L = s.combat && s.combat.lum; return (more0 ? more0(s, me, t) : 0) + (L && L.r >= s.combat.round && (L.by === me || !foes(s, L.by, me)) ? CAST.glow : 0); };
