// www/src/grip_act.js — Le bouton Action (pur, 0 DOM/Three/aléa) : ce que la main fait de ce qui est devant le héros. Un appui lance :
// se servir de l'objet d'abord (s'asseoir, dormir, regarder dedans, prendre, se réchauffer : obj_use.js ; assis, se lever), sinon soulever ce qu'il peut porter (tote.js), saisir ce qui est trop lourd pour le pousser ou le tirer en marchant (movables.grab), grimper
// ce qui se grimpe (climb_use.js). Deux appuis finissent : poser, lâcher, descendre ou lâcher prise. ui_grip.js dessine le bouton.
// face = [dx, dy] : là où il regarde (le cap de son corps, rendu par l'écran) ; sans lui, l'objet le plus proche et la paroi poussée.
import { getNpc } from './state.js';
import { objInfo, forceWord, forceOf } from './heft.js';
import { objAt, objById, kgOf, crew, grab, grabbed } from './movables.js';
import { canHaul } from './haul.js';
import { toteOf, canLift, liftObj, putDown, TOTE_FR } from './tote.js';
import { aloft } from './climb.js';
import { siteAt } from './climb_site.js';
import { findClimbAction, useClimb } from './climb_use.js';
import { wieldOf, setWield } from './wield.js';
import { stuckText, useHeft } from './interact_heft.js';
import { usesOf, useObj, seatOf, standUp } from './obj_use.js'; import { findWellAction, useWell } from './well_use.js';
import { roomAt } from './interiors.js';

const N = {}, P = {};
const near8 = (p, face) => { // cases voisines, celle qu'il regarde d'abord
  const L = []; if (face && (face[0] || face[1])) L.push([Math.sign(face[0]), Math.sign(face[1])]);
  for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (!L.length || d[0] !== L[0][0] || d[1] !== L[0][1]) L.push(d);
  L.push([0, 0]); return L.map(([dx, dy]) => [p.gridX + dx, p.gridY + dy]); // sa propre case : une lanterne à ses pieds
};
function wall(s, p, face) { // la paroi devant lui, vue par climb_use comme s'il poussait contre elle (s.bump rendu tel quel)
  if (!face || !(face[0] || face[1])) return null;
  const fx = Math.sign(face[0]), fy = Math.sign(face[1]), there = (a, b) => { const o = siteAt(s, a, b, p.gridX, p.gridY); return !!o && siteAt.solo(o); };
  let x = p.gridX + fx, y = p.gridY + fy; if (!s.blocked) return null;
  if (!s.blocked(x, y) && !there(x, y)) { if (!there(p.gridX, p.gridY)) return null; x = p.gridX; y = p.gridY; } // le tronc qu'il longe, sur sa propre case ; à côté : ce qui se dresse là même si l'on y passe
  const b0 = s.bump; s.bump = { x, y, face: [fx, fy], fx: p.gridX, fy: p.gridY, t: s.tick, t0: s.tick };
  try { return findClimbAction(s, p); } finally { s.bump = b0; }
}

