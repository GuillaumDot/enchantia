// www/src/pet_life.js — La vie des bêtes domptées (pur, 0 DOM/Three/aléa). Chacune mange ce que mange son espèce (avant : la viande du
// sac pour toutes, même le cerf) : le cerf et le chamois broutent en chemin (le pré s'use, pasture.js), le sanglier fouille, le loup,
// le renard, le lynx et le wyrm réclament leur viande, l'ours son miel ou son poisson. Quand la faim vient, elle te le fait savoir à sa
// manière ; si tu ne réponds pas dans l'heure, elle se sert dans ton sac ou part chasser seule (la petite faune se compte, small_life).
// Elle vient chercher une caresse, apporte un bâton pour jouer, tremble quand un loup rôde (cerf, chamois). D'elle-même, la bête à
// fourrure se couche contre toi les nuits froides, le loup hurle et la meute répond, le renard et le lynx déposent un lièvre à l'aube,
// l'ours pêche, le sanglier retourne la terre, le lynx et le cerf se figent vers le danger. État transitoire s.wt.pet.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { NEEDS } from './needs.js';
import { graze } from './pasture.js';
import { smallAt, huntSmall } from './small_life.js';
import { takeFish } from './fish_stock.js';
import { nearKind } from './mate_go.js';
import { speciesOf, tamedName } from './taming.js';
import { itemName } from './interact_env.js';
import { threatNear, dirFr } from './mate_scout.js';
import { petAsk, petAct } from './pet_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, P = {};
export const DIET = Object.freeze({ wolf: ['meat', 'fish'], fox: ['meat', 'egg', 'berries', 'fish'], lynx: ['meat', 'fish'], wyrm: ['heart', 'meat'], bear: ['honey', 'fish', 'berries', 'meat', 'mushroom'],
  boar: ['mushroom', 'turnip', 'berries', 'wheat', 'barley'], stag: ['hay', 'herb', 'berries', 'wheat'], chamois: ['hay', 'herb', 'berries'], roe: ['hay', 'herb', 'berries'], tarpan: ['hay', 'wheat', 'turnip', 'herb'] });
export const HUNT = new Set(['wolf', 'fox', 'lynx', 'wyrm']), GRAZE = new Set(['stag', 'chamois', 'roe', 'boar', 'tarpan']), PLAY = new Set(['wolf', 'fox']);
const FUR = new Set(['wolf', 'bear', 'fox', 'lynx']), SHY = new Set(['stag', 'chamois', 'roe', 'tarpan']), WARN = new Set(['lynx', 'stag', 'chamois', 'roe', 'tarpan']);
export const PETL = Object.freeze({ gap: 20, remind: 30, wait: 60, life: 120, fear: 15, alert: 20, alertGap: 45, howl: 40 }); // minutes ; cases
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const hourOf = (s) => ((s.minute / 60) | 0) % 24;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

export function petState(s) { const T = transientOf(s); return T.pet || (T.pet = { ask: {}, cd: {}, t: -1e9, done: {}, al: {}, played: {} }); }
export const petAskOf = (s, i) => { const T = s.wt && s.wt.pet; return (T && T.ask[i]) || null; };
export const dietOf = (s, i) => DIET[speciesOf(getNpc(s, i, N), s.ext[i])] || DIET.wolf;
// Ce que j porte qui convient à la bête i ('' : rien).
export function petFood(s, i, j = s.playerIdx) { const v = (s.ext[j] && s.ext[j].inv) || {}; return dietOf(s, i).find((k) => (v[k] | 0) > 0) || ''; }
// Les bêtes domptées qui te suivent, vivantes.
export function tamedOf(s) {
  const L = []; for (let i = 0; i < s.ext.length; i++) { const e = s.ext[i]; if (!e || !e.tamed || !e.follow) continue; const n = getNpc(s, i, O); if (n.bitFlags & FL.ALIVE && n.bitFlags & FL.BEAST) L.push(i); }
  return L;
}
const say = (s, i, t, k, text, o = {}) => { if (text) s.events.push(Object.assign({ t, idx: i, k, text, tick: s.tick }, o)); return !!text; };
// La bête i demande k (sa faim, une caresse, jouer, être rassurée). Rend vrai si elle le fait.
export function petRaise(s, i, k) {
  const T = petState(s), n = getNpc(s, i, N); if (T.ask[i] || (T.cd[i + ':' + k] | 0) > clock(s)) return false;
  const text = petAsk(speciesOf(n, s.ext[i]), k, tamedName(n)); if (!text) return false;
  T.ask[i] = { k, t0: clock(s), r: 0 }; T.t = clock(s);
  return say(s, i, 'pet_ask', k, text, { ph: 0 });
}
export function petClose(s, i, again = 120) {
  const T = petState(s), q = T.ask[i]; if (!q) return null;
  delete T.ask[i]; T.cd[i + ':' + q.k] = clock(s) + (q.k === 'pet' || q.k === 'play' ? 1440 : again); return q;
}
const give = (s, k, q = 1) => { const v = s.ext[s.playerIdx].inv; v[k] = (v[k] | 0) + q; };

