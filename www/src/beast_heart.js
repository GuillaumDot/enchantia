// www/src/beast_heart.js — Peur, affection et fierté des bêtes (pur, 0 DOM/Three/aléa), lues dans leur état. Fierté : le chef de la meute
// ou de la harde (le plus fort des adultes), le monstre, la bête dressée jusqu'à l'apex, le cheval de valeur ; le petit et le blessé
// baissent la tête. Affection : le compagnon pour le héros (le lien de taming.js), le cheval pour son maître, la bête amadouée pour qui
// la nourrit, la mère pour ses petits, la bête de ferme pour les siens. La peur (mettle.js : le danger qu'elle voit, l'effroi, la
// blessure) se lit avec. Tout se voit : l'humeur du corps (life_anim -> beast_gait : tapie et tremblante, tête haute, queue qui remue),
// une phrase quand on la caresse, la nourrit ou l'observe ; et tout pèse : la bête terrifiée fuit (beast_mood.beastTemper), la fière
// tient tête (judge), le prédateur flaire la peur (judge.wantOf). Rien n'est sauvegardé.
import { getNpc } from './state.js';
import { packSize } from './beast_mood.js';
import { MATH_CAPS } from './data_world.js';

const FL = MATH_CAPS.FLAGS, Q = {}, P = {};
// love, proud : seuils où ça se lit ; near : cases où la bête voit qui elle aime ; flee : peur qui la fait fuir quoi qu'il arrive
export const HEART = Object.freeze({ love: 0.55, proud: 0.65, near: 6, flee: 0.75 });
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// Le chef du groupe g : l'adulte vivant du plus haut niveau (à égalité, le premier).
function leadOf(s, g) {
  let best = -1, lv = -1;
  for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (!e || e.grp !== g) continue; const q = getNpc(s, j, Q); if (q.bitFlags & FL.ALIVE && (q.stage | 0) >= 1 && (q.level | 0) > lv) { lv = q.level | 0; best = j; } }
  return best;
}

// Fierté 0..1 de la bête i.
export function beastPride(s, i, n, e) {
  if (e.boss || e.lgd) return 0.95;
  let v = 0.2 + Math.min(0.25, (n.level | 0) / 40);
  if ((e.tamed | 0) >= 3) v += 0.45; else if (e.tamed) v += 0.1 + Math.min(0.2, (e.bond | 0) / 400);
  if (e.grp !== undefined && !e.farm && packSize(s, i) >= 2 && leadOf(s, e.grp) === i) v += 0.35; // chef de meute, de harde
  if (e.kind === 'horse') v += Math.min(0.3, (n.level | 0) * 0.06);
  if (!(n.stage | 0)) v -= 0.25; if (n.hp < n.maxHp * 0.35) v -= 0.25;
  return cl(v);
}

// Affection de la bête i : [0..1, pour qui (-1 : les siens)].
export function beastLove(s, i, n, e) {
  if (e.tamed || (e.follow && !e.kind)) return [cl(0.35 + (e.bond | 0) / 154), s.playerIdx];
  if (e.kind === 'horse' && (e.rider ?? e.of ?? -1) >= 0) return [0.5, e.rider ?? e.of];
  if (e.kind === 'horse' && e.follow) return [0.6, s.playerIdx];
  if ((e.tame | 0) > 0) return [cl((e.tame | 0) / 12), s.playerIdx]; // amadouée : celui qui la nourrit
  if ((n.stage | 0) >= 1 && e.grp !== undefined) for (let j = 0; j < s.npcCount; j++) { const g = s.ext[j]; if (!g || g.grp !== e.grp || j === i) continue; const q = getNpc(s, j, Q); if (q.bitFlags & FL.ALIVE && !(q.stage | 0) && cheb(q, n) <= 4) return [0.75, j]; } // ses petits
  if (e.farm !== undefined) return [0.3, -1];
  return [0, -1];
}

// L'humeur que le corps montre (life_anim.lifeMood) : 'cower' (tapie, tremblante), 'proud' (tête haute), 'happy' (près de qui elle aime), ''.
export function heartMood(s, i, n, e, m) {
  if (!m) return '';
  if (m.fear >= 0.5) return 'cower';
  if (m.love >= HEART.love && m.of >= 0 && m.of < s.npcCount && cheb(getNpc(s, m.of, P), n) <= 2) return 'happy';
  return m.pride >= HEART.proud && (n.stage | 0) >= 1 ? 'proud' : '';
}

// Ce qu'on lit sur elle, en une phrase (quand on la caresse, la nourrit, l'observe) : '' si rien ne se voit.
export function heartLine(s, name, m, fem = true) {
  if (!m) return '';
  const e = fem ? 'e' : '', me = m.of === s.playerIdx;
  if (m.fear >= 0.5) return `${name} tremble, oreilles couchées, prêt${e} à fuir.`;
  if (m.love >= 0.85 && me) return `${name} se frotte contre toi, la queue battante.`;
  if (m.love >= HEART.love && me) return `${name} te suit des yeux, confiant${e}.`;
  if (m.love >= HEART.love) return `${name} garde un œil sur les siens.`;
  if (m.pride >= HEART.proud) return `${name} relève la tête, ${e ? 'fière' : 'fier'}, et ne baisse pas les yeux.`;
  return '';
}
