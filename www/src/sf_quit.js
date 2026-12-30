// www/src/sf_quit.js — Le Souffle, 19 : quitter la mêlée (pur, 0 DOM/Three ; s.rng seulement). Fuir, c'est tourner le dos : qui est au contact
// frappe au passage, le tireur vise le dos, et ceux que cela tente courent derrière. Un homme lourd ou blessé se laisse distancer, un loup non.
//   flee   le héros et les siens courent là où l'on est le plus loin d'eux (runAway), à grandes enjambées (l'adrénaline, puis la fatigue)
//   purse  la moitié de la bourse par terre : qui vit de la route se baisse pour la ramasser, et ne court plus
//   yield  baisser les armes (surrender.plead) : la parole existait, elle a maintenant son bouton
// Distancés : cb.aw[être] (relations.stillFighting.quit), le combat finit là pour lui ; qui n'épargne pas le court encore (surrender.afterFight).
//   quitClose(s)  fin du souffle (sf_core.closeBreath)     chase(s, i, t, a)  i court après t qui lui échappe (sf_core.blow)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { execAction, previewAction } from './combat.js';
import { armOf } from './combat_body.js';
import { foes, inParty, sideOf, stillFighting, SIDE } from './relations.js';
import { traitsOf } from './hero_traits.js';
import { occupied } from './npc_path.js';
import { faunaOf } from './fauna.js';
import { dropAt } from './ground.js';
import { addElan, elanOf } from './sf_mods.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {}, D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
// cases courues par souffle ; PA de l'adrénaline ; fatigue par souffle ; distance qui sème un poursuivant, qui sème tout le monde ; souffles avant qu'ils se lassent, un homme, une bête ; trêve de qui laisse filer ; bourse qui vaut de se baisser
export const QUIT = Object.freeze({ run: 8, ap: 18, tire: 9, gap: 3, lost: 8, breaths: 3, bored: 0.4, prey: 0.12, calm: 900, coins: 4, reach: 6 });
const KEEN = { hot: 0.95, grim: 0.9, bold: 0.8, loyal: 0.6, hardy: 0.6, greedy: 0.55, proud: 0.5, stoic: 0.45, sly: 0.4, curious: 0.35, jovial: 0.3, thrifty: 0.3, pious: 0.2, wary: 0.12, dreamy: 0.1, gentle: 0.05 };
const LEGS = { wolf: [0.66, 0.9], boar: [0.74, 0.4], bear: [0.86, 0.45], stag: [0.6, 0], fox: [0.7, 0.2], lynx: [0.62, 0.8], ghoul: [0.96, 1], vampire: [0.8, 0.9], golem: [1.4, 0.7], troll: [1.15, 0.7], aurochs: [0.8, 0.4] }; // temps d'une enjambée (1 : un homme), envie de courir après
const BITE = { greedy: 0.95, sly: 0.75, thrifty: 0.85, wary: 0.6, curious: 0.6, jovial: 0.5, bold: 0.45, hardy: 0.45 };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const kindOf = (s, i, n) => { const e = s.ext[i] || {}; return faunaOf(e) ? e.kind : ['wolf', 'boar', 'bear', 'stag'][n.beastVar & 3]; };
const legsOf = (s, i, n) => LEGS[kindOf(s, i, n)] || LEGS.boar;

// Durée d'une enjambée de i, au regard d'un homme sain : la fatigue, une jambe blessée, l'armure lourde.
export function stride(s, i) {
  const n = getNpc(s, i, A), leg = n.injuryFlags & 12 ? 0.6 : 0, tired = Math.max(0, (n.fatigue | 0) - 60) / 500; if (n.bitFlags & FL.BEAST) return legsOf(s, i, n)[0] + leg + tired * 0.5;
  const g = (s.ext[i] || {}).gear || {}, heavy = /plate|chain|mail|scale|haubert|brigand/.test(g.armor || '') ? 0.14 : 0; return 1.06 - (n.bodyFitness | 0) / 255 * 0.2 + leg + tired + heavy;
}
const around = (s, i) => { const cb = s.combat, L = []; for (let k = 0; k < cb.n; k++) { const j = cb.slots[k]; if (j === i || !foes(s, i, j) || stillFighting.quit(cb, j)) continue; const n = getNpc(s, j, B); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.FLEE)) L.push([n.gridX, n.gridY, j]); } return L; };