// Chaque heure (body.stepBody, à la place de la viande pour tous) : sa faim, ce qu'elle trouve d'elle-même, ce qu'elle réclame.
export function petEat(s, i, n, e) {
  const sp = speciesOf(n, e), winter = s.season === 1, q = petAskOf(s, i), me = s.playerIdx >= 0 && s.ext[s.playerIdx];
  let h = n.hunger + (GRAZE.has(sp) ? NEEDS.grazer : NEEDS.hunter);
  if (GRAZE.has(sp) && !(n.bitFlags & FL.ASLEEP)) h -= winter ? 3 : Math.round(NEEDS.graze * (sp === 'boar' ? 0.7 : 1) * graze(s, n, e, winter)); // le pré nourrit le cerf ; l'hiver, il faut du foin
  if (h > NEEDS.hungry && me) {
    const waited = q && q.k === 'hunger' && clock(s) - q.t0 >= PETL.wait, f = petFood(s, i);
    if (waited || h > NEEDS.starving) {
      if (f) { me.inv[f]--; if (!me.inv[f]) delete me.inv[f]; h = Math.max(0, h - 90); petClose(s, i); s.events.push({ t: 'body', idx: i, k: 'pet_fed', fr: itemName(f), tick: s.tick }); }
      else if (HUNT.has(sp) && smallAt(s, n.gridX, n.gridY).hare >= 0.1) { huntSmall(s, n.gridX, n.gridY, 1); h = Math.max(0, h - 70); petClose(s, i); say(s, i, 'pet_act', 'hunted', petAct('hunted', tamedName(n))); }
      else if (!q) petRaise(s, i, 'hunger');
    } else if (!q) petRaise(s, i, 'hunger');
  }
  if (h >= NEEDS.cap) { delete e.tamed; delete e.follow; h = 120; petClose(s, i); s.events.push({ t: 'body', idx: i, k: 'pet_left', tick: s.tick }); }
  else if (h > NEEDS.starving - 15 && n.hunger <= NEEDS.starving - 15) s.events.push({ t: 'body', idx: i, k: 'pet_hungry', tick: s.tick });
  setNpc(s, i, { hunger: Math.min(255, h) });
}

