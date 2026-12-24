// www/src/need_self.js — Les besoins propres des habitants (pur, 0 DOM/Three/aléa), branchés sur world_quests.needsOf. Un habitant ne
// demande que ce qu'il ne peut pas se procurer seul, et il s'en sert lui-même (need_use.js) : sa maison prend l'eau et le marché n'a
// plus de planches (ou il n'a pas de quoi les payer) ; il n'a pas de toit et une maison vide du bourg attend d'être remise debout ;
// l'herboriste n'a plus d'herbes et un voisin, qu'il nomme, brûle de fièvre ; le roulier roule sur une roue de fortune et le charron
// n'a plus une planche. Pas de besoin sans cause : réparée, logé, guéri, la demande disparaît le lendemain (cache des besoins).
// Besoin = celui de world_quests (id, k, town, giver, kind, key, n, rw, pay, say, ti) + use (à quoi ça sert) + tg (lot, malade, charrette).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, goodPrice, GOODS } from './economy.js';
import { wearOf, ownsLot, ENTROPY, lotKey } from './entropy.js';
import { cartsOf } from './caravan.js';
import { sickIn } from './need_why.js';
import { shortName } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, N = {}, PL = GOODS.indexOf('plank'), HB = GOODS.indexOf('herb');
export const SELF = Object.freeze({ settle: 4, herb: 2, cart: 3, wheel: 60, max: 3, min: 2, most: 5 });
const NOT = new Set(['soldier', 'captain', 'watch', 'scout', 'carter', 'child', 'site', 'king']); // logés par leur caserne, leur poste, leur attelage
const lk = (h) => h[0] * 4096 + h[1];
const of = (T) => (T.name.startsWith('Les ') ? 'des ' + T.name.slice(4) : 'de ' + T.name);
const short = (t, n, cu, price) => t.g[PL] < n + 1 || cu < price; // le marché n'en a pas, ou lui n'a pas de quoi les payer

// Maisons occupées ou promises (habitants vivants, et sans-toit qui ont déjà les planches pour un lot).
function taken(s) {
  const H = new Set();
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(getNpc(s, i, N).bitFlags & FL.ALIVE)) continue;
    if (e.house) H.add(lk(e.house)); if (e.nu && e.nu[0] === 'settle') H.add(e.nu[1]);
  }
  return H;
}
// Maisons vides du bourg (ni habitées, ni promises, ni atelier, ni acte du héros) : clés de lot, les moins abîmées d'abord.
export function vacantOf(s, town, H = taken(s)) {
  const T = SETTLEMENTS[town]; if (!T || !(T.r > 0)) return [];
  const out = [];
  for (const l of T.lots || []) { if ((l.kind !== 'house' && l.kind !== 'shack') || l.loc || l.use) continue; const k = lotKey(l); if (!H.has(k) && !ownsLot(s, k) && wearOf(s, k) < ENTROPY.ruin) out.push(k); } // l.use : atelier, grenier, grange (town_use.js), pas un logis
  return out.sort((a, b) => wearOf(s, a) - wearOf(s, b));
}
// Planches pour remettre en état un lot d'usure w (une planche rend ENTROPY.plank) ; une maison close en demande SELF.settle.
const planks = (w, lo = SELF.min) => Math.max(lo, Math.min(SELF.most, Math.ceil(w / ENTROPY.plank)));

