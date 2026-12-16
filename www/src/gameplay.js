// www/src/gameplay.js — Boucle d'exploration : détection furtive (posture, nuit, course), embuscades, action contextuelle (Parler/Attaquer/Dépecer/Fouiller).
// Inspirations : furtivité accroupie et œil de détection (Gothic), pause tactique à l'embuscade (Baldur's Gate), fatigue de course (Kenshi).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { zoneAt } from './biome.js';
import { getCell } from './grid.js';
import { enterCombat, previewAction, execAction, butcherCarcass } from './combat.js';
import { getHeraldRumors } from './life.js';
import { showAnatomyWheel } from './ui_hud.js';
import { findWorldObject, useWorldObject } from './interact.js';
import { findWorldAction, useWorld } from './interact_world.js';
import { findHeftAction, useHeft } from './interact_heft.js'; import { findUseAction, useAct } from './obj_use.js';
import { findEnvAction, useEnv, fireMenu } from './interact_env.js';
import { findBeastAction, useBeast } from './interact_beast.js'; import { butcherYield } from './practice.js';
import { findSignpost, useSignpost } from './signpost.js';
import { findBoard, useBoard } from './boards.js';
import { findRoomAction, useRoom } from './room_use.js';
import { stepThreats, isThreat, SIGHT as TH_SIGHT, detectionRadius as thRadius } from './threat.js';
import { aggress } from './relations.js';
import { restSpot } from './rest.js'; import { sleepAt } from './camp.js';
import { findCorpse, stripCorpse } from './ground.js';
import { findClimbAction, useClimb } from './climb_use.js';
import { findGhostAction, useGhost } from './ghost_talk.js';
import { findWardAction, useWard } from './interact_ward.js';
import { haltNpc, npcPick } from './pick_halt.js'; import { findShadow, useShadow } from './takedown.js'; import { heroSees } from './stealth.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const LINES = ['Halte, étranger. On ne traîne pas ici après la brune.', 'Tu cherches du travail ? Le bailli paie mal, mais il paie.',
  'Garde ta lame au fourreau et on restera amis.', 'Les loups descendent quand la neige arrive. Méfie-toi.',
  'Encore un vagabond… Passe ton chemin.', 'Il paraît qu\'une crypte s\'est ouverte au nord. Moi, j\'irai pas.',
  'Du pain contre du cuivre, c\'est tout ce que j\'ai.', 'La milice a pendu deux braconniers hier. Que ça te serve de leçon.'];

export const SIGHT = TH_SIGHT; // rayon de détection (cases) : debout / accroupi / couché
export function detectionRadius(s, posture = 0, sprint = false) { return thRadius(s, posture, sprint); } // posture, nuit -1, course +2

// Jauge d'alerte 0..1 (œil). Délègue à threat.js : la menace s'annonce (« ? », « ! », cri), approche, puis engage au contact.
// Retourne { alert, combat, by, ev } ; combat = true quand l'ennemi annoncé vient d'engager.
export function stepAwareness(s, st, dt, sprint = false) {
  const pz = getNpc(s, s.playerIdx, P); // région Z1-Z5 = position (anneaux de biome.js, Z5 = Frontière Maudite) ; s.pvp : île du Pont, zone figée
  if (s.grid && !s.pvp) { const z = zoneAt(s.grid.seed, pz.gridX, pz.gridY, pz.zone); if (z !== pz.zone) setNpc(s, s.playerIdx, { zone: z }); }
  return stepThreats(s, st, dt, sprint);
}

