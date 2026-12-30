// www/src/spell_out.js — La magie, 4 : un sort dans le monde, hors de toute bataille (pur, 0 DOM/Three ; s.rng). La même rune, les mêmes règles
// que dans la mêlée, et chacune sert : la Braise rallume un feu ou une torche, le Gel jette un pont sur l'eau et étouffe un incendie, la
// Bourrasque souffle les torches d'un poste et pousse ce qui roule, la Lueur suit son maître une heure, le Sommeil couche un garde, la Voix
// des morts fait dire à un corps qui l'a tué. Lancé sur un ennemi, le sort ouvre le combat. Qui le voit réagit (unease.js), et la loi du bourg juge.
//   castOut(s, i, k, src, o) -> { ok, text, what }   o : { t: cible voulue }     castOut.face [dx, dy] : devant le héros (posé par le rendu)
//   stepSpells(s)  chaque pas : la glace qui fond, les mages des bourgs et des camps qui se servent de la leur (près du héros)
//   événements : spell { out: 1, idx, sp, d, x, y, what }   thaw { x, y }
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { foes, aggress, inParty } from './relations.js';
import { enterCombat } from './combat.js';
import { sight } from './combat_env.js';
import { ignite, putEl, elAt, EL } from './combat_chem.js';
import { lightFire, extinguishFire, fireState } from './elem_phys.js';
import { isHearth } from './hearth.js';
import { placeOf } from './odd_place.js';
import { blazeNear } from './fire.js';
import { isDark, litOf, lightTorch } from './light.js';
import { objAt, pushObj } from './movables.js';
import { memOf, tell, MKEY } from './memo.js'; import { memLine } from './memo_say.js';
import { emitSound } from './npc_sense.js';
import { addOpinion } from './npc_bonds.js';
import { itemInfo, useItem } from './inventory.js';
import { iceAt } from './climate.js';
import { SPELLS, spellInfo, spellOfKey, spellsOf, spellPower, circleOf, runeWhy } from './spells.js';
import { CAST, pay, strikeWith, nearDead, castSpell } from './spell_cast.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, O = {};
// glace : cases devant soi, + par cercle ; durée (pas : 10 par minute) ; lueur ; portée d'un geste sans cible ; combien de temps un sort se remarque ; mages : un pas sur…, distance au héros
export const OUTS = Object.freeze({ ice: 4, iceUp: 2, melt: 900, glow: 600, near: 3, seen: 40, every: 50, far: 26, cone: 0.7 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)), key = (x, y) => x * 4096 + y;
const ev = (s, t, x) => s.events.push(Object.assign({ t, tick: s.tick }, x));
const dirOf = (s, i, t) => { const n = getNpc(s, i, A); if (t >= 0) { const q = getNpc(s, t, B), dx = q.gridX - n.gridX, dy = q.gridY - n.gridY, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; } return i === s.playerIdx && castOut.face ? castOut.face : [1, 0]; };
const inCone = (F, dx, dy) => { const l = Math.hypot(dx, dy); return l < 0.5 || (dx * F[0] + dy * F[1]) / l >= OUTS.cone; };

// Qui est devant lui, à portée du sort et bien en vue : le plus proche. foe : seulement un ennemi (jamais un passant par mégarde).
export function aimOut(s, i, r, foe) {
  const n = Object.assign({}, getNpc(s, i, A)), F = dirOf(s, i, -1); let best = -1, bd = r + 1;
  for (let j = 0; j < s.npcCount; j++) { if (j === i) continue; const q = getNpc(s, j, O), d = cheb(q, n); if (d >= bd || !(q.bitFlags & FL.ALIVE) || inParty(s, j) || !inCone(F, q.gridX - n.gridX, q.gridY - n.gridY)) continue; if (foe && !foes(s, i, j)) continue; if (!sight(s, n.gridX, n.gridY, q.gridX, q.gridY).clear) continue; bd = d; best = j; }
  return best;
}
const hearths = (s, n, r, f) => s.structures.find((st) => isHearth(st) && Math.max(Math.abs(st.x - n.gridX), Math.abs(st.y - n.gridY)) <= r && f(st));

