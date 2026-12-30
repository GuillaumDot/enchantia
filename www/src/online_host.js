// www/src/online_host.js — Les invités d'une île ouverte : chacun est un être ordinaire du monde de l'hôte, tenu par un ami. Il y naît par
// la création commune (hero_start.startLife : un vagabond, sans rien de plus), il a faim, froid et sommeil (body.js), il ouvre, cueille, vole
// et se bat par les fonctions des habitants, à sa place dans la grille, et le bourg le juge comme eux (témoins, guet, geôle : pilfer_run.js,
// npc_react.js). L'hôte seul simule ; rien de ce qu'un ami envoie n'est cru sur parole : pas à pas, geste à portée ou refus.
//   openHost(s) -> s.host · closeHost(s) · guestIn(s, id, fiche) -> indice ou -1 · guestOut(s, id) (il dort hors du monde, ext.aw, jusqu'à
//   son retour) · guestSweep(s) (partie rechargée : les absents s'effacent) · guestWalk(s, id, cases, posture) · guestDo(s, id, geste) -> { ok, text }
//   stepGuests(s) à chaque pas du monde, avant les réactions (sim_core.simTick)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, dispatchIntent, hash2D } from './state.js';
import { startLife } from './hero_start.js';
import { interact, findInteraction } from './gameplay.js';
import { equipItem, unequipSlot, useItem, dropItem, setBelt, listInventory } from './inventory.js'; import { drawSet, setsOf } from './gear_sets.js'; import { openBag } from './bag_fit.js';
import { craftRecipe } from './craft_book.js';
import { strike } from './trade_deal.js';
import { npcChoose } from './interact_npc.js';
import { talkTurn } from './npc_patience.js';
import { bumpDoor } from './doors.js';
import { dragAfterStep } from './movables.js';
import { standUp } from './obj_use.js';
import { freeNear } from './flight.js';
import { roomAt, roomSpots } from './interiors.js'; import { levelOf } from './fold.js';
import { ownerOf, placeAt } from './owner.js';
import { learnPerk } from './disciplines.js';
import { stitchWound } from './sewing.js';
import { mendMarks } from './wounds.js';
import { witnesses } from './repute.js';
import { cryThief } from './pilfer_run.js'; import { draft } from './relations.js';
import { REACT } from './npc_react.js';
import { downOf } from './balance.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, Q = {}, cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
// near : cases entre l'hôte et le nouveau venu ; back : au-delà, l'ami revenu reparaît près de l'hôte ; every : pas du monde entre deux cases ;
// late : cases de retard qui font presser le pas ; hit, talk : portée d'un coup annoncé, d'une affaire ; out : minutes hors la loi pour qui frappe un habitant
export const HOST = Object.freeze({ near: 5, back: 60, every: 2, late: 5, path: 48, hit: 8, talk: 4, out: 1440 });
const now = (s) => s.day * 1440 + s.minute, on = (n) => !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.COMBAT | FL.PRISON));
const as = (s, i, f) => { const was = s.playerIdx; s.playerIdx = i; try { return f(); } finally { s.playerIdx = was; } }; // les fonctions du héros, tenues par l'invité

export function openHost(s) { guestSweep(s); return s.host || (s.host = { ids: new Map(), dirty: new Set(), base: null }); }
export function closeHost(s) { if (s.host) for (const id of [...s.host.ids.keys()]) guestOut(s, id); s.host = null; }
export function guestSweep(s) { for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.peer && e.aw === undefined && !(s.host && s.host.ids.has(e.peer))) rest(s, i); } }
function rest(s, i) { const n = getNpc(s, i, N), e = s.ext[i]; if (!(n.bitFlags & FL.ALIVE)) return void delete e.peer; standUp(s, i); e.aw = n.bitFlags & ~(FL.ASLEEP | FL.COMBAT | FL.FLEE); setNpc(s, i, { bitFlags: FL.PLAYER, posture: 0 }); if (s.react) delete s.react[i]; if (s.rt) s.rt[i] = null; }

