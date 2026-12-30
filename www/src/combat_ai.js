// www/src/combat_ai.js — Cerveau de combat des PNJ, bêtes et recrues (pur, 0 DOM/Three), une action à la fois pour combat_flow.js.
// Il contourne les obstacles (A* de collide.js) au lieu de buter dessus, vient au contact avant de frapper, panse ses plaies,
// pousse sa cible dans le feu ou contre un mur quand le terrain s'y prête, lève sa garde avec les PA qui restent, lance une pierre
// quand il ne peut pas approcher ; l'archer serré de près recule avant de tirer ; la bête ou le brigand trop amoché prend la fuite.
// Aguerri (niveau AI.flank) ou compagnon, un PA de reste sert à passer sur le flanc ou dans le dos ; pressé (deux ennemis au contact, amoché, un
// bouclier au bras), il lève sa garde avant de frapper ; derrière un bouchon de combattants, il fait le tour au lieu d'attendre.
// reachable() sert aussi à l'affichage des cases atteignables du joueur (ui_tactics.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { previewAction, execAction, resolveDoorAction } from './combat.js';
import { pathTo } from './collide.js';
import { foes, inParty } from './relations.js'; import { approach } from './fight_ai.js';
import { ENV, guarding, staggered, shoveInto, moveCost, sight } from './combat_env.js'; import { clingAi } from './cling.js';
import { armOf } from './combat_body.js'; import { comboAct } from './combo_ai.js';
import { reactState, arcOf, moveRisk } from './combat_react.js'; import { packCell } from './mob_pack.js';
import { CHEM, EL, elAt, lobItems } from './combat_chem.js';

const C = MATH_CAPS, FL = C.FLAGS, A = {}, B = {}, O = {}, S = {}, T = {}, PC = {};
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const AI = { rout: 0.25, routMan: 0.18, care: 0.4, shove: { fire: 0.9, drop: 0.8, wall: 0.4, water: 0.35, body: 0.25 }, calmT: 1800, arson: 5, arsonLvl: 4, flank: 7, hurt: 0.5, keep: 6 };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const alive = (s, i) => i >= 0 && (getNpc(s, i, O).bitFlags & FL.ALIVE) !== 0;
const act = (s, idx, a) => execAction(s, idx, a).ok, E0 = Object.freeze({}), bag = (s, i) => (s.ext[i] && s.ext[i].inv) || E0;

function foesAt(s, idx, me) { // combien d'ennemis debout le serrent
  const cb = s.combat; let k = 0;
  for (let i = 0; i < cb.n; i++) { const o = cb.slots[i]; if (o === idx) continue; const n = getNpc(s, o, O); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.FLEE) && cheb(n, me) <= 1 && foes(s, idx, o)) k++; }
  return k;
}
function foeNear(s, idx, me, x, y) { // un ennemi vivant collé à la case (x, y) ?
  const cb = s.combat;
  for (let i = 0; i < cb.n; i++) {
    const o = cb.slots[i]; if (o === idx) continue; const n = getNpc(s, o, O);
    if (n.bitFlags & FL.ALIVE && foes(s, idx, o) && Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) <= 1) return true;
  }
  return false;
}

// Un pas vers (gx, gy) en contournant le décor ; si la case du chemin est prise, une voisine qui rapproche. true si le pas est fait.
export function walkToward(s, idx, gx, gy) {
  const me = getNpc(s, idx, S), x0 = me.gridX, y0 = me.gridY, d0 = Math.max(Math.abs(gx - x0), Math.abs(gy - y0));
  const p = pathTo(s, x0, y0, gx, gy, 16, idx)[0];
  if (p && act(s, idx, { kind: 'move', x: p[0], y: p[1] })) return true;
  let best = null, bd = d0 * 10;
  for (const [dx, dy] of D8) {
    const x = x0 + dx, y = y0 + dy, d = Math.max(Math.abs(gx - x), Math.abs(gy - y)) * 10 + (dx && dy ? 1 : 0);
    if (d < bd && !(s.blocked && s.blocked(x, y, idx))) { bd = d; best = [x, y]; }
  }
  return !!best && act(s, idx, { kind: 'move', x: best[0], y: best[1] });
}

