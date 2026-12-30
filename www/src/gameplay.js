// www/src/gameplay.js — Boucle d'exploration : détection furtive (posture, nuit, course), embuscades, action contextuelle (Parler/Attaquer/Dépecer/Fouiller).
// Inspirations : furtivité accroupie et œil de détection (Gothic), pause tactique à l'embuscade (Baldur's Gate), fatigue de course (Kenshi).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { zoneGraph } from './zone_graph.js';
import { getCell } from './grid.js';
import { enterCombat, previewAction, execAction, butcherCarcass } from './combat.js';
import { getHeraldRumors } from './life.js';
import { showAnatomyWheel } from './ui_hud.js';
import { findWorldObject, useWorldObject } from './interact.js';
import { findWorldAction, useWorld } from './interact_world.js';
import { findHeftAction, useHeft } from './interact_heft.js'; import { findLog, findTrace, findDown } from './bar_hero.js'; import { findUseAction, useAct } from './obj_use.js'; import { PRIO, tierOf, aimAt, pickTop } from './act_rank.js';
import { findEnvAction, useEnv, fireMenu } from './interact_env.js';
import { findBeastAction, useBeast, isCalm } from './interact_beast.js'; import { butcherYield } from './practice.js';
import { findSignpost, useSignpost } from './signpost.js';
import { findBoard, useBoard } from './boards.js'; import { findMoot, useMoot } from './trial_voice.js';
import { findRoomAction, useRoom } from './room_use.js'; import { findStair } from './stairs.js'; import { findMine, useMine } from './mine_walk.js'; import { findDrain, useDrain } from './drain_walk.js'; import { roomAt, furnAt } from './interiors.js';
import { stepThreats, isThreat, SIGHT as TH_SIGHT, detectionRadius as thRadius } from './threat.js';
import { aggress } from './relations.js';
import { restSpot } from './rest.js'; import { sleepAt } from './camp.js';
import { findCorpse, stripCorpse } from './ground.js'; import { stepPocket } from './pocket.js';
import { findClimbAction, useClimb } from './climb_use.js';
import { findGhostAction, useGhost } from './ghost_talk.js';
import { findWardAction, useWard } from './interact_ward.js'; import { findWellAction, useWell } from './well_use.js';
import { haltNpc, npcPick } from './pick_halt.js'; import { frayNear as frayAct, breakUp } from './amity_fray.js'; import { findShadow, useShadow } from './takedown.js'; import { findBeaten, useBeaten } from './captives.js'; import { heroSees } from './stealth.js';
import { findTrain, startTrain } from './train_hero.js'; import { jobAct, useJob } from './boss_day.js'; // travailler chez son patron (bouton Action à l'ouvrage)

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const LINES = ['Halte, étranger. On ne traîne pas ici après la brune.', 'Tu cherches du travail ? Le bailli paie mal, mais il paie.',
  'Garde ta lame au fourreau et on restera amis.', 'Les loups descendent quand la neige arrive. Méfie-toi.',
  'Encore un vagabond… Passe ton chemin.', 'Il paraît qu\'une crypte s\'est ouverte au nord. Moi, j\'irai pas.',
  'Du pain contre du cuivre, c\'est tout ce que j\'ai.', 'La milice a pendu deux voleurs hier. Que ça te serve de leçon.'];

export const SIGHT = TH_SIGHT; // rayon de détection (cases) : debout / accroupi / couché
export function detectionRadius(s, posture = 0, sprint = false) { return thRadius(s, posture, sprint); } // posture, nuit -1, course +2

// Jauge d'alerte 0..1 (œil). Délègue à threat.js : la menace s'annonce (« ? », « ! », cri), approche, puis engage au contact.
// Retourne { alert, combat, by, ev } ; combat = true quand l'ennemi annoncé vient d'engager.
export function stepAwareness(s, st, dt, sprint = false) {
  if (s.grid && s.playerIdx >= 0) zoneGraph.stamp(s, s.playerIdx); // zone, sous-zone et île (s.pvp : celle d'au-delà du Grand Pont) = position du héros, rien d'autre : ni ticket, ni drapeau posé ailleurs
  return stepThreats(s, st, dt, sprint);
}

