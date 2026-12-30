// www/src/work_use.js — Le héros sur un chantier (pur, 0 DOM/Three/aléa). Il prête ses bras comme n'importe quel ouvrier : il creuse, va au tas, prend une
// pièce, la porte à sa place, la pose ; la même main-d'œuvre, les mêmes règles (work_crew.siteJob). Il peut aussi livrer ce qui manque, tiré de son sac.
// Payé à l'ouvrage fait, sur la caisse du chantier. Transitoire : s.wt.help = { id, r (son relevé, comme s.wt.workAct), min (minutes d'ouvrage), far }.
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { emitSound } from './npc_sense.js';
import { frameOf, nextPieces } from './frame.js';
import { clearRubble, strikePiece, BREAK } from './collapse.js';
import { toolInHand } from './tool_hand.js';
import { worksOf, workById, workAt, workOn, liveOf } from './works.js';
import { siteJob, isOpenWork, haltOf, HALT_FR, lacks, dig, workPiece, spotsOf, stepWorks, MATS } from './work_crew.js';
import { WBUILD } from './work_town.js';
import { payCrew } from './site_life.js';

export const HELP = Object.freeze({ hand: 5, reach: 2, tired: 220, wear: 3, sound: 8 }); // hand : minutes d'ouvrage par minute du héros ; reach : cases ; wear : fatigue par dizaine de minutes
export const PART_FR = Object.freeze({ base: 'le pied des murs', post: 'les poteaux', plate: 'les sablières', truss: 'la charpente', wall: 'les murs', roof: 'la couverture', door: 'la porte' });
const BRING = Object.freeze([['log', 1, 'des poutres'], ['plank', 1, 'des planches'], ['stone', 1, 'de la pierre'], ['log', 4, 'de quoi couvrir']]), N = {}, K = {};
export const helpOf = (s) => (s.wt && s.wt.help) || null;

// Le chantier à portée de (x, y) : { q, d } ou null. Portée : du mur, ou du tas.
export function siteNear(s, x, y, r = HELP.reach) {
  let b = null; for (const q of worksOf.all(s)) {
    if (Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) > 8 + r || !isOpenWork(s, q)) continue; const { F, at } = liveOf(s, q), [px, pz] = frameOf.local(F, at, x, y), [p] = spotsOf(s, q);
    const d = Math.min(Math.max(Math.abs(px) - F.w, Math.abs(pz) - F.dp, 0) / 2, Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y))); if (d <= r && (!b || d < b.d)) b = { q, d };
  }
  return b;
}
// Où en est l'ouvrage, en mots : « 45 %, la charpente » ; ce qui l'arrête s'il y a lieu.
export function siteLine(s, q) { const L = liveOf(s, q), p = isOpenWork.raw(q) && (q.g | 0) < L.F.n ? 'la tranchée' : q.z ? 'les gravats' : PART_FR[nextPieces.phase(L.F, L.a)] || '', h = haltOf(s, q); return `${Math.floor(nextPieces.done(L.F, L.a) * 100)} %, ${p}.${h ? ' ' + HALT_FR[h] : ''}`; }
// Ce que le héros a dans son sac et qui manque au chantier : { j (rang de MATS), k (objet), n (pièces), per } ou null.
export function giveOf(s, q) {
  const e = s.ext[s.playerIdx], inv = (e && e.inv) || {}; for (const j of lacks(s, q)) { const [k, per] = BRING[j], have = inv[k] | 0; if (have > 0) return { j, k, per, n: Math.min(have, Math.ceil(8 / per)) }; } return null;
}

