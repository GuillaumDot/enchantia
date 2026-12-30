// www/src/relations.js — Qui est avec qui (pur, 0 DOM/Three/aléa). Une seule règle de camps pour tout le jeu, lue par le combat
// (combat.js, combat_flow.js, squad.js), les menaces (threat.js) et les réactions (npc_react.js) :
//   0 = le héros et les siens (recrues, bêtes apprivoisées), 1 = gens des bourgs, 2 = hors-la-loi, 3 = bêtes sauvages.
// Avant : toute bête de la bulle entrait en combat (vaches, poules et cerfs attaquaient le héros et le combat ne finissait jamais),
// les gardes fuyaient devant un brigand, et un villageois volé devenait brigand pour toujours. Ici : seuls ceux qui ont une raison de
// se battre se battent, la garde défend son bourg aux côtés du héros, et frapper un habitant déclenche une rancune (ext.feud = dernier
// jour de rancune, sauvegardé avec ext) : la victime armée et les gardes témoins se retournent contre le héros, prime à la clé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { beastTemper } from './beast_mood.js';
import { tameKind } from './fauna.js';
import { lgdSheet } from './lgd_data.js';
import { opener } from './initiative.js'; import { roomAt } from './interiors.js'; import { breakWord } from './surrender.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, O = {}, E0 = Object.freeze({});
export const SIDE = Object.freeze({ PARTY: 0, TOWN: 1, OUTLAW: 2, WILD: 3 });
export const REL = Object.freeze({ see: 8, wake: 6, feudDays: 1, bounty: 10, quit: 0.3, hurt: 0.35, provT: 600, routT: 1500 });
const ARMED = [1, 1, 0, 0, 0, 0, 1, 0]; // classes qui se battent : garde, éclaireur, chasseur (comme npc_react.isFighter)
const armed = (n, e) => (n.ageLife & 7) >= 3 && !!ARMED[((e && e.cls) ?? n.primaryDisc) & 7];

// Le héros, ses recrues et ses bêtes apprivoisées.
export const inParty = (s, i) => i === s.playerIdx || !!(s.ext[i] && (s.ext[i].follow || s.ext[i].tamed));
// Habitant qui en veut au héros (jusqu'à la fin du jour ext.feud).
export const isFeud = (s, i) => !!(s.ext[i] && s.ext[i].feud >= s.day);

// Camp de l'être i (n = son état déjà lu, facultatif).
export function sideOf(s, i, n) {
  if (inParty(s, i)) return SIDE.PARTY;
  n = n || getNpc(s, i, O);
  if (n.bitFlags & FL.BEAST) return SIDE.WILD;
  if (n.faction >= 2) return Math.min(3, n.faction);
  return n.bitFlags & FL.HOSTILE ? SIDE.OUTLAW : n.faction;
}

// a et b sont-ils ennemis ? Hors-la-loi et bêtes sauvages contre tous les autres camps ; bourg contre héros seulement s'il y a rancune.
export function foes(s, a, b) {
  const w = foes.war ? foes.war(s, a, b) : 0; if (w > 0) return true; if (w < 0) { const pa = inParty(s, a), pb = inParty(s, b); return pa !== pb && isFeud(s, pa ? b : a); } // deux bannières en guerre (ost.js) ; du même camp, un camarade frappé se défend
  const sa = sideOf(s, a), sb = sideOf(s, b);
  if (sa === sb) return sa === SIDE.WILD && !!foes.wild && foes.wild(s, a, b); // sur l'île PvP, les camps se battent entre eux (pvp_near.js)
  if (sa <= 1 && sb <= 1) return isFeud(s, sa === 1 ? a : b);
  return true;
}
foes.wild = foes.war = null; // war(s, a, b) : 1 ennemis de guerre, -1 du même camp, 0 rien (ost.js)
foes.enemy = (s, a, b) => !!foes.war && a >= 0 && b >= 0 && foes.war(s, a, b) > 0; // un acte de guerre n'est ni un crime ni un meurtre

