// www/src/expedition.js — Les expéditions des héros du pays (pur, 0 DOM/Three/aléa). Quand une meute, un ours ou une bande ronge un
// bourg (registre des causes, causes.js), quelqu'un finit par se lever : un héros du pays (renown.js) ou, à défaut, le plus solide et le
// plus brave. Le soir, il appelle ; ceux qui ont du cœur le suivent (d'abord ceux qui ont perdu un proche sous ces crocs, jamais ceux que
// la peur tient, scars.js). Le lendemain, ils y vont vraiment (cerveau commun, mind.js : marcher jusqu'au repaire, traquer, se battre) ;
// ils reviennent vainqueurs (la gloire vient des bêtes abattues, comme pour tous) ou on les pleure. Le héros peut se joindre à eux.
// Sauvegardé : s.w.ex = { L: [[chef, groupe, x, y, jour, phase, bourg, nombre au départ, héros | menace << 1, abattus, ...membres]], cd: { bourg: jour } }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { worldOf } from './climate.js';
import { causesOf, whereIs } from './causes.js';
import { willOf, odds } from './mind_will.js';
import { setWaypoint } from './map_data.js';
import { remember, heldBy, MKEY, SPECIES } from './memo.js';
import { scarsOf } from './scars.js';
import { say } from './mate_past.js';
import { PLACES } from './repute.js';
import { topoMark, topoNoun } from './toponym.js';
import { personOf } from './npc_names.js';
import { npcRole } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const EXP = Object.freeze({ max: 2, cool: 5, party: 3, days: 2, near: 40, reach: 80, grief: 10, lead: 6, brave: 0.55, follow: 0.45, fear: 2 });
const TAIL = { pack: 'aux-Loups', bear: 'de-l\'Ours', band: 'des-Brigands' };
const KINDS = { pack: 'les loups', bear: 'l\'ours', band: 'ces brigands' }, LGD = 'lgd'; // lgd : une bête légendaire, chassée sur ses traces (lgd_hunt.js)
const [LD, GID, X, Y, DAY, PH, TN, N0, HERO, KL] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
export function expOf(s) { const W = worldOf(s); return W.ex || (W.ex = { L: [], cd: {} }); }
const live = (s) => (s.w && s.w.ex ? s.w.ex.L : []);
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, O).bitFlags & FL.ALIVE);
const party = (X0) => [X0[LD], ...X0.slice(10)];
const rankOf = (s, i) => { const r = s.w && s.w.rn ? s.w.rn.L.find((q) => q[0] === i) : null; return r ? r[5] : 0; };
const able = (s, i, n) => npcRole(n, s.ext[i]) !== 'guard' && !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.BEAST | FL.HOSTILE)) && (n.ageLife & 7) >= 3 && (n.ageLife & 7) <= 5 && !(s.ext[i] || {}).follow && i !== s.playerIdx;
// Membres vivants du groupe gid (meute, bande).
export function groupLeft(s, gid) { let k = 0; for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (e && e.grp === gid && alive(s, j)) k++; } return k; }
// L'expédition où est i (chef ou membre), ou null.
export const expWith = (s, i) => live(s).find((X0) => party(X0).includes(i)) || null;

// Qui se lève dans le bourg tn contre la menace c (jamais le guet : son tour de garde passe avant, il ne partirait pas) : le chef, puis jusqu'à EXP.party compagnons. -> [chef, ...membres] ou null.
function muster(s, tn, c) {
  const sp = c.kind === 'band' ? 5 : SPECIES.indexOf(c.sp), C = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== tn) continue; const n = getNpc(s, i, N); if (!able(s, i, n)) continue;
    const W = willOf(s, i), f = sp >= 0 ? scarsOf(s, i).fear[sp] : 0; if (f > EXP.fear) continue;
    const grief = heldBy(s, i, (m, r) => m[1] === MKEY.maul && m[6] === sp && r !== 'see').length; // un proche, ou lui-même, sous ces crocs
    C.push({ i, W, lead: rankOf(s, i) * 30 + (n.level | 0) * 2 + W.brave * 20, sc: W.brave * 10 + grief * 6 + (n.level | 0) - f * 3, lv: n.level | 0, rk: rankOf(s, i) });
  }
  const L = C.filter((c0) => c0.W.brave >= EXP.brave && (c0.rk >= 1 || c0.lv >= EXP.lead)).sort((a, b) => b.lead - a.lead)[0]; if (!L) return null;
  const M = C.filter((c0) => c0.i !== L.i && (c0.W.brave >= EXP.follow || c0.sc >= 12)).sort((a, b) => b.sc - a.sc).slice(0, EXP.party).map((c0) => c0.i);
  return M.length ? [L.i, ...M] : null;
}

