// www/src/threat.js — Ennemis qui s'annoncent (Gothic / Kenshi) : plus d'embuscade invisible. Chaque menace passe par
// calme -> doute « ? » -> alerte « ! » (elle s'arrête, crie, laisse le temps de fuir ou frapper) -> traque visible case par case -> engagement au contact.
// Logique pure (aucun DOM) : état transitoire s.th[idx] = { st, sus, t }, jamais sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc, setNpc } from './state.js';
import { enterCombat } from './combat.js';
import { isCalm } from './interact_beast.js';
import { beastTemper } from './beast_mood.js';
import { bloodScent } from './wounds.js';
import { isFeud, inParty } from './relations.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, O = {};
export const SIGHT = [5, 3, 2]; // rayon de détection (cases) : debout / accroupi / couché
export const THREAT = { suspect: 0.45, warnS: 2.4, stepS: 0.62, beastStepS: 0.45, leash: 5, grace: 150, calm: 20 };
export const ST = { IDLE: 0, DOUBT: 1, ALERT: 2, CHASE: 3 };

const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const isAdult = (n) => (n.ageLife & 7) >= 2;
export const isThreat = (n, s, i) => !(s && isCalm(s, i)) && !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.ASLEEP | FL.FLEE)) && isAdult(n) &&
  !!((n.bitFlags & FL.HOSTILE) || (s && isFeud(s, i)) || ((n.bitFlags & FL.BEAST) && (n.beastVar & 3) !== 3 && (!s || beastTemper(s, i, n) === 2))); // le cerf fuit ; loup, sanglier, ours selon leur tempérament (beast_mood.js)

// Rayon de détection effectif : posture, nuit (-1), course (+2), neige sous les pieds (-1), bourse qui tinte (+1).
export function detectionRadius(s, posture = 0, sprint = false) {
  const night = s.minute < 6 * 60 || s.minute >= 21 * 60;
  return Math.max(1, SIGHT[posture % 3] - (night ? 1 : 0) + (sprint ? 2 : 0) - (s.wt && s.wt.hush && !sprint ? 1 : 0) + (s.wt && s.wt.jingle ? 1 : 0) + (bloodScent(s, s.playerIdx) >> 1)); // la neige étouffe les pas (tracks.js), une bourse lourde tinte (money.js), le sang se sent (wounds.js)
}

// Portée d'engagement d'une menace : arc / fronde tirent à distance, le reste doit venir au contact.
export function threatReach(s, i) {
  const g = s.ext && s.ext[i] && s.ext[i].gear, w = g && WEAPON_MATRIX[g.weapon];
  return Math.max(1, Math.min(4, w ? w.range | 0 : 1));
}

export function threatOf(s, i) { return (s.th && s.th[i]) || null; }

function free(s, x, y, self) {
  if (s.blocked && s.blocked(x, y, self)) return false; // décor, êtres, coins (collide.js)
  for (let j = 0; j < s.npcCount; j++) {
    if (j === self) continue;
    const o = getNpc(s, j, O); if (o.gridX === x && o.gridY === y && o.bitFlags & FL.ALIVE) return false;
  }
  return true;
}

function stepTo(s, i, n, p) { // un pas vers le joueur, contournement sur un axe sinon
  const dx = Math.sign(p.gridX - n.gridX), dy = Math.sign(p.gridY - n.gridY);
  const tries = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : dx ? [[dx, 0], [dx, 1], [dx, -1]] : [[0, dy], [1, dy], [-1, dy]];
  for (const [ax, ay] of tries) { const x = n.gridX + ax, y = n.gridY + ay; if (free(s, x, y, i)) { setNpc(s, i, { gridX: x, gridY: y }); return true; } }
  return false;
}

function calmAll(s, out) {
  if (!s.th) return;
  for (const k in s.th) { if (s.th[k].st >= ST.ALERT) out.push({ k: 'lost', idx: +k }); delete s.th[k]; }
}

