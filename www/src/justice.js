// www/src/justice.js — La loi du bourg s'applique au héros comme à n'importe qui (pur, headless). La prime sur sa tête (vol, rixe,
// marché noir, coups portés à un habitant) n'était qu'une icône : désormais le garde qui le croise l'interpelle. Trois issues : payer
// l'amende ; se rendre (le cachot : les jours passent pour de bon, le monde continue, on en sort amaigri et la bourse allégée) ;
// résister, l'arme à la main, et la garde du bourg s'en souvient. Tourner les talons alourdit la prime.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { provoke } from './relations.js';
import { passTime, party } from './rest.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
// portée du garde (cases) ; cuivres d'amende par point de prime ; prime purgée par jour de cachot ; jours max ; pas de simu entre deux interpellations ; prime ajoutée à qui se dérobe
export const JUSTICE = Object.freeze({ see: 4, fine: 3, perDay: 15, maxDays: 4, cool: 900, dodge: 5, wait: 300 });

export const fineOf = (n) => Math.max(0, n.bountyOrDebt | 0) * JUSTICE.fine;
export const jailDays = (n) => Math.max(1, Math.min(JUSTICE.maxDays, Math.ceil(Math.max(0, n.bountyOrDebt | 0) / JUSTICE.perDay)));

// Un garde éveillé, libre de ses gestes, à portée du héros : son index, ou -1.
export function guardNear(s) {
  const p = getNpc(s, s.playerIdx, N);
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, O), f = n.bitFlags;
    if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.ASLEEP | FL.COMBAT | FL.HOSTILE | FL.FLEE) || n.faction !== 1 || (s.ext[i] && s.ext[i].follow)) continue;
    if (Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) <= JUSTICE.see && npcRole(n, s.ext[i]) === 'guard') return i;
  }
  return -1;
}

// À chaque pas de simu (coût nul sans prime) : un garde reconnaît le héros recherché -> s.arrest + événement 'arrest'. Retourne le garde ou -1.
export function stepJustice(s) {
  if (s.arrest) { if (s.combat) s.arrest = null; else if (s.tick - s.arrest.at > JUSTICE.wait) s.events.push({ t: 'arrest_end', text: answerArrest(s, 'dodge').text, tick: s.tick }); return -1; } // sans réponse : il s'est dérobé
  if (s.playerIdx < 0 || s.combat || s.tick % 10 || s.tick < (s.lawT | 0) || s.tick < (s.graceT | 0)) return -1;
  const p = getNpc(s, s.playerIdx, N);
  if (!(p.bitFlags & FL.ALIVE) || p.bitFlags & (FL.ASLEEP | FL.PRISON) || p.bountyOrDebt <= 0) return -1;
  const g = guardNear(s); if (g < 0) return -1;
  s.arrest = { by: g, fine: fineOf(p), days: jailDays(p), at: s.tick };
  s.events.push({ t: 'arrest', idx: g, fine: s.arrest.fine, days: s.arrest.days, can: p.copper >= s.arrest.fine, tick: s.tick });
  return g;
}

// Le héros répond au garde : 'pay' | 'jail' | 'resist' | 'dodge' (tourner les talons). Retourne { ok, text, days? }.
export function answerArrest(s, how) {
  const a = s.arrest, idx = s.playerIdx; if (!a) return { ok: false, text: '' };
  const p = getNpc(s, idx, N);
  s.arrest = null; s.lawT = s.tick + JUSTICE.cool;
  if (how === 'pay') {
    if (p.copper < a.fine) { s.arrest = a; s.lawT = 0; return { ok: false, text: 'Tu n\'as pas de quoi payer.' }; }
    setNpc(s, idx, { copper: p.copper - a.fine, bountyOrDebt: 0 });
    return { ok: true, text: `Tu paies ${a.fine} cuivres. « File, et qu'on ne t'y reprenne pas. »` };
  }
  if (how === 'jail') return serve(s, idx, a);
  if (how === 'resist') { provoke(s, a.by, true); return { ok: true, text: '« Aux armes ! » La garde tire l\'épée.' }; }
  setNpc(s, idx, { bountyOrDebt: p.bountyOrDebt + JUSTICE.dodge });
  return { ok: true, text: 'Tu tournes les talons. La garde notera ton visage.' };
}

// Le cachot : les jours passent d'un bloc, pour tout le monde. Gruau et eau croupie : on ne meurt ni de faim ni de soif, on en sort
// amaigri, sale, la moitié de la bourse saisie. L'escouade, dehors, vit sur ses sacs (body.js) : elle attend… ou elle se lasse.
function serve(s, idx, a) {
  const p = getNpc(s, idx, N), seized = Math.min(p.copper, Math.ceil(p.copper / 2));
  setNpc(s, idx, { bitFlags: p.bitFlags | FL.PRISON, copper: p.copper - seized, posture: 0 });
  let alive = true;
  for (let q = 0; q < a.days * 4 && alive; q++) { // par quarts de jour : la gamelle du geôlier passe avant que la soif ne morde
    passTime(s, 360, { asleep: q % 2 ? party(s) : [] });
    const n = getNpc(s, idx, N); alive = !!(n.bitFlags & FL.ALIVE);
    if (alive) setNpc(s, idx, { hunger: Math.min(n.hunger, 120), thirst: Math.min(n.thirst, 80), fatigue: Math.min(n.fatigue, 90), cold: Math.min(n.cold, 110) });
  }
  const n = getNpc(s, idx, N);
  setNpc(s, idx, { bitFlags: n.bitFlags & ~FL.PRISON, bountyOrDebt: 0, moral: Math.max(0, n.moral - 30) });
  s.graceT = s.tick + 30;
  s.events.push({ t: 'jailed', idx, days: a.days, seized, tick: s.tick });
  return { ok: alive, days: a.days, text: `${a.days} jour${a.days > 1 ? 's' : ''} de cachot. On te rend à la rue` + (seized ? `, ${seized} cuivres en moins.` : '.') };
}
