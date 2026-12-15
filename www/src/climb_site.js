// www/src/climb_site.js — Ce qui se grimpe (pur, headless, sans aléa : tout sort de la graine et des plans des bourgs). Chaque case
// pleine du monde devient une « prise » : hauteur réelle en mètres (celle du modèle dessiné), difficulté de la paroi, ce qu'on
// trouve en haut (hold : on s'y tient sans effort), ce qu'elle porte (cap, en kg : la branche, le chaume, la ruine cèdent sous
// trop de poids) et sheer : la pierre de taille haute (courtine, tour, temple) n'offre aucune prise, seul ce qui vole la franchit.
// Deux lectures sont isolées ici pour les fils voisins : groundAt (relief : hauteur du sol d'une case) et massOf (poids d'un être
// chargé ; même sens que heft.loadedKg du fil « objets déplaçables », à brancher à la fusion).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { sampleBiome, treeSpecies } from './biome.js';
import { featAt, FEAT } from './biome_feat.js';
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { townSolid } from './town_solid.js';
import { roomAt } from './interiors.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {};
export const CLIMB = Object.freeze({
  sheer: 7, low: 1.4, perch: 0.6, ledge: 2.2, cliffMax: 14, // m : pierre lisse infranchissable ; on enjambe ; fourche d'un arbre (part de sa hauteur) ; falaise
  base: 2, perEnd: 30, perLvl: 0.22, // souffle (mètres de paroi facile) : socle + endurance du corps / 30 + 0,22 par niveau de Grimpe
  speed: 0.7, speedLvl: 0.005, down: 1.8, downCost: 0.4, // m/s en montée (+ par niveau) ; descente plus vive et moins chère
  rest: 250, restTop: 500, hang: 0.3, // pas de simu pour refaire son souffle au sol / perché ; coût par seconde accroché sans appui
  rain: 1.35, ice: 1.5, tired: 96, xp: 4, fatigue: 2, effort: 4, // pluie, gel ; fatigue qui entame le souffle ; XP par mètre ; m par point de fatigue / d'effort
  fall: 4.2, safe: 1.2, pow: 1.35, jump: 1.5, leg: 3.5, arm: 5, // dégâts de chute = fall x (h - safe)^pow ; saut : on se suspend d'abord ; fractures
  warn: 0.6, margin: 1.25 // la branche craque à 60 % du point de rupture ; un PNJ ne grimpe que s'il a 25 % de souffle en trop
});
export const SITE_FR = Object.freeze({ tree: 'l\'arbre', dead: 'l\'arbre mort', pal: 'la palissade', wall: 'le rempart', tower: 'la tour', roof: 'le toit', rock: 'le rocher',
  stone: 'la pierre levée', ruin: 'le mur en ruine', prop: 'l\'obstacle', built: 'le mur', cliff: 'la falaise' });
// Toits : [hauteur de la rive (m), difficulté de la façade, charge du toit (kg, 0 = solide)]. Chaume et planches cèdent.
const ROOF = { shack: [2.3, 1.1, 110], cottage: [2.6, 1.15, 120], farm: [2.6, 1.15, 120], cabin: [2.6, 1.1, 0], house: [2.9, 1.3, 0], manor: [3.4, 1.4, 0], tavern: [3.2, 1.3, 0],
  tavern_port: [3.2, 1.3, 0], inn: [3.2, 1.3, 0], smithy: [3.6, 1.4, 0], stable: [2.6, 1.1, 120], herbalist: [2.8, 1.3, 0], black_market: [2.8, 1.3, 0], bathhouse: [3.8, 1.5, 0],
  prison: [3.2, 1.6, 0], barracks: [5.5, 1.6, 0], mill: [6, 1.5, 0], temple: [7.5, 2, 0] };