// Besoins propres de tous les bourgs. sc = world_quests.scan (habitants adultes par bourg et par métier).
export function selfNeeds(s, sc) {
  const out = [], one = new Set(), H = taken(s);
  const add = (k, town, giver, d) => { if (giver < 0 || one.has(giver)) return false; one.add(giver); out.push({ id: k + ':' + town + ':' + d.tg, k, town, giver, kind: 'fetch', ...d }); return true; };
  for (const T of SETTLEMENTS) {
    const id = T.id, t = T.r > 0 ? townOf(s, id) : null, b = sc.by[id]; if (!t || !b) continue;
    let c = 0;
    // l'herboriste sans herbes, un voisin malade
    for (const i of b.herbalist || []) {
      const e = s.ext[i]; if (e.nu || (e.inv.herb | 0) >= SELF.herb || t.g[HB] >= SELF.herb) continue;
      const j = sickIn(s, id, i); if (j < 0) break; const nm = shortName(getNpc(s, j, {}), s.ext[j]);
      if (add('remedy', id, i, { key: 'herb', n: SELF.herb, rw: 8, pay: 'giver', use: 'remedy', tg: j, ti: 'La fièvre',
        say: `${nm} brûle de fièvre, je n'ai plus une herbe et le marché non plus. Cueille-m'en ${SELF.herb} : je lui prépare la tisane moi-même.` })) c++;
      break;
    }
    // sa maison prend l'eau
    for (const r in b) { if (NOT.has(r) || c >= SELF.max) continue;
      for (const i of b[r]) {
        const e = s.ext[i]; if (!e.house || e.nu || c >= SELF.max) continue;
        const key = lk(e.house), w = wearOf(s, key); if (w < ENTROPY.worn || w >= ENTROPY.ruin) continue;
        const n = planks(w), cu = getNpc(s, i, N).copper | 0; if ((e.inv.plank | 0) >= n || !short(t, n, cu, goodPrice(s, id, PL) * n)) continue; // il a de quoi, ou il les achète
        if (add('mend', id, i, { key: 'plank', n, rw: n * 4, pay: 'giver', use: 'mend', tg: key, ti: 'Le toit qui fuit',
          say: `Ma maison prend l'eau et ${t.g[PL] < n + 1 ? 'le marché n\'a plus une planche' : 'je n\'ai pas de quoi payer les planches'}. Apporte-m'en ${n} : je la répare moi-même.` })) c++;
      }
    }
    // pas de toit à soi : une maison vide attend (une demande par bourg et par jour)
    const V = vacantOf(s, id, H);
    if (V.length && c < SELF.max) for (const r in b) { if (NOT.has(r)) continue;
      const i = b[r].find((j) => !s.ext[j].house && s.ext[j].cart === undefined && !s.ext[j].nu && !one.has(j)); if (i === undefined) continue;
      const lot = V[0], n = planks(wearOf(s, lot), SELF.settle), cu = getNpc(s, i, N).copper | 0;
      if (!short(t, n, cu, goodPrice(s, id, PL) * n)) continue;
      if (add('settle', id, i, { key: 'plank', n, rw: n * 4, pay: 'town', use: 'settle', tg: lot, ti: 'Un toit à soi',
        say: `Je n'ai pas de toit à moi. Une maison vide ${of(T)} n'attend que ${n} planches pour le toit et les volets : apporte-les-moi, je la remets debout moi-même et j'y habite.` })) break;
    }
  }
  // le roulier et sa roue (planches du bourg de l'attelage)
  for (const c of cartsOf(s)) {
    const i = c.drv; if (!(i >= 0) || one.has(i) || !(c.wh >= 1 || (c.wr || 0) >= SELF.wheel)) continue;
    const e = s.ext[i], t = townOf(s, c.own); if (!e || e.nu || !t || t.g[PL] >= SELF.cart || (e.inv && (e.inv.plank | 0) >= SELF.cart) || !(getNpc(s, i, N).bitFlags & FL.ALIVE)) continue;
    add('cart', c.own, i, { key: 'plank', n: SELF.cart, rw: 10, pay: 'giver', use: 'cart', tg: c.id, ti: 'La roue de fortune',
      say: c.wh ? `Je roule sur une roue de fortune et le charron n'a plus une planche. Apporte-m'en ${SELF.cart} : je refais la roue moi-même, au bord du chemin.`
        : `Mes roues sont usées jusqu'au moyeu et le charron n'a plus une planche. Apporte-m'en ${SELF.cart} : je les reprends moi-même.` });
  }
  return out;
}