// Le PA qui ne paie pas un coup de plus paie un pas : de face au flanc, du flanc au dos, sans quitter le contact ni s'exposer à un coup gratuit.
function flankStep(s, idx, me, t, ti, ap, cost) {
  const spare = ap % cost, a0 = arcOf(s, me, t, ti); if (spare < 1 || a0 === 2 || ap < cost) return false;
  let best = null, bs = a0 * 10;
  for (const [dx, dy] of D8) {
    const x = me.gridX + dx, y = me.gridY + dy; if (Math.max(Math.abs(x - t.gridX), Math.abs(y - t.gridY)) !== 1) continue;
    const v = arcOf(s, { gridX: x, gridY: y }, t, ti) * 10; if (v <= bs) continue;
    if (moveCost(s, me.gridX, me.gridY, x, y, idx) > spare || (s.blocked && s.blocked(x, y, idx)) || elAt(s, x, y) || moveRisk(s, idx, [[x, y]]).opp) continue;
    bs = v; best = [x, y];
  }
  return !!best && act(s, idx, { kind: 'move', x: best[0], y: best[1] });
}
// Se couvrir d'abord ? S'il lui reste de quoi frapper une fois la garde levée, et qu'on le presse. wary : sa consigne est de tenir (Protéger, Défensif).
export function guardFirst(s, idx, ap, cost, wary = false) {
  const me = getNpc(s, idx, S), g = (s.ext[idx] && s.ext[idx].gear) || E0; if (me.bitFlags & FL.BEAST || ap < cost + ENV.guardAp || guarding(s, idx)) return false;
  const k = foesAt(s, idx, me); if (!k || !(k > 1 || wary || g.off || me.hp < me.maxHp * AI.hurt)) return false;
  return act(s, idx, { kind: 'guard' });
}
function stepAway(s, idx, me, t, needSight, max = 99) { // la case voisine libre la plus loin de l'ennemi (en gardant la cible en vue pour un tireur ; max : PA à y mettre)
  let best = null, bd = Math.hypot(me.gridX - t.gridX, me.gridY - t.gridY) + 0.1;
  for (const [dx, dy] of D8) {
    const x = me.gridX + dx, y = me.gridY + dy, d = Math.hypot(x - t.gridX, y - t.gridY);
    if (d <= bd || (s.blocked && s.blocked(x, y, idx)) || moveCost(s, me.gridX, me.gridY, x, y, idx) > max) continue;
    if (needSight && (foeNear(s, idx, me, x, y) || !sight(s, x, y, t.gridX, t.gridY, T).clear)) continue;
    bd = d; best = [x, y];
  }
  return !!best && act(s, idx, { kind: 'move', x: best[0], y: best[1] });
}

// Trop amoché pour continuer ? Bête (hors fauve adulte et monstre) sous 25 % de PV, brigand sous 18 % : il rompt et ne revient pas de sitôt.
export function routed(s, idx, me, e) {
  if (idx === s.playerIdx || (e && (e.follow || e.tamed || e.boss || e.lgd)) || (me.bitFlags & FL.BEAST && (me.beastVar & 3) === 2) || me.faction < 2 && !(me.bitFlags & FL.BEAST)) return false;
  if (me.bitFlags & FL.FLEE) return true;
  const beast = !!(me.bitFlags & FL.BEAST);
  if (beast ? (me.stage | 0) >= 2 || me.hp >= me.maxHp * AI.rout : me.hp >= me.maxHp * AI.routMan || me.level > 12) return false;
  setNpc(s, idx, { bitFlags: me.bitFlags | FL.FLEE }); if (e) e.calm = s.tick + AI.calmT;
  s.events.push({ t: 'rout', idx, tick: s.tick });
  return true;
}