export function startHelp(s, id) {
  let q = workById(s, id); if (q && q.v !== undefined) { q = workOn(s, q.x, q.y); id = q ? q.i : id; } if (!q || !isOpenWork(s, q) || s.playerIdx < 0) return { ok: false, text: 'Le chantier est fini.' }; const n = getNpc(s, s.playerIdx, N); if (n.fatigue > HELP.tired) return { ok: false, text: 'Tu ne tiens plus debout.' };
  const h = haltOf(s, q); if (h === 'storm' || h === 'frost') return { ok: false, text: HALT_FR[h] }; stopHelp(s, 'left'); const H = transientOf(s).help = { id, r: null, min: 0, far: 0 }; if (pick(s, q, H)) return { ok: true, text: `Tu prêtes tes bras : ${siteLine(s, q)}` };
  s.wt.help = null; return { ok: false, text: HALT_FR[h] || (lacks(s, q).length ? HALT_FR[['wood', 'plank', 'stone', 'wood'][lacks(s, q)[0]]] : 'Il n\'y a rien à faire ici pour l\'instant.') };
}
export function stopHelp(s, why = 'left') {
  const H = helpOf(s); if (!H) return 0; if (H.r) siteJob.end(s, H.r); s.wt.help = null; const q = workById(s, H.id), pay = payCrew.hand(s, q, Math.floor((H.min / 60) * WBUILD.coin + 0.35));
  if (pay) { setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, N).copper + pay }); } s.events.push({ t: 'help_end', id: H.id, min: Math.round(H.min), pay, why, idx: s.playerIdx, tick: s.tick }); return pay;
}
function pick(s, q, H) { const t = siteJob(s, s.playerIdx, 'mason', q); if (!t) { H.r = null; return null; } const k = t.kind === 'wset' ? t.k0 | 0 : 0; H.r = { idx: s.playerIdx, ...t, k, m: 0, active: false, help: 1 }; if (k) H.r.load = ''; return H.r; }

// Chaque minute (work_crew.stepWorks) : là où il doit être, il travaille ; ailleurs, on l'attend un peu.
export function stepHelp(s) {
  const H = helpOf(s); if (!H) return false; const q = workById(s, H.id), n = getNpc(s, s.playerIdx, K); if (!q || !isOpenWork(s, q)) { stopHelp(s, 'done'); return false; }
  if (s.combat || n.fatigue > HELP.tired) { stopHelp(s, s.combat ? 'fight' : 'tired'); return false; } let r = H.r; if (r && r.live && !r.live()) { siteJob.end(s, r); r = null; } if (!r && !(r = pick(s, q, H))) { stopHelp(s, 'wait'); return false; }
  const here = Math.max(Math.abs(n.gridX - r.sx), Math.abs(n.gridY - r.sy)) <= (r.near | 0); r.active = here; if (!here) { if (++H.far > 40) stopHelp(s, 'far'); return true; } H.far = 0; H.min += HELP.hand; if (H.min % (HELP.hand * 10) === 0) setNpc(s, s.playerIdx, { fatigue: Math.min(255, n.fatigue + HELP.wear) });
  emitSound(s, r.x, r.y, HELP.sound, 'work', s.playerIdx);
  if (r.kind === 'wdig') { dig(s, q, HELP.hand); return true; } if (r.kind === 'wclear') { clearRubble(q, HELP.hand); liveOf(s, q).rev++; return true; }
  if (r.kind === 'whaul') { if (r.k === 0) { r.k = 1; if (!siteJob.go(s, r)) { H.r = null; stopHelp(s, 'wait'); return false; } r.active = false; } else { siteJob.end(s, r); H.r = null; } return true; }
  if (r.k === 0) { r.k = 1; if (!siteJob.go(s, r)) H.r = null; else r.active = false; return true; }
  r.set = 1; if (workPiece(s, q, r.pc, HELP.hand, s.playerIdx)) { r.load = ''; H.r = null; } return true;
}