// Le chemin d'une fuite : parmi les cases où l'on arrive en n pas, celle qui laisse le plus d'air ; jamais au ras d'un ennemi quand on peut l'éviter.
export function runWay(s, i, n = QUIT.run) {
  const p = getNpc(s, i, A), x0 = p.gridX, y0 = p.gridY, F = around(s, i); if (!F.length) return []; const key = (x, y) => (x - x0 + 32) * 64 + y - y0 + 32, from = new Map([[key(x0, y0), null]]); let ring = [[x0, y0]], best = null, bv = -1e9;
  const wall = (x, y) => !!(s.blocked && s.blocked(x, y)), near = (x, y) => { let m = 99, t = 0; for (const [fx, fy] of F) { const d = Math.max(Math.abs(fx - x), Math.abs(fy - y)); if (d < m) m = d; t += d; } return [m, t / F.length]; };
  for (let g = 1; g <= n && ring.length; g++) {
    const next = []; for (const c of ring) for (const [dx, dy] of D8) {
      const x = c[0] + dx, y = c[1] + dy, k = key(x, y); if (from.has(k) || wall(x, y) || occupied(s, x, y, i) || (dx && dy && (wall(x, c[1]) || wall(c[0], y)))) continue;
      const [m, av] = near(x, y); if (m <= 1 && g > 1) continue; from.set(k, c); next.push([x, y]); const v = m * 2 + av * 0.6 + Math.hypot(x - x0, y - y0) * 0.15 - g * 0.05; if (v > bv) { bv = v; best = [x, y]; }
    } ring = next;
  }
  const W = []; for (let c = best; c && !(c[0] === x0 && c[1] === y0); c = from.get(key(c[0], c[1]))) W.unshift(c); return W;
}
// Un pas de la fuite (sf_core.go) : 'move', ou 'done' (plus de souffle, plus de place).
export function runAway(s, i, a) {
  const cb = s.combat; if (!a.run) { let k = 0; for (; k < cb.n && cb.slots[k] !== i; k++); a.run = runWay(s, i); cb.ap[k] = Math.max(cb.ap[k], QUIT.ap); const n = getNpc(s, i, A); setNpc(s, i, { fatigue: Math.min(255, (n.fatigue | 0) + QUIT.tire) }); a.x0 = a.run.length; }
  const c = a.run.shift(); return c && execAction(s, i, { kind: 'move', x: c[0], y: c[1] }).ok ? 'move' : 'done';
}

// t lui tourne le dos : i court-il après ? Une fois décidé, il y va d'un coup vif.
export function chase(s, i, t, a) {
  const cb = s.combat, n = getNpc(s, i, A), low = n.hp < n.maxHp * 0.4; if (a.ch || armOf(s, i).ammo || (cb.lure && cb.lure[i] >= cb.round) || i === s.playerIdx || inParty(s, i)) return false;
  const guard = !(n.bitFlags & FL.BEAST) && sideOf(s, i, n) === SIDE.TOWN && n.level >= 5, w = n.bitFlags & FL.BEAST ? legsOf(s, i, n)[1] : Math.max(guard ? 0.7 : 0, KEEN[traitsOf(s, i).temper.k] ?? 0.4);
  if (s.rng() >= w * (low ? 0.4 : 1) + elanOf(s, i) * 0.03) return false; for (let k = 0; k < cb.n; k++) if (cb.slots[k] === i) cb.ap[k] = Math.max(cb.ap[k], QUIT.ap); a.ch = 1; a.k = 'quick'; a.act = null; a.st = 'go'; a.at = cb.br.t + 0.12; a.n = 0; s.events.push({ t: 'sf_chase', idx: i, d: t, tick: s.tick }); return true;
}

