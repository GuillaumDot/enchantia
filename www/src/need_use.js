// www/src/need_use.js — Ce qu'on rapporte sert vraiment (pur, 0 DOM/Three/aléa). À la remise d'une demande (héros ou habitant), les
// objets restent au commanditaire et q.use dit ce qu'il en fait : réparer sa maison (mend), remettre debout une maison vide et s'y loger
// (settle), soigner un malade (remedy) ou un blessé (salve) : il y va lui-même (but « use » de mind_goals, e.nu = [usage, cible, jour]) ;
// refaire la roue de sa charrette (cart), couvrir sa maisonnée (warm), nourrir la garde (feed), étudier (study) : sur-le-champ ;
// livrer un chargement d'un bourg à un autre qui en manque (trade : le bien passe d'un stock à l'autre, le bourg servi le paie) ;
// remplir les réserves du bourg (stock, quests.turnInQuest). Hors de vue, ce qui est promis se fait quand même (stepNeedUseDay).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js'; import { realX } from './fold.js';
import { townOf, goodPrice } from './economy.js';
import { wearOf, addWear, repairLot, lotNear, ENTROPY } from './entropy.js';
import { transientOf } from './climate.js';
import { cureIll } from './body.js';
import { cartsOf } from './caravan.js';
import { WEAR } from './cart_wear.js';
import { shortName } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, N = {}, J = {};
export const USE = Object.freeze({ late: 2, drop: 6, herb: 3, cold: 20, meal: 60, heal: 0.35, mend: 30, care: 12 });
const LATER = new Set(['mend', 'settle', 'remedy', 'salve']); // il y va lui-même
export const PERSONAL = new Set([...LATER, 'cart', 'warm', 'feed', 'study']); // les objets restent au commanditaire (pas au marché)
const bag = (s, i) => { const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }); return e.inv || (e.inv = {}); };
const spend = (inv, k, n) => { const t = Math.min(n, inv[k] | 0); inv[k] -= t; if (!inv[k]) delete inv[k]; return t; };
const lk = (h) => h[0] * 4096 + h[1];
const alive = (s, j) => j >= 0 && j < s.npcCount && !!(getNpc(s, j, J).bitFlags & FL.ALIVE);
const ev = (s, i, k, more) => s.events.push({ t: 'need_use', idx: i, k, tick: s.tick, ...more });

// À la remise de q au commanditaire i : l'usage tout de suite, ou promis (e.nu). Retourne true si quelque chose s'est fait ou se fera.
export function useNeed(s, q, i) {
  const u = q.use, e = s.ext[i]; if (!u || !e) return false;
  if (LATER.has(u)) { e.nu = [u, q.tg, s.day]; ev(s, i, 'promise', { use: u }); return true; }
  const inv = bag(s, i), n = getNpc(s, i, N);
  if (u === 'cart') { // roue refaite au bord du chemin
    const c = cartsOf(s).find((x) => x.id === q.tg); if (!c || (inv.plank | 0) < 1) return false;
    spend(inv, 'plank', q.n); delete c.wh; delete c.ws; c.wr = Math.max(0, (c.wr || 0) - WEAR.mend); ev(s, i, 'cart', { id: c.id }); return true;
  }
  if (u === 'warm') { // fourrures cousues en couvertures : toute la maisonnée a chaud
    if (!spend(inv, q.key, q.n)) return false;
    for (let j = 0; j < s.npcCount; j++) { const o = s.ext[j]; if (j !== i && !(e.house && o && o.house && lk(o.house) === lk(e.house))) continue; const m = getNpc(s, j, J); if (m.bitFlags & FL.ALIVE) setNpc(s, j, { cold: Math.min(m.cold, USE.cold) }); }
    ev(s, i, 'warm'); return true;
  }
  if (u === 'feed') { // les rations de la garde
    if (!spend(inv, q.key, q.n)) return false;
    for (let j = 0; j < s.npcCount; j++) { const o = s.ext[j]; if (!o || o.town !== e.town || (j !== i && o.unit === undefined && !o.guet)) continue; const m = getNpc(s, j, J); if (m.bitFlags & FL.ALIVE) setNpc(s, j, { hunger: Math.max(0, m.hunger - USE.meal) }); }
    ev(s, i, 'feed'); return true;
  }
  if (u === 'study') { spend(inv, q.key, q.n); setNpc(s, i, { moral: Math.min(255, n.moral + 10) }); ev(s, i, 'study'); return true; } // disséqué, noté : consommé
  if (u === 'trade' && q.gd) return !!trade(s, q, i);
  return false;
}

