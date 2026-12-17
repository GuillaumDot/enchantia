// www/src/impress_links.js — Branche le premier regard, la peur, la fierté et le courage, les actes et les progrès sur la vie des êtres (pur,
// appelé une fois par sim_core.installSim). L'apparence et ce qu'on sait de l'autre pèsent sur l'affinité entre habitants (mind_will.affOf :
// prix entre eux, soins, quel voisin on aide), sur la cour (family.courtNpc), sur ce que les passants se disent (npc_cross) ; la peur, la
// fierté et le cran se voient dans le port (bearing.js) et pèsent dans le jugement avant de se battre, de céder ou de fuir (judge.js) ;
// le brigand guette la belle mise et la proie qui tremble (judge.wantOf). Les témoins réagissent aux exploits, à la bonté et aux progrès
// (acclaim.js : memo.remember.after, s.taps). Les bêtes aussi ont peur, aiment et sont fières (beast_heart.js) : leur corps le montre
// (life_anim), la terrifiée fuit et l'amadouée n'attaque pas qui la nourrit (beast_mood), le prédateur flaire la peur (judge.wantOf),
// on le lit en la caressant (interact_beast). La provenance des armes vient d'origin.js (crochet : origin importe le dialogue).
import { getNpc } from './state.js';
import { presenceOf } from './presence.js';
import { impressOf, lookAff, lookCourt, IMP } from './impress.js';
import { aboutOf, remarkOf } from './impress_say.js';
import { mettleOf, METTLE } from './mettle.js';
import { acclaimSeen, feedAcclaim } from './acclaim.js';
import { originOf } from './origin.js';
import { affOf } from './mind_will.js';
import { courtNpc } from './family.js';
import { bearingOf } from './bearing.js';
import { judge, wantOf } from './judge.js';
import { cross } from './npc_cross.js';
import { remember } from './memo.js';
import { HEART, heartMood, heartLine } from './beast_heart.js';
import { lifeMood } from './life_anim.js';
import { beastTemper } from './beast_mood.js';
import { useBeast } from './interact_beast.js';
import { tamedName } from './taming.js';

const N = {}, H = {};
const ANSWER = { scorn: ['Regarde-toi, avant de parler.', 'Garde ça pour toi.'], envy: ['Jalouse donc, ça ne coûte rien.', 'Chacun sa chance.'], fear: ['Je ne te veux pas de mal.', 'N\'aie pas peur, voyons.'],
  like: ['Merci, c\'est gentil.', 'Ça fait plaisir à entendre.'], resp: ['Merci bien.', 'Trop aimable.'], proud: ['Je sais.', 'On me le dit souvent.'] };

// Ce que a dit à b en le croisant : un mot sur le héros s'il est tout près, sinon ce que b lui inspire, en face (1 fois sur 3).
export function lookCross(s, a, b, h) {
  if ((h >>> 5) % 3) return null;
  const n = getNpc(s, a, N);
  if (s.playerIdx >= 0) { const p = getNpc(s, s.playerIdx, H); if (Math.max(Math.abs(p.gridX - n.gridX), Math.abs(p.gridY - n.gridY)) <= 8) { const x = aboutOf(s, a, b, s.playerIdx); if (x) return x; } }
  const I = impressOf(s, a, b); if (!I || !I.k || I[I.k] < IMP.strong) return null;
  const line = remarkOf(s, a, b, I); if (!line) return null;
  const k = I.k === 'like' || I.k === 'resp' ? (mettleOf(s, b).pride >= METTLE.pride ? 'proud' : I.k) : I.k, L = ANSWER[k];
  return { k: 'look', line, reply: L[(h >>> 7) % L.length] };
}

// Le cran du moment dans le jugement : la peur fait voir l'autre plus fort, la fierté tient bon.
export function mettleGrit(s, i) {
  const m = mettleOf.calm(s, i);
  return Math.max(0.6, 1 + (m.pride >= METTLE.pride ? 0.1 : 0) - Math.max(0, m.fear - 0.25) * 0.4);
}
// Ce que le brigand i voit de t : la belle mise (pas la bourse cachée) et la proie qui tremble ; le brave décourage.
export function lookWant(s, i, t) {
  const P = presenceOf(s, t); if (!P) return 0;
  const m = mettleOf.calm(s, t), nm = (s.ext[i] || {}).nm, sworn = t === s.playerIdx && nm && nm[0] < 0; // l'ennemi juré veut sa revanche : le cran du héros le défie
  return Math.max(0, P.w - 0.45) * 0.4 + (m.fear >= METTLE.fear ? 0.15 : 0) - (m.grit >= METTLE.grit && !sworn ? 0.1 : 0);
}

// Les bêtes : ce que montre le corps, ce qui change son tempérament face au héros, ce qu'on lit en la touchant.
const beastMood = (s, i, n, e) => heartMood(s, i, n, e, mettleOf(s, i));
export function beastHeartTemper(s, i, n, e) {
  if ((e.prov | 0) > s.tick) return -1; // provoquée : sa colère d'abord
  const m = mettleOf.calm(s, i);
  if (m.fear >= HEART.flee) return 0; // terrifiée : elle fuit
  return !e.tamed && m.love >= HEART.love && m.of === s.playerIdx ? 1 : -1; // amadouée : elle ne mord pas la main qui la nourrit
}
const scent = (s, t) => (mettleOf.calm(s, t).fear >= METTLE.fear ? 0.25 : 0);
function beastSay(s, i, r) { const n = getNpc(s, i, N), e = s.ext[i] || {}, t = heartLine(s, e.tamed ? tamedName(n) : 'La bête', mettleOf(s, i), !e.tamed); if (t) r.text = (r.text ? r.text + ' ' : '') + t; return r; }

export function installImpress(s) {
  presenceOf.origin = originOf;
  affOf.look = lookAff; courtNpc.look = lookCourt; bearingOf.mettle = mettleOf;
  judge.mettle = mettleGrit; wantOf.look = lookWant; wantOf.scent = scent;
  lifeMood.heart = beastMood; beastTemper.heart = beastHeartTemper; useBeast.heart = beastSay;
  if (!cross.more.includes(lookCross)) cross.more.push(lookCross);
  if (!remember.after.includes(acclaimSeen)) remember.after.push(acclaimSeen);
  if (s) { if (!s.taps) s.taps = []; if (!s.taps.includes(feedAcclaim)) s.taps.push(feedAcclaim); }
}
