// www/src/eco_hunt.js — Chaîne alimentaire visible (pur, 0 DOM/Three/aléa) : les loups affamés traquent cerfs, marcassins et bétail
// en meute derrière leur chef, la harde entière détale, la proie rattrapée est mordue puis dévorée sur place (la carcasse disparaît si on
// les laisse finir) ; trop affamée, la meute part en maraude vers la harde ou la ferme la plus proche ; un loup ou un ours affamé vient aussi aux carcasses que le joueur abandonne. Les cerfs fuient le joueur debout
// (accroupi, on les approche), les poules s'égaillent. État transitoire s.eco[idx] = { st: stalk|chase|eat|flee, tg, x, y, t }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { occupied } from './npc_path.js';
import { beastTemper, isPredator, isPrey, fireNear } from './beast_mood.js';
import { eats, faunaOf } from './fauna.js';
import { quicker } from './initiative.js';
import { MOB2, nightOf, prowlStop, prowlAim } from './mob_life.js';
import { fleeLag, fleeStep, stalkHold } from './herd_run.js'; // la harde part en décalé et garde son cap ; le loup se fige quand la proie guette

const FL = MATH_CAPS.FLAGS, N = {}, T = {}, P = {}, O = {}, AIM = { x: 0, y: 0 }, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
export const HUNT = { hunger: 90, roam: 125, scav: 60, see: 9, give: 15, chaseT: 320, eatT: 420, panic: 6, herd: 7, calmT: 60, growl: 5 };
const SEE_PLAYER = [6, 3, 2]; // distance de fuite du cerf selon la posture du joueur (debout / accroupi / couché)
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const free = (s, x, y, i) => !(s.blocked && s.blocked(x, y, i)) && !occupied(s, x, y, i);
const awake = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE;

// Coup porté hors combat tactique (morsure, coup de garde) : événement 'scuffle' (life_fx.js), mort = cadavre / carcasse comme au combat.
export function strike(s, a, d, dmg, cause = 'wild') {
  const t = getNpc(s, d, T), hp = Math.max(0, t.hp - dmg), dead = hp === 0, f = t.bitFlags;
  setNpc(s, d, dead ? { hp, bitFlags: (f & ~(FL.ALIVE | FL.COMBAT | FL.FLEE | FL.ASLEEP)) | FL.DEAD | (f & FL.BEAST ? FL.CARCASS : 0), actionAnim: 4, stateTimer: 0 } : { hp, bitFlags: f & ~FL.ASLEEP });
  s.events.push({ t: 'scuffle', a, d, dmg, dead, tick: s.tick });
  if (dead) { s.events.push({ t: 'death', idx: d, by: a, cause, tick: s.tick }); if (s.eco) delete s.eco[d]; if (s.react) delete s.react[d]; }
  return dead;
}

function stepToward(s, i, n, x, y) { // un pas vers (x, y), en glissant le long des obstacles
  const dx = Math.sign(x - n.gridX), dy = Math.sign(y - n.gridY); if (s.up && s.up.vt && s.up.vt[i] > s.tick) return false;
  if (s.hop && !(n.bitFlags & FL.BEAST) && s.blocked && s.blocked(n.gridX + dx, n.gridY + dy) && s.hop(i, n, x - n.gridX, y - n.gridY)) return true; // un chasseur saute la barrière (vault.js)
  const tries = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : dx ? [[dx, 0], [dx, 1], [dx, -1]] : [[0, dy], [1, dy], [-1, dy]];
  const H = s.hug || (s.hug = {}), on = H[i] && H[i].t > s.tick ? H[i] : null; // on longe déjà un obstacle : pas de retour en arrière
  for (let k = 0; k < 3; k++) { // le pas droit vers la cible est toujours permis (et met fin au contournement) ; les glissades ne reviennent pas en arrière
    const ax = tries[k][0], ay = tries[k][1];
    if (!(k && on && ax * on.ax + ay * on.ay < 0) && free(s, n.gridX + ax, n.gridY + ay, i)) { if (!k && on) on.t = 0; setNpc(s, i, { gridX: n.gridX + ax, gridY: n.gridY + ay }); return true; }
  }
  const h = on || (H[i] = { sd: (i + (s.tick >> 5)) & 1 ? 1 : -1, t: 0, ax: 0, ay: 0 }), a0 = Math.atan2(dy, dx); // mur, palissade, rocher : on le longe du même
  h.t = s.tick + 25; // côté pendant 2,5 s au lieu de buter dessus (transitoire, jamais sauvegardé)
  for (let k = 2; k <= (on ? 3 : 2); k++) { // premier écart : de côté seulement ; le recul en biais ne sert qu'à suivre un mur déjà longé
    const a = a0 + h.sd * k * Math.PI / 4, ax = Math.round(Math.cos(a)), ay = Math.round(Math.sin(a));
    if (!(ax * h.ax + ay * h.ay < 0) && free(s, n.gridX + ax, n.gridY + ay, i)) { h.ax = ax; h.ay = ay; setNpc(s, i, { gridX: n.gridX + ax, gridY: n.gridY + ay }); return true; }
  }
  h.sd = -h.sd; h.ax = h.ay = 0; return false;
}
strike.toward = stepToward;

