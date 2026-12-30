// www/src/yard_use.js — Ce que le héros fait à la réserve du bourg (pur, 0 DOM/Three/aléa) : lire les tas, vendre ce qu'il apporte au prix du jour, se servir.
// Vendre : le bourg paie de sa caisse, un peu sous le cours ; caisse vide, il prend quand même et s'en souvient. Se servir sans payer, c'est voler le bourg.
//   yardAt(s, p)               geste { kind: 'world', sub: 'yard', menu, text } ou null (interact_world.findWorldAction)
//   useYard(s, idx, it, opt)   'sell:log', 'take:wood'… -> { ok, text }
import { yardOf, pilesOf, yardStone, yardState } from './town_yard.js';
import { SETTLEMENTS } from './settlement.js';
import { GOODS, goodPrice, townOf, townTake } from './economy.js';
import { getNpc, setNpc } from './state.js';
import { commit } from './repute.js';
import { emitSound } from './npc_sense.js';

export const YUSE = Object.freeze({ cut: 0.7, lot: 8, take: 2, stone: 1, tire: 3 }); // part du cours payée ; pièces par vente ; prises d'un coup ; prix d'une pierre ; fatigue
const FROM = { log: 'wood', plank: 'plank', stone: 'stone', wheat: 'grain', ore_iron: 'ore', charcoal: 'coal', ore_coal: 'coal' }, TO = { wood: 'log', plank: 'plank', stone: 'stone', grain: 'wheat', ore: 'ore_iron', coal: 'charcoal' };
const FR = { wood: ['bûche', 'bûches'], plank: ['planche', 'planches'], stone: ['pierre', 'pierres'], grain: ['mesure de grain', 'mesures de grain'], ore: ['minerai', 'minerais'], coal: ['charbon', 'charbons'], ale: ['tonneau de bière', 'tonneaux de bière'], fish: ['caque de poisson', 'caques de poisson'], cloth: ['ballot', 'ballots'], tool: ['outil', 'outils'] }, N = {}; // une, plusieurs
const say = (k, n) => `${n} ${FR[k][n > 1 ? 1 : 0]}`, price = (s, id, k) => (k === 'stone' ? YUSE.stone : goodPrice(s, id, GOODS.indexOf(k))) * YUSE.cut;

function near(s, x, y) { // la cour à un pas : { id, k (denrée du tas le plus proche) }
  const M = s.wt && s.wt.yards; if (!M) return null; for (const Y of M.values()) {
    if (!Y || Math.max(Math.abs(Y.x - x), Math.abs(Y.y - y)) > 7) continue; let b = null, bd = 1.6; for (const c of Y.cells) { const d = Math.hypot(c[0] - x, c[1] - y); if (d < bd) { bd = d; b = c; } } if (!b) continue;
    const q = pilesOf(s, Y.id).find((o) => o.x === b[0] && o.y === b[1]); return { id: Y.id, k: q ? q.k : '', x: b[0], y: b[1], d: bd };
  } return null;
}
export function yardAt(s, p) {
  const b = near(s, p.gridX, p.gridY); if (!b) return null; const e = s.ext[s.playerIdx], inv = (e && e.inv) || {}, T = SETTLEMENTS[b.id], S = yardState(s, b.id), menu = [];
  for (const it in FROM) { const n = Math.min(YUSE.lot, inv[it] | 0); if (n > 0 && menu.length < 3) menu.push({ k: 'sell:' + it, label: `Vendre ${say(FROM[it], n)} (${Math.max(1, Math.round(n * price(s, b.id, FROM[it])))} c)` }); }
  if (TO[b.k]) menu.push({ k: 'take:' + b.k, label: `Prendre ${say(b.k, YUSE.take)} (vol)` });
  const L = pilesOf(s, b.id).slice(0, 5).map((q) => say(q.k, Math.floor(q.q))); menu.push({ k: 'leave', label: 'Laisser' });
  return { kind: 'world', sub: 'yard', label: 'Réserve …', x: b.x, y: b.y, id: b.id, menu, text: `Réserve de ${T.name} : ${L.join(', ') || 'vide'}.${S[1] <= 0 ? ' Le front de la carrière est épuisé, on en cherche un autre.' : ''}${T.spots && T.spots.lumber && S[2] < 120 ? ' La coupe est presque rase.' : ''}` };
}
export function useYard(s, idx, it, opt) {
  const n = getNpc(s, idx, N), b = near(s, n.gridX, n.gridY), e = s.ext[idx], [act, k] = String(opt || '').split(':'); if (!b || b.id !== it.id) return { ok: false, text: 'Trop loin.' }; const t = townOf(s, b.id);
  if (act === 'sell' && FROM[k]) {
    const g = FROM[k], c = Math.min(YUSE.lot, e.inv[k] | 0); if (!c) return { ok: false, text: 'Ton sac est vide.' }; const due = Math.max(1, Math.round(c * price(s, b.id, g))), pay = Math.min(due, Math.floor(t.c)); e.inv[k] -= c; if (!(e.inv[k] > 0)) delete e.inv[k];
    if (g === 'stone') yardStone(s, b.id, -c); else townTake(s, b.id, g, -c); t.c -= pay; setNpc(s, idx, { copper: n.copper + pay }); s.events.push({ t: 'yard', k: 'give', good: g, n: c, town: b.id, x: b.x, y: b.y, idx, tick: s.tick }); emitSound(s, b.x, b.y, 6, 'work', idx);
    return { ok: true, text: `Tu ranges ${say(g, c)}. ${pay ? `+ ${pay} cuivre${pay > 1 ? 's' : ''}` : 'La caisse du bourg est vide : on te remercie.'}` };
  }
  if (act === 'take' && TO[k]) {
    const c = k === 'stone' ? yardStone(s, b.id, YUSE.take) : townTake(s, b.id, k, YUSE.take) ? YUSE.take : 0; if (!c) return { ok: false, text: 'Il n\'y a plus rien à prendre.' }; e.inv[TO[k]] = (e.inv[TO[k]] | 0) + c; setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + YUSE.tire) });
    s.events.push({ t: 'yard', k: 'take', good: k, n: c, town: b.id, x: b.x, y: b.y, idx, tick: s.tick }); emitSound(s, b.x, b.y, 6, 'work', idx); const r = idx === s.playerIdx ? commit(s, 'theft', b.x, b.y, { town: b.id, value: Math.max(1, Math.round(c * price(s, b.id, k))) }) : { n: 0 };
    return { ok: true, text: `+ ${say(k, c)}.${r.n ? ' On t\'a vu !' : ' Personne n\'a rien vu.'}` };
  }
  return { ok: true, text: opt === 'leave' ? '' : it.text || '' };
}
useYard.at = yardOf;
