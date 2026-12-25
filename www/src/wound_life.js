// www/src/wound_life.js — D'où viennent les marques et ce qu'elles deviennent (pur, 0 DOM/Three/aléa). Écoute les événements du cœur
// (s.taps, comme practice.js et society.js) : chaque coup porté laisse sa marque à l'endroit touché, selon l'arme (une lame entaille et
// déchire, une masse ou un poing fait un bleu, un croc mord et déchire, le feu roussit l'habit), et le sang éclabousse celui qui frappe
// de près. Chaque heure, celui qui saigne trempe ses habits. Chaque jour, les plaies se referment (wounds.healMarks) et chacun s'occupe
// de lui selon ce qu'il a : l'habitant d'un bourg lave son linge et le recoud avec l'étoffe du bourg (economy.js : un bourg à court de
// toile reste en guenilles), le hors-la-loi garde le sang séché, la bête lèche ses plaies ; la recrue se panse avec ses propres bandages.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { armOf } from './combat_body.js';
import { armOf as armInfo } from './arms.js';
import { townOf, GOODS } from './economy.js';
import { marksOf, markZone, bandageWound, washMarks, healMarks, putMarks } from './wounds.js';
import { stepNotice } from './wound_seen.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {}, CLOTH = GOODS.indexOf('cloth');
export const WOUND = Object.freeze({ spat: 2, near: 1, piece: 0.25, wrap: 0.1, notice: 5 }); // niveau qui éclabousse, portée du jet, toile par pièce / par bandage, minutes entre deux regards
const SHARP = { test: (b) => b === 'bite' || b === 'hook' || ((armInfo(b) || {}).cut || 'blunt') !== 'blunt' }, FAR = { test: (b) => /^(bow|xbow|sling|throw)$/.test((armInfo(b) || {}).fam) }; // arms.js
const LV = (k) => (k < 0.08 ? 1 : k < 0.2 ? 2 : 3);
const kid = (n) => (n.ageLife & 7) < 2;

// Zone d'une morsure ou d'un coup hors combat (pas de visée) : le loup mord aux jambes et aux bras levés, la bête est prise au flanc ou au cou.
export function biteZone(s, a, d) {
  const h = ((s.tick * 7 + a * 13 + d * 31) >>> 0) % 6, beastA = getNpc(s, a, A).bitFlags & FL.BEAST, beastD = getNpc(s, d, N).bitFlags & FL.BEAST;
  if (beastD) return h < 4 ? 0 : 1;
  return beastA ? [4, 5, 4, 5, 2, 3][h] : [0, 0, 3, 2, 1, 4][h];
}

// Coup au but de a sur d (dégâts déjà retirés). part = zone visée ; env = dégâts du terrain (feu, souffle, gaz) au lieu d'une arme.
export function woundHit(s, a, d, part, dmg, crit, env) {
  const n = getNpc(s, d, N); if (!(dmg > 0) || kid(n) || part < 0 || part > 5) return null;
  const beast = !!(n.bitFlags & FL.BEAST), lvl = Math.min(3, LV(dmg / Math.max(1, n.maxHp)) + (crit ? 1 : 0));
  if (env) {
    if (env === 'fire' || env === 'burn') return markZone(s, d, part === 0 ? 4 + (d & 1) : part, { bruise: 1, tear: beast ? 0 : lvl, cover: !beast });
    if (env === 'blast') return markZone(s, d, 0, { bruise: lvl, tear: beast ? 0 : 1, cover: !beast });
    if (env === 'bleed') return markZone(s, d, healMarks.worst(marksOf(s.ext[d])), { blood: 1 });
    return env === 'gas' || env === 'poison' ? null : markZone(s, d, part, { bruise: lvl, blood: lvl >= 3 ? 1 : 0 }); // pierre, mur, corps projeté : un bleu
  }
  const w = a >= 0 ? armOf(s, a) : null, sharp = !w || SHARP.test(w.base);
  const m = sharp ? markZone(s, d, part, { cut: lvl, blood: lvl >= 2 ? 2 : 1, tear: beast ? 0 : lvl, cover: !beast })
    : markZone(s, d, part, { bruise: lvl, blood: lvl >= 3 || (part === 1 && lvl >= 2) ? 1 : 0, tear: !beast && lvl >= 3 ? 1 : 0, cover: !beast });
  if (a >= 0 && sharp && lvl >= WOUND.spat && !FAR.test(w.base)) { // le sang de l'autre, sur le bras qui frappe (le museau pour une bête)
    const p = getNpc(s, a, A), near = Math.max(Math.abs(p.gridX - n.gridX), Math.abs(p.gridY - n.gridY)) <= WOUND.near;
    if (near && !kid(p)) { const bz = p.bitFlags & FL.BEAST ? 1 : 3; markZone(s, a, bz, { blood: 1, spat: true }); if (lvl >= 3) markZone(s, a, 0, { blood: 1, spat: true }); }
  }
  return m;
}

