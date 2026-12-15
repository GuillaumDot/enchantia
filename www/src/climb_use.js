// www/src/climb_use.js — La grimpe au bout du pouce (pur, headless). Le joueur pousse le stick contre une paroi : pushAt le note ;
// tant que la poussée dure, le bouton contextuel propose « Grimper » (« Enjamber » pour ce qui arrive à la taille, « Envol » devant
// la pierre lisse si le héros vole). En l'air, le même bouton rend la main : « Descendre », « Lâcher prise », « Se poser » ; et le
// stick commande : vers la paroi on monte, à l'opposé on redescend, du haut on franchit dans le sens poussé (steerClimb).
import { getNpc } from './state.js';
import { CLIMB } from './climb_site.js';
import { aloft, climbPlan, startClimb, climbDown, climbUp, climbOver, letGo } from './climb.js';
import { flightPlan, takeOff, land } from './flight.js';

const P = {};
export const CLIMB_FR = Object.freeze({ sheer: 'La pierre de taille n\'offre aucune prise. Il faudrait voler.', load: 'Trop chargé pour grimper : pose du poids.', body: 'Il te faut tes deux bras pour grimper.',
  busy: 'Pas maintenant.', beast: '', weight: 'Ça pliera sous ton poids.', short: 'C\'est plus haut que ton souffle.', over: 'Rien où redescendre par là.', feather: 'Il te faut une plume pour t\'envoler.' });
export const PUSH_TICKS = 8; // la poussée contre la paroi compte encore 0,8 s après

export function pushAt(s, x, y) { s.bump = { x, y, t: s.tick }; }

// Action du bouton contextuel : en l'air d'abord ; sinon la paroi contre laquelle le héros pousse. null : rien à proposer.
export function findClimbAction(s, p = getNpc(s, s.playerIdx, P)) {
  const hero = s.playerIdx, c = aloft(s, hero);
  if (c) return c.ph === 'fly' ? (c.land ? null : { kind: 'climb', sub: 'land', label: 'Se poser', dist: 0 }) : { kind: 'climb', sub: c.ph === 'top' ? 'down' : 'drop', label: c.ph === 'top' ? 'Descendre' : 'Lâcher prise', dist: 0 };
  const b = s.bump; if (!b || s.tick - b.t > PUSH_TICKS || Math.max(Math.abs(b.x - p.gridX), Math.abs(b.y - p.gridY)) !== 1) return null;
  const pl = climbPlan(s, hero, b.x, b.y, p), base = { kind: 'climb', x: b.x, y: b.y, dx: b.x - p.gridX, dy: b.y - p.gridY, dist: 1 };
  if (!pl || pl.site.sheer || !pl.ok) {
    const f = (!pl || pl.site.sheer) && s.blocked(b.x, b.y) ? flightPlan(s, hero, p) : null;
    if (f && (f.ok || f.why === 'feather')) return Object.assign(base, { sub: f.ok ? 'fly' : 'no', label: 'Envol', why: f.why });
    return pl ? Object.assign(base, { sub: 'no', label: 'Grimper', why: pl.site.sheer ? 'sheer' : pl.why }) : null;
  }
  const o = pl.site, low = o.top <= CLIMB.low, risk = pl.brk ? 'weight' : pl.short ? 'short' : '';
  return Object.assign(base, { sub: 'up', label: low ? 'Enjamber' : risk ? 'Grimper (risqué)' : 'Grimper', risk, low, hold: o.hold, fr: o.fr });
}

// Exécute l'action : { ok, text } (text = phrase à afficher, '' si le geste parle de lui-même).
export function useClimb(s, it) {
  const hero = s.playerIdx;
  if (it.sub === 'up') { const c = startClimb(s, hero, it.x, it.y, it.low || !it.hold ? [it.dx, it.dy] : null); return { ok: !!c, text: c ? CLIMB_FR[it.risk] || '' : CLIMB_FR.busy }; }
  if (it.sub === 'fly') return { ok: !!takeOff(s, hero), text: '' };
  if (it.sub === 'land') return { ok: land(s, hero), text: '' };
  if (it.sub === 'down') return { ok: climbDown(s, hero), text: '' };
  if (it.sub === 'drop') return { ok: letGo(s, hero) >= 0, text: '' };
  return { ok: false, text: CLIMB_FR[it.why] || CLIMB_FR.busy };
}

// Le stick en l'air (dx, dy : pas de grille). Retourne ce qui s'est passé : 'up', 'down', 'over', 'no' (rien par là) ou ''.
export function steerClimb(s, dx, dy) {
  const hero = s.playerIdx, c = aloft(s, hero); if (!c || c.ph === 'fly' || (!dx && !dy)) return '';
  const dot = dx * (c.x - c.x0) + dy * (c.y - c.y0);
  if (c.ph === 'up') return dot < 0 && climbDown(s, hero) ? 'down' : '';
  if (c.ph === 'down') return dot > 0 && climbUp(s, hero) ? 'up' : '';
  if (dot < 0) return climbDown(s, hero) ? 'down' : '';
  return climbOver(s, hero, dx, dy) ? 'over' : 'no';
}