// Cible du bouton du contexte : toutes les actions à portée, rangées par act_rank (PRIO : menace, porte, PNJ, fouille, se servir, bêtes,
// pousser/soulever, monde ; à rang égal, la visée aimAt). look facultatif = { id, x, y, fx, fy, prev } : corps du héros en cases (là où
// on le voit), son regard, la cible déjà montrée (input_move) ; sans lui, la plus proche de sa case.
export function findInteraction(s, look) {
  if (s.combat || s.playerIdx < 0) return null;
  const p = getNpc(s, s.playerIdx, P); aimAt.look = look || null;
  try { return pickAct(s, p, look && look.prev); } finally { aimAt.look = null; }
}
findInteraction.guest = /^(attack|butcher|talk|beast|search|door|chest|pickup|grave|store|env|well|use|heft|world|room|ward|mine|drain|rest|nap)$/; // ce qu'un invité peut faire : tout ce qui passe par les règles des habitants
findInteraction.all = (s, me) => { // tout ce que l'être me a sous la main, sans rien faire : l'hôte y retrouve le geste demandé par son invité
  const was = s.playerIdx; s.playerIdx = me; pickAct.all = true; try { return s.combat ? [] : pickAct(s, getNpc(s, me, P)); } finally { s.playerIdx = was; pickAct.all = false; }
};

function pickAct(s, p, prev) {
  const net = !!s.net || pickAct.all, ca = net ? null : findClimbAction(s, p), ua = findUseAction(s, p);
  if (ua && ua.sub === 'up') return pickAct.all ? [ua] : ua; if (ca && tierOf(ca) === PRIO.body) return ca; // assis : se lever ; en l'air : descendre, lâcher prise (climb_use.js)
  const L = [ca, ua];
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY));
    if (d > 1 || !heroSees(s, i)) continue; // celui qu'on ne voit pas (caché, pas repéré) : rien à lui faire (stealth.js)
    const f = n.bitFlags;
    const r = f & FL.CARCASS ? 1 : !(f & FL.ALIVE) ? 9 : isThreat(n, s, i) ? 0 : f & FL.CIVIL || (s.ext[i] && (s.ext[i].follow || s.ext[i].peer) && !(f & FL.BEAST)) || (net && f & FL.PLAYER) || ((f & (FL.HOSTILE | FL.BEAST | FL.ASLEEP)) === FL.HOSTILE && isCalm(s, i)) ? 2 : 9; // un brigand calmé (péage payé, frère de bande) se laisse aborder (band_talk.js)
    if (r === 9) continue; // mort, bête paisible : pas une cible (une dépouille se fouille : ground.findCorpse)
    L.push({ kind: ['attack', 'butcher', 'talk'][r], idx: i, label: ['Attaquer', 'Dépecer', f & FL.ASLEEP ? 'Réveiller' : 'Parler'][r], dist: d, aim: aimAt(p, n.gridX, n.gridY) });
  }
  const b = findBeastAction(s, p); // bête sauvage : Attaquer d'abord, Amadouer ensuite (interact_beast.js) ; menaçante, elle passe au rang de l'attaque
  if (b) { if (isThreat(getNpc(s, b.idx, N), s, b.idx)) { b.tier = PRIO.attack; for (let k = L.length - 1; k >= 2; k--) if (L[k].idx === b.idx) L.splice(k, 1); } L.push(b); }
  L.push(findWorldAction(s, p), haltNpc.find(s, p), findBeaten(s, p), frayAct(s, p), findHeftAction(s, p), findLog(s, p), findDown(s, p), findTrace(s, p), findWardAction(s, p), findRoomAction(s, p), findStair(s, p), findMine(s, p), findDrain(s, p), findGhostAction(s, p), findBoard(s, p), findMoot(s, p), findCorpse(s, p),
    restSpot(s, p), findSignpost(s, p), findWellAction(s, p), findEnvAction(s, p), findGhostAction.ruin(s, p), jobAct(s, p), findTrain(s, p), ...findWorldObject.all(s, p)); // maison en feu, voleur, objet empoigné ou à bouger, rempart, porte et meubles, spectre, panneaux, dépouille, sommeil, ressource, ruine, coffre / porte / feu / tombe / tas au sol
  const hr = roomAt(p.gridX, p.gridY); if (hr && hr.lv) for (let k = 0; k < L.length; k++) { const t = L[k], q = !t || t.kind === 'room' ? null : t.idx !== undefined && t.idx >= 0 ? getNpc(s, t.idx, N) : t; if (q && Number.isFinite(q.gridX ?? q.x) && (!roomAt.on(hr, q.gridX ?? q.x, q.gridY ?? q.y) || furnAt.cut.line(p.gridX, p.gridY, q.gridX ?? q.x, q.gridY ?? q.y))) L[k] = null; } // d'un étage ou d'une cave, ni rien ni personne de la rue ou de derrière une cloison
  for (const it of L) if (it && !Number.isFinite(it.aim)) it.aim = Number.isFinite(it.x) ? aimAt(p, it.x, it.y) : it.dist;
  if (net) for (let k = 0; k < L.length; k++) if (L[k] && (L[k].sub === 'steed' || findStair.is(L[k]) || !findInteraction.guest.test(L[k].kind))) L[k] = null;
  if (pickAct.all) return L.filter(Boolean); let top = pickTop(L, prev); if (!top) return null;
  if (!net && (top.kind === 'attack' || top.kind === 'talk')) { const sh = findShadow(s, top.idx); if (sh) return sh; } // tout contre quelqu'un qui ne t'a pas vu, caché : assommer, égorger (takedown.js)
  if (top.kind === 'attack' && npcPick.of(s, top.idx)) top = haltNpc.find(s, p) || top; // le voleur à sa serrure : l'interpeller (pick_halt.js)
  if (top.kind === 'rest' && !top.menu) { top.menu = fireMenu(s, s.playerIdx, top); if (top.menu.length > 1) top.label += ' …'; } // feu : dormir, se réchauffer, cuisiner, ramasser
  return top;
}