const TIER = [0.84, 0.96, 1.1];
const PROP = [[/fence/, 1.1], [/barrel|crate|tomb/, 1], [/woodpile|cart|log|bench|anvil/, 1.3], [/stall/, 2.4], [/well|shrine|brazier|barricade/, 1.8], [/pillar|ruin/, 2.2]];
const TREE = [[4.4, 95, 0.8], [4.4, 150, 0.8], [3, 50, 1]]; // par essence (0 résineux, 1 feuillu, 2 mort) : hauteur du modèle, charge d'une branche (kg), difficulté
const KG = { wolf: 45, boar: 90, bear: 260, stag: 150, wyrm: 900, cow: 500, horse: 450, pig: 120, sheep: 60, goat: 50, chicken: 2, eel: 3 }, WILD = ['wolf', 'boar', 'bear', 'stag'];
export const cellKey = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const K = cellKey;
const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }; // même tirage que gfx_flora : la hauteur lue est celle de l'arbre dessiné
const ALL = [...SETTLEMENTS, ...SITES], LOT = new Set();
for (const t of ALL) { for (const l of t.lots) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) LOT.add(K(l.x + i, l.y + j)); for (const f of t.farms || []) if (f.house) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) LOT.add(K(f.house.x + i, f.house.y + j)); }

const cell = (s, x, y) => (s.cellAt ? s.cellAt(x, y) : getCell(s.grid, x, y));
const mk = (k, h, grip, hold, cap, sheer) => ({ k, fr: SITE_FR[k], h: Math.round(h * 10) / 10, top: Math.round(h * 10) / 10, grip, hold, cap: cap | 0, sheer: !!sheer, town: -1 });

// Hauteur du sol d'une case, en mètres : s.heightAt(x, y) si le relief naturel est branché (relief.heightAt, fil voisin), sinon les
// terrasses de la grille (0,9 m par cran). Sans relief branché, aucune falaise : les terrasses se montent à pied.
export function groundAt(s, x, y) { if (s.heightAt) return s.heightAt(x, y); const v = cell(s, x, y); return (v & 15) === 4 ? 0 : 0.1 + ((v >> 12) & 3) * 0.9; }

// Poids d'un être chargé, en kg : son corps (gras, muscle) et tout ce qu'il porte. Une bête : le poids de son espèce.
export function massOf(s, i, n = getNpc(s, i, N)) {
  const e = s.ext[i];
  if (n.bitFlags & FL.BEAST) return Math.round((KG[(e && e.kind) || WILD[n.beastVar & 3]] || 80) * (0.7 + 0.15 * Math.min(2, n.stage | 0)));
  const kid = (n.ageLife & 7) < 2 ? 0.5 : 1;
  return Math.round((46 + (n.bodyFat | 0) * 0.17 + (n.bodyFitness | 0) * 0.1) * kid + (n.carryGrams | 0) / 1000);
}

// Mollesse du sol où l'on tombe (facteur sur les dégâts) : neige, labour, boue amortissent ; roche et pavé cassent.
export function landing(s, x, y) {
  const v = cell(s, x, y), surf = v & 15;
  return surf === 7 || surf === 5 || ((v >> 7) & 7) >= 5 || (s.season === 1 && surf === 0) ? 0.8 : surf === 3 || surf === 6 || surf === 9 || surf === 2 ? 1.15 : 1;
}

function wallAt(x, y) { // pan d'enceinte : la pièce de rempart la plus proche dit si c'est une tour, une courtine de pierre ou une palissade
  let t = null; for (const q of SETTLEMENTS) if (q.walls.length && Math.hypot(x - q.x, y - q.y) <= q.r + 5) { t = q; break; }
  if (!t) return mk('wall', 7.1, 2.4, 1, 0, true);
  let bd = 1e9, bk = 'wall', td = 1e9;
  for (const w of t.walls) { const d = Math.hypot(w.x - x, w.y - y); if (w.k === 'tower') { if (d < td) td = d; } else if (w.k !== 'gate' && d < bd) { bd = d; bk = w.k; } }
  const o = td <= 1.5 ? mk('tower', 7.9, 2.6, 1, 0, true) : bk === 'pal' ? mk('pal', 3.1, 1.6, 0, 0, false) : mk('wall', 7.1, 2.4, 1, 0, true);
  o.town = t.id; return o;
}

function propAt(x, y) { // mobilier de bourg : clôture, tonneau, étal, puits… (hauteur du modèle)
  let key = '', bd = 1.2;
  for (const t of ALL) {
    if (Math.hypot(x - t.x, y - t.y) > (t.r || 8) + 16) continue;
    for (const p of t.props) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; key = p.k; } }
    for (const f of t.farms || []) for (const q of f.fence || []) if (Math.round(q[0]) === x && Math.round(q[1]) === y) key = 'fence';
  }
  let h = 1.2; for (const [re, v] of PROP) if (re.test(key)) { h = v; break; }
  return mk('prop', h, h > 1.6 ? 1 : 0.7, 1, 0, false);
}

