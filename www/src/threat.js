// www/src/threat.js — Ennemis qui jugent avant d'engager (Gothic / Kenshi). Chaque menace passe par calme -> doute -> observation
// discrète (elle t'a vu, te jauge : judge.js) -> attaque annoncée « ! » (elle s'arrête, crie, laisse le temps de fuir ou frapper) puis traque,
// ou approche à pas de loup pour surprendre, ou bataille d'ego (elle se montre et tient sa place), ou elle te laisse passer, s'en moque, recule.
// Le héros la repère ou non (perceive.js) ; le plus vif tranche (initiative.js). Logique pure (aucun DOM) : état transitoire
// s.th[idx] = { st, sus, t, see, m, w, d0 } et s.thm[idx] = { m, u } (décision tenue), jamais sauvegardés.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc, setNpc } from './state.js'; import { occupantAt } from './collide.js';
import { enterCombat } from './combat.js';
import { isCalm } from './interact_beast.js';
import { beastTemper } from './beast_mood.js';
import { tameKind } from './fauna.js';
import { bloodScent } from './wounds.js'; import { mistAt } from './strait.js';
import { isFeud, inParty, foes } from './relations.js';
import { judge, JUDGE } from './judge.js'; import { initOf, opener, awareOf, INIT } from './initiative.js';
import { sightOf, spot, moved, canHide, noticeR, speedOf } from './perceive.js'; import { strike } from './eco_hunt.js';
import { roomAt } from './interiors.js'; import { hailOn, hailBegin, hailStep } from './hail_hero.js'; import { circleStep } from './mob_pack.js'; import { pursuers } from './pursuit.js'; // le brigand qui veut ta bourse te hèle avant d'attaquer

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, O = {};
export const SIGHT = [5, 3, 2]; // rayon de détection (cases) : debout / accroupi / couché
export const THREAT = { suspect: 0.45, warnS: 2.4, stepS: 0.62, beastStepS: 0.45, leash: 5, grace: 150, calm: 20, watchS: 1.2, standS: 2.4, stalkK: 1.6, passT: 600, coldT: 1500, shunT: 400, far: 16 }; // observer, tenir tête, pas de loup ; décisions tenues (ticks) ; au-delà de far cases, rien
export const ST = { IDLE: 0, DOUBT: 1, ALERT: 2, CHASE: 3 };

const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const isAdult = (n) => (n.ageLife & 7) >= 2;
export const isThreat = (n, s, i) => !(s && isCalm(s, i)) && !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.ASLEEP | FL.FLEE)) && isAdult(n) &&
  !!((n.bitFlags & FL.HOSTILE) || (s && (isFeud(s, i) || foes.enemy(s, s.playerIdx, i))) || ((n.bitFlags & FL.BEAST) && (n.beastVar & 3) !== 3 && (!s || beastTemper(s, i, n) === 2))); // le cerf fuit ; loup, sanglier, ours selon leur tempérament (beast_mood.js)

// Rayon de détection effectif : posture, nuit (-1), course (+2), neige sous les pieds (-1), bourse qui tinte (+1).
export function detectionRadius(s, posture = 0, sprint = false) {
  const night = s.minute < 6 * 60 || s.minute >= 21 * 60;
  const p = s.grid && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null, fog = p ? Math.round(2 * mistAt(s.grid.seed, p.gridX, p.gridY)) : 0; // brume d'un débouché : -2
  return Math.max(1, SIGHT[posture % 3] - fog - (night ? 1 : 0) + (sprint ? 2 : 0) - (s.wt && s.wt.hush && !sprint ? 1 : 0) + (s.wt && s.wt.jingle ? 1 : 0) + (bloodScent(s, s.playerIdx) >> 1)); // la neige étouffe les pas (tracks.js), une bourse lourde tinte (money.js), le sang se sent (wounds.js)
}

// Portée d'engagement d'une menace : arc / fronde tirent à distance, le reste doit venir au contact.
export function threatReach(s, i) {
  const g = s.ext && s.ext[i] && s.ext[i].gear, w = g && WEAPON_MATRIX[g.weapon];
  return Math.max(1, Math.min(4, w ? w.range | 0 : 1));
}

export function threatOf(s, i) { return (s.th && s.th[i]) || null; }