// Pas de perception (appelé à 4 Hz). Retourne { alert 0..1, combat, by, ev[] } ; ev = { k: notice|calm|alert|chase|lost|engage, idx }.
export function stepThreats(s, st, dt, sprint = false) {
  const out = [];
  st.calm = Math.max(0, (st.calm || 0) - dt);
  if (s.combat) { st.wasCombat = true; st.alert = 0; if (s.th) s.th = {}; return { alert: 0, combat: false, by: -1, ev: out }; }
  if (st.wasCombat) { st.wasCombat = false; st.calm = THREAT.calm; }
  const p = getNpc(s, s.playerIdx, P), th = s.th || (s.th = {});
  if (s.tick < THREAT.grace || s.tick < (s.graceT | 0) || st.calm > 0 || !(p.bitFlags & FL.ALIVE)) { calmAll(s, out); st.alert = 0; return { alert: 0, combat: false, by: -1, ev: out }; }
  const R = detectionRadius(s, p.posture, sprint);
  let alert = 0, engage = -1;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N);
    if (!isThreat(n, s, i)) { if (th[i]) delete th[i]; continue; }
    let d = cheb(n, p), t = th[i];
    if (!t) { if (d > R) continue; t = th[i] = { st: ST.IDLE, sus: 0, t: 0 }; }
    if (t.st <= ST.DOUBT) {
      if (d <= R) t.sus = Math.min(1, t.sus + dt * (d <= 1 ? 3 : 1.6 / d)); // plus il est près, plus vite il repère
      else t.sus = Math.max(0, t.sus - dt * 0.35);
      if (t.sus >= 1) { t.st = ST.ALERT; t.t = THREAT.warnS; out.push({ k: 'alert', idx: i }); }
      else if (t.st === ST.IDLE && t.sus >= THREAT.suspect) { t.st = ST.DOUBT; out.push({ k: 'notice', idx: i }); }
      else if (t.st === ST.DOUBT && t.sus < 0.2) { t.st = ST.IDLE; out.push({ k: 'calm', idx: i }); }
      if (t.st === ST.IDLE && t.sus <= 0) { delete th[i]; continue; }
    } else if (t.st === ST.ALERT) { // il s'arrête, crie, dégaine : le joueur a le temps de réagir
      if ((t.t -= dt) <= 0) { t.st = ST.CHASE; t.t = 0; out.push({ k: 'chase', idx: i }); }
    } else {
      if (d > R + THREAT.leash) { t.st = ST.DOUBT; t.sus = 0.6; out.push({ k: 'lost', idx: i }); continue; } // semé
      if ((t.t -= dt) <= 0 && d > threatReach(s, i)) {
        t.t = n.bitFlags & FL.BEAST ? THREAT.beastStepS : THREAT.stepS;
        if (stepTo(s, i, n, p)) d = cheb(getNpc(s, i, N), p);
      }
    }
    if (((t.st === ST.CHASE && d <= threatReach(s, i)) || (t.st === ST.ALERT && d <= 1)) && !(s.outOfReach && s.outOfReach(i))) engage = engage < 0 ? i : engage; // perché ou en vol : hors de portée de main (climb_ai.js)
    alert = Math.max(alert, t.st >= ST.ALERT ? 1 : t.sus);
  }
  st.alert = alert;
  if (engage >= 0) {
    out.push({ k: 'engage', idx: engage }); s.th = {}; st.wasCombat = true; st.alert = 0;
    enterCombat(s, s.playerIdx); s.events.push({ t: 'haptic', style: 'heavy' }, { t: 'shake', k: 0.25 });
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
    if (n.bitFlags & FL.BEAST && s.ext[i] && s.ext[i].kind && !s.ext[i].boss && !(s.th && s.th[i])) continue; // ni le bétail : pour l'abattre, on le touche du doigt
    const d = cheb(n, p); if (d > maxD) continue;
    const t = s.th && s.th[i], sc = d - (t ? t.st * 2 : 0);
    if (sc < bs) { bs = sc; best = i; }
  }
  return best;
}

// Le joueur frappe le premier : il prend la main au round 1 (Baldur's Gate : surprise).
export function firstStrike(s) {
  const cb = s.combat; if (!cb) return false;
  const k = cb.slots.indexOf(s.playerIdx); if (k < 0) return false;
  [cb.slots[0], cb.slots[k]] = [cb.slots[k], cb.slots[0]];
  [cb.ap[0], cb.ap[k]] = [cb.ap[k], cb.ap[0]]; cb.turn = 0;
  return true;
}