const DO = {
  spark(s, i, n, F, pow) {
    const st = hearths(s, n, OUTS.near, (q) => q.out); if (st) { if (!lightFire(s, st.x, st.y, 60)) return null; delete st.out; return { what: 'hearth', x: st.x, y: st.y, text: 'Le bois mort s\'embrase d\'un coup. Le feu repart.' }; }
    const e = s.ext[i] || {}; if (isDark(s) && !litOf(s, i) && e.inv && e.inv.torch > 0) { const r = lightTorch(s, i); if (r.ok) return { what: 'torch', x: n.gridX, y: n.gridY, text: 'La torche prend entre vos doigts.' }; }
    for (let k = 1; k <= 3; k++) { const x = n.gridX + Math.round(F[0] * k), y = n.gridY + Math.round(F[1] * k); if (ignite(s, i, x, y)) return { what: 'grass', x, y, text: 'L\'herbe prend. Reculez.' }; }
    return { what: 'spark', x: n.gridX + Math.round(F[0] * 3), y: n.gridY + Math.round(F[1] * 3), text: s.weather === 2 || s.weather === 3 ? 'La pluie étouffe la flamme.' : 'Un trait de feu, et plus rien : ici, rien ne brûle.' };
  },
  ice(s, i, n, F, pow) {
    for (let k = 0; k <= OUTS.near + 1; k++) { const x = n.gridX + Math.round(F[0] * k), y = n.gridY + Math.round(F[1] * k), b = blazeNear(s, x, y, 1); if (b) { b.heat -= 22 * pow; b.helped = (b.helped | 0) + 2; ev(s, 'douse', { idx: i, x: b.x, y: b.y }); return { what: 'blaze', x: b.x, y: b.y, text: 'Le givre court sur les poutres. Le feu recule.' }; }
      if (elAt(s, x, y) === EL.FIRE) { putEl(s, x, y, EL.STEAM, 3, i); return { what: 'fire', x, y, text: 'Le feu meurt dans un souffle de vapeur.' }; } if (fireState(s, x, y)) { const st = s.structures.find((q) => isHearth(q) && q.x === x && q.y === y); extinguishFire(s, x, y, 999); if (st) st.out = 1; ev(s, 'fire_out', { x, y, camp: st ? 1 : 0, why: 'water' }); return { what: 'fire', x, y, text: 'Le foyer s\'éteint, blanc de givre.' }; } }
    const Z = s.frz || (s.frz = new Map()), L = OUTS.ice + OUTS.iceUp * Math.max(1, circleOf(s, i)), end = s.tick + OUTS.melt; let c = 0, lx = 0, ly = 0, dry = 0;
    for (let k = 1; k <= L + 2 && c < L; k++) { const x = n.gridX + Math.round(F[0] * k), y = n.gridY + Math.round(F[1] * k), v = getCell(s.grid, x, y); if ((v & 15) !== 4) { if (c && ++dry) break; continue; } if (Math.abs(F[0]) > 0.35 && Math.abs(F[1]) > 0.35 && (getCell(s.grid, x, y - Math.sign(F[1])) & 15) === 4) Z.set(key(x, y - Math.sign(F[1])), end); Z.set(key(x, y), end); c++; lx = x; ly = y; } // en biais, la glace se double : on ne coupe pas un angle
    if (!c) return { what: 'frost', x: n.gridX + Math.round(F[0] * 2), y: n.gridY + Math.round(F[1] * 2), text: 'Le sol blanchit. Il n\'y a pas d\'eau devant vous.' }; return { what: 'ice', x: lx, y: ly, n: c, text: `L'eau se fige sur ${c} pas. Pressez-vous.` };
  },
  glow(s, i, n, F, pow) { (s.ext[i] || (s.ext[i] = {})).glw = s.tick + Math.round(OUTS.glow * pow); return { what: 'glow', x: n.gridX, y: n.gridY, text: 'Une lueur blanche se pose sur votre épaule. On vous voit de loin, aussi.' }; },
  gust(s, i, n, F, pow) {
    let c = 0; for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (j === i || !e || !(e.lit > s.tick) || e.lk) continue; const q = getNpc(s, j, O); if (cheb(q, n) > SPELLS.gust.r + 3 || !inCone(F, q.gridX - n.gridX, q.gridY - n.gridY)) continue; e.tl = e.lit - s.tick; delete e.lit; c++; ev(s, 'light', { k: 'off', idx: j, x: q.gridX, y: q.gridY }); }
    if (c) return { what: 'dark', n: c, x: n.gridX + Math.round(F[0] * 3), y: n.gridY + Math.round(F[1] * 3), text: c > 1 ? `${c} torches meurent d'un coup.` : 'La torche meurt.' };
    const dx = Math.round(F[0]), dy = Math.round(F[1]); for (let k = 1; k <= 3; k++) { const o = objAt(s, n.gridX + dx * k, n.gridY + dy * k); if (!o) continue; let m = 0, r = null; while (m < 2 && (r = pushObj(s, i, objAt(s, n.gridX + dx * (k + m), n.gridY + dy * (k + m)) || o, dx, dy)).ok) m++; return { what: m ? 'push' : 'stuck', x: o.x, y: o.y, text: m ? 'Le vent l\'emporte de quelques pas.' : 'Trop lourd, ou calé : le vent passe autour.' }; }
    return { what: 'wind', x: n.gridX + dx * 3, y: n.gridY + dy * 3, text: 'Les herbes se couchent. Rien à emporter.' };
  },
  bolt(s, i, n, F, pow) { let x = n.gridX + Math.round(F[0] * 6), y = n.gridY + Math.round(F[1] * 6); for (let k = 2; k <= 6; k++) { const a = n.gridX + Math.round(F[0] * k), b = n.gridY + Math.round(F[1] * k); if ((getCell(s.grid, a, b) >> 20) & 1) { x = a; y = b; break; } } ignite(s, i, x, y); emitSound(s, x, y, 40, 'noise', i); return { what: 'bolt', x, y, text: 'Le ciel se déchire. On l\'a entendu à une lieue.' }; },
  dead(s, i, n) {
    const j = nearDead(s, n, SPELLS.dead.r) - 1; if (j < 0) return null; const q = Object.assign({}, getNpc(s, j, B)), m = memOf(s).L.filter((x) => x[1] === MKEY.kill && x[3] === j).pop(); if (!m) return { what: 'mute', x: q.gridX, y: q.gridY, d: j, text: 'Le mort ouvre les lèvres. Il ne sait pas ce qui l\'a pris.' };
    tell(s, j, i, m); return { what: 'told', x: q.gridX, y: q.gridY, d: j, by: m[2], text: `Le mort souffle : « ${memLine(s, j, m, i)}. »` };
  }
};

