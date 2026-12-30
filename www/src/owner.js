// www/src/owner.js — À qui est cette chose ? (pur, 0 DOM/Three/aléa). La seule réponse du jeu à « puis-je y toucher sans léser
// quelqu'un ? » : objets portés, tas au sol, coffres, meubles, étals, charrettes, constructions. Rien n'est stocké par objet : le
// propriétaire se déduit de ce que l'état sait déjà (qui porte, qui habite la pièce, qui tient l'étal, qui a bâti, quel bourg arme
// ses gardes), plus trois marques rares : tas.own (posé par le héros, ground.js), ext.lz (objets loués) et soc.hot (butin volé).
//   ownerOf(s, ref, as = héros) -> { who, town, kind, rent, mine, free, hot, dead }
//     ref  : { idx, key? } ce que porte l'être idx · { x, y } ce qui est posé là · un tas, une structure, une charrette ({ cart })
//     who  : PNJ propriétaire (-1 : personne en particulier) · town : bourg ou lieu-dit à qui cela revient (-1 : aucun)
//     kind : 'self' à soi · 'person' à quelqu'un · 'town' bien commun (grenier, armes des gardes, place) · 'cart' cargaison d'un
//            attelage · 'none' à personne
//     rent : bailleur quand l'objet est loué (who = le bailleur), sinon -1 · hot : butin volé reconnu · dead : sur un mort
//     mine : c'est à `as` (lui, son foyer, son bien acheté, son fief) · free : y toucher ne lèse personne (à soi, ou à personne)
//   keepersOf(s, o, x, y, r) -> PNJ vivants et éveillés à r cases qui s'en soucient (le propriétaire et les siens, sinon la garde)
//   Location : rentOut(s, bailleur, locataire, objet), giveBack, leaseOf, stepLeasesDay (loyer chaque aube, de bourse à bourse).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, roomById } from './interiors.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';

const FL = MATH_CAPS.FLAGS, ST = 64, N = {}, E0 = Object.freeze({}), SLOTS = ['weapon', 'armor', 'off', 'head', 'bag'];
export const RENT = Object.freeze({ fee: 1, grace: 2, far: 12 }); // loyer par jour (cuivres), jours d'impayé tolérés au héros
const gk = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0; // clé des tas (ground.js)
const flags = (s, i) => (i >= 0 && i < s.npcCount ? s.dv.getUint32(i * ST + 32, true) : 0);
const alive = (s, i) => !!(flags(s, i) & FL.ALIVE);
const adult = (s, i) => (s.dv.getUint8(i * ST + 63) & 7) >= 3;
const townOfNpc = (e) => (e && e.town !== undefined ? e.town : -1);

// Bourg ou lieu-dit dont (x, y) fait partie (son rayon + 2 cases), sinon -1.
export function placeAt(x, y) {
  let best = -1, bd = 1e9;
  for (const L of [SETTLEMENTS, SITES]) for (const t of L) { const d = Math.hypot(t.x - x, t.y - y); if (d <= (t.r || 4) + 2 && d < bd) { bd = d; best = t.id; } }
  return best;
}

