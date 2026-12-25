// www/src/royals.js — La famille royale (pur, 0 DOM/Three/aléa). Le roi n'est plus seul au manoir de Brumeval : sa reine (ou son prince
// consort), l'héritier adulte qui s'exerce chaque jour avec la Garde royale, un cadet qui grandit (family.js le fait vieillir). Le trésor
// verse à chacun sa bourse (ils mangent à Brumeval : l'argent retourne au bourg) ; la reine fait l'aumône aux pauvres de la capitale sur
// le parvis du temple, ce qui calme la misère sur la place (unrest.js). À la mort du roi, la couronne va au sang : l'aîné adulte, sinon
// la reine, sinon un cadet déjà grand ; à défaut, le capitaine de la Garde (crown.js). La famille suit le roi régnant : la veuve devient
// reine mère, les frères et sœurs du nouveau roi restent princes ; un usurpateur installe la sienne et l'ancienne perd son rang.
// Sauvegardé : R.fy (famille installée), ext.job ('consort', 'prince', 'dowager'), liens spouse / children / parents (famille ordinaire).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { CROWN, spawnSubject, manor, alive, kingOf, crownPay } from './crown.js';
import { yardOf } from './drill.js';
import { drillDay } from './barracks.js';
import { tradeOf } from './livelihood.js';
import { outfitNpc } from './outfit.js';
import { deriveNpcLook } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
// purse : cuivres par jour et par tête au plus, pris sur le train de la cour ; alms : aumône par pauvre ; almsMax : pauvres secourus par jour ;
// adult / teen : stades de vie (ageLife) pour régner ; heirCap : niveau que l'exercice donne à l'héritier.
export const ROYAL = Object.freeze({ purse: 3, alms: 2, almsMax: 6, adult: 3, teen: 2, heirCap: 13 });
export const ROYAL_JOBS = Object.freeze(['consort', 'prince', 'dowager']);
export const ROYAL_FR = Object.freeze({ king: ['roi', 'reine'], consort: ['prince consort', 'reine'], prince: ['prince', 'princesse'], dowager: ['prince', 'reine mère'] });
const BUSY = FL.DEAD | FL.PRISON | FL.HOSTILE | FL.CARCASS | FL.GHOST;
const free = (s, i) => alive(s, i) && !(getNpc(s, i, K).bitFlags & BUSY) && i !== s.playerIdx && !(s.ext[i] && s.ext[i].follow);
const stage = (s, i) => getNpc(s, i, K).ageLife & 7;
const years = (e) => (e.age | 0) + Math.floor((e.ageDays | 0) / 30);
export const isRoyal = (s, i) => { const e = s.ext[i]; return !!e && (e.job === 'king' || ROYAL_JOBS.includes(e.job)); };
const sexOf = (s, i) => deriveNpcLook.sexOf(getNpc(s, i, {}), s.ext[i]) & 1; // le roi n'a pas d'ext.sex : son sexe se lit au visage (npc_look), comme son nom
export const royalName = (s, i) => { const e = s.ext[i], t = e && ROYAL_FR[e.job]; return t ? t[sexOf(s, i)] : ''; };

const seatOf = () => { const T = SETTLEMENTS[CROWN.seat], l = manor(); return { T, l, house: [Math.round(l.x), Math.round(l.y)], plaza: [Math.round(T.x), Math.round(T.y) + 1] }; };
const temple = (T) => T.lots.find((q) => q.loc === 'temple') || T.lots.find((q) => q.loc === 'cemetery') || null;
const barracks = (T) => T.lots.find((q) => q.loc === 'barracks') || null;

// Où chacun passe ses journées : la reine au parvis du temple (l'aumône), l'héritier adulte dans la cour de la caserne de la Garde,
// le cadet au manoir, la reine mère au temple.
function placeOf(s, i, job) {
  const { T, l, house, plaza } = seatOf(), e = s.ext[i], tp = temple(T), bar = barracks(T);
  if (e.town !== undefined && e.town !== T.id) e.nat ??= e.town; Object.assign(e, { town: T.id, house, home: l.door, hearth: plaza });
  if ((job === 'consort' || job === 'dowager') && tp) { e.work = tp.door; e.wf = [Math.round(tp.x), Math.round(tp.y)]; }
  else if (job === 'prince' && stage(s, i) >= ROYAL.adult && bar) { const Y = yardOf(s, bar.door); e.work = Y[Math.min(Y.length - 1, 3)] || bar.door; e.wf = bar.door; }
  else { e.work = l.door; e.wf = house; }
  if (s.rt) s.rt[i] = null;
}

