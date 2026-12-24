// www/src/bridge_works.js — Refaire un pont, ou le saper (pur, 0 DOM/Three ; aléa = graine). Rien ne se répare tout seul : le bourg le plus
// proche qui a de quoi paie des bras (payerOf ; BW.wage par homme et par jour, de vrais habitants, de sa caisse à leur bourse), sort ses planches et ses
// bûches du stock, tire de la carrière les blocs que personne ne vend, coupe le bois qui lui manque. Un pont de bois tient quelques jours,
// le milieu du Grand Pont deux semaines. Sans argent, un autre bourg prend le relais ; si personne n'en a, le chantier attend. Un pont abîmé s'entretient
// avant de céder. Une équipe est sur la berge de 8 h à 17 h (e.bw : clé du pont, poste d'avant), chez elle la nuit.
//   stepBridgeWorks(s, beat, t)        payerOf(s, b)      fixBridge(s, i, b) et sapBridge(s, i, b) : le même geste pour le héros et un habitant
//   bridgeMenu, bridgeAct (useEnv.artery : au bord de l'eau, près d'un pont)        raidBridges(s) : une bande scie le pont de sa route
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf } from './economy.js';
import { addRepute, witnesses } from './repute.js';
import { emitSound } from './npc_sense.js';
import { useEnv } from './interact_env.js';
import { registry, groupsOf } from './causes.js';
import { inView } from './cause_acts.js';
import { BRIDGE } from './bridge_plan.js';
import { BR, bridgeBy, bridgeOf, billOf, gapOf, hurtBridge, mendBridge, roadBridges } from './bridge_state.js';
import { bridgeOk, BEAT } from './zone_state.js';
import { zoneAt } from './biome.js';
import { heroKin } from './zone_ledger.js';

const FL = MATH_CAPS.FLAGS, N = {}, NO = FL.PLAYER | FL.BEAST | FL.HOSTILE | FL.PRISON | FL.PREGNANT | FL.EMPLOYEE | FL.COMBAT | FL.FLEE, PLANK = 6, LOG = 5;
// wage : cuivres par homme et par jour ; hands : bras d'une équipe (le double au Grand Pont) ; keep, cash : planches et cuivres que le bourg garde ; quarry, cut : blocs ou
// planches qu'un homme tire en un jour ; tend : état rendu par une journée d'entretien ; far : cases jusqu'au bourg qui paie ; give : pièces posées d'un geste ; sap : ce qu'un geste de sape arrache
export const BW = Object.freeze({ wage: 4, hands: 5, keep: 4, cash: 15, quarry: 3, cut: 4, tend: 16, low: 75, far: 190, from: 8, to: 17, give: 6, pay: 2, tire: 12, sap: Object.freeze([25, 25, 17, 6, 2]), raid: 18, bite: 65 });
const nameOf = (b) => BRIDGE.NAME[b.type] || 'pont', le = (b) => (b.type === BRIDGE.PLANK ? 'la ' : 'le ') + nameOf(b);

