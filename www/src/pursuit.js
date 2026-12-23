// www/src/pursuit.js — Qui te donne la chasse, héros ou PNJ (pur, 0 DOM/Three/aléa). Un vainqueur qui refuse une reddition, ou qui laisse
// filer le vaincu pour le plaisir de la chasse (surrender.js), se lance à ses trousses après un peu d'avance. Contre le héros : threat.js
// le mène (traque ouverte, laisse plus longue, il contourne les obstacles) jusqu'au contact, ou jusqu'à ce qu'il perde la trace ou se
// lasse. Entre PNJ : npc_react.js reprend l'engagement, le fuyard court à l'abri. État transitoire, jamais sauvegardé :
// s.prs = { chasseur: { t: proie, at: pas du départ, u: pas où il se lasse, on } } ; s.prn = { 'chasseur>proie': chasses déjà lancées }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { inParty } from './relations.js';
import { pathTo, occupantAt } from './collide.js';

const FL = MATH_CAPS.FLAGS, N = {}, Q = {}, A = {}, Z = {};
// pas de simulation (10 par seconde) : avance laissée à qui on laisse filer, à qui a fui sans qu'on veuille l'épargner ; durée d'une chasse ;
// cases : laisse en plus contre le héros, entre PNJ ; répit après une chasse abandonnée ; chasses au plus contre la même proie ; à trois au plus ; course du fuyard
export const PURSUE = Object.freeze({ lead: 120, flee: 30, last: 600, leash: 9, npc: 24, tired: 900, again: 3, pack: 3, path: 12, run: 12 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const able = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.FLEE)) === FL.ALIVE;

// by partira à la chasse de t dans lead pas. Rend false s'il l'a déjà assez couru.
export function hunt(s, by, t, lead) {
  if (!s.prn || s.prnD !== s.day) { s.prn = {}; s.prnD = s.day; } // le compte repart chaque jour
  const k = by + '>' + t, C = s.prn; if ((C[k] | 0) >= PURSUE.again) return false;
  C[k] = (C[k] | 0) + 1; (s.prs || (s.prs = {}))[by] = { t, at: s.tick + lead, u: s.tick + lead + PURSUE.last, on: 0 };
  return true;
}
hunt.count = (s, by, t) => (s.prn && s.prnD === s.day && s.prn[by + '>' + t]) | 0; // combien de fois il l'a déjà couru
hunt.off = (s, by) => { if (s.prs) delete s.prs[by]; };
hunt.on = (s, t) => { let k = 0; for (const i in s.prs || {}) if (s.prs[i].t === t) k++; return k; }; // combien en ont après t

// Où court i, chassé par by : chez lui s'il est assez loin et pas du côté du chasseur, sinon droit devant, ou de biais. {} : dos au mur.
const TURN = [[1, 0], [0.7, 0.7], [0.7, -0.7], [0, 1], [0, -1]];
hunt.away = (s, i, by) => {
  const n = getNpc(s, i, A), q = getNpc(s, by, Z), r = s.rt && s.rt[i], h = r && { gridX: r.hx, gridY: r.hy }; if (r) r.act = ''; // la routine refait son chemin
  if (h && cheb(h, n) >= PURSUE.run / 2 && cheb(h, n) < cheb(h, q)) return { x: r.hx, y: r.hy };
  let dx = n.gridX - q.gridX, dy = n.gridY - q.gridY; const L = Math.hypot(dx, dy) || 1; if (!dx && !dy) dx = 1; dx /= L; dy /= L;
  for (const [a, b] of TURN) { const x = n.gridX + Math.round((dx * a - dy * b) * PURSUE.run), y = n.gridY + Math.round((dy * a + dx * b) * PURSUE.run); if (!(s.blocked && s.blocked(x, y))) return { x, y }; }
  return {};
};

function drop(s, i, e, th, out, k) { // il a perdu la trace, ou il se lasse : il rentre chez lui
  hunt.off(s, i); if (e) e.calm = Math.max(e.calm | 0, s.tick + PURSUE.tired); if (th[i]) delete th[i]; out.push({ k, idx: i });
}

// Ceux qui courent le héros (threat.stepThreats, 4 Hz) : l'avance passée, ils entrent en traque ouverte. Rend leur nombre.
export function pursuers(s, p, th, out) {
  let k = 0;
  for (const key in s.prs || {}) {
    const i = +key, o = s.prs[key]; if (o.t !== s.playerIdx || s.tick < o.at) continue;
    const n = getNpc(s, i, N), e = s.ext[i];
    if (!able(n) || inParty(s, i)) { hunt.off(s, i); continue; }
    if (!o.on) {
      const d = cheb(n, p); if (d > PURSUE.npc) { hunt.off(s, i); continue; }
      o.on = 1; if (e) e.calm = 0; if (s.thm) delete s.thm[i];
      th[i] = { st: 3, sus: 1, t: 0, see: 1, m: '', w: 1, d0: d, x: n.gridX, y: n.gridY, pu: PURSUE.leash }; // 3 : ST.CHASE (threat.js)
      out.push({ k: 'hunt', idx: i }); s.events.push({ t: 'hunt', idx: i, d: s.playerIdx, tick: s.tick });
    } else if (!th[i] || !th[i].pu) { drop(s, i, e, th, out, 'lost'); continue; }
    else if (s.tick > o.u) { drop(s, i, e, th, out, 'tired'); continue; }
    k++;
  }
  return k;
}

// Un pas du chasseur que le chemin tout droit n'avance plus : il contourne (chemin gardé d'un pas à l'autre). Rend la case, ou null.
pursuers.round = function (s, i, n, t, p) {
  let L = t.way; if (!L || !L.length || cheb({ gridX: L[0][0], gridY: L[0][1] }, n) > 1) L = t.way = pathTo(s, n.gridX, n.gridY, p.gridX, p.gridY, PURSUE.path, i);
  const c = L.shift(); return c && !(s.blocked && s.blocked(c[0], c[1], i)) && occupantAt(s, c[0], c[1], i) < 0 ? c : (t.way = null);
};

// Entre PNJ (npc_react.stepReactions, chaque seconde) : l'avance passée, le chasseur reprend l'engagement sur sa proie.
export function packOff(s, R, until = s.tick + PURSUE.last) {
  let k = 0;
  for (const key in s.prs || {}) {
    const i = +key, o = s.prs[key]; if (o.t === s.playerIdx || s.tick < o.at) continue; hunt.off(s, i);
    const n = getNpc(s, i, N), q = getNpc(s, o.t, Q); if (!able(n) || inParty(s, i) || (n.bitFlags | q.bitFlags) & FL.COMBAT || !(q.bitFlags & FL.ALIVE) || cheb(n, q) > PURSUE.npc) continue;
    if (s.ext[i]) s.ext[i].calm = 0;
    R[i] = { act: 'engage', tg: o.t, t: until, hunt: 1 }; if (!inParty(s, o.t) && !(q.bitFlags & FL.BEAST)) R[o.t] = { act: 'shelter', t: until, ...hunt.away(s, o.t, i) }; // il détale
    s.events.push({ t: 'hunt', idx: i, d: o.t, tick: s.tick }); k++;
  }
  return k;
}
