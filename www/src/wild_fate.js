// www/src/wild_fate.js — Le sort des groupes sauvages, une fois par jour (pur, 0 DOM/Three/aléa : tirages par hachage). Plus de quota
// ni de naissance tirée au sort : une harde met bas tant que sa pâture la nourrit (3 à 7 têtes selon l'herbe), se scinde quand elle est
// trop nombreuse, fuit un territoire où les loups la déciment ; une meute ne fait des petits que repue et sur un territoire giboyeux,
// essaime quand elle dépasse six, change de territoire après deux jours de famine, et le loup resté seul rejoint la meute la plus proche ;
// l'ourson grandit puis part chercher son antre ; le wyrm ou le serpent qui ne trouve plus de proie change de terrain de chasse. Les
// groupes qui n'ont plus personne quittent le registre (« gone »). Les naissances reprennent la place des morts (cause_acts.bring).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { registry, setState, note, tally } from './causes.js';
import { denOk } from './zone_lairs.js';
import { herdRoom, openDens, gameNear, stockNear, densOf, bestRange, beside, HABITAT } from './habitat.js';
import { bring, relocate, relead, inView } from './cause_acts.js';
import { MEAT, HUNGER } from './food_chain.js';
import { FAUNA } from './fauna.js';
import { lawOf } from './zone_law.js';
import { mayCross } from './zone_border.js';

const FL = MATH_CAPS.FLAGS, N = {}, VAR = { wolf: 0, boar: 1, bear: 2, stag: 3 };
export const FATE = Object.freeze({ pack: 6, birth: Object.freeze({ stag: 4, boar: 4, wolf: 8, bear: 30 }), famine: 2, lone: 80, reach: 60, harried: 3 });
const roll = (s, a, b, k) => (hash2D(a, s.day * 7 + b, s.seed ^ 0xfa7e) >>> 0) % k;

function newGroup(s, k, st) { const C = registry(s), id = C.n++; C.g[id] = { k, st, d: s.day }; return id; }
function regroup(s, ids, gid, x, y) { // ces membres forment le groupe gid, gîte (x, y)
  for (const i of ids) Object.assign(s.ext[i], { grp: gid, den: [x, y], home: [x, y] });
  relocate(s, ids, x, y); relead(s, ids);
}
function cub(s, g, v, n = 1) { // n petits naissent au gîte
  let k = 0;
  for (let m = 0; m < n; m++) {
    const F0 = FAUNA[g.sp], hp = F0 ? F0.hp[0] : 45; // un chamois naît chamois (fauna.js), pas cerf
    const i = bring(s, g.x, g.y, { faction: 3, bitFlags: FL.BEAST, beastVar: v, stage: 0, hp, maxHp: hp, hunger: 60 }, { den: [g.x, g.y], home: [g.x, g.y], grp: g.id, lead: g.lead, cub: s.day, ...(F0 ? { kind: g.sp } : {}) });
    if (i >= 0) { g.ids.push(i); g.n++; k++; }
  }
  if (k) note(s, 'born', g.id, { n: k, x: g.x, y: g.y });
  return k;
}
const young = (s, g, k) => g.ids.filter((i) => i !== g.lead && (getNpc(s, i, N).stage | 0) >= 1).slice(-k); // ceux qui partent : de jeunes adultes