// Le bourg qui paie : le plus proche qui a des habitants et de quoi payer un homme ; à défaut le plus proche, qui attendra d'avoir le premier sou.
// Celui qui a commencé (was) finit, tant que sa caisse suit. null : personne à portée. payerOf.near : le voisin, riche ou pauvre.
export function payerOf(s, b, was = -1) {
  let T = null, bd = BW.far, P = null, pd = BW.far; for (const t of SETTLEMENTS) { if (!(t.r > 0)) continue; const w = townOf(s, t.id); if (!w || !((w.pop | 0) > 0)) continue; const d = Math.min(Math.hypot(t.x - b.x0, t.y - b.y0), Math.hypot(t.x - b.x1, t.y - b.y1)) - t.r; if (d >= BW.far) continue; if (d < bd) { bd = d; T = t; } if (w.c < BW.cash + BW.wage) continue; if (t.id === was) return t; if (d < pd) { pd = d; P = t; } }
  return was === payerOf.any ? T : P || T;
}
payerOf.any = -2; payerOf.near = (s, b) => payerOf(s, b, payerOf.any);
function crewOf(s, T, key, n) { // ceux qui y travaillaient hier, puis les bras libres du bourg
  const L = [], C = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || (e.town !== T.id && !e.bw)) continue; const m = getNpc(s, i, N), st = m.ageLife & 7; if (!(m.bitFlags & FL.ALIVE)) continue;
    if (e.bw) { if (heroKin(s, i)) quit(e); else if (e.bw[0] === key) L.push(i); continue; }
    if (!(m.bitFlags & FL.CIVIL) || m.bitFlags & NO || st < 3 || st > 4 || e.cart !== undefined || e.walk || e.ride || heroKin(s, i) || e.tamed || e.site !== undefined || e.unit !== undefined || e.grp !== undefined || e.mp || (e.cls | 0) === 0 || !e.home) continue;
    C.push([(e.job ? 500 : 0) + m.copper + m.hunger, i]);
  }
  C.sort((a, b) => a[0] - b[0] || a[1] - b[1]); while (L.length < n && C.length) { const i = C.shift()[1]; s.ext[i].bw = [key, s.ext[i].work || 0]; L.push(i); }
  return L.slice(0, n);
}
function sites(s, b, T) { // la berge, côté bourg : là où l'équipe se tient
  const G = gapOf(b), out = []; for (let i = 0; i < b.line.length; i += Math.max(2, b.line.length - 2)) out.push([b.line[i], b.line[i + 1]]);
  if (b.type === BRIDGE.GRAND) { let lo = 1e9, hi = -1e9; for (let i = 1; i < G.length; i += 2) { lo = Math.min(lo, G[i]); hi = Math.max(hi, G[i]); } out.length = 0; out.push([b.x0, lo - 2], [b.x0, hi + 2]); }
  return out.sort((p, q) => Math.hypot(p[0] - T.x, p[1] - T.y) - Math.hypot(q[0] - T.x, q[1] - T.y))[0];
}
function stay(s, i, x, y) { // posé là, hors de la vue du héros
  const n = getNpc(s, i, N); if (inView(s, x, y) || inView(s, n.gridX, n.gridY)) return false;
  for (let r = 0; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !(s.blocked && s.blocked(x + dx, y + dy, i))) { setNpc(s, i, { gridX: x + dx, gridY: y + dy }); return true; }
  return false;
}
function quit(e) { if (e.bw[1]) e.work = e.bw[1]; else delete e.work; delete e.bw; } // il retrouve son poste
function free(s, key) { for (const e of s.ext) if (e && e.bw && (key === null || e.bw[0] === key)) quit(e); }

function takeWood(t, q) { // les planches du bourg, puis ses bûches (deux planches l'une)
  const a = Math.max(0, Math.min(q[BR.WOOD], Math.floor(t.g[PLANK] - BW.keep))); t.g[PLANK] -= a; q[BR.WOOD] -= a;
  const l = Math.max(0, Math.min(Math.ceil(q[BR.WOOD] / 2), Math.floor(t.g[LOG] - BW.keep * 2))); t.g[LOG] -= l; q[BR.WOOD] = Math.max(0, q[BR.WOOD] - l * 2);
}
function siteDay(s, key, q, b) { // une journée de chantier ; rend les bras payés
  const T = payerOf(s, b, q[BR.TOWN] ?? -1), t = T && townOf(s, T.id); if (!t) { q[BR.DUE] = 0; free(s, key); return 0; }
  const want = q[BR.ST] > 0 ? 1 : BW.hands * (b.type === BRIDGE.GRAND ? 2 : 1), pay = Math.floor(Math.max(0, t.c - BW.cash) / BW.wage);
  const L = crewOf(s, T, key, Math.min(want, pay)); q[BR.TOWN] = T.id; if (!L.length) { q[BR.DUE] = 0; free(s, key); return 0; } // plus un sou, ou plus un bras : le chantier attend
  for (const i of L) { t.c -= BW.wage; setNpc(s, i, { copper: getNpc(s, i, N).copper + BW.wage }); }
  if (q[BR.ST] > 0) { // entretien : deux planches et une journée
    free(s, key); if (b.type !== BRIDGE.STONE && b.type !== BRIDGE.GRAND) { if (t.g[PLANK] >= 2) t.g[PLANK] -= 2; else if (t.g[LOG] >= 1) t.g[LOG] -= 1; else return 0; } mendBridge(s, b, BW.tend); return 1;
  }
  const at = sites(s, b, T); for (const i of L) s.ext[i].work = [at[0], at[1]];
  takeWood(t, q); let h = L.length;
  while (h > 0 && q[BR.STONE] > 0) { q[BR.STONE] = Math.max(0, q[BR.STONE] - BW.quarry); h--; } // la carrière
  while (h > 0 && q[BR.WOOD] > 0) { q[BR.WOOD] = Math.max(0, q[BR.WOOD] - BW.cut); h--; } // la coupe
  if (h > 0) q[BR.WORK] = Math.max(0, q[BR.WORK] - h);
  q[BR.DUE] = s.day + Math.max(1, Math.ceil((q[BR.STONE] / BW.quarry + q[BR.WOOD] / BW.cut + q[BR.WORK]) / L.length));
  if (done(s, b, q)) free(s, key); return L.length;
}
function done(s, b, q) { if (q[BR.STONE] > 0 || q[BR.WOOD] > 0 || q[BR.WORK] > 0) return false; mendBridge(s, b, 100); return true; }

