// www/src/mind_verbs.js — Les gestes du héros, faits par un habitant (pur, 0 DOM/Three/aléa). Chaque étape d'un plan appelle la
// fonction même du héros : couper, cueillir, miner, pêcher, boire, cuire (interact_env.useEnv), manger et se panser
// (inventory.useItem), frapper une bête ou un brigand (eco_hunt.strike, le coup hors combat des prédateurs), dépecer
// (combat.butcherCarcass), acheter, vendre, commander, se faire soigner, apprendre (mind_trade), prendre et rendre une quête
// (npc_quests). Une étape a trois temps : trouver sa cible, y aller (mind_go : à pied près du héros, en résumé au loin), agir
// (durée en minutes de jeu ; près du héros, l'événement npc_act fait jouer le geste du héros à l'habitant).
// runStep -> 1 étape faite, 0 en cours, -1 plan à abandonner.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js'; import { realX } from './fold.js';
import { useEnv } from './interact_env.js';
import { useItem } from './inventory.js';
import { strike } from './eco_hunt.js';
import { butcherCarcass } from './combat.js';
import { parishOf } from './household.js';
import { solidAt, occupantAt } from './collide.js'; import { canYield } from './crowd.js';
import { inBubble, farStep, freeNear, sparse } from './mind_go.js';
import { capOf, preyOf, dares, willOf, odds } from './mind_will.js';
import { stallFor, npcBuy, npcSell, commission, npcHeal, npcLesson, npcAlms, masterFor } from './mind_trade.js';
import { npcTake, npcTurnIn, npcHave, preyFor, giverOk, npcDrop } from './npc_quests.js';
import { edible, GOAL } from './mind_goals.js';
import { deadwoodAt } from './deadwood.js';
import { useTarget, doUse } from './need_use.js';

const FL = MATH_CAPS.FLAGS, N = {}, J = {};
export const DUR = Object.freeze({ chop: 10, gather: 6, mine: 14, fish: 18, drink: 2, butcher: 8, buy: 4, sell: 4, order: 30, heal: 10, nurse: 12, learn: 60, pray: 30, eat: 4, alms: 2, beg: 6, take: 5, turn: 5, wait: 30, deadwood: 5, use: 30 });
const KIND = { chop: 'tree', gather: 'bush', mine: 'ore', fish: 'water', drink: 'water', deadwood: 'tree' };
const cheb = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y));
const gesture = (s, i, kind, o, sub, x, y) => { const h = s.rt && s.rt[i] && s.rt[i].halt; if (!h || h.t <= s.tick) s.events.push({ t: 'npc_act', idx: i, kind, o, sub, x, y, tick: s.tick }); }; // en halte avec quelqu'un (npc_halt.js) : son geste attend

// Ressource de nature k la plus proche de (x, y) à r cases (spirale) : [x, y] ou null. Le minerai se prend aussi sur la roche nue.
// want : le buisson doit pouvoir donner cette cueillette (baies, champignons, miel… selon le pays, useEnv.gives).
function findKind(s, x, y, k, r = 14, want = '') {
  return sparse(s, () => {
    for (let d = 1; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      const kk = useEnv.kindAt(s, x + dx, y + dy); if ((kk === k && (want === 'dead' ? !!deadwoodAt(s, x + dx, y + dy) : !(want && useEnv.gives && !useEnv.gives(s, x + dx, y + dy).includes(want)))) || (k === 'ore' && kk === 'rock')) return [x + dx, y + dy];
    }
    return null;
  });
}

// Aller à (x, y) à r cases : près du héros la routine marche (m.tx, m.ty lus par drive), au loin une minute de marche résumée.
function reach(s, i, m, x, y, r) {
  const n = getNpc(s, i, N); if (x < -1024 && n.gridX >= -1024) return -1; // descendu sous terre : on y renonce, on reviendra
  if (cheb(n, x, y) <= r) { m.wait = 0; return 1; }
  if (inBubble(s, n)) { m.tx = x; m.ty = y; m.tr = r; return (m.wait = (m.wait | 0) + 1) > 240 ? -1 : 0; } // plus de 4 h sans y arriver : on renonce
  m.tx = x; m.ty = y; m.tr = r; return farStep(s, i, m, x, y, r);
}
// Où trouver l'habitant j : sa case, ou le seuil de sa maison s'il est rentré (on frappe à la porte : il sort sur le pas).
function spot(s, j) { const o = getNpc(s, j, J), e = s.ext[j]; return e && e.home && (realX(o.gridX) !== o.gridX || sparse(s, () => solidAt(s, o.gridX, o.gridY))) ? e.home : [realX(o.gridX), o.gridY]; }
// Attendre la fin du geste (durée d minutes, à partir de l'arrivée).
const busy = (m, now, d) => { if (!m.t) { m.t = now + d; return true; } return now < m.t; };
const beat = (m, now) => !m.t || (m.t - now) % 3 === 0; // près du héros, le geste se rejoue toutes les 3 minutes de jeu (3 s) tant que dure l'ouvrage