// Le sort k de i, hors combat. Rend { ok, text, what }.
export function castOut(s, i, k, src, o = {}) {
  const c = SPELLS[k], no = (text) => ({ ok: false, text }); if (!c || s.combat) return no('Pas ainsi : choisissez-le dans le cercle du combat.'); const n = Object.assign({}, getNpc(s, i, A)), e = s.ext[i] || {}; if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.ASLEEP) return no('');
  if (!spellsOf(s, i).some((q) => q.k === k && q.src === src)) { const w = runeWhy(s, i, k); return no(w === 'circle' ? 'La rune reste froide : elle demande un cercle plus haut.' : 'La rune reste froide : elle ne répond qu\'aux initiés de son ordre.'); }
  if (n.fatigue >= 250) return no('Vous n\'en avez plus la force.'); const harmful = /^(spark|ice|gust|bolt|leech|sleep)$/.test(k), t = o.t >= 0 ? o.t : harmful ? aimOut(s, i, c.r, !/^(leech|sleep)$/.test(k)) : -1; if (t < 0 && /^(sleep|leech)$/.test(k)) return no('Personne devant vous.'); if (k === 'dead' && !nearDead(s, n, c.r)) return no('Aucun mort assez près pour entendre.');
  const pow = spellPower(s, i, k, 0, src), F = dirOf(s, i, t); pay(s, i, k, src); if (castSpell.dud && castSpell.dud(s, i, k, src)) { ev(s, 'spell', { out: 1, idx: i, sp: k, d: -1, x: n.gridX, y: n.gridY, ok: false, dud: 1, what: 'dud' }); return { ok: true, what: 'dud', text: 'Le parchemin fume, et rien. On vous a vendu du vent.' }; }
  let r = null; emitSound(s, n.gridX, n.gridY, CAST.loud, 'noise', i); (s.wt || (s.wt = {})).spl = Object.assign(s.wt.spl || {}, { [i]: s.tick + OUTS.seen });
  if (t >= 0) { const q = Object.assign({}, getNpc(s, t, B)), was = q.bitFlags & FL.ASLEEP, h = strikeWith(s, i, k, t, pow), up = !!(getNpc(s, t, O).bitFlags & FL.ALIVE); r = { what: k === 'sleep' ? (h.hit ? 'sleep' : 'awake') : 'hit', d: t, x: q.gridX, y: q.gridY, text: k === 'sleep' ? (h.hit ? 'Ses paupières tombent. Il dort.' : 'Il secoue la tête, et vous regarde.') : k === 'leech' ? 'Sa vie passe dans vos veines.' : '' };
    if (k === 'sleep' && !h.hit && i === s.playerIdx) addOpinion(s, t, -12); if (k !== 'sleep' || (!h.hit && foes(s, i, t))) { if (up && i === s.playerIdx) { aggress(s, t); enterCombat(s, i); r.combat = 1; } } else if (h.hit && !was && castOut.wrong && !foes(s, i, t)) castOut.wrong(s, i, t, k); }
  else r = DO[k](s, i, n, F, pow) || { what: 'none', x: n.gridX, y: n.gridY, text: 'Le sort se perd.' };
  ev(s, 'spell', Object.assign({ out: 1, idx: i, sp: k, d: -1, ok: true, src }, { d: r.d ?? -1, x: r.x, y: r.y, what: r.what, by: r.by })); if (castOut.seen) castOut.seen(s, i, k, r); return { ok: true, what: r.what, text: r.text, by: r.by, combat: r.combat };
}
castOut.face = null; castOut.seen = null; castOut.wrong = null; // la loi, le voisinage (mage_order.js)

