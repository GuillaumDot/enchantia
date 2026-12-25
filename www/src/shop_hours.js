// www/src/shop_hours.js — Les commerces et leurs heures (pur, 0 DOM/Three/aléa). Un commerce = un étal tenu par un marchand de métier, ou une
// maison de métier (forge, taverne, relais, herboristerie, écurie, moulin, étuves, ateliers de l'étoffe, cartographe) et ceux qui la tiennent.
// keeping dit si quelqu'un y sert ; backAt, quand le premier d'entre eux y sera de retour, lu dans SA journée : son emploi du temps à lui (chacun
// a son décalage), l'office, la pluie qui tient tout le jour, la course où il est parti et le chemin qui lui reste. Rien n'est tiré au sort.
//   shopsOf(s) -> Map id -> { id ('s' + étal | 'r' + pièce + métier), k, fr, who [êtres], x, y, sid | rm }   (registre du jour, transitoire)
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { roomAt, roomByOut } from './interiors.js';
import { scheduleAct, stepNpcRoutines } from './npc_routine.js';
import { npcRole } from './npc_look.js';
import { tradeOf } from './livelihood.js';
import { inBubble } from './mind_go.js';
import { serveAt } from './hall_life.js';
import { stallsOf, stallAt } from './stall_site.js';
import { keeperAt, stallOf, tending } from './stall_keep.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, DAY = 1440, INN = /^(tavern|tavern_port|inn)$/;
// step : pas de lecture d'une journée (min) ; round : on annonce au quart d'heure ; span : jusqu'où l'on cherche ; near, roam : cases du poste
// où l'on est à l'ouvrage (le palefrenier tourne plus large) ; pace : minutes par case, détours compris ; stop : minutes d'une étape de course ;
// least : on ne vient pas ouvrir pour moins que ça ; long : ce que dure d'ordinaire une course, aller et retour (mesuré par tools/shops.mjs --log)
export const SHOP = Object.freeze({ step: 5, round: 15, span: 2 * DAY, near: 4, roam: 8, pace: 1.3, stop: 12, least: 15, usual: 45,
  long: Object.freeze({ quest: 110, train: 70, rig: 110, learn: 90, fair: 60, stall: 30, water: 15, drink: 15, trough: 20, eat: 20, use: 30, mapstock: 90, survey: 120, maprep: 180, stand: 120, apprent: 120, zone_trip: 120, mapbuy: 240, envoy: 240 }) });
// métier -> [nom du commerce, pièces où il se tient (null : là où il travaille)]
const TRADE = { smith: ['Forge', /^smithy$/], herbalist: ['Herboristerie', /^herbalist$/], groom: ['Écurie', /^stable$/], miller: ['Moulin', /^mill$/], merchant: ['', /^(bathhouse|black_market)$/],
  tailor: ['Atelier du tailleur', null], weaver: ['Atelier du tisserand', null], dyer: ['Atelier du teinturier', null], mapper: ['Cartographe', null] };
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
const inn = (r) => (r && INN.test(r.type) ? r : null);

function placeOf(s, i, e) { // la maison de métier que tient i : [sorte, nom, pièce] ou null
  const k = tradeOf(s, i), at = roomByOut(e.work[0], e.work[1]), own = e.house ? roomAt(e.house[0], e.house[1]) : null;
  if (k === 'innkeeper' || (k === 'site' && e.job === 'merchant')) { const r = inn(own) || inn(at); return r ? ['inn', r.name, r] : null; }
  const T = TRADE[k]; if (!T) return null; const shop = e.atel ? roomAt(e.atel[0], e.atel[1]) : null;
  const r = T[1] ? [at, own].find((q) => q && T[1].test(q.type) && Math.hypot(q.out[0] - e.work[0], q.out[1] - e.work[1]) < 4) : at || shop || own;
  return r && r.out ? [k, T[0] || r.name, r] : null;
}
export function shopsOf(s) {
  const T = transientOf(s); if (T.shp && T.shp.d === s.day && T.shp.n === s.npcCount) return T.shp.M;
  const L = new Map(); T.shp = { d: s.day, n: s.npcCount, M: L };
  for (const o of stallsOf.all()) if (keeperAt.of(s, o.id) >= 0) L.set('s' + o.id, { id: 's' + o.id, k: 'stall', fr: 'Étal', who: [keeperAt.of(s, o.id)], tn: o.t ?? s.ext[keeperAt.of(s, o.id)].town, sid: o.id, x: Math.round(o.x), y: Math.round(o.y) });
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.work || e.town === undefined || e.cart !== undefined || i === s.playerIdx || (getNpc(s, i, N).ageLife & 7) < 3) continue;
    const q = placeOf(s, i, e); if (!q || (q[2].town ?? e.town) !== e.town) continue; // chassé : son ancien atelier n'est plus à lui
    const id = 'r' + q[2].id + q[0], P = L.get(id);
    if (P) P.who.push(i); else L.set(id, { id, k: q[0], fr: q[1], who: [i], tn: e.town, rm: q[2], x: q[2].out[0], y: q[2].out[1] });
  }
  return L;
}
// Les commerces dont la pièce rid est la maison (le métier de la maison d'abord), et celui d'un étal.
shopsOf.room = (s, rid) => { const L = []; for (const P of shopsOf(s).values()) if (P.rm && P.rm.id === rid) L.push(P); return L; };
shopsOf.stall = (s, sid) => shopsOf(s).get('s' + sid) || null;

