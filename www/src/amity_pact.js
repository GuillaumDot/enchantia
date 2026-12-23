// www/src/amity_pact.js — Ce que deux bourgs se jurent, et ce qu'ils se refusent (pur, 0 DOM/Three/aléa). Trois pactes : commerce
// (plus d'octroi entre eux, les rouliers chargent d'abord pour l'allié), entraide (le même, et l'on nourrit d'abord l'allié qui a
// faim), trêve (jurée ou imposée par le roi : plus de portes fermées tant qu'elle dure). Les portes fermées : un maire brouillé
// interdit son marché aux charrettes de l'autre bourg. La charte du roi : un bourg franc d'octroi partout, dîme allégée ou droit
// payé au trésor. Chaque acte est une nouvelle qui voyage (tidings) et un événement ; l'entente (amity.js) en garde la trace.
import { birth } from './tidings.js';
import { post, give } from './tid_carry.js';
import { WHY, tiesOf, warm, pairOf, pactOf, banned, charterOf } from './amity.js';

export const PACT = Object.freeze({ trade: 1, aid: 2, truce: 3, days: [0, 14, 16, 10], warm: [0, 4, 6, 4], max: 12, ban: -8, lift: 3, charter: 12 }); // durées en jours, chaleur d'une signature, pactes en cours au plus, coup de froid des portes fermées
export const PACT_FR = Object.freeze(['', 'pacte de commerce', 'pacte d\'entraide', 'trêve']);

// a et b signent (genre PACT.trade | aid | truce) pour `days` jours ; au lieu `at` (là où l'on signe : il le sait aussitôt). Les
// portes fermées entre eux tombent. Un pacte plus fort remplace le plus faible ; le même se prolonge. Rend le pacte.
export function sign(s, a, b, kind, o = {}) {
  if (a === b) return null; const D = tiesOf(s), x = Math.min(a, b), y = Math.max(a, b), end = s.day + (o.days || PACT.days[kind]), old = pactOf(s, a, b);
  if (old && old[2] !== 3 && kind === 3) return old; // une trêve n'efface pas un vrai pacte, ni le commerce l'entraide
  if (old && old[2] === 2 && kind === 1) { old[3] = Math.max(old[3], end); return old; }
  if (old) D.p.splice(D.p.indexOf(old), 1); else if (D.p.length >= PACT.max) D.p.shift();
  const p = [x, y, kind, end]; D.p.push(p); lift(s, a, b, 'pact');
  warm(s, a, b, PACT.warm[kind], o.why || WHY.pact);
  const at = o.at ?? y, again = !!old && old[2] === kind, t = again || o.why === WHY.ruled ? null : birth(s, 'pact', { at, lv: 0, a: [x, y, kind, o.by | 0], u: `pc:${x}:${y}:${kind}:${s.day}` }); // renouvelé : on n'en parle plus ; imposé par le roi : c'est sa chronique qui voyage ('peace')
  if (t) post(s, t.i, at, at === x ? y : x); // la lettre part chez l'autre signataire
  s.events.push({ t: 'pact', k: again ? 'renew' : 'sign', a: x, b: y, kind, town: at, tick: s.tick });
  if (t && o.carry >= 0) give(s, o.carry, t.i); // l'émissaire la rapporte chez lui (tid_carry.js)
  return p;
}
// Le maire de a ferme son marché aux charrettes de b. Refusé sous une trêve ou si c'est déjà fait. Un pacte de commerce ou d'entraide est rompu.
export function shut(s, a, b) {
  if (a === b || banned(s, a, b)) return false; const D = tiesOf(s), p = pactOf(s, a, b);
  if (p && p[2] === 3) return false; if (p) { D.p.splice(D.p.indexOf(p), 1); s.events.push({ t: 'pact', k: 'broken', a: p[0], b: p[1], kind: p[2], town: a, tick: s.tick }); }
  const why = D.y[pairOf(a, b)]; D.x.push([a, b, s.day]); warm(s, a, b, PACT.ban, WHY.ban); if (why) D.y[pairOf(a, b)] = why; // on se souvient de ce qui a mené là
  const t = birth(s, 'ban', { at: a, lv: 2, a: [a, b, 0], u: `bn:${a}:${b}:${s.day}` }); post(s, t.i, a, b);
  s.events.push({ t: 'ban', k: 'shut', a, b, town: a, tick: s.tick });
  return true;
}
// Les portes se rouvrent entre a et b (why : 'pact', 'king', 'mayor'). Rend le nombre de portes rouvertes.
export function lift(s, a, b, why = 'mayor') {
  const D = tiesOf(s); let n = 0;
  for (let i = D.x.length - 1; i >= 0; i--) {
    const x = D.x[i]; if (!((x[0] === a && x[1] === b) || (x[0] === b && x[1] === a))) continue;
    D.x.splice(i, 1); n++;
    if (why !== 'pact') { const t = birth(s, 'ban', { at: x[0], lv: 0, a: [x[0], x[1], 1], u: `bo:${x[0]}:${x[1]}:${s.day}` }); post(s, t.i, x[0], x[1]); if (why === 'mayor') warm(s, a, b, PACT.lift, WHY.peace); }
    s.events.push({ t: 'ban', k: 'open', a: x[0], b: x[1], town: x[0], why, tick: s.tick });
  }
  return n;
}
// Le roi accorde une charte au bourg id (genre 1 franchise : dîme de moitié ; 2 marché : droit payé au trésor), une seule à la fois.
export function grant(s, id, kind, days = PACT.charter) {
  const D = tiesOf(s); if (charterOf(s, D.c ? D.c[0] : -1)) return null;
  D.c = [id, s.day + days, kind]; s.events.push({ t: 'charter', k: 'grant', town: id, kind, tick: s.tick });
  return D.c;
}
// La part de dîme que doit le bourg (crown.levyTithe.rate) : moitié sous charte de franchise.
export const titheRate = (s, id) => { const c = charterOf(s, id); return c && c[2] === 1 ? 0.5 : 1; };

// Chaque jour : les pactes arrivés à terme s'éteignent (événement { t: 'pact', k: 'end' }), la charte aussi. Rend le nombre éteint.
export function pactsDay(s) {
  const D = tiesOf(s); let n = 0;
  for (let i = D.p.length - 1; i >= 0; i--) { const p = D.p[i]; if (p[3] >= s.day) continue; D.p.splice(i, 1); n++; s.events.push({ t: 'pact', k: 'end', a: p[0], b: p[1], kind: p[2], town: p[0], tick: s.tick }); }
  if (D.c && D.c[1] < s.day) { s.events.push({ t: 'charter', k: 'end', town: D.c[0], kind: D.c[2], tick: s.tick }); delete D.c; n++; }
  return n;
}
