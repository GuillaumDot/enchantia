// www/src/gfx_foyer.js — Un foyer montre son état sur place (rendu ; règle : foyer.js, ici on ne fait que lire). Quatre visages, avec les modèles du jeu :
//   actif           le camp tel qu'il est bâti : feu vif, bannière haute, caisses debout
//   affaibli        feu bas, une partie des caisses par terre
//   détruit         feu mort qui fume, bannière et pans de palissade à terre, tout est renversé ; ailleurs qu'au camp, un bûcher froid et des gravats
//   en reconstruction  feu rallumé, pas encore de bannière, la palissade relevée, bûches fraîches et caisses : on y travaille
// Et le trésor posé là (foyer_loot.js) se voit de loin : un coffre et des sacs contre le tas. Un camp : le lieu-dit bâti à cet endroit (settle_sites.js,
// pièces suivies par gfx_town : rec.mv) ; les autres foyers (tanière, ruine, cimetière, marécage) n'ont que ce que l'on y ajoute.
//   syncFoyers(ctx, B, s, p, H)   deux fois par seconde (gfx_build.stepBuild ; H.want pose ou retire)      foyerLook(st, key, k) -> ce que devient une pièce
import { SITES } from './settle_sites.js';
import { FI, FOYER } from './zone_state.js';
import { loopOf } from './zone_ledger.js';
import { recOf } from './causes.js';
import { pileAt } from './ground.js';
import { raider } from './foyer_loot.js';
import { stepHeftGfx } from './gfx_heft.js';

const FAR = 46, HUMAN = { band: 1, hold: 1, circle: 1, vampire: 1, nomad: 1 }, UPSET = /^prop_(crate|barrel)/;
export const FIRE_LIFE = Object.freeze([0.05, 0.4, 1, 0.8]); // vie du feu par état (gfx_fire : 0,05 = plus une flamme, il fume)
// Ce que devient la pièce `key` (la k-ième de son genre) d'un camp dans l'état st : null (telle quelle), 'gone' (ôtée) ou l'angle dont elle est renversée.
export function foyerLook(st, key, k) {
  if (st === FOYER.LIVE) return null; const out = st === FOYER.GONE;
  if (key === 'banner_z5') return out ? 1.45 : st === FOYER.REBUILD ? 'gone' : null;
  if (key === 'palisade_burnt') return out && k % 3 === 0 ? (k % 2 ? 1.2 : -1.2) : null;
  if (UPSET.test(key)) return out || (st === FOYER.WEAK && k === 0) ? 1.5 : null;
  return key === 'prop_barricade' && out ? 1.1 : null;
}

const SITE = new Map(), siteOf = (F) => { const k = F[FI.X] + ',' + F[FI.Y]; if (!SITE.has(k)) SITE.set(k, SITES.find((t) => Math.hypot(t.x - F[FI.X], t.y - F[FI.Y]) < 4 && t.props.some((q) => q.k === 'campfire_01')) || null); return SITE.get(k); };
function dress(ctx, t, st) { // les pièces du camp : redressées ou renversées, une fois par changement (et quand le camp revient dans la scène)
  const rec = ctx.townObjs && ctx.townObjs.get(t.id); if (!rec || rec.dead || rec.solo) return; const H = stepHeftGfx.H, S = H.st(ctx), n = {}; // rec.solo : modèles encore en route
  t.props.forEach((q, i) => {
    const k = n[q.k] = (n[q.k] ?? -1) + 1, h = rec.mv.get(i); if (!h || S.on.has(t.id * 1024 + i)) return; // celle que le héros a déplacée reste où il l'a mise
    if (q.k === 'campfire_01' && h.a && ctx.fireFx) { const f = ctx.fireFx.sp.find((o) => o.a === h.a); if (f) f.life = FIRE_LIFE[st]; return; }
    const w = foyerLook(st, q.k, k); if ((h.fo ?? null) === w) return; h.fo = w; const y = ctx.grid ? H.spot(ctx, { hx: 0, hy: 0 }, h, 0, 0) : null; if (!y) return;
    if (w === 'gone') H.hide(h); else H.place(h, y[0], y[1] + (w && UPSET.test(q.k) ? 0.32 : w ? 0.06 : 0), y[2], true, w ? w : y.tx, w ? 0 : y.tz);
  });
}

export function syncFoyers(ctx, B, s, p, H) {
  const f = s.w && s.w.zn && s.w.zn.f; if (!f || p.gridX < -1024) return 0; let n = 0;
  for (let i = 0; i < f.length; i++) {
    const F = f[i], X = F[FI.X], Y = F[FI.Y], st = F[FI.ST]; if (Math.abs(X - p.gridX) > FAR || Math.abs(Y - p.gridY) > FAR) continue; n++;
    const t = siteOf(F), r = recOf(s, F[FI.GRP]), id = 'fo' + i, put = (k, key, dx, dy, rot, sc) => { const c = clear(s, X + dx, Y + dy); return c && H.want(ctx, B, id + k, key, c[0] * 2, H.groundY(ctx, c[0], c[1]), c[1] * 2, rot, sc); };
    if (t) dress(ctx, t, st);
    else if (st === FOYER.GONE) { const o = put('f', 'campfire_01', 2, 1, 0.4), q = o && ctx.fireFx && ctx.fireFx.sp.find((e) => e.a === o); if (q) q.life = FIRE_LIFE[0]; put('r', 'rubble_pile', -2, 1, 1.1, 0.8); } // ceux qui l'ont vidé y ont mis le feu
    if (st === FOYER.REBUILD && r && HUMAN[r.k]) { put('l', 'prop_fresh_logs_pile', 3, -1, 0.7); put('w', 'woodpile', 2, -2, -0.5); put('c', 'prop_crate_02', -2, -2, 0.9); }
    const L = loopOf(s).f[i], h = L && L.p && pileAt(s, L.p[0], L.p[1]); if (!h) continue; let u = 0; for (const k in h.inv) u += h.inv[k]; if (u < 4) continue; // le trésor : un coffre, des sacs dès qu'il y a de quoi
    const [x, y] = L.p, g = H.groundY(ctx, x, y); if (raider(r) || (r && HUMAN[r.k]) || !r) H.want(ctx, B, id + 'x', 'int_chest', x * 2 - 0.55, g, y * 2 - 0.45, 0.5); if (u >= 10) H.want(ctx, B, id + 's', 'int_sacks', x * 2 + 0.6, g, y * 2 - 0.55, 2.2, 0.8);
  }
  return n;
}
function clear(s, x, y) { for (let r = 0; r < 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !(s.blocked && s.blocked(x + dx, y + dy))) return [x + dx, y + dy]; return null; }
