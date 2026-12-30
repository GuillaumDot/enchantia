// www/src/ost.js — Les osts : des hommes levés pour une guerre, chacun un vrai habitant (pur, 0 DOM/Three/aléa). Ici, le registre et la bannière :
// qui sert dans quel ost, qui est l'ennemi de qui. Un ost de bourg part prendre un bourg (q 0), secourir un ami (q 1), ou tient ses murs (q 2).
// État sauvé : s.w.ost = { n, L: [ost], gt: { porte: solidité restante }, oc: { bourg: occupation }, cp: [prisonniers], rs: { bourg: jour du dernier
// retour }, pt: { 'a>b': avance gagnée depuis hier } }. Un ost : { id, t bourg, to visé, q, ph, m [hommes], c chef, n effectif au départ, sx, sy, gx, gy
// trajet, k case du trajet, f vivres (jours-homme), mo moral, d jour, h heure de la dernière décision, z [x, y, porte] camp, e [bélier, échelles],
// as minute de l'assaut, bt [ost ennemi, minute, x, y], rt 1 en déroute, lt butin porté par le chef, pr [prisonniers menés] }.
// Un homme d'ost porte ext.ost (numéro) et ext.osh (son vrai toit) ; en marche, cart = 0 et go = 1 le retirent à sa routine (explorers.js fait de même).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf } from './climate.js';
import { levelOf, realX } from './fold.js';
import { roomAt } from './interiors.js';
import { farStep } from './mind_go.js';
import { inView } from './cause_acts.js';
import { foes } from './relations.js';
import { mightOf, living, heroKin } from './zone_ledger.js';
import { upOf, goDown } from './ward_wall.js';
import { personOf } from './npc_names.js';
import { warsOf, sideOf } from './war.js';

const FL = MATH_CAPS.FLAGS, N = {}, OUT = FL.PRISON | FL.FLEE;
export const PH = Object.freeze({ muster: 0, march: 1, camp: 2, home: 3, hold: 4, wall: 5 });
// min, max : hommes d'un ost ; keep : gardes qui restent aux murs ; vol : volontaires ; days : vivres emportés ; rest : jours entre deux campagnes ;
// dawn, dusk : heures de marche ; long : jours de siège au plus ; fall : part de vie sous laquelle un homme tombe ; die : part des tombés qui en meurent
export const OST = Object.freeze({ min: 4, max: 12, keep: 2, vol: 3, days: 8, rest: 6, dawn: 6, dusk: 20, long: 13, fall: 0.3, die: 0.2, cap: 3000 });

export const ostAt = (s) => (s.w && s.w.ost) || null;
export function ostW(s) { const W = worldOf(s); return W.ost || (W.ost = { n: 1, L: [], gt: {}, oc: {}, cp: [], rs: {}, pt: {} }); }
export const ostsOf = (s) => (s.w && s.w.ost && s.w.ost.L) || [];
export const ostById = (s, id) => ostsOf(s).find((o) => o.id === id) || null;
export const ostOf = (s, i) => { const e = s.ext[i]; return e && e.ost !== undefined ? ostById(s, e.ost) : null; };
export const nowMin = (s) => s.day * 1440 + s.minute;

// La bannière d'un être : le bourg pour lequel il porte les armes en ce moment, ou -1 (ext.wr : il est mort sous elle). Ceux qui suivent le héros se battent sous la sienne.
export function bannerOf(s, i) {
  const e = s.ext[i]; if (!e) return -1; if (e.wr !== undefined) return living(s, i) ? -1 : e.wr; let o = e.ost; if (o === undefined && (e.follow || e.tamed) && s.playerIdx >= 0 && s.ext[s.playerIdx]) o = s.ext[s.playerIdx].ost;
  const q = o === undefined ? null : ostById(s, o); return q ? q.t : -1;
}
export const versus = (s, a, b) => { if (a === b) return -1; for (const w of warsOf(s)) { const k = sideOf(w, a) * sideOf(w, b); if (k) return -k; } return 0; }; // 1 ennemis, -1 du même camp, 0 rien entre eux
export const banners = (s, a, b) => { const x = bannerOf(s, a); if (x < 0) return 0; const y = bannerOf(s, b); return y < 0 ? 0 : versus(s, x, y); };

