// www/src/npc_spat.js — Les prises de bec (pur, 0 DOM/Three/aléa). Quelqu'un qui en colle un autre trop longtemps (le mendiant qui suit
// sa proie, l'enfant dans les jambes, le rival qui rôde, l'inconnu qui ne lâche pas, le héros qui suit celui qui vient de le planter
// là) finit par l'énerver : vite s'il est emporté, tard s'il est doux, jamais entre proches ni entre amis, et jamais là où l'on est
// ensemble sans y penser (la taverne, la veillée, le même ouvrage, le même toit). Il intimide ; l'autre, selon son cran (caractère,
// force, métier, âge), recule ou riposte en paroles, d'une pique vraie (spat_lines.js) ; alors le premier a le dernier mot, cède, ou
// bouscule. Le moral de chacun s'en ressent ; une querelle (s._sp.fd) rend les deux à cran trois jours. Le héros n'en saisit que ce
// qu'il écoute (listen.js) ; s'il est le collant, on le lui dit en face (bulles s._mt.q) et c'est à lui de répondre (spat_hero.js).
// État transitoire s._sp { pr: paire -> [série, tournée], cd: paire -> minute, fd: paire -> jour, h: scène du héros, x/m/r : où chacun
// était à la tournée d'avant, s'il a marché depuis } ; événement
// { t: 'spat', a (qui parle), b (à qui), k (threat, back, jab, last, yield, shove), line, hero? }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { npcRole } from './npc_look.js';
import { bondOf } from './npc_bonds.js';
import { tradeName } from './livelihood.js';
import { MEET } from './npc_meet.js'; import { utter } from './listen.js';
import { moodOf, threatLine, jabLine, backLine, endLine } from './spat_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, P = {};
// every : minutes entre deux tournées ; near : cases ; rounds : tournées de collage avant l'éclat selon l'humeur ; cd : minutes avant une
// autre prise de bec entre les deux ; feud : jours à cran ; max : scènes par tournée.
export const SPAT = Object.freeze({ every: 10, near: 2, rounds: Object.freeze({ hot: 2, cold: 3, soft: 4 }), cd: 360, feud: 3, max: 8, ear: MEET.ear, vol: 1.5 });
const PATIENT = { gentle: 2, jovial: 2, pious: 1, dreamy: 1, loyal: 1 };
const BRAVE = { bold: 2, hot: 2, proud: 2, greedy: 1, sly: 1, grim: 1, wary: -1, gentle: -1, dreamy: -1, pious: -1 };
const TOGETHER = /^(social|eat|drink|play|shelter|mourn)$/, STILL = /^(sleep|busy|hide|moot)$/, SAME = /^(work|watch|patrol|drill|guard|haul|rest|wake|pray)$/;
const sp = (s) => s._sp || (s._sp = { pr: new Map(), cd: new Map(), fd: new Map(), h: null });
const pk = (a, b) => Math.min(a, b) * 4096 + Math.max(a, b);
const temperOf = (s, i) => traitsOf(s, i).temper.k;
const actOf = (s, i) => (s.rt && s.rt[i] ? s.rt[i].act || '' : '');
const ok = (s, i, n) => i === s.playerIdx ? !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & FL.COMBAT)
  : !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.BEAST | FL.ASLEEP | FL.HOSTILE | FL.COMBAT | FL.PRISON | FL.GHOST)) && (n.ageLife & 7) >= 1 && !(s.ext[i] && (s.ext[i].follow !== undefined || s.ext[i].go)) && !(s.arrest && s.arrest.by === i) && !STILL.test(actOf(s, i));

// Le cran de i face à j : caractère, force, métier, âge (et un brin de hasard du jour).
export function braveOf(s, i, j) {
  const n = getNpc(s, i, M), o = getNpc(s, j, P), e = s.ext[i] || {}, role = i === s.playerIdx ? 'hero' : npcRole(n, e);
  let v = (BRAVE[temperOf(s, i)] | 0) + Math.max(-2, Math.min(2, Math.round(((n.level | 0) - (o.level | 0)) / 3)));
  if (/^(guard|soldier|warlord)$/.test(role) || e.job === 'watch') v += 2;
  if ((n.ageLife & 7) < 3) v -= 3; else if ((n.ageLife & 7) >= 4) v -= 1;
  if (role === 'beggar') v -= 1;
  if (i === s.playerIdx && e.gear && e.gear.weapon && e.gear.weapon !== 'fists') v += 1;
  return v + ((hash2D(i * 31 + j, s.day, s.seed ^ 0x5b7a) >>> 0) % 2);
}

