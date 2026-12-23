// www/src/crown.js — La Couronne (pur, 0 DOM/Three/aléa). Un roi en chair et en os siège dans un manoir de Brumeval. Il est fort parce
// qu'il tient le royaume : son niveau suit ses soldats, les bourgs que ses garnisons gardent et l'or de son trésor. Le trésor vit de la
// dîme que versent les caisses des bourgs gardés (jamais un bourg affamé, jamais au-dessous de sa réserve) et paie la solde (army.js)
// et la cour (qui achète à Brumeval : l'argent retourne au bourg). Tous les cinq jours, le conseil relève la dîme quand le trésor
// fond, la baisse quand il déborde. Le roi meurt : le capitaine de sa garde est couronné ; sans lui, le trône reste vide et plus
// personne ne lève la dîme. État sauvegardé : s.w.rk (realmOf), quelques centaines d'octets.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, dispatchIntent, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { generateUniqueNpcProfile } from './progression.js';
import { outfitNpc } from './outfit.js';
import { worldOf } from './climate.js';
import { townOf, townPay } from './economy.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
// tax : cuivres par dizaine d'habitants et par jour selon le palier ; floor : réserve par habitant que la dîme ne touche jamais ;
// court : train de la cour ; reserve / flush : jours de dépense en caisse sous lesquels le conseil relève la dîme, au-delà desquels il la baisse.
export const CROWN = Object.freeze({ seat: 0, tax: [0, 5, 9, 12, 16], floor: 6, court: 6, reserve: 5, flush: 14, council: 5, start: 700 });
export const TAX_FR = Object.freeze(['aucune dîme', 'dîme légère', 'dîme ordinaire', 'lourde dîme', 'dîme écrasante']);
const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
export const alive = (s, i) => i != null && i >= 0 && i < s.npcCount && !!(s.dv.getUint32(i * 64 + 32, true) & FL.ALIVE);

// État du royaume, créé au premier besoin : trésor c, palier de dîme, roi k (index) et ke (son entityId), unités u (army.js),
// colère des bourgs ur et complots (unrest.js), chronique log [[jour, code, lieu]].
export function realmOf(s) {
  const W = worldOf(s);
  return W.rk || (W.rk = { d: s.day, c: CROWN.start, tax: 2, k: -1, ke: 0, cn: s.day, u: [], ur: {}, ec: [0], log: [] });
}
export const chronicle = (s, R, code, at = -1) => { R.log.push([s.day, code, at]); if (R.log.length > 12) R.log.shift(); s.events.push({ t: 'crown', k: code, at, tick: s.tick }); };
// Où vit le roi : le logis du château, dans l'enceinte (settle_castle.js), sinon la demeure noble de la cité. manor.court : la grande salle du trône.
export const manor = () => (SETTLEMENTS[CROWN.seat].spots.castle || {}).seat || SETTLEMENTS[CROWN.seat].lots.find((l) => l.q === 'noble') || SETTLEMENTS[CROWN.seat].lots[0];
manor.court = () => (SETTLEMENTS[CROWN.seat].spots.castle || {}).court || null;
manor.sit = (e) => { const l = manor(), c = manor.court(); e.house = [Math.round(l.x), Math.round(l.y)]; e.home = l.door; const w = c || l; e.work = w.door; if (c) e.wf = [c.x, c.y]; return e; }; // le roi loge au logis et tient audience dans la grande salle (hall_life.js)
manor.posts = () => { // les deux gardes royaux : de part et d'autre de la grande porte
  const l = manor(), c = manor.court(); if (!c) return [-2, 2].map((k) => ({ work: [l.door[0] - 1, l.door[1] + k], wf: [Math.round(l.x), Math.round(l.y)] }));
  const [dx, dy] = c.hall.d; return [-1, 1].map((k) => ({ work: [c.door[0] + k * dy, c.door[1] - k * dx], wf: [c.door[0] + 4 * dx, c.door[1] + 4 * dy] }));
};

