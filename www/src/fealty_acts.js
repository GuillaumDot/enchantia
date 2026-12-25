// www/src/fealty_acts.js — Ce que la fidélité fait faire (pur, 0 DOM/Three ; aléa : hachage). Sous FEAL.leave, chaque heure, l'être
// décide une fois par jour : partir (la recrue rentre chez elle, la bête retourne au sauvage, le brigand quitte la bande, le soldat déserte)
// ou trahir, selon son tempérament et ce qui l'a éloigné (le rusé file la nuit avec une part de ta bourse, le sanguin dont tu as tué les
// proches se retourne contre toi, la bête battue montre les crocs, le brigand ambitieux renverse son chef ou vend le camp au guet).
// Au combat (relations.joins.hook), la recrue qui ne croit plus en toi se dérobe ; ton époux, tes enfants dévoués se battent à tes côtés.
// Quand le héros frappe un habitant (relations.provoke.more), ceux qui lui sont dévoués le défendent, même désarmés. Quand un suzerain
// meurt, ses dévoués le pleurent et jurent de le venger (Némésis si c'est le héros ; sinon ils savent qui a tué). Mêmes règles entre PNJ.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { remember, MKEY, MEMO, holds } from './memo.js';
import { coinText } from './money.js';
import { desert } from './army.js';
import { toCivil } from './cause_acts.js';
import { discharge } from './merc.js';
import { note } from './causes.js';
import { note as nemesisNote } from './nemesis.js';
import { FEAL, liegeOf, fealtyOf, whyOf, fyOf, alive } from './fealty.js';
import { actLine } from './fealty_lines.js';
import { fy } from './fealty_links.js';
import { draft } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const ACT = Object.freeze({ far: 12, see: 8, hush: 6, take: 0.25, cap: 500, calm: 3000, bite: 600, feud: 1, traitor: 3 });
// Penchant à trahir plutôt qu'à partir (tempérament, origine) ; une rancune (coups, vol, sang, parole trahie) y ajoute.
const BENT = { sly: 3, greedy: 2, hot: 2, grim: 2, proud: 1, bold: 1, thrifty: 1, wary: 0, curious: 0, dreamy: 0, hardy: 0, jovial: -1, gentle: -2, stoic: -2, pious: -3, loyal: -3 };
const BENT_ORI = { deserter: 1, orphan: 1, poacher: 1 }, GRUDGE = /^(beaten|robbed|kin_killed|broke|lied|cruel)$/, BRAVE = /^(bold|proud|hot|hardy|loyal|grim)$/;
const night = (s) => s.minute < 300 || s.minute >= 1320;
const dist = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
export const say = (s, i, text, to = -1, late = 0) => { if (text) s.events.push({ t: 'mate_say', idx: i, text, to, late, tick: s.tick }); }; // bulle (mate_fx.js)
const tell = (s, i, k, o = {}) => s.events.push({ t: 'fealty_act', idx: i, k, ...o, tick: s.tick }); // le héros l'apprend (fealty_fx.js)

// Trahira-t-il ? (score de penchant ; la même réponse toute la journée)
export function bentOf(s, i) {
  if (getNpc(s, i, N).bitFlags & FL.BEAST) return GRUDGE.test(whyOf(s, i, -1)) ? 3 : 0;
  const T = traitsOf(s, i); return (BENT[T.temper.k] | 0) + (BENT_ORI[T.origin.k] | 0) + (GRUDGE.test(whyOf(s, i, -1)) ? 2 : 0) + ((hash2D(i, s.day, (s.seed | 0) ^ 0xfea1) >>> 0) % 3) - 1;
}

// Chaque heure : ceux qui sont tombés sous FEAL.leave décident (une fois par jour). -> nombre d'actes.
export function stepFealtyHour(s) {
  const D = fyOf(s).done; let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const b = i * 64; if (i === s.playerIdx || s.dv.getUint8(b + 25) >= FEAL.leave || !(s.dv.getUint32(b + 32, true) & FL.ALIVE)) continue;
    if (D.get(i) === s.day || (s.combat && s.combat.slots.includes(i))) continue;
    const L = liegeOf(s, i); if (!L || L.k === 'mayor' || L.k === 'parent' || L.k === 'spouse' || L.k === 'pack' || (L.k === 'king' && (s.ext[i] || {}).unit === undefined)) continue; // l'habitant ne quitte pas son bourg : sa fidélité se lit, elle ne le chasse pas
    const r = decide(s, i, L); if (r) { D.set(i, s.day); k++; }
  }
  return k;
}