function place(s, i) { // à quelques pas de l'hôte, jamais sur lui
  const p = getNpc(s, s.playerIdx, P), k = hash2D(i, s.tick, s.seed) >>> 0;
  for (let t = 0; t < 9; t++) { const a = ((k + t * 3) % 8) * Math.PI / 4, d = t < 8 ? HOST.near : 0, c = freeNear(s, p.gridX + Math.round(Math.cos(a) * d), p.gridY + Math.round(Math.sin(a) * d), i, 0, 0, t < 8 ? 2 : 8); if (c && (c[0] !== p.gridX || c[1] !== p.gridY)) return setNpc(s, i, { gridX: c[0], gridY: c[1] }); }
}
export function guestIn(s, id, hero) {
  const H = openHost(s); if (H.ids.has(id)) return H.ids.get(id).i; let i = s.ext.findIndex((e) => e && e.peer === id && e.aw !== undefined);
  if (i >= 0) { // il était déjà venu : sa vie reprend, avec ce qu'il a gagné ou perdu
    const e = s.ext[i], p = getNpc(s, s.playerIdx, P), cell = e.aw & FL.PRISON && e.jl !== undefined; setNpc(s, i, { bitFlags: cell ? e.aw : e.aw & ~FL.PRISON }); delete e.aw; const n = getNpc(s, i, N), r = cell && roomAt(n.gridX, n.gridY); // sa peine a pu finir sans lui
    if (r) { const c = roomSpots.jail(r, i, true); setNpc(s, i, { gridX: c[0], gridY: c[1] }); } else if (cheb(n, p) > HOST.back || levelOf(n.gridX) !== null || !freeNear(s, n.gridX, n.gridY, i, 0, 0, 0)) place(s, i);
  } else {
    const was = s.start; i = as(s, -1, () => startLife(s, hero, 1 + ((hash2D(id.length, s.npcCount, s.seed) >>> 0) % 997))); s.start = was; if (i < 0) return -1; // la même naissance que tout le monde
    setNpc(s, i, { faction: 1, bitFlags: FL.PLAYER | FL.CIVIL | FL.ALIVE }); Object.assign(s.ext[i], { peer: id, nosac: 1 }); place(s, i);
  }
  const n = getNpc(s, i, N); (s.rt || (s.rt = []))[i] = { id: n.entityId, role: 'wanderer', base: 'civil', kind: 'civil', hx: n.gridX, hy: n.gridY, act: 'busy', in: 0 };
  H.ids.set(id, { id, i, q: [], x: n.gridX, y: n.gridY, m: 0, at: 0, fix: true, bump: 0 }); H.dirty.add(i); return i;
}
export function guestOut(s, id) { const H = s.host, G = H && H.ids.get(id); if (!G) return -1; H.ids.delete(id); if (s.ext[G.i]) rest(s, G.i); H.dirty.add(G.i); return G.i; }

export function guestWalk(s, id, c, m) {
  const G = s.host && s.host.ids.get(id); if (!G || !Array.isArray(c) || c.length > HOST.path * 2) return;
  for (let k = 0; k + 1 < c.length && G.q.length < HOST.path; k += 2) if (Number.isInteger(c[k]) && Number.isInteger(c[k + 1])) G.q.push([c[k], c[k + 1]]); G.m = Number.isInteger(m) && m >= 0 && m < 3 ? m : 0;
}
function up(s, i) { const n = getNpc(s, i, N); if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); standUp(s, i); }
function step(s, G) { // une case de son chemin ; faux : on l'arrête là, son écran se recale
  const i = G.i, n = getNpc(s, i, N), [x, y] = G.q[0], dx = x - n.gridX, dy = y - n.gridY, d = Math.max(Math.abs(dx), Math.abs(dy)); if (!d) return !!G.q.shift();
  if (d > 2 || !on(n)) return false; up(s, i); if (s.react && s.react[i] && s.react[i].act === 'engage') delete s.react[i]; // il rompt le combat : l'autre décide de la suite
  if (d === 2) { if (s.blocked && s.blocked(x, y, i)) return false; setNpc(s, i, { gridX: x, gridY: y }); s.events.push({ t: 'move', idx: i, x, y, tick: s.tick }); } // une barrière enjambée (vault.js)
  else { const r = dispatchIntent(s, { type: 'move', idx: i, dx, dy }); if (!r || r.t === 'reject') return ++G.bump < 4 && !!(G.bump > 1 || bumpDoor(s, i, dx, dy)); } // la porte cède, il entre au pas suivant
  G.bump = 0; G.q.shift(); dragAfterStep(s, i, n.gridX, n.gridY); return true;
}
export function stepGuests(s) {
  const H = s.host; if (!H) return;
  for (const G of H.ids.values()) {
    const n = getNpc(s, G.i, N), e = s.ext[G.i]; if (e.pout && now(s) >= e.pout) { delete e.pout; if (n.bitFlags & FL.HOSTILE) setNpc(s, G.i, { bitFlags: (n.bitFlags & ~FL.HOSTILE) | FL.CIVIL }); } // le bourg a oublié
    if (n.gridX !== G.x || n.gridY !== G.y) { G.fix = true; G.q.length = 0; } // le monde l'a déplacé : une mêlée, une poussée, la geôle
    if (G.q.length && s.tick >= G.at && !downOf(s, G.i)) { // à terre, il attend d'être relevé (balance.js)
      G.at = s.tick + (G.q.length > HOST.late ? 1 : HOST.every); if (!step(s, G)) { G.q.length = 0; G.bump = 0; G.fix = true; } }
    const p = getNpc(s, G.i, N); G.x = p.gridX; G.y = p.gridY; if (!G.q.length && p.posture !== G.m && on(p) && !e.on) setNpc(s, G.i, { posture: G.m });
  }
}

