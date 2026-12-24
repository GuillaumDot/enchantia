// www/src/squad_bonds.js — Ce qui soude une escouade (pur, headless, 0 aléa). Trois choses : la COHÉSION du groupe (0 à 100, portée par
// le héros : ext.coh), les LIENS entre ses membres (amitié ou rivalité, -100 à 100, ext.pair du héros : « a:b » -> valeur), et
// l'ATTAQUE COMBINÉE : frapper une cible qu'un des siens serre déjà au contact est plus sûr. Rien ne monte tout seul : on se soude
// en gagnant ensemble, en se relevant, en se pansant, en dormant au même feu ; on se déchire quand l'un tombe ou qu'on se vole un
// coup de grâce entre gens qui ne s'aiment pas. Les bandes adverses et les meutes profitent de la même attaque combinée.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { sideOf } from './relations.js';
import { personOf } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, C = MATH_CAPS, A = {}, B = {};
export const BONDS = Object.freeze({ start: 40, friend: 35, rival: -35, combo: 5, cohStep: 20, friendAcc: 4, win: 3, kill: 1, revive: 6, heal: 1, down: -4, death: -15, camp: 3,
  pRevive: 20, pHeal: 6, pAssist: 4, pSteal: -4, pCamp: 2, pGrudge: -1 });
const cl = (lo, hi, v) => (v < lo ? lo : v > hi ? hi : v);
const hero = (s) => (s.playerIdx >= 0 ? s.ext[s.playerIdx] || (s.ext[s.playerIdx] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }) : null);
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(s.dv.getUint32(i * 64 + 32, true) & FL.ALIVE);
export const inSquad = (s, i) => i === s.playerIdx || (!!(s.ext[i] && s.ext[i].follow) && alive(s, i));
const human = (s, i) => !(s.dv.getUint32(i * 64 + 32, true) & FL.BEAST);
export function squadOf(s) { const out = []; if (s.playerIdx >= 0) out.push(s.playerIdx); for (let i = 0; i < s.ext.length; i++) if (i !== s.playerIdx && inSquad(s, i)) out.push(i); return out; }

// Cohésion : 0 tant que le héros est seul ; une escouade neuve démarre à 40.
export function cohesion(s) { const h = hero(s); if (!h || squadOf(s).length < 2) return 0; if (h.coh === undefined) h.coh = BONDS.start; return h.coh; }
export function cohAdd(s, d) {
  const h = hero(s); if (!h || squadOf(s).length < 2) return 0;
  const was = cohesion(s); h.coh = cl(0, 100, was + d);
  if ((was >= 60) !== (h.coh >= 60) || (was < 20) !== (h.coh < 20)) s.events.push({ t: 'cohesion', v: h.coh, up: h.coh > was, tick: s.tick });
  return h.coh;
}
export const cohWord = (v) => (v >= 80 ? 'Frères d\'armes' : v >= 60 ? 'Soudée' : v >= 40 ? 'Rodée' : v >= 20 ? 'Fragile' : 'Brisée');

// Lien entre deux membres (humains) : affinité de départ tirée des deux caractères, puis ce qu'ils ont vécu.
const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
export function pairOf(s, a, b) {
  const h = hero(s), v = h && h.pair && h.pair[key(a, b)];
  return v !== undefined ? v : ((hash2D(Math.min(a, b), Math.max(a, b), s.seed ^ 0xA111) >>> 0) % 41) - 20;
}
export function pairAdd(s, a, b, d) {
  const h = hero(s); if (!h || a === b || !inSquad(s, a) || !inSquad(s, b) || !human(s, a) || !human(s, b)) return 0;
  const was = pairOf(s, a, b), v = cl(-100, 100, was + d), P = h.pair || (h.pair = {});
  P[key(a, b)] = v;
  const w0 = pairWord(was), w1 = pairWord(v);
  if (w0 !== w1 && w1) s.events.push({ t: 'pair', a, b, v, k: w1, tick: s.tick });
  return v;
}
export const pairWord = (v) => (v >= BONDS.friend ? 'amis' : v <= BONDS.rival ? 'rivaux' : '');