function free(s, x, y, self) {
  return !(s.blocked && s.blocked(x, y, self)) && occupantAt(s, x, y, self) < 0; // décor, êtres, coins : une seule règle (collide.js)
}

function stepTo(s, i, n, p) { // un pas vers le joueur, contournement sur un axe sinon
  const dx = Math.sign(p.gridX - n.gridX), dy = Math.sign(p.gridY - n.gridY);
  if (s.up && s.up.vt && s.up.vt[i] > s.tick) return false; if (s.hop && s.blocked && s.blocked(n.gridX + dx, n.gridY + dy) && s.hop(i, n, p.gridX - n.gridX, p.gridY - n.gridY)) return true; // une barrière entre eux : par-dessus (vault.js)
  const tries = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : dx ? [[dx, 0], [dx, 1], [dx, -1]] : [[0, dy], [1, dy], [-1, dy]];
  for (const [ax, ay] of tries) { const x = n.gridX + ax, y = n.gridY + ay; if (free(s, x, y, i)) { setNpc(s, i, { gridX: x, gridY: y }); return true; } }
  return false;
}

function calmAll(s, out) {
  if (!s.th) return; s.hlh = -1; // plus personne ne hèle le héros (hail_hero.js)
  for (const k in s.th) { if (s.th[k].st >= ST.ALERT && s.th[k].m !== 'stalk') out.push({ k: 'lost', idx: +k }); delete s.th[k]; }
}

const pace = (s, i) => Math.max(0.5, Math.min(1.6, 1 + (initOf(s, s.playerIdx) - initOf(s, i)) / 10)); // le plus vif se décide le plus vite
function remember(s, i, m) { (s.thm || (s.thm = {}))[i] = { m, u: s.tick + THREAT[m + 'T'] }; } // décision tenue un moment (pass, cold, shun)
function backOff(s, i, n, p) { // il recule : la bête détale vers son coin, l'homme rentre à son camp
  if (n.bitFlags & FL.BEAST) { strike.rout(s, i, p.gridX, p.gridY); return; }
  const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  e.calm = s.tick + THREAT.shunT; (s.react || (s.react = {}))[i] = { act: 'shelter', t: s.tick + THREAT.shunT };
}

// Fin de l'observation : il juge (judge.js) et choisit. Retourne -1 si l'entrée disparaît (il laisse passer, s'en moque, recule).
function decide(s, i, n, t, d, p, out) {
  const r = judge(s, i, s.playerIdx, { w: t.w, hidden: canHide(s, s.playerIdx, i, n, t) }), k = r.k;
  t.want = r.want; t.grit = r.grit; t.d0 = d; t.w = 1;
  const hk = hailOn(s, i, k); // 1 : le voleur hèle (« Halte ! Ta bourse ou ta vie », hail_hero.js) ; 2 : il a déjà eu affaire au héros aujourd'hui
  if (hk === 2) { remember(s, i, 'pass'); out.push({ k: 'pass', idx: i, seen: t.see >= 1 }); return -1; }
  if (hk && k !== 'ambush') { hailBegin(s, i, t, k, d, out); return 0; }
  if (k === 'attack') { t.st = ST.ALERT; t.m = ''; t.t = THREAT.warnS * pace(s, i); out.push({ k: 'alert', idx: i }); }
  else if (k === 'stand') { t.st = ST.ALERT; t.m = 'stand'; t.t = THREAT.standS * pace(s, i); out.push({ k: 'alert', idx: i, m: 'stand' }); s.events.push({ t: 'standoff', idx: i, k: 'stand' }); }
  else if (k === 'ambush') { t.st = ST.CHASE; t.m = 'stalk'; t.t = 0; t.hl = hk; out.push({ k: 'stalk', idx: i }); } // hl : il surgira tout près pour le héler
  else { remember(s, i, k); out.push({ k, idx: i, seen: t.see >= 1 }); if (k === 'shun') backOff(s, i, n, p); if (k === 'pass') s.events.push({ t: 'standoff', idx: i, k }); return -1; }
  return 0;
}

