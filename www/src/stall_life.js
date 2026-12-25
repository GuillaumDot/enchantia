// www/src/stall_life.js — La vie autour des étals (pur, 0 DOM/Three/aléa). Le marchand tient le sien aux heures de travail ; le pêcheur,
// la fromagère, le bûcheron qui ont de quoi vendre prennent un étal libre pour quelques heures (but « stand ») et crient leur
// marchandise ; chacun, à son heure, passe voir ce qui s'y vend, choisit ce qu'il cherche, marchande et paie (but « stall »). Tout ce
// qu'on règle chez un vendeur à son étal (vivres du foyer, achats, reventes, échanges entre voisins, jour de marché) se fait au
// comptoir : le client devant, le vendeur derrière, la file un pas en arrière (stall_keep.counter, par runStep.meet).
// Buts et gestes du cerveau commun (mind_goals.chooseGoal.more, mind_verbs.runStep.more). État : le plan en cours (m.sid : son étal).
import { getNpc, hash2D } from './state.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { inBubble } from './mind_go.js';
import { stepNpcRoutines } from './npc_routine.js';
import { npcRole } from './npc_look.js';
import { stallFor } from './mind_trade.js';
import { haltPair } from './npc_halt.js';
import { some } from './barter_lines.js';
import { dealOf } from './barter.js';
import { wantsOf, spareOf, meets, shareOf, trader, worth, isFood, isTool, likeOf, FUEL } from './barter_need.js';
import { transientOf } from './climate.js';
import { settle, fairDay, FAIR } from './barter_goals.js';
import { stallsOf, stallAt } from './stall_site.js'; import { readSlate } from './shop_words.js';
import { keeperAt, stallOf, tending, stallPost, counter, across, servingIn } from './stall_keep.js';
import { waresOf, foodSold } from './stall_goods.js';

const N = {}, FREE = /^(work|wander|social|eat)$/, DUTY = /^(guard|soldier|mayor|king|scout|merchant|innkeeper|priest|child|beggar)$/;
// open, close : heures où l'on vient tenir un étal ; stay : minutes au plus ; few : valeur au-dessous de laquelle on ne s'installe pas ;
// cry : minutes entre deux cris ; slot : minutes où chacun passe voir les étals ; talk : minutes au comptoir ; need : envie minimale ;
// whim : bourse au-dessus de laquelle on se laisse tenter ; tempt : part de la bourse qu'on y met au plus ; stick : un marchand à son étal ne le quitte que pour un but d'au moins cette note
export const STALL = Object.freeze({ open: 7.5, close: 16, stay: 150, few: 3, cry: 8, slot: 240, talk: 3, need: 20, whim: 10, tempt: 0.25, stick: 70 });
const clock = (s) => s.day * 1440 + (s.minute | 0), pickH = (s, i, k) => hash2D(i, s.day * 8 + k, s.seed | 0) >>> 0;

// Ce qui se vend au détail, d'un voisin à l'autre : vivres, bière, simples, outils ; le bois quand il fait froid.
const retail = (s, k) => isFood(k) || k === 'ale' || k === 'herb' || isTool(k) || (FUEL.includes(k) && s.season === 1);

// --- vendre sa part ---
function standGoal(s, i, act, W) {
  const h = s.minute / 60, e = s.ext[i]; if (h < STALL.open || h > STALL.close || (act !== 'work' && act !== 'wander') || s.weather >= 2 || !e || e.town === undefined || !stallsOf(e.town).length) return null;
  const M = chooseGoal.mem(s, i); if (M.std === s.day || !trader(s, i)) return null;
  const sh = shareOf(s, i); let v = 0; for (const k in sh) if (k[0] !== '+' && k !== 'fav' && retail(s, k)) v += worth(s, i, k) * sh[k];
  for (const f of spareOf.more) for (const [k, q] of f(s, i) || []) v += worth(s, i, k) * q; // les objets d'un autre fil (cartes, livres…) valent bien un étal
  if (v < STALL.few) return null; // rien de sa part à vendre
  const n = getNpc(s, i, N); if (DUTY.test(npcRole(n, e)) || (fairDay(s, e.town) && h < FAIR.close)) return null; // le jour du marché, c'est le marché (barter_goals.fair)
  if (!keeperAt.free(s, e.town, n.gridX, n.gridY)) return null;
  return { k: 'stand', sc: 46 + 14 * W.greed - 10 * W.sloth + Math.min(10, v), S: [{ k: 'stand', t: e.town }], o: { mem: 'std' } };
}
function stand(s, i, m, st, now, n, e, near) {
  if (m.sid === undefined) { const o = keeperAt.free(s, st.t, n.gridX, n.gridY); if (!o || !keeperAt.take(s, o.id, i, m)) return -1; m.t = 0; }
  const S = stallOf(s, i), quit = (r) => { keeperAt.leave(s, i, m); return r; }; if (!S) return quit(-1);
  m.c = [S.cx, S.cy]; const g = runStep.reach(s, i, m, S.back[0], S.back[1], 0); if (g < 0) return quit(-1); if (g === 0) return 0;
  if (!m.fs) { m.fs = now; m.t = now + STALL.stay; s.events.push({ t: 'stall_open', idx: i, id: S.id, tick: s.tick }); } // m.t : à l'ouvrage (mind.driveNpc : il reste là)
  if (now - m.fs >= STALL.stay || s.weather >= 2 || s.minute >= (STALL.close + 2) * 60) return quit(1);
  if (now % 5 === 0 && !spareOf(s, i).length) return quit(1); // tout est vendu
  if (near && (now + i) % STALL.cry === 0) runStep.shout(s, i, n, i + now);
  return 0;
}