// Monde neuf ou vieille sauvegarde : la famille du roi s'installe une fois (reine, héritier de 19 ans, cadet de 12 ans). -> nombre de nés.
export function installRoyals(s, R) {
  if (R.fy) return 0;
  const k = kingOf(s); if (k < 0) return 0;
  R.fy = 1;
  const ke = s.ext[k], { T, l, house, plaza } = seatOf(), age = ke.age || 44, fam = ke.fam || 'de Brumeval', hh = getNpc(s, k, N).householdId;
  const base = { town: T.id, house, home: l.door, hearth: plaza, fam };
  let made = 0;
  const q = ke.spouse != null && alive(s, ke.spouse) ? -1 : spawnSubject(s, l.door[0], l.door[1], { cls: 2, level: 6, copper: 40, ext: { ...base, job: 'consort', sex: 1 - sexOf(s, k), age: age - 3, spouse: k } });
  if (q >= 0) { made++; ke.spouse = q; setNpc(s, k, { bitFlags: getNpc(s, k, N).bitFlags | FL.MARRIED }); setNpc(s, q, { bitFlags: getNpc(s, q, N).bitFlags | FL.MARRIED, householdId: hh }); placeOf(s, q, 'consort'); }
  const mom = ke.spouse != null && alive(s, ke.spouse) ? ke.spouse : -1;
  if (!(ke.children || []).some((c) => alive(s, c))) [[19, 9, 3], [12, 3, 2]].forEach(([a, lv, st], j) => {
    const c = spawnSubject(s, l.door[0], l.door[1], { cls: 1, level: lv, copper: 12, ext: { ...base, job: 'prince', sex: (hash2D(R.ke | 0, 31 + j, 7) >>> 3) & 1, age: a, kin: k, parents: mom >= 0 ? [k, mom] : [k] } });
    if (c < 0) return;
    made++; setNpc(s, c, st < 3 ? { ageLife: st, hp: 60, maxHp: 60, householdId: hh } : { householdId: hh }); if (st < 3) outfitNpc(s, c); // l'enfant n'a pas l'épée de son aîné
    (ke.children || (ke.children = [])).push(c); if (mom >= 0) (s.ext[mom].children || (s.ext[mom].children = [])).push(c);
    placeOf(s, c, 'prince');
  });
  return made;
}

// L'héritier du roi mort (crown.js, stepCrownDay.heir) : l'aîné adulte, sinon la reine, sinon le cadet adolescent le plus âgé. −1 sinon.
export function heirOf(s, R) {
  const old = R.k >= 0 ? s.ext[R.k] : null; if (!old) return -1;
  const kids = (old.children || []).filter((c) => free(s, c)).sort((a, b) => years(s.ext[b]) - years(s.ext[a]) || a - b);
  const adult = kids.find((c) => stage(s, c) >= ROYAL.adult); if (adult !== undefined) return adult;
  if (old.spouse != null && free(s, old.spouse) && stage(s, old.spouse) >= ROYAL.adult) return old.spouse;
  const teen = kids.find((c) => stage(s, c) >= ROYAL.teen); return teen !== undefined ? teen : -1;
}

// La famille du roi régnant : Map(index -> rang). Conjoint, enfants, parents vivants, frères et sœurs.
export function familyOf(s, k = kingOf(s)) {
  const out = new Map(); if (k < 0) return out;
  const ke = s.ext[k] || {};
  if (ke.spouse != null && free(s, ke.spouse)) out.set(ke.spouse, 'consort');
  for (const c of ke.children || []) if (free(s, c)) out.set(c, 'prince');
  for (const p of ke.parents || []) {
    if (!s.ext[p]) continue;
    if (free(s, p)) out.set(p, 'dowager');
    for (const c of s.ext[p].children || []) if (c !== k && free(s, c) && !out.has(c)) out.set(c, 'prince');
  }
  return out;
}