// L'action qui est à faire : { verb, label, end, id?, x, y, it? } ou null. end vrai : une action dure (deux appuis la finissent).
// verb : put (poser) | drop (lâcher) | down (descendre, lâcher prise, se poser) | up (se lever) | use (it.use : obj_use) | well (it.it : well_use) | lift | grab | climb | no (why).
export function findGrip(s, face) {
  const hero = s.playerIdx; if (hero < 0) return null;
  const p = getNpc(s, hero, P), a = toteOf(s, hero);
  if (a) return { verb: 'put', label: 'Poser', end: true, id: a.id, x: p.gridX, y: p.gridY, k: a.k };
  const g = grabbed(s, hero); if (g) return { verb: 'drop', label: 'Lâcher', end: true, id: g.id, x: g.x, y: g.y, k: g.k };
  if (aloft(s, hero)) { const c = findClimbAction(s, p); return c ? { verb: 'down', label: c.label, end: true, x: c.x, y: c.y, it: c } : null; }
  const on = seatOf(s, hero); if (on) return { verb: 'up', label: 'Se lever', end: false, id: on[0], x: p.gridX, y: p.gridY };
  if (s.combat) return null;
  const rm = roomAt(p.gridX, p.gridY); if (rm && rm.lv) return null; // d'un étage ou d'une cave, on n'empoigne rien de la rue
  let first = null, use = null; const fx = face ? p.gridX + Math.sign(face[0]) : NaN, fy = face ? p.gridY + Math.sign(face[1]) : NaN;
  const wa = findWellAction(s, p), well = wa && { verb: 'well', label: wa.menu[0].label, end: false, x: wa.x, y: wa.y, it: wa }; if (well && wa.x === fx && wa.y === fy) return well; // le puits qu'il regarde : boire d'abord (well_use.js)
  for (const [x, y] of near8(p, face)) {
    const o = objAt(s, x, y); if (!o || objInfo(o.k).fixed) continue;
    const U = usesOf(s, hero, o); if (U.length) { const u = { verb: 'use', use: U[0].k, label: U[0].label, end: false, id: o.id, x, y, k: o.k }; if (x === fx && y === fy) return u; if (!use) use = u; continue; } // se servir avant de bouger
    const c = canLift(s, hero, o), it = c.ok ? { verb: 'lift', label: 'Soulever', end: false, id: o.id, x, y, k: o.k, kg: c.kg } : { verb: 'grab', label: 'Saisir', end: false, id: o.id, x, y, k: o.k, kg: c.kg, why: c.why };
    if (x === fx && y === fy && !use) return it; // ce qu'il a devant lui
    if (!first) first = it;
  }
  if (use) return use;
  if (well) return well; // à côté, sans rien d'autre à servir : le puits
  const w = wall(s, p, face) || (s.bump && findClimbAction(s, p));
  if (w && w.kind === 'climb' && w.sub !== 'no') return { verb: 'climb', label: w.label, end: false, x: w.x, y: w.y, it: w };
  return first || (w && w.kind === 'climb' ? { verb: 'no', label: w.label, end: false, x: w.x, y: w.y, why: w.why, it: w } : null);
}

// Un appui : lance l'action trouvée (it = findGrip). Retourne { ok, text } (text : phrase du bandeau, '' si le geste parle de lui-même).
export function useGrip(s, it, face) {
  const hero = s.playerIdx; if (!it || it.end) return { ok: false, text: '' };
  if (it.verb === 'climb' || it.verb === 'no') return useClimb(s, it.it);
  if (it.verb === 'up') return { ok: standUp(s, hero), text: '' };
  if (it.verb === 'well') return useWell(s, hero, it.it, it.it.menu[0].k);
  const o = objById(s, it.id), p = getNpc(s, hero, N); if (!o) return { ok: false, text: TOTE_FR.none };
  if (it.verb === 'use') return useObj(s, hero, o, it.use); // { ok, text, box?, win?, clip?, sleep? } : ui_grip les montre (use_fx.js)
  if (it.verb === 'lift') {
    if (wieldOf(s, hero)) setWield(s, hero, 0); // deux mains pour porter : la lame retourne au fourreau
    const c = liftObj(s, hero, o); return { ok: c.ok, text: useHeft.liftText(c, objInfo(o.k).le) };
  }
  const who = crew(s, hero, o), e = canHaul(s, who, o);
  if (!e.ok) return { ok: false, text: stuckText({ why: 'heavy', kg: kgOf(s, o), need: e.need, have: e.have }, who.length) };
  if (Math.max(Math.abs(o.x - p.gridX), Math.abs(o.y - p.gridY)) > 1) return { ok: false, text: TOTE_FR.far };
  grab(s, hero, o);
  const lift = it.why === 'heavy' ? ` Trop lourd à porter (${Math.round(it.kg)} kg) :` : '';
  return { ok: true, text: `Tu saisis ${objInfo(o.k).le}.${lift} avance contre, tu pousses ; recule, ça suit.${who.length > 1 ? '' : ' (' + forceWord(forceOf(s, hero)).toLowerCase() + ')'}` };
}

// Deux appuis : finit l'action en cours (poser devant soi, lâcher, descendre ou lâcher prise). { ok, text }.
export function endGrip(s, face) {
  const hero = s.playerIdx, it = findGrip(s, face); if (!it || !it.end) return { ok: false, text: '' };
  if (it.verb === 'put') { const r = putDown(s, hero, face); return { ok: r.ok, text: r.ok ? (r.home ? 'Remis à sa place.' : '') : TOTE_FR[r.why] || '' }; }
  if (it.verb === 'drop') { grab(s, hero, null); return { ok: true, text: '' }; }
  return useClimb(s, it.it);
}
