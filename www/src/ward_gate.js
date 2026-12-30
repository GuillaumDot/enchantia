// www/src/ward_gate.js — Portes closes la nuit (pur, 0 DOM/Three/aléa) : au couvre-feu (21 h -> aube) et pendant une alerte, la herse
// des villes closes et du fort reste baissée. Les gens du bourg passent (le guetteur lève la herse pour eux) ; le héros, ses recrues,
// les brigands et les bêtes restent dehors, sauf si le guet ouvre. On appelle le guet à la porte : le guetteur de faction répond s'il
// est éveillé, demande qui va là, refuse l'homme recherché ou haï, prend un péage de nuit, se laisse acheter. Les poternes n'ont pas
// de guetteur : barrées de l'intérieur. Transitoire : s.wd.open[porte] = pas de simulation jusqu'auquel la herse reste levée.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { GATES, gateAt } from './interiors.js';
import { wd, wardOf, WARD, onWatch, dozing, placeById } from './ward.js';
import { soc, standing } from './repute.js';
import { gateLock, pickLock, bumpLocked } from './locks.js';
import { isOpen } from './doors.js';
import { gateWant, filterOf, admitOf, insideOf, clearHero, FEE, FILTER_FR } from './gate_rule.js';
import { noteMethod } from './ward_adapt.js';
import { recognize } from './wanted.js';
import { scaryBeast, FANG } from './beast_fear.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = {}, H = {}, OPEN = 60; // H : le héros, à part (keeperOf réécrit N) // la herse levée pour le héros : 6 s
export const TOLL = Object.freeze({ city: 3, town: 2, fort: 2, bribe: 12, hated: 20 });

const curfew = (s) => s.minute >= WARD.curfew * 60 || s.minute < WARD.dawn * 60;
// La herse de ce lieu est-elle baissée en ce moment (couvre-feu, alerte) ?
export function nightClosed(s, id) {
  const w = wardOf(s, id); if (!w.bar) return false;
  return curfew(s) || (s.wd && s.wd.bar[id] > s.tick) || false;
}

// La herse g reste-t-elle baissée devant l'être j ? (doors.stepDoors : la herse ne se lève que pour qui peut passer)
export function gateShut(s, g, j) {
  if (!nightClosed(s, g.town) || (s.wd && s.wd.open[g.id] > s.tick) || (s.lk && s.lk.g[g.id] > s.tick)) return false; // poterne crochetée (locks.js)
  const n = getNpc(s, j, N), e = s.ext[j];
  if (j === s.playerIdx || (e && (e.follow || e.tamed))) return true;
  if (n.bitFlags & (FL.HOSTILE | FL.BEAST)) return true;
  return !!(s.wd && s.wd.bar[g.town] > s.tick && e && e.town !== g.town); // alerte : seuls ceux du bourg rentrent
}

// Pour s.blocked (ward_wall.js) : la case (x, y) est-elle un portail fermé (battants clos, herse baissée) ? Loin du héros, les portes
// ne vivent pas (doors.stepDoors) : elles comptent pour ouvertes.
export function barredAt(s, x, y, self) {
  const g = gateAt(x, y); if (!g || self === undefined || self < 0) return false;
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, H) : null;
  if (!p || Math.abs(g.x - p.gridX) > 40 || Math.abs(g.y - p.gridY) > 40) return false;
  return !isOpen(s, 'g' + g.id);
}
// Le portail g doit-il être ouvert maintenant pour ceux qui l'approchent (near) ? Accroché à doors.stepDoors par installWard.
export function gateOpenNow(s, g, near) {
  if ((s.wd && s.wd.open[g.id] > s.tick) || (s.lk && s.lk.g[g.id] > s.tick)) return true; // levé pour le héros, poterne crochetée
  const sg = gateOpenNow.siege ? gateOpenNow.siege(s, g) : null; if (sg !== null) return sg; // porte brisée, bourg assiégé (siege.js)
  return gateWant(s, g, near, nightClosed(s, g.town) ? gateShut : null);
}

// Portail fermé devant le héros (dedans ou dehors, à 2 cases), qu'il n'ouvrira pas en s'approchant : la porte, ou null.
export function shutGateNear(s, x, y) {
  for (const g of GATES) {
    if (Math.abs(g.x - x) > 4 || Math.abs(g.y - y) > 4) continue;
    if (!g.cells.some((c) => Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)) <= 2)) continue;
    if (!gateOpenNow(s, g, [s.playerIdx])) return g;
  }
  return null;
}