// --- acheter ---
// Ce que i trouverait de mieux aux étals tenus de son bourg : { j, S, k, w } ou null.
export function findStall(s, i, min = STALL.need) {
  const e = s.ext[i], L = servingIn(s, e.town); if (!L.length) return null; const n = getNpc(s, i, {}), W = wantsOf(s, i).filter((w) => w.w >= min && !w.swap); if (!W.length) return null;
  let b = null;
  for (const [j, S] of L) {
    if (j === i || !trader(s, j)) continue; const X = waresOf(s, S.id); if (!X || !X.L.length) continue;
    for (const w of W) { const m = meets(s, i, w, X.L); if (!m) continue; const sc = w.w - Math.hypot(S.x - n.gridX, S.y - n.gridY) * 0.3; if (!b || sc > b.sc) b = { j, S, k: m[0], w: w.w, sc }; break; }
  }
  return b;
}
// Rien ne lui manque, mais il a de quoi : il se laisse tenter par ce qu'il voit, plus volontiers chez un voisin qui vend sa part.
const wish = (s) => { const T = transientOf(s); return T.stW && T.stW.d === s.day ? T.stW : (T.stW = Object.assign(new Map(), { d: s.day })); };
function whim(s, i) {
  const n = getNpc(s, i, {}), cu = n.copper | 0, h = pickH(s, i, 2); if (cu < STALL.whim || h % 100 >= 90) return null; const inv = s.ext[i].inv || {}, like = likeOf(s, i); let b = null;
  for (const [j, S] of servingIn(s, s.ext[i].town)) {
    if (j === i || !trader(s, j)) continue; const X = waresOf(s, S.id); if (!X) continue;
    for (const [k] of X.L) { if (!retail(s, k) || isTool(k) || inv[k] > 0 || worth(s, j, k) > cu * STALL.tempt) continue; const sc = (k === like ? 30 : 0) + (X.shop ? 0 : 40) + (hash2D(i, k.length * 31 + k.charCodeAt(1), s.day) >>> 0) % 30 - Math.hypot(S.x - n.gridX, S.y - n.gridY) * 0.3; if (!b || sc > b.sc) b = { j, S, k, w: 30, sc }; }
  }
  if (b) wish(s).set(i, b.k); return b;
}
function stallGoal(s, i, act, W) {
  const e = s.ext[i]; if (!FREE.test(act) || act === 'eat' || s.weather === 3 || !e || e.town === undefined || !stallsOf(e.town).length) return null;
  const M = chooseGoal.mem(s, i), bk = M.slb > s.day * 1440 ? M.slb - s.day * 1440 : 0; if (M.stl === s.day || !trader(s, i) || stallOf(s, i)) return null;
  const at = bk || 8 * 60 + pickH(s, i, 1) % (8 * 60), m = s.minute; if (m < at || m > at + STALL.slot || (m > 675 && m < 805) || m > 1050 || (getNpc(s, i, N).copper | 0) < 4) return null; // chacun son heure, pas quand les marchands vont manger ou remballent
  const b = findStall(s, i) || whim(s, i); if (!b) return null; const d = dealOf(s, i, b.j, b.k); if (!d || d.x !== b.j) return null;
  return { k: 'stall', sc: 46 + b.w * 0.35 + 6 * W.curious, S: [{ k: 'stall', to: b.j, id: b.S.id, key: b.k }], o: { mem: 'stl' } };
}
function shutAt(s, i, m, st) { // plus personne au comptoir : il va lire l'ardoise, et repassera à l'heure dite (shop_slate.readSlate)
  const S = stallAt(s, st.id); if (!S || !S.front.length) return -1; const g = runStep.reach(s, i, m, S.front[0][0], S.front[0][1], 1); if (g <= 0) return g;
  return shutAt.read && shutAt.read(s, i, st.id) ? 1 : -1;
}
function buyAt(s, i, m, st, now, n) { // au comptoir : regarder, demander, marchander, payer ; puis autre chose si le vendeur en a
  const j = st.to; m.tg = j; if (!stallOf(s, j) || !tending(s, j)) return m.sfb ? 1 : shutAt(s, i, m, st); // il a remballé
  const g = runStep.meet(s, i, m, j); if (g <= 0) return g; if (runStep.busy(m, now, STALL.talk)) return 0;
  const k = m.sfk || st.key, d = dealOf(s, i, j, k), ok = d && d.x === j && settle(s, d, pickH(s, i, now)); if (ok) m.sfb = (m.sfb | 0) + 1;
  if (!ok || m.sfb >= 2) return m.sfb || d ? 1 : -1;
  const X = waresOf(s, st.id), w = X && wantsOf(s, i).find((q) => q.w >= STALL.need && !q.swap && meets(s, i, q, X.L)); if (!w) return 1;
  m.sfk = meets(s, i, w, X.L)[0]; m.t = 0; return 0;
}