const lootText = (o) => useWorldObject.lootText(o);

const safeRumor = (s) => { try { return getHeraldRumors(s, 1)[0]; } catch (e) { return null; } };

// Exécute l'action ; retourne le texte à afficher (toast) ou '' si une roue s'ouvre.
export function interact(s, hud, it, me = s.playerIdx) { // me : l'invité d'une île ouverte agit par les mêmes fonctions, comme un habitant (online_host.js)
  if (!it) return '';
  if (it.kind === 'attack') {
    const t = it.idx; aggress(s, t);
    if (!s.combat) enterCombat(s, s.playerIdx);
    showAnatomyWheel(hud, [0, 1, 2, 3, 4, 5].map((part) => previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: t, part })),
      (part) => (!s.combat || s.combat.slots[s.combat.turn] === s.playerIdx) && execAction(s, s.playerIdx, { kind: 'attack', targetIdx: t, part }));
    return '';
  }
  if (it.kind === 'beaten') return useBeaten(s, it, it.opt || 'bind').text; // assommé, à terre (captives.js)
  if (it.kind === 'shadow') return useShadow(s, it, it.opt || 'ko').text; // coup silencieux (takedown.js)
  if (it.kind === 'halt') return haltNpc.say(haltNpc(s, s.playerIdx, it.idx)); // « Hé, toi ! » : il lâche la serrure et file, ou se bat (pick_halt.js)
  if (it.kind === 'fray') return breakUp(s, it).text; // s'interposer dans une rixe entre gens de deux bourgs (amity_fray.js)
  if (it.kind === 'job') return useJob(s).text; // travailler à l'ouvrage du patron, ou poser ses outils (boss_day.js)
  if (it.kind === 'train') return startTrain(s, it.id).text; // s'exercer au mannequin, à la cible (train_hero.js)
  if (it.kind === 'climb') return useClimb(s, it).text; // grimper, descendre, lâcher prise, s'envoler, se poser (climb_use.js)
  if (it.kind === 'nap') return sleepAt(s, me, null, it.opt === 'doze' ? 60 : undefined).text; // à la belle étoile (rest.js)
  if (it.kind === 'rest') return useEnv(s, me, it, it.opt || 'rest').text; // feu : dormir, sauvegarder, cuisiner, ramasser (camp.js)
  if (/^(door|chest|pickup|grave|store|site|way)$/.test(it.kind)) return useWorldObject(s, me, it).text; // store : réserve de bois ; site : chantier public ; way : chemin en chantier
  if (it.kind === 'search') { const pile = stripCorpse(s, it.idx, it.name || 'Dépouille'); return pile ? useWorldObject(s, me, { kind: 'pickup', x: pile.x, y: pile.y }).text : 'Il ne porte plus rien.'; } // ses biens passent au sol, on se sert
  if (it.kind === 'ward') return useWard(s, me, it, it.opt).text; // rempart, tour, herse (interact_ward.js)
  if (it.kind === 'room') return useRoom(s, me, it, it.opt).text;
  if (it.kind === 'mine') return useMine(s, me, it).text; // entrer dans une mine, en sortir, changer d'étage (mine_walk.js)
  if (it.kind === 'drain') return useDrain(s, me, it).text; // descendre à l'égout, en remonter (drain_walk.js)
  if (it.kind === 'sign') return useSignpost(s, it, it.opt).text; // panneau : destination -> objectif (signpost.js)
  if (it.kind === 'moot') return useMoot(s, it, it.opt).text; // parler sur la place : procès, assemblée (trial_voice.js)
  if (it.kind === 'board') return useBoard(s, it, it.opt).text; // panneau d'affichage : primes, avis de recherche, nouvelles (boards.js)
  if (it.kind === 'env') return useEnv(s, me, it, it.opt).text;
  if (it.kind === 'well') return useWell(s, me, it, it.opt).text; // boire, remplir la gourde, se laver, abreuver (well_use.js)
  if (it.kind === 'use') return useAct(s, me, it, it.opt).text; // s'asseoir, dormir, regarder dedans, prendre (obj_use.js)
  if (it.kind === 'heft') return useHeft(s, me, it, it.opt).text; // pousser, tirer, lâcher un objet (interact_heft.js)
  if (it.kind === 'ghost') return useGhost(s, me, it, it.opt).text; // écouter, prier, enterrer, prix du sang, ruines (ghost_talk.js)
  if (it.kind === 'world') return useWorld(s, me, it, it.opt).text; // seau, épave, attelage, traces, maison vide
  if (it.kind === 'beast' && (it.opt || (it.menu && it.menu[0].k)) === 'attack') return interact(s, hud, { kind: 'attack', idx: it.idx }, me); // Attaquer, premier geste face à une bête sauvage
  if (it.kind === 'beast') return useBeast(s, me, it, it.opt).text;
  if (it.kind === 'butcher' && !useEnv.grip(s, me, 'skin')) return 'Il te faut un couteau en main pour dépecer.'; // pris au sac s'il y est (tool_hand.js)
  if (it.kind === 'butcher') { const r = butcherCarcass(s, me, it.idx); if (r.ok) butcherYield(s, me, it.idx, r.loot); return r.ok ? 'Butin : ' + lootText(r.loot) + stepPocket.tip(s, me) : 'Rien à prélever.'; }
  const h = hash2D(it.idx, s.day, s.seed), rum = (h & 1) ? safeRumor(s) : null;
  return '« ' + (rum || LINES[(h >>> 1) % LINES.length]) + ' »';
}