// i prend-il part à un combat qui éclate près de lui ? 0 = non, 1 = oui, 2 = garde : seulement s'il a un ennemi à combattre.
export function joins(s, i) {
  const n = getNpc(s, i, A), f = n.bitFlags, e = s.ext[i] || E0;
  if (!(f & FL.ALIVE) || (n.ageLife & 7) < 2) return 0;
  const fh = joins.hook ? joins.hook(s, i, n, e) : -1; if (fh >= 0) return fh; // la fidélité : la recrue qui doute se dérobe, l'époux dévoué se bat (fealty_acts.joinsHook)
  if (inParty(s, i)) return 1;
  if (e.ost !== undefined && foes.war && foes.war(s, s.playerIdx, i)) return f & FL.ASLEEP ? 0 : 1; // le héros porte les armes d'un camp : les siens et ceux d'en face se battent
  if (f & FL.BEAST) {
    if (e.boss || (e.lgd && lgdSheet(n, e).war) || (e.prov | 0) > s.tick) return 1; // le wyrm, une bête légendaire, ou la bête qu'on vient d'attaquer
    if (tameKind(e) || (n.beastVar & 3) === 3 || f & (FL.ASLEEP | FL.FLEE) || e.calm > s.tick) return 0; // bétail, cerfs, dormeurs, fuyards, repus
    return e.grp === undefined || !!(s.th && s.th[i]) || beastTemper(s, i, n) === 2 ? 1 : 0; // craintive ou sur ses gardes : elle reste à l'écart
  }
  if (n.faction !== 1 && !(f & FL.CIVIL)) return e.calm > s.tick && !((e.prov | 0) > s.tick) ? 0 : 1; // payé, ou devant qui l'on a cédé : la trêve tient (surrender.js)
  if (isFeud(s, i)) return 1;
  if (joins.raid && joins.raid(s, i)) return f & FL.ASLEEP ? 0 : 2; // en expédition : il se bat, armé ou non (expedition.inRaid)
  return armed(n, e) && !(f & FL.ASLEEP) && n.hp > n.maxHp * REL.quit ? 2 : 0;
}
const packOf = (s, i, n) => { const e = s.ext[i] || E0; return e.grp === undefined || tameKind(e) || (n.beastVar & 3) === 3 || n.bitFlags & FL.FLEE || e.calm > s.tick || e.ko > s.tick ? -1 : e.grp; }; // la meute d'une bête endormie, si elle peut se lever
joins.raid = null; joins.hook = null; // f(s, i, n, e) -> 0 ou 2 pour trancher, -1 sans avis (fealty_tick l'installe)

// Qui entre dans la bulle de combat centrée sur (cx, cy), rayon R, cap places : { inn: combattants (ordre d'index), flee: civils qui fuient }.
export function muster(s, cx, cy, R, cap) {
  let inn = [], foe = 0;
  const flee = [], guards = [], abed = [];
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, B), f = n.bitFlags;
    if (!(f & FL.ALIVE) || Math.abs(n.gridX - cx) > R || Math.abs(n.gridY - cy) > R || roomAt.apart(n.gridX, n.gridY, cx, cy) || ((s.ext[i] || E0).peer && !(f & FL.HOSTILE))) continue; // un invité n'entre que s'il frappe (online_host.js)
    const j = joins(s, i);
    if (j === 1) { inn.push(i); if (sideOf(s, i, n) >= 2) foe++; }
    else if (f & FL.BEAST && f & FL.ASLEEP && Math.max(Math.abs(n.gridX - cx), Math.abs(n.gridY - cy)) <= REL.wake && packOf(s, i, n) >= 0) abed.push(i);
    else if (j === 2) guards.push(i);
    else if (!(f & FL.BEAST) && (n.ageLife & 7) >= 2 && (n.faction === 1 || f & FL.CIVIL)) flee.push(i);
  }
  if (foe && abed.length) { const G = new Set(inn.map((i) => (s.ext[i] || E0).grp)); inn = inn.concat(abed.filter((i) => G.has(s.ext[i].grp))); } // on se bat contre l'un des leurs : le bruit lève la meute (surprise : combat.preCombat)
  if (foe) inn = inn.concat(guards); // la garde ne tire l'épée que s'il y a un brigand ou une bête à repousser
  if (inn.length > cap) { // trop de monde : le héros, puis les siens (en laissant jusqu'à 4 places aux autres), puis les plus proches du centre
    const d = (i) => Math.max(Math.abs(getNpc(s, i, B).gridX - cx), Math.abs(getNpc(s, i, B).gridY - cy));
    const near = (l) => l.map((i) => [i === s.playerIdx ? -1 : d(i), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[1]);
    const own = near(inn.filter((i) => inParty(s, i))), rest = near(inn.filter((i) => !inParty(s, i)));
    const keep = own.slice(0, Math.max(1, cap - Math.min(4, rest.length)));
    inn = keep.concat(rest.slice(0, cap - keep.length));
  }
  return { inn: inn.sort((a, b) => a - b), flee };
}