export function freeAt(s, x, y) { for (const [a, b] of RING) if (!(s.blocked && s.blocked(x + a, y + b))) return [x + a, y + b]; return [x, y]; }
// Un sujet du roi naît au monde neuf (roi, garde royale) : posé libre près de (x, y), profil complet, ancres de vie.
export function spawnSubject(s, x, y, o) {
  const [gx, gy] = freeAt(s, x, y), i = dispatchIntent(s, { type: 'spawn', npc: { gridX: gx, gridY: gy, faction: 1, bitFlags: FL.CIVIL, zone: 1, copper: o.copper || 20 } });
  if (!(i >= 0)) return -1;
  const e = generateUniqueNpcProfile(s, i);
  setNpc(s, i, { primaryDisc: 0, level: o.level || 8 }); e.cls = o.cls ?? 0;
  Object.assign(e, o.ext || {});
  if (!outfitNpc(s, i)) { e.gear.weapon = o.weapon || 'spear_iron'; e.gear.armor = o.armor || 'mail_iron'; } // la tenue de son état (outfit.js) : plates du roi, acier de la Garde
  return i;
}

// Monde neuf : le roi s'installe au manoir de Brumeval (sans danger une seconde fois). Le niveau suit sa puissance (kingMight).
export function crownKing(s, R = realmOf(s)) {
  if (alive(s, R.k) && getNpc(s, R.k, N).entityId === R.ke) return R.k;
  const T = SETTLEMENTS[CROWN.seat], l = manor(), plaza = [Math.round(T.x), Math.round(T.y) + 1];
  const i = spawnSubject(s, l.door[0], l.door[1], { cls: 1, level: 12, copper: 60, weapon: 'sword_steel', armor: 'plate_steel',
    ext: manor.sit({ job: 'king', town: T.id, wf: plaza, hearth: plaza, fam: 'de Brumeval', age: 44 }) });
  if (i < 0) return -1;
  R.k = i; R.ke = getNpc(s, i, N).entityId; chronicle(s, R, 'reign', T.id);
  return i;
}

// Puissance du roi : ses soldats, les bourgs qu'ils gardent, son or. 8 (trône chancelant) à 20 (royaume tenu d'une main de fer).
export function kingMight(s, R, men, held) { return Math.max(8, Math.min(20, Math.round(4 + men / 4 + held / 2 + Math.min(4, R.c / 300)))); }
export const kingOf = (s) => { const R = s.w && s.w.rk; return R && alive(s, R.k) && getNpc(s, R.k, N).entityId === R.ke ? R.k : -1; };

// Le roi est mort : son héritier est de son sang (royals.js : l'aîné, la reine, un cadet), sinon le capitaine de la garde royale (unité 0),
// sinon le soldat le plus aguerri de la capitale.
function succession(s, R) {
  let heir = stepCrownDay.heir ? stepCrownDay.heir(s, R) : -1, bl = -1; // l'aîné de la famille royale d'abord (royals.js)
  const u0 = R.u[0], blood = heir >= 0;
  if (!blood && u0 && alive(s, u0.c)) heir = u0.c;
  else if (!blood) for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.unit === undefined || e.town !== CROWN.seat || !alive(s, i)) continue; const lv = getNpc(s, i, K).level; if (lv > bl) { bl = lv; heir = i; } }
  if (heir < 0) { if (R.k !== -1) chronicle(s, R, 'vacant', CROWN.seat); R.k = -1; R.ke = 0; return -1; }
  const e = s.ext[heir];
  delete e.unit; delete e.rank; e.job = 'king'; e.cls = 1; manor.sit(e);
  if (u0 && u0.c === heir) u0.c = -1;
  if (s.rt) s.rt[heir] = null;
  R.k = heir; R.ke = getNpc(s, heir, K).entityId; chronicle(s, R, blood ? 'heir_crowned' : 'crowned', CROWN.seat);
  return heir;
}