iceAt.spell = (s, x, y) => !!s.frz && s.frz.get(key(x, y)) > s.tick;
itemInfo.sp = spellInfo; useItem.cast = (s, i, kk) => Object.assign(castOut(s, i, spellOfKey(kk), kk[0] === 'r' ? 'rune' : 'scroll'), { key: kk });

// La glace fond, sauf sous les pieds de quelqu'un ; les mages se servent de ce qu'ils savent.
export function stepSpells(s) {
  if (s.frz && s.frz.size && s.tick % 10 === 0) { const on = new Set(); for (let j = 0; j < s.npcCount; j++) { const n = getNpc(s, j, O), k = key(n.gridX, n.gridY); if (s.frz.has(k)) on.add(k); } for (const [k, t] of s.frz) if (t <= s.tick + 20) { if (on.has(k)) s.frz.set(k, s.tick + 40); else if (t <= s.tick) { s.frz.delete(k); const y = ((k % 4096) + 4096 + 2048) % 4096 - 2048; ev(s, 'thaw', { x: Math.round((k - y) / 4096), y }); } } }
  if (s.tick % OUTS.every || s.combat || !(s.playerIdx >= 0)) return 0; const p = Object.assign({}, getNpc(s, s.playerIdx, A)), dark = isDark(s), rain = s.weather === 2 || s.weather === 3; let c = 0;
  for (let i = 0; i < s.npcCount && c < 2; i++) { const n = getNpc(s, i, B), e = s.ext[i]; if (i === s.playerIdx || !e || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.ASLEEP | FL.COMBAT | FL.HOSTILE) || cheb(n, p) > OUTS.far || n.fatigue > 150 || !circleOf(s, i)) continue; const L = spellsOf(s, i), has = (k) => L.some((q) => q.k === k && q.src === 'rune');
    const x = n.gridX, y = n.gridY; if (has('ice') && blazeNear(s, x, y, 6)) { const b = blazeNear(s, x, y, 6); b.heat -= 14; b.helped = (b.helped | 0) + 1; ev(s, 'spell', { out: 1, idx: i, sp: 'ice', d: -1, x: b.x, y: b.y, ok: true, what: 'blaze' }); setNpc(s, i, { fatigue: Math.min(255, n.fatigue + 10) }); c++; continue; } // la Source au feu
    if (dark && has('glow') && !(e.glw > s.tick) && !litOf(s, i) && !placeOf(s, x, y, {}).inside) { e.glw = s.tick + OUTS.glow; ev(s, 'spell', { out: 1, idx: i, sp: 'glow', d: -1, x, y, ok: true, what: 'glow' }); c++; continue; }
    if (has('spark') && !rain) { const st = hearths(s, { gridX: x, gridY: y }, OUTS.near, (q) => q.out); if (st && (hash2D(i, s.tick, s.seed) >>> 0) % 3 === 0 && lightFire(s, st.x, st.y, 60)) { delete st.out; ev(s, 'spell', { out: 1, idx: i, sp: 'spark', d: -1, x: st.x, y: st.y, ok: true, what: 'hearth' }); c++; } } }
  return c;
}