export function stepBridgeWorks(s, beat, t) {
  const A = s.w.zn.a.br; let n = 0;
  if (beat === BEAT.HOUR && (t.hour === BW.from || t.hour === BW.to)) // une heure dormie compte comme une heure vécue
    for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.bw) { const p = t.hour === BW.from ? e.work : e.home; if (p) stay(s, i, p[0], p[1]); } }
  if (beat !== BEAT.DAY) return 0; raidBridges(s);
  for (const k of Object.keys(A)) { const q = A[k], b = bridgeOf(k); if (!b) { delete A[k]; continue; } if (q[BR.ST] > 0 && q[BR.ST] >= BW.low && s.day % 4) continue; n += siteDay(s, +k, q, b); } // un pont à peine marqué : une journée d'entretien tous les quatre jours
  return n;
}

const have = (e, k) => (e && e.inv ? e.inv[k] | 0 : 0), take = (e, k, n) => { e.inv[k] -= n; if (!(e.inv[k] > 0)) delete e.inv[k]; };
// Un geste sur un pont abîmé ou rompu : poser ce qu'on porte (planches, bûches, pierres), sinon donner sa peine. { ok, text, up }.
export function fixBridge(s, i, b) {
  const k = bridgeOk.key(b), q = s.w.zn.a.br[k], e = s.ext[i], n = getNpc(s, i, N); if (!q) return { ok: false, text: 'Il est solide : rien à faire.' };
  if (n.fatigue > 235) return { ok: false, text: 'Tu ne tiens plus debout.' };
  if (q[BR.ST] > 0) { const st = b.type >= BRIDGE.STONE, key = st ? 'stone' : 'plank'; if (have(e, key) < 2) return { ok: false, text: `Il te faut 2 ${st ? 'pierres' : 'planches'}.` }; take(e, key, 2); setNpc(s, i, { fatigue: Math.min(255, n.fatigue + BW.tire) }); const r = mendBridge(s, b, 25); return { ok: true, up: r >= 100, clip: 'forge_hammer', text: r >= 100 ? 'Il est comme neuf.' : 'Tu remplaces ce qui cédait.' }; }
  let w = 0, p = 0, m; m = Math.min(q[BR.WOOD], have(e, 'plank'), BW.give); if (m > 0) { take(e, 'plank', m); q[BR.WOOD] -= m; w += m; }
  m = Math.min(Math.ceil(q[BR.WOOD] / 2), have(e, 'log'), BW.give >> 1); if (m > 0) { take(e, 'log', m); q[BR.WOOD] = Math.max(0, q[BR.WOOD] - m * 2); w += m * 2; }
  m = Math.min(q[BR.STONE], have(e, 'stone'), BW.give); if (m > 0) { take(e, 'stone', m); q[BR.STONE] -= m; p += m; } m = Math.min(Math.ceil(q[BR.STONE] / 2), have(e, 'stone_block'), BW.give >> 1); if (m > 0) { take(e, 'stone_block', m); q[BR.STONE] = Math.max(0, q[BR.STONE] - m * 2); p += m * 2; }
  const need = [q[BR.WOOD] > 0 ? `${Math.ceil(q[BR.WOOD])} planches` : '', q[BR.STONE] > 0 ? `${Math.ceil(q[BR.STONE])} pierres` : ''].filter(Boolean).join(' et ');
  if (!w && !p && need) return { ok: false, text: `Il manque encore ${need}.` };
  if (!need) q[BR.WORK] = Math.max(0, q[BR.WORK] - 1); setNpc(s, i, { fatigue: Math.min(255, n.fatigue + BW.tire) }); emitSound(s, n.gridX, n.gridY, 11, 'work', i);
  const T = SETTLEMENTS[q[BR.TOWN]] || payerOf(s, b), t = T && townOf(s, T.id), c = t ? Math.max(0, Math.min(BW.pay + (w + p >> 1), Math.floor(t.c - BW.cash))) : 0; if (c) { t.c -= c; setNpc(s, i, { copper: n.copper + c }); } // le bourg paie qui l'aide
  if (T && i === s.playerIdx) q[7] = (q[7] | 0) + 1; const mine = q[7] | 0;
  if (done(s, b, q)) { free(s, k); if (T && mine > 2) addRepute(s, T.id, 6, 0); return { ok: true, up: true, clip: 'forge_hammer', text: `On repasse ${le(b)} !${c ? ` (+${c} c)` : ''}` }; }
  return { ok: true, clip: 'forge_hammer', text: (w || p ? `Posé : ${[w ? w + ' planches' : '', p ? p + ' pierres' : ''].filter(Boolean).join(', ')}. ` : '') + (need ? `Il manque encore ${need}.` : `Encore ${Math.ceil(q[BR.WORK])} tours de main.`) + (c ? ` (+${c} c)` : '') };
}
// Un geste de sape : la hache pour le bois, la pioche pour la pierre. Vu, on s'en souvient aux deux bouts.
export function sapBridge(s, i, b) {
  const hard = b.type >= BRIDGE.STONE || b.type === BRIDGE.STONES, tool = hard ? 'mine' : 'chop', n = getNpc(s, i, N); if (i === s.playerIdx && useEnv.toolFor(s, i, tool) === null) return { ok: false, text: hard ? 'Il te faut une pioche.' : 'Il te faut une hache.' };
  if (n.fatigue > 235) return { ok: false, text: 'Tu ne tiens plus debout.' };
  setNpc(s, i, { fatigue: Math.min(255, n.fatigue + BW.tire) }); emitSound(s, n.gridX, n.gridY, 14, 'work', i); const seen = witnesses(s, n.gridX, n.gridY, i).length, r = hurtBridge(s, b, BW.sap[b.type], i === s.playerIdx ? 3 : 4, i);
  if (i === s.playerIdx && (seen || r <= 0)) { const T = payerOf.near(s, b); if (T) addRepute(s, T.id, seen ? (r <= 0 ? -14 : -4) : -3, seen ? 4 : 0); }
  return { ok: true, clip: 'forge_hammer', down: r <= 0, text: r <= 0 ? `Dans un craquement, ${le(b)} s'effondre.` : r <= BR.weak ? 'Il penche : plus une charrette n\'y passera.' : 'Le bois gémit sous tes coups.' };
}
export function bridgeMenu(s, idx, k, m, x, y) {
  if (k !== 'water' || !s.w || !s.w.zn || x < -1024) return; const o = bridgeBy(s, x, y, 2); if (!o) return;
  if (o.st < 100) m.unshift({ k: 'bridge_fix', label: o.st <= 0 ? 'Rebâtir le pont' : 'Réparer le pont' });
  if (o.st > 0 && useEnv.toolFor(s, idx, o.b.type >= BRIDGE.STONE || o.b.type === BRIDGE.STONES ? 'mine' : 'chop') !== null) m.push({ k: 'bridge_sap', label: 'Saper le pont' });
}
export function bridgeAct(s, idx, it, o) { if (o !== 'bridge_fix' && o !== 'bridge_sap') return null; const q = bridgeBy(s, it.x, it.y, 2); return !q ? { ok: false, text: 'Il n\'y a pas de pont ici.' } : o === 'bridge_fix' ? fixBridge(s, idx, q.b) : sapBridge(s, idx, q.b); }