// Chaque nuit : les expéditions appelées la veille partent au matin, celles qui traînent se terminent.
export function stepExpeditionDay(s) {
  let k = 0; for (const X0 of [...live(s)]) { if (X0[PH] === 0) X0[PH] = 1; else if (s.day - X0[DAY] > EXP.days) { end(s, X0); k++; } }
  return k;
}
// Le soir (19 h) : là où une menace ronge un bourg, quelqu'un appelle à partir demain.
export function stepExpeditionCall(s) {
  if (!s.w || !s.w.cz) return 0;
  const E = expOf(s); let k = stepExpeditionCall.more ? stepExpeditionCall.more(s) : 0;
  if (E.L.length >= EXP.max) return k;
  for (const c of causesOf(s)) {
    const tn = KINDS[c.kind] && E.L.length < EXP.max ? townFor(s, c) : -1; if (tn < 0) continue;
    if (E.L.some((X0) => X0[TN] === tn || X0[GID] === c.id) || s.day - (E.cd[tn] ?? -99) < EXP.cool) continue;
    const P = muster(s, tn, c); if (!P || !enough(s, P, c.id)) continue; // à si peu, contre ça, personne ne se lève
    if (rankOf(s, P[0]) < 1 && (hash2D(c.id, s.day, s.seed | 0) >>> 0) % 2) continue; // sans héros du pays, on hésite un jour sur deux
    E.L.push([P[0], c.id, c.x, c.y, s.day, 0, tn, Math.max(1, c.n), Math.max(0, KK.indexOf(c.kind)) << 1, 0, ...P.slice(1)]); E.cd[tn] = s.day; k++;
    say(s, P[0], `${cap(KINDS[c.kind])} nous saignent. Demain à l'aube, je pars ${whereIs(c.x, c.y).text}. Qui vient avec moi ?`);
    s.events.push({ t: 'expedition', k: 'call', idx: P[0], town: tn, gid: c.id, n: P.length, tick: s.tick });
  }
  return k;
}
const cap = (t) => t[0].toUpperCase() + t.slice(1);
stepExpeditionCall.muster = muster; stepExpeditionCall.kind = (k) => KK.indexOf(k); stepExpeditionCall.more = null; // chasses aux bêtes légendaires (lgd_hunt.js)
// La troupe P a-t-elle une chance contre le groupe gid ? Les coups du plus fort d'entre eux, partagés entre tous, ne doivent pas
// coûter au chef plus de 60 % de ses PV (mind_will.odds, sans troupe encore).
function enough(s, P, gid) {
  const hp = getNpc(s, P[0], N).hp; let worst = 0;
  for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (e && e.grp === gid && alive(s, j)) worst = Math.max(worst, odds(s, P[0], j).cost); }
  return worst / P.length <= hp * 0.6;
}
// Le bourg que la menace c pousse à se lever, ou −1 : celui qu'elle vise ; sinon le lieu habité le plus proche (à EXP.reach cases), si elle
// a déjà fait du tort (méfait des 7 derniers jours) ou si l'un des leurs est tombé sous ces crocs il y a peu (souvenir de morsure).
function townFor(s, c) {
  if (c.town >= 0) return c.harm >= 1 || c.doing === 'raid' ? c.town : -1;
  let best = -1, bd = EXP.reach; for (const t of PLACES) { const d = Math.hypot(t.x - c.x, t.y - c.y) - (t.r || 0); if (d < bd) { bd = d; best = t.id; } }
  if (best < 0) return -1;
  const sp = c.kind === 'band' ? 5 : SPECIES.indexOf(c.sp), grief = !!s.w.mo && s.w.mo.L.some((m) => m[1] === MKEY.maul && m[6] === sp && s.day - m[0] <= EXP.grief);
  return c.harm >= 1 || grief ? best : -1;
}
const against = (s, X0) => (kindOf(s, X0) === LGD ? stepExpedition.foe(s, X0) : KINDS[kindOf(s, X0)]);
const KK = ['pack', 'bear', 'band', LGD], kindOf = (s, X0) => KK[X0[HERO] >> 1] || 'pack'; // héros : bit 0 (il s'est joint), bits suivants : la menace

