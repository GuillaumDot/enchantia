// www/src/save_mend.js — Reprise d'une vieille partie (pur, 0 DOM/Three/aléa). Ce que les versions 22.3 à 22.5 ont écrit dans la sauvegarde et
// que le jeu ne lit plus : parcelles semées pour rien, pans de mur autour des bourgs, artisans envoyés travailler devant un chantier disparu,
// héros resté « allongé », maison d'une seule case. Appelé une fois par partie chargée (sim_core.installSim) ; sans effet sur une partie neuve.
import { MATH_CAPS } from './data_world.js';
import { createWorldState, getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { installCollide } from './collide.js';
import { startLife } from './hero_start.js';
import { populateTowns } from './town_life.js';
import { sweepOldFields } from './farm_crop.js';
import { sweepOldWorks } from './build_world.js';

const FL = MATH_CAPS.FLAGS, HOUSE = { plank: 8, stone_block: 4 }; // ce que coûtait la maison d'une case, rendu

const refund = (inv) => { const k = inv ? inv.house | 0 : 0; if (inv && 'house' in inv) delete inv.house; for (const m in HOUSE) if (k > 0) inv[m] = (inv[m] | 0) + HOUSE[m] * k; return k; };

// La maison d'une case (v22.4) n'a plus ni modèle ni usage : posée, en sac ou dans un coffre, elle redevient planches et pierres.
function mendHouses(s) {
  let k = 0; const hero = s.ext[s.playerIdx];
  for (const st of s.structures) {
    if (st.inv) k += refund(st.inv);
    if (st.kind !== 'house' || st.taken || st.town !== undefined) continue;
    const e = s.ext[st.owner] || hero, v = getCell(s.grid, st.x, st.y); st.taken = st.broken = true; k++;
    setCell(s.grid, st.x, st.y, (v & ~((1 << 20) | (1 << 21) | (3 << 10)) & 0x00ffffff) >>> 0);
    if (e && !(e.inv.house > 0)) e.inv.house = 0; if (e) e.inv.house++;
  }
  for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].inv) k += refund(s.ext[i].inv);
  return k;
}

// Forgerons, maçons et bûcherons dont l'ouvrage (ext.work, ext.wf) pointait un chantier retiré : chacun retrouve le poste que lui donne le
// tracé de son bourg, lu dans un monde neuf de la même graine ; qui a changé de toit depuis repart de chez lui.
function mendPosts(s, cells) {
  const L = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.wf && cells.has(Math.round(e.wf[0]) + ',' + Math.round(e.wf[1]))) L.push(i); }
  if (!L.length) return 0;
  const f = createWorldState(s.seed); installCollide(f, getCell); getCell.sparse(f.grid, true); startLife(f, { name: '' }); populateTowns(f);
  for (const i of L) {
    const e = s.ext[i], o = f.ext[i], same = o && o.work && String(o.house) === String(e.house) && o.fam === e.fam;
    if (same) { e.work = [...o.work]; if (o.wf) e.wf = [...o.wf]; else delete e.wf; } else { delete e.work; delete e.wf; }
    if (s.rt) s.rt[i] = null;
  }
  return L.length;
}

export function mendOldSave(s) {
  if (s.w) delete s.w.jq; // quotas de métier, remplacés par l'objectif du patron
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e) continue; delete e.chatDay; delete e.helpDay;
    if (e.bedAt) { delete e.bedAt; setNpc(s, i, { bitFlags: getNpc(s, i, {}).bitFlags & ~FL.ASLEEP }); }
  }
  const B = s.w && s.w.bld, cells = new Set(B && B.reg ? [...(B.sites || []), ...s.structures.filter((o) => o.town !== undefined)].map((o) => o.x + ',' + o.y) : []);
  sweepOldFields(s); sweepOldWorks(s); mendHouses(s); if (cells.size) mendPosts(s, cells);
  return s;
}