// La dîme du jour : chaque bourg gardé par une garnison verse selon le palier, sans entamer sa réserve ; pas un sou d'un bourg qui
// a faim, d'un bourg en grève de la dîme (unrest.js) ni sous un trône vide. Retourne { got, from: { id: cuivres } }.
export function levyTithe(s, R, held, strike = {}) {
  const from = {}; let got = 0;
  if (R.k < 0) return { got, from };
  for (const id in held) {
    const t = townOf(s, +id); if (!t || t.want >= 2 || strike[id]) continue;
    const due = Math.round(CROWN.tax[R.tax] * t.pop / 10 * (levyTithe.rate ? levyTithe.rate(s, +id) : 1)), take = Math.max(0, Math.min(due, Math.floor(t.c - CROWN.floor * t.pop)));
    if (take > 0) { t.c -= take; R.c += take; got += take; from[id] = take; }
  }
  return { got, from };
}

// Le trésor paie (cuivres) : ce qu'il peut, jamais plus qu'il n'a. Retourne la somme versée.
export function crownPay(s, R, c) { const p = Math.max(0, Math.min(c, Math.floor(R.c))); R.c -= p; return p; }

// Le jour de la couronne (realm.js, après la paie de l'armée) : roi vivant ou succession, cour, niveau du roi, conseil.
// cost = ce que coûte un jour de royaume (solde + cour) ; men, held = soldiers et bourgs gardés (army.js).
export function stepCrownDay(s, R, cost, men, heldN) {
  if (!alive(s, R.k) || getNpc(s, R.k, N).entityId !== R.ke) succession(s, R);
  if (R.k >= 0) {
    const paid = crownPay(s, R, stepCrownDay.court ? stepCrownDay.court(s, R) : CROWN.court); // train selon l'humeur du roi (crown_rule.js)
    townPay(s, CROWN.seat, stepCrownDay.purse ? stepCrownDay.purse(s, R, paid) : paid); // bourses de la famille royale (royals.js), le reste fait vivre Brumeval
    const n = getNpc(s, R.k, N), lv = kingMight(s, R, men, heldN);
    if (n.level !== lv) setNpc(s, R.k, { level: lv, maxHp: 140 + lv * 8, hp: Math.min(n.hp + 20, 140 + lv * 8) });
  }
  if (s.day - R.cn < CROWN.council) return '';
  R.cn = s.day;
  const days = R.c / Math.max(1, cost), [lo, hi] = stepCrownDay.bounds ? stepCrownDay.bounds(s, R) : [CROWN.reserve, CROWN.flush]; // l'avare garde plus, le fastueux moins (crown_rule.js)
  if (days < lo && R.tax < CROWN.tax.length - 1) { R.tax++; chronicle(s, R, 'tax_up', CROWN.seat); return 'tax_up'; }
  if (days > hi && R.tax > 1) { R.tax--; chronicle(s, R, 'tax_down', CROWN.seat); return 'tax_down'; }
  return '';
}

// Ce qu'on dit du roi dans le royaume : son nom, sa force, sa dîme.
export function crownLine(s, R = realmOf(s)) {
  if (R.k < 0) return 'Le trône est vide. Personne ne lève plus la dîme, personne ne paie plus les soldats.';
  const n = getNpc(s, R.k, N), lv = n.level, h = hash2D(R.ke, 3, 11) % 3;
  const might = lv >= 16 ? 'Il tient le royaume d\'une main de fer' : lv >= 12 ? 'Sa garde est solide' : 'On dit son trône chancelant';
  return `${might} ; ${TAX_FR[R.tax]}, et le trésor ${R.c > 1500 ? 'déborde' : R.c > 400 ? 'tient' : 'sonne creux'}.` + (h === 0 ? ' Il siège au manoir, près du temple.' : '');
}
