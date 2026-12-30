// www/src/memo.js — Les souvenirs de la partie (pur, 0 DOM/Three/aléa). Tout acte qui marque (un meurtre, un vol, un soin, un service,
// une leçon, une promesse tenue ou trahie, une bête abattue, une morsure) devient un souvenir daté et situé : qui l'a fait (a), à qui (b),
// où (lieu de repute.js), quand, avec quelle force (w 1..9). Le gardent l'auteur, la victime, la famille de la victime (deuil, gratitude),
// les témoins présents et ceux à qui on l'a raconté (tell). Héros = PNJ : même registre, mêmes règles. Les petits souvenirs s'effacent en
// quelques jours, les forts en deux mois, les marquants (meurtre, parole trahie, vie sauvée d'un proche) durent toute la partie.
// Ce qu'on retient de quelqu'un se lit en sentiment (feelOf, -100..100) : mind_will.affOf l'ajoute, interact_npc en tire ses prix.
// Sauvegardé : s.w.mo = { v, L: [[jour, genre, a, b, lieu, force, x, ...ceux qui savent]] } (160 souvenirs au plus). a, b = index d'être
// (un humain ne réutilise jamais son emplacement) ; -1 personne ; a <= -10 : une espèce (-10 - rang dans SPECIES) pour les morsures.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { worldOf } from './climate.js';
import { placeAt } from './repute.js';
import { FAUNA_KINDS } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
// Genres de souvenirs (ordre figé : l'indice est sauvegardé ; ajouter en fin). w force de départ, keep 0 jours, 1 mois, 2 toute la partie ;
// b, kin, see : ce que la victime, ses proches, un témoin en pensent de l'auteur (sentiment, -100..100).
export const MK = Object.freeze([
  ['kill', 9, 2, -90, -70, -25], ['slay', 4, 1, 0, 0, 14], ['save', 5, 1, 45, 25, 8], ['help', 4, 1, 30, 12, 4], ['gift', 2, 0, 15, 5, 0],
  ['teach', 3, 1, 22, 4, 2], ['rob', 6, 1, -45, -20, -15], ['theft', 5, 1, -35, -12, -12], ['beat', 4, 1, -25, -10, -6], ['spare', 5, 1, 25, 10, 5],
  ['promise', 3, 1, 8, 0, 0], ['broke', 5, 2, -40, -12, -6], ['kept', 4, 1, 30, 8, 2], ['lie', 4, 1, -30, -6, -4], ['left', 5, 2, 0, -10, 0],
  ['quit', 5, 2, -15, 0, 0], ['maul', 3, 1, 0, 0, 0], ['burn', 7, 2, -60, -30, -20], ['said', 2, 1, 0, 0, 0], ['fall', 8, 2, -20, -60, -10],
  ['wed', 6, 2, 40, 10, 0], ['avenge', 6, 2, 30, 40, 10], ['wound', 3, 0, -30, -15, -6], ['fend', 2, 0, -10, 0, 4] // sang versé sans raison / à bon droit (blood_who.js)
]);
export const MKEY = Object.freeze(Object.fromEntries(MK.map((k, j) => [k[0], j])));
export const SPECIES = Object.freeze(['wolf', 'boar', 'bear', 'stag', 'wyrm', 'bandit', '', ...FAUNA_KINDS]); // rang sauvegardé : ajouter en fin ; '' (6) : une bête sans nom d'espèce (blood_who.js) ; ensuite la faune, dans l'ordre de ses fiches
export const MEMO = Object.freeze({ max: 160, wit: 3, see: 8, merge: 5, fade: [0.86, 0.975, 1], keep: 2, forget: 0.7, told: 6 });
const KIN = new Set([MKEY.kill, MKEY.save, MKEY.help, MKEY.rob, MKEY.beat, MKEY.broke, MKEY.fall, MKEY.wed, MKEY.avenge, MKEY.maul, MKEY.left, MKEY.wound]); // ce qui touche toute la famille

export function memOf(s) { const W = worldOf(s); return W.mo || (W.mo = { v: 1, L: [] }); }
export const kindOf = (m) => MK[m[1]] ? MK[m[1]][0] : '';
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, N).bitFlags & FL.ALIVE);
const human = (s, i) => i >= 0 && i < s.npcCount && !(getNpc(s, i, O).bitFlags & FL.BEAST);

// Force du souvenir m aujourd'hui (les petits s'effacent, les marquants restent).
export function strength(s, m) { const K = MK[m[1]]; return !K ? 0 : m[5] * Math.pow(MEMO.fade[K[2]], Math.max(0, s.day - m[0])); }