// Part ou trahit selon le lien. -> le nom de l'acte, ou '' (il attend son heure : le héros veille, il fait jour).
export function decide(s, i, L) {
  const n = getNpc(s, i, N), e = s.ext[i] || (s.ext[i] = {}), beast = !!(n.bitFlags & FL.BEAST), bent = bentOf(s, i), why = whyOf(s, i, -1);
  if (L.k === 'hero') return beast ? untame(s, i, e, bent >= ACT.traitor) : heroAct(s, i, n, e, bent, why);
  if (L.k === 'master') return fy('npc_tame', 'freePet', s, i, 'hungry') !== null ? 'wild' : '';
  if (L.k === 'chief') return bandAct(s, i, n, e, L.j, bent, why);
  if ((L.k === 'officer' || L.k === 'king') && e.unit !== undefined && s.w && s.w.rk) { remember(s, 'quit', i, L.j, { noWit: 1 }); say(s, i, actLine(s, i, 'desert')); desert(s, s.w.rk, i); return 'desert'; }
  if (L.k === 'officer' && e.guet) { delete e.guet; delete e.sgt; remember(s, 'quit', i, L.j, { noWit: 1 }); say(s, i, actLine(s, i, 'left', { j: L.j })); return 'left'; } // il rend sa pique au guet
  return ''; // l'ouvrier d'un fief : domain.js le laisse partir (gages, vivres) ; le commis : boss_day (PR 153)
}

function heroAct(s, i, n, e, bent, why) {
  const me = s.playerIdx, p = getNpc(s, me, P);
  if (bent >= ACT.traitor && why === 'kin_killed' && /^(hot|grim|proud|bold)$/.test(traitsOf(s, i).temper.k)) { // le sang des siens : il se retourne contre toi
    quit(s, i, e); e.feud = s.day + ACT.feud; nemesisNote(s, i, 'kin'); say(s, i, actLine(s, i, 'turn'), me); tell(s, i, 'turn', { why }); return 'turn';
  }
  if (bent >= ACT.traitor) { // il file, avec une part de ta bourse, quand tu ne le vois pas
    if (!(p.bitFlags & FL.ASLEEP) && dist(n, p) <= ACT.far && !night(s)) return s.minute >= 1260 ? leave(s, i, e, why) : '';
    const take = Math.min(ACT.cap, Math.floor(p.copper * ACT.take)); let what = '';
    if (take >= 3) { setNpc(s, me, { copper: p.copper - take }); setNpc(s, i, { copper: n.copper + take }); what = coinText(take); }
    else { const inv = (s.ext[me] || {}).inv || {}, worn = new Set(Object.values((s.ext[me] || {}).gear || {})), k = Object.keys(inv).find((q) => inv[q] > (worn.has(q) ? 1 : 0)); if (k) { inv[k]--; if (!inv[k]) delete inv[k]; (e.inv || (e.inv = {}))[k] = ((e.inv || {})[k] | 0) + 1; what = k; } }
    quit(s, i, e); remember(s, 'broke', i, me, { noWit: 1 }); if (what) remember(s, 'theft', i, me, { noWit: 1 });
    tell(s, i, 'betray', { what, why }); return 'betray';
  }
  return leave(s, i, e, why);
}
function leave(s, i, e, why) { quit(s, i, e); remember(s, 'quit', i, s.playerIdx, { noWit: 1 }); say(s, i, actLine(s, i, 'left', { j: s.playerIdx, why }), s.playerIdx); tell(s, i, 'left', { why }); return 'left'; }
function quit(s, i, e) { e.follow = 0; e.hired = 0; e.order = null; const n = getNpc(s, i, N); setNpc(s, i, { faction: 1, bitFlags: (n.bitFlags | FL.CIVIL) & ~FL.HOSTILE }); }

// La bête apprivoisée : elle retourne au sauvage, ou, battue, montre les crocs.
function untame(s, i, e, bite) {
  const n = getNpc(s, i, N); delete e.follow; delete e.order; e.tamed = 0;
  if (bite) { setNpc(s, i, { faction: 3, bitFlags: (n.bitFlags | FL.HOSTILE) & ~FL.ASLEEP }); e.prov = s.tick + ACT.bite; tell(s, i, 'bite'); return 'bite'; }
  setNpc(s, i, { faction: 3, bitFlags: n.bitFlags & ~FL.HOSTILE }); e.calm = s.tick + ACT.calm; tell(s, i, 'wild'); return 'wild';
}

// Le brigand : il renverse un chef plus faible, vend le camp au guet, ou quitte la bande pour rentrer chez lui.
function bandAct(s, i, n, e, chief, bent, why) {
  if (e.job === 'merc') { remember(s, 'quit', i, chief, { noWit: 1 }); say(s, i, actLine(s, i, 'left', { j: chief })); discharge(s, i); return 'left'; } // une compagnie n'a rien à vendre au guet : il raccroche
  const gid = e.grp, c = getNpc(s, chief, P);
  if (bent >= ACT.traitor && n.level > c.level && /^(proud|hot|bold|greedy|sly)$/.test(traitsOf(s, i).temper.k)) {
    for (let j = 0; j < s.npcCount; j++) { const x = s.ext[j]; if (x && x.grp === gid && alive(s, j)) x.lead = j === i ? -1 : i; }
    const r = s.w && s.w.cz && s.w.cz.g[gid]; if (r) { r.ch = i; r.lt = -1; note(s, 'coup', gid, { by: i, on: chief, won: 1 }); } // la fiche de la bande le sait, comme un coup du lieutenant (band_rank.js)
    setNpc(s, i, { loyalty: FEAL.start.chief }); remember(s, 'broke', i, chief, { noWit: 1 }); say(s, i, actLine(s, i, 'coup'), chief); return 'coup';
  }
  if (bent >= ACT.traitor) { const T = toCivil(s, i, n.gridX, n.gridY); note(s, 'betray', gid, { by: i, how: 'sold', town: T }, 2); if (s.ext[i]) s.ext[i].ob = gid; remember(s, 'broke', i, chief, { noWit: 1 }); return 'sold'; } // il a vendu le camp, comme le traître de band_view : battues et expéditions (causes, expedition.js)
  remember(s, 'quit', i, chief, { noWit: 1 }); say(s, i, actLine(s, i, 'left', { j: chief })); toCivil(s, i, n.gridX, n.gridY); return 'left';
}