// Ce qu'elle fait d'elle-même (une fois la nuit ou le jour). Rend vrai si elle a fait quelque chose.
function acts(s, T, i, n, sp, ctx) {
  const { h, halted, p } = ctx, nm = tamedName(n), night = h >= 21 || h < 5, nd = h < 12 ? s.day - 1 : s.day, once = (k, d) => { if (T.done[i + ':' + k] === d) return false; T.done[i + ':' + k] = d; return true; };
  if (FUR.has(sp) && night && halted >= 30 && p.cold > 40 && cheb(n, p) <= 2 && once('warm', nd)) { setNpc(s, s.playerIdx, { cold: Math.max(0, p.cold - 30) }); return say(s, i, 'pet_act', 'warm', petAct('warm', nm)); }
  if (sp === 'wolf' && (h === 23 || h === 0) && once('howl', nd)) {
    let k = 0; for (let j = 0; j < s.npcCount && !k; j++) { const o = getNpc(s, j, O), x = s.ext[j] || {}; if (j !== i && o.bitFlags & FL.ALIVE && o.bitFlags & FL.BEAST && !x.tamed && speciesOf(o, x) === 'wolf' && cheb(o, n) <= PETL.howl) k = 1; }
    s.events.push({ t: 'growl', idx: i, tick: s.tick }); return say(s, i, 'pet_act', 'howl', petAct('howl', nm) + petAct(k ? 'howlBack' : 'howlNone', nm));
  }
  if ((sp === 'fox' || sp === 'lynx') && h === 6 && smallAt(s, n.gridX, n.gridY).hare >= 0.2 && once('gift', s.day)) { huntSmall(s, n.gridX, n.gridY, 1); give(s, 'meat'); return say(s, i, 'pet_act', 'gift', petAct('gift', nm)); }
  if (h >= 7 && h < 19 && halted >= 10) {
    const w = sp === 'bear' ? nearKind(s, n.gridX, n.gridY, 'water', 6) : null;
    if (w && once('fish', s.day) && takeFish(s, w[0], w[1], 1)) { const eat = n.hunger > 60; if (eat) setNpc(s, i, { hunger: Math.max(0, n.hunger - 80) }); else give(s, 'fish'); return say(s, i, 'pet_act', 'fish', petAct(eat ? 'fishEat' : 'fish', nm), { x: w[0], y: w[1] }); }
    if (sp === 'boar' && s.season !== 1 && nearKind(s, n.gridX, n.gridY, 'tree', 4) && once('root', s.day)) { setNpc(s, i, { hunger: Math.max(0, n.hunger - 60) }); return say(s, i, 'pet_act', 'root', petAct('root', nm)); }
  }
  if (WARN.has(sp) && !(n.bitFlags & FL.ASLEEP) && ctx.now - (T.al[i] ?? -1e9) >= PETL.alertGap) {
    const t = threatNear(s, i, PETL.alert); if (t) { T.al[i] = ctx.now; return say(s, i, 'pet_act', 'alert', petAct('alert', nm, dirFr(n.gridX, n.gridY, t.x, t.y)), { x: t.x, y: t.y }); }
  }
  return false;
}

// Une minute de jeu (sim_core.simTick, clk) : demandes en cours, gestes d'eux-mêmes, puis au plus une demande neuve par 20 minutes.
export function stepPetLife(s, clk) {
  if (!clk || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P); if (!(p.bitFlags & FL.ALIVE)) return 0;
  const T = petState(s), L = tamedOf(s), now = clock(s), w = s.wt && s.wt.wait, ctx = { h: hourOf(s), halted: w ? w.m | 0 : 0, p, now };
  for (const k in T.ask) if (!L.includes(+k)) delete T.ask[k];
  if (!L.length || s.combat || p.bitFlags & FL.ASLEEP) return 0;
  let out = 0;
  for (const i of L) {
    const q = T.ask[i], n = getNpc(s, i, N), e = s.ext[i]; if (!q) continue;
    const gone = q.k === 'hunger' ? n.hunger <= NEEDS.hungry - 20 : q.k === 'pet' ? e.pet === s.day : q.k === 'play' ? T.played[i] === s.day : !threatNear(s, i, PETL.fear + 5);
    if (gone || now - q.t0 >= PETL.life) { petClose(s, i); continue; }
    if (q.k === 'hunger' && !q.r && now - q.t0 >= PETL.remind) { q.r = 1; out += say(s, i, 'pet_ask', 'remind', petAsk(speciesOf(n, e), 'remind', tamedName(n)), { ph: 1 }); }
  }
  for (const i of L) { const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ASLEEP) && acts(s, T, i, n, speciesOf(n, s.ext[i]), ctx)) out++; }
  if (now - T.t < PETL.gap) return out;
  for (let j = 0; j < L.length; j++) {
    const i = L[(now + j) % L.length], n = getNpc(s, i, N), e = s.ext[i], sp = speciesOf(n, e), h = ctx.h;
    if (T.ask[i] || n.bitFlags & (FL.ASLEEP | FL.COMBAT) || cheb(n, p) > 8) continue;
    if (SHY.has(sp) && threatNear(s, i, PETL.fear) && petRaise(s, i, 'fear')) return out + 1;
    if (ctx.halted < 5) continue;
    if (e.pet !== s.day && h >= 9 + ((hash2D(i, s.day | 0, s.seed | 0) >>> 0) % 10) && h < 21 && petRaise(s, i, 'pet')) return out + 1;
    if ((PLAY.has(sp) || (n.stage | 0) === 0) && T.played[i] !== s.day && h >= 9 && h < 19 && petRaise(s, i, 'play')) return out + 1;
  }
  return out;
}
