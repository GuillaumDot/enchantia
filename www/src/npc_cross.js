// www/src/npc_cross.js — Ce que les habitants se disent quand ils se croisent (pur, 0 DOM/Three/aléa). Deux passants à deux pas l'un
// de l'autre, à toute heure, s'arrêtent parfois et se passent quelque chose de vrai : une nouvelle que l'un porte et l'autre pas (elle
// voyagera avec lui jusqu'au prochain lieu : tid_carry.give), un souvenir qu'il ne sait pas (memo.tell), ce qu'on pense du héros (l'avis
// glisse, le nom circule), un savoir qui lui sert (lore). Rien ne se dit à qui l'on ne fait pas confiance : la réserve tranche (reserve.js,
// entre habitants : les siens, le même bourg). Le héros n'en saisit, et n'en retient, que ce qu'il écoute (listen.js).
// État transitoire s._cx (paires déjà causé, jamais sauvegardé) ; événement { t: 'cross', a, b, k, line, reply, day }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { opinionOf, addOpinion } from './npc_bonds.js';
import { tellOf, openOf } from './reserve.js';
import { carried, give, carrierOk } from './tid_carry.js';
import { tidById, knownAt, placeNear } from './tidings.js';
import { factLine, sayTiding } from './tid_say.js';
import { MK, MEMO, tell } from './memo.js';
import { memLine, replyTo, toTell } from './memo_say.js';
import { voiced } from './voice.js';
import { LORE, loreFor, learnLore } from './lore.js';
import { LISTEN, utter } from './listen.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
export const CROSS = Object.freeze({ every: 10, near: 2, again: 360, max: 60, step: 2, odds: 3, rumor: 30, glide: 3, cap: 20 }); // minutes, cases, minutes avant de recauser, paires par tournée, paires qui causent à chaque pas, 1 chance sur 3, avis fort, pas, plafond du ouï-dire
const CHATTY = { jovial: 2, curious: 2, gentle: 1, dreamy: 1, greedy: 1, hot: 1, wary: -1, grim: -1, stoic: -1 };
const STILL = /^(sleep|mourn|busy|rest|shelter|hide|moot)$/;
const g = (f, m, w) => (f ? w : m);
const cx = (s) => s._cx || (s._cx = new Map());
const ok = (s, i, n) => n.bitFlags & FL.ALIVE && !(n.bitFlags & (FL.BEAST | FL.ASLEEP | FL.HOSTILE | FL.COMBAT | FL.PLAYER | FL.PRISON | FL.GHOST)) && (n.ageLife & 7) >= 3
  && !(s.rt && s.rt[i] && STILL.test(s.rt[i].act || '')) && !(s.ext[i] && s.ext[i].follow);
const says = (s, a, b, t) => tellOf(s, a, t, b).v === 'tell';
const minute = (s) => s.day * 1440 + (s.minute | 0);

// Une tournée (toutes les CROSS.every minutes de jeu) : les paires à portée de voix, une causerie au plus par personne. Les paires sont
// formées d'un coup, puis causent à raison de CROSS.step par pas de simulation (soixante d'un coup figeaient l'image 20 à 40 ms).
// Rend le nombre de choses passées à ce pas.
export function stepCross(s, clk) {
  const Q = s._cxq || (s._cxq = []); let done = 0; if (s.combat) { Q.length = 0; return 0; }
  if (clk && !((s.minute | 0) % CROSS.every)) pairUp(s, Q);
  for (let k = 0; k < CROSS.step && Q.length; k++) { const b = Q.pop(), a = Q.pop(); if (ok(s, a, getNpc(s, a, N)) && ok(s, b, getNpc(s, b, N))) done += cross(s, a, b); } // entre-temps, l'un a pu mourir ou s'endormir
  return done;
}
function pairUp(s, Q) {
  const B = new Map(), C = cx(s), now = minute(s), busy = new Set(); let pairs = 0; Q.length = 0;
  const N0 = s.npcCount, off = N0 ? ((now / CROSS.every) * 131) % N0 : 0; // chaque tournée commence ailleurs : tout le monde a son tour
  for (let z = 0; z < N0; z++) { const i = (z + off) % N0, n = getNpc(s, i, N); if (!ok(s, i, n)) continue; const k = ((n.gridX >> 2) + 1024) * 4096 + (n.gridY >> 2) + 1024; (B.get(k) || B.set(k, []).get(k)).push(i, n.gridX, n.gridY); }
  if (C.size > 4096) for (const [k, t] of C) if (now - t > CROSS.again) C.delete(k);
  for (const [k, A] of B) {
    const bx = Math.floor(k / 4096), by = k % 4096;
    for (let u = 0; u < A.length && pairs < CROSS.max; u += 3) {
      const a = A[u]; if (busy.has(a)) continue;
      const b = mate(s, B, bx, by, a, A[u + 1], A[u + 2], busy, C, now); if (b < 0) continue;
      pairs++; busy.add(a); busy.add(b); C.set(Math.min(a, b) * 4096 + Math.max(a, b), now);
      Q.push(a, b);
    }
  }
}
// Le voisin libre le plus proche de a (dans sa case et les huit autour) avec qui il n'a pas causé depuis CROSS.again minutes, si l'envie y est.
function mate(s, B, bx, by, a, ax, ay, busy, C, now) {
  let best = -1, bd = 1e9;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const L = B.get((bx + dx) * 4096 + by + dy); if (!L) continue;
    for (let v = 0; v < L.length; v += 3) {
      const b = L[v]; if (b === a || busy.has(b)) continue;
      const d = Math.max(Math.abs(L[v + 1] - ax), Math.abs(L[v + 2] - ay)); if (d > CROSS.near || d >= bd) continue;
      const t = C.get(Math.min(a, b) * 4096 + Math.max(a, b)); if (t !== undefined && now - t < CROSS.again) continue;
      best = b; bd = d;
    }
  }
  if (best < 0) return -1;
  const h = hash2D(a * 977 + best, now, s.seed | 0) >>> 0, ch = (CHATTY[traitsOf(s, a).temper.k] | 0) + (CHATTY[traitsOf(s, best).temper.k] | 0);
  return h % Math.max(1, CROSS.odds - ch) === 0 ? best : -1;
}