// Peut-il se battre, là, maintenant ? (tombé, rendu, en fuite ou aux fers : non)
export function able(s, i) { if (!living(s, i)) return false; const n = getNpc(s, i, N), e = s.ext[i]; return !(n.bitFlags & OUT) && !(e.ko > s.tick) && !(e.calm > s.tick) && !e.bd && n.hp > n.maxHp * OST.fall; }
export const menOf = (s, o) => o.m.filter((i) => able(s, i));
export const heroIn = (s, o) => { const h = s.playerIdx; return h >= 0 && !!s.ext[h] && s.ext[h].ost === o.id && living(s, h); };
export const powerOf = (s, o) => menOf(s, o).reduce((a, i) => a + Math.max(4, mightOf(s, i)), 0) * (0.6 + o.mo / 250);
const best = (s, L) => L.reduce((b, i) => { const v = mightOf(s, i); return v > b[0] ? [v, i] : b; }, [-1, -1])[1];
export function chiefIn(s, o) { if (!living(s, o.c) || !s.ext[o.c] || s.ext[o.c].ost !== o.id) { o.c = best(s, menOf(s, o)); delete o.lt; } return o.c; }
export const chiefFr = (s, o) => (o.c >= 0 && s.ext[o.c] ? personOf(s, o.c).first : 'le chef');

// Un homme peut-il quitter son bourg pour l'ost ? Ni maire, ni prince, ni otage, ni sous les ordres d'un autre.
export function fitFor(s, i) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || heroKin(s, i) || e.ost !== undefined || e.follow || e.hos || e.spy || e.peer || e.bd || e.plot || e.jl !== undefined || e.site !== undefined || e.cart !== undefined || e.go || e.lg || e.dn || e.tote || /^(mayor|king|consort|prince)$/.test(e.job || '')) return false;
  return (n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON | FL.BEAST | FL.PLAYER | FL.EMPLOYEE | FL.COMBAT)) === FL.ALIVE && (n.ageLife & 7) >= 3 && (n.ageLife & 7) < 6 && n.hp > n.maxHp * 0.5;
}

// L'ost prend un homme en main (il laisse sa journée, descend du rempart, sort de chez lui ; dans le rang, on ne se sauve pas devant un loup), ou le lui rend.
export function grip(s, i) {
  const e = s.ext[i], f = s.react && s.react[i]; if (f && /^(shelter|hide|mourn)$/.test(f.act)) delete s.react[i]; if (e.cart === 0 && e.go) return true; if (upOf(s, i) !== undefined) goDown(s, i); const n = getNpc(s, i, N), r = s.rt && s.rt[i];
  if (n.gridX < -1024) { if (farStep.rise) farStep.rise(s, i, n); } else if (levelOf(n.gridX) !== null || (r && r.in)) { const q = roomAt(n.gridX, n.gridY), c = (q && q.out) || [realX(n.gridX), n.gridY]; setNpc(s, i, { gridX: c[0], gridY: c[1] }); }
  if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: getNpc(s, i, N).bitFlags & ~FL.ASLEEP }); delete e.on; e.cart = 0; e.go = 1; if (s.rt) s.rt[i] = null; return true;
}
export function loose(s, i) { const e = s.ext[i]; if (!e) return; if (e.cart === 0) delete e.cart; if (!e.bd) delete e.go; if (e.osh !== undefined) { if (e.osh) e.home = e.osh; else delete e.home; delete e.osh; } if (s.rt) s.rt[i] = null; }
const dress = (s, i) => { const n = getNpc(s, i, N); if (living(s, i) && inView(s, n.gridX, n.gridY)) s.events.push({ t: 'equip', idx: i, slot: 'body', tick: s.tick }); }; // il passe la cotte aux couleurs du bourg, ou l'ôte
export function join(s, o, i) { s.ext[i].ost = o.id; if (!o.m.includes(i)) o.m.push(i); dress(s, i); return i; }
export function leave(s, o, i) { o.m = o.m.filter((j) => j !== i); const e = s.ext[i]; if (e && e.ost === o.id) { delete e.ost; if (!living(s, i)) e.wr = o.t; if (i !== s.playerIdx) { loose(s, i); dress(s, i); } } }

