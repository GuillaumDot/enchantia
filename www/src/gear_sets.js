// www/src/gear_sets.js — Changer d'arme parmi ce qu'on a VRAIMENT sur soi (pur, 0 DOM/Three/aléa). Trois jeux d'armes au plus : celui qu'on
// tient, et deux autres à la ceinture ou dans le dos (ils ne prennent pas de case au sac). Le héros compose les siens (ext.sets) ; tant qu'il
// n'y a pas touché, et pour tout habitant, on les tire de ce qu'il porte : de quoi tirer, de quoi frapper de près, le reste ensuite.
//   setsOf(s, i)       -> [{ k, fr, w, off, on, j }] : k clé stable, fr nom court, w arme, off main gauche ou '', on déjà en main, j rang
//   drawSet(s, i, k)   -> { ok, why } : prend ce jeu en main ; l'autre retourne à la ceinture
// La règle seule : le bouton, ce que ça coûte en combat, le geste et le choix des PNJ sont au fil du combat (sf_swap.LINK).
import { WEAPON_MATRIX } from './data_gear.js';
import { armOf } from './arms.js';
import { itemInfo, listInventory, ITEM_SLOTS } from './inventory.js';

export const SETS = 3;
const FAR = /^(bow|longbow|crossbow|sling|javelin)$/, base = (k) => (armOf(k) || {}).base || '', far = (k) => FAR.test(base(k)), two = (k) => !!(armOf(k) || {}).two, arm = (k) => (k && k !== 'fists' ? k : '');
const has = (s, i, k) => !!k && listInventory.owned(s, i, k) > 0, keyOf = (q) => q[0] + (q[1] ? '+' + q[1] : ''), dmg = (k) => (WEAPON_MATRIX[k] || { dmg: 0 }).dmg;
const no = (why) => ({ ok: false, why });

// Une tenue de métier n'est que portée, sans exemplaire au sac : on l'y met avant d'en changer, sinon elle se perdrait.
export function ownGear(s, i) { const e = s.ext[i], g = (e && e.gear) || {}; if (!e) return; e.inv = e.inv || {}; for (const q of ITEM_SLOTS) if (g[q] && g[q] !== 'fists' && listInventory.owned(s, i, g[q]) < 1) e.inv[g[q]] = 1; }

// Ce qu'il aurait à la ceinture s'il choisissait lui-même : [arme, bouclier] × 3, celui qu'il tient d'abord.
function guess(s, i, cur) {
  const e = s.ext[i], keys = new Set(Object.keys(e.inv || {}).filter((k) => e.inv[k] > 0)); if (i === s.playerIdx || e.follow) for (const it of s.items) if (it.owner === i) keys.add(it.key);
  const W = [...keys].filter((k) => WEAPON_MATRIX[k] && k !== 'fists' && k !== cur[0]).sort((a, b) => dmg(b) - dmg(a) || (a < b ? -1 : 1)), S = [...keys, cur[1]].filter((k) => k && itemInfo(k).slot === 'off').sort()[0] || '';
  const out = [cur], add = (k) => { if (k && out.length < SETS) { W.splice(W.indexOf(k), 1); out.push([k, S && !two(k) && !far(k) ? S : '']); } };
  if (!far(cur[0])) add(W.find(far)); else add(W.find((k) => !far(k)));
  while (W.length && out.length < SETS) add(W[0]);
  while (out.length < SETS) out.push(['', '']);
  return out;
}
// Les trois jeux tels qu'ils sont : { L: [[arme, bouclier]…], a: rang de celui en main }.
function slots(s, i) {
  const e = s.ext[i] || {}, g = e.gear || {}, cur = [arm(g.weapon), g.off || '']; if (!e.sets) return { L: guess(s, i, cur), a: 0 };
  const a = e.seta | 0, L = e.sets.map((q, j) => { if (j === a) return cur; const [w, o] = (q || '|').split('|'); return [has(s, i, w) ? w : '', has(s, i, o) ? o : '']; });
  return { L, a };
}
const store = (e, L, a) => { e.sets = L.map((q) => q.join('|')); e.seta = a; };

export function setsOf(s, i) {
  if (!s.ext[i]) return []; const { L, a } = slots(s, i), seen = new Set();
  return L.map((q, j) => ({ k: keyOf(q), fr: setsOf.fr(q), w: q[0], off: q[1], on: j === a, j })).filter((r) => (r.w || r.off) && !seen.has(r.k) && seen.add(r.k));
}
setsOf.fr = ([w, off]) => { const A = armOf(w), B = armOf(off); return [A && A.fr, B && (A ? B.fr.toLowerCase() : B.fr)].filter(Boolean).join(' et ') || 'Mains nues'; };
setsOf.keep = (s, i) => { const e = s.ext[i]; if (e && !e.sets) { const { L, a } = slots(s, i); store(e, L, a); } }; // fige les rangs devinés avant d'ôter une arme, sinon ils changent de place
setsOf.all = slots; // les trois rangs, vides compris (écran d'inventaire)
// Ce qui pend à la ceinture ou au dos : { clé: 1 }, hors du jeu en main.
setsOf.spare = (s, i) => { const { L, a } = slots(s, i), o = {}; L.forEach((q, j) => { if (j !== a) for (const k of q) if (k && !L[a].includes(k)) o[k] = 1; }); return o; };

export function drawSet(s, i, k) {
  const { L, a } = slots(s, i), j = L.findIndex((q) => keyOf(q) === k && (q[0] || q[1]));
  return j < 0 ? no('Tu ne l\'as pas sur toi.') : j === a ? no('Déjà en main.') : drawSet.at(s, i, j);
}
// Prend en main le jeu de rang j (un rang vide : mains nues).
drawSet.at = (s, i, j) => {
  const e = s.ext[i], { L, a } = slots(s, i); if (!e || !L[j]) return no('Rien là.'); if (j === a) return no('Déjà en main.');
  ownGear(s, i); const g = e.gear || (e.gear = { weapon: 'fists', armor: null }), old = g.weapon, [w, off] = L[j];
  g.weapon = w || 'fists'; if (off || g.off) g.off = off || null; if (i === s.playerIdx || e.sets) store(e, L, j);
  s.events.push({ t: 'equip', idx: i, slot: 'weapon', key: w || null, swap: old, tick: s.tick }); return { ok: true, why: '' };
};
// Met l'arme ou le bouclier key au rang j (autre que celui en main) ; key vide : ôte ce qui est à slot.
drawSet.put = (s, i, j, slot, key) => {
  const e = s.ext[i], { L, a } = slots(s, i), q = L[j]; if (!e || !q || j === a) return no('Déjà en main.'); const n = slot === 'off' ? 1 : 0;
  if (key && (itemInfo(key).slot !== slot || !has(s, i, key))) return no('Ça ne va pas là.');
  if (key) for (const [m, r] of L.entries()) if (m !== a && r[n] === key && !n) r[n] = ''; // une arme n'est qu'à un rang ; un bouclier sert à plusieurs
  q[n] = key || ''; if (key && n && two(q[0])) q[0] = ''; if (key && !n && two(key)) q[1] = '';
  store(e, L, a); return { ok: true, why: '' };
};
