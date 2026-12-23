// www/src/climb_use.js — La grimpe au bout du pouce (pur, headless). Le joueur pousse le stick contre une paroi : pushAt le note ;
// tant que la poussée dure, le bouton contextuel propose « Grimper » (« Enjamber » pour ce qui arrive à la taille, « Envol » devant
// la pierre lisse si le héros vole). En l'air, le même bouton rend la main : « Descendre », « Lâcher prise », « Se poser » ; et le
// stick commande : vers la paroi on monte, à l'opposé on redescend, du haut on franchit dans le sens poussé (steerClimb).
import { vaultPlan, vaultGo } from './vault.js';
import { getNpc } from './state.js';
import { CLIMB } from './climb_site.js';
import { aloft, climbPlan, startClimb, climbDown, climbUp, climbOver, letGo } from './climb.js';
import { flightPlan, takeOff, land } from './flight.js';
import { sideOf, startSide } from './climb_side.js';
import { boostBy, boostPlan, boostStart } from './climb_boost.js';

const P = {};
export const CLIMB_FR = Object.freeze({ sheer: 'Aucune prise où poser la main. Il faudrait voler.', skill: 'Ces prises demandent plus de métier que tu n\'en as.', load: 'Trop chargé pour grimper : pose du poids.', body: 'Il te faut tes deux bras pour grimper.',
  busy: 'Pas maintenant.', boost: 'On te fait la courte échelle.', beast: '', weight: 'Ça pliera sous ton poids.', short: 'C\'est plus haut que ton souffle.', over: 'Rien où redescendre par là.', edge: 'Plus de prise de ce côté.', feather: 'Il te faut une plume pour t\'envoler.' });
export const PUSH_TICKS = 25; // la poussée contre la paroi compte encore 2,5 s
export const AUTO_TICKS = 4; // poussée tenue 0,4 s contre ce qui arrive à la taille, ou contre un rocher : on y monte sans bouton

// Le héros, en (fx, fy), pousse contre la case (x, y). Retourne depuis combien de pas il pousse sans relâche.
export function pushAt(s, x, y, fx, fy) {
  const b = s.bump; if (b && b.x === x && b.y === y && b.fx === fx && b.fy === fy && s.tick - b.t <= 3) { b.t = s.tick; return s.tick - b.t0; }
  s.bump = { x, y, fx, fy, t: s.tick, t0: s.tick }; return 0;
}

// Action du bouton contextuel : en l'air d'abord ; sinon la paroi contre laquelle le héros pousse. null : rien à proposer.
export function findClimbAction(s, p = getNpc(s, s.playerIdx, P)) {
  const hero = s.playerIdx, c = aloft(s, hero);
  if (c) return c.ph === 'fly' ? (c.land ? null : { kind: 'climb', sub: 'land', label: 'Se poser', x: p.gridX, y: p.gridY, dist: 0 }) : { kind: 'climb', sub: c.ph === 'top' ? 'down' : 'drop', label: c.ph === 'top' ? 'Descendre' : 'Lâcher prise', x: c.x, y: c.y, dist: 0 };
  const b = s.bump; if (!b || s.tick - b.t > PUSH_TICKS || b.fx !== p.gridX || b.fy !== p.gridY) return null;
  let x = b.x, y = b.y; const dx = x - p.gridX, dy = y - p.gridY;
  if (dx && dy && s.blocked(x, y)) { if (s.blocked(p.gridX + dx, p.gridY)) y = p.gridY; else if (s.blocked(p.gridX, p.gridY + dy)) x = p.gridX; } // en biais contre un coin : la paroi droit devant
  const pl = climbPlan(s, hero, x, y, p, b.face), F = pl ? pl.foot : [p.gridX, p.gridY], base = { kind: 'climb', x, y, dx: x - F[0], dy: y - F[1], face: b.face, dist: 1 };
  if (!pl || pl.site.sheer || !pl.ok) {
    const f = (!pl || pl.site.sheer || pl.why === 'skill') && s.blocked(x, y) ? flightPlan(s, hero, p) : null;
    if (f && (f.ok || f.why === 'feather')) return Object.assign(base, { sub: f.ok ? 'fly' : 'no', label: 'Envol', why: f.why });
    return pl ? Object.assign(base, { sub: 'no', label: 'Grimper', why: pl.site.sheer ? 'sheer' : pl.why }) : null;
  }
  const o = pl.site, low = o.top <= CLIMB.low, risk = pl.brk ? 'weight' : pl.short ? 'short' : '';
  return Object.assign(base, { sub: 'up', label: low ? 'Enjamber' : risk ? 'Grimper (risqué)' : 'Grimper', risk, low, hold: o.hold, fr: o.fr, k: o.k, top: o.top });
}

// Exécute l'action : { ok, text } (text = phrase à afficher, '' si le geste parle de lui-même).
export function useClimb(s, it) {
  const hero = s.playerIdx;
  if (it.sub === 'up') {
    const v = it.low ? vaultPlan(s, hero, it.dx, it.dy, false) : null; if (v) { vaultGo(s, hero, v); s.events.push({ t: 'move', idx: hero, x: v.tx, y: v.ty, tick: s.tick }); return { ok: true, text: '' }; } // à la taille : une main posée, on passe (vault.js)
    const pl = climbPlan(s, hero, it.x, it.y), j = pl && !pl.safe ? boostBy(s, hero, it.x, it.y) : -1, bp = j >= 0 ? boostPlan(pl) : null; // trop haut : une recrue fait la courte échelle (climb_boost.js)
    const c = startClimb(s, hero, it.x, it.y, it.low || !it.hold ? [it.dx, it.dy] : null, it.face); if (c && bp && bp.safe) boostStart(s, hero, c, j);
    return { ok: !!c, text: c ? (c.bst ? CLIMB_FR.boost : CLIMB_FR[it.risk] || '') : CLIMB_FR.busy };
  }
  if (it.sub === 'fly') return { ok: !!takeOff(s, hero), text: '' };
  if (it.sub === 'land') return { ok: land(s, hero), text: '' };
  if (it.sub === 'down') return { ok: climbDown(s, hero), text: '' };
  if (it.sub === 'drop') return { ok: letGo(s, hero) >= 0, text: '' };
  return { ok: false, text: CLIMB_FR[it.why] || CLIMB_FR.busy };
}

// Le stick en l'air (dx, dy : pas de grille). Retourne ce qui s'est passé : 'up', 'down', 'over', 'side', 'no' (rien où franchir), 'edge' (plus de prise de ce côté) ou ''.
export function steerClimb(s, dx, dy) {
  const hero = s.playerIdx, c = aloft(s, hero); if (!c || c.ph === 'fly' || (!dx && !dy)) return '';
  const dot = dx * (c.x - c.x0) + dy * (c.y - c.y0), r = sideOf(c), lat = r ? dx * r[0] + dy * r[1] : 0;
  if (lat && c.ph !== 'top' && Math.abs(lat) > Math.abs(dot)) return startSide(s, hero, c, Math.sign(lat)) ? 'side' : 'edge'; // le stick de côté : on traverse (climb_side.js)
  if (c.ph === 'up') return dot < 0 && climbDown(s, hero) ? 'down' : '';
  if (c.ph === 'down') return dot > 0 && climbUp(s, hero) ? 'up' : '';
  if (dot < 0) return climbDown(s, hero) ? 'down' : '';
  return climbOver(s, hero, dx, dy) ? 'over' : 'no';
}
