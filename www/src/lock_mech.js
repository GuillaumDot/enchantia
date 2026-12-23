// www/src/lock_mech.js — Quel mécanisme ferme quoi, et ce que la main du crocheteur y peut (pur, 0 DOM/aléa). Une serrure de bas niveau
// (chaumière, maison, petit coffre, poterne de village) est une serrure à goupilles : le jeu simple. Au-delà, le mécanisme est complexe
// et dépend de la chose : serrure à gorges (demeure, forge, caserne, geôle : un ordre caché), coffre à secret (coffres forts ; celui de
// la demeure du roi est le plus dur : gorges puis roue à secret), sceau (tronc du temple, coffres consacrés : une suite de runes, lue
// avec le Cercle), mécanisme lourd (poternes des villes, cités et forts ; treuil d'une herse ou d'un pont-levis, de l'intérieur).
// L'adresse (Traque, ou Cercle pour un sceau), la force de la serrure et le noir règlent la zone, l'usure du crochet et ce qu'on sent :
// la même formule que le coup de dé des voleurs PNJ (locks.pickChance). Le déroulé du jeu est dans lockgame.js.
import { SETTLEMENTS } from './settlement.js';
import { discLevel, D } from './disciplines.js';
import { lightAt, litOf } from './light.js';
import { doorLock, chestLock, gateLock, pickChance, pickLock, GATE_LOCK } from './locks.js';

// hard : 0 = le jeu simple, 1 = mécanisme complexe ; sk : le savoir qui guide la main ; pick : il faut un crochet.
export const MECH = Object.freeze({
  pins: Object.freeze({ fr: 'Serrure à goupilles', hard: 0, sk: D.TRAQUE, pick: 1, how: 'Touche quand la goupille passe dans la zone claire.' }),
  levers: Object.freeze({ fr: 'Serrure à gorges', hard: 1, sk: D.TRAQUE, pick: 1, how: 'Lève chaque gorge et lâche dans sa zone. Une seule accroche à la fois : trouve l\'ordre.' }),
  strong: Object.freeze({ fr: 'Coffre à secret', hard: 1, sk: D.TRAQUE, pick: 1, how: 'Pose les gorges, puis tourne la roue : arrête-toi sur le cran et repars dans l\'autre sens.' }),
  seal: Object.freeze({ fr: 'Sceau', hard: 1, sk: D.CERCLE, pick: 1, how: 'Regarde les runes s\'éclairer, puis touche-les dans le même ordre.' }),
  heavy: Object.freeze({ fr: 'Mécanisme de porte', hard: 1, sk: D.TRAQUE, pick: 1, how: 'Chaque verrou a deux crans : lève et lâche dans la zone, deux fois. À côté, la chaîne claque.' }) });
// simple : dernier niveau du jeu simple ; royal : niveau du coffre du roi ; w0..w1 : demi-zone (part de la course) du pire au meilleur ;
// (réglées pour que le bon geste reste possible au moins 100 ms : chaumière en main novice, pire main sur un mécanisme complexe) ;
// wear : fautes pardonnées avant que le crochet casse ; feel : chance à partir de laquelle on sent la gorge qui accroche et le cran.
export const TUNE = Object.freeze({ simple: 2, royal: 5, w0: 0.07, w1: 0.18, wear: 2, wearMax: 5, feel: 50, tol: 60, show: 420, showMax: 900 });

// Le mécanisme de la chose pour who : null si rien n'est fermé pour lui. what 'door' | 'chest' (id = pièce) | 'gate' (poterne) |
// 'winch' (treuil de la grande porte, id = porte des enceintes). -> { k, what, id, lvl, n, royal, fr, x, y, town }
export function mechOf(s, what, id, who = s.playerIdx) {
  const { r, g, x, y, town } = pickLock.at(what, id); if (!r && !g) return null;
  const t = g ? SETTLEMENTS[g.town] : null, big = what === 'winch' && g.cells.length > 2 && /^(town|city|fort)$/.test((t || {}).kind);
  const lvl = what === 'winch' ? (big ? GATE_LOCK[t.kind] : 0) : what === 'gate' ? gateLock(s, g, who) : what === 'chest' ? chestLock(s, r, who) : doorLock(s, r, false, who);
  if (!lvl) return null;
  const royal = what === 'chest' && chestLock.royal(s, r), hard = lvl > TUNE.simple;
  const k = what === 'winch' ? 'heavy' : !hard ? 'pins' : what === 'gate' ? 'heavy' : what === 'door' ? 'levers' : /^(temple|chapel)$/.test(r.type) ? 'seal' : 'strong';
  const n = k === 'pins' ? lvl + 1 : k === 'levers' ? Math.min(6, lvl) : k === 'strong' ? (royal ? 4 : 3) : k === 'seal' ? (lvl >= 5 ? 8 : 6) : lvl >= 5 ? 4 : 3;
  const fr = what === 'winch' ? 'Treuil de la herse' : royal ? 'Coffre à secret du roi' : k === 'seal' ? 'Sceau du temple' : what === 'gate' && k === 'heavy' ? 'Serrure de la poterne' : MECH[k].fr;
  return { k, what, id, lvl, n, royal, fr, x, y, town };
}

// Ce que la main de i peut sur le mécanisme m : { pct, w, wear, feel, dark, show, tol }. pct = la chance du coup de dé (locks.js) ;
// w : demi-largeur de la zone ; wear : fautes avant la casse ; feel : il sent la gorge qui accroche ; dark : à tâtons, mécanisme caché ;
// show : ms d'éclat de chaque rune ; tol : crans de tolérance de la roue à secret.
export function tuneOf(s, i, m) {
  const d = MECH[m.k].sk, sk = d === D.CERCLE ? Math.max(discLevel(s, i, D.CERCLE), discLevel(s, i, D.TRAQUE) >> 1) : discLevel(s, i, d);
  const pct = pickChance(s, i, m.lvl, m.x, m.y, sk), dark = lightAt(s, m.x, m.y) < 0.12 && !litOf(s, i), u = Math.max(0, Math.min(1, (pct - 6) / 89));
  return { pct, w: TUNE.w0 + (TUNE.w1 - TUNE.w0) * u, wear: Math.min(TUNE.wearMax, TUNE.wear + (sk >> 3)), feel: pct >= TUNE.feel, dark, sk,
    show: Math.max(TUNE.show, Math.min(TUNE.showMax, TUNE.show + sk * 30 - m.lvl * 40)), tol: pct >= TUNE.tol ? 1 : 0 };
}
tuneOf.skill = (m) => MECH[m.k].sk; // la discipline qui progresse quand le mécanisme cède