// Bataille d'ego (il s'est montré et tient sa place) : le héros recule -> il le laisse (sauf la bête qui chasse un fuyard), avance -> il
// charge ou cède selon son cran, reste planté -> le plus vif tranche au bout de standS. Retourne 1 = il charge, -1 = il cède, 0 = rien encore.
function standoff(s, i, n, t, d, p, sprint, out) {
  const beast = n.bitFlags & FL.BEAST, r = { want: t.want, grit: t.grit };
  if (d >= t.d0 + 2) {
    if (beast && sprint && t.want >= 0.5 && t.grit >= JUDGE.hold) return 1; // on ne court pas devant un loup
    remember(s, i, 'pass'); out.push({ k: 'pass', idx: i, seen: true }); s.events.push({ t: 'standoff', idx: i, k: 'pass' }); return -1;
  }
  if (d < t.d0 && (d <= 2 || d <= t.d0 - 2)) { // il avance sur lui : épreuve de cran
    if (judge.press(r)) return 1;
    remember(s, i, 'shun'); out.push({ k: 'shun', idx: i, seen: true }); backOff(s, i, n, p); return -1;
  }
  if (t.t > 0) return 0;
  if (judge.hold(r)) return 1;
  remember(s, i, 'pass'); out.push({ k: 'pass', idx: i, seen: true }); s.events.push({ t: 'standoff', idx: i, k: 'pass' }); return -1;
}

function chaseStep(s, i, n, t, p, slow) { // un pas vers le joueur (plus lent à pas de loup) ; renvoie la nouvelle distance
  if (s.up && s.up.vt && s.up.vt[i] > s.tick) return cheb(n, p); // au-dessus d'une barrière : il retombe d'abord (vault.js), même aux trousses du héros
  t.t = 1 / speedOf(s, i, slow ? 'sneak' : 'run'); // chacun à sa vitesse (perceive.js) : le loup court plus vite que le brigand en armure
  const c = (t.way && t.way.length) || !stepTo(s, i, n, p) ? t.pu && pursuers.round(s, i, n, t, p) : null; if (c) setNpc(s, i, { gridX: c[0], gridY: c[1] }); // aux trousses du héros : il contourne (pursuit.js)
  return cheb(getNpc(s, i, N), p);
}