// Un allié à terre (combat_body) : le relever s'il est à portée de main, aller à lui s'il est proche et qu'un bandage existe. '' = rien à faire.
export function rescue(s, idx, me = getNpc(s, idx, S)) {
  const cb = s.combat, dn = cb && cb.down; if (!dn || me.bitFlags & (FL.BEAST | FL.FLEE)) return '';
  for (const k in dn) {
    const t = +k; if (foes(s, idx, t)) continue;
    const pv = previewAction(s, idx, { kind: 'revive', targetIdx: t }), d = getNpc(s, t, T);
    if (pv.ok) return act(s, idx, { kind: 'revive', targetIdx: t }) ? 'care' : '';
    if (pv.reason === 'range' && cheb(me, d) <= 6 && (bag(s, idx).bandage | 0) + (bag(s, t).bandage | 0) > 0) { const w = cb.stuck || (cb.stuck = {}); if (w[idx] !== cb.round && walkToward(s, idx, d.gridX, d.gridY)) return 'move'; w[idx] = cb.round; } // chemin pris : il n'y revient pas ce tour-ci (sinon un pas vers lui, un pas vers autre chose)
  }
  return '';
}

// Incendiaire : un brigand aguerri sur cinq porte une fiole d'huile et une torche depuis le peuplement (outfit.kitOf ; à ramasser sur lui sinon).
// À distance de jet, il arrose sa cible puis y met le feu, jamais si l'un des siens se tient à côté. '' = rien à lancer.
function arson(s, idx, me, e, best, t) {
  if (me.faction < 2 || !e.inv) return '';
  const d = cheb(me, t), el = elAt(s, t.gridX, t.gridY), cb = s.combat; if (d < 2 || d > CHEM.lobR || !((e.inv.oil | 0) > 0 || el === EL.OIL)) return '';
  for (let k = 0; k < cb.n; k++) { const o = cb.slots[k]; if (o !== best && !foes(s, idx, o) && alive(s, o) && cheb(O, t) <= 1) return ''; }
  const item = el === EL.OIL ? 'torch' : !el && lobItems(s, idx).includes('torch') ? 'oil' : '';
  return item && act(s, idx, { kind: 'lob', item, targetIdx: best }) ? 'throw' : '';
}

// Le chemin direct est-il pris par quelqu'un ? (le décor seul ne voit pas les corps)
function crowd(s, idx, me, t) { const p = pathTo(s, me.gridX, me.gridY, t.gridX, t.gridY, 16, idx)[0]; return !!p && !!s.blocked && !!s.blocked(p[0], p[1], idx); }

