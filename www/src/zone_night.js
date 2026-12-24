// www/src/zone_night.js — Le vampire des Ruines (Z4), hors de vue du héros (pur, 0 DOM/Three ; aléa = graine). Il dort le jour dans sa
// crypte ; la nuit, la soif le mène aux troupeaux d'un bourg, sinon aux dormeurs, sinon au gibier des hauteurs. Il ne tue pas ce qui le
// nourrit : la bête saignée s'affaiblit (et en meurt si on la saigne trop), le dormeur se réveille blême. Sans rien à boire, il dépérit.
// Sa crypte est-elle près d'une bouche du réseau souterrain (under_road.js : stepBlood.way) ? Une nuit sur trois, il ressort au Foyer.
// Le soleil le brûle : surpris hors de sa crypte en plein jour, il y laisse sa peau (stepBlood). Près du héros, c'est beast_mood (humeur
// « blood » : il attaque la nuit, fuit le jour et le feu) et eco_hunt qui le mènent, comme toute bête.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { FAUNA, nightOut } from './fauna.js';
import { setState, note, tally } from './causes.js';
import { slay, inView } from './cause_acts.js';

const FL = MATH_CAPS.FLAGS, N = {};
// thirst : soif par heure (entière : la faim est un octet, une fraction s'y perd) ; at : soif qui le fait sortir ; stock, sleep, game : portées (cases) des troupeaux, des dormeurs, du gibier ;
// odds : chances (%) par heure de nuit ; sip : ce que vaut une bête, un dormeur ; cut : part de PV prise ; low : part sous laquelle une
// bête saignée ne se relève pas ; sun : part de PV brûlée par heure de jour ; crypt : cases autour de la crypte où il est à l'abri ; under : une nuit sur tant, il prend le souterrain.
export const BLOOD = Object.freeze({ thirst: 1, at: 90, stock: 130, sleep: 170, game: 80, odds: 45, sip: Object.freeze([150, 110]), cut: 0.3, low: 0.3, floor: 0.45, sun: 0.2, crypt: 3, under: 3 });

function drink(s, g, pts) { for (const i of g.ids) setNpc(s, i, { hunger: Math.max(0, getNpc(s, i, N).hunger - pts / g.n) }); g.hun = Math.max(0, g.hun - pts / g.n); }

function bleed(s, g, q) { // une bête du groupe q : affaiblie, ou morte si elle l'était déjà trop
  const v = slay.prey(s, q.ids).pop(); if (v === undefined) return false;
  const n = getNpc(s, v, N), hp = Math.round(n.hp - n.maxHp * BLOOD.cut);
  if (hp < n.maxHp * BLOOD.low) { slay(s, v, 'raid', g.id, false); q.ids = q.ids.filter((i) => i !== v); q.n--; } else setNpc(s, v, { hp });
  drink(s, g, BLOOD.sip[0]); return true;
}
function sleeper(s, id, h) { // un adulte du bourg, chez lui, assez bien portant : le plus vaillant ne se réveille pas non plus
  let best = -1, bv = -1;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || i === s.playerIdx || e.follow) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE) || (n.ageLife & 7) < 3 || n.hp < n.maxHp * 0.8 || inView(s, n.gridX, n.gridY)) continue;
    const v = hash2D(i, h, s.seed ^ 0xb100) >>> 0; if (v > bv) { bv = v; best = i; }
  }
  return best;
}
const dist = (g, x, y) => Math.hypot(x - g.x, y - g.y);

function prowl(s, g, r, I, h) { // une nuit de soif : le troupeau le plus proche, sinon les dormeurs, sinon le gibier. Rend 1 s'il a bu.
  let q = null, bd = BLOOD.stock;
  for (const o of I.G.values()) if (o.farm !== undefined && o.n && o.sp !== 'chicken' && !inView(s, o.x, o.y)) { const d = dist(g, o.x, o.y); if (d < bd) { bd = d; q = o; } }
  let T = null, td = BLOOD.sleep; for (const t of SETTLEMENTS) if (t.r > 0) { const d = dist(g, t.x, t.y) - t.r; if (d < td) { td = d; T = t; } }
  const U = (hash2D(g.id, s.day, s.seed ^ 0xb15) >>> 0) % BLOOD.under ? null : stepBlood.way(s, g.x, g.y); if (U) { T = U; q = null; } // par les galeries, jusqu'aux dormeurs des bas-fonds
  if ((hash2D(g.id, h, s.seed ^ 0xb10d) >>> 0) % 100 >= BLOOD.odds) return 0;
  if (q && (!T || (hash2D(g.id, h, 0xb1) >>> 0) % 3) && bleed(s, g, q)) { setState(s, g.id, 'raid', ['t', q.farm]); note(s, 'raid', g.id, { town: q.farm, prey: q.sp, x: q.x, y: q.y }); tally(s, g.id, 0.5); return 1; }
  const v = T ? sleeper(s, T.id, h) : -1;
  if (v >= 0) { const n = getNpc(s, v, N); setNpc(s, v, { hp: Math.max(Math.round(n.maxHp * BLOOD.floor), Math.round(n.hp - n.maxHp * BLOOD.cut)), moral: Math.max(0, n.moral - 15) }); drink(s, g, BLOOD.sip[1]); setState(s, g.id, 'sleepers', ['t', T.id]); note(s, 'bite', g.id, { town: T.id, who: v }); tally(s, g.id, 1); return 1; }
  const P = FAUNA.vampire.prey; let w = null; bd = BLOOD.game;
  for (const o of I.G.values()) if (o.farm === undefined && o.n > 1 && !o.hum && (P.includes(o.sp) || o.sp === 'stag') && !inView(s, o.x, o.y)) { const d = dist(g, o.x, o.y); if (d < bd) { bd = d; w = o; } }
  if (w && bleed(s, g, w)) { setState(s, g.id, 'hunt', ['g', w.id]); return 1; }
  if (g.hun >= 170) setState(s, g.id, 'starve');
  return 0;
}

// Une heure pour tous les vampires du registre. Retourne le nombre de fois où l'on a bu.
export function stepBlood(s, I, R, hour) {
  const night = nightOut(hour * 60), h = s.day * 24 + hour; let k = 0;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || r.k !== 'vampire' || !g.n) continue;
    for (const i of g.ids) {
      const n = getNpc(s, i, N), out = n.gridX > -1024 && Math.max(Math.abs(n.gridX - g.x), Math.abs(n.gridY - g.y)) > BLOOD.crypt, near = inView(s, n.gridX, n.gridY); setNpc(s, i, { hunger: Math.min(250, n.hunger + BLOOD.thirst) });
      if (night || hour < 7 || hour > 18 || !out) continue;
      if (!near) { setNpc(s, i, { gridX: g.x, gridY: g.y }); continue; } // l'aube : il a regagné sa crypte
      const hp = Math.round(n.hp - n.maxHp * BLOOD.sun); if (hp > 0) setNpc(s, i, { hp }); else slay(s, i, 'sun', -1, false); // pris au jour sous les yeux du héros : il brûle
    }
    g.hun = Math.min(250, g.hun + BLOOD.thirst);
    if (g.near) continue;
    if (!night) { if (r.st !== 'starve') setState(s, g.id, 'den'); continue; }
    if (g.hun >= BLOOD.at) k += prowl(s, g, r, I, h);
  }
  return k;
}
stepBlood.way = () => null; // le souterrain : under_road.js y met le bourg de l'autre bout