// Pas de perception (appelé à 4 Hz). Retourne { alert 0..1, combat, by, ev[] } ; ev = { k: notice|watch|spot|alert|stalk|chase|pass|cold|shun|lost|engage, idx }.
// Chaque menace : calme -> doute -> elle l'observe sans se montrer (watch, judge.js) -> elle attaque en s'annonçant (« ! »), le guette pour
// le surprendre (stalk), se montre et tient sa place (stand), le laisse passer, s'en moque ou recule. Le héros la repère ou non (perceive.js).
export function stepThreats(s, st, dt, sprint = false) {
  const out = [];
  st.calm = Math.max(0, (st.calm || 0) - dt);
  if (s.combat) { st.wasCombat = true; st.alert = 0; if (s.th) s.th = {}; return { alert: 0, combat: false, by: -1, ev: out }; }
  if (st.wasCombat) { st.wasCombat = false; st.calm = THREAT.calm; }
  const p = getNpc(s, s.playerIdx, P), th = s.th || (s.th = {}); if (s.prs && pursuers(s, p, th, out)) st.calm = 0; // il a refusé la reddition, ou laissé filer pour chasser : pas de répit
  if (s.tick < THREAT.grace || s.tick < (s.graceT | 0) || st.calm > 0 || !(p.bitFlags & FL.ALIVE)) { calmAll(s, out); st.alert = 0; return { alert: 0, combat: false, by: -1, ev: out }; }
  const H = sightOf(s, s.playerIdx), thm = s.thm; // les yeux du héros ; chacun l'entend et le voit avec ses propres sens (perceive.noticeR)
  let alert = 0, engage = -1, sur = false;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx || (!th[i] && Math.max(Math.abs(s.dv.getInt16(i * 64 + 4, true) - p.gridX), Math.abs(s.dv.getInt16(i * 64 + 6, true) - p.gridY)) > THREAT.far)) continue; // la distance d'abord : le tempérament de chaque bête du monde coûtait 11 ms d'un coup, 4 fois par seconde
    const n = getNpc(s, i, N);
    if (!isThreat(n, s, i)) { const t0 = th[i]; if (t0 && t0.m === 'hail' && t0.h.r) hailStep(s, i, n, t0, cheb(n, p), p, dt, out); if (t0) delete th[i]; continue; } // payé, il se calme : l'issue du hèlement se dit encore
    let d = cheb(n, p), t = th[i], go = 0;
    if (d > THREAT.far + ((t && t.pu) | 0) || roomAt.apart(n.gridX, n.gridY, p.gridX, p.gridY)) { if (t) { if (t.st >= ST.ALERT && t.m !== 'stalk' && !t.pu) out.push({ k: 'lost', idx: i }); delete th[i]; } continue; }
    const R = noticeR(s, i, s.playerIdx, sprint); // vue, ouïe, flair, sens du Cercle de i ; bruit et discrétion du héros
    if (thm && thm[i]) { if (thm[i].u > s.tick && d > 1) { if (t) delete th[i]; continue; } delete thm[i]; } // il a déjà choisi de le laisser
    if (!t) { if (d > Math.max(R, H)) continue; t = th[i] = { st: ST.IDLE, sus: 0, t: 0, see: 0, m: '', w: 0, d0: d, x: n.gridX, y: n.gridY }; }
    if (spot(s, s.playerIdx, i, n, t, d, dt, moved(t, n))) { // le héros vient de le repérer
      out.push({ k: 'spot', idx: i, m: t.m || (t.st ? 'doubt' : 'unaware') });
      if (t.m === 'stalk') { if (t.hl) hailBegin(s, i, t, 'attack', d, out); else { t.m = ''; out.push({ k: 'chase', idx: i, m: 'out' }); } } // débusqué : il charge à découvert (le voleur le hèle)
    }
    if (t.m === 'watch') { // il l'a vu, il l'observe sans se montrer : allure d'abord, savoir-faire ensuite
      t.w = Math.min(1, t.w + dt / THREAT.watchS); t.t -= dt;
      if (d <= 1 && !hailOn.who(s, i)) go = 1; else if ((t.t <= 0 || d <= 2) && decide(s, i, n, t, d, p, out) < 0) { delete th[i]; continue; }
    } else if (t.m === 'stand') {
      t.t -= dt; if (d > R + THREAT.leash) { t.st = ST.DOUBT; t.sus = 0.6; t.m = ''; out.push({ k: 'lost', idx: i }); continue; }
      const k = d <= 1 ? 2 : standoff(s, i, n, t, d, p, sprint, out);
      if (k < 0) { delete th[i]; continue; }
      if (k === 2) go = 1; else if (k === 1) { t.st = ST.CHASE; t.m = ''; t.t = 0; out.push({ k: 'chase', idx: i }); } else circleStep(s, i, n, p, t, dt); // la bête tourne autour de lui (mob_pack.js)
    } else if (t.m === 'hail') { if (hailStep(s, i, n, t, d, p, dt, out) < 0) { delete th[i]; continue; } // il attend la réponse (hail_hero.js)
    } else if (t.st <= ST.DOUBT) {
      if (d <= R) t.sus = Math.min(1, t.sus + dt * (d <= 1 ? 3 : 1.6 / d)); // plus il est près, plus vite il repère
      else t.sus = Math.max(0, t.sus - dt * 0.35);
      if (t.sus >= 1) { t.m = 'watch'; t.st = ST.DOUBT; t.w = 0; t.t = THREAT.watchS; out.push({ k: 'watch', idx: i }); }
      else if (t.st === ST.IDLE && t.sus >= THREAT.suspect) { t.st = ST.DOUBT; out.push({ k: 'notice', idx: i }); }
      else if (t.st === ST.DOUBT && t.sus < 0.2) { t.st = ST.IDLE; out.push({ k: 'calm', idx: i }); }
      if (t.st === ST.IDLE && t.sus <= 0 && (t.see <= 0 || d > H + 1)) { delete th[i]; continue; }
    } else if (t.st === ST.ALERT) { // il s'arrête, crie, dégaine : le joueur a le temps de réagir
      if ((t.t -= dt) <= 0) { t.st = ST.CHASE; t.t = 0; out.push({ k: 'chase', idx: i }); }
    } else {
      if (d > R + THREAT.leash + (t.pu | 0)) { if (t.pu) { t.pu = 0; continue; } t.st = ST.DOUBT; t.sus = 0.6; t.m = ''; out.push({ k: 'lost', idx: i }); continue; } // semé
      if (t.hl && t.m === 'stalk' && d <= Math.max(2, threatReach(s, i))) { hailBegin(s, i, t, 'ambush', d, out, t.see < 1); continue; } // surgi tout près (l'archer, à portée de tir) : « Pas un geste »
      if ((t.t -= dt) <= 0 && d > threatReach(s, i)) d = chaseStep(s, i, n, t, p, t.m === 'stalk');
    }
    if (!go && ((t.st === ST.CHASE && d <= threatReach(s, i)) || (t.st === ST.ALERT && d <= 1 && t.m !== 'hail')) && !(s.outOfReach && s.outOfReach(i))) go = 1; // perché ou en vol : hors de portée de main (climb_ai.js)
    if (go && engage < 0) { engage = i; sur = t.m === 'stalk' && t.see < 1; }
    if (t.see >= 1 || (t.st >= ST.ALERT && t.m !== 'stalk')) alert = Math.max(alert, t.st >= ST.ALERT ? 1 : t.m === 'watch' ? 0.8 : t.sus); // l'œil ne trahit que ce qu'il a vu
  }
  st.alert = alert;
  if (engage >= 0) {
    const t = th[engage], open = t && (t.st === ST.CHASE || (t.st === ST.ALERT && !t.m)) ? engage : -1; // il a choisi d'attaquer ; au contact pur (il observait, il tenait tête) : personne n'a l'avance
    out.push({ k: 'engage', idx: engage, sur }); s.th = {}; st.wasCombat = true; st.alert = 0;
    opener(s, open, s.playerIdx, sur ? [s.playerIdx] : []);
    enterCombat(s, s.playerIdx); s.events.push({ t: 'haptic', style: 'heavy' }, { t: 'shake', k: sur ? 0.4 : 0.25 });
    return { alert: 1, combat: true, by: engage, ev: out };
  }
  return { alert, combat: false, by: -1, ev: out };
}

