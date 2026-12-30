// www/src/rest.js — Le temps qui passe d'un bloc et le sommeil là où l'on se trouve (pur, headless, aucun aléa hors hachage de la graine).
// passTime : l'horloge avance heure par heure et la loi du corps (body.js, needs.js, life.js) s'applique à tout le monde, dormeurs compris :
// on se réveille reposé mais le ventre creux, et l'hiver, sans feu ni toit, c'est le froid qui réveille. Sert au feu de camp, au lit,
// à la belle étoile (couché -> « Dormir »), à l'évanouissement (épuisé ou ivre mort : on tombe sur place) et au cachot.
// Fermer le jeu endort le héros et les siens sur place (dozeOff) ; à la reprise ils se relèvent avec 3 secondes de grâce (wakeUp).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { stepClockAndWeather, stepAmbientLife } from './life.js';
import { stepNeeds } from './needs.js';
import { BODY, stepBody, shelterOf, exposure, warmthOf } from './body.js';
import { townCell } from './settlement.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const REST = Object.freeze({ grace: 30, doze: 60, faint: 180, sit: 14 }); // grâce au réveil : 30 pas de simu = 3 s ; somme ; évanouissement (min)

// Le héros et ceux qui le suivent (recrues, bêtes apprivoisées), vivants.
export function party(s) {
  const out = [];
  if (s.playerIdx < 0) return out;
  if (getNpc(s, s.playerIdx, N).bitFlags & FL.ALIVE) out.push(s.playerIdx);
  for (let i = 0; i < s.ext.length; i++) { const e = s.ext[i]; if (e && (e.follow || e.tamed) && i !== s.playerIdx && i < s.npcCount && getNpc(s, i, N).bitFlags & FL.ALIVE) out.push(i); }
  return out;
}

function flag(s, list, on) {
  for (const i of list) { const f = getNpc(s, i, N).bitFlags; if (f & FL.ALIVE) setNpc(s, i, { bitFlags: on ? f | FL.ASLEEP : f & ~FL.ASLEEP }); }
}

// Ce qui tire le héros du sommeil : '' (rien), 'dead', 'cold', 'thirst', 'hunger', 'pain'.
export function wakeCause(s) {
  const n = getNpc(s, s.playerIdx, N);
  if (!(n.bitFlags & FL.ALIVE)) return 'dead';
  if (n.cold > BODY.bad + 20) return 'cold';
  if (n.thirst >= BODY.harm) return 'thirst';
  if (n.hunger >= BODY.harm) return 'hunger';
  return n.hp < n.maxHp * 0.2 && n.injuryFlags & 32 ? 'pain' : '';
}

// Fait passer `mins` minutes d'un bloc. o.asleep : dormeurs (drapeau ASLEEP le temps du bloc) ; o.wake(s) -> cause qui interrompt.
// Retourne { mins (réellement passées), woke (cause ou '') }. Chaque aube franchie émet 'day' (main.newDay).
export function passTime(s, mins, o = {}) {
  if (s.net) return { mins: 0, woke: '' }; // chez un ami, l'heure est la sienne
  const who = o.asleep || [], t0 = s.day * 1440 + s.minute;
  s.bunk = who; flag(s, who, true);
  let left = Math.max(0, mins | 0), woke = '';
  while (left > 0 && !woke) {
    const k = Math.min(left, 60 - (s.minute % 60)); left -= k;
    if (stepClockAndWeather(s, k)) s.events.push({ t: 'day', day: s.day, tick: s.tick });
    stepAmbientLife(s, k);
    if (s.minute % 60 === 0) { stepNeeds(s); stepBody(s); }
    if (o.wake) woke = o.wake(s) || '';
  }
  s.bunk = null; flag(s, who, false); s.sub = 0;
  const dm = s.day * 1440 + s.minute - t0; if (passTime.more) passTime.more(s, dm); // les feux brûlent, les flaques sèchent pendant ce temps (sim_core)
  return { mins: dm, woke };
}

// Dort (héros et les siens) : { mins, woke, state } — state : 'rested' | 'weary' | 'cold' | 'thirst' | 'hunger' | 'pain' | 'alert' | 'dead'.
// Un compagnon veille pendant ce temps (s.handlers.ward : mate_watch.js, branché par sim_core) : il ne dort pas avec les autres,
// se fait relever, et réveille tout le monde si un hostile approche ('alert'). soft : dans un vrai lit, la part de vie qu'une nuit de 8 h
// rend au héros en plus de la loi du corps (0 : par terre, sur un banc).
export function sleepFor(s, mins, soft = 0) {
  const W = s.handlers && s.handlers.ward, who = party(s);
  const r = passTime(s, mins, { asleep: W ? W.who(s, who) : who, wake: W ? (st) => wakeCause(st) || W.wake(st) : wakeCause }), n = getNpc(s, s.playerIdx, N);
  if (W) W.done(s, r);
  if (soft && r.woke !== 'dead') setNpc(s, s.playerIdx, { hp: Math.min(n.maxHp, n.hp + Math.ceil(n.maxHp * soft * Math.min(1, r.mins / 480))) });
  r.state = r.woke || (n.fatigue > 60 ? 'weary' : 'rested');
  s.events.push({ t: 'sleep', idx: s.playerIdx, mins: r.mins, tick: s.tick });
  return r;
}
const WOKE = { rested: 'reposé', weary: 'encore las', alert: 'secoué par celui qui veillait : on a de la visite', cold: 'transi : le froid t\'a tiré du sommeil', thirst: 'la gorge en feu', hunger: 'le ventre tordu par la faim', pain: 'réveillé par la douleur', dead: '' };
sleepFor.text = (r, hhmm) => (r.state === 'dead' ? 'Tu ne te réveilles pas.' : `Tu te réveilles à ${hhmm}, ${WOKE[r.state]}.`);