// Fait entrer i dans le combat en cours (cible qu'on vient de frapper, garde qui accourt). Retourne sa place ou -1.
export function draft(s, i) {
  const cb = s.combat; if (!cb) return -1;
  for (let k = 0; k < cb.n; k++) if (cb.slots[k] === i) return k;
  if (cb.n >= cb.slots.length) return -1;
  const f = getNpc(s, i, O).bitFlags; if (!(f & FL.ALIVE)) return -1;
  cb.slots[cb.n] = i; cb.ap[cb.n] = 0; setNpc(s, i, { bitFlags: (f | FL.COMBAT) & ~(FL.ASLEEP | FL.FLEE) });
  return cb.n++;
}

// Le héros (ou by, des siens) désigne t comme cible avant d'engager : une bête visée se sait attaquée (elle sera du combat, pour fuir ou se défendre).
export function aggress(s, t, by = s.playerIdx) {
  if (t == null || t < 0 || t >= s.npcCount || inParty(s, t)) return false;
  if (!s.combat) opener(s, by, t); // il prend l'avance de l'agresseur ; t, s'il ne l'a pas vu venir, est pris sur le vif (initiative.js)
  const n = getNpc(s, t, O); if (!(n.bitFlags & FL.BEAST) || !(n.bitFlags & FL.ALIVE)) { if (n.bitFlags & FL.ALIVE) aggress.truce(s, by, t); return false; }
  const e = s.ext[t] || (s.ext[t] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  e.prov = s.tick + REL.provT; if (n.bitFlags & (FL.ASLEEP | FL.FLEE)) setNpc(s, t, { bitFlags: n.bitFlags & ~(FL.ASLEEP | FL.FLEE) });
  if (s.combat) draft(s, t);
  return true;
}

// Rompre la trêve : on s'en prend à un homme calmé (rendu, payé, parti). Lui et sa bande à portée reprennent les armes, le vaincu qui
// avait donné sa parole est un parjure (surrender.breakWord). Retourne combien reprennent les armes.
aggress.truce = function (s, by, t) {
  const e = s.ext[t], cb = s.combat, own = inParty(s, by), rose = !!(e && e.calm > s.tick); let k = 0;
  if (own && cb && cb.out && cb.out.has(s.playerIdx)) for (let a = 0; a < cb.n; a++) if (inParty(s, cb.slots[a])) cb.out.delete(cb.slots[a]); // il reprend le combat, et les siens avec lui
  if (rose && own) breakWord(s, s.playerIdx); if (!rose || inParty(s, t)) return 0;
  const n = getNpc(s, t, B), x = n.gridX, y = n.gridY;
  for (let i = 0; i < s.npcCount; i++) {
    const g = s.ext[i]; if (i !== t && (!g || e.grp === undefined || g.grp !== e.grp || !(g.calm > s.tick) || g.follow || g.tamed)) continue;
    const q = getNpc(s, i, B); if (Math.abs(q.gridX - x) > REL.see || Math.abs(q.gridY - y) > REL.see) continue;
    g.calm = 0; k++; if (cb && cb.out) cb.out.delete(i);
  }
  return k;
};

// On s'en prend à l'habitant d : lui (s'il est armé, ou plus aguerri que le héros, ou force) et les gardes éveillés qui le voient
// gardent rancune jusqu'à demain soir, rejoignent le combat en cours, et la prime du héros monte. Retourne le nombre de rancuniers.
export function provoke(s, d, force = false) {
  const v = getNpc(s, d, B), vx = v.gridX, vy = v.gridY, until = s.day + REL.feudDays, lvl = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, O).level : 0;
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, A), f = n.bitFlags, me = i === d;
    if (!(f & FL.ALIVE) || f & FL.BEAST || (n.ageLife & 7) < 3 || sideOf(s, i, n) !== SIDE.TOWN || isFeud(s, i)) continue;
    if (!me && (f & FL.ASLEEP || Math.max(Math.abs(n.gridX - vx), Math.abs(n.gridY - vy)) > REL.see || (s.rt && s.rt[i] && s.rt[i].in))) continue;
    if (!armed(n, s.ext[i]) && !(me && (force || n.level > lvl))) continue; // un simple témoin désarmé ne reçoit aucune donnée (sauvegarde)
    const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
    e.feud = until; k++;
    setNpc(s, i, { bitFlags: f & ~(FL.FLEE | FL.ASLEEP) });
    draft(s, i);
  }
  if (provoke.more) k += provoke.more(s, d) | 0; // ceux qui lui sont dévoués le défendent, même désarmés (fealty_acts.rally)
  if (k && s.playerIdx >= 0) {
    setNpc(s, s.playerIdx, { bountyOrDebt: getNpc(s, s.playerIdx, O).bountyOrDebt + REL.bounty });
    s.events.push({ t: 'feud', idx: d, n: k, tick: s.tick });
  }
  return k;
}
provoke.more = null; // f(s, d) -> nombre de défenseurs en plus (fealty_tick l'installe)

