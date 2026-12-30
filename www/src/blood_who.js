// www/src/blood_who.js — Qui a fait couler le sang, et si c'était bien ou mal (pur, 0 DOM/Three/aléa). Chaque coup qui porte sur un
// humain (ou sur la bête de quelqu'un) devient un souvenir daté de memo.js : l'auteur, la victime, et ceux qui l'ont vu (les habitants
// à portée de vue de repute.witnesses : murs, nuit, lanternes ; la famille le sait comme pour un coup). Le souvenir porte le jugement
// du moment : 'wound' (sang versé sans raison : brute, brigand, agresseur) ou 'fend' (à bon droit : on repousse un brigand ou une bête,
// on rend le coup reçu, la garde arrête un recherché). Une bête sauvage laisse 'maul' au nom de son espèce ; la bête de quelqu'un
// engage son maître. Héros = PNJ : même écoute, mêmes règles. Lu par blood_seen.js (qui sait quoi), blood_talk.js (le dialogue),
// et par tout ce qui lit memo (sentiments, veillées, avis). justOf.hook : le fil des lois et de la morale peut trancher à la place.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { beastKind } from './herd.js';
import { remember, holds, MKEY, SPECIES } from './memo.js';
import { inParty, isFeud, foes } from './relations.js';
import { soc, placeAt, witnesses } from './repute.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {}, D = {}, E0 = Object.freeze({});
export const BLOOD = Object.freeze({ days: 1, first: 1, beastW: 2, law: 2, see: 8 }); // jours où l'on se souvient d'où vient le sang frais ; qui a frappé le premier ; force d'une morsure ; gravité d'un dossier qui fait d'un homme un recherché ; cases où le héros voit le coup
export const BLOOD_KINDS = Object.freeze([MKEY.wound, MKEY.fend, MKEY.beat, MKEY.maul]);
const cls = (n, e) => ((e.cls ?? n.primaryDisc) & 7);
const outlaw = (n) => !!(n.bitFlags & FL.HOSTILE) || n.faction >= 2;
const owned = (e) => !!e && (e.follow || e.tamed || e.farm !== undefined || e.mst !== undefined || e.cart !== undefined);
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// L'auteur tel qu'on le retient : un humain (son index), le maître de la bête apprivoisée, ou l'espèce sauvage (-10 - rang ; -16 : une bête).
export function authorOf(s, a) {
  if (!(a >= 0) || a >= s.npcCount) return -1;
  const n = getNpc(s, a, A); if (!(n.bitFlags & FL.BEAST)) return a;
  const e = s.ext[a] || E0;
  if (e.mst !== undefined && e.mst >= 0) return e.mst;
  if (e.follow || e.tamed) return s.playerIdx;
  if (owned(e)) return -1; // bétail, cheval attelé : un coup de sabot n'est la faute de personne
  const q = SPECIES.indexOf(beastKind(n, e)); return -10 - (q >= 0 ? q : 6);
}

// d a-t-il frappé a le premier, sans raison (souvenir d'un coup injuste de d sur a, d'hier ou d'aujourd'hui) ? Un coup rendu ('fend')
// ne compte pas : celui qui riposte ne devient pas l'agresseur, et l'agresseur qui frappe encore n'est pas en train de se défendre.
export function struckFirst(s, d, a) {
  if (!s.w || !s.w.mo) return false;
  for (const m of s.w.mo.L) if (m[2] === d && m[3] === a && s.day - m[0] <= BLOOD.first && (m[1] === MKEY.wound || m[1] === MKEY.beat)) return true;
  return false;
}

// d est-il recherché, là où se tient a (le héros : dossier grave ouvert dans ce lieu, ou tête mise à prix) ?
export function wantedHere(s, d, a) {
  if (d !== s.playerIdx) return outlaw(getNpc(s, d, D));
  const n = getNpc(s, a, A), L = soc(s).law[placeAt(n.gridX, n.gridY)];
  return (L && L[0] >= BLOOD.law) || getNpc(s, d, D).bountyOrDebt > 0;
}

// a frappe d : bien (1), ni bien ni mal (0 : une bête, un accident), mal (-1). Lu au moment du coup ; justOf.hook tranche s'il est posé.
export function justOf(s, a, d) {
  if (foes.enemy(s, a, d)) return 1; // soldats de deux bourgs en guerre
  if (justOf.hook) { const r = justOf.hook(s, a, d); if (r === 1 || r === 0 || r === -1) return r; }
  if (!(a >= 0) || a >= s.npcCount) return 0;
  const n = getNpc(s, a, A), v = getNpc(s, d, D), ea = s.ext[a] || E0;
  if (n.bitFlags & FL.BEAST) return 0;
  if (v.bitFlags & FL.BEAST) return owned(s.ext[d]) ? -1 : 1; // la bête sauvage qu'on repousse ; la bête de quelqu'un, c'est son bien
  if (outlaw(n)) return outlaw(v) ? 0 : -1; // entre brigands, ça ne regarde personne ; un brigand qui frappe a toujours tort
  if (outlaw(v)) return 1;
  if (struckFirst(s, d, a)) return 1; // il a frappé le premier : on se défend
  if (inParty(s, a) && isFeud(s, d)) return -1; // il en veut au héros pour une faute : il est dans son droit
  if (cls(n, ea) === 0 && n.faction === 1 && wantedHere(s, d, a)) return 1; // la garde arrête un recherché
  return -1;
}
justOf.hook = null; // posé par installLaws (law_tick.js) : soul_feed.bloodRight(s, a, d) -> 1 | 0 | -1 (undefined : on garde la règle d'ici)