// relations.joins.hook : -1 sans avis ; 0 il reste hors du combat ; 2 il se bat aux côtés de la garde (s'il y a un ennemi à repousser).
export function joinsHook(s, i, n, e) {
  const me = s.playerIdx; if (me < 0 || i === me || n.bitFlags & FL.BEAST) return -1;
  if (e.follow) {
    if (n.loyalty >= FEAL.wavering) return -1;
    const D = fyOf(s); if (D.sh !== s.tick) { D.sh = s.tick; say(s, i, actLine(s, i, 'shirk'), me); tell(s, i, 'shirk'); } // une fois par entrée en combat
    return 0;
  }
  const mine = e.spouse === me || (e.parents || []).includes(me);
  return mine && (n.ageLife & 7) >= 3 && !(n.bitFlags & FL.ASLEEP) && n.hp > n.maxHp * 0.3 && fealtyOf(s, i, me) >= FEAL.devoted ? 2 : -1;
}

// A-t-il du cran ? Le courage du moment (mettle.mettleOf, PR 154 : peur, fierté, cran) s'il est là ; sinon son tempérament.
const braveOf = (s, i) => { const m = fy('mettle', 'mettleOf', s, i); return m ? m.grit >= 0.5 && m.fear < 0.6 : BRAVE.test(traitsOf(s, i).temper.k); };
// relations.provoke.more : le héros vient de frapper d. Ceux qui lui sont dévoués (ou fidèles et braves) le défendent. -> combien.
export function rally(s, d) {
  const v = getNpc(s, d, P), me = s.playerIdx; let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === d || i === me) continue; const n = getNpc(s, i, N), f = n.bitFlags, e = s.ext[i];
    if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.ASLEEP | FL.HOSTILE) || (n.ageLife & 7) < 3 || !e || e.follow || (e.feud | 0) >= s.day || dist(n, v) > ACT.see) continue;
    const L = liegeOf(s, i), mine = (L && L.j === d) || e.spouse === d || (e.parents || []).includes(d) || ((s.ext[d] || {}).parents || []).includes(i); if (!mine) continue;
    const fv = fealtyOf(s, i, d); if (fv < FEAL.faithful || (fv < FEAL.devoted && !braveOf(s, i))) continue;
    e.feud = s.day + ACT.feud; setNpc(s, i, { bitFlags: f & ~FL.FLEE }); draft(s, i); say(s, i, actLine(s, i, 'defend', { j: d })); k++;
  }
  if (k) s.events.push({ t: 'fealty_act', idx: d, k: 'defend', n: k, tick: s.tick });
  return k;
}

// Le suzerain j est mort (tué par by, ou -1) : ses dévoués le pleurent, et jurent de le venger. -> combien.
export function orphan(s, j, by) {
  const F = fyOf(s), q = getNpc(s, j, P), id = q.entityId, me = s.playerIdx; let k = 0;
  if (q.bitFlags & FL.BEAST) return 0; // un meneur de meute ne laisse pas de dévoués qui parlent
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (i === j || !e || !alive(s, i) || (F.lg.get(i) !== id && e.lead !== j)) continue;
    const n = getNpc(s, i, N); if (n.loyalty < FEAL.devoted || n.bitFlags & FL.BEAST) continue;
    if (by >= 0 && by !== i) {
      if (by === me) nemesisNote(s, i, 'kin', n.gridX, n.gridY); // il te le fera payer (Némésis : le Vengeur)
      else know(s, i, by, j);
      say(s, i, actLine(s, i, 'avenge', { j, by })); k++;
    } else say(s, i, actLine(s, i, 'mourn', { j }));
  }
  return k;
}
function know(s, i, by, j) { // il sait qui a tué son suzerain : le souvenir du meurtre est désormais le sien
  const M = s.w && s.w.mo; if (!M) return; const m = M.L.find((q) => (q[1] === MKEY.kill || q[1] === MKEY.slay) && q[2] === by && q[3] === j);
  if (m && !holds(s, i, m) && m.length < 7 + MEMO.told) { m.push(i); M.v++; s._mf = null; }
}
