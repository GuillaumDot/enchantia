// www/src/work_town.js — Pourquoi un bourg bâtit une maison, et pour qui (pur, 0 DOM/Three/aléa). Jamais au hasard : quelqu'un n'a pas de toit, ou une maison
// déborde et un jeune foyer s'en va. S'il ne reste aucune maison vide à lui donner, que la caisse peut payer l'équipe et qu'une parcelle est libre le long
// d'une rue, le maître d'œuvre pique le terrain. La maison finie, c'est ce foyer-là qui y entre. Un ouvrage abîmé trouve une équipe de la même façon.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf } from './economy.js';
import { tradeOf } from './livelihood.js';
import { vacantOf } from './need_self.js';
import { roomByOut } from './interiors.js';
import { PIECE, nextPieces, frameOf } from './frame.js';
import { worksOf, openWork, liveOf, WORKS, DIR4 } from './works.js';
import { CREW, isOpenWork, advance } from './work_crew.js';
import { plotFor } from './plots.js';
import { wornWork } from './work_wear.js';
import { hireOn } from './site_life.js';

// sites : chantiers ouverts à la fois sur l'île ; every : jours entre deux maisons d'un même bourg ; full : habitants d'une maison qui déborde ; worn : usure d'une maison habitée qui fait venir une équipe ;
// coin : cuivres par heure de bras ; keep : cuivres par habitant que la caisse garde ; first : chantiers déjà commencés au premier jour, et leur avance (part des pièces déjà posées)
export const WBUILD = Object.freeze({ sites: 5, worn: 45, every: 9, full: 5, coin: 0.6, keep: 3, first: Object.freeze([0.45, 0.15, 0.75]) });
const FL = MATH_CAPS.FLAGS, N = {}, NOT = /^(soldier|captain|watch|scout|carter|child|site|king|beggar|court|mayor|merc)$/;

// Le foyer du bourg tid qui a le plus besoin d'un toit : { i (son chef), why: 'none' | 'full', n } ou null.
export function needOf(s, tid) {
  const H = new Map(); let none = -1, n = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== tid || i === s.playerIdx || e.follow) continue; const q = getNpc(s, i, N); if (!(q.bitFlags & FL.ALIVE) || q.bitFlags & (FL.BEAST | FL.HOSTILE)) continue;
    if (!e.house) { if ((q.ageLife & 7) >= 3 && !NOT.test(tradeOf(s, i, q, e))) { n++; if (none < 0) none = i; } continue; }
    const k = e.house[0] * 4096 + e.house[1], h = H.get(k) || { n: 0, i: -1 }; h.n++; if ((q.ageLife & 7) >= 3 && !NOT.test(tradeOf(s, i, q, e))) h.i = i; H.set(k, h);
  }
  if (none >= 0) return { i: none, why: 'none', n }; let b = null; for (const h of H.values()) if (h.n >= WBUILD.full && h.i >= 0 && (!b || h.n > b.n)) b = h; return b && { i: b.i, why: 'full', n: b.n };
}
// Ce que l'ouvrage coûtera en bras : { min (minutes), pay (cuivres) }.
export function quoteWork(s, q) { const { F, a } = liveOf(s, q); return quoteWork.of(F, a, isOpenWork.raw(q) ? F.n - (q.g | 0) : 0); }
quoteWork.of = (F, a, dig) => { let min = dig * CREW.dig; for (let i = 0; i < F.N; i++) if (a[i] < 2) { const D = PIECE[F.mat][F.part[i]]; min += D.min * D.hands; } return { min, pay: Math.max(2, Math.round((min / 60) * WBUILD.coin)) }; };

// Le bourg tid ouvre le chantier d'une maison s'il le faut et s'il le peut. force : sans regarder le besoin (premier jour). Retourne l'ouvrage, ou null.
export function townHouse(s, tid, force = false) {
  const T = SETTLEMENTS[tid], t = T && T.r > 0 ? townOf(s, tid) : null, W = worksOf(s); if (!t || !(t.pop > 0) || W.filter((q) => q.b).length >= WORKS.fresh) return null;
  const mine = W.filter((q) => q.b && q.t === tid && q.o === undefined); if (mine.some((q) => q.d === undefined || s.day - q.d < WBUILD.every)) return null;
  const f = needOf(s, tid); if (!f && !force) return null; if (!force && vacantOf(s, tid).length) return null;
  const big = T.kind === 'city' || T.kind === 'town', P = plotFor(s, tid, 3, big ? 4 : 3); if (!P) { if (f && !force && plotFor.lane) plotFor.lane(s, tid); return null; }
  const F = frameOf(P.k, P.w, P.p, P.c), c = quoteWork.of(F, new Uint8Array(F.N), F.n).pay; if (!force && t.c - c < WBUILD.keep * t.pop) return null; // le devis d'abord : on ne tend pas un cordeau qu'on ne peut payer
  const q = openWork(s, P, { b: 1, cw: Math.max(3, Math.min(CREW.hands, Math.round(t.pop / 6))) }); if (!q) return null; if (f) q.f = f.i;
  hireOn(s, q, c); return q; // un tiers d'avance, le reste chaque soir (site_life.js)
}