// --- les crochets ---
// runStep.meet : aller trouver j là où il est ; à son étal, on vient devant le comptoir.
function meet(s, i, m, j) { const c = counter(s, i, m, j, runStep.reach); if (c !== null) return c; const [x, y] = runStep.spot(s, j); return runStep.reach(s, i, m, x, y, 1); }
function post(s, i, n, r) { if (!stallPost(s, i, n, r) && post.prev) post.prev(s, i, n, r); }
// chooseGoal.stay : un marchand qui sert ne laisse son étal que pour ce qui presse (tant qu'il fait bon et que c'est l'heure).
const stays = (s, i, act, g) => act === 'work' && g.sc < STALL.stick && keeperAt.mine(s, i) >= 0 && keeperAt(s, keeperAt.mine(s, i)) === i;
const sold = (s, j, took) => { const S = stallOf(s, j); return S && keeperAt.shop(s, S.id) ? foodSold(s, S.id, j, took) : 0; }; // vivres d'un foyer (market_trip.shop)
const away = (s, j) => { const S = stallOf(s, j); return S ? (tending(s, j, S) ? 0 : 40) : 20; }; // on va d'abord chez qui est à son étal

function line(s, i, m) {
  if (m.k === 'stand') { const L = spareOf(s, i); return L.length ? `Je vends ${some(L[0][0])}${L[1] ? ' et ' + some(L[1][0]) : ''}. ${m.fs ? 'Approche, regarde.' : 'Je vais prendre un étal.'}` : 'J\'ai tout vendu, je remballe.'; }
  return (m.k === 'stall' ? `Je vais aux étals : il me faut ${some(m.S[0].key)}.` : '') || (line.prev ? line.prev(s, i, m) : '');
}
// À poser une fois par monde (barter_life.installBarter). Idempotent.
export function installStalls(mindLine) {
  shutAt.read = readSlate;
  for (const f of [standGoal, stallGoal]) if (!chooseGoal.more.includes(f)) chooseGoal.more.push(f);
  Object.assign(runStep.more, { stand, stall: buyAt }); runStep.meet = meet; if (runStep.more.shop) runStep.more.shop.sold = sold; chooseGoal.stay = stays; stallFor.away = away; haltPair.over = across; wantsOf.wish = (z, i) => wish(z).get(i) || '';
  if (stepNpcRoutines.post !== post) { post.prev = stepNpcRoutines.post; stepNpcRoutines.post = post; }
  mindLine.chain(line);
}
// Chaque minute (barter_life.stepBarter) : les marchands regarnissent ; près du héros, ils crient ce qu'ils ont. Rend le nombre d'étals tenus.
export function stepStalls(s) {
  let c = 0; const now = clock(s);
  for (const o of stallsOf.all()) if (keeperAt.shop(s, o.id)) stallPost.again(s, o.id);
  for (const t of stallsOf.towns()) for (const [i, S] of servingIn(s, t)) {
    c++; if (!keeperAt.shop(s, S.id) || tending(s, i, S) < 2) continue;
    if (waresOf(s, S.id)) foodSold.again(s, S.id, i);
    const n = getNpc(s, i, N); if ((now + i) % (STALL.cry * 2) === 0 && inBubble(s, n)) runStep.shout(s, i, n, i + now);
  }
  return c;
}