// Combien de tournées a supporte b avant d'éclater (Infinity : jamais).
function limitOf(s, a, b) {
  const ea = s.ext[a] || {}, eb = s.ext[b] || {}, hero = b === s.playerIdx, bond = hero ? '' : bondOf(s, a, b);
  if (bond === 'kin' || bond === 'friend' || (ea.house && eb.house && ea.house[0] === eb.house[0] && ea.house[1] === eb.house[1])) return Infinity;
  if (ea.work && eb.work && ea.work[0] === eb.work[0] && ea.work[1] === eb.work[1]) return Infinity; // le même ouvrage
  const aa = actOf(s, a), ab = hero ? '' : actOf(s, b), together = TOGETHER.test(aa) && (hero || TOGETHER.test(ab));
  const P0 = s._tc && s._tc.get(a); if (hero && P0 && P0.open) return Infinity; // il parle avec le héros
  const W = s.wt, J = s.w && s.w.jb; // LINK fil « patrons et route » (PR 153, à la fusion) : qui fait route ensemble (s.wt.road, s.wt.rp), le commis et son patron (s.w.jb)
  if (hero ? W && W.road && W.road.i === a : W && W.rp && W.rp.d === s.day && W.rp.k && W.rp.k.has(pk(a, b))) return Infinity;
  if (J && (hero ? J.h && J.h.b === a : J.L && J.L.some((c) => (c[0] === a && c[2] === b) || (c[0] === b && c[2] === a)))) return Infinity;
  if (sp(s).fd.get(pk(a, b)) >= s.day || (hero && P0 && P0.go > s.tick)) return 1; // la querelle d'hier ; ou il vient de planter le héros, qui le suit encore
  const role = npcRole(getNpc(s, a, M), ea); if (role === 'merchant' && aa === 'work') return Infinity; // le chaland fait partie du métier
  const rb = hero ? 'hero' : npcRole(getNpc(s, b, P), eb);
  if (bond !== 'rival' && aa && aa === ab && SAME.test(aa) && rb !== 'beggar' && rb !== 'child') return Infinity; // côte à côte au même ouvrage, au même poste
  let r = SPAT.rounds[moodOf(temperOf(s, a))] + (PATIENT[temperOf(s, a)] | 0);
  if (bond === 'rival') r -= 1; else if (bond === 'neighbour') r += 1; if (rb === 'beggar') r -= 1;
  if (together) { if (bond !== 'rival') return Infinity; r += 1; } // à la taverne, à la veillée : on est ensemble sans y penser
  return Math.max(2, r);
}

