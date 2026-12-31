// www/src/drain_biome.js — Ce qui pousse, pend et grouille dans les égouts (pur : 0 DOM/Three ; aléa = graine). Rien n'est gardé dans la partie et aucun
// être de plus : le décor se relit sur la graine, case par case, et la petite faune se compte par niche, comme celle du dehors (small_life.js).
// Chaque chose a sa raison : la mousse là où le mur est humide, les champignons luisants loin des lanternes et du jour, les tuyaux des maisons le long
// du collecteur, les détritus sous les bouches, les toiles dans les coins secs, les racines dans les réduits et la terre de la vieille galerie.
//   decoAt(at, x, y, seed, near, out) -> [[genre DECO, x, y, dx, dy, v, ex, ey]…]   (dx, dy) : le mur qui le porte (0, 0 au sol) ; near { lamps, feet }
//   nicheAt(at, x, y, seed, near)     -> [[espèce LIFE, x, y, v, dx, dy]…]          une niche est habitée quand v < lifeRate
//   lifeRate(s, id, espèce)           -> 0..1 : la part des niches habitées à cette heure (encrassement, crue, saison, nuit) ; id 'g' : la vieille galerie
//   nearAt(D, x, y), glowOf(D, seed)   : pour le rendu (gfx_drain_deco.js, gfx_drain_life.js)
//   lifeOf(s, U)                      -> { n [par espèce], cap [niches] } : ce qui vit dans l'égout d'un bourg, que le héros y soit ou non
import { hash2D } from './state.js';
import { DK, drainPlan } from './drain_plan.js';
import { levelOf } from './drain_water.js';

export const DECO = Object.freeze({ moss: 1, shroom: 2, pipe: 3, grate: 4, web: 5, root: 6, litter: 7, puddle: 8, candle: 9, nest: 10, drip: 11 });
export const LIFE = Object.freeze({ roach: 0, louse: 1, toad: 2, bat: 3, eel: 4, moth: 5, spider: 6, gnat: 7 });
export const LIFE_FR = Object.freeze(['cafards', 'cloportes', 'crapauds', 'chauves-souris', 'anguilles', 'papillons de nuit', 'araignées', 'moucherons']);
const K = drainPlan.K, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], u = (a, b, c) => hash2D(a, b, c) >>> 0, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const far = (L, x, y) => { let d = 99; for (const q of L) d = Math.min(d, cheb(q[0], q[1], x, y)); return d; };

export function decoAt(at, x, y, seed, near, out = []) {
  const k = at.get(K(x, y)); if (!k || k === DK.pool || k === DK.run) return out;
  const old = k >= DK.old, h = u(x, y, seed ^ 0xb10), v = (h >>> 8) / 16777216, lamp = far(near.lamps, x, y), foot = far(near.feet, x, y); let damp = 0, wx = null, wy = null, walls = 0;
  if (!old) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const o = at.get(K(x + i, y + j)); if (o === DK.run || o === DK.pool) damp = Math.max(damp, Math.abs(i) <= 1 && Math.abs(j) <= 1 ? 2 : 1); }
  for (let d = 0; d < 4; d++) { // un mur ne porte qu'une chose
    const [a, b] = D4[d]; if (at.has(K(x + a, y + b))) continue; walls++; if (a) wx = D4[d]; else wy = D4[d]; const w = u(x * 4 + d, y, seed ^ 0xb11), q = (w >>> 8) / 16777216; let g = 0;
    if (old) g = w % 7 === 0 ? DECO.root : w % 7 === 1 && foot > 3 ? DECO.shroom : w % 7 === 2 ? DECO.moss : 0;
    else if (damp === 2 && k !== DK.nook && w % 5 === 0) g = DECO.pipe; // les eaux des maisons arrivent au collecteur
    else if (damp && w % 3 === 1) g = DECO.moss;
    else if (lamp > 4 && foot > 3 && w % (damp ? 6 : 9) === 2) g = DECO.shroom; // ni lanterne ni jour : ils luisent
    else if (!damp && k === DK.walk && w % 16 === 3) g = DECO.grate;
    else if (k === DK.nook && w % 4 === 0) g = DECO.root;
    if (g) out.push([g, x, y, a, b, q, 0, 0]);
  }
  if (wx && wy && damp < 2 && h % 3 === 0) out.push([DECO.web, x, y, wx[0], 0, v, 0, wy[1]]); // un coin sec
  if (foot === 1 && k !== DK.foot && h % 2 === 0) out.push([DECO.litter, x, y, 0, 0, v, 0, 0]); // ce que la rue jette par la grille
  else if (k === DK.walk && foot > 1 && h % 11 === 5) out.push([DECO.puddle, x, y, 0, 0, v, 0, 0]);
  else if (k === DK.nook && walls && h % 5 === 1) out.push([DECO.candle, x, y, 0, 0, v, 0, 0]); // on a dormi ici
  else if (k === DK.hall && walls && h % 9 === 0) out.push([DECO.nest, x, y, wx ? wx[0] : 0, wx ? 0 : wy[1], v, 0, 0]); // le nid des rats, contre le mur de la citerne
  else if (k === DK.room && !walls && h % 9 === 4) out.push([DECO.drip, x, y, 0, 0, v, 0, 0]); // la voûte de terre qui goutte
  return out;
}