function herdDay(s, I, R, g, r, winter) {
  const room = Math.min(herdRoom(s.seed, g.sp, g.x, g.y), FAUNA[g.sp] ? FAUNA[g.sp].room : 9); // le chevreuil vit en petites hardes (fauna.js)
  if (winter) { setState(s, g.id, g.hun > 150 ? 'starve' : 'graze'); return; }
  if (r.a && s.day - r.a[0] <= 2 && tally.of(s, r) >= FATE.harried && !g.near) { // décimée par les loups : la harde cherche une pâture loin d'eux
    const packs = densOf(I, R, ['pack', 'apex']), far = (c) => Math.min(...packs.map((q) => Math.hypot(q[0] - c.x, q[1] - c.y)), 999);
    const c = openDens(s, g.sp, g.x, g.y, HABITAT.span, densOf(I, R, ['herd'], g.id)).filter((o) => herdRoom.pasture(s.seed, g.sp, o.x, o.y) >= 0.4 && far(o) > HABITAT.pack).sort((a, b) => far(b) - far(a))[0];
    if (c && relocate(s, g.ids, c.x, c.y)) { for (const i of g.ids) Object.assign(s.ext[i], { den: [c.x, c.y], home: [c.x, c.y] }); setState(s, g.id, 'roam'); r.a = null; note(s, 'move', g.id, { x: c.x, y: c.y }); return; }
  }
  if (r.st === 'roam' && s.day - r.d >= 3) setState(s, g.id, 'graze');
  if (g.n === 1 && !g.near) { // la dernière bête d'une harde rejoint la harde la plus proche de son espèce
    let o = null, bd = FATE.lone;
    for (const q of I.G.values()) { const qr = R[q.id]; if (q === g || !qr || qr.k !== 'herd' || q.sp !== g.sp || q.near) continue; const d = Math.hypot(q.x - g.x, q.y - g.y); if (d < bd) { bd = d; o = q; } }
    if (o && relocate(s, g.ids, o.x, o.y)) { Object.assign(s.ext[g.ids[0]], { grp: o.id, den: [o.x, o.y], home: [o.x, o.y], lead: o.lead }); note(s, 'merge', g.id, { to: o.id }); return; }
  }
  if (g.n > room + 1 && !g.near) { // trop nombreux pour la pâture : de jeunes adultes vont fonder une harde ailleurs
    const c = openDens(s, g.sp, g.x, g.y, HABITAT.span, densOf(I, R, ['herd', 'pack'])).find((o) => herdRoom.pasture(s.seed, g.sp, o.x, o.y) >= 0.4);
    const go = young(s, g, Math.floor(g.n / 2));
    if (c && go.length >= 2) { const id = newGroup(s, 'herd', 'graze'); regroup(s, go, id, c.x, c.y); note(s, 'split', g.id, { to: id, n: go.length, x: c.x, y: c.y }); return; }
  }
  if (g.ad >= 2 && g.n < room && !roll(s, g.id, 1, lawOf.birth(s, g.lead, FATE.birth[g.sp] || (FAUNA[g.sp] && FAUNA[g.sp].birth) || 6))) cub(s, g, FAUNA[g.sp] ? FAUNA[g.sp].v : VAR[g.sp], g.sp === 'boar' ? 2 + roll(s, g.id, 2, 2) : 1); // une portée tant que l'herbe suffit
}

function farms(s, I, R, g) { // sans gibier nulle part, la meute descend à la lisière des pâturages : c'est là que naissent les loups « du village »
  const packs = densOf(I, R, ['pack', 'bear', 'apex'], g.id);
  for (const q of stockNear(I, g.x, g.y, HABITAT.span * 2, false)) if ((MEAT[q.sp] | 0) >= 200) { const c = beside(s, q.x, q.y, [28, 40], packs, 30); if (c && denOk(s.seed, g.sp, c.x, c.y)) return c; }
  return null;
}
stepWildFate.farms = farms;

