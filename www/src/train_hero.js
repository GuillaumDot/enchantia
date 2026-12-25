// www/src/train_hero.js — Le héros s'exerce, et ses compagnons quand il le demande (pur, 0 DOM/Three/aléa). Même poste, même heure utile par
// jour, même lenteur que pour tous les habitants (train.js). Le bouton Action propose l'exercice près d'un mannequin ou d'une cible ; il se
// place, puis les coups s'enchaînent, une minute de jeu par seconde, jusqu'à ce qu'il bouge, fatigue, ou en ait tiré tout ce que la
// journée peut donner. À l'arc, il lui faut une flèche au moins : il la reprend dans la paille. État : s.wt.trn.me (transitoire).
import { getNpc } from './state.js';
import { postsNear, postOf, standAt, inPlace, holder, takePost, leavePost, findPost, trainMinute, trainHit, spentToday, kindFor, discFor, TRAIN, POST_FR } from './train.js';
import { sendOn, goOf } from './mate_go.js';
import { armOf } from './combat_body.js';
import { DISC } from './disciplines.js';
import { aimAt } from './act_rank.js';

const N = {}, P = {}, ORDER = Object.freeze({ far: 12, life: 60, leash: 20 }); // cases autour du héros ; minutes pour y aller ; laisse
const LABEL = { dummy: 'S\'exercer', target: 'Tirer à la cible' };
const book = (s) => takePost.book(s);
export const trainingOf = (s) => (s.wt && s.wt.trn && s.wt.trn.me) || null;

// Ce que le bouton Action propose près d'un poste : { kind: 'train', id, x, y, label }, ou null. À la cible : à côté, ou déjà en place pour tirer.
export function findTrain(s, p) {
  if (s.combat) return null; const T = trainingOf(s), on = T && T.on ? postOf(s, T.id) : null; if (on) return { kind: 'train', id: T.id, stop: true, post: T.kind, x: on.x, y: on.y, name: '', label: 'Arrêter l\'exercice', dist: 0, aim: 0 }; if (T) return null;
  for (const q of postsNear(s, p.gridX, p.gridY, TRAIN.far + 1)) {
    const d = Math.max(Math.abs(q.x - p.gridX), Math.abs(q.y - p.gridY)); if (d > 1 && (q.kind === 'dummy' || kindFor(s, s.playerIdx) !== 'target' || !inPlace(s, s.playerIdx, q))) continue;
    return { kind: 'train', id: q.id, post: q.kind, x: q.x, y: q.y, name: POST_FR[q.kind].replace(/^l[ea] /, ''), label: LABEL[q.kind] + (spentToday(s, s.playerIdx) >= TRAIN.cap ? ' (assez pour aujourd\'hui)' : ''), dist: d, aim: aimAt(p, q.x, q.y) };
  }
  return null;
}