// Attaque combinée (appelée par combat.previewAction après le calcul de res.hit) : un allié de l'attaquant au contact de la cible.
export function comboMods(s, a, t, res) {
  const cb = s.combat; if (!cb || a === t) return res;
  const side = sideOf(s, a), d = getNpc(s, t, B); let mate = -1;
  for (let k = 0; k < cb.n; k++) {
    const o = cb.slots[k]; if (o === a || o === t || !alive(s, o) || sideOf(s, o) !== side) continue;
    const n = getNpc(s, o, A); if (Math.max(Math.abs(n.gridX - d.gridX), Math.abs(n.gridY - d.gridY)) <= 1 && !(n.bitFlags & (FL.FLEE | FL.ASLEEP))) { mate = o; if (pairWord(pairOf(s, a, o)) === 'amis') break; }
  }
  if (mate < 0) return res;
  let bonus = BONDS.combo;
  if (side === 0) { // l'escouade du héros : la cohésion et l'amitié comptent, la rivalité gâche le geste
    const w = human(s, a) && human(s, mate) ? pairWord(pairOf(s, a, mate)) : '';
    bonus += Math.floor(cohesion(s) / BONDS.cohStep) + (w === 'amis' ? BONDS.friendAcc : 0);
    if (w === 'rivaux') bonus = Math.ceil(bonus / 2);
  }
  res.hit = cl(C.ACC_MIN, C.ACC_MAX, res.hit + bonus); res.combo = bonus;
  if (res.notes) res.notes.push(`Attaque combinée +${bonus}`);
  return res;
}

// --- Ce que l'escouade vit (appelé par practice.js, au fil des événements) ---
// Les derniers faits du groupe, transitoires (s.wt.deeds, 10 au plus) : { k, a, b, m (minute), … } ; ils en reparlent en marchant (mate_talk.js).
function deed(s, k, a, b = -1, o = {}) { const D = s.wt ? s.wt.deeds || (s.wt.deeds = []) : null; if (!D) return; D.push({ k, a, b, m: (s.day | 0) * 1440 + (s.minute | 0), ...o }); if (D.length > 10) D.shift(); }
export function bondKill(s, k, v, assist) { // k achève v ; assist = celui des siens qui l'avait entamé juste avant
  if (!inSquad(s, k)) return;
  cohAdd(s, BONDS.kill); if (k !== s.playerIdx) deed(s, 'kill', k, assist >= 0 && assist !== k ? assist : -1, { beast: !human(s, v) });
  if (assist >= 0 && assist !== k && inSquad(s, assist)) pairAdd(s, k, assist, pairOf(s, k, assist) < -10 ? BONDS.pSteal : BONDS.pAssist);
}
export function bondDown(s, i) { if (inSquad(s, i) || (s.ext[i] && s.ext[i].follow)) { cohAdd(s, BONDS.down); if (i !== s.playerIdx && human(s, i)) deed(s, 'down', i); } }
export function bondRevive(s, by, i) { if (inSquad(s, by) && inSquad(s, i)) { cohAdd(s, BONDS.revive); pairAdd(s, by, i, BONDS.pRevive); deed(s, 'revive', by, i); } }
export function bondHeal(s, by, i) { if (by !== i && inSquad(s, by) && inSquad(s, i)) { cohAdd(s, BONDS.heal); pairAdd(s, by, i, BONDS.pHeal); deed(s, 'heal', by, i); } }
export function bondDeath(s, i) { // un des siens est mort : le groupe encaisse, ses liens s'effacent
  const h = hero(s), e = s.ext[i]; if (!h || !e || !e.follow || i === s.playerIdx) return;
  cohAdd(s, BONDS.death); if (human(s, i)) deed(s, 'death', i, -1, { n: personOf(s, i).first });
  if (h.pair) for (const k in h.pair) { const [a, b] = k.split(':'); if (+a === i || +b === i) delete h.pair[k]; }
}
export function bondWin(s) { if (squadOf(s).length > 1) { cohAdd(s, BONDS.win); deed(s, 'win', s.playerIdx); } }
export function bondCamp(s) { // une nuit au même feu : la cohésion monte, les amitiés se nouent, les rancunes couvent
  const q = squadOf(s).filter((i) => human(s, i)); if (q.length < 2) return 0;
  cohAdd(s, BONDS.camp);
  for (let x = 0; x < q.length; x++) for (let y = x + 1; y < q.length; y++) pairAdd(s, q[x], q[y], pairOf(s, q[x], q[y]) <= BONDS.rival ? BONDS.pGrudge : BONDS.pCamp);
  return q.length;
}

// Résumé pour le panneau d'escouade : { coh, word, pairs: [{ a, b, v, k }] } (liens marquants seulement).
export function squadSummary(s) {
  const q = squadOf(s).filter((i) => human(s, i)), pairs = [];
  for (let x = 0; x < q.length; x++) for (let y = x + 1; y < q.length; y++) { const v = pairOf(s, q[x], q[y]), k = pairWord(v); pairs.push({ a: q[x], b: q[y], v, k }); }
  const coh = cohesion(s);
  return { coh, word: q.length > 1 || squadOf(s).length > 1 ? cohWord(coh) : '', pairs };
}