// Livraison : le bien passe du stock du bourg d'origine à celui qui en manque ; ce bourg paie le commanditaire. Retourne les unités.
function trade(s, q, i) {
  const [k, u, from, to] = q.gd, a = townOf(s, from), b = townOf(s, to); if (!a || !b) return 0;
  const moved = Math.min(u, Math.max(0, Math.floor(a.g[k]))); if (!moved) return 0;
  a.g[k] -= moved; b.g[k] += moved;
  const pay = Math.max(0, Math.min(Math.floor(b.c), Math.round(goodPrice(s, to, k) * moved * 0.8))); b.c -= pay;
  if (alive(s, i)) { const n = getNpc(s, i, N); setNpc(s, i, { copper: (n.copper | 0) + pay }); } else a.c += pay;
  ev(s, i, 'trade', { good: k, n: moved, from, to, pay });
  return moved;
}

// Où l'habitant i doit aller pour tenir sa promesse : [x, y] (porte du lot, case du malade) ou null si elle n'a plus d'objet.
export function useTarget(s, i) {
  const e = s.ext[i], u = e && e.nu; if (!u) return null;
  if (u[0] === 'mend' || u[0] === 'settle') { const o = lotNear.of(u[1]); return o ? (o.l.door || [Math.round(o.l.x), Math.round(o.l.y) + 1]) : null; }
  if (!alive(s, u[1])) return null;
  const m = getNpc(s, u[1], J), ej = s.ext[u[1]];
  return ej && ej.home && ej.house && ((Math.abs(m.gridX - ej.house[0]) <= 2 && Math.abs(m.gridY - ej.house[1]) <= 2) || realX(m.gridX) !== m.gridX) ? ej.home : [realX(m.gridX), m.gridY]; // chez lui : on frappe à la porte
}

// Tenir la promesse (sur place, ou hors de vue). -> { ok, text }
export function doUse(s, i) {
  const e = s.ext[i], u = e && e.nu; if (!u) return { ok: false, text: '' };
  delete e.nu; const inv = bag(s, i);
  if (u[0] === 'mend') { const r = repairLot(s, i, u[1]); if (r.ok) ev(s, i, 'mend', { key: u[1] }); return { ok: r.ok, text: r.ok ? 'Toit refait, murs rebouchés.' : '' }; }
  if (u[0] === 'settle') {
    const o = lotNear.of(u[1]), w = wearOf(s, u[1]), need = Math.max(4, Math.ceil(w / ENTROPY.plank)); if (!o || (inv.plank | 0) < Math.min(need, 4)) return { ok: false, text: '' };
    spend(inv, 'plank', need); addWear(s, u[1], 0, true);
    e.house = [Math.round(o.l.x), Math.round(o.l.y)]; e.home = o.l.door || [e.house[0], e.house[1] + 1]; if (s.rt) s.rt[i] = null;
    const T = transientOf(s); if (T.lived) T.lived.add(u[1]);
    ev(s, i, 'settle', { key: u[1], x: e.house[0], y: e.house[1] }); return { ok: true, text: 'La maison est debout : j\'y dors ce soir.' };
  }
  if (!alive(s, u[1])) return { ok: false, text: '' };
  if (u[0] === 'remedy') { const k = spend(inv, 'herb', USE.herb); if (!k) return { ok: false, text: '' }; cureIll(s, u[1], k + 1); }
  else if (u[0] === 'salve') { if (!spend(inv, 'honey', 2)) return { ok: false, text: '' }; const m = getNpc(s, u[1], J); setNpc(s, u[1], { hp: Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * USE.heal)), injuryFlags: m.injuryFlags & ~32 }); }
  s.events.push({ t: 'care', a: i, d: u[1], tick: s.tick }); // le geste de soin (anim_live)
  return { ok: true, text: 'Soigné.' };
}

// Ce qu'il dit faire (dialogue « que fais-tu ? »).
export function useLine(s, i) {
  const u = s.ext[i] && s.ext[i].nu; if (!u) return '';
  if (u[0] === 'mend') return 'Je vais réparer ma maison avec les planches qu\'on m\'a apportées.';
  if (u[0] === 'settle') return 'Je vais remettre debout la maison vide, et j\'y habiterai.';
  const nm = alive(s, u[1]) ? shortName(getNpc(s, u[1], {}), s.ext[u[1]]) : 'le malade';
  return u[0] === 'remedy' ? `Je porte la tisane à ${nm}.` : `Je vais panser ${nm}.`;
}

// Chaque jour : une promesse vieille de USE.late jours se tient hors de vue (pas d'objet qui dort dans un sac) ; trop vieille, elle tombe.
export function stepNeedUseDay(s) {
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.nu) continue;
    if (!(getNpc(s, i, N).bitFlags & FL.ALIVE) || s.day - e.nu[2] > USE.drop) { delete e.nu; continue; }
    if (s.day - e.nu[2] >= USE.late && doUse(s, i).ok) k++;
  }
  return k;
}