function predDay(s, I, R, g, r, winter) {
  const bear = r.k === 'bear';
  r.f = g.hun >= 160 ? (r.f | 0) + 1 : 0; // jours de famine (au-delà de 240, on dépérit : il faut partir avant)
  if (r.f >= FATE.famine && !g.near) { // plus rien à chasser ici : la meute (ou l'ours) part suivre le gibier
    const alf = g.ids.some((i) => s.ext[i].alf), c = denOk.as(s, g.ids, () => bestRange(s, I, R, g.sp, g.x, g.y, FATE.reach, bear || alf ? 1 : 3, g.id) || (alf ? null : farms(s, I, R, g))); // un alpha ne quitte pas la Frontière (Z5) : il y change de vallée
    if (c && mayCross(s, g.id, g.x, g.y, c.x, c.y) && relocate(s, g.ids, c.x, c.y)) { for (const i of g.ids) Object.assign(s.ext[i], { den: [c.x, c.y], home: [c.x, c.y] }); setState(s, g.id, 'roam'); r.f = 0; note(s, 'move', g.id, { x: c.x, y: c.y }); return; }
    setState(s, g.id, 'starve');
  }
  if (r.st === 'roam' && s.day - r.d >= 2) setState(s, g.id, bear ? 'forage' : 'hunt');
  if (bear) { // l'ourson devenu adulte quitte sa mère pour un antre à lui
    if (g.ad >= 2 && !g.near) { const c = denOk.as(s, g.ids, () => bestRange(s, I, R, 'bear', g.x, g.y, 40, 0, g.id), true), go = young(s, g, 1); if (c && go.length) { const id = newGroup(s, 'bear', 'forage'); regroup(s, go, id, c.x, c.y); note(s, 'split', g.id, { to: id, n: 1 }); } }
    else if (!winter && g.n === 1 && g.hun < 100 && !roll(s, g.id, 3, FATE.birth.bear)) cub(s, g, 2);
    return;
  }
  if (g.n === 1 && !g.near) { // loup seul : il rejoint la meute la plus proche qui a de la place
    let o = null, bd = FATE.lone;
    for (const q of I.G.values()) { const qr = R[q.id]; if (q === g || !qr || qr.k !== 'pack' || q.n >= FATE.pack || q.near) continue; const d = Math.hypot(q.x - g.x, q.y - g.y); if (d < bd) { bd = d; o = q; } }
    if (o && relocate(s, g.ids, o.x, o.y)) { Object.assign(s.ext[g.ids[0]], { grp: o.id, den: [o.x, o.y], home: [o.x, o.y], lead: o.lead }); note(s, 'merge', g.id, { to: o.id }); return; }
  }
  if (g.n > FATE.pack && !g.near) { // meute trop grande : deux jeunes partent fonder la leur sur un territoire libre
    const c = bestRange(s, I, R, 'wolf', g.x, g.y, FATE.reach, 4, g.id), go = young(s, g, 2);
    if (c && go.length === 2) { const id = newGroup(s, 'pack', 'hunt'); regroup(s, go, id, c.x, c.y); note(s, 'split', g.id, { to: id, n: 2, x: c.x, y: c.y }); return; }
  }
  if (!winter && g.hun < 120 && g.ad >= 2 && g.n < FATE.pack && gameNear(I, g.x, g.y, FATE.reach, -1).n >= 2 * g.n && !roll(s, g.id, 4, lawOf.birth(s, g.lead, FATE.birth.wolf))) cub(s, g, 0, 1 + roll(s, g.id, 5, 2));
}

function apexDay(s, I, R, g, r) {
  r.f = g.hun >= 180 ? (r.f | 0) + 1 : 0;
  if (r.f < FATE.famine || g.near) return;
  const sp = g.sp === 'eel' ? 'eel' : 'wyrm', reach = sp === 'eel' ? 45 : HUNGER.apex.reach, taken = [...I.G.values()].map((q) => [q.x, q.y]);
  let best = null, bv = 0;
  for (const c of openDens(s, sp, g.x, g.y, 220, taken, HABITAT.pack)) { const v = gameNear(I, c.x, c.y, reach, -1).n + stockNear(I, c.x, c.y, reach, true).length * 3 - c.d / 80; if (v > bv) { bv = v; best = c; } }
  if (best && relocate(s, g.ids, best.x, best.y)) { for (const i of g.ids) Object.assign(s.ext[i], { den: [best.x, best.y], home: [best.x, best.y] }); if (sp === 'wyrm') s.lair = [best.x, best.y]; setState(s, g.id, 'roam'); r.f = 0; note(s, 'move', g.id, { x: best.x, y: best.y }); }
}

// Un jour de jeu pour toute la vie sauvage du registre. Retourne le nombre de fiches refermées (groupes éteints).
export function stepWildFate(s, I, R) {
  const winter = s.season === 1, top = registry(s).n; let gone = 0;
  for (const g of [...I.G.values()]) {
    const r = R[g.id]; if (!r || !g.n) continue;
    r.p = [g.x, g.y];
    if (r.k === 'herd') herdDay(s, I, R, g, r, winter);
    else if (r.k === 'pack' || r.k === 'bear') predDay(s, I, R, g, r, winter);
    else if (r.k === 'apex') apexDay(s, I, R, g, r);
  }
  for (const id in R) { // plus personne : la fiche se referme (« la meute du Bois-Noir n'est plus »)
    if (+id >= top || I.G.has(+id) && I.G.get(+id).n) continue; // top : né aujourd'hui d'un groupe qui s'est scindé, I ne le connaît pas encore
    const r = R[id]; if (r.p && inView(s, r.p[0], r.p[1])) continue;
    note(s, 'gone', +id, { x: r.p ? r.p[0] : 0, y: r.p ? r.p[1] : 0, was: r.k }); if (stepWildFate.gone) stepWildFate.gone(s, r, +id); delete R[id]; gone++; // gone : ce qu'elle avait reste au foyer ou au camp (foyer_loot.js)
  }
  return gone;
}
