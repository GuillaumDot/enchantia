// www/src/save_mend.js — Reprise d'une vieille partie (pur, 0 DOM/Three/aléa). Ce que les versions 22.3 à 22.5 ont écrit dans la sauvegarde et
// que le jeu ne lit plus : parcelles semées pour rien, pans de mur autour des bourgs, artisans envoyés travailler devant un chantier disparu,
// héros resté « allongé », maison d'une seule case ; et la place prise par les grandes salles. Appelé une fois par partie chargée (sim_core.installSim) ; sans effet sur une partie neuve.
import { stepTextileDay } from './textile_day.js';
import { MATH_CAPS } from './data_world.js';
import { createWorldState, getNpc, setNpc } from './state.js';
import { getCell, setCell } from './grid.js';
import { installCollide } from './collide.js';
import { startLife } from './hero_start.js';
import { populateTowns } from './town_life.js';
import { sweepOldFields } from './farm_crop.js';
import { sweepOldWorks } from './build_world.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { lotKey } from './entropy.js';
import { heart } from './settle_halls.js';
import { townSolid } from './town_solid.js';
import { roomAt } from './interiors.js';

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
  const f = createWorldState(s.seed); installCollide(f, getCell); getCell.sparse(f.grid, true); startLife(f, { name: '' }); populateTowns(f); if (s.ext.some((e) => e && e.tx)) stepTextileDay.first(f); // ses ateliers d'étoffe aussi
  for (const i of L) {
    const e = s.ext[i], o = f.ext[i], same = o && o.work && String(o.house) === String(e.house) && o.fam === e.fam;
    if (same) { e.work = [...o.work]; if (o.wf) e.wf = [...o.wf]; else delete e.wf; } else { delete e.work; delete e.wf; }
    if (s.rt) s.rt[i] = null;
  }
  return L.length;
}

// Les grandes salles (settle_halls.js, settle_castle.js) tiennent des cases qui étaient libres, et l'atelier d'à côté : dans une partie d'avant,
// l'artisan de cet atelier passe à la cuisine de la salle ; qui se tenait là où monte un mur se retrouve à la case libre la plus proche.
function mendHalls(s) {
  const P = new Map(); for (const t of SETTLEMENTS) for (const l of t.lots) if (l.part) { P.set(l.x + ',' + l.y, t.lots[l.part - 1]); if (s.w && s.w.lots) delete s.w.lots[lotKey(l)]; }
  const Q = new Map(); for (const t of SITES) for (const l of t.lots) if (l.hall) Q.set(Math.round(l.x) + ',' + Math.round(l.y), l); // le relais bâti à côté de son ancien carré
  const wall = (x, y) => (townSolid(x, y) || townSolid.walk(x, y)) && s.blocked(x, y) && !roomAt(x, y); let k = 0;
  const out = (x, y) => { for (let r = 1; r < 16; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.max(Math.abs(a), Math.abs(b)) === r && !s.blocked(x + a, y + b) && !roomAt(x + a, y + b)) return [x + a, y + b]; return null; };
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], n = getNpc(s, i, {}), h = e && e.atel && P.get(e.atel + '');
    if (h) { Object.assign(e, { work: [...h.door], wf: heart(h), craft: 'cuisinier' }); delete e.atel; if (s.rt) s.rt[i] = null; k++; }
    const I = e && e.house && !roomAt(e.house[0], e.house[1]) && Q.get(Math.round(e.house[0]) + ',' + Math.round(e.house[1])); if (I) { e.house = heart(I); if (s.rt) s.rt[i] = null; k++; }
    if (e) for (const q of ['den', 'home']) if (n.bitFlags & FL.BEAST && Array.isArray(e[q]) && wall(e[q][0], e[q][1])) { const c = out(e[q][0], e[q][1]); if (c) { e[q] = c; k++; } } // la harde gîte à côté
    if (n.bitFlags & FL.ALIVE && !(s.up && s.up.on && s.up.on[i]) && wall(n.gridX, n.gridY)) { const c = out(n.gridX, n.gridY); if (c) { setNpc(s, i, { gridX: c[0], gridY: c[1] }); k++; } }
  }
  return k;
}

export function mendOldSave(s) {
  if (s.w) delete s.w.jq; // quotas de métier, remplacés par l'objectif du patron
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e) continue; delete e.chatDay; delete e.helpDay;
    if (e.bedAt) { delete e.bedAt; setNpc(s, i, { bitFlags: getNpc(s, i, {}).bitFlags & ~FL.ASLEEP }); }
    if (typeof e.house === 'string') { const at = Array.isArray(e.hearth) ? e.hearth : null; delete e.house; if (typeof e.nat === 'string') delete e.nat; if (at) Object.assign(e, { home: at, work: at, job: 'beggar' }); else { delete e.home; delete e.work; } } // déserteur devenu brigand puis rendu à la vie civile avant la v24.5 : son « soldier » lu lettre à lettre (maison « o », travail « l ») plantait la reprise
  }
  const B = s.w && s.w.bld, cells = new Set(B && B.reg ? [...(B.sites || []), ...s.structures.filter((o) => o.town !== undefined)].map((o) => o.x + ',' + o.y) : []);
  sweepOldFields(s); sweepOldWorks(s); mendHouses(s); if (cells.size) mendPosts(s, cells); if (s.blocked) mendHalls(s);
  return s;
}
