// www/src/mine_dig.js — Le héros au pic, sous terre (pur ; aléa = graine de la partie). Il creuse où il veut, coup par coup (work_hero.js) : la case
// s'ouvre pour de bon, le minerai est à lui dans une vieille mine ou dans la sienne ; dans une mine où l'on travaille, il est embauché à la tâche, la
// mine garde le minerai et paie la berline. Chaque case ouverte pèse sur le boisage : sans étais, ça finit par tomber. On étaie avec des planches ou
// des rondins. Dans le charbon, des poches de grisou : sans flamme elles se vident en sifflant, avec une torche elles sautent.
import { ORES } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { itemName } from './interact_env.js';
import { gripTool } from './tool_hand.js';
import { emitSound } from './npc_sense.js';
import { jobFx } from './knack_jobs.js';
import { knackUse, KN } from './knack.js';
import { litOf } from './light.js';
import { townOf, townWage } from './economy.js';
import { mineState, goodOf, MN } from './mine.js';
import { UNDER, depthOf } from './under.js';
import { ugOf, mineAt, oreAt, carve, canCut, ugState, UGS } from './mine_map.js';

const N = {}, KG = Object.fromEntries(ORES.map((o) => [o.key, o.kg])), PAY = { iron: 2, copper: 3, coal: 2, silver: 6, gold: 10, starsteel: 14 };
export const DIG = Object.freeze({ weigh: 1.4, soft: 55, beam: 14, room: 700, gas: 26, blast: 30, fall: 18 }); // boisage perdu par case, seuil où ça craque, boisage rendu par étai, cases par étage, 1 poche sur n, blessures
const clamp = (v) => Math.max(0, Math.min(100, v)), r1 = (v) => Math.round(v * 10) / 10;

// Boisage de la mine U, 0 à 100 : celui de l'équipe là où l'on travaille, sinon celui qu'on garde avec la mine.
export function shoreOf(s, U) { return !U.wild && !U.made ? mineState(s, U.src)[MN.shore] : U.st ? U.st[UGS.shore] : U.wild ? 40 : 80; }
const setShore = (s, U, v) => { v = Math.round(clamp(v) * 10) / 10; if (!U.wild && !U.made) mineState(s, U.src)[MN.shore] = v; else ugState(s, U)[UGS.shore] = v; };
// À qui est ce qu'on abat ici ? '' : au héros ; sinon le nom de qui paie.
export const bossOf = (U) => (U.wild || (U.made && !(U.m.by >= 0)) ? '' : U.name);
// Une poche de grisou derrière la roche (charbon seulement, jamais près du jour).
export const gasAt = (U, x, y) => U.ore === 'coal' && (hash2D(x, y, 0x6a5) >>> 0) % DIG.gas === 0;

// Le menu d'une paroi (interact_env.menuFor) : ce qu'on y gagnerait, l'odeur du grisou, étayer quand ça craque.
export function digMenu(s, idx, k, m, x, y) {
  if (!(x < UNDER.EDGE) || (k !== 'ore' && k !== 'rock')) return; const U = mineAt(s, x, y); m.length = 0; if (!U) return;
  const sh = shoreOf(s, U), beam = { k: 'shore', label: sh < DIG.soft ? 'Étayer : ça craque' : 'Étayer' }, cut = { k: 'mine', label: k === 'ore' ? 'Abattre' : 'Creuser' };
  if (canCut(s, x, y)) m.push(cut); if (sh < 98 || !m.length) m.push(beam); if (sh < DIG.soft - 20 && m.length > 1) m.reverse();
}

// Le nom de la paroi visée (useEnv.nom) : ce qu'on y voit, et l'odeur du grisou.
const VEIN = { iron: 'de fer', copper: 'de cuivre', coal: 'de charbon', silver: 'd\'argent', gold: 'd\'or', starsteel: 'd\'astracier' };
digMenu.nom = (s, x, y) => { const U = mineAt(s, x, y); return U ? ((getCell(s.grid, x, y) & 15) === 6 ? 'Filon ' + VEIN[oreAt(U, x, y)] : 'Paroi') + (gasAt(U, x, y) ? ' · odeur de grisou' : '') : ''; };