// Un échange de coups entre le chasseur i et sa proie j. -> 1 proie abattue, -1 il rompt (ou tombe), 0 on continue.
function duel(s, i, j, near, sly = false) { // sly : elle ne l'a pas vu venir, son premier coup est le bon et elle ne détale pas
  const p = preyOf(s, j); if (p.lgd && runStep.slip && runStep.slip(s, j)) return -1; // elle a filé : personne ne la reverra aujourd'hui (lgd_hunt.js)
  const c = capOf(s, i), h = hash2D(i * 977 + j, s.tick, s.seed | 0) >>> 0, acc = 0.55 + Math.min(0.3, c.lvl * 0.02) + c.w.acc / 100 + (odds.know ? odds.know(s, i, p.k) : 0) + (sly ? 0.2 : 0) - (p.lgd ? p.lgd[0] : 0); // p.lgd : [esquive, chances de mordre, de filer] d'une bête légendaire (LGD.duel)
  if (h % 100 < acc * 100 && strike(s, i, j, c.dmg)) return 1;
  if ((!p.flee || (h >>> 8) % 100 < 25) && (h >>> 16) % 100 < (p.lgd ? p.lgd[1] : 60) && strike(s, j, i, p.lgd && odds.share ? Math.max(1, Math.round(p.dmg / odds.share(s, i))) : p.dmg)) return -1; // une bête légendaire ne mord qu'un homme à la fois : la troupe se partage ses coups
  const me = getNpc(s, i, N); if (me.hp < me.maxHp * 0.3) { if (p.lgd && !p.flee && (h >>> 12) % 100 < p.lgd[3]) strike(s, j, i, p.dmg); return -1; } // blessé : il rompt et rentre se soigner ; à une bête légendaire, on ne tourne pas le dos sans risque
  if (p.flee && !sly && (h >>> 24) % 100 < (p.lgd ? p.lgd[2] : near ? 8 : 15)) { if (p.lgd && runStep.slip) runStep.slip(s, j, 1); return p.lgd ? -1 : -2; } // le cerf détale ; une bête légendaire ne se laisse pas rattraper deux fois (lgd_hunt.js)
  return 0;
}