// Chaque heure : une expédition en route est-elle finie ? (groupe anéanti, ou plus personne pour se battre).
export function stepExpedition(s) {
  let k = 0;
  for (const X0 of [...live(s)]) if (X0[PH] === 1 && ((kindOf(s, X0) === LGD ? stepExpedition.gone(s, X0) : groupLeft(s, X0[GID]) === 0) || !party(X0).some((i) => alive(s, i)))) { end(s, X0); k++; }
  return k;
}
function end(s, X0) {
  const E = expOf(s), kd = kindOf(s, X0), left = groupLeft(s, X0[GID]), kl = X0[KL] | 0, P = party(X0).filter((i) => alive(s, i)), dead = party(X0).length - P.length;
  const lg = kd === LGD, won = lg ? stepExpedition.won(s, X0) : kl >= Math.max(1, Math.ceil(X0[N0] / 2)) || (left === 0 && kl > 0), r = won ? 'won' : dead ? 'lost' : 'fled';
  E.L.splice(E.L.indexOf(X0), 1); E.cd[X0[TN]] = s.day;
  if (won) for (const a of P) for (const b of P) if (a !== b) remember(s, 'help', a, b, { w: 3, noWit: 1 }); // frères d'armes
  if (won && X0[HERO] & 1 && alive(s, s.playerIdx)) for (const b of P) remember(s, 'help', s.playerIdx, b, { w: 5, noWit: 1 });
  if (r !== 'fled') topoMark(s, X0[X], X0[Y], (x, y) => topoNoun(s, x, y, won ? (lg ? 'de-la-Bête' : TAIL[kd] || 'aux-Loups') : 'des-Braves'), won ? MKEY.slay : MKEY.maul, X0[LD], -1); // l'endroit garde le souvenir du combat
  const L = alive(s, X0[LD]) ? X0[LD] : P[0];
  if (L >= 0) say(s, L, (lg && stepExpedition.word(s, X0, r)) || (won ? 'C\'est fini. Ils ne reviendront plus nous saigner.' : dead ? 'On n\'était pas assez… Ils sont restés là-bas.' : (lg ? 'Elle nous a échappé.' : 'Ils nous ont échappé.') + ' Ce n\'est que partie remise.'));
  if (lg && stepExpedition.end) stepExpedition.end(s, X0, r, P, dead);
  s.events.push({ t: 'expedition', k: r, idx: X0[LD], town: X0[TN], gid: X0[GID], dead, left, kills: kl, tick: s.tick });
}
// Écoute du cœur (life_tick) : une bête ou un brigand du groupe visé tombe sous les coups de la troupe (ou du héros qui s'est joint) :
// on compte, et l'endroit du combat devient celui de l'expédition (le lieu qu'on baptisera).
export function countKill(s, e) {
  if (e.t !== 'death' || !(e.by >= 0) || !live(s).length) return 0; const g = (s.ext[e.idx] || {}).grp; if (g === undefined) return 0;
  const X0 = live(s).find((x) => (kindOf(s, x) === LGD ? x[N0] === e.idx : x[GID] === g) && x[PH] === 1 && (party(x).includes(e.by) || (e.by === s.playerIdx && x[HERO] & 1))); if (!X0) return 0;
  const q = getNpc(s, e.idx, O); X0[KL] = (X0[KL] | 0) + 1; X0[X] = q.gridX; X0[Y] = q.gridY; return 1;
}
// Où est le groupe gid maintenant (centre de ses membres vivants), ou null.
function groupAt(s, gid) {
  let x = 0, y = 0, k = 0; for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (!e || e.grp !== gid || !alive(s, j)) continue; const q = getNpc(s, j, O); x += q.gridX; y += q.gridY; k++; }
  return k ? [Math.round(x / k), Math.round(y / k)] : null;
}
// mind_will.odds.share : en troupe, les coups de la bête se partagent entre ceux qui se battent côte à côte (à 12 cases).
export function raidShare(s, i) {
  const X0 = expWith(s, i); if (!X0 || X0[PH] !== 1) return 1; const n = getNpc(s, i, N); let k = 0;
  for (const j of party(X0)) { if (!alive(s, j)) continue; const q = getNpc(s, j, O); if (Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY)) <= 12) k++; }
  return Math.max(1, k);
}