// Le geste lui-même (useEnv.more) : { ok, text, clip, loot } ou null si ce n'est pas sous terre.
export function digAct(s, idx, it, o) {
  if (!it || !(it.x < UNDER.EDGE) || (o !== 'mine' && o !== 'shore')) return null; const U = mineAt(s, it.x, it.y); if (!U) return null; const n = getNpc(s, idx, N), e = s.ext[idx];
  if (o === 'shore') return prop(s, idx, U, e, n, it);
  if (!canCut(s, it.x, it.y)) return { ok: false, text: 'La roche est trop dure ici : on n\'ira pas plus loin.' };
  const g = gripTool(s, idx, 'mine'); if (!g) return { ok: false, text: 'Il te faut une pioche.', need: 'une pioche' };
  const S = ugState(s, U), k = depthOf(it.x), ore = (getCell(s.grid, it.x, it.y) & 15) === 6 ? oreAt(U, it.x, it.y) : '', gas = gasAt(U, it.x, it.y); if (S[k].length / 2 >= DIG.room) return { ok: false, text: 'Trop de vide : la montagne ne tiendrait plus.' };
  carve(s, it.x, it.y, idx); emitSound(s, it.x, it.y, 11, 'work', idx); knackUse(s, idx, g.key, KN.pts.tool);
  const sh = shoreOf(s, U) - DIG.weigh; setShore(s, U, sh); let hp = n.hp, text = '';
  if (gas) { if (litOf(s, idx)) { hp = Math.max(1, hp - DIG.blast); text = 'Le grisou prend feu ! '; s.events.push({ t: 'explosion', x: it.x, y: it.y, tick: s.tick }); emitSound(s, it.x, it.y, 40, 'blast', idx); } else text = 'Une poche de grisou se vide en sifflant. '; }
  if (sh < DIG.soft && s.rng() < (DIG.soft - sh) / 260 * jobFx(s, idx, 'pickaxe', 'fall') / 100) { hp = Math.max(1, hp - DIG.fall); setShore(s, U, sh + 6); cave(s, U, idx, it, k); text += 'Éboulement ! La galerie craquait : il fallait étayer. '; }
  setNpc(s, idx, { hp, fatigue: Math.max(0, Math.min(255, n.fatigue + 6 + jobFx(s, idx, g.key, 'tire'))) });
  const amt = ore ? Math.max(1, Math.round((KG[ore] || 1) * (e.perks && e.perks.includes('miner') ? 1.25 : 1))) + Math.max(0, jobFx(s, idx, 'pickaxe', 'more')) : 2, key = ore ? 'ore_' + ore : 'stone';
  if (!bossOf(U)) { e.inv[key] = (e.inv[key] | 0) + amt; return { ok: true, text: `${text}+${amt} ${itemName(key)}`, clip: 'forge_hammer', loot: { [key]: amt } }; }
  const pay = wage(s, idx, U, ore, amt); return { ok: true, text: `${text}${ore ? 'Au tas de la mine' : 'La galerie avance'} : ${pay ? '+' + pay + ' cuivre' + (pay > 1 ? 's' : '') : 'la caisse est vide, on te doit une chope'}.`, clip: 'forge_hammer' };
}

function wage(s, idx, U, ore, amt) { // payé à la berline, sur la vraie caisse ; le minerai va au tas ou au bourg
  const m = U.src, due = ore ? Math.max(1, Math.round((PAY[ore] || 2) * Math.min(4, amt) / 2)) : 1, good = ore === 'coal' ? 12 : 7, u = ore ? Math.min(3, amt) : 0; let paid;
  if (m.town >= 0 || m.by >= 0) { const T = m.town >= 0 ? m.town : m.by, t = townOf(s, T); if (t && u) t.g[good] = r1(t.g[good] + u); paid = townWage(s, T, due); } else { const S = mineState(s, m); if (u && good === goodOf(m)) S[MN.heap] = r1(S[MN.heap] + u); paid = Math.min(due, Math.floor(S[MN.purse])); S[MN.purse] = r1(S[MN.purse] - paid); }
  if (paid) setNpc(s, idx, { copper: getNpc(s, idx, N).copper + paid }); return paid;
}

function prop(s, idx, U, e, n, it) { // un étai : deux planches, ou un rondin
  const inv = e.inv, sh = shoreOf(s, U); if (sh >= 98) return { ok: false, text: 'Le boisage est sain.' };
  if ((inv.plank | 0) >= 2) { inv.plank -= 2; if (!inv.plank) delete inv.plank; } else if ((inv.log | 0) >= 1) { inv.log--; if (!inv.log) delete inv.log; } else return { ok: false, text: 'Pour étayer : deux planches ou un rondin.', need: 'deux planches' };
  setShore(s, U, sh + DIG.beam); setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 4) }); emitSound(s, it.x, it.y, 8, 'work', idx); s.events.push({ t: 'mine_prop', key: U.key, x: it.x, y: it.y, by: idx, tick: s.tick });
  return { ok: true, text: `Étai posé : le boisage tient à ${Math.round(shoreOf(s, U))} %.`, clip: 'forge_hammer' };
}

function cave(s, U, idx, it, k) { // une percée du héros retombe, un peu plus loin : jamais sur quelqu'un, jamais sous ses pieds
  const p = getNpc(s, idx, N), d = U.st[k]; for (let i = d.length - 4; i >= 0 && i > d.length - 40; i -= 2) { const c = carve.at(U, k, i); if (!c || Math.max(Math.abs(c[0] - p.gridX), Math.abs(c[1] - p.gridY)) < 2 || (s.blocked && s.blocked(c[0], c[1], idx))) continue; if (carve.fill(s, c[0], c[1])) return true; }
  s.events.push({ t: 'mine_fall', key: U.key, x: it.x, y: it.y, by: -1, tick: s.tick }); return false;
}