// Qui habite quelle pièce, qui tient quel étal : refait quand la population ou le jour change (transitoire, jamais sauvegardé).
function index(s) {
  const C = s._own; if (C && C.n === s.npcCount && C.d === s.day) return C;
  const rooms = new Map(), stalls = new Map();
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || i === s.playerIdx) continue;
    const r = e.house ? roomAt(e.house[0], e.house[1]) : null;
    if (r) { const L = rooms.get(r.id); if (L) L.push(i); else rooms.set(r.id, [i]); }
    const w = e.atel ? roomAt(e.atel[0], e.atel[1]) : null; if (w) { const L = rooms.get(w.id); if (L) L.push(i); else rooms.set(w.id, [i]); } // l'artisan et son atelier (town_use.js)
    if (e.job === 'merchant' && e.work) stalls.set(e.work[0] * 4096 + e.work[1], i);
  }
  return (s._own = { n: s.npcCount, d: s.day, rooms, stalls });
}
// Habitants vivants d'une pièce, le chef de foyer d'abord (premier adulte installé).
export function residents(s, rid) {
  const L = (index(s).rooms.get(rid) || []).filter((i) => alive(s, i));
  return L.sort((a, b) => (adult(s, b) - adult(s, a)) || a - b);
}
function heir(s, i) { // à qui revient ce que portait le mort i : conjoint, enfant, parent encore en vie
  const e = s.ext[i] || E0;
  for (const j of [e.spouse, ...(e.children || []), ...(e.parents || [])]) if (j != null && alive(s, j)) return j;
  return -1;
}
// Les armes et l'armure d'un garde en poste sont celles de son bourg (il les rend en quittant le service).
const issued = (s, i, e, key) => (e.cls | 0) === 0 && e.town !== undefined && !e.follow && !!(flags(s, i) & FL.CIVIL) && !!e.gear && SLOTS.some((k) => e.gear[k] === key);

function fill(o, who, town, kind) { o.who = who; o.town = town; o.kind = kind; o.rent = -1; o.hot = false; o.dead = false; return o; }
function done(s, o, as) {
  const S = s.soc || E0, a = s.ext[as] || E0;
  o.mine = o.kind === 'self' || (o.who >= 0 && o.who === as) || (o.who >= 0 && as === s.playerIdx && (a.spouse === o.who || (a.children || []).includes(o.who)) && !!(S.home));
  o.free = o.mine || o.kind === 'none';
  return o;
}

function carried(s, idx, key, as, o) {
  const e = s.ext[idx] || E0, f = flags(s, idx);
  fill(o, idx, townOfNpc(e), idx === as ? 'self' : 'person');
  if (!(f & FL.ALIVE) && idx !== as) { // un mort : ses proches héritent ; personne ne réclame le bien d'un hors-la-loi ou d'une bête
    const h = f & (FL.HOSTILE | FL.BEAST) ? -1 : heir(s, idx);
    if (h < 0) fill(o, -1, -1, 'none'); else o.who = h;
    o.dead = true;
  }
  if (!key) return done(s, o, as);
  const lz = e.lz && e.lz[key], hot = idx === s.playerIdx && s.soc && s.soc.hot && s.soc.hot[key];
  if (lz !== undefined && alive(s, lz % 1000)) { const d = o.dead; fill(o, lz % 1000, townOfNpc(s.ext[lz % 1000]), 'person'); o.rent = o.who; o.dead = d; }
  else if (hot && (e.inv[key] | 0) > 0) { fill(o, -1, hot[1], 'town'); o.hot = true; }
  else if (!o.dead && issued(s, idx, e, key)) fill(o, -1, e.town, 'town');
  return done(s, o, as);
}