// L'action du bouton près d'un chantier (interact.js) ; le même bouton arrête.
export function siteAction(s, p) {
  if (!worksOf.all(s).length || Math.abs(p.gridX) > 1024) return null; const H = helpOf(s); if (H) return { kind: 'raise', stop: 1, id: H.id, label: 'Arrêter', name: 'Chantier', x: p.gridX, y: p.gridY, dist: 0, sidx: 0 };
  const b = siteNear(s, p.gridX, p.gridY); if (!b) return null; const g = giveOf(s, b.q), at = { id: b.q.i, x: b.q.x, y: b.q.y, dist: Math.min(1, b.d), sidx: 0, sub: siteLine(s, b.q) };
  return g ? { kind: 'raise', give: 1, label: 'Livrer', name: `Chantier : ${BRING[g.j][2]}`, ...at } : { kind: 'raise', label: isOpenWork.raw(b.q) ? 'Bâtir' : 'Réparer', name: isOpenWork.raw(b.q) ? 'Maison en chantier' : 'Maison abîmée', ...at };
}
export function useSite(s, it) {
  if (it.stop) { const c = stopHelp(s, 'left'); return { ok: true, text: c ? `Tu poses l'outil. + ${c} cuivre${c > 1 ? 's' : ''}` : 'Tu poses l\'outil.' }; }
  let q = workById(s, it.id); if (!q) return { ok: false, text: 'Le chantier est fini.' }; if (!it.give) return startHelp(s, it.id); if (q.v !== undefined && !(q = workOn(s, q.x, q.y))) return { ok: false, text: '' };
  const g = giveOf(s, q); if (!g) return { ok: false, text: 'Rien dans ton sac ne manque ici.' }; const inv = s.ext[s.playerIdx].inv; inv[g.k] -= g.n; if (!(inv[g.k] > 0)) delete inv[g.k]; q.m[g.j] += g.n * g.per; delete q.h; liveOf(s, q).rev++;
  s.events.push({ t: 'work_give', id: q.i, k: MATS[g.j], n: g.n * g.per, x: q.x, y: q.y, idx: s.playerIdx, tick: s.tick }); return { ok: true, text: `Tu livres ${BRING[g.j][2]} : ${g.n * g.per}.` };
}
// Devant une maison usée ou à soi (interact_world.js) : y travailler, trier ses gravats, abattre un mur.
const held = (s) => (toolInHand(s, s.playerIdx, 'mine') !== null ? 'pick' : toolInHand(s, s.playerIdx, 'chop') !== null ? 'cut' : ''), SIFT = [['log', 'bûche'], ['plank', 'planche'], ['stone', 'pierre'], ['log', 'bûche']];
useSite.menu = (s, L) => {
  const q = workAt(s, L.x, L.y), m = []; if (q && isOpenWork(s, q)) m.push({ k: 'raise', label: 'Mettre la main à l\'ouvrage' }); if (q && q.z && (L.owned || !L.people)) m.push({ k: 'sift', label: 'Fouiller les gravats' });
  if ((L.owned || (!L.people && L.stage === 3)) && held(s)) m.push({ k: 'raze', label: 'Abattre le mur' }); return m;
};
useSite.lot = (s, idx, L, opt) => {
  const q = workOn(s, L.x, L.y); if (!q) return { ok: false, text: 'Rien à faire ici.' }; if (opt === 'raise') return startHelp(s, q.i); const n = getNpc(s, idx, N); if (n.fatigue > HELP.tired) return { ok: false, text: 'Tu ne tiens plus debout.' }; setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 5) });
  if (opt === 'sift') { const z = q.z; let j = -1; if (z) for (let k = 0; k < 4; k++) if (z[k] >= 0.5 && (j < 0 || z[k] > z[j])) j = k; if (j < 0) { delete q.z; liveOf(s, q).rev++; return { ok: false, text: 'Il ne reste que de la poussière.' }; }
    const c = Math.min(2, Math.max(1, Math.round(z[j] * BREAK.use))), inv = s.ext[idx].inv; z[j] = Math.max(0, Math.round((z[j] - c / BREAK.use) * 10) / 10); inv[SIFT[j][0]] = (inv[SIFT[j][0]] | 0) + c; liveOf(s, q).rev++; emitSound(s, q.x, q.y, HELP.sound, 'work', idx); return { ok: true, text: `Tu tires des gravats ${c} ${SIFT[j][1]}${c > 1 ? 's' : ''}.` }; }
  const { F, at } = liveOf(s, q), [px, pz] = frameOf.local(F, at, n.gridX, n.gridY), r = strikePiece.at(s, idx, q, frameOf.slot(F, px, pz), 45, held(s) || 'body', n.gridX, n.gridY); if (!r) return { ok: false, text: 'Le mur est déjà à terre ici.' };
  return { ok: true, text: r.state === 0 ? (s.wt.fall && s.wt.fall.has(r.id) ? 'Il cède ! La charpente craque, écarte-toi !' : 'Un pan de mur s\'abat.') : r.state === 1 ? 'Le mur se fend.' : 'Le mur tient bon.' };
};
stepWorks.hero = stepHelp;