// La bourse par terre. Les brigands d'abord : le plus tenté la ramasse, les autres le regardent faire.
export function throwPurse(s, i) {
  const cb = s.combat, p = Object.assign({}, getNpc(s, i, A)), c = Math.floor((p.copper | 0) / 2); if (c < 1) return { ok: false, c: 0 }; setNpc(s, i, { copper: (p.copper | 0) - c });
  let by = -1, bw = 0; const L = []; for (const [, , j] of around(s, i)) {
    const n = getNpc(s, j, B); if (n.bitFlags & FL.BEAST || cheb(n, p) > QUIT.reach) continue; const w = Math.min(0.97, (BITE[traitsOf(s, j).temper.k] ?? 0.25) + (sideOf(s, j, n) === SIDE.OUTLAW ? 0.25 : -0.3) + Math.min(0.3, c / 100) - (c < QUIT.coins ? 0.5 : 0));
    if (s.rng() < w) { L.push(j); if (w > bw) { bw = w; by = j; } }
  }
  for (const j of L) { (cb.lure || (cb.lure = {}))[j] = cb.round + (j === by ? 1 : 0); const a = cb.br && cb.br.A[j]; if (a && a.st !== 'done' && a.t === i) { a.st = 'done'; a.at = 1e9; a.cut = 1; a.did = 1; } }
  if (by >= 0) { const q = getNpc(s, by, B); setNpc(s, by, { copper: Math.min(65535, (q.copper | 0) + c) }); addElan(s, by, -1, 'la bourse'); }
  else dropAt(s, p.gridX, p.gridY, { copper: c }); // personne n'en veut : elle reste là
  s.events.push({ t: 'sf_purse', idx: i, by, c, n: L.length, tick: s.tick }); return { ok: true, c, by, n: L.length };
}

// Fin du souffle : qui a fui est-il hors d'atteinte ? Rend vrai s'il quitte le combat (lui et ceux des siens qui le suivaient).
export function quitClose(s) {
  const cb = s.combat, br = cb && cb.br, me = s.playerIdx, a = br && br.A[me]; if (!a || a.k !== 'flee' || a.via || !(getNpc(s, me, A).bitFlags & FL.ALIVE)) { if (cb) cb.fn = 0; return false; }
  cb.fn = (cb.fn | 0) + 1; const p = Object.assign({}, getNpc(s, me, A)), F = around(s, me); let near = 99, hot = 0, wild = 0;
  for (const [x, y, j] of F) { const d = Math.max(Math.abs(x - p.gridX), Math.abs(y - p.gridY)), o = br.A[j] || {}; if (d < near) near = d; if (o.ch && d < QUIT.gap) { hot++; if (getNpc(s, j, B).bitFlags & FL.BEAST) wild++; } else if (armOf(s, j).ammo && d <= 7 && previewAction(s, j, { kind: 'attack', targetIdx: me, part: 0 }).reason !== 'sight') hot++; }
  if (hot && cb.fn >= QUIT.breaths && s.rng() < (wild ? QUIT.prey : QUIT.bored)) hot = 0; if (near < QUIT.gap && (hot || near <= 1) || (near < QUIT.lost && hot)) return false;
  const W = cb.aw || (cb.aw = {}); W[me] = 1; for (const id in br.A) if (inParty(s, +id) && br.A[id].k === 'flee') W[id] = 1;
  for (const [, , j] of F) { const e = s.ext[j] || (s.ext[j] = {}); e.calm = Math.max(e.calm | 0, s.tick + QUIT.calm); e.prov = 0; } // il le laisse filer ; qui n'épargne pas repart à ses trousses (pursuit.js lève la trêve)
  s.events.push({ t: 'sf_away', idx: me, n: F.length, fn: cb.fn, tick: s.tick }); return true;
}
const quit0 = stillFighting.quit; stillFighting.quit = (cb, i) => quit0(cb, i) || !!(cb.aw && cb.aw[i]); // qui a semé tout le monde n'est plus du combat

// En danger ? Le bouton Fuir monte alors sous le pouce (sf_pick.js).
export function inPeril(s) {
  const me = s.playerIdx, n = getNpc(s, me, A), F = around(s, me); if (!F.length) return false; let us = 1; for (let k = 0; k < s.combat.n; k++) { const j = s.combat.slots[k]; if (j !== me && inParty(s, j) && getNpc(s, j, B).bitFlags & FL.ALIVE) us++; }
  return getNpc(s, me, A).hp < n.maxHp * 0.35 || F.length >= us * 2 + 1 || elanOf(s, me) <= -4;
}
