// www/src/gameplay.js — Boucle d'exploration : détection furtive (posture, nuit, course), embuscades, action contextuelle (Parler/Attaquer/Dépecer/Fouiller).
// Inspirations : furtivité accroupie et œil de détection (Gothic), pause tactique à l'embuscade (Baldur's Gate), fatigue de course (Kenshi).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { enterCombat, previewAction, execAction, butcherCarcass } from './combat.js';
import { inspectSecretSite } from './explore.js';
import { getHeraldRumors } from './life.js';
import { showAnatomyWheel } from './ui_hud.js';
import { findWorldObject, useWorldObject } from './interact.js';
import { stepThreats, isThreat, SIGHT as TH_SIGHT, detectionRadius as thRadius } from './threat.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const LINES = ['Halte, étranger. On ne traîne pas ici après la brune.', 'Tu cherches du travail ? Le bailli paie mal, mais il paie.',
  'Garde ta lame au fourreau et on restera amis.', 'Les loups descendent quand la neige arrive. Méfie-toi.',
  'Encore un vagabond… Passe ton chemin.', 'Il paraît qu\'une crypte s\'est ouverte au nord. Moi, j\'irai pas.',
  'Du pain contre du cuivre, c\'est tout ce que j\'ai.', 'La milice a pendu deux braconniers hier. Que ça te serve de leçon.'];

export const SIGHT = TH_SIGHT; // rayon de détection (cases) : debout / accroupi / couché
export function detectionRadius(s, posture = 0, sprint = false) { return thRadius(s, posture, sprint); } // posture, nuit -1, course +2

// Jauge d'alerte 0..1 (œil). Délègue à threat.js : la menace s'annonce (« ? », « ! », cri), approche, puis engage au contact.
// Retourne { alert, combat, by, ev } ; combat = true quand l'ennemi annoncé vient d'engager.
export function stepAwareness(s, st, dt, sprint = false) { return stepThreats(s, st, dt, sprint); }

// Cible d'interaction la plus pertinente à portée (case du joueur + 8 voisines).
export function findInteraction(s) {
  if (s.combat || s.playerIdx < 0) return null;
  const p = getNpc(s, s.playerIdx, P);
  let pick = null, rank = 9, pd = 9;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), d = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY));
    if (d > 1) continue;
    const f = n.bitFlags;
    const r = f & FL.CARCASS ? 1 : !(f & FL.ALIVE) ? 9 : isThreat(n) ? 0 : f & FL.CIVIL ? 2 : 9;
    if (r < rank || (r === rank && d < pd)) { rank = r; pd = d; pick = { kind: ['attack', 'butcher', 'talk'][r], idx: i, label: ['Attaquer', 'Dépecer', 'Parler'][r], dist: d }; }
  }
  const w = rank > 0 ? findWorldObject(s, p) : null; // menace > objet (coffre, porte, butin, feu) le plus proche > PNJ à parler
  if (w && (!pick || w.dist < pd || (pick.kind === 'talk' && w.dist === pd && w.kind === 'pickup'))) return w;
  if (pick) return pick;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const t = getCell(s.grid, p.gridX + dx, p.gridY + dy) & 15;
    if (t === 3 || t === 6) return { kind: 'search', x: p.gridX + dx, y: p.gridY + dy, label: 'Fouiller' };
  }
  return null;
}

const lootText = (o) => useWorldObject.lootText(o);

const safeRumor = (s) => { try { return getHeraldRumors(s, 1)[0]; } catch (e) { return null; } };

// Exécute l'action ; retourne le texte à afficher (toast) ou '' si une roue s'ouvre.
export function interact(s, hud, it) {
  if (!it) return '';
  if (it.kind === 'attack') {
    if (!s.combat) enterCombat(s, s.playerIdx);
    const t = it.idx;
    showAnatomyWheel(hud, [0, 1, 2, 3, 4, 5].map((part) => previewAction(s, s.playerIdx, { kind: 'attack', targetIdx: t, part })),
      (part) => (!s.combat || s.combat.slots[s.combat.turn] === s.playerIdx) && execAction(s, s.playerIdx, { kind: 'attack', targetIdx: t, part }));
    return '';
  }
  if (it.kind === 'door' || it.kind === 'chest' || it.kind === 'pickup' || it.kind === 'rest') return useWorldObject(s, s.playerIdx, it).text;
  if (it.kind === 'butcher') { const r = butcherCarcass(s, s.playerIdx, it.idx); return r.ok ? 'Butin : ' + lootText(r.loot) : 'Rien à prélever.'; }
  if (it.kind === 'search') {
    const r = inspectSecretSite(s, s.playerIdx, it.x, it.y);
    return r.ok ? `${r.kind === 'cave' ? 'Grotte' : r.kind === 'ruin' ? 'Ruine' : r.kind === 'shrine' ? 'Autel' : 'Crypte'} : ${lootText({ [r.loot]: 1 })}`
      : r.reason === 'dark' ? 'Trop sombre sans torche.' : r.reason === 'known' ? 'Déjà fouillé.' : 'Rien d\'intéressant.';
  }
  const h = hash2D(it.idx, s.day, s.seed), rum = (h & 1) ? safeRumor(s) : null;
  return '« ' + (rum || LINES[(h >>> 1) % LINES.length]) + ' »';
}