function flee(s, eco, i, n, x, y, lag = 0) { // lag : elle part quelques pas de simulation après sa voisine (w)
  const le = s.ext[i]; if (le && le.lgd && beastTemper(s, i, n) === 2) return; // le vieux meneur couvre la fuite des siens (lgd_data.js)
  const o = eco[i];
  if (o && o.st === 'flee') { o.x = x; o.y = y; o.t = s.tick + HUNT.calmT; return; }
  eco[i] = { st: 'flee', x, y, t: s.tick + HUNT.calmT, w: s.tick + lag };
  setNpc(s, i, { bitFlags: (n.bitFlags | FL.FLEE) & ~FL.ASLEEP });
}
// Met la bête i en fuite (npc_react : bête blessée par la garde qui regagne sa tanière).
strike.rout = (s, i, x, y) => flee(s, s.eco || (s.eco = {}), i, getNpc(s, i, N), x, y);

function scan(s, eco, p) { // 1 fois par seconde : qui chasse quoi, qui prend peur
  const near = [];
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N);
    if (!(n.bitFlags & FL.BEAST) || !(n.bitFlags & (FL.ALIVE | FL.CARCASS))) continue;
    if (Math.abs(n.gridX - p.gridX) > NEAR || Math.abs(n.gridY - p.gridY) > NEAR) { if (eco[i]) end(s, eco, i, n); continue; }
    near.push(i);
  }
  if (s.pvp && stepEcoHunt.rivals) stepEcoHunt.rivals(s, eco, near); // île PvP : deux camps en vue l'un de l'autre se battent (pvp_near.js)
  const sight = SEE_PLAYER[(p.posture | 0) % 3];
  for (const i of near) {
    const n = getNpc(s, i, N), e = s.ext[i] || {};
    if (!awake(n) && !(n.bitFlags & FL.FLEE)) continue;
    if (!(n.bitFlags & FL.ALIVE) || (s.th && s.th[i] && s.th[i].st >= 2)) { if (eco[i] && n.bitFlags & FL.ALIVE) end(s, eco, i, n); continue; }
    if (isPrey(n, e) || (isPredator(n, e) && !eco[i] && cheb(n, p) <= 4 && beastTemper(s, i, n) === 0)) { // proie, ou loup isolé qui évite l'homme
      let tx = 0, ty = 0, bd = 99;
      for (const j of near) { // prédateur en chasse à portée
        const o = eco[j]; if (!o || o.st !== 'chase' || j === i || (o.tg === i && o.frz > s.tick)) continue; // prise sur le vif : elle reste figée un instant
        const q = getNpc(s, j, O), d = cheb(q, n); if (d < bd && d <= HUNT.panic) { bd = d; tx = q.gridX; ty = q.gridY; }
      }
      const dp = cheb(n, p), wild = !e.kind || !!faunaOf(e), chicken = e.kind === 'chicken'; // le chamois fuit l'homme comme le cerf
      if (bd === 99 && ((wild && dp <= sight) || (chicken && dp <= 1))) { bd = dp; tx = p.gridX; ty = p.gridY; }
      if (bd < 99) { flee(s, eco, i, n, tx, ty); if (!chicken || bd !== dp) for (const j of near) { const g = s.ext[j]; if (j !== i && g && g.grp === e.grp && e.grp !== undefined) { const q = getNpc(s, j, O); if (q.bitFlags & FL.ALIVE && cheb(q, n) <= HUNT.herd) flee(s, eco, j, q, tx, ty, fleeLag(s, i, j, cheb(q, n))); } } }
      continue;
    }
    if (!isPredator(n, e) || eco[i]) continue;
    if ((e.rest | 0) > s.tick || n.hunger < HUNT.scav || (e.lead >= 0 && getNpc(s, e.lead, O).bitFlags & FL.ALIVE)) continue; // seul le chef (ou un solitaire) lance la chasse
    let tg = -1, bd = 99, eat = false;
    for (const j of near) {
      if (j === i) continue;
      const q = getNpc(s, j, O), d = cheb(q, n);
      if (q.bitFlags & FL.CARCASS && d <= HUNT.see && d < bd + 4) { tg = j; bd = d - 4; eat = true; } // une carcasse vaut mieux qu'une course
      else if (!eat && n.hunger >= HUNT.hunger && q.bitFlags & FL.ALIVE && isPrey(q, s.ext[j]) && eats(e, q, s.ext[j]) && d <= HUNT.see && d < bd && !fireNear(s, q.gridX, q.gridY)) { tg = j; bd = d; }
    }
    let st = eat ? 'eat' : 'chase';
    if (tg < 0 && n.hunger >= HUNT.roam) { // rien en vue et le ventre vide : maraude vers la proie la plus proche de la région
      for (const j of near) { const q = getNpc(s, j, O), d = cheb(q, n); if (j !== i && q.bitFlags & FL.ALIVE && isPrey(q, s.ext[j]) && eats(e, q, s.ext[j]) && d < bd) { tg = j; bd = d; } } // le renard ne court pas la vache
      st = 'stalk';
    }
    if (tg < 0) continue;
    const t = s.tick + (eat ? HUNT.eatT : st === 'stalk' ? 1200 : HUNT.chaseT);
    eco[i] = { st, tg, t };
    if (st === 'chase') { if (quicker(s, tg, i)) flee(s, eco, tg, getNpc(s, tg, O), n.gridX, n.gridY); else eco[i].frz = s.tick + 15; } // la plus vive détale aussitôt, la plus lente se fige
    if (st === 'chase' && (n.beastVar & 3) === 0) s.events.push({ t: 'howl', idx: i, tick: s.tick });
    for (const j of near) { const g = s.ext[j]; if (j !== i && g && g.lead === i && !eco[j] && awake(getNpc(s, j, O)) && !(g.tamed || g.follow)) eco[j] = { st, tg, t }; } // la meute suit
  }
  for (const i of near) { // sur ses gardes face au joueur : grognement d'avertissement (life_fx.js), 1 toutes les 8 s
    const n = getNpc(s, i, N), e = s.ext[i];
    if (!awake(n) || !e || eco[i] || !isPredator(n, e) && (n.beastVar & 3) !== 1 || cheb(n, p) > HUNT.growl || (e.gr | 0) > s.tick) continue;
    if (beastTemper(s, i, n) === 1) { e.gr = s.tick + 80; s.events.push({ t: 'growl', idx: i, tick: s.tick }); }
  }
}