// Exécute l'étape st du plan m de l'habitant i. now = minute absolue (jour × 1440 + minute).
export function runStep(s, i, m, st, now) {
  const n = getNpc(s, i, N), near = inBubble(s, n), e = s.ext[i] || {};
  switch (st.k) {
    case 'go': return reach(s, i, m, st.x, st.y, st.r ?? 1);
    case 'env': { // couper, cueillir, miner, pêcher, boire : la cible se cherche autour de l'habitant, puis autour de son foyer
      if (!m.c) { m.c = findKind(s, n.gridX, n.gridY, KIND[st.o], 10, st.key) || (e.home ? findKind(s, e.home[0], e.home[1], KIND[st.o], 18, st.key) : null); if (!m.c) return -1; m.a = freeNear(s, m.c[0], m.c[1], 2, n.gridX, n.gridY); if (!m.a) return -1; }
      if (m.wait > 3 && canYield.atPost(s, occupantAt(s, m.a[0], m.a[1], i))) m.a = freeNear.open(s, m.c[0], m.c[1], 2, n.gridX, n.gridY, i) || m.a; // quelqu'un y travaille déjà : une autre place autour de la même chose
      const g = reach(s, i, m, m.a[0], m.a[1], 0); if (g <= 0) return g;
      if (near && beat(m, now)) gesture(s, i, 'env', st.o, KIND[st.o], m.c[0], m.c[1]);
      if (busy(m, now, DUR[st.o])) return 0;
      const k = s.events.length, r = useEnv(s, i, { x: m.c[0], y: m.c[1] }, st.o);
      for (let q = k; q < s.events.length; q++) if (s.events[q].t === 'placed') s.events[q].by = i; // la récolte est la sienne, pas celle du héros (practice.js)
      const ck = s.cut && s.cut[m.c[0] + ',' + m.c[1]]; if (r.ok && ck && ck[0] === 'rubble') ck[3] = s.day; // front de taille d'un habitant : déblayé au bout de 6 jours (mind.tidy)
      return r.ok ? 1 : -1;
    }
    case 'hunt': { // une bête ou un brigand près du commanditaire (quête) ou près de soi
      const q = m.q;
      if (m.tg === undefined || !(getNpc(s, m.tg, J).bitFlags & FL.ALIVE)) {
        const L = q ? preyFor(s, q, n.gridX, n.gridY, st.key) : runStep.prey ? runStep.prey(s, i, st) : []; // sans commanditaire : vendetta, expédition (scars.js)
        m.tg = L.find((j) => dares(s, i, j)); if (m.tg === undefined) return -1;
      }
      const t = getNpc(s, m.tg, J), sly = near && !m.hot && runStep.stalk ? runStep.stalk(s, i, m.tg, cheb(n, t.gridX, t.gridY)) : false; getNpc(s, m.tg, J); // il approche courbé, sans bruit (stoop_life.js)
      const g = reach(s, i, m, t.gridX, t.gridY, capOf(s, i).w.range > 1 ? 4 : 1); if (g < 0) return g; if (g === 0) return 0; m.hot = 1;
      for (let k = 0; k < (near ? 1 : 12); k++) { // près du héros : un échange par minute (on le voit) ; au loin, le combat se résout d'un coup
        const r = duel(s, i, m.tg, near, sly);
        if (r === 1) { m.kill = m.tg; m.tg = undefined; m.hot = 0; if (q && (q.kind || 'fetch') === 'hunt') q.have = (q.have | 0) + 1; return 1; }
        if (r === -1) return -1; if (r === -2) { m.tg = undefined; m.hot = 0; return 0; }
        if (near) return 0;
      }
      return 0;
    }
    case 'butcher': {
      if (m.kill === undefined || useEnv.toolFor(s, i, 'skin') === null) return 1; // pas de couteau : la dépouille reste (un autre la trouvera)
      const t = getNpc(s, m.kill, J); if (!(t.bitFlags & FL.CARCASS)) return 1;
      const g = reach(s, i, m, t.gridX, t.gridY, 1); if (g <= 0) return g;
      if (near && beat(m, now)) gesture(s, i, 'butcher', '', '', t.gridX, t.gridY);
      if (busy(m, now, DUR.butcher)) return 0;
      if (!useEnv.grip(s, i, 'skin')) return 1; butcherCarcass(s, i, m.kill); m.kill = undefined; return 1; // le couteau passe du sac à la main
    }
    case 'buy': case 'sell': case 'order': case 'heal': case 'learn': case 'alms': case 'nurse': case 'beg': return deal(s, i, m, st, now, n, e, near);
    case 'eat': { // bandage ou herbe : une fois ; nourriture : jusqu'à n'avoir plus faim (4 bouchées au plus)
      const inv = e.inv || {}; let ate = 0;
      for (let b = 0; b < 4; b++) { const k = st.key && (inv[st.key] | 0) > 0 ? st.key : !st.key || b ? edible(inv) : ''; if (!k || !useItem(s, i, k).ok) break; ate++; if (!edible({ [k]: 1 }) || getNpc(s, i, J).hunger <= GOAL.fed) break; }
      return ate ? 1 : -1;
    }
    case 'pray': {
      if (!m.c) { const t = parishOf(n.gridX, n.gridY); if (!t) return -1; m.c = freeNear(s, t.x, t.y, 4, n.gridX, n.gridY); if (!m.c) return -1; }
      const g = reach(s, i, m, m.c[0], m.c[1], 1); if (g <= 0) return g;
      if (near && beat(m, now)) gesture(s, i, 'env', '', 'altar', m.c[0], m.c[1]);
      if (busy(m, now, DUR.pray)) return 0;
      setNpc(s, i, { moral: Math.min(255, n.moral + 25) }); return 1;
    }
    case 'take': { const [gx, gy] = spot(s, st.j), g = reach(s, i, m, gx, gy, 1); if (g <= 0) return g; m.q = npcTake(s, i, st.j); return m.q ? 1 : -1; }
    case 'turn': { // rendre : aller au commanditaire (là où il est)
      const q = m.q; if (!q || !giverOk(s, q)) { if (q) npcDrop(s, q, 1); return -1; }
      if ((q.kind === 'visit' || q.kind === 'deliver') && !q.have) return -1;
      if (q.kind === 'deliver') return npcTurnIn(s, i, q).ok ? 1 : -1; // payé à l'arrivée, comme pour le héros
      const [gx, gy] = spot(s, q.idx); if (gx < -1024 && n.gridX >= -1024) return (m.wait = (m.wait | 0) + 1) > 240 ? -1 : 0; const g = reach(s, i, m, gx, gy, 1); if (g <= 0) return g;
      if (busy(m, now, DUR.turn)) return 0;
      return npcTurnIn(s, i, q).ok ? 1 : -1;
    }
    case 'visit': { const q = m.q, g = reach(s, i, m, q.x, q.y, Math.max(1, (q.r | 0) - 1)); if (g <= 0) return g; q.have = 1; return 1; }
    case 'have': return m.q && npcHave(s, i, m.q) >= m.q.n ? 2 : 1; // 2 : objectif atteint, le plan saute à la remise
    case 'use': { // ce qu'on lui a rapporté sert : il va réparer sa maison, bâtir son toit, soigner le voisin (need_use.js)
      const u = e.nu, at = u && useTarget(s, i); if (!at) { if (u) delete e.nu; return u ? -1 : 1; }
      const g = reach(s, i, m, at[0], at[1], 1); if (g <= 0) return g;
      const care = u[0] === 'remedy' || u[0] === 'salve'; if (near && beat(m, now) && !care) gesture(s, i, 'env', 'mend', 'house', at[0], at[1]);
      if (busy(m, now, care ? 12 : DUR.use)) return 0;
      return doUse(s, i).ok ? 1 : -1;
    }
    case 'wait': return busy(m, now, st.min || DUR.wait) ? 0 : 1;
  }
  const X = runStep.more && runStep.more[st.k]; return X ? X(s, i, m, st, now, n, e, near) : -1; // verbes posés par d'autres modules (water_goals : puits, cruche ; market_trip : étal)
}
runStep.more = {}; Object.assign(runStep, { reach, busy, beat, gesture, spot, meet: (s, i, m, j) => { const [x, y] = spot(s, j); return reach(s, i, m, x, y, 1); }, shout: () => 0 }); // pour ces verbes : aller, durer, le geste, où trouver quelqu'un, aller à lui (stall_life : devant son comptoir), crier sa marchandise (barter_goals)

