// www/src/mate_town.js — Au bourg, les compagnons parlent aux gens (pur, 0 DOM/Three/aléa). L'un d'eux croise quelqu'un de son pays, un confrère, le
// garde de la porte, une marchande, un gamin : ils échangent deux ou trois phrases. Le héros arrêté, il fait quelques pas pour aller le trouver, et
// l'habitant s'arrête pour lui (npc_halt.haltPair.solo) ; en marche, c'est en passant. Une fois sur trois, l'habitant lui passe une vraie nouvelle ou un
// souvenir (npc_cross.cross), et le compagnon vient la rapporter au héros. Revoir les siens apaise le regret du pays (mate_past.js). Une personne n'est
// abordée qu'une fois par jour. État transitoire talkState(s) : met, town, tell, jamais sauvé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { townCell } from './settlement.js';
import { tradeOf } from './livelihood.js';
import { kinWord } from './memo_say.js';
import { personOf } from './npc_names.js';
import { cross } from './npc_cross.js';
import { haltPair } from './npc_halt.js';
import { hear } from './npc_meet.js';
import { mateState, sendOn, goOf } from './mate_go.js';
import { pastOf } from './mate_past.js';
import { bump } from './mate_ask.js';
import { talkState, hushed, speak } from './mate_talk.js';
import { TOWN, REPORT, fitLine } from './mate_talk_lines.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {}, OFF = FL.BEAST | FL.HOSTILE | FL.COMBAT | FL.PRISON | FL.FLEE | FL.DEAD | FL.ASLEEP | FL.PLAYER;
export const TOWNY = Object.freeze({ see: 9, pass: 2, walk: 6, still: 3, gap: 20, spread: 14, retry: 2, pas: 95, tell: 5, cross: 3, away: 3, again: 1440 }); // cases du héros ; cases en passant ; cases qu'il fait pour lui parler ; minutes d'arrêt du héros ; minutes ; minutes ; minutes ; pas d'arrêt ; minutes ; 1 fois sur ; jours sans revoir le pays ; minutes avant de redire la même phrase
const SHOP = /^(merchant|baker|weaver|dyer|tailor|herbalist|mapper|fisher|miller)$/, FARM = /^(farmer|peasant)$/, GUARD = /^(watch|soldier)$/;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// Ce que m aurait à dire à l'habitant v : [sorte, poids].
function matter(s, m, v) {
  const e = s.ext[m], o = s.ext[v] || {}, t = tradeOf(s, v), f = pastOf(s, m);
  if (kinWord(s, m, v)) return ['kin', 100]; if (t === 'child') return ['child', 52]; if (e.town !== undefined && e.town === o.town) return s.day - (e.hired | 0) < TOWNY.away ? ['fresh', 66] : ['home', 78]; if (f && f.trade === t && t) return ['trade', 70];
  return t === 'beggar' ? ['beggar', 50] : GUARD.test(t) ? ['guard', 44] : t === 'innkeeper' ? ['inn', 56] : t === 'smith' ? ['smith', 50] : SHOP.test(t) ? ['shop', 46] : FARM.test(t) ? ['farmer', 42] : ['small', 32];
}

// La conversation de cette sorte dite il y a le plus longtemps : [qui commence, répliques] ; rien si toutes l'ont été depuis peu.
function pick(T, k, h, now) {
  let best = null, old = now - TOWNY.again; const S = TOWN[k];
  for (const who of ['v', 'm']) for (let j = 0; S[who] && j < S[who].length; j++) { const key = 'w:' + k + who + j, t = T.used[key] ?? -1e6 + ((h >>> (j + (who === 'v' ? 0 : 9))) & 63); if (t < old) { old = t; best = [who, S[who][j], key]; } }
  if (best) T.used[best[2]] = now; return best;
}