// Toutes les 10 minutes de jeu : qui en suit un autre de trop près (tous deux ont marché, et sont encore à deux cases l'un de l'autre),
// tournée après tournée, et qui éclate. Rend le nombre de scènes.
export function stepSpats(s, clk, late) { // late : la bourrade attend sa phrase (sim_core)
  if (s._sp && s._sp.late && s._sp.late.length) lateShove(s);
  if (!clk || (s.minute | 0) % SPAT.every || s.combat) return 0;
  const S = sp(s), round = Math.floor((s.day * 1440 + (s.minute | 0)) / SPAT.every), B = new Map(), was = S.r === round - 1; let scenes = 0;
  if (!S.x || S.x.length < s.npcCount * 2) { S.x = new Int32Array(Math.max(4096, s.npcCount * 2)); S.d = new Int8Array(S.x.length); S.m = new Uint8Array(S.x.length >> 1); }
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, dx = x - S.x[i * 2], dy = y - S.x[i * 2 + 1]; // il a marché depuis la tournée d'avant, et vers où
    S.m[i] = was && Math.max(Math.abs(dx), Math.abs(dy)) >= 2 ? 1 : 0; S.d[i * 2] = Math.max(-99, Math.min(99, dx)); S.d[i * 2 + 1] = Math.max(-99, Math.min(99, dy)); S.x[i * 2] = x; S.x[i * 2 + 1] = y;
    if (!S.m[i] || !ok(s, i, n)) continue; const k = ((x >> 2) + 1024) * 4096 + (y >> 2) + 1024; (B.get(k) || B.set(k, []).get(k)).push(i, x, y);
  }
  S.r = round;
  if (S.pr.size > 4096) for (const [k, v] of S.pr) if (v[1] < round - 1) S.pr.delete(k);
  for (const [k, A] of B) {
    const bx = Math.floor(k / 4096), by = k % 4096;
    for (let u = 0; u < A.length; u += 3) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const L = B.get((bx + dx) * 4096 + by + dy); if (!L) continue;
      for (let v = 0; v < L.length; v += 3) { // deux qui marchent et restent collés : l'un suit l'autre
        const a = A[u], b = L[v]; if (b <= a || Math.max(Math.abs(L[v + 1] - A[u + 1]), Math.abs(L[v + 2] - A[u + 2])) > SPAT.near) continue;
        const key = pk(a, b), q = S.pr.get(key), n0 = q && q[1] === round - 1 ? q[0] + 1 : 1; S.pr.set(key, [n0, round]);
        if (scenes >= SPAT.max || (S.cd.get(key) | 0) > s.day * 1440 + s.minute) continue;
        const R = rolesOf(s, a, b); if (!R) continue; const [x, y] = R; if (n0 < limitOf(s, x, y)) continue;
        const now = s.day * 1440 + s.minute; S.pr.delete(key); scenes++;
        const r = y === s.playerIdx ? heroScene(s, x) : scene(s, x, y, late); S.cd.set(key, now + (r === 'back' || r === 'yield' ? 1440 : SPAT.cd)); // il a reculé : on ne l'y reprend pas de la journée
      }
    }
  }
  if (S.h && S.h.at + 600 < s.tick) S.h = null; // le héros n'a pas répondu : la scène s'éteint (spat_hero.js la clôt s'il s'éloigne)
  return scenes;
}

// [celui qui s'énerve, le collant], ou null. Le collant marche derrière l'autre ; le mendiant et l'enfant collent toujours. Un habitant
// qui suit le héros ne s'en prend pas à lui (c'est au héros de s'en agacer).
function rolesOf(s, a, b) {
  const S = sp(s), na = getNpc(s, a, M), nb = getNpc(s, b, P), ex = nb.gridX - na.gridX, ey = nb.gridY - na.gridY;
  const bf = ex * S.d[a * 2] + ey * S.d[a * 2 + 1] < 0, af = -ex * S.d[b * 2] - ey * S.d[b * 2 + 1] < 0; // b marche derrière a ; a derrière b
  if (a === s.playerIdx) return af ? [b, a] : null; if (b === s.playerIdx) return bf ? [a, b] : null;
  const ra = npcRole(getNpc(s, a, M), s.ext[a]), rb = npcRole(getNpc(s, b, M), s.ext[b]), pest = (r) => r === 'beggar' || r === 'child';
  if (pest(rb) && !pest(ra)) return [a, b]; if (pest(ra) && !pest(rb)) return [b, a];
  if (bf !== af) return bf ? [a, b] : [b, a];
  return limitOf(s, a, b) <= limitOf(s, b, a) ? [a, b] : [b, a];
}
const ctxOf = (s, a, b) => b === s.playerIdx ? 'hero' : bondOf(s, a, b) === 'rival' ? 'rival' : (() => { const r = npcRole(getNpc(s, b, P), s.ext[b]); return r === 'beggar' || r === 'child' ? r : 'any'; })();

// Le fait vrai qui pique : bourse vide, balafre, âge, métier ; sinon rien.
export function factOf(s, a) {
  const n = getNpc(s, a, M), e = s.ext[a] || {}, job = a === s.playerIdx ? '' : tradeName(s, a);
  if ((n.copper | 0) < 4) return ['poor', job];
  if (e.mk && (e.mk[0] >>> 24) & 63) return ['scar', job];
  if ((n.ageLife & 7) >= 4) return ['old', job];
  if (job && !/^(au foyer|mendiant|enfant|)$/.test(job)) return ['job', job];
  return ['', job];
}