// Écoute des événements du cœur (state.drainSimEvents -> s.taps). Retourne le nombre de marques posées.
export function feedWounds(s, ev) {
  let k = 0;
  for (const e of ev) {
    switch (e.t) {
      case 'hit': if (e.dmg > 0 && woundHit(s, e.a, e.d, e.part | 0, e.dmg, e.crit, e.env)) k++; break;
      case 'scuffle': if (e.dmg > 0 && woundHit(s, e.a, e.d, biteZone(s, e.a, e.d), e.dmg, false)) k++; break;
      case 'pain': if (woundHit(s, -1, e.idx, 0, e.dmg, false, e.why || 'bleed')) k++; break;
      case 'fray': if (e.k === 'hit' && e.dmg > 0 && woundHit(s, e.a, e.d, e.part | 0, e.dmg, false, 'fist')) k++; break; // un coup de poing : un bleu, pas une entaille (amity_fray.js)
      case 'gash': markZone(s, e.idx, 0, { cut: 3, blood: 2 }); k++; break;
      case 'sever': markZone(s, e.idx, e.limb + 2, { blood: 3 }); markZone(s, e.idx, 0, { blood: 2 }); k++; break; // le moignon : la manche et le torse trempés
      case 'fracture': markZone(s, e.idx, e.limb + 2, { bruise: 3 }); k++; break;
      case 'care': if (e.k === 'heal' || e.k === 'tourniquet') { if (bandageWound(s, e.d) >= 0) k++; } break;
      case 'revive': if (e.by >= 0 && bandageWound(s, e.idx) >= 0) k++; break;
      default: break;
    }
  }
  return k;
}

export function installWounds(s) { if (!s.taps) s.taps = []; if (!s.taps.includes(feedWounds)) s.taps.push(feedWounds); return s; }

// Pas de simulation (sim_core.simTick) : à chaque heure, qui saigne trempe ses habits ; toutes les 5 minutes, les regards (wound_seen.js).
export function stepWounds(s, clk) {
  if (!clk) return 0;
  if (s.minute % WOUND.notice === 0 && !s.combat) stepNotice(s);
  if (s.minute % 60) return 0;
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || !(n.injuryFlags & 32) || kid(n)) continue;
    markZone(s, i, healMarks.worst(marksOf(s.ext[i])), { blood: 1 }); k++;
  }
  return k;
}

// Un nouveau jour (sim_core.simDay) : chacun entretient ce qu'il porte selon ses moyens, puis les plaies guérissent (plus vite
// pansées). Le héros lave, recoud et panse lui-même (ui_wounds.js) : personne ne le fait à sa place. Retourne les êtres marqués.
export function stepWoundsDay(s) {
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.mk) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    if (i !== s.playerIdx) tend(s, i, e, n);
    healMarks(s, i); k++;
  }
  return k;
}

function tend(s, i, e, n) {
  const m = marksOf(e, {}), mine = e.follow || e.tamed, town = !mine && n.faction === 1 && !(n.bitFlags & (FL.HOSTILE | FL.BEAST)) && (e.house || e.home) ? townOf(s, e.town) : null;
  if (mine) { if (!(n.bitFlags & FL.BEAST) && (e.inv && e.inv.bandage > 0) && m.cut.some((v, z) => v >= 2 && !m.band[z]) && bandageWound(s, i) >= 0) { e.inv.bandage--; if (n.injuryFlags & 32) setNpc(s, i, { injuryFlags: n.injuryFlags & ~32 }); } return; } // la recrue se panse avec ses bandages
  if (n.bitFlags & FL.BEAST || n.faction >= 2) { if (n.bitFlags & FL.BEAST || s.day % 2 === 0) dry(s, i, m); return; } // la bête lèche ses plaies ; le brigand garde ses taches
  if (!(e.house || e.home)) return; // sans foyer ni linge de rechange : les taches et les trous restent (le mendiant)
  washMarks(s, i);
  const g = town && town.g; if (!g) return;
  const mm = marksOf(e, {}); let ch = false;
  if ((s.day + i) % 30 === 0 && mm.patch.some((v) => v)) { mm.patch.fill(0); ch = true; } // un mois : l'habit rapiécé est remplacé
  for (let z = 0; z < 6; z++) {
    if (mm.tear[z] && g[CLOTH] >= WOUND.piece) { g[CLOTH] -= WOUND.piece; mm.tear[z] = 0; mm.patch[z] = 1; ch = true; } // la toile du bourg : une pièce cousue
    if (mm.cut[z] >= 2 && !mm.band[z] && g[CLOTH] >= WOUND.wrap) { g[CLOTH] -= WOUND.wrap; mm.band[z] = 1; ch = true; } // pansé par les siens ou au temple
  }
  if (ch) putMarks(e, mm);
}

function dry(s, i, m) { // un cran de sang en moins partout (séché, gratté, léché)
  let ch = false; for (let z = 0; z < 6; z++) if (m.blood[z]) { m.blood[z]--; ch = true; if (!m.blood[z]) m.spat[z] = 0; }
  if (ch) putMarks(s.ext[i], m);
}