// Chaque jour (kingdom.js) : la famille suit le roi régnant, ceux qui n'en sont plus perdent leur rang. -> changements.
export function syncRoyals(s, R) {
  const k = kingOf(s); if (k < 0) return 0;
  const F = familyOf(s, k), H = seatOf().house, away = (e) => !e.house || e.house[0] !== H[0] || e.house[1] !== H[1]; let ch = 0;
  if (away(s.ext[k])) { manor.sit(s.ext[k]); if (s.rt) s.rt[k] = null; ch++; let g = 0; for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].unit === 0 && g < 2) { Object.assign(s.ext[i], manor.posts()[g++]); if (s.rt) s.rt[i] = null; } } // partie d'avant : la cour emménage au château, sa garde à la grande porte
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || i === k) continue;
    const w = F.get(i), was = ROYAL_JOBS.includes(e.job);
    if (w && e.job === 'merc') { e.nat ??= Array.isArray(e.was) ? e.was[0] : -1; for (const q of ['mcTo', 'follow', 'grp', 'lead', 'den', 'was']) delete e[q]; } // le sang l'appelle : il quitte sa compagnie (merc.js)
    if (w && e.job !== w) { delete e.unit; delete e.rank; delete e.guet; e.job = w; e.cls = w === 'prince' ? 1 : 2; placeOf(s, i, w); ch++; }
    else if (w && away(e)) { placeOf(s, i, w); ch++; }
    else if (w && w === 'prince' && stage(s, i) >= ROYAL.adult && e.work && e.home && e.work[0] === e.home[0] && e.work[1] === e.home[1]) { placeOf(s, i, w); ch++; } // le cadet a grandi : à la cour de la Garde
    else if (!w && was) { delete e.job; if (s.rt) s.rt[i] = null; ch++; s.events.push({ t: 'crown', k: 'royal_lost', idx: i, tick: s.tick }); } // déchu
  }
  return ch;
}

// Le jour de la famille (kingdom.js, après le conseil) : bourse de chacun, aumône de la reine, exercice de l'héritier.
// -> { purse, alms, up } (cuivres pris au trésor, cuivres d'aumône, niveaux pris).
export function royalsDay(s, R, cost) {
  const k = kingOf(s), out = { purse: 0, alms: 0, up: 0 }; if (k < 0) return out;
  const F = familyOf(s, k), all = [k, ...F.keys()];
  out.purse = (s.wt && s.wt.rp) | 0; if (s.wt) s.wt.rp = 0; // les bourses du jour, prises sur le train de la cour (royalsDay.purse)
  for (const [i, w] of F) if (w === 'prince' && stage(s, i) >= ROYAL.adult && drillDay(s, i, ROYAL.heirCap)) out.up++;
  const giver = [...F].find(([i, w]) => (w === 'consort' || w === 'dowager') && stage(s, i) >= ROYAL.adult);
  if (!giver || R.c < cost * CROWN.reserve) return out; // le trésor d'abord : pas d'aumône sous la réserve du conseil
  let n = 0;
  for (let j = 0; j < s.npcCount && n < ROYAL.almsMax; j++) {
    const e = s.ext[j]; if (!e || e.town !== CROWN.seat || e.site !== undefined || e.plot !== undefined || isRoyal(s, j) || !free(s, j)) continue;
    if (!((e.poor | 0) >= 2 || tradeOf(s, j) === 'beggar')) continue;
    const p = crownPay(s, R, ROYAL.alms); if (!p) break;
    setNpc(s, j, { copper: getNpc(s, j, N).copper + p, moral: Math.min(255, getNpc(s, j, N).moral + 6) }); if (e.poor) e.poor--;
    out.alms += p; n++;
  }
  if (n) s.events.push({ t: 'alms', idx: giver[0], n, c: out.alms, town: CROWN.seat, tick: s.tick });
  return out;
}

// Le train de la cour (crown.js, chaque jour) fait les bourses de la famille : part égale, ROYAL.purse au plus par tête ; le reste fait
// vivre Brumeval. Rien de plus ne sort du trésor (le conseil ne compte que la cour). -> ce qui revient au bourg.
royalsDay.purse = (s, R, paid) => {
  const k = kingOf(s); if (k < 0 || !(paid > 0)) return paid;
  const all = [k, ...familyOf(s, k).keys()], each = Math.min(ROYAL.purse, Math.floor(paid / all.length));
  for (const i of all) setNpc(s, i, { copper: getNpc(s, i, N).copper + each });
  (s.wt || (s.wt = {})).rp = each * all.length; return paid - each * all.length;
};

// Ce que dit un membre de la famille royale de lui-même (dialogues).
export function royalLine(s, i, nameOf) {
  const e = s.ext[i] || {}, k = kingOf(s), who = k >= 0 ? nameOf(k) : 'le roi';
  if (e.job === 'consort') return `${(e.sex | 0) & 1 ? 'Je suis la reine, l\'épouse' : 'Je suis l\'époux'} de ${who}. Chaque jour, je donne aux pauvres sur le parvis du temple : un royaume qui a faim gronde.`;
  if (e.job === 'dowager') return `${who[0].toUpperCase() + who.slice(1)} est de mon sang. Moi, je prie pour son règne et je donne ce que le trésor me laisse.`;
  if (e.job === 'prince') return stage(s, i) >= ROYAL.adult ? `Je suis l'aîné de ${who}. Je m'exerce chaque jour avec la Garde : un jour, la couronne sera trop lourde pour un bras faible.` : `Mon père est ${who}. On me fait lire et compter au manoir, et j'aimerais mieux tenir une épée.`;
  return '';
}