// Une seule action : 'attack' | 'shove' | 'cling' | 'guard' | 'throw' | 'care' | 'door' | 'move' | 'done'.
export function aiAct(s, idx, best) {
  const cb = s.combat; if (!cb || !alive(s, idx)) return 'done';
  const me = getNpc(s, idx, A), e = s.ext[idx] || {}, inv = e.inv || {}, k = cb.slots.indexOf(idx), ap = k < 0 ? 0 : cb.ap[k], beast = !!(me.bitFlags & FL.BEAST);
  if (!beast && ap >= C.AP_FLOOR_ACTION) { // panser d'abord : hémorragie, puis blessure grave si personne n'est collé à lui
    if (me.injuryFlags & 32 && (inv.tourniquet | 0) + (inv.bandage | 0) > 0 && act(s, idx, { kind: 'tourniquet', targetIdx: idx })) return 'care'; // l'événement 'care' part de combat.execAction
    const r = rescue(s, idx, me); if (r) return r;
    if (me.hp < me.maxHp * AI.care && (inv.bandage | 0) > 0 && !foeNear(s, idx, me, me.gridX, me.gridY) && act(s, idx, { kind: 'heal', targetIdx: idx })) return 'care';
  }
  if (!alive(s, best)) return 'done';
  const t = getNpc(s, best, B), w = armOf(s, idx, me); // crocs, arme tenue, poings du manchot
  if (routed(s, idx, me, e)) return cheb(me, t) <= 12 && stepAway(s, idx, me, t, false) ? 'move' : 'done'; // hors de vue : il ne court plus
  if (!beast && arson(s, idx, me, e, best, t)) return 'throw';
  const pv = previewAction(s, idx, { kind: 'attack', targetIdx: best, part: 0 });
  if (!pv.reason || pv.reason === 'ap') {
    if (cb.det) delete cb.det[idx];
    if (w.ammo) { // tireur : ne tire pas avec un ennemi sur le dos s'il peut reculer
      const near = cheb(me, t), safe = reactState(s, best) !== 1 || armOf(s, best).ammo; // reculer d'un homme prêt à frapper coûterait un coup gratuit
      if (near === 1 && safe && ap >= pv.ap + ENV.hard && stepAway(s, idx, me, t, true, ap - pv.ap)) return 'move';
      if (near > 1 && near < AI.keep && ap >= pv.ap && ap % pv.ap >= 1 && !foeNear(s, idx, me, me.gridX, me.gridY) && stepAway(s, idx, me, t, true, ap % pv.ap)) return 'move'; // un PA de reste : il garde ses distances
    } else if (ap >= ENV.shoveAp && !staggered(s, best)) { // le terrain offre mieux qu'un coup : feu, mur, eau
      const into = shoveInto(s, me, t, best).into, p = AI.shove[into] || 0;
      if (p && (!beast || (me.beastVar & 3) === 1 || (me.stage | 0) >= 2) && s.rng() < p && act(s, idx, { kind: 'shove', targetIdx: best })) return 'shove';
    }
    if (!beast && !w.ammo && clingAi(s, idx, best, ap) && act(s, idx, { kind: 'cling', targetIdx: best })) return 'cling'; // au cou de la wyrm (cling.js)
    if (pv.ok && beast && packCell(s, idx, best, PC) && Math.max(Math.abs(PC.x - me.gridX), Math.abs(PC.y - me.gridY)) === 1 && ap >= pv.ap + moveCost(s, me.gridX, me.gridY, PC.x, PC.y, idx) && act(s, idx, { kind: 'move', x: PC.x, y: PC.y })) return 'move'; // au contact hors de son secteur : un pas de côté, toujours au contact (pas d'attaque d'opportunité)
    if (pv.ok && !beast && !w.ammo && (((e.follow || me.level >= AI.flank) && flankStep(s, idx, me, t, best, ap, pv.ap)))) return 'move';
    if (pv.ok && !w.ammo && guardFirst(s, idx, ap, pv.ap)) return 'guard';
    if (pv.ok) return act(s, idx, comboAct(s, idx, best)) || act(s, idx, { kind: 'attack', targetIdx: best, part: 0 }) ? 'attack' : 'done'; // son enchaînement (combo_ai.js)
    return !guarding(s, idx) && act(s, idx, { kind: 'guard' }) ? 'guard' : 'done'; // plus assez de PA pour frapper : il se couvre
  }
  return pv.reason === 'range' || pv.reason === 'sight' ? aiAct.close(s, idx, best) : 'done';
}
// Venir au contact (ou à portée) de best : porte enfoncée, secteur de la meute, détour, pierre lancée ; seul, c'est l'approche du Souffle (sf_core.js).
aiAct.close = function (s, idx, best) {
  const cb = s.combat, me = getNpc(s, idx, A), t = getNpc(s, best, B), beast = !!(me.bitFlags & FL.BEAST);
  const nx = me.gridX + Math.sign(t.gridX - me.gridX), ny = me.gridY + Math.sign(t.gridY - me.gridY);
  if (!beast && ((getCell(s.grid, nx, ny) >> 20) & 1) && resolveDoorAction(s, idx, nx, ny, 'bash').ok) return 'door'; // porte fermée sur le chemin : il l'enfonce
  if (beast && packCell(s, idx, best, PC) && (PC.x !== me.gridX || PC.y !== me.gridY) && walkToward(s, idx, PC.x, PC.y)) return 'move'; // la meute se répartit : de face, de flanc, dans le dos (mob_pack.js)
  const D = cb.det || (cb.det = {}), q = D[idx]; // un détour commencé se finit : sans mémoire, un pas pour contourner, un pas pour revenir, tout le tour
  if (q && q.t === best && !q.no) { if (approach(s, idx, best)) return 'move'; if (approach.found) return !guarding(s, idx) && foeNear(s, idx, me, me.gridX, me.gridY) && act(s, idx, { kind: 'guard' }) ? 'guard' : 'done'; D[idx] = { t: best, no: cb.round + 2 }; }
  else if (!(q && q.t === best && q.no > cb.round) && cheb(me, t) <= 8 && crowd(s, idx, me, t) && approach(s, idx, best)) { D[idx] = { t: best }; return 'move'; }
  if (walkToward(s, idx, t.gridX, t.gridY) || approach(s, idx, best)) return 'move';
  if (!beast && act(s, idx, { kind: 'throw', targetIdx: best })) return 'throw'; // bloqué : une pierre
  return cheb(me, t) <= 4 && !guarding(s, idx) && act(s, idx, { kind: 'guard' }) ? 'guard' : 'done';
};