// Guetteur qui tient cette porte (de faction, à 5 cases) : index, ou -1. dozes : il dort à son poste.
export function keeperOf(s, g) {
  let best = -1, bd = 26;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== g.town || e.qt === undefined) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.HOSTILE) continue;
    const d = (n.gridX - g.x) ** 2 + (n.gridY - g.y) ** 2; if (d >= bd) continue;
    if (!onWatch(s, i, n) && !(s.wd && s.wd.bar[g.town] > s.tick)) continue;
    bd = d; best = i;
  }
  return best;
}

const inside = (g, x, y) => insideOf(g, x, y);
function open(s, g, by, k = 'open') { wd(s).open[g.id] = s.tick + OPEN; s.events.push({ t: 'ward', k, p: g.town, g: g.id, idx: by, x: g.x, y: g.y, tick: s.tick }); if (k === 'lift' && gateChoose.lifted) gateChoose.lifted(s, g.town); }

// Menu « Appeler le guet » : { text, menu, toll } selon le côté (la barre se lève de l'intérieur), qui répond, l'heure, la peur.
export function gateMenu(s, g) {
  const k = keeperOf(s, g), p = getNpc(s, s.playerIdx, H), t = placeById(g.town), name = t ? t.name : 'La ville', nt = nightClosed(s, g.town), sleepy = k >= 0 && (dozing(s, k) || getNpc(s, k, G).bitFlags & FL.ASLEEP);
  const sg = gateMenu.siege ? gateMenu.siege(s, g, inside(g, p.gridX, p.gridY), k >= 0 && !sleepy) : null; if (sg) return sg; // bourg assiégé (ost_hero.js)
  if (inside(g, p.gridX, p.gridY)) {
    if (k >= 0 && !sleepy) return { text: nt ? '« Tu sors à cette heure ? Fais vite, je ne relève pas la herse deux fois. »' : '« Tu sors ? Bonne route. »', menu: [{ k: 'g_out', label: 'Sortir' }, { k: 'g_leave', label: 'Rester' }] };
    return { text: 'La barre du portail est mise, de ce côté-ci. Personne ne garde la porte.', menu: [{ k: 'g_lift', label: 'Lever la barre et ouvrir' }, { k: 'g_leave', label: 'Laisser' }] };
  }
  const pick = gateLock(s, g) ? [{ k: 'g_pick', label: bumpLocked.has(s, s.playerIdx) ? 'Crocheter la serrure de la poterne' : 'Crocheter (il faut un crochet)', off: !bumpLocked.has(s, s.playerIdx) }] : []; // locks.js
  if (k < 0) return { text: g.cells.length <= 2 ? 'La poterne est barrée de l\'intérieur. Personne ne veille ici.' : nt ? 'Personne ne répond derrière la herse.' : 'Le portail est fermé, la barre mise de l\'intérieur. Personne ne répond.', menu: [...pick, { k: 'g_bang', label: 'Cogner plus fort' }, { k: 'g_leave', label: nt ? 'Attendre l\'aube' : 'Partir' }] };
  if (sleepy) return { text: 'On entend ronfler derrière la herse.', menu: [...pick, { k: 'g_bang', label: 'Cogner plus fort' }, { k: 'g_leave', label: 'Laisser dormir' }] };
  const L = soc(s).law[g.town], wanted = !!(L && (L[0] >= 2 || L[3] >= s.day)) && recognize(s, k, g.town), st = standing(s, g.town), w = wardOf(s, g.town);
  const head = nt ? `« Qui va là ? ${name} dort, les portes sont closes jusqu'à l'aube. »` : '« Halte ! »';
  if (wanted) return { text: head + ' « Toi ? On te cherche ici. Passe au large, ou je sonne. »', menu: [{ k: 'g_bribe', label: `Glisser ${TOLL.bribe * 3} c sous la herse`, off: p.copper < TOLL.bribe * 3 }, { k: 'g_leave', label: 'Partir' }] };
  const lvl = nt ? 0 : filterOf(s, g.town), liked = st === 'liked' || st === 'honored';
  if (!nt && (lvl >= 3 || admitOf(s, g.town, s.playerIdx, lvl, k) === 2) && !liked) return { text: `« ${name} est bouclée : des brigands rôdent. Ordre du capitaine, personne n'entre qui n'est pas d'ici. »`, menu: [{ k: 'g_bribe', label: `Glisser ${TOLL.bribe * 3} c sous le portail`, off: p.copper < TOLL.bribe * 3 }, { k: 'g_leave', label: 'Partir' }] };
  const fang = scaryBeast.by(s, p.gridX, p.gridY) >= 0, toll = liked ? 0 : (nt ? (st === 'hated' ? TOLL.hated : TOLL[w.kind] || 2) : FEE[lvl]) + (fang ? FANG.toll : 0); // une bête à crocs se paie
  const text = fang && !liked ? `${head} « Et tiens cette bête au pied : elle paie comme toi. »` : nt ? head : `« Halte ! Des brigands rôdent par ici, on ne laisse pas entrer n'importe qui. Qui es-tu, et que viens-tu faire à ${name} ? »`;
  const menu = [{ k: 'g_pay', label: toll ? (nt ? `Payer le passage de nuit (${toll} c)` : `Se présenter et payer l'entrée (${toll} c)`) : 'Se faire reconnaître', off: p.copper < toll }];
  if (toll) menu.push({ k: 'g_bribe', label: `Insister (${TOLL.bribe} c)`, off: p.copper < TOLL.bribe });
  menu.push({ k: 'g_leave', label: nt ? 'Attendre l\'aube' : 'Partir' });
  return { text, menu, toll, filter: FILTER_FR[lvl] };
}