// Une bande d'au moins trois scie le pont de bois de la route qu'elle guette (jamais en Z1) ; le lendemain, elle finit le travail. Rend les ponts touchés.
export function raidBridges(s) {
  const R = s.w.cz ? registry(s).g : null; if (!R) return 0; const G = groupsOf(s); let k = 0;
  for (const g of G.G.values()) {
    const r = R[g.id]; if (!r || r.k !== 'band' || g.near || g.n < 3 || !r.w || !r.t || r.t[0] !== 'r') continue;
    for (const { b, R: on } of roadBridges()) {
      if (!on.includes(r.t[1]) || (b.type !== BRIDGE.WOOD && b.type !== BRIDGE.PLANK) || Math.hypot(b.x0 - r.w[0], b.y0 - r.w[1]) > 45 || zoneAt(s.seed, b.x0, b.y0) < 2 || inView(s, b.x0, b.y0)) continue;
      const q = s.w.zn.a.br[bridgeOk.key(b)], st = q ? q[BR.ST] : 100; if (st <= 0 || (hash2D(g.id * 31 + s.day, bridgeOk.key(b) | 0, s.seed ^ 0x5a99) >>> 0) % (q && q[BR.WHY] === 4 ? 2 : BW.raid)) continue;
      hurtBridge(s, b, BW.bite, 4, g.lead ?? -1); k++; break;
    }
  }
  return k;
}