// Les proches de i : conjoint, enfants, parents, parent nourricier (champs de family.js).
export function kinOf(s, i) {
  const e = s.ext[i]; if (!e) return [];
  const out = [e.spouse, e.kin, e.sib, ...(e.children || []), ...(e.parents || [])].filter((j) => j != null && j >= 0 && j !== i);
  for (let j = 0; j < s.npcCount && out.length < 8; j++) { const q = s.ext[j]; if (q && j !== i && !out.includes(j) && (q.spouse === i || q.kin === i || q.sib === i)) out.push(j); }
  return out;
}
const kinTo = (s, i, b) => { const e = s.ext[i]; return !!e && b >= 0 && (e.spouse === b || e.kin === b || e.sib === b || (e.children || []).includes(b) || (e.parents || []).includes(b) || (s.ext[b] && (s.ext[b].spouse === i || s.ext[b].kin === i || s.ext[b].sib === i))); };

// Ceux qui ont vu : humains vivants et éveillés à MEMO.see cases de (x, y), hors a et b (3 au plus, les plus proches).
export function witnessesAt(s, x, y, a = -1, b = -1) {
  const W = [];
  for (let j = 0; j < s.npcCount; j++) {
    if (j === a || j === b) continue; const n = getNpc(s, j, N), d = Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
    if (d > MEMO.see || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.ASLEEP) || (n.ageLife & 7) < 2) continue;
    W.push([d, j]);
  }
  return W.sort((p, q) => p[0] - q[0]).slice(0, MEMO.wit).map((w) => w[1]);
}

// Retenir le genre k de a envers b. o = { x, y (lieu de l'acte), w (force), d, wit (témoins sûrs), x0 (détail : savoir, métier, espèce) }.
// Le même acte du même auteur envers le même être, à moins de MEMO.merge jours, renforce le souvenir au lieu d'en créer un autre.
export function remember(s, k, a, b, o = {}) {
  const ki = typeof k === 'number' ? k : MKEY[k], K = MK[ki]; if (!K || !s.w) return null; // sans monde installé, rien ne se retient (worldOf créerait s.w : repute croirait les nouvelles en route)
  if (a === b && a >= 0) return null;
  const M = memOf(s), d = o.d ?? s.day, ref = a >= 0 && a < s.npcCount ? getNpc(s, a, O) : b >= 0 && b < s.npcCount ? getNpc(s, b, O) : null;
  const x = o.x ?? (ref ? ref.gridX : 0), y = o.y ?? (ref ? ref.gridY : 0), det = o.x0 ?? 0;
  let m = M.L.find((q) => q[1] === ki && q[2] === a && q[3] === b && q[6] === det && d - q[0] <= MEMO.merge && K[2] < 2);
  const wit = (o.wit || []).concat(o.noWit ? [] : witnessesAt(s, x, y, a, b)).filter((j, z, A) => j >= 0 && j !== a && j !== b && A.indexOf(j) === z && human(s, j)).slice(0, MEMO.wit);
  const w0 = Math.max(1, Math.min(9, o.w ?? K[1])); // force de cet acte-ci (un souvenir renforcé garde la sienne)
  if (m) { m[0] = d; m[5] = Math.min(9, m[5] + 1); for (const j of wit) if (!m.includes(j, 7) && m.length < 7 + MEMO.told) m.push(j); }
  else { m = [d, ki, a, b, placeAt(x, y), w0, det, ...wit]; M.L.push(m); if (M.L.length > MEMO.max) evict(s); }
  M.v++; s._mf = null;
  if (s.events) s.events.push({ t: 'memo', k: K[0], a, b, w: m[5], tick: s.tick });
  if (remember.after) for (const f of remember.after) f(s, m, w0);
  return m;
}
remember.after = []; // écoutes f(s, m, force de l'acte) posées par d'autres modules (renown : la gloire ; lore : ce que la vie apprend ; asks_do : vœux tenus)
function evict(s) { // le plus faible s'oublie ; un souvenir marquant ne part qu'en dernier, le plus vieux d'abord
  const L = memOf(s).L; let w = -1, ws = 1e9;
  for (let j = 0; j < L.length; j++) { const m = L[j], sc = strength(s, m) + (MK[m[1]][2] === 2 ? 50 : 0) - (m[0] / 1e4); if (sc < ws) { ws = sc; w = j; } }
  if (w >= 0) L.splice(w, 1);
}