// Choix du héros à la porte -> { ok, text }.
export function gateChoose(s, g, k) {
  const m = gateMenu(s, g), kp = keeperOf(s, g), p = getNpc(s, s.playerIdx, H), nt = nightClosed(s, g.town);
  if (k === 'g_leave') return { ok: false, text: 'Tu t\'éloignes du portail.' };
  if (m.menu.every((o) => o.k !== k)) return { ok: false, text: k === 'g_pick' ? 'Rien à crocheter ici.' : 'Le guetteur ne bouge pas.' };
  if (k === 'g_lift') { open(s, g, s.playerIdx, 'lift'); if (nt) noteMethod(s, g.town, 'night'); return { ok: true, text: 'Tu soulèves la lourde barre ; les battants grincent et s\'ouvrent vers l\'intérieur.' }; }
  if (k === 'g_pick') { // poterne crochetée : elle reste entrouverte jusqu'à l'aube, sans un bruit de treuil
    const r = pickLock(s, s.playerIdx, 'gate', g.id); if (r.picked) gateChoose.ajar(s, g);
    return r;
  }
  if (k === 'g_bang') {
    if (kp >= 0) { const W = wd(s); delete W.doze[kp]; const n = getNpc(s, kp, G); setNpc(s, kp, { bitFlags: n.bitFlags & ~FL.ASLEEP }); s.events.push({ t: 'ward', k: 'woken', idx: kp, p: g.town, tick: s.tick }); return { ok: false, text: '« Hein ? Qui… Qui va là ? » Le guetteur s\'est réveillé en sursaut.' }; }
    return { ok: false, text: 'Tes coups résonnent contre les battants. Rien.' };
  }
  if (kp < 0) return { ok: false, text: 'Personne pour t\'ouvrir.' };
  if (k === 'g_out') { open(s, g, kp); return { ok: true, text: nt ? 'La herse grince et se lève à peine.' : 'Le guetteur ôte la barre ; les battants s\'écartent.' }; }
  const cost = k === 'g_pay' ? m.toll | 0 : k === 'g_bribe' ? (m.menu.some((o) => o.k === 'g_pay') ? TOLL.bribe : TOLL.bribe * 3) : -1;
  if (cost < 0) return { ok: false, text: 'Le guetteur ne bouge pas.' };
  if (p.copper < cost) return { ok: false, text: 'Tu n\'as pas de quoi payer.' };
  if (cost) { setNpc(s, s.playerIdx, { copper: p.copper - cost }); const n = getNpc(s, kp, G); setNpc(s, kp, { copper: n.copper + cost }); }
  open(s, g, kp); if (!nt) clearHero(s, g.town); // le jour, une fois admis, on passe jusqu'au soir
  return { ok: true, text: k === 'g_bribe' ? '« J\'ai rien vu. » Le portail s\'entrouvre juste assez.' : cost ? `Le guetteur empoche ${cost} cuivres et ôte la barre.` : '« Ah, c\'est toi. Entre. »' };
}
gateChoose.lifted = gateMenu.siege = null; // barre levée par le héros ; ce que répond un bourg assiégé (ost_tick.js)
gateChoose.ajar = (s, g) => { if (g) wd(s).open[g.id] = s.tick + OPEN * 2; }; // poterne crochetée (coup de dé ou mini-jeu, pick_job.js)
gateChoose.lift = (s, g) => { if (!g) return; open(s, g, s.playerIdx, 'lift'); if (nightClosed(s, g.town)) noteMethod(s, g.town, 'night'); }; // treuil gagné au mini-jeu : la barre est levée, guetteur revenu ou pas