// Passant charitable à moins de 12 cases (adulte, éveillé, avec quelques pièces) ; -1 sinon.
function passerby(s, i, n) {
  let best = -1, bd = 13;
  for (let j = 0; j < s.npcCount; j++) {
    const o = getNpc(s, j, J); if (j === i || j === s.playerIdx || !(o.bitFlags & FL.ALIVE) || o.bitFlags & (FL.BEAST | FL.HOSTILE | FL.ASLEEP) || (o.ageLife & 7) < 3 || (o.copper | 0) < 8) continue;
    const d = cheb(n, o.gridX, o.gridY); if (d < bd) { bd = d; best = j; }
  }
  return best;
}

// Commerce et services : trouver l'autre (étal, forgeron, prêtre, maître, mendiant, malade), aller à lui, traiter.
function deal(s, i, m, st, now, n, e, near) {
  if (m.tg === undefined) {
    const town = e.town ?? -1;
    m.tg = st.to !== undefined ? st.to : st.k === 'buy' ? stallFor(s, i, st.key, town) : st.k === 'sell' ? stallFor(s, i, '', town, st.role || 'merchant')
      : st.k === 'order' ? stallFor(s, i, '', town, 'smith') : st.k === 'heal' ? stallFor(s, i, '', town, 'priest') : st.k === 'learn' ? masterFor(s, i) : -1;
    if (st.k === 'beg' && m.tg < 0) m.tg = passerby(s, i, n);
    if (!(m.tg >= 0)) return -1;
  }
  const o = getNpc(s, m.tg, J); if (!(o.bitFlags & FL.ALIVE)) return -1;
  const g = runStep.meet(s, i, m, m.tg); if (g <= 0) return g; // au comptoir s'il tient un étal
  if (busy(m, now, DUR[st.k])) return 0;
  if (st.k === 'buy') return npcBuy(s, i, m.tg, st.key, st.n || 1).ok ? 1 : -1;
  if (st.k === 'sell') { let ok = false, no = null; for (const k of st.keys) { const r = npcSell(s, i, m.tg, k, (e.inv && e.inv[k]) | 0); ok = r.ok || ok; if (r.why) no = [k, r.why]; } if (!ok && no && runStep.no) runStep.no(s, i, m.tg, ...no); return ok ? 1 : -1; }
  if (st.k === 'order') return commission(s, i, m.tg, st.key).ok ? 1 : -1;
  if (st.k === 'heal') return npcHeal(s, m.tg, i).ok ? 1 : -1;
  if (st.k === 'nurse') return npcHeal(s, i, m.tg).ok ? 1 : -1; // le geste : événement care (anim_live)
  if (st.k === 'learn') return npcLesson(s, m.tg, i).ok ? 1 : -1;
  if (st.k === 'alms') return npcAlms(s, i, m.tg, 1) ? 1 : -1;
  if (st.k === 'beg') { const w = willOf(s, m.tg); return w.kind > 0.55 && npcAlms(s, m.tg, i, 1) ? 1 : -1; }
  return -1;
}