// a et b causent : chacun dit ce qu'il a de vrai que l'autre ignore (un échange dans chaque sens au plus). Rend le nombre de choses passées.
export function cross(s, a, b) {
  const h = hash2D(a + 31 * b, minute(s), s.seed | 0) >>> 0, [p, q] = (h >>> 9) & 1 ? [b, a] : [a, b]; let k = 0;
  for (const f of cross.first) { const d = f(s, p, q, h); if (d) return d; } // on échange d'abord ce qu'on a à échanger (barter_life.js)
  for (const [t, l] of [[p, q], [q, p]]) { const x = pass(s, t, l, h); if (x) { say(s, t, l, x, h); k++; } }
  return k;
}
cross.first = []; // ce qui passe avant la causerie : (s, a, b, h) => nombre de choses passées (0 : on cause)
// a dit x.line à b, qui répond x.reply, chacun de sa voix (voice.js) : événement, et bulles si le héros est à portée d'oreille.
function say(s, a, b, x, h = 0) {
  x.line = voiced(s, a, x.line, h); x.reply = voiced(s, b, x.reply, h >>> 7);
  s.events.push({ t: 'cross', a, b, k: x.k, line: x.line, reply: x.reply, day: s.day, tick: s.tick, ...(x.id ? { f: { line: x.line, lvl: x.lvl | 0, id: x.id } } : null) });
  overheard(s, a, b, x); return x;
}
cross.say = say;
cross.deaf = null; // (s, a, b, nouvelle) => ce que répond b s'il ne veut pas l'entendre, '' sinon
cross.more = []; // d'autres fils ajoutent ce qui passe d'une bouche à l'autre : (s, a, b, h) => { k, line, reply } | null