// i garde-t-il le souvenir m ? Rend son rôle : 'a' auteur, 'b' victime, 'kin' proche de la victime, 'see' témoin ou on le lui a dit, '' non.
export function holds(s, i, m) {
  if (i < 0) return '';
  if (m[2] === i) return 'a'; if (m[3] === i) return 'b';
  if (m.indexOf(i, 7) >= 7) return 'see';
  if (KIN.has(m[1]) && m[3] >= 0 && kinTo(s, i, m[3])) return 'kin';
  return '';
}
// Les souvenirs de i, les plus forts d'abord. f(m, rôle) filtre (facultatif).
export function heldBy(s, i, f = null) {
  if (!s.w || !s.w.mo) return [];
  const out = []; for (const m of s.w.mo.L) { const r = holds(s, i, m); if (r && (!f || f(m, r))) out.push(m); }
  return out.sort((p, q) => strength(s, q) - strength(s, p));
}
// Ce que i retient des actes de j (j auteur) : liste des souvenirs.
export const aboutOf = (s, i, j) => heldBy(s, i, (m) => m[2] === j);

// Sentiment de i pour j tiré de ses souvenirs (-100..100), mis en cache jusqu'au prochain souvenir.
export function feelOf(s, i, j) {
  if (!s.w || !s.w.mo || i === j) return 0;
  const C = s._mf && s._mf.v === s.w.mo.v ? s._mf : (s._mf = { v: s.w.mo.v, m: new Map(), by: null }), key = i * 4096 + j;
  if (C.m.has(key)) return C.m.get(key);
  if (!C.by) { C.by = new Map(); for (const m of s.w.mo.L) (C.by.get(m[2]) || C.by.set(m[2], []).get(m[2])).push(m); } // souvenirs par auteur, une fois par version
  let v = 0;
  for (const m of C.by.get(j) || []) { const r = holds(s, i, m); if (!r) continue; const K = MK[m[1]], c = r === 'b' ? K[3] : r === 'kin' ? K[4] : r === 'see' ? K[5] : 0; v += c * strength(s, m) / K[1]; }
  v = Math.max(-100, Math.min(100, Math.round(v))); C.m.set(key, v); return v;
}

// i raconte le souvenir m à j : j le sait désormais (6 auditeurs au plus par souvenir). Rend true si c'est du neuf pour j.
export function tell(s, i, j, m) {
  if (!m || j < 0 || holds(s, j, m) || !holds(s, i, m)) return false;
  if (m.length >= 7 + MEMO.told) m.splice(7, 1); // le plus ancien auditeur l'oublie (il en reste la rumeur)
  m.push(j); memOf(s).v++; s._mf = null; return true;
}

// Chaque nuit : ce qui s'est effacé disparaît, et ce que plus aucun vivant ne retient aussi.
export function forgetDay(s) {
  if (!s.w || !s.w.mo) return 0;
  const M = s.w.mo, n0 = M.L.length;
  M.L = M.L.filter((m) => strength(s, m) >= MEMO.forget && (alive(s, m[2]) || alive(s, m[3]) || m.slice(7).some((j) => alive(s, j)) || (KIN.has(m[1]) && kinOf(s, m[3]).some((j) => alive(s, j)))));
  if (M.L.length !== n0) { M.v++; s._mf = null; }
  return n0 - M.L.length;
}

// Torts graves entre habitants, pour qui voudrait commander un assassin (LINK fil « discrétion et assassins », PR 133 : à la fusion,
// stepAssassinsDay.wrongs = remember.wrongs). Rend [[client, cible, raison], …] ; le héros n'en est ni client ni cible (la Némésis le vise déjà).
const WRONG = Object.freeze({ kill: 6, burn: 5, rob: 5, broke: 4 });
remember.wrongs = (s, max = 4) => {
  const out = [], H = s.playerIdx; if (!s.w || !s.w.mo) return out;
  for (const m of s.w.mo.L) {
    const k = kindOf(m), t = m[2]; if (!WRONG[k] || t < 0 || t === H || !alive(s, t) || strength(s, m) < WRONG[k]) continue;
    const cl = k === 'kill' ? kinOf(s, m[3]).find((j) => j !== t && j !== H && alive(s, j)) : m[3];
    if (cl != null && cl >= 0 && cl !== H && cl !== t && alive(s, cl) && !out.some((o) => o[0] === cl && o[1] === t)) out.push([cl, t, k]);
    if (out.length >= max) break;
  }
  return out;
};