// Fin de tour d'un PNJ : des PA de reste et personne à frapper -> il guette (tir ou coup de vigilance sur le premier qui s'avance).
export function overwatch(s, idx, best) {
  if (!s.combat || !alive(s, idx) || !alive(s, best)) return false;
  const me = getNpc(s, idx, A); if (me.bitFlags & (FL.BEAST | FL.FLEE) || reactState(s, idx) !== 1) return false;
  const w = armOf(s, idx, me), d = cheb(me, getNpc(s, best, B));
  return d > 1 && d <= (w.ammo ? w.range : 3) && act(s, idx, { kind: 'watch' });
}

// Cases que idx peut atteindre avec ap PA (coût du terrain compris) : [[x, y, coût], …], au plus 96, sans la case de départ.
// Le héros peut prendre la place d'un compagnon (relève, combat.js) : ces cases-là comptent.
export function reachable(s, idx, ap) {
  const me = getNpc(s, idx, S), x0 = me.gridX, y0 = me.gridY, out = [], cost = new Map([[0, 0]]), open = [[x0, y0, 0]], taken = new Set();
  const key = (x, y) => (x - x0) * 64 + (y - y0), wall = (x, y) => !!(s.blocked && s.blocked(x, y) && !(s.ford && s.ford(x, y, idx))); // l'eau où il a pied se traverse
  for (let j = 0; j < s.npcCount; j++) { const n = getNpc(s, j, O); if (j !== idx && n.bitFlags & FL.ALIVE && Math.abs(n.gridX - x0) <= 12 && Math.abs(n.gridY - y0) <= 12 && !(idx === s.playerIdx && inParty(s, j))) taken.add(key(n.gridX, n.gridY)); }
  while (open.length && out.length < 96) {
    let bi = 0; for (let j = 1; j < open.length; j++) if (open[j][2] < open[bi][2]) bi = j;
    const [x, y, c] = open.splice(bi, 1)[0]; if (c > cost.get(key(x, y))) continue;
    if (c) out.push([x, y, c]);
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, kk = key(nx, ny), nc = c + moveCost(s, x, y, nx, ny, idx);
      if (nc > ap || taken.has(kk) || wall(nx, ny) || (dx && dy && (wall(x + dx, y) || wall(x, y + dy)))) continue;
      if (cost.has(kk) && cost.get(kk) <= nc) continue;
      cost.set(kk, nc); open.push([nx, ny, nc]);
    }
  }
  return out;
}