// Ils se parlent, là, tout de suite.
function chat(s, m, v, k, now) {
  const T = talkState(s), h = hash2D(m * 31 + v, now, (s.seed | 0) ^ 0x70e4) >>> 0, still = !!(s.wt.wait && s.wt.wait.m >= TOWNY.still);
  T.met[m + ':' + v] = s.day; if (k === 'kin' || k === 'home') bump(s, m, { reg: k === 'kin' ? -8 : -3 });
  if (still && haltPair.solo(s, v, m, TOWNY.pas)) (mateState(s).stay || (mateState(s).stay = {}))[m] = s.tick + TOWNY.pas;
  if (h % TOWNY.cross === 0 && k !== 'child' && k !== 'beggar') { // une vraie nouvelle, un souvenir : il viendra le dire
    const e0 = s.events.length; if (cross(s, v, m) > 0) { const x = s.events.slice(e0).find((e) => e.t === 'cross' && e.a === v && /^(news|lore|memo)$/.test(e.k)); if (x) T.tell = { i: m, v, q: x.line.replace(/^(Tu sais la nouvelle \?|Écoute :) /, ''), f: x.f, t: now + TOWNY.tell }; return true; }
  }
  const x = pick(T, k, h, now) || pick(T, 'small', h, now); if (!x) return false; const [who, L] = x, a = who === 'v' ? v : m, b = a === v ? m : v;
  speak(s, speak.script(s, a, b, L, {}), /^(kin|home|fresh)$/.test(k) ? 'warm' : '', 'town'); return true;
}

// Il rapporte au héros ce qu'on vient de lui dire.
function tell(s, T, list, p, now) {
  const x = T.tell; if (now < x.t) return false; if (now > x.t + 60 || !list.includes(x.i)) { T.tell = null; return false; }
  if (goOf(s, x.i) || cheb(getNpc(s, x.i, A), p) > 5) return false; T.tell = null; if (x.f) hear(s, x.v, x.f, 'told');
  speak(s, [[x.i, s.playerIdx, fitLine(s, REPORT[(x.v + x.i) % REPORT.length], x.i, s.playerIdx, { n: personOf(s, x.v).first, q: x.q.charAt(0).toUpperCase() + x.q.slice(1) })]], '', 'told'); return true;
}

// Une minute de jeu (mate_eye.stepMateEye) : list = les compagnons éveillés et libres. Rend vrai si l'un d'eux a parlé, ou part parler.
export function stepMateTown(s, list, now) {
  if (!list.length) return false; const T = talkState(s), p = getNpc(s, s.playerIdx, P); if (hushed(s, p)) return false;
  if (T.tell && tell(s, T, list, p, now)) return true;
  if (now < T.town || !townCell(p.gridX, p.gridY)) return false; T.town = now + TOWNY.retry;
  const w = s.wt && s.wt.wait, still = !!w && w.m >= TOWNY.still, R = still ? TOWNY.walk : TOWNY.pass; let best = null, bs = -1;
  for (let v = 0; v < s.npcCount; v++) {
    const n = getNpc(s, v, B); if (cheb(n, p) > TOWNY.see || v === s.playerIdx || !(n.bitFlags & FL.ALIVE) || n.bitFlags & OFF || (s.ext[v] && s.ext[v].follow) || !haltPair.free(s, v)) continue;
    for (const m of list) {
      if (cheb(getNpc(s, m, A), n) > R || T.met[m + ':' + v] === s.day) continue;
      const [k, q] = matter(s, m, v), z = q + ((hash2D(m, v, now) >>> 0) % 20) - cheb(getNpc(s, m, A), n) * 2; if (z > bs) { bs = z; best = [m, v, k]; }
    }
  }
  if (!best) return false; const [m, v, k] = best; T.town = now + TOWNY.gap + ((hash2D(now, m, s.seed | 0) >>> 0) % TOWNY.spread);
  if (cheb(getNpc(s, m, A), getNpc(s, v, B)) <= TOWNY.pass) return chat(s, m, v, k, now);
  const n = getNpc(s, v, B); return sendOn(s, m, 'chat', n.gridX, n.gridY, { d: v, life: 14, leash: 10, act: (st, a) => ({ ok: haltPair.free(st, v) && chat(st, a, v, k, now) }) });
}