function treeAt(s, x, y, town) {
  const h1 = hc(x, y, 11), h2 = hc(x, y, 12), h3 = hc(x, y, 13);
  if (town) { const o = mk('tree', 3.4 * (0.85 + h2 * 0.4), 0.8, 1, 90 * (0.85 + h2 * 0.4), false); o.top = Math.round(o.h * CLIMB.perch * 10) / 10; return o; } // fruitier de verger
  const b = sampleBiome(s.grid.seed, x, y, B), ft = featAt(s.grid.seed, x, y), grove = !!ft && ft.k === FEAT.GROVE, burnt = !!ft && ft.k === FEAT.BURN;
  const sp = burnt ? 2 : grove ? 1 : treeSpecies(b, h1), k = (0.85 + h2 * 0.6) * (grove ? 1.55 : 1), T = TREE[sp];
  const o = mk(sp === 2 ? 'dead' : 'tree', T[0] * k * (0.9 + h3 * 0.45), T[2], 1, T[1] * k * k, false);
  o.top = Math.round(o.h * CLIMB.perch * 10) / 10; // on s'installe à la fourche, pas à la cime
  if (s.up && s.up.snap[K(x, y)]) { o.top = Math.min(o.top, s.up.snap[K(x, y)]); o.cap = Math.round(o.cap * 0.6); } // branche déjà cassée : on monte moins haut
  return o;
}

// La prise qu'offre la case pleine (x, y) : { k, fr, h (hauteur), top (où l'on s'arrête), grip (difficulté), hold, cap (kg), sheer, town }.
// null : case libre, eau, ou chose qu'on ne grimpe pas (feu, porte).
export function siteAt(s, x, y) {
  const v = cell(s, x, y), surf = v & 15, cover = (v >> 10) & 3, occ = (v >> 20) & 1, tc = townCell(x, y);
  if (surf === 4) return null;
  const sidx = v >>> 24, st = sidx && (v >> 20) & 3 && s.structures ? s.structures[sidx - 1] : null;
  if (st) {
    if (st.broken || /^(door|campfire|drop|trap|marker|roof|field)/.test(st.kind)) return null;
    return /^(wall|palisade|tower|gate)/.test(st.kind) ? mk('built', 3, st.kind === 'wall_stone' ? 1.5 : 1.2, 1, 0, false) : mk('prop', /fence/.test(st.kind) ? 1.1 : 1, 0.7, 1, 0, false);
  }
  if (!occ) return null;
  if (tc === TC.WALL) return wallAt(x, y);
  const r = roomAt(x, y);
  if (r || (tc && LOT.has(K(x, y)))) {
    const R = ROOF[r ? r.type : 'house'] || ROOF.house, t = r ? SETTLEMENTS[r.town] : null, stone = !!t && t.style === 'stone';
    const h = R[0] * (r && R[0] < 5 ? TIER[r.tier] || 1 : 1), o = mk('roof', h, R[1] + (stone ? 0.15 : 0), 1, R[2], h >= CLIMB.sheer);
    o.town = r ? r.town : -1; o.room = r ? r.id : 0; return o;
  }
  if (cover === 2) return treeAt(s, x, y, !!tc);
  if (tc && townSolid(x, y)) return propAt(x, y);
  const ft = tc ? null : featAt(s.grid.seed, x, y), h3 = hc(x, y, 13);
  if (ft && ft.k === FEAT.STONES) return mk('stone', 2.4 + h3 * 0.8, 1.5, 1, 0, false);
  if (ft && ft.k === FEAT.RUIN) return mk('ruin', 2.3, 1.1, 1, 130, false);
  return mk('rock', 1.4 + h3 * 1.1, 0.9, 1, 0, false); // chaos rocheux, tanière, bloc isolé
}

// Paroi que l'on affronte en allant de (x0, y0) vers la case voisine (x, y) : la prise de la case pleine, ou la falaise entre deux cases libres.
export function faceAt(s, x0, y0, x, y) {
  const o = siteAt(s, x, y); if (o) return o;
  if (!s.heightAt || (cell(s, x, y) & 15) === 4) return null;
  const d = groundAt(s, x, y) - groundAt(s, x0, y0);
  if (Math.abs(d) < CLIMB.ledge) return null;
  const c = mk('cliff', Math.abs(d), 1.4, 1, 0, Math.abs(d) > CLIMB.cliffMax); c.dir = Math.sign(d); return c;
}