const postOf = (s, P, i) => { if (P.sid !== undefined) { const S = stallAt(s, P.sid); return S ? S.back : [P.x, P.y]; } return P.k === 'inn' ? P.rm.out : s.ext[i].work || P.rm.out; };
const kindOf = (s, i) => (npcRole(getNpc(s, i, M), s.ext[i]) === 'hunter' ? 'roamer' : 'civil');
const walk = (a, b) => Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * SHOP.pace);
// La place publique le tient (moot_go.js) : { from, to (minutes absolues), k : moot il écoute, judged on le juge, post il est au pilori }, ou null.
function called(s, i) {
  const T = s._moot, q = T && T.G.get(i), it = q && s.w.mt.L.find((x) => x.i === q.id); if (!it) return null; const B = T.B.get(it.i), d = it.d * DAY + it.m;
  return { from: d + q.go, to: Math.max(d + (B ? B.length : 8) * 5, s.day * DAY + (s.minute | 0) + 1), k: q.role === 'accused' ? (it.k === 'rope' ? 'rope' : 'judged') : q.role === 'post' ? 'post' : 'moot' };
}
const gone = (s, P, i) => { const f = getNpc(s, i, N).bitFlags, e = s.ext[i] || {}; return !(f & FL.ALIVE) || f & FL.GHOST ? 'dead' : e.follow ? 'mate' : e.town !== P.tn ? 'left' : f & FL.PRISON || (s._moot && s._moot.led && (s._moot.led.get(i) || N).cell) ? 'jail' : e.go ? 'road' : e.ugp ? 'out' : ''; }; // out : au guet d'une bouche d'égout, on n'en dit rien

// Est-ce une heure où i sert dans P ? t : minute absolue. Demain, on ne sait ni le temps qu'il fera ni qui ira à l'office.
export function onDuty(s, P, i, t) {
  const c = called(s, i); if (c && t >= c.from && t < c.to) return false;
  const d = Math.floor(t / DAY) - s.day, m = t - Math.floor(t / DAY) * DAY, v = d && P.k !== 'inn' ? null : serveAt(s, i, m); if (P.k === 'inn') return !!v && v.k === 'bar';
  if (v && v.k !== 'bar') return false; if (!d && m >= 1020 && stepNpcRoutines.dread && stepNpcRoutines.dread(s, s.ext[i].town)) return false;
  const a = scheduleAct(kindOf(s, i), m, i, s.seed | 0, d ? 0 : s.weather | 0); return a === 'work' || a === 'wander';
}
// i est-il à son commerce pour servir ? 2 oui, 1 il y vient, 0 non.
export function atShop(s, P, i) {
  const c = called(s, i); if (gone(s, P, i) || (s.ext[i] || N).dn || (c && s.day * DAY + (s.minute | 0) >= c.from)) return 0; if (P.sid !== undefined) { const S = stallOf(s, i); return S && S.id === P.sid ? tending(s, i, S) : 0; }
  const now = s.day * DAY + (s.minute | 0), n = getNpc(s, i, N), W = postOf(s, P, i), m = s.mind && s.mind[i]; if (!onDuty(s, P, i, now) || n.bitFlags & FL.ASLEEP) return 0;
  if (roomAt(n.gridX, n.gridY) === P.rm) return 2; const d = cheb(n, W[0], W[1]); if (P.k !== 'inn' && d <= (kindOf(s, i) === 'roamer' ? SHOP.roam : SHOP.near)) return 2;
  return m ? 0 : inBubble(s, n) || !onDuty(s, P, i, now - walk(s.ext[i].home || W, W)) ? 1 : 2; // loin du héros nul ne marche : il met tout de même le temps du chemin
}
export function keeping(s, P) {
  let b = 0; for (const i of P.who) if ((b = Math.max(b, atShop(s, P, i))) === 2) return 2;
  const j = P.sid === undefined ? -1 : keeperAt(s, P.sid); return j >= 0 && !P.who.includes(j) ? Math.max(b, tending(s, j)) : b; // un voisin tient l'étal en son absence
}