// Cible du bouton Attaquer : menace annoncée d'abord, puis la plus proche (hostile ou bête adulte) dans maxD cases.
export function pickAttackTarget(s, maxD = 6) {
  if (s.playerIdx < 0) return -1;
  const p = getNpc(s, s.playerIdx, P); let best = -1, bs = 1e9;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.ALIVE) || !isAdult(n) || inParty(s, i) || !((n.bitFlags & (FL.HOSTILE | FL.BEAST)) || isFeud(s, i) || (s.th && s.th[i]))) continue; // jamais sa propre bête apprivoisée
    if (n.bitFlags & FL.BEAST && tameKind(s.ext[i]) && !s.ext[i].boss && !(s.th && s.th[i])) continue; // ni le bétail : pour l'abattre, on le touche du doigt
    const d = cheb(n, p); if (d > maxD || roomAt.apart(n.gridX, n.gridY, p.gridX, p.gridY)) continue;
    const t = s.th && s.th[i], sc = d - (t ? t.st * 2 : 0);
    if (sc < bs) { bs = sc; best = i; }
  }
  return best;
}

// Le héros engage (bouton Attaquer) : il prend la main au round 1 s'il est le plus vif (avance de l'agresseur comprise) ou si celui qui
// devait jouer avant lui ne l'a pas vu venir. Si l'ordre a déjà été tranché avec lui comme agresseur (relations.aggress), il est respecté.
export function firstStrike(s) {
  const cb = s.combat; if (!cb) return false;
  const k = cb.slots.indexOf(s.playerIdx); if (k < 0) return false;
  if (cb.turn === k) return true;
  const f = cb.slots[cb.turn];
  if ((cb.pre && cb.pre.by === s.playerIdx) || (f >= 0 && awareOf(s, f, s.playerIdx) && initOf(s, f) > initOf(s, s.playerIdx) + INIT.open)) return false; // il l'a vu venir, et il est plus vif
  [cb.slots[cb.turn], cb.slots[k]] = [cb.slots[k], cb.slots[cb.turn]];
  [cb.ap[cb.turn], cb.ap[k]] = [cb.ap[k], cb.ap[cb.turn]];
  return true;
}