const no = (text) => ({ ok: false, text });
// Le héros se met à l'exercice au poste id. Rend { ok, text, at } ; at : la case où il doit se tenir.
export function startTrain(s, id) {
  if (trainingOf(s)) { stopTrain(s, 'left'); return no(''); } // le même bouton arrête
  const i = s.playerIdx, p = postOf(s, id); if (!p || i < 0) return no('Il n\'en reste rien.'); if (s.combat) return no('Pas en plein combat.');
  const k = kindFor(s, i); if (k !== p.kind) return no(k === 'target' ? 'Avec une arme de tir, c\'est une cible qu\'il te faut.' : 'Il te faut un arc, une arbalète ou une fronde en main.');
  const w = armOf(s, i), e = s.ext[i]; if (p.kind === 'target' && w.ammo && !((e.inv || {})[w.ammo] > 0)) return no('Tu n\'as rien à tirer.');
  if (spentToday(s, i) >= TRAIN.cap) return no('Assez pour aujourd\'hui : la main ne prend plus rien. Reviens demain.'); if (getNpc(s, i, N).fatigue > TRAIN.tired) return no('Trop de fatigue pour t\'exercer.');
  const h = holder(s, p.id); if (h >= 0 && h !== i) return no('Quelqu\'un s\'y exerce déjà.');
  const at = inPlace(s, i, p) ? [getNpc(s, i, N).gridX, N.gridY] : standAt(s, i, p); if (!at) return no(p.kind === 'target' ? 'La ligne de tir n\'est pas dégagée.' : 'Pas la place de frapper.');
  takePost(s, i, p); book(s).me = { id: p.id, kind: p.kind, at, n: 0, got: 0, on: false, to: s.tick + 300 };
  return { ok: true, at, text: p.kind === 'target' ? 'Tu tires à la cible. Bouge pour arrêter.' : 'Tu t\'exerces au mannequin. Bouge pour arrêter.' };
}
// Il arrête. why : 'left', 'full', 'tired', 'broke', 'fight', 'lost'.
export function stopTrain(s, why = 'left') {
  const m = trainingOf(s); if (!m) return null; book(s).me = null; leavePost(s, s.playerIdx, m.id);
  const g = m.got > 0 ? ` +${m.got} en ${DISC[discFor(m.kind)].fr.toLowerCase()}.` : '', head = { full: 'Assez pour aujourd\'hui.', tired: 'Tes bras ne suivent plus.', broke: `${m.kind === 'target' ? 'La cible' : 'Le mannequin'} tombe en morceaux.` }[why] || (m.n ? `${m.n} min d'exercice.` : '');
  s.events.push({ t: 'train_end', idx: s.playerIdx, why, n: m.n, got: m.got, text: (head + g).trim(), tick: s.tick }); return m;
}
// Chaque pas (sim_core.simTick) : à sa place, chaque minute compte ; s'il la quitte, c'est fini.
export function stepHeroTrain(s, clk) {
  const m = trainingOf(s); if (!m) return 0; const i = s.playerIdx, p = postOf(s, m.id); if (i < 0 || !p) { stopTrain(s, p ? 'lost' : 'broke'); return 0; } if (s.combat) { stopTrain(s, 'fight'); return 0; }
  const n = getNpc(s, i, N), here = n.gridX === m.at[0] && n.gridY === m.at[1];
  if (!here) { if (m.on || s.tick > m.to) stopTrain(s, m.on ? 'left' : 'lost'); return 0; }
  m.on = true; if (!clk) return 1; takePost(s, i, p); const r = trainMinute(s, i, p); m.got += r.got; if (r.ok) { m.n++; trainHit(s, i, p); }
  if (r.broke) stopTrain(s, 'broke'); else if (!r.ok) stopTrain(s, r.why); else if (r.left <= 0) stopTrain(s, 'full');
  return 1;
}

// --- un compagnon à qui on le demande (mate_order.js) ---
const spot = (s, i) => { const p = getNpc(s, s.playerIdx, P); return findPost(s, i, kindFor(s, i), p.gridX, p.gridY, ORDER.far); };
// Envoie i s'exercer. Rend [envoyé, réplique] ; say(s, i, k) : sa phrase quand il a fini.
export function mateTrain(s, i, say = null) {
  if (spentToday(s, i) >= TRAIN.cap) return [false, 'train_full']; if (getNpc(s, i, N).fatigue > TRAIN.tired) return [false, 'train_tired'];
  const f = goOf(s, i) ? null : spot(s, i); if (!f) return [false, 'train_none']; const id = f.p.id; if (!takePost(s, i, f.p)) return [false, 'train_none'];
  let last = -1, why = '';
  const stay = (st, j) => { const p = postOf(st, id); if (!p || !takePost(st, j, p)) return false; const t = st.day * 1440 + st.minute; if (t === last) return true; last = t; const r = trainMinute(st, j, p); if (r.ok) trainHit(st, j, p); why = r.why || ''; return r.ok && !r.broke; };
  const ok = sendOn(s, i, 'train', f.at[0], f.at[1], { life: ORDER.life, leash: ORDER.leash, stay, act: () => ({ ok: true }), then: (st, j) => { leavePost(st, j, id); const x = say ? say(st, j, why === 'tired' ? 'train_tired' : 'train_done') : ''; if (x) st.events.push({ t: 'mate_say', idx: j, text: x, tick: st.tick }); } });
  if (!ok) leavePost(s, i, id); return [ok, ok ? 'train_go' : 'train_none'];
}
mateTrain.why = (s, men) => { const p = getNpc(s, s.playerIdx, P), L = postsNear(s, p.gridX, p.gridY, ORDER.far); return !L.length ? 'Ni mannequin ni cible ici' : men.some((i) => L.some((q) => q.kind === kindFor(s, i))) ? '' : L[0].kind === 'target' ? 'Il faut un arc pour la cible' : 'À l\'arc, il faut une cible'; };