// Une maison du bourg à relever : celle, habitée, qui est la plus abîmée ; une équipe y passe, payée sur la caisse. Retourne l'ouvrage, ou null.
townHouse.mend = (s, tid) => {
  const T = SETTLEMENTS[tid], t = T && T.r > 0 ? townOf(s, tid) : null, L = s.w && s.w.lots; if (!t || !L || !(t.pop > 0) || worksOf(s).some((q) => q.t === tid && q.cw && isOpenWork(s, q) && !isOpenWork.raw(q))) return null;
  const H = new Set(); for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === tid && e.house && i !== s.playerIdx) H.add(e.house[0] * 4096 + e.house[1]); }
  let key = -1, bw = WBUILD.worn; for (const k in L) if (L[k] >= bw && H.has(+k)) { bw = L[k]; key = +k; } if (key < 0) return null;
  const q = wornWork(s, key); if (!q || q.cw || q.o !== undefined) return null; const c = quoteWork(s, q).pay; if (t.c - c < WBUILD.keep * t.pop) return null; hireOn(s, q, c); q.cw = bw >= 100 ? 4 : 2; s.events.push({ t: 'work_mend', id: q.i, x: q.x, y: q.y, town: tid, tick: s.tick }); return q;
};

// Le foyer pour qui l'on a bâti prend possession des lieux (tap work_done).
export function moveIn(s, q) {
  const e = q.f >= 0 ? s.ext[q.f] : null, d = DIR4[q.r]; if (!e || q.f === s.playerIdx || !(getNpc(s, q.f, N).bitFlags & FL.ALIVE)) return 0;
  const door = [q.x + d[0] * 2, q.y + d[1] * 2], old = e.house, who = [q.f]; if (e.spouse != null && s.ext[e.spouse]) who.push(e.spouse); if (!roomByOut(door[0], door[1])) return 0;
  if (old) for (let i = 0; i < s.npcCount; i++) { const o = s.ext[i]; if (o && !who.includes(i) && o.house && o.house[0] === old[0] && o.house[1] === old[1] && (o.mother === q.f || o.father === q.f)) who.push(i); }
  for (const i of who) { const o = s.ext[i]; o.house = [q.x, q.y]; o.home = door; delete o.nu; if (s.rt) s.rt[i] = null; }
  s.events.push({ t: 'work_home', id: q.i, idx: q.f, x: q.x, y: q.y, town: q.t, n: who.length, tick: s.tick }); return who.length;
}
export function feedWorks(s, ev) { // écoute du cœur (s.taps)
  let k = 0; for (const e of ev) if (e.t === 'succession') { if (feedWorks.heir) k += feedWorks.heir(s, e); } else if (e.t === 'work_done') { const q = worksOf(s).find((w) => w.i === e.id); if (q && e.fresh && q.o !== undefined && feedWorks.mine) k += feedWorks.mine(s, q); else if (q && e.fresh && q.f !== undefined) k += moveIn(s, q); } return k;
}
feedWorks.mine = null; // plot_hero.js : la maison du héros est à lui
// Chaque jour (sim_core.simDay) : un bourg à la fois regarde s'il manque un toit.
export function stepTownBuild(s) {
  if (worksOf(s).filter((q) => q.cw && isOpenWork(s, q)).length >= WBUILD.sites) return null;
  const TT = SETTLEMENTS.filter((t) => t.r > 0); for (let k = 0; k < 2; k++) { const id = TT[(s.day * 2 + k) % TT.length].id, q = townHouse.mend(s, id) || townHouse(s, id); if (q) return q; } return null;
}
// Premier jour d'une partie : des maisons sont déjà en chantier dans les bourgs les plus proches du héros, à des stades différents.
export function firstWorks(s) {
  if ((s.w && s.w.wk) || s.playerIdx < 0) return 0; const p = getNpc(s, s.playerIdx, N), px = p.gridX, py = p.gridY; let k = 0;
  const TT = SETTLEMENTS.filter((t) => t.r > 0 && (townOf(s, t.id) || {}).pop > 12).sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py));
  for (const T of TT.slice(0, WBUILD.first.length)) { const q = townHouse(s, T.id, true); if (!q) continue; for (let h = 0; h < 300 && nextPieces.done(liveOf(s, q).F, liveOf(s, q).a) < WBUILD.first[k]; h++) advance(s, q, 30); hireOn.from(s, q); k++; }
  s.events = s.events.filter((e) => !/^work_/.test(e.t)); return k; // bâti avant l'arrivée du héros : il n'en a rien vu ni entendu
}