const SP = LIFE, FROM = { [DECO.litter]: [SP.roach, SP.roach, SP.gnat], [DECO.nest]: [SP.roach], [DECO.candle]: [SP.roach], [DECO.moss]: [SP.louse], [DECO.root]: [SP.louse], [DECO.web]: [SP.spider] }, T = [];
export function nicheAt(at, x, y, seed, near, out = []) {
  const k = at.get(K(x, y)); if (!k) return out; let n = 0; const h = u(x, y, seed ^ 0xb12), add = (sp, dx, dy) => out.push([sp, x, y, (u(x * 8 + n++, y, seed ^ 0xb13) >>> 8) / 16777216, dx, dy]);
  if (k === DK.pool) { if (h % 3 === 0) add(SP.eel, 0, 0); return out; } // l'eau profonde de la citerne
  T.length = 0; for (const d of decoAt(at, x, y, seed, near, T)) for (const sp of FROM[d[0]] || []) if (sp !== SP.louse || d[5] < 0.6) add(sp, d[3] || d[6], d[4] || d[7]);
  if (k === DK.hall || k === DK.walk) for (const [a, b] of D4) if (at.get(K(x + a, y + b)) === DK.pool && h % 3 === 0) { add(SP.toad, a, b); break; } // au bord du bassin
  if (far(near.lamps, x, y) === 0) { add(SP.moth, 0, 0); add(SP.moth, 0, 0); } // autour de la lanterne
  if ((k === DK.hall || k === DK.room) && h % 4 === 2) for (const [a, b] of D4) if (!at.has(K(x + a, y + b))) { add(SP.bat, a, b); break; } // pendue en haut du mur des grandes salles
  return out;
}

// Part des niches habitées. Les cafards et les moucherons suivent l'ordure (un égout curé en a peu), les anguilles la fuient ; à la crue les cafards
// montent aux murs ; l'hiver endort crapauds, papillons et moucherons, et garde les chauves-souris à la voûte ; aux beaux jours elles sortent chasser la nuit.
export function lifeRate(s, id, sp) {
  const g = id === 'g', c = g ? 0.2 : levelOf.clog(s, id), fl = g ? 0 : levelOf.flood(s, id), cold = s.season === 1, hr = (s.minute | 0) / 60;
  switch (sp) {
    case SP.roach: return fl ? 0.3 : 0.4 + 0.6 * c;
    case SP.gnat: return cold || c < 0.25 ? 0 : c;
    case SP.louse: return 0.85;
    case SP.toad: return cold ? 0 : fl ? 1 : 0.7;
    case SP.eel: return g ? 0 : 1 - 0.8 * c;
    case SP.moth: return cold ? 0 : 1;
    case SP.bat: return cold || (hr >= 5.5 && hr < 20) ? 1 : 0;
    default: return 1;
  }
}

export const nearOf = (U) => U.near || (U.near = { lamps: U.plan.lamps, feet: U.mouths.map((m) => [m.x, m.y]) });
// Pour le rendu, D = drain_map.drainUnit.reg(s) : ce qui entoure la case (x, y), et l'égout qui la porte ('g' : la vieille galerie).
export function nearAt(D, x, y) { const q = K(x, y); for (const o of D.L) if (o.u && o.u.plan.at.has(q)) { nearAt.id = o.u.id; return nearOf(o.u); } nearAt.id = 'g'; return D.road.near || (D.road.near = { lamps: [], feet: D.road.L.map((m) => [m.x, m.y]) }); }
export function glowOf(D, seed) { // les cases où luisent des champignons : leur lueur court sur les murs (gfx_drain.js)
  const L = [], T2 = [], see = (at, x, y, near) => { T2.length = 0; if (decoAt(at, x, y, seed, near, T2).some((d) => d[0] === DECO.shroom)) L.push([x, y]); };
  for (const o of D.L) if (o.u) for (const q of o.u.plan.at.keys()) see(o.u.plan.at, (q | 0) >> 16, (q << 16) >> 16, nearOf(o.u));
  const S = new Set(); for (const P of D.road.line) for (const [x, y] of P) for (const [a, b] of D4) { const q = K(x + a, y + b); if (!S.has(q) && D.at.get(q) >= DK.old) { S.add(q); see(D.at, x + a, y + b, nearAt(D, x + a, y + b)); } }
  return L;
}
export function lifeOf(s, U) {
  if (!U.niches) { const L = U.niches = [], near = nearOf(U), seed = s.seed; for (const q of U.plan.at.keys()) nicheAt(U.plan.at, (q | 0) >> 16, (q << 16) >> 16, seed, near, L); }
  const n = [0, 0, 0, 0, 0, 0, 0, 0], cap = [0, 0, 0, 0, 0, 0, 0, 0], R = n.map((_, sp) => lifeRate(s, U.id, sp)); for (const q of U.niches) { cap[q[0]]++; if (q[3] < R[q[0]]) n[q[0]]++; }
  return { n, cap };
}