// Un ost se lève au bourg t. o : { to, q, m, f }. Rend l'ost.
export function raiseOst(s, t, p) {
  const O = ostW(s), T = SETTLEMENTS[t], o = { id: O.n++, t, to: p.to, q: p.q | 0, ph: p.q === 2 ? PH.wall : PH.muster, m: [], c: -1, n: p.m.length, sx: Math.round(T.x), sy: Math.round(T.y) + 1, gx: 0, gy: 0, k: 0, f: p.f || 0, mo: p.mo ?? 70, d: s.day, h: -1 };
  O.L.push(o); for (const i of p.m) join(s, o, i); chiefIn(s, o); return o;
}
// L'ost se défait : chacun rentre dans sa vie. L'argent du butin est resté dans la bourse du chef (occupy.js le partage avant).
export function disband(s, o) { for (const i of [...o.m]) leave(s, o, i); const O = ostW(s), h = s.playerIdx; if (h >= 0 && s.ext[h] && (s.ext[h].ost === o.id || (O.hr && O.hr.o === o.id))) { delete s.ext[h].ost; s.events.push({ t: 'ost', k: 'free', town: o.t, tick: s.tick }); } O.L = O.L.filter((x) => x !== o); if (o.q !== 2) O.rs[o.t] = s.day; }
// Le compte des guerres : ce que cette journée d'armes a fait gagner à `win` contre `lose` (war_day.warsDay.fight le lit au matin).
export function score(s, win, lose, pts) { const w = warsOf(s).find((x) => sideOf(x, win) * sideOf(x, lose) < 0); if (!w) return 0; const P = ostW(s).pt, k = w[0] + '>' + w[1]; P[k] = Math.max(-100, Math.min(100, (P[k] || 0) + pts * sideOf(w, win))); return pts; }
export const scored = (s, w) => { const O = ostAt(s), k = w[0] + '>' + w[1], v = (O && O.pt[k]) || 0; if (O) delete O.pt[k]; return v; };

export const settled = (s) => { const O = ostAt(s); if (O) for (const k in O.pt) if (!warsOf(s).some((w) => w[0] + '>' + w[1] === k)) delete O.pt[k]; }; // la paix efface le compte des armes

// Au chargement : aucun homme ne reste figé pour un ost qui n'existe plus.
export function installOsts(s) {
  foes.war = banners; const O = ostAt(s); if (O) for (const k of ['gt', 'oc', 'rs', 'pt']) O[k] = O[k] || {};
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.ost !== undefined && !ostById(s, e.ost)) { delete e.ost; if (i !== s.playerIdx) loose(s, i); } }
}
// Contrôle (sim_check.worldCheck) : '' ou le premier défaut.
export function ostCheck(s) {
  const O = ostAt(s); if (!O) return ''; const seen = new Set(), ok = (id) => SETTLEMENTS[id] && SETTLEMENTS[id].r > 0;
  for (const o of O.L) { if (!ok(o.t) || !ok(o.to) || !(o.ph >= 0 && o.ph <= 5) || !(o.f >= 0) || !(o.mo >= 0 && o.mo <= 100) || !Number.isFinite(o.k + o.sx + o.gx)) return 'ost mal formé : ' + JSON.stringify(o); for (const i of o.m) { if (seen.has(i)) return `l'homme ${i} sert deux osts`; seen.add(i); if (!s.ext[i] || s.ext[i].ost !== o.id) return `l'homme ${i} n'est plus de l'ost ${o.id}`; } }
  for (const f of ostCheck.more) { const r = f(s, O); if (r) return r; } const w = JSON.stringify(O).length; return w > OST.cap ? 'osts trop lourds : ' + w : '';
}
ostCheck.more = [];