// mind_goals (chooseGoal.more) : le jour du départ, chef et compagnons marchent jusqu'aux bêtes, s'attendent une demi-heure, puis traquent.
export function expeditionGoal(s, i, M) {
  const X0 = expWith(s, i); if (!X0 || X0[PH] !== 1 || (M && M.raid === s.day)) return null; if (kindOf(s, X0) === LGD) return expeditionGoal.lgd ? expeditionGoal.lgd(s, i, X0) : null; const g = groupAt(s, X0[GID]) || [X0[X], X0[Y]];
  return { k: 'raid', sc: 90, S: [{ k: 'go', x: g[0], y: g[1], r: 10 }, { k: 'wait', min: 30 }, { k: 'hunt', gid: X0[GID] }, { k: 'hunt', gid: X0[GID] }, { k: 'hunt', gid: X0[GID] }, { k: 'hunt', gid: X0[GID] }], o: { mem: 'raid' } };
}
// scars.preyOfStep.more : les bêtes (ou brigands) du groupe visé, à portée de celui qui traque, la plus proche d'abord.
export function expeditionPrey(s, i, st) {
  if (st.gid === undefined) return []; const n = getNpc(s, i, N), out = [];
  for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (!e || e.grp !== st.gid || !alive(s, j)) continue; const q = getNpc(s, j, O), d = Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY)); if (d <= EXP.near) out.push([d, j]); }
  return out.sort((a, b) => a[0] - b[0]).map((p) => p[1]);
}
// scars.daresMem.party : en troupe, on ose davantage.
export const inRaid = (s, i) => { const X0 = expWith(s, i); return (inRaid.more && inRaid.more(s, i)) || !!X0 && X0[PH] === 1 && (kindOf(s, X0) === LGD ? 2.4 : true); }; // une bête légendaire : ils sont venus pour elle

// Dialogue : se joindre à l'expédition de i (chef ou membre), tant qu'elle n'est pas rentrée.
export function expChoices(s, i) {
  const X0 = expWith(s, i); if (!X0 || X0[HERO] & 1) return [];
  return [{ k: 'exp:join', label: `Je viens avec vous contre ${against(s, X0)}.` }];
}
export function expChoose(s, i, k) {
  if (k !== 'exp:join') return null; const X0 = expWith(s, i); if (!X0) return { text: 'C\'est fini, maintenant.' };
  X0[HERO] |= 1; if (kindOf(s, X0) === LGD && stepExpedition.join) stepExpedition.join(s, X0); setWaypoint(s, X0[X], X0[Y], 'Expédition');
  s.events.push({ t: 'expedition', k: 'join', idx: X0[LD], town: X0[TN], tick: s.tick });
  return { text: X0[PH] === 0 ? `Bien ! Une lame de plus. On part à l'aube, ${whereIs(X0[X], X0[Y]).text} : je te l'ai marqué.` : `Alors suis-nous, c'est ${whereIs(X0[X], X0[Y]).text}. Je te l'ai marqué.`, close: false };
}
// Ce qu'il dit de ce qu'il fait (mind.mindLine.more, chatOf) : l'expédition.
export function expLine(s, i) {
  const X0 = expWith(s, i); if (!X0) return '';
  const who = X0[LD] === i ? 'je mène' : `${personOf(s, X0[LD]).first} mène`;
  return X0[PH] === 0 ? `Demain, ${who} une expédition contre ${against(s, X0)}, ${whereIs(X0[X], X0[Y]).text}.` : `On est en expédition contre ${against(s, X0)} : ${who} la troupe.`;
}