// Appelé par combat.execAction à chaque attaque (touchée ou non) de a sur d : bête provoquée, habitant agressé.
export function noteAttack(s, a, d) {
  if (sideOf(s, a) !== SIDE.PARTY || a === d) return 0;
  const n = getNpc(s, d, O), cb = s.combat;
  if (!(n.bitFlags & FL.BEAST)) aggress.truce(s, a, d); // lui et les siens reprennent les armes
  if (cb && cb.out && cb.out.delete(d) && s.ext[d]) s.ext[d].calm = 0; // frapper qui s'est rendu : il se défend de nouveau (restraint.js)
  if (foes.enemy(s, a, d)) { if (cb) draft(s, d); return 0; } // soldat contre soldat : ni rancune, ni prime
  if (n.bitFlags & FL.BEAST) { aggress(s, d); return 0; }
  const sd = sideOf(s, d, n); if (cb && sd === SIDE.OUTLAW) draft(s, d); // abattu de loin, il restait hors du combat et mourait sans jouer
  return sd === SIDE.TOWN && !isFeud(s, d) ? provoke(s, d) : 0;
}

// Le combat continue-t-il ? Il faut, dans la bulle (rayon out autour du centre), un vivant de chaque bord (ennemis du héros / les autres).
export function stillFighting(s, cb, out) {
  const p = [], h = [], me = Math.max(0, s.playerIdx);
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k], n = getNpc(s, i, B);
    if (!(n.bitFlags & FL.ALIVE || (i === s.playerIdx && stillFighting.lain && stillFighting.lain(s, cb))) || Math.abs(n.gridX - cb.cx) > out || Math.abs(n.gridY - cb.cy) > out || stillFighting.quit(cb, i)) continue;
    if (i !== me && foes(s, me, i)) { if (!(n.bitFlags & FL.FLEE)) h.push(i); } else p.push(i); // un fuyard ne compte plus (combat_ai.routed)
  }
  return p.some((a) => h.some((b) => foes(s, a, b))); // des ennemis entre eux : le héros rendu, le garde rancunier et le garde neutre ne se battent pas (combat sans fin)
}
stillFighting.quit = (cb, i) => !!((cb.out && cb.out.has(i)) || (cb.ko && cb.ko[i] > cb.round)); // hors de combat : il a renoncé ou s'est rendu (cb.out), il est assommé (cb.ko, afflict.js)
// a laisse-t-il t tranquille ? t gît assommé, ou s'est rendu et a l'a accepté (cb.nq : a lui a refusé la grâce, surrender.js).
stillFighting.spared = (cb, a, t) => stillFighting.quit(cb, t) && !(cb.nq && cb.nq[a + '>' + t] && !(cb.ko && cb.ko[t] > cb.round));
stillFighting.still = (cb, a, t) => stillFighting.quit(cb, a) || stillFighting.spared(cb, a, t); // pas de coup gratuit : l'un des deux a baissé les armes (combat_react.js)