// Ce que a dit à b : une nouvelle, un souvenir, l'avis sur le héros, un savoir. null s'il n'a rien de vrai à dire ou ne veut pas.
function pass(s, a, b, h) {
  if (says(s, a, b, 'news')) { const x = tiding(s, a, b) || lore(s, a, b); if (x) return x; }
  if (says(s, a, b, 'others')) { const x = memory(s, a, b, h) || rumor(s, a, b); if (x) return x; }
  for (const f of cross.more) { const x = f(s, a, b, h); if (x) return { by: a, ...x }; }
  return null;
}
// Une nouvelle que a porte et pas b : b la portera à son tour (tid_carry.stepCarry la dira au prochain lieu).
function tiding(s, a, b) {
  if (!s.w || !s.w.nv || !carrierOk(s, a) || !carrierOk(s, b)) return null;
  const have = new Set(carried(s, b)); let best = null;
  for (const id of carried(s, a)) { if (have.has(id)) continue; const t = tidById(s, id); if (t && t.k !== 'realm' && !(t.a && t.a[0] === b && /^(missing|rob|death)$/.test(t.k)) && (!best || t.lv > best.lv || (t.lv === best.lv && (t.d > best.d || (t.d === best.d && t.i > best.i))))) best = t; } // le plus grave, puis le plus frais
  if (!best) return null;
  const line = factLine(s, best); if (!line) return null;
  const no = cross.deaf ? cross.deaf(s, a, b, best) : ''; if (no) return { by: a, k: 'news', id: 'n:' + best.i, lvl: best.lv, line: `Tu sais la nouvelle ? ${line}`, reply: no }; // il n'en a que faire : il ne la répétera pas (refuse.js)
  give(s, b, best.i); if (cross.gave) cross.gave(s, a, b, best.i);
  return { by: a, k: 'news', id: 'n:' + best.i, lvl: best.lv, line: `Tu sais la nouvelle ? ${line}`, reply: best.lv >= 2 ? 'Pas possible… Il faut que je le dise aux miens.' : 'Ah ? Je ne savais pas.' };
}
// Un souvenir que a garde et que b ne sait pas (le plus fort d'abord) : b le garde aussi.
function memory(s, a, b, h) {
  const L = s.w && s.w.mo ? s.w.mo.L : null; if (!L || !L.length) return null;
  const m = toTell(s, a, b, L); if (!m || m.length >= 7 + MEMO.told || !tell(s, a, b, m)) return null; // déjà sur toutes les lèvres : la veillée s'en charge (memo_talk)
  s.events.push({ t: 'memo_told', by: a, to: b, k: MK[m[1]][0], tick: s.tick });
  return { by: a, k: 'memo', line: memLine(s, a, m, b), reply: replyTo(s, m, h >>> 5) };
}
// Ce que a pense du héros quand il en pense fort : l'avis de b glisse vers le sien (jamais au-delà de CROSS.cap par ouï-dire), et le nom circule.
function rumor(s, a, b) {
  const me = s.playerIdx; if (me < 0) return null;
  const oa = opinionOf(s, a), ob = opinionOf(s, b), ea = s.ext[a] || {}, eb = s.ext[b] || (s.ext[b] = {});
  if (Math.abs(oa) < CROSS.rumor || Math.sign(oa) * ob >= CROSS.cap || openOf(s, b, a).v < 0) return null; // b n'écoute que qui il croit
  addOpinion(s, b, Math.sign(oa) * CROSS.glide);
  const named = ea.hn, f = personOf(s, me).sex, who = named ? personOf(s, me).first : g(f, 'l\'étranger', 'l\'étrangère'); if (named) eb.hn = 1;
  return oa > 0 ? { by: a, k: 'rumor', line: `Tu as croisé ${who} ? ${g(f, 'Il', 'Elle')} est de bonne foi, crois-moi.`, reply: 'Si tu le dis, je veux bien le croire.' }
    : { by: a, k: 'rumor', low: 1, line: `Méfie-toi de ${who}. Rien de bon ne vient de ${g(f, 'lui', 'elle')}.`, reply: 'Je garderai l\'œil ouvert.' };
}
// Un savoir que a tient sur la bête qui ronge le pays de b : b l'apprend.
function lore(s, a, b) {
  const [k] = loreFor(s, a, b, 1, 4); if (k === undefined || !learnLore(s, b, k, a)) return null; // seulement la bête qui ronge son pays : on prévient, on ne fait pas la leçon
  return { by: a, k: 'lore', line: `Écoute : ${LORE[k][1].charAt(0).toLowerCase() + LORE[k][1].slice(1)}`, reply: 'Bon à savoir. Merci.' };
}
// Près du héros, les deux répliques se disent pour de bon : il les saisit s'il les écoute, et la nouvelle entre alors au journal (listen.js).
// Ce qu'on murmure contre lui se dit à voix basse.
function overheard(s, a, b, x) {
  const vol = x.low ? LISTEN.low : 1;
  if (utter(s, a, b, x.line, { vol, f: x.id ? { line: x.line, lvl: x.lvl | 0, id: x.id } : null })) utter(s, b, a, x.reply, { vol });
}

// « Quelles nouvelles ? » : ce que i porte d'ailleurs et que son lieu ne sait pas encore (npc_news.newsFacts.more) : [{ line, lvl, id }].
export function carriedNews(s, i) {
  if (!s.w || !s.w.nv) return [];
  const n = getNpc(s, i, M), p = placeNear(n.gridX, n.gridY), out = [];
  for (const id of carried(s, i)) { const t = tidById(s, id); if (!t || t.k === 'realm' || (p >= 0 && knownAt(s, t, p))) continue; const line = sayTiding(s, t, 'walker', t.d, p); if (line) out.push({ line, lvl: t.lv, id: 'n:' + t.i }); }
  return out.sort((x, y) => y.lvl - x.lvl).slice(0, 2);
}
