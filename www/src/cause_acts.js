// www/src/cause_acts.js — Les gestes du monde hors de la vue du héros (pur, 0 DOM/Three/aléa) : une bête dévorée, un petit qui naît,
// une meute qui change de territoire, un paysan ruiné qui rejoint une bande, un brigand qui déserte. Rien ne se fait sous les yeux du
// joueur (la bulle de 24 cases reste à eco_hunt / npc_routine) : on ne téléporte jamais un être qu'il voit, ni vers un lieu qu'il voit.
// Une naissance reprend d'abord la place d'une bête morte et enterrée (de même espèce si possible) : la sauvegarde ne grossit pas à
// chaque portée, et le monde peut vivre des centaines de jours sous le plafond (SIM.NPC_MAX).
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc } from './state.js';
import { checkClearance, getCell } from './grid.js';
import { townNear, TOWNS } from './habitat.js';
import { zoneGraph } from './zone_graph.js';

const FL = MATH_CAPS.FLAGS, N = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M + 8, GONE = FL.ALIVE | FL.DEAD | FL.CARCASS | FL.PLAYER;
const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2], [3, 0], [0, 3], [-3, 0], [0, -3]];
const SPARE = { prey: 1, raid: 1, farmer: 1, hunter: 1 }; // une bête légendaire ne tombe pas au hasard d'un piège ou d'une meute : il faut une chasse (lgd_hunt.js) ou le héros
export const blank = () => ({ perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

// (x, y) est-il sous les yeux du héros (bulle de simulation fine + marge) ?
export function inView(s, x, y, pad = 0) {
  if (s.playerIdx < 0 || inView.shut) return false; const b = s.playerIdx * 64;
  return Math.abs(s.dv.getInt16(b + 4, true) - x) <= NEAR + pad && Math.abs(s.dv.getInt16(b + 6, true) - y) <= NEAR + pad;
}
inView.shut = 0; // 1 : le héros dort, on rejoue ces heures sans lui (ost_tick.pass)
const forget = (s, i) => { for (const k of ['eco', 'react', 'th', 'hug']) if (s[k]) delete s[k][i]; if (s.rt && s.rt[i]) s.rt[i] = undefined; };

// Le groupe gid (membres vivants ids) se donne un chef : le premier adulte ; les autres le suivent (npc_routine : ext.lead).
export function relead(s, ids) {
  let L = -1, ls = -1;
  for (const i of ids) { const n = getNpc(s, i, N), st = n.stage | 0; if (n.bitFlags & FL.ALIVE && st > ls) { L = i; ls = st; } }
  for (const i of ids) if (s.ext[i]) s.ext[i].lead = i === L ? -1 : L;
  return L;
}

// Mort hors de vue. eaten : la bête est dévorée sur place (il n'en reste rien : sa place est libre pour une naissance) ; sinon un
// corps (carcasse pour une bête : les charognards et le héros la trouveront). L'événement porte late (pas d'animation de chute),
// off (hors de vue) et g (le groupe qui a tué), jamais by : personne ne gagne d'expérience pour une mort qu'il n'a pas causée.
export function slay(s, i, cause, gid = -1, eaten = true) {
  const n = getNpc(s, i, N), f = n.bitFlags, e = s.ext[i]; if (!(f & FL.ALIVE) || f & FL.PLAYER || (e && e.lgd && SPARE[cause])) return false;
  const grp = e && e.grp, k = e && e.kind;
  if (eaten && f & FL.BEAST) { setNpc(s, i, { hp: 0, stateTimer: 0, gridX: 0, gridY: 0, bitFlags: f & ~(GONE | FL.COMBAT | FL.FLEE | FL.ASLEEP | FL.HOSTILE) }); s.ext[i] = blank(); if (k) s.ext[i].kind = k; }
  else setNpc(s, i, { hp: 0, stateTimer: 0, actionAnim: 4, bitFlags: (f & ~(FL.ALIVE | FL.COMBAT | FL.FLEE | FL.ASLEEP)) | FL.DEAD | (f & FL.BEAST ? FL.CARCASS : 0) });
  forget(s, i);
  if (grp !== undefined) { const ids = []; for (let j = 0; j < s.npcCount; j++) if (s.ext[j] && s.ext[j].grp === grp && j !== i) ids.push(j); if (ids.some((j) => s.ext[j].lead === i)) relead(s, ids); }
  s.events.push({ t: 'death', idx: i, cause, late: 1, off: 1, g: gid, tick: s.tick });
  return true;
}
slay.prey = (s, ids) => ids.filter((i) => !(s.ext[i] && s.ext[i].lgd)); // ceux qu'une chasse hors de vue peut prendre : jamais la légende (la meute se nourrissait d'elle sans la tuer, et son groupe la perdait)

function freeCell(s, x, y) { // case dégagée près de (x, y), lue sans générer de chunk
  const was = s.grid.sparse; if (!was) getCell.sparse(s.grid, true);
  let at = null;
  for (const [dx, dy] of RING) { const xx = x + dx, yy = y + dy; if (!(s.blocked && s.blocked(xx, yy)) && checkClearance(s.grid, xx, yy, 1)) { at = [xx, yy]; break; } }
  if (!was) getCell.sparse(s.grid, false);
  return at;
}

// Un être de plus en (x, y) : npc (champs de l'état chaud, bitFlags compris), extra (fiche ext). Une bête reprend la place d'une bête
// de même espèce enterrée s'il y en a une. Retourne son index, ou -1 (pas de place, ou lieu sous les yeux du héros).
export function bring(s, x, y, npc, extra = {}) {
  if (inView(s, x, y)) return -1;
  const at = freeCell(s, x, y); if (!at) return -1;
  let i = -1, any = -1;
  if (npc.bitFlags & FL.BEAST) for (let j = 0; j < s.npcCount && i < 0; j++) { // même espèce d'abord (même modèle), sinon toute place de bête libre
    const f = s.dv.getUint32(j * 64 + 32, true), e = s.ext[j];
    if (!(f & FL.BEAST) || f & GONE || (e && (e.tamed || e.follow || e.cart))) continue;
    if (s.dv.getUint8(j * 64 + 27) === (npc.beastVar | 0) && (e && e.kind) === extra.kind) i = j; else if (any < 0) any = j;
  }
  if (i < 0) i = any; // sinon la place d'un cerf enterré accueille un louveteau (main.js refait le modèle) : moins de places, boucles plus courtes
  if (i >= 0) {
    new Uint8Array(s.npcBuf, i * 64, 64).fill(0); forget(s, i);
    setNpc(s, i, { entityId: i + 1, hp: 80, maxHp: 80, moral: 128, loyalty: 128, ageLife: 3, level: 1, bodyFat: 100, bodyFitness: 100, zone: 1, ...npc, gridX: at[0], gridY: at[1] });
    setNpc(s, i, { bitFlags: npc.bitFlags | FL.ALIVE });
    for (const e of s.ext) if (e && e.lead === i) e.lead = -1;
    s.events.push({ t: 'spawn', idx: i, again: 1, tick: s.tick });
  } else i = dispatchIntent(s, { type: 'spawn', npc: { zone: 1, ...npc, gridX: at[0], gridY: at[1] } });
  if (i >= 0) { s.ext[i] = Object.assign(blank(), extra); zoneGraph.stamp(s, i); } // sa zone, dès qu'il est posé
  return i;
}
bring.free = freeCell;

// Le groupe (ids) gagne un nouveau gîte (x, y) : chacun y est porté s'il n'est pas sous les yeux du héros. Retourne le nombre déplacé.
export function relocate(s, ids, x, y, camp = false) {
  if (inView(s, x, y)) return 0;
  let k = 0;
  ids.forEach((i, m) => {
    const n = getNpc(s, i, N), e = s.ext[i]; if (!e || !(n.bitFlags & FL.ALIVE) || inView(s, n.gridX, n.gridY)) return;
    const a = (m / Math.max(1, ids.length)) * Math.PI * 2, r = camp ? 2 : m ? 1 : 0, at = freeCell(s, Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r)); if (!at) return;
    setNpc(s, i, { gridX: at[0], gridY: at[1], bitFlags: n.bitFlags & ~(FL.FLEE | FL.COMBAT) }); forget(s, i); zoneGraph.stamp(s, i);
    e.den = [x, y]; e.home = at; if (camp) e.hearth = [x, y]; k++;
  });
  return k;
}

// Un habitant ruiné (ou un déserteur) devient brigand de la bande gid : on garde de quoi le rendre à sa vie d'avant (ext.was).
export function toOutlaw(s, i, gid, den, work) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (!e || !(n.bitFlags & FL.ALIVE)) return false;
  if (e.town !== undefined || e.house) e.was = [e.town ?? -1, e.house || null, e.work || null, e.cls | 0, e.job || ''];
  for (const k of ['town', 'house', 'wf', 'job', 'site']) delete e[k];
  Object.assign(e, { grp: gid, den, hearth: den, home: [den[0] + (i % 3) - 1, den[1] + ((i >> 2) % 3) - 1], work: work || den, lead: -1, bj: s.day }); // bj : jour d'entrée (recrue sept jours, band_rank.js)
  setNpc(s, i, { faction: 2, bitFlags: (n.bitFlags & ~(FL.CIVIL | FL.EMPLOYEE)) | FL.HOSTILE });
  forget(s, i);
  if (!inView(s, n.gridX, n.gridY)) relocate(s, [i], den[0], den[1], true);
  return true;
}
// Le brigand i quitte sa bande : il rentre chez lui s'il a encore un chez-lui, sinon il mendie au bourg le plus proche.
export function toCivil(s, i, x, y) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (!e || !(n.bitFlags & FL.ALIVE)) return -1;
  const w = Array.isArray(e.was) ? e.was : null, T = (w && TOWNS.find((t) => t.id === w[0])) || (townNear(x, y, null) || {}).T; // ext.was vaut 'soldier' pour un déserteur (army.js) : pas de vie d'avant à rendre
  for (const k of ['grp', 'den', 'lead', 'was', 'hearth', 'site']) delete e[k]; if (e.job === 'merc') delete e.job;
  setNpc(s, i, { faction: 1, bitFlags: (n.bitFlags & ~FL.HOSTILE) | FL.CIVIL });
  forget(s, i);
  if (!T) return -1;
  const plaza = [Math.round(T.x), Math.round(T.y) + 1];
  if (T.id !== (w ? w[0] : e.town ?? -1)) e.nat ??= w ? w[0] : e.town ?? -1; e.town = T.id; e.hearth = plaza; // e.nat : son premier bourg (npc_story, voice_id)
  if (w && w[1]) Object.assign(e, { house: w[1], home: w[1], work: w[2] || w[1], cls: w[3] }, w[4] ? { job: w[4] } : {});
  else Object.assign(e, { home: plaza, work: plaza, job: 'beggar' }); // plus rien : il quémande sur la place (fil « royaume vivant »)
  if (!inView(s, n.gridX, n.gridY) && !inView(s, e.home[0], e.home[1])) { const at = freeCell(s, e.home[0], e.home[1]); if (at) setNpc(s, i, { gridX: at[0], gridY: at[1] }); }
  return T.id;
}