function placed(s, x, y, thing, as, o) {
  const S = s.soc || E0, W = s.w || E0, hero = s.playerIdx;
  const pile = thing && thing.kind === 'drop' ? thing : s.gnd && s.gnd.get ? s.gnd.get(gk(x, y)) : null;
  if (pile && pile.own === 1) return done(s, fill(o, hero, -1, as === hero ? 'self' : 'person'), as); // posé par le héros : sous sa garde
  if (pile && pile.own > 1 && alive(s, pile.own - 2)) return done(s, fill(o, pile.own - 2, townOfNpc(s.ext[pile.own - 2]), 'person'), as); // posé par un PNJ
  if (pile && !pile.own) for (let i = 0; i < s.npcCount; i++) { // dépouille fouillée (ground.stripCorpse) : ce qu'elle portait revient à ses proches
    if (i === hero || flags(s, i) & FL.ALIVE || !(s.ext[i] || E0).bare) continue;
    const n = getNpc(s, i, N); if (n.gridX === x && n.gridY === y) return carried(s, i, null, as, o);
  }
  const st = thing && thing.kind && thing.kind !== 'drop' ? thing : s.structures.find((m) => m.x === x && m.y === y && !m.broken && !m.taken && m.kind !== 'drop' && m.kind !== 'marker');
  if (st && st.owner >= 0 && (st.owner === as || alive(s, st.owner))) return done(s, fill(o, st.owner, townOfNpc(s.ext[st.owner]), st.owner === as ? 'self' : 'person'), as); // bâti ou posé par quelqu'un
  const cart = s.wt && s.wt.cartAt && s.wt.cartAt.get(x * 4096 + y);
  if (cart) return ofCart(s, cart, as, o);
  const r = roomAt(x, y);
  if (r) {
    const dom = (s.domains || []).find((d) => d.room === r.id && d.owner >= 0), mineHome = (q) => q && roomAt(q[0], q[1]) === r;
    if (dom) return done(s, fill(o, dom.owner, r.town, dom.owner === as ? 'self' : 'person'), as); // affaire rachetée (fief.js)
    if (as === hero && ((S.home && mineHome(S.home.h)) || mineHome(S.own) || (W.deeds && W.deeds[r.x * 4096 + r.y]))) return done(s, fill(o, hero, r.town, 'self'), as); // foyer, maison achetée
    const L = residents(s, r.id);
    if (L.length) return done(s, fill(o, L[0], r.town, 'person'), as);
    return done(s, index(s).rooms.has(r.id) || r.type === 'house' || r.type === 'cottage' || r.type === 'shack' || r.type === 'manor' || r.type === 'farm' || r.type === 'cabin'
      ? fill(o, -1, -1, 'none') : fill(o, -1, r.town, 'town'), as); // maison vide ou éteinte : à personne ; temple, caserne, étuves : au bourg
  }
  const I = index(s);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const m = I.stalls.get((x + i) * 4096 + y + j); if (m !== undefined && alive(s, m)) return done(s, fill(o, m, townOfNpc(s.ext[m]), 'person'), as); } // l'étal et ce qui l'entoure
  if (pile || !thing) { const t = placeAt(x, y); if (t >= 0 && !pile) return done(s, fill(o, -1, t, 'town'), as); } // mobilier de la rue : au bourg ; un tas laissé dans la rue : à personne
  return done(s, fill(o, -1, -1, 'none'), as);
}

function ofCart(s, c, as, o) { // la cargaison est à qui mène l'attelage (c.drv, fil « rouliers »), sinon à l'attelage lui-même
  const d = c.drv !== undefined && alive(s, c.drv) ? c.drv : -1;
  fill(o, d, -1, d >= 0 ? 'person' : 'cart'); o.cart = c.id;
  if (c.rot > 0 && d < 0) fill(o, -1, -1, 'none'); // épave sans personne : à qui la ramasse
  return done(s, o, as);
}

export function ownerOf(s, ref, as = s.playerIdx, o = {}) {
  if (!ref) return done(s, fill(o, -1, -1, 'none'), as);
  if (ref.cart) return ofCart(s, ref.cart, as, o);
  if (ref.idx !== undefined && ref.x === undefined) return carried(s, ref.idx, ref.key, as, o);
  if (ref.rid) { const r = roomById(ref.rid); return r ? placed(s, r.x, r.y, null, as, o) : done(s, fill(o, -1, -1, 'none'), as); }
  return placed(s, ref.x | 0, ref.y | 0, ref.kind ? ref : null, as, o);
}

// Qui s'en soucie, là, maintenant : le propriétaire et son foyer s'ils sont à r cases, éveillés ; pour un bien commun, la garde
// et les marchands du bourg. Liste d'index (vide : personne ne dira rien).
export function keepersOf(s, o, x, y, r = 8) {
  const out = []; if (!o || o.free) return out;
  const own = o.who >= 0 ? s.ext[o.who] || E0 : E0, kin = o.who >= 0 ? [o.who, own.spouse, ...(own.children || []), ...(own.parents || [])] : null;
  for (let i = 0; i < s.npcCount; i++) {
    const f = flags(s, i); if (!(f & FL.ALIVE) || f & (FL.ASLEEP | FL.BEAST | FL.HOSTILE | FL.PLAYER) || !adult(s, i)) continue;
    const e = s.ext[i] || E0; if (e.follow) continue;
    if (kin ? !kin.includes(i) : !(e.town === o.town && ((e.cls | 0) === 0 || e.job === 'merchant'))) continue;
    const n = getNpc(s, i, N); if (Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) <= r) out.push(i);
  }
  return out;
}