// Pourquoi n'y est-il pas, dit d'un mot : meal, night, rain, mass, plead, feast, tell, fear, errand, come (il arrive), dead, mate, jail, road.
function whyOf(s, P, i, now) {
  const m = s.minute | 0, m0 = s.mind && s.mind[i], c = called(s, i); if (c && now >= c.from) return c.k; if (onDuty(s, P, i, now)) return s.ext[i].dn ? 'deep' : m0 && !(P.sid !== undefined && m0.sid === P.sid) ? 'errand' : 'come';
  const v = serveAt(s, i, m); if (v && v.k !== 'bar') return v.k; if (P.k === 'inn') return 'night';
  const a = scheduleAct(kindOf(s, i), m, i, s.seed | 0, s.weather | 0); return a === 'shelter' ? 'rain' : a === 'eat' ? 'meal' : m >= 1020 && a === 'work' ? 'fear' : 'night';
}
// Le retour de i : { i, at (minute absolue, au quart d'heure ; null : nul ne sait), why, k (sa course) }.
function due(s, P, i) {
  const g = gone(s, P, i); if (g) return { i, at: null, why: g };
  const now = s.day * DAY + (s.minute | 0), n = getNpc(s, i, N), G = s.ext[i].dn, here = G && G.length > 3 ? [G[5], G[6]] : [n.gridX, n.gridY], bed = n.bitFlags & FL.ASLEEP, W = postOf(s, P, i), e = s.ext[i], m = s.mind && s.mind[i], why = bed ? 'night' : whyOf(s, P, i, now); let t = now, w = walk(here, W);
  if (why === 'judged' || why === 'rope') return { i, at: null, why }; // nul ne sait ce que dira le seigneur
  if (G && G[2] > t) t = G[2]; // aux égouts (drain_crew.js) : on sait quand il remonte
  if (bed) t = Math.max(now, (s.minute > 720 ? s.day + 1 : s.day) * DAY + 300); // il dort : pas avant l'aube
  else if (why === 'errand') { // finir sa course, puis revenir ; au moins ce qu'elle dure d'ordinaire
    const to = m.tx === undefined ? here : [m.tx, m.ty], u = SHOP.long[m.k], left = m.t > now ? Math.min(SHOP.least, m.t - now) : SHOP.stop; w = walk(to, W);
    t = now + walk(here, to) + (u && m.k !== 'quest' ? 0 : left + Math.max(0, m.S.length - 1 - m.si) * SHOP.stop); t = Math.max(t, m.born + (u || SHOP.usual) - w);
  }
  if (!onDuty(s, P, i, t) || !onDuty(s, P, i, t + w + SHOP.least)) { // entre-temps, l'heure de fermer
    while (t < now + SHOP.span && onDuty(s, P, i, t)) t += SHOP.step; while (t < now + SHOP.span && !onDuty(s, P, i, t)) t += SHOP.step;
    if (t >= now + SHOP.span) return { i, at: null, why }; w = P.k === 'inn' && e.house && roomAt(e.house[0], e.house[1]) === P.rm ? 0 : walk(e.home || here, W);
  }
  const at = Math.ceil((t + w) / SHOP.round) * SHOP.round; return { i, at, why: why === 'come' && at >= (s.day + 1) * DAY ? 'night' : why, k: why === 'errand' ? m.k : '' };
}
// Le premier de retour dans P (à appeler quand personne n'y sert).
export function backAt(s, P) {
  let b = null; for (const i of P.who) { const q = due(s, P, i); if (q.why === 'dead') continue; if (!b || (q.at !== null && (b.at === null || q.at < b.at))) b = q; }
  return b;
}
// Ce qui vient de le prendre (appelé, jugé, au pilori, sous terre, parti) : l'heure écrite avant ne vaut plus (shop_slate.stepSlates). '' : rien.
backAt.held = (s, P, i) => { const g = gone(s, P, i), now = s.day * DAY + (s.minute | 0), c = called(s, i); return g === 'left' || g === 'jail' ? g : c && now >= c.from ? c.k : !g && s.ext[i].dn && onDuty(s, P, i, now) ? 'deep' : ''; };