// Couché sans rien d'autre à faire : on peut dormir là, à la belle étoile (ou sous le toit, ou près du feu où l'on se trouve).
export function restSpot(s, p) {
  if (s.combat || p.posture !== 2 || !(p.bitFlags & FL.ALIVE)) return null;
  const sh = shelterOf(s, p.gridX, p.gridY), raw = exposure(s) - warmthOf(p, s.ext[s.playerIdx]), night = s.minute >= 18 * 60 || s.minute < 6 * 60;
  const text = sh === 2 ? 'Près du feu : la nuit sera douce.' : sh ? 'Sous un toit, à l\'abri du vent.' : raw > 6 ? 'À la belle étoile. Sans feu ni toit, le froid te réveillera.' : raw > 0 ? 'À la belle étoile. La nuit sera fraîche.' : 'À la belle étoile. L\'air est doux.';
  return { kind: 'nap', label: 'Dormir', name: sh === 2 ? 'Bivouac' : sh ? 'Abri' : 'Belle étoile', x: p.gridX, y: p.gridY, dist: 0, text,
    menu: [{ k: 'sleep', label: night ? 'Dormir jusqu\'à l\'aube' : 'Dormir 8 h' }, { k: 'doze', label: 'Somnoler une heure' }] };
}

// Une heure assis au chaud (feu de camp, âtre) : on se réchauffe et l'on souffle, mais seul le sommeil répare vraiment. { mins, woke }.
export function warmUp(s, idx = s.playerIdx) {
  const was = getNpc(s, idx, N).posture; setNpc(s, idx, { posture: 2 });
  const r = passTime(s, REST.doze, { wake: (st) => (wakeCause(st) === 'dead' ? 'dead' : '') }), n = getNpc(s, idx, N);
  if (n.bitFlags & FL.ALIVE) setNpc(s, idx, { posture: was, cold: 0, fatigue: Math.max(0, n.fatigue - REST.sit) });
  return r;
}

// Épuisé ou ivre mort : on s'écroule sur place, trois heures. En ville, la nuit, on se réveille parfois les poches vides.
export function collapse(s, idx, why = 'collapse') {
  if (s.combat || idx !== s.playerIdx) return null;
  const p = getNpc(s, idx, N), x = p.gridX, y = p.gridY, r = passTime(s, REST.faint, { asleep: party(s), wake: (st) => (wakeCause(st) === 'dead' ? 'dead' : '') });
  const n = getNpc(s, idx, N), night = s.minute >= 20 * 60 || s.minute < 7 * 60;
  let robbed = 0;
  if (r.woke !== 'dead' && townCell(x, y) && n.copper > 0 && (night || why === 'passout') && (hash2D(x + s.day, y, s.seed ^ 0x9a1) >>> 0) % 2 === 0) {
    robbed = Math.min(n.copper, 5 + Math.floor(n.copper / 3)); setNpc(s, idx, { copper: n.copper - robbed });
  }
  s.events.push({ t: 'body', idx, k: 'woke', why, robbed, mins: r.mins, tick: s.tick });
  return { mins: r.mins, robbed, why };
}

// Heure pleine : la loi du corps pour tous, puis le héros qui tombe s'il est à bout (fatigue ou vin). À brancher comme stepNeeds.clock.
export function stepVitals(s, clk) {
  if (!clk || s.minute % 60) return 0;
  const k = stepBody(s);
  if (s.playerIdx >= 0 && !s.combat) {
    const n = getNpc(s, s.playerIdx, N);
    if (n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.ASLEEP) && (n.intox >= BODY.wasted || n.fatigue >= BODY.collapse)) collapse(s, s.playerIdx, n.intox >= BODY.wasted ? 'passout' : 'collapse');
  }
  return k;
}

// Le jeu se ferme : le héros et son groupe s'endorment là où ils sont (rien ne bouge tant que le jeu est fermé).
export function dozeOff(s) {
  if (!s || s.playerIdx < 0 || s.combat || s.settings.nap || !(getNpc(s, s.playerIdx, N).bitFlags & FL.ALIVE)) return false; // mort : les siens veillent, personne ne se couche
  const who = party(s); if (!who.length) return false;
  flag(s, who, true); s.settings.nap = 1;
  return true;
}

// Reprise (retour dans l'appli ou partie rechargée) : tout le monde se relève, 3 secondes sans qu'aucune menace n'engage (s.graceT, lu par
// threat.js). Nettoie aussi ce qu'une fermeture en plein combat laisse dans la sauvegarde (drapeaux COMBAT sans combat). Retourne true si l'on dormait.
export function wakeUp(s) {
  if (!s || s.playerIdx < 0) return false;
  const was = !!s.settings.nap; delete s.settings.nap;
  if (!s.combat) for (let i = 0; i < s.npcCount; i++) { const f = getNpc(s, i, N).bitFlags; if (f & FL.COMBAT) setNpc(s, i, { bitFlags: f & ~FL.COMBAT }); }
  const z = (s.wt && s.wt.mate && s.wt.mate.nap) || {}; flag(s, party(s).filter((i) => !z[i]), false); // celui que le héros avait envoyé dormir dort encore (mate_bed.js)
  s.graceT = s.tick + REST.grace;
  if (was && getNpc(s, s.playerIdx, N).bitFlags & FL.ALIVE) s.events.push({ t: 'wake', idx: s.playerIdx, grace: REST.grace, tick: s.tick });
  return was;
}
wakeUp.grace = (s) => s.tick < (s.graceT | 0);
