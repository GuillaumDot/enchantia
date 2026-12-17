// www/src/need_why.js — La cause réelle d'une étape de quête de métier (pur, 0 DOM/Three/aléa). Une étape « rapporter » ou « livrer »
// (quest_data.CHAINS, champ why) n'est proposée que si le monde la justifie ce jour : le froid qui vient pour les fourrures, un malade
// nommé pour les herbes, un blessé pour le baume, la maison du marchand qui prend l'eau, le marché qui manque de cuir, de viande, de
// minerai ou de bois, un bourg qui n'a plus de blé quand le nôtre en regorge (livraison). whyOf rend le contexte (cible, réplique,
// chargement) que quests.questOffer pose sur la quête ; null tant que la cause n'existe pas. need_use.js dit à quoi l'objet sert ensuite.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, GOODS } from './economy.js';
import { wearOf, ENTROPY } from './entropy.js';
import { illOf } from './body.js';
import { frozen } from './climate.js';
import { floraSeason } from './pasture.js';
import { shortName } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = (k) => GOODS.indexOf(k);
export const WHY = Object.freeze({ sick: 3, hurt: 0.6, far: 30, reach: 420, lack: 3, keep: 3, units: 3 });
export const GOOD_FR = Object.freeze(['blé', 'pain', 'viande', 'poisson', 'bière', 'bois', 'planches', 'minerai', 'fer', 'outils', 'étoffes', 'herbes', 'charbon']);
const TRADE_GOODS = { merchant: ['grain', 'bread', 'fish', 'ale', 'cloth', 'herb'].map(G), smith: ['iron', 'tool'].map(G) };
const home = (e) => (e && e.town !== undefined && e.site === undefined ? e.town : -1);
const lk = (h) => h[0] * 4096 + h[1];

// Le plus mal en point du bourg (malade de sévérité >= WHY.sick, ou blessé sous WHY.hurt de ses PV si hurt) ; -1 si personne.
export function sickIn(s, town, not = -1, hurt = false) {
  let best = -1, bw = 0;
  for (let j = 0; j < s.npcCount; j++) {
    const e = s.ext[j]; if (j === not || j === s.playerIdx || !e || e.town !== town) continue;
    const o = getNpc(s, j, N); if (!(o.bitFlags & FL.ALIVE) || o.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER)) continue;
    const w = hurt ? (o.hp < o.maxHp * WHY.hurt || o.injuryFlags & 32 ? 2 - o.hp / Math.max(1, o.maxHp) : 0) : illOf(o).sev >= WHY.sick ? illOf(o).sev : 0;
    if (w > bw) { bw = w; best = j; }
  }
  return best;
}
const nameOf = (s, j) => shortName(getNpc(s, j, {}), s.ext[j]);

// Où porter un chargement du bourg `from` : le bourg (assez loin, à portée de route) qui manque le plus d'un bien dont nous avons
// trop. -> { gd: [bien, unités, de, vers], T, dist } ou null. goods : indices dans economy.GOODS.
export function tradeFor(s, from, goods, x, y, units = WHY.units) {
  const src = townOf(s, from); if (!src) return null;
  let best = null, bs = 0;
  for (const T of SETTLEMENTS) {
    if (!(T.r > 0) || T.id === from) continue;
    const dist = Math.hypot(T.x - x, T.y - y); if (dist <= WHY.far || dist > WHY.reach) continue;
    const dst = townOf(s, T.id); if (!dst) continue;
    for (const k of goods) {
      if (src.g[k] < units + WHY.keep || dst.g[k] >= Math.max(WHY.lack, (dst.pop || 0) / 4)) continue; // il faut en avoir de trop, et qu'eux en manquent
      const sc = (src.g[k] - dst.g[k]) / (1 + dist / 200); if (sc > bs) { bs = sc; best = { gd: [k, units, from, T.id], T, dist }; }
    }
  }
  return best;
}

// Contexte de l'étape d pour le commanditaire i : {} ou { tg, say, gd, x, y, r, place, dist } ; null si la cause n'existe pas.
export function whyOf(s, i, d) {
  if (!d.why) return {};
  const n = getNpc(s, i, {}), e = s.ext[i] || {}, tn = home(e), t = tn >= 0 ? townOf(s, tn) : null;
  switch (d.why) {
    case 'cold': return floraSeason(s) >= 2 || frozen(s) ? {} : null; // l'automne, l'hiver : couvrir la maisonnée
    case 'sick': case 'hurt': {
      if (tn < 0) return null; const j = sickIn(s, tn, i, d.why === 'hurt'); if (j < 0) return null;
      const nm = nameOf(s, j);
      return { tg: j, say: d.why === 'sick' ? `${nm} brûle de fièvre et je n'ai plus d'herbes. Cueille-m'en ${d.n} : je lui porterai la tisane moi-même.`
        : `${nm} est mal en point, ses plaies ne se ferment pas. Il me faut ${d.n} pots de miel pour le baume, je le soignerai moi-même.` };
    }
    case 'mend': { // sa maison prend l'eau
      if (!e.house) return null; const key = lk(e.house), w = wearOf(s, key); if (w < ENTROPY.worn || w >= ENTROPY.ruin) return null;
      return { tg: key, say: `Ma maison prend l'eau. Apporte-moi ${d.n} ${d.key === 'stone' ? 'pierres pour le mur' : 'planches'} : je la répare moi-même.` };
    }
    case 'trade': {
      if (tn < 0) return null; const r = tradeFor(s, tn, TRADE_GOODS[d.job || 'merchant'], n.gridX, n.gridY, d.u || WHY.units); if (!r) return null;
      const k = r.gd[0];
      return { gd: r.gd, pk: r.T.key, x: r.T.x, y: r.T.y, r: Math.max(5, (r.T.r || 3) + 1), place: r.T.name, dist: r.dist,
        say: `${r.T.name} n'a plus de ${GOOD_FR[k]}, et nos réserves en regorgent. Porte-leur ce chargement de ${GOOD_FR[k]} : on te paiera à l'arrivée.` };
    }
    case 'stock': return t && t.g[G(d.good || 'cloth')] < (d.low || 8) ? {} : null; // le marché du bourg en manque
    case 'food': return t && (t.want >= 1 || t.g[G('meat')] < Math.max(4, (t.pop || 0) / 3)) ? {} : null;
    case 'ore': return t && t.g[G('ore')] < 6 ? {} : null;
    case 'fuel': return t && (frozen(s) || t.g[G('wood')] < Math.max(10, (t.pop || 0) * 3)) ? {} : null;
    case 'hungry': return t && (t.want >= 1 || t.g[G('meat')] < 4) ? {} : null; // les rations de la garde sortent du marché
    case 'study': return {}; // le savant étudie : c'est son métier
  }
  return null;
}