function mood(s, i, d) { const n = getNpc(s, i, M); setNpc(s, i, { moral: Math.max(0, Math.min(255, (n.moral | 0) + d)) }); }
function speak(s, a, b, k, line, extra) {
  s.events.push(Object.assign({ t: 'spat', a, b, k, line, tick: s.tick }, extra || {}));
  const me = s.playerIdx, Q = s._mt && s._mt.q; if (me < 0 || a === me) return;
  if (b !== me) { utter(s, a, b, line, { vol: SPAT.vol, tone: 'cold', once: 1 }); return; } // on hausse le ton : cela porte un peu plus loin
  if (!Q) return;
  const p = getNpc(s, me, P), n = getNpc(s, a, M); if (Math.max(Math.abs(p.gridX - n.gridX), Math.abs(p.gridY - n.gridY)) > SPAT.ear) return;
  Q.push({ i: a, text: line, t: Q.length ? Math.max(s.tick, Q[Q.length - 1].t + MEET.reply) : s.tick });
}

// La bourrade vient avec sa phrase, pas avant la menace (e.at : l'heure de la phrase, posée par npc_halt.stepHalt) ; un combat l'efface.
function lateShove(s) {
  const S = sp(s); S.late = S.late.filter((q) => {
    if (s.tick < (q.e.at === undefined ? q.t0 + 1 : q.e.at)) return true;
    const a = getNpc(s, q.a, N), b = getNpc(s, q.b, M); if (!s.combat && ok(s, q.a, a) && ok(s, q.b, b) && Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY)) <= SPAT.near) shove(s, q.a, q.b);
    return false;
  });
}
// Une vraie bourrade (anim_live, sons, main nue qui s'exerce : knack, practice) ; l'habitant bousculé recule d'une case si elle est libre.
export function shove(s, a, b) {
  s.events.push({ t: 'shove', a, d: b, ok: 1, spat: 1, tick: s.tick }); if (b === s.playerIdx) return;
  const na = getNpc(s, a, M), nb = getNpc(s, b, P), x = nb.gridX + Math.sign(nb.gridX - na.gridX), y = nb.gridY + Math.sign(nb.gridY - na.gridY);
  if ((x !== nb.gridX || y !== nb.gridY) && s.blocked && !s.blocked(x, y, b)) setNpc(s, b, { gridX: x, gridY: y });
  if (shove.rise) shove.rise(s, a, b); // entre gens de deux bourgs en froid, la bourrade tourne à la rixe (amity_fray.js)
}

// a s'énerve contre b (deux habitants) : menace, recul ou pique, puis le dernier mot.
export function scene(s, a, b, late) {
  const d = s.day, ma = moodOf(temperOf(s, a)), mb = moodOf(temperOf(s, b)), kid = (getNpc(s, b, P).ageLife & 7) < 3;
  speak(s, a, b, 'threat', threatLine(ctxOf(s, a, b), ma, a, b, d));
  const vb = braveOf(s, b, a);
  if (vb < 2 && !(vb >= 1 && mb !== 'soft')) { speak(s, b, a, 'back', backLine(kid, a, b, d)); mood(s, b, -8); mood(s, a, 3); return 'back'; }
  const [f, job] = factOf(s, a); speak(s, b, a, 'jab', jabLine(f || mb, mb, a, b, d, job));
  const va = braveOf(s, a, b), k = ma === 'hot' && mb === 'hot' && va >= 1 ? 'shove' : va < vb - 1 ? 'yield' : 'last';
  speak(s, a, b, k, endLine(k, a, b, d));
  if (k === 'shove') { mood(s, a, -12); mood(s, b, -12); sp(s).fd.set(pk(a, b), s.day + SPAT.feud); if (late) (sp(s).late || (sp(s).late = [])).push({ a, b, e: s.events[s.events.length - 1], t0: s.tick }); else shove(s, a, b); } else if (k === 'yield') { mood(s, a, -10); mood(s, b, 6); } else mood(s, b, -4);
  return k;
}

// b est le héros : a l'intimide et attend sa réponse (spat_hero.js : reculer, riposter, le toiser).
function heroScene(s, a) {
  const line = threatLine('hero', moodOf(temperOf(s, a)), a, s.playerIdx, s.day);
  sp(s).h = { a, line, at: s.tick };
  speak(s, a, s.playerIdx, 'threat', line, { hero: 1 });
  return 'threat';
}
scene.hero = heroScene;
scene.GEST = Object.freeze({ threat: 'point', jab: 'taunt', last: 'arms_crossed', yield: 'shrug', back: 'step_back' }); // le geste qui va avec chaque phrase (spat_fx.js, said_fx.js) ; la bourrade : événement « shove »