const KEYS = ['idx', 'sidx', 'id', 'x', 'y', 'sub'], same = (a, b) => a.kind === b.kind && KEYS.every((k) => a[k] === undefined || b[k] === undefined || a[k] === b[k]);
const DO = {
  act(s, G, o) { // le geste demandé doit être de ceux que ce corps a sous la main, ici et maintenant
    const L = o.it && typeof o.it === 'object' ? findInteraction.all(s, G.i) : [], it = L.find((c) => same(c, o.it)); if (!it || it.kind === 'talk') return null;
    if (it.kind === 'attack' || (it.kind === 'beast' && o.o === 'attack')) return DO.hit(s, G, { idx: it.idx }); if (o.o && it.menu && !it.menu.some((m) => m.k === o.o)) return null;
    return { text: interact(s, null, { ...it, opt: o.o || undefined }, G.i) || '', idx: it.idx, x: it.x, y: it.y };
  },
  hit(s, G, o) { // il charge : coups, garde et reddition sont ceux des habitants entre eux (npc_react.fight)
    const t = o.idx, n = getNpc(s, G.i, N); if (!(t >= 0 && t < s.npcCount) || t === G.i) return null; const q = getNpc(s, t, Q), cb = s.combat; if (!(q.bitFlags & FL.ALIVE) || cheb(n, q) > HOST.hit) return null;
    if (cb) return q.bitFlags & FL.HOSTILE && [...cb.slots].slice(0, cb.n).includes(t) && draft(s, G.i) >= 0 ? { text: 'Tu te jettes dans la mêlée.', idx: t } : null; // son hôte se bat : il entre à ses côtés, ou reste à l'écart
    (s.react || (s.react = {}))[G.i] = { act: 'engage', tg: t, t: s.tick + REACT.engageT }; up(s, G.i);
    if (q.bitFlags & FL.CIVIL && !(q.bitFlags & (FL.HOSTILE | FL.BEAST))) { setNpc(s, G.i, { bitFlags: (getNpc(s, G.i, N).bitFlags & ~FL.CIVIL) | FL.HOSTILE }); s.ext[G.i].pout = now(s) + HOST.out; return { text: 'Tu frappes un habitant : te voilà hors la loi.', idx: t }; }
    return { text: '', idx: t };
  },
  equip: (s, G, o) => equipItem(s, G.i, o.key), strip: (s, G, o) => unequipSlot(s, G.i, o.slot), use: (s, G, o) => useItem(s, G.i, o.key), drop: (s, G, o) => dropItem(s, G.i, o.key, Math.max(1, o.n | 0)),
  belt: (s, G, o) => (o.j === 0 || o.j === 1) && (!o.key || listInventory.owned(s, G.i, o.key) > 0) ? setBelt(s, G.i, o.j, o.key || null) : null, tile: (s, G, o) => ({ ok: openBag.move(s, G.i, o.key, o.j | 0, o.x | 0, o.y | 0) }), // ceinture ; place dans le sac
  set: (s, G, o) => (o.j === undefined ? (setsOf.keep(s, G.i), { ok: true }) : o.slot ? drawSet.put(s, G.i, o.j | 0, o.slot, o.key || '') : drawSet.at(s, G.i, o.j | 0)), // les trois jeux d'armes (gear_sets.js)
  perk: (s, G, o) => (learnPerk(s, G.i, o.key) ? { ok: true } : null), stitch: (s, G) => stitchWound(s, G.i), mend: (s, G) => ({ ok: mendMarks(s, G.i, s.ext[G.i].inv).n > 0 }),
  make: (s, G, o) => as(s, G.i, () => craftRecipe(s, G.i, o.id, o.vi | 0, Math.max(1, Math.min(20, o.n | 0)))),
  deal(s, G, o) { return near(s, G, o.idx) && o.B && o.B.take && o.B.give ? { ...as(s, G.i, () => strike(s, o.idx, { take: count(o.B.take), give: count(o.B.give) })), idx: o.idx } : null; },
  chat(s, G, o) { if (!near(s, G, o.idx)) return null; hold(s, o.idx); if (talkTurn.chat(o.c)) as(s, G.i, () => talkTurn(s, o.idx, o.c, () => npcChoose(s, o.idx, o.c))); return { text: '', idx: o.idx }; },
  hold(s, G, o) { if (near(s, G, o.idx)) hold(s, o.idx); return { text: '' }; }
};
const count = (o) => Object.fromEntries(Object.entries(o).filter((q) => Number.isInteger(q[1]) && q[1] > 0)); // des quantités, rien d'autre
const near = (s, G, i) => i >= 0 && i < s.npcCount && i !== G.i && cheb(getNpc(s, i, Q), getNpc(s, G.i, N)) <= HOST.talk && !!(Q.bitFlags & FL.ALIVE);
const hold = (s, i) => { const r = s.rt && s.rt[i]; if (r) r.gvT = s.tick + 40; }; // on lui parle : il reste là
const tryDo = (f, s, G, o) => { try { return f(s, G, o); } catch (e) { return null; } }; // une demande abîmée ne casse pas l'île
export function guestDo(s, id, o) { // null : refusé (trop loin, trop tard, pas son affaire)
  const H = s.host, G = H && H.ids.get(id), f = o && Object.hasOwn(DO, o.k) ? DO[o.k] : null; if (!G || !f) return null; const n = getNpc(s, G.i, N); if (!on(n) || (n.bitFlags & FL.ASLEEP && !/^(act|hold)$/.test(o.k))) return null;
  if (n.gridX !== G.x || n.gridY !== G.y) { G.fix = true; G.q.length = 0; } while (G.q.length && step(s, G)); G.q.length = 0; const w = getNpc(s, G.i, N); G.x = w.gridX; G.y = w.gridY; // il agit d'où il est arrivé
  const e0 = s.events.length, r = tryDo(f, s, G, o); H.dirty.add(G.i); if (r && r.idx >= 0) H.dirty.add(r.idx); if (!r || r.ok === false) { G.fix = true; H.wipe = [w.gridX, w.gridY]; }
  for (const e of s.events.slice(e0)) e.pv = id; const p = getNpc(s, G.i, N); if (p.gridX !== G.x || p.gridY !== G.y) { G.fix = true; G.x = p.gridX; G.y = p.gridY; } if (r) judge(s, G.i, e0); return r && r.ok === false ? null : r;
}
function judge(s, i, e0) { // pris chez quelqu'un sous des yeux ouverts : on crie au voleur, on lui court après (pilfer_run.js)
  for (const e of s.events.slice(e0)) {
    const lamp = e.t === 'obj_take'; if ((!lamp && e.t !== 'loot') || e.idx !== i) continue; const n = getNpc(s, i, N), r = roomAt(e.x, e.y) || roomAt(n.gridX, n.gridY), town = r ? r.town : lamp ? placeAt(e.x, e.y) : -1, w = r ? ownerOf(s, { rid: r.id }, i) : { who: -1, free: town < 0 }; if (w.free) continue;
    const W = witnesses(s, n.gridX, n.gridY, i, 0, i), got = lamp ? { [e.k]: 1 } : e.got, k = Object.keys(got).filter((q) => q !== 'copper')[0]; if (W.length) cryThief(s, W[0], i, w.who >= 0 ? w.who : W[0], { n: got.copper | 0, item: k, k }, town, W.slice(1)); return;
  }
}