// Cible d'interaction la plus pertinente à portée (case du joueur + 8 voisines).
export function findInteraction(s) {
  if (s.combat || s.playerIdx < 0) return null;
  const p = getNpc(s, s.playerIdx, P), ca = findClimbAction(s, p), aloft = ca && /^(land|down|drop)$/.test(ca.sub), ua = aloft ? null : findUseAction(s, p); // en l'air : la grimpe d'abord (climb_use.js) ; contre une paroi : un objet à servir passe avant
  if (ua && ua.sub === 'up') return ua; if (ca && !ua) return ca;
  let pick = null, rank = 9, pd = 9;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY));
    if (d > 1 || !heroSees(s, i)) continue; // celui qu'on ne voit pas (caché, pas repéré) : rien à lui faire (stealth.js)
    const f = n.bitFlags;
    const r = f & FL.CARCASS ? 1 : !(f & FL.ALIVE) ? 9 : isThreat(n, s, i) ? 0 : f & FL.CIVIL || (s.ext[i] && s.ext[i].follow && !(f & FL.BEAST)) ? 2 : 9;
    if (r === 9) continue; // mort, bête paisible : pas une cible (une dépouille se fouille : ground.findCorpse)
    if (r < rank || (r === rank && d < pd)) { rank = r; pd = d; pick = { kind: ['attack', 'butcher', 'talk'][r], idx: i, label: ['Attaquer', 'Dépecer', f & FL.ASLEEP ? 'Réveiller' : 'Parler'][r], dist: d }; }
  }
  const sh = pick && pick.kind !== 'butcher' ? findShadow(s, pick.idx) : null; if (sh) return sh; // tout contre quelqu'un qui ne t'a pas vu, caché : assommer, égorger (takedown.js)
  const wa = findWorldAction(s, p); if (wa && wa.urgent) return wa; // maison en feu : le seau d'abord (interact_world.js)
  const th = rank > 0 || npcPick.of(s, pick.idx) ? haltNpc.find(s, p) : null; if (th) return th; // un voleur à une serrure, à portée de voix : l'interpeller (pick_halt.js)
  const hd = rank > 0 ? findHeftAction(s, p, true) : null; if (hd) return hd; // un objet en main : le lâcher (interact_heft.js)
  const gw = rank > 0 ? findWardAction(s, p) : null; if (gw && gw.sub !== 'up') return gw; // sur le rempart, herse close : le guet d'abord (interact_ward.js)
  const b = findBeastAction(s, p); // viande pour une bête menaçante : apprivoiser/amadouer passe avant l'attaque
  if (b && b.sub === 'feed' && (rank !== 0 || pick.idx === b.idx)) return b;
  const w = rank > 0 ? findWorldObject(s, p) : null; // menace > objet (coffre, porte, butin, feu) le plus proche > PNJ à parler
  if (w && w.kind === 'rest') { w.menu = fireMenu(s, s.playerIdx, w); if (w.menu.length > 1) w.label += ' …'; }
  if (ua && (!pick || ua.dist < pd) && !(w && w.dist < ua.dist)) return ua; // s'asseoir, regarder dedans, prendre : avant de bouger l'objet ou de grimper (obj_use.js)
  if (w && (!pick || w.dist < pd || (pick.kind === 'talk' && w.dist === pd && w.kind === 'pickup'))) return w;
  const ra = rank > 0 ? findRoomAction(s, p) : null; // porte sur le seuil ; meuble utile, sauf si un habitant éveillé est à portée de voix
  if (ra && (ra.sub === 'door' || !pick || getNpc(s, pick.idx, N).bitFlags & FL.ASLEEP)) return ra;
  const gh = rank > 0 ? findGhostAction(s, p) : null; if (gh && (!pick || gh.dist <= pd)) return gh; // un mort apparu, des restes à enterrer, une dalle à desceller (ghost_talk.js)
  const bd = rank > 0 ? findBoard(s, p) : null; if (bd && (!pick || bd.dist < pd)) return bd; // panneau d'affichage de la place (boards.js)
  if (pick) return pick;
  if (ua) return ua; if (ca) return ca;
  if (gw) return gw; // pied d'une tour : monter au chemin de ronde
  return b || findCorpse(s, p) || restSpot(s, p) || findSignpost(s, p) || findHeftAction(s, p) || wa || findEnvAction(s, p) || findGhostAction.ruin(s, p); // compagnon / cerf à observer > dépouille à fouiller (ground.js) > couché : dormir là (rest.js) > panneau à lire > objet à pousser ou tirer (interact_heft.js) > attelage, glace, feu, maison (interact_world.js) > ressource (arbre, buisson, eau, roche) > ruine (ghost_talk.js)
}

const lootText = (o) => useWorldObject.lootText(o);

const safeRumor = (s) => { try { return getHeraldRumors(s, 1)[0]; } catch (e) { return null; } };

