// www/src/fodder.js — Le foin des bêtes domestiques (pur, headless). Vaches, chevaux, chèvres et moutons broutent à la belle
// saison ; l'hiver (10 jours) l'herbe est sous la neige et ils mangent le foin que les fermiers de leur bourg ont fauché l'été.
// Rien ne sort de nulle part : la réserve d'un bourg (s.w.fd[id]) monte avec ses fermiers vivants (moins en sécheresse) jusqu'à
// un hiver et demi de rations, puis descend tant qu'il gèle. Plus de foin : les bêtes maigrissent (needs.js), le bourg le sait.
// Le héros (ou un PNJ) qui fauche garde son foin au sac : il le donne à une bête, ou le dépose à la grange d'un bourg (deliverHay).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { worldOf, transientOf } from './climate.js';
import { SETTLEMENTS } from './settlement.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const RATION = Object.freeze({ cow: 1, horse: 1, goat: 0.3, sheep: 0.3 }); // bottes de foin par jour d'hiver
export const FODDER = Object.freeze({ MOW: 2.4, DRY: 0.45, WINTER: 10, SPARE: 1.5, FARMER: 5 }); // botte / fermier / jour ; sécheresse ; réserve visée

// Bourg d'attache d'une bête domestique (ferme, écurie, attelage, monture), -1 pour une bête sauvage ou un compagnon du héros.
export function barnOf(s, e) {
  if (!e || !RATION[e.kind] || e.follow || e.tamed) return -1;
  if (e.farm !== undefined) return e.farm;
  if (e.town !== undefined) return e.town;
  const h = e.home; if (!h) return -1;
  let best = -1, bd = 1e9;
  for (const t of SETTLEMENTS) { const d = Math.hypot(t.x - h[0], t.y - h[1]) - t.r; if (d < bd) { bd = d; best = t.id; } }
  return bd < 40 ? best : -1;
}
const r1 = (v) => Math.round(v * 10) / 10;
export const hayOf = (s, id) => (worldOf(s).fd || {})[id] || 0;
// La grange du bourg est-elle vide cet hiver ? (calculé chaque jour ; faux tant qu'aucun jour n'est passé depuis le chargement)
export const hayShort = (s, id) => !!(s.wt && s.wt.noHay && s.wt.noHay[id]);

// Un jour passe : fenaison l'été, rations l'hiver. Retourne { made, eaten, short } pour les tests et le soak.
export function stepFodderDay(s) {
  const W = worldOf(s), fd = W.fd || (W.fd = {}), winter = s.season === 1, eat = {}, hands = {}, out = { made: 0, eaten: 0, short: 0 };
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const e = s.ext[i]; if (!e) continue;
    if (n.bitFlags & FL.BEAST) { const t = barnOf(s, e); if (t >= 0) eat[t] = (eat[t] || 0) + RATION[e.kind]; }
    else if (e.cls === FODDER.FARMER && e.town !== undefined && e.site === undefined && !(n.bitFlags & FL.HOSTILE)) hands[e.town] = (hands[e.town] | 0) + 1;
  }
  const tw = transientOf(s), no = tw.noHay || (tw.noHay = {}), dry = (W.cl && W.cl.dry | 0) > 0, goal = {}, buy = {};
  for (const k in eat) goal[k] = eat[k] * FODDER.WINTER * FODDER.SPARE;
  for (const k in eat) if (!hands[k]) { const f = supplier(+k, hands); if (f >= 0) { buy[k] = f; goal[f] = (goal[f] || 0) + goal[k]; } } // sans fermiers : foin troqué au bourg fermier le plus proche
  for (const k of new Set([...Object.keys(eat), ...Object.keys(fd)])) {
    let st = fd[k] || 0; const need = eat[k] || 0;
    if (!winter) { // fenaison : les fermiers fauchent les prés jusqu'à la réserve d'un hiver et demi (et celle de leurs clients)
      const make = Math.min((hands[k] | 0) * FODDER.MOW * (dry ? FODDER.DRY : 1), Math.max(0, (goal[k] || 0) - st));
      st += make; out.made += make; no[k] = 0;
    } else if (st >= need) { st -= need; out.eaten += need; no[k] = 0; }
    else { out.eaten += st; st = 0; if (!no[k]) s.events.push({ t: 'hay_short', town: +k, tick: s.tick }); no[k] = 1; out.short++; }
    if (st > 0.05) fd[k] = r1(st); else delete fd[k];
  }
  if (!winter) for (const k in buy) { // la charrette du foin : du fermier au client, sans entamer la réserve du fermier
    const f = buy[k], spare = (fd[f] || 0) - (eat[f] || 0) * FODDER.WINTER * FODDER.SPARE, q = Math.min(spare, goal[k] - (fd[k] || 0));
    if (q >= 1) { fd[f] = r1(fd[f] - q); fd[k] = r1((fd[k] || 0) + q); out.sold = (out.sold || 0) + q; }
  }
  return out;
}
function supplier(id, hands) { // bourg fermier le plus proche (SETTLEMENTS ne dépend pas de la graine)
  const t0 = SETTLEMENTS.find((t) => t.id === id); if (!t0) return -1;
  let best = -1, bd = 1e9;
  for (const t of SETTLEMENTS) if (hands[t.id] && t.id !== id) { const d = Math.hypot(t.x - t0.x, t.y - t0.y); if (d < bd) { bd = d; best = t.id; } }
  return best;
}

// Foin du sac déposé à la grange du bourg `id` (fauché par le héros ou un PNJ). Rend la quantité déposée.
export function deliverHay(s, idx, id) {
  const e = s.ext[idx], q = (e && e.inv && e.inv.hay) | 0; if (q <= 0 || id < 0) return 0;
  const fd = worldOf(s).fd || (worldOf(s).fd = {}); fd[id] = r1((fd[id] || 0) + q); e.inv.hay = 0;
  if (s.wt && s.wt.noHay) s.wt.noHay[id] = 0;
  return q;
}
