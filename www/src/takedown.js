// www/src/takedown.js — Le coup silencieux (pur, 0 DOM/Three/aléa) : assommer ou égorger quelqu'un qui ne t'a pas vu venir. Même geste
// pour le héros et pour l'assassin (assassins.js) : il faut être tout contre lui, caché (accroupi, couché, à pas de loup) et qu'il ne te
// remarque pas (endormi, ou son œil plus faible que ta discrétion : perceive.noticed) ; il faut une lame pour égorger. Ceux qui voient
// le geste malgré tout (stealth.eyesOn : la même comparaison des forces) en témoignent ; pour le héros, la mort passe par society
// (événement death -> commit : témoins filtrés de même), pour un PNJ ils crient « À l'assassin ! ». Rien n'est sauvegardé ici.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc, setNpc } from './state.js';
import { hiding, noticed } from './perceive.js';
import { eyesOn, wary } from './stealth.js';
import { knockOut, koNow } from './afflict.js';
import { gainXp, D } from './disciplines.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {}, E0 = {};
export const TAKE = Object.freeze({ xp: 6, cry: 450 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const EDGE = /^(dagger|knife|seax|shortsword|sword|sabre|falchion|longsword|rapier|greatsword|axe|greataxe|spear)$/; // ce qui tranche ou perce
export const blade = (s, a) => { const w = WEAPON_MATRIX[((s.ext[a] || E0).gear || E0).weapon]; return !!w && EDGE.test(w.base); };

// Pourquoi a ne peut pas (encore) surprendre d : '' s'il le peut. how : 'ko' (assommer) ou 'kill' (égorger).
export function canTakedown(s, a, d, how = 'ko') {
  if (a === d || d < 0 || d >= s.npcCount || s.combat) return 'busy';
  const n = getNpc(s, d, N), p = getNpc(s, a, A), out = koNow(s, d), z = out || n.bitFlags & FL.ASLEEP; // assommé : on peut l'achever
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST || (out && how !== 'kill')) return 'none';
  if (cheb(n, p) > 1) return 'far';
  if (!out && !hiding(s, a, p)) return 'seen'; // il faut s'approcher baissé ou à pas de loup
  if (!z && noticed(s, d, a)) return 'seen'; // il t'a remarqué : plus de surprise
  if (how === 'kill' && !blade(s, a) && !z) return 'blade'; // endormi ou assommé : à mains nues, l'oreiller suffit
  return '';
}

// Le geste. Retourne { ok, why, seen: [témoins] }.
export function takedown(s, a, d, how = 'ko') {
  const why = canTakedown(s, a, d, how); if (why) return { ok: false, why, seen: [] };
  const seen = eyesOn(s, a, d), n = getNpc(s, d, N), hero = a === s.playerIdx;
  if (how === 'kill') {
    setNpc(s, d, { hp: 0, bitFlags: (n.bitFlags & ~(FL.ALIVE | FL.COMBAT | FL.FLEE | FL.ASLEEP)) | FL.DEAD, actionAnim: 4, stateTimer: 0 });
    if (s.react) delete s.react[d];
    s.events.push({ t: 'takedown', a, d, how, seen: seen.length, tick: s.tick }, { t: 'death', idx: d, by: a, cause: 'murder', wit: seen, tick: s.tick }); // wit : seuls ceux-là savent qui (memo_feed)
  } else { knockOut(s, d, a, 0); const ko = s.events[s.events.length - 1]; if (ko && ko.t === 'ko' && ko.idx === d) ko.wit = seen; s.events.push({ t: 'takedown', a, d, how, seen: seen.length, tick: s.tick }); } // assommé par derrière : il ne sait pas par qui (memo_feed)
  gainXp(s, a, D.TRAQUE, TAKE.xp);
  if (!hero && seen.length) { // un PNJ vu en plein geste : on crie, la garde accourt (npc_react, ward_watch lisent l'alarme)
    for (const w of seen) wary(s, w, a);
    s.events.push({ t: 'alarm', idx: seen[0], by: a, kind: 'murder', tick: s.tick });
    const R = s.react || (s.react = {}); for (const w of seen) if (!R[w]) R[w] = { act: 'shelter', t: s.tick + TAKE.cry };
  }
  return { ok: true, why: '', seen };
}

// Geste proposé au héros tout contre quelqu'un qui ne l'a pas vu (gameplay.findInteraction) : menu Assommer / Égorger / Parler.
export function findShadow(s, i) {
  if (i < 0 || canTakedown(s, s.playerIdx, i, 'ko')) return null;
  const n = getNpc(s, i, N), menu = [{ k: 'ko', label: 'Assommer' }];
  if (blade(s, s.playerIdx)) menu.push({ k: 'kill', label: 'Égorger' }); else if (n.bitFlags & FL.ASLEEP) menu.push({ k: 'kill', label: 'Étouffer' });
  if (n.bitFlags & FL.CIVIL && !(n.bitFlags & FL.ASLEEP)) menu.push({ k: 'talk', label: 'Parler' });
  return { kind: 'shadow', idx: i, label: (n.bitFlags & FL.ASLEEP ? 'Il dort' : 'Il ne t\'a pas vu') + ' …', menu, dist: 1, x: n.gridX, y: n.gridY,
    text: n.bitFlags & FL.ASLEEP ? 'Il dort. Personne ne t\'a vu entrer… pour l\'instant.' : 'Il ne t\'a pas vu. Un geste, et c\'est fini.' };
}
export function useShadow(s, it, opt) {
  const r = takedown(s, s.playerIdx, it.idx, opt === 'kill' ? 'kill' : 'ko');
  if (!r.ok) return { ok: false, text: r.why === 'blade' ? 'Il te faut une lame en main.' : r.why === 'seen' ? 'Il t\'a vu : trop tard pour le surprendre.' : 'Pas maintenant.' };
  const w = r.seen.length ? (r.seen.length > 1 ? ` ${r.seen.length} témoins t'ont vu.` : ' Quelqu\'un t\'a vu.') : ' Personne ne t\'a vu.';
  return { ok: true, text: (opt === 'kill' ? 'Un geste sûr. Il ne se relèvera pas.' : 'Il s\'effondre sans un bruit.') + w };
}