// Exécute l'action ; retourne le texte à afficher (toast) ou '' si une roue s'ouvre.
export function interact(s, hud, it) {
  if (!it) return '';
  if (it.kind === 'attack') {
    const t = it.idx; aggress(s, t);
    if (!s.combat) enterCombat(s, s.playerIdx);
    showAnatomyWheel(hud, [0, 1, 2, 3, 4, 5].map((part) => previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: t, part })),
      (part) => (!s.combat || s.combat.slots[s.combat.turn] === s.playerIdx) && execAction(s, s.playerIdx, { kind: 'attack', targetIdx: t, part }));
    return '';
  }
  if (it.kind === 'shadow') return useShadow(s, it, it.opt || 'ko').text; // coup silencieux (takedown.js)
  if (it.kind === 'halt') return haltNpc.say(haltNpc(s, s.playerIdx, it.idx)); // « Hé, toi ! » : il lâche la serrure et file, ou se bat (pick_halt.js)
  if (it.kind === 'climb') return useClimb(s, it).text; // grimper, descendre, lâcher prise, s'envoler, se poser (climb_use.js)
  if (it.kind === 'nap') return sleepAt(s, s.playerIdx, null, it.opt === 'doze' ? 60 : undefined).text; // à la belle étoile (rest.js)
  if (it.kind === 'rest') return useEnv(s, s.playerIdx, it, it.opt || 'rest').text; // feu : dormir, sauvegarder, cuisiner, ramasser (camp.js)
  if (it.kind === 'door' || it.kind === 'chest' || it.kind === 'pickup' || it.kind === 'rest' || it.kind === 'grave') return useWorldObject(s, s.playerIdx, it).text;
  if (it.kind === 'search') { const pile = stripCorpse(s, it.idx, it.name || 'Dépouille'); return pile ? useWorldObject(s, s.playerIdx, { kind: 'pickup', x: pile.x, y: pile.y }).text : 'Il ne porte plus rien.'; } // ses biens passent au sol, on se sert
  if (it.kind === 'ward') return useWard(s, s.playerIdx, it, it.opt).text; // rempart, tour, herse (interact_ward.js)
  if (it.kind === 'room') return useRoom(s, s.playerIdx, it, it.opt).text;
  if (it.kind === 'sign') return useSignpost(s, it, it.opt).text; // panneau : destination -> objectif (signpost.js)
  if (it.kind === 'board') return useBoard(s, it, it.opt).text; // panneau d'affichage : primes, avis de recherche, nouvelles (boards.js)
  if (it.kind === 'env') return useEnv(s, s.playerIdx, it, it.opt).text;
  if (it.kind === 'use') return useAct(s, s.playerIdx, it, it.opt).text; // s'asseoir, dormir, regarder dedans, prendre (obj_use.js)
  if (it.kind === 'heft') return useHeft(s, s.playerIdx, it, it.opt).text; // pousser, tirer, lâcher un objet (interact_heft.js)
  if (it.kind === 'ghost') return useGhost(s, s.playerIdx, it, it.opt).text; // écouter, prier, enterrer, prix du sang, ruines (ghost_talk.js)
  if (it.kind === 'world') return useWorld(s, s.playerIdx, it, it.opt).text; // seau, épave, attelage, traces, maison vide
  if (it.kind === 'beast' && it.opt === 'attack') return interact(s, hud, { kind: 'attack', idx: it.idx });
  if (it.kind === 'beast') return useBeast(s, s.playerIdx, it, it.opt).text;
  if (it.kind === 'butcher' && !useEnv.grip(s, s.playerIdx, 'skin')) return 'Il te faut un couteau en main pour dépecer.'; // pris au sac s'il y est (tool_hand.js)
  if (it.kind === 'butcher') { const r = butcherCarcass(s, s.playerIdx, it.idx); if (r.ok) butcherYield(s, s.playerIdx, it.idx, r.loot); return r.ok ? 'Butin : ' + lootText(r.loot) : 'Rien à prélever.'; }
  const h = hash2D(it.idx, s.day, s.seed), rum = (h & 1) ? safeRumor(s) : null;
  return '« ' + (rum || LINES[(h >>> 1) % LINES.length]) + ' »';
}