// ---- Location : le locataire porte l'objet, le bailleur en reste propriétaire. ext.lz = { objet: bailleur + 1000 × jours d'impayé }.
export const leaseOf = (s, idx, key) => { const v = s.ext[idx] && s.ext[idx].lz && s.ext[idx].lz[key]; return v === undefined ? -1 : v % 1000; };
export function rentOut(s, lessor, tenant, key) {
  const a = s.ext[lessor], b = s.ext[tenant]; if (!a || !b || lessor === tenant || !((a.inv || E0)[key] > 0) || leaseOf(s, tenant, key) >= 0) return false;
  a.inv[key]--; if (!a.inv[key]) delete a.inv[key];
  b.inv[key] = (b.inv[key] | 0) + 1; (b.lz || (b.lz = {}))[key] = lessor;
  s.events.push({ t: 'lease', idx: tenant, by: lessor, key, tick: s.tick });
  return true;
}
function end(s, tenant, key) { const b = s.ext[tenant]; delete b.lz[key]; if (!Object.keys(b.lz).length) delete b.lz; }
// Rend l'objet loué au bailleur (s'il vit encore ; sinon l'objet reste au locataire). Retourne vrai si l'objet a changé de mains.
export function giveBack(s, tenant, key) {
  const b = s.ext[tenant], L = leaseOf(s, tenant, key); if (L < 0) return false;
  end(s, tenant, key);
  if (!alive(s, L) || !((b.inv || E0)[key] > 0)) return false;
  b.inv[key]--; if (!b.inv[key]) delete b.inv[key];
  for (const k of SLOTS) if (b.gear && b.gear[k] === key && !(b.inv[key] > 0)) b.gear[k] = k === 'weapon' ? 'fists' : null;
  const a = s.ext[L]; a.inv[key] = (a.inv[key] | 0) + 1;
  s.events.push({ t: 'lease_end', idx: tenant, by: L, key, tick: s.tick });
  return true;
}
// Chaque aube : le loyer passe de la bourse du locataire à celle du bailleur. Un habitant qui ne peut plus payer rend l'objet ;
// le héros a RENT.grace jours, après quoi l'objet gardé est un vol connu du bailleur (événement rent_default, society.js).
export function stepLeasesDay(s) {
  let paid = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.lz) continue;
    for (const key of Object.keys(e.lz)) {
      const v = e.lz[key], L = v % 1000, late = Math.floor(v / 1000);
      if (!alive(s, L)) { end(s, i, key); continue; } // bailleur mort : plus personne ne réclame
      const has = e.inv[key] > 0, hero = i === s.playerIdx;
      if (!has && !hero) { end(s, i, key); continue; } // objet perdu par un habitant : le bail s'éteint
      if (!alive(s, i)) { giveBack(s, i, key); continue; } // locataire mort : le bailleur reprend son bien sur la dépouille
      const c = getNpc(s, i, N).copper;
      if (c >= RENT.fee && has) { setNpc(s, i, { copper: c - RENT.fee }); setNpc(s, L, { copper: getNpc(s, L, N).copper + RENT.fee }); e.lz[key] = L; paid++; continue; }
      if (i !== s.playerIdx) { giveBack(s, i, key); continue; }
      if (late >= RENT.grace) { end(s, i, key); s.events.push({ t: 'rent_default', idx: i, by: L, key, tick: s.tick }); } else { e.lz[key] = L + 1000 * (late + 1); s.events.push({ t: 'rent_due', idx: i, by: L, key, late: late + 1, lost: has ? 0 : 1, tick: s.tick }); } // le héros sans l'objet (posé, vendu) : RENT.grace jours pour le rapporter
    }
  }
  return paid;
}