// Ceux qui ont vu le coup, les plus proches d'abord : le héros s'il est là (héros = PNJ), puis les habitants. Ils sauront qui.
function seenBy(s, a, d, v) {
  const W = witnesses(s, v.gridX, v.gridY, d, 0, a >= 0 && a < s.npcCount ? a : -1).filter((i) => i !== a);
  W.sort((i, j) => cheb(getNpc(s, i, N), v) - cheb(getNpc(s, j, N), v));
  const p = s.playerIdx; if (p >= 0 && p !== a && p !== d && getNpc(s, p, N).bitFlags & FL.ALIVE && cheb(getNpc(s, p, N), v) <= BLOOD.see) W.unshift(p);
  return W;
}

// Le coup de a sur d qui a porté (dégâts déjà retirés) : le souvenir posé, ou null.
export function bloodHit(s, a, d) {
  if (!s.w || a === d || !(d >= 0) || d >= s.npcCount) return null;
  const v = getNpc(s, d, D); if (!(v.bitFlags & FL.ALIVE)) return null; // un coup qui tue : le meurtre passe par l'événement 'death'
  if (v.bitFlags & FL.BEAST && !owned(s.ext[d])) return null; // gibier, bête sauvage : la chasse ne laisse pas de rancune
  const au = authorOf(s, a); if (au === -1 || au === d) return null;
  const W = seenBy(s, a, d, v);
  if (au <= -10) return remember(s, 'maul', au, d, { x0: -10 - au, w: BLOOD.beastW, wit: W, noWit: 1 });
  if (s.w.mo && s.w.mo.L.some((m) => m[1] === MKEY.beat && m[2] === au && m[3] === d && m[0] === s.day)) return null; // déjà retenu comme coup porté par le héros (repute.commit)
  const j = justOf(s, au, d);
  if (j > 0 && outlaw(v) && !W.length) return null; // un brigand repoussé loin de tout : nul ne le saura (sa rancune passe par nemesis.js)
  if (outlaw(v) && outlaw(getNpc(s, au, A))) return null;
  return remember(s, j > 0 ? 'fend' : 'wound', au, d, { wit: W, noWit: 1 });
}

// Écoute des événements du cœur (s.taps) : coups au but du combat, coups hors combat (morsure, rixe), dégâts portés par quelqu'un.
export function feedBlood(s, ev) {
  let k = 0;
  for (const e of ev) {
    if ((e.t !== 'hit' && e.t !== 'scuffle') || !(e.dmg > 0) || e.dead || !(e.a >= 0)) continue;
    if (e.t === 'scuffle' && authorOf(s, e.a) <= -10 && !(getNpc(s, e.d, D).bitFlags & FL.BEAST)) continue; // la morsure hors combat : memo_feed la retient déjà
    if (bloodHit(s, e.a, e.d)) k++;
  }
  return k;
}

// Le souvenir qui dit d'où vient le sang de v (le plus récent : aujourd'hui ou hier), ou null.
export function bloodOf(s, v) {
  if (!s.w || !s.w.mo) return null;
  let best = null;
  for (const m of s.w.mo.L) if (m[3] === v && BLOOD_KINDS.includes(m[1]) && s.day - m[0] <= BLOOD.days && (!best || m[0] > best[0] || (m[0] === best[0] && m[5] > best[5]))) best = m;
  return best;
}

// Ce que w sait du sang de v : { m, a (auteur, -1 inconnu), how ('a' c'est lui, 'b' la victime, 'see' vu ou on le lui a dit, 'kin' la
// famille, '' il ne sait pas, 'none' personne ne sait : une chute, un accident), j (1 à bon droit, 0 une bête, -1 sans raison) }.
export function knowOf(s, w, v) {
  const m = bloodOf(s, v); if (!m) return { m: null, a: -1, how: 'none', j: 0 };
  const r = holds(s, w, m), j = m[1] === MKEY.fend ? 1 : m[1] === MKEY.maul ? 0 : -1;
  return r ? { m, a: m[2], how: r, j } : { m, a: -1, how: '', j };
}