function end(s, eco, i, n, rest) {
  const st = eco[i].st; delete eco[i];
  if (st === 'flee' && n.bitFlags & FL.FLEE) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.FLEE });
  if (rest && s.ext[i]) s.ext[i].rest = s.tick + rest; // bredouille ou repu : on souffle avant de repartir
}

// À chaque pas de simulation (100 ms). Retourne le nombre de bêtes prises dans une chasse ou une fuite.
export function stepEcoHunt(s) {
  if (s.combat || s.playerIdx < 0) return 0;
  const eco = s.eco || (s.eco = {}), p = getNpc(s, s.playerIdx, P);
  if (s.tick % 10 === 0) scan(s, eco, p);
  let live = 0;
  for (const k in eco) {
    const i = +k, o = eco[i], n = getNpc(s, i, N), young = !(n.stage | 0);
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.COMBAT) { delete eco[i]; continue; }
    live++;
    if (o.st === 'flee') {
      if (s.tick > o.t) { end(s, eco, i, n); continue; }
      if (o.w > s.tick) continue; // elle lève la tête avant de détaler (life_anim : alerte)
      if ((s.tick + i) % (young || (s.ext[i] && s.ext[i].kind) ? 6 : 5) === 0) fleeStep(s, eco, i, n, o, free);
      continue;
    }
    const q = getNpc(s, o.tg, T), d = cheb(n, q), wolf = (n.beastVar & 3) === 0;
    if (o.st === 'stalk') { // approche au pas ; à portée de vue, la course commence
      if (!(q.bitFlags & FL.ALIVE) || s.tick > o.t) { end(s, eco, i, n, 200); continue; }
      if (d <= HUNT.see - 2) { o.st = 'chase'; o.t = s.tick + HUNT.chaseT; if (quicker(s, o.tg, i)) flee(s, eco, o.tg, q, n.gridX, n.gridY); else o.frz = s.tick + 15; if (wolf && !(s.ext[i].lead >= 0)) s.events.push({ t: 'howl', idx: i, tick: s.tick }); }
      else { const pr = d > MOB2.prowl.near && nightOf(s.minute); if (!stalkHold(s, o, d) && !(pr && prowlStop(s.tick, i)) && (s.tick + i) % stalkHold.period(d) === 0) { if (pr) prowlAim(n, q, s.tick, i, AIM); else { AIM.x = q.gridX; AIM.y = q.gridY; } stepToward(s, i, n, AIM.x, AIM.y); } } // de nuit, loin d'elle : il rôde (arrêts pour flairer, pas en biais)
      continue;
    }
    if (o.st === 'chase') {
      if (!(q.bitFlags & FL.ALIVE)) { if (q.bitFlags & FL.CARCASS) { o.st = 'eat'; o.t = s.tick + HUNT.eatT; } else end(s, eco, i, n, 300); continue; }
      if (s.tick > o.t || d > HUNT.give || fireNear(s, q.gridX, q.gridY)) { end(s, eco, i, n, 600); continue; } // semé, ou réfugié près d'un feu
      if (d <= 1) { if ((s.tick + i) % 8 === 0) strike(s, i, o.tg, 9 + (n.level | 0) + (young ? 0 : 6) + ((hash2D(i, s.tick, s.seed) >>> 0) % 5)); }
      else if ((s.tick + i) % (wolf ? 4 : 6) === 0) stepToward(s, i, n, q.gridX, q.gridY);
      continue;
    }
    if (!(q.bitFlags & FL.CARCASS) || s.tick > o.t || n.hunger === 0) { end(s, eco, i, n, 1800); continue; } // repu : digestion, plus de chasse avant un moment
    if (d > 1) { if ((s.tick + i) % 5 === 0) stepToward(s, i, n, q.gridX, q.gridY); continue; }
    if (s.tick % 10 === 0) {
      setNpc(s, i, { hunger: n.hunger - 12, hp: Math.min(n.maxHp, n.hp + 2) });
      const c = s.ext[o.tg] || (s.ext[o.tg] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
      if ((c.eaten = (c.eaten | 0) + 1) >= 20) setNpc(s, o.tg, { bitFlags: q.bitFlags & ~FL.CARCASS }); // il ne reste que les os : plus rien à dépecer
    }
  }
  return live;
}
stepEcoHunt.rivals = null;
stepEcoHunt.state = (s, i) => (s.eco && s.eco[i] ? s.eco[i].st : '');
