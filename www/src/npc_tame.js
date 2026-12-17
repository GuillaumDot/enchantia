// www/src/npc_tame.js — Les PNJ domptent aussi (pur, headless, aléa = graine). Le chasseur prend un louveteau ou un renardeau
// d'une portée nombreuse, l'éclaireur un louveteau, le palefrenier un renardeau, le chef ou le lieutenant d'une bande garde son camp
// avec un loup, l'enfant d'un bourg adopte un renardeau. La bête quitte sa meute (ext.grp effacé), suit son maître (ext.mst, lu par
// npc_routine) et vit autour de son toit ; le maître la nourrit chaque jour (viande de son sac, garde-manger de la bande, sinon un sou
// de rogatons au bourg, payé par un parent pour l'enfant). Sans pâtée quatre jours, ou son maître mort, elle retourne au sauvage et
// rejoint la meute de son espèce la plus proche. Le maître garde ext.bst (sa bête) : l'un sans l'autre ne tient pas (places reprises).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { tradeOf } from './livelihood.js';
import { rankOf } from './band_rank.js';
import { townPay } from './economy.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {}, P = {}, WILD = ['wolf', 'boar', 'bear', 'stag'];
// every : un PNJ y pense un jour sur 6 ; reach : la portée est à 60 cases de son toit ; max : bêtes de PNJ sur l'île, cap : par espèce
// (la faune reste sauvage) ; litter : une portée d'au moins 2 petits (on en laisse un) ; hunger : faim d'un jour sans pâtée ; quit : jours sans pâtée avant
// de partir ; back : rayon où elle retrouve une meute ; grow : jours avant d'être adulte (comme herd.js) ; calm : jamais menaçante.
export const NTAME = Object.freeze({ every: 6, reach: 60, max: 16, cap: Object.freeze({ wolf: 10, fox: 4 }), litter: 2, hunger: 70, fed: 120, quit: 4, cost: 1, meal: 1 / 3, back: 60, grow: 8, calm: 2e9,
  job: Object.freeze({ hunter: Object.freeze(['wolf', 'fox']), scout: Object.freeze(['wolf']), groom: Object.freeze(['fox']), bandit: Object.freeze(['wolf']), child: Object.freeze(['fox']) }) });
const alive = (s, i) => i !== undefined && i >= 0 && i < s.npcCount && !!(getNpc(s, i, M).bitFlags & FL.ALIVE);
const spOf = (n, e) => e.kind || WILD[n.beastVar & 3];
const homeOf = (e, n) => e.hearth || e.house || [n.gridX, n.gridY];
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));

// Le maître vivant de la bête i, ou -1 (sauvage, ou lien rompu : maître mort, place reprise).
export const petOwner = (s, i) => { const e = s.ext[i], m = e ? e.mst : undefined; return alive(s, m) && s.ext[m] && s.ext[m].bst === i ? m : -1; };

function wantOf(s, i, n, e) { // les espèces que le PNJ i voudrait près de lui, ou null
  if (i === s.playerIdx || e.bst !== undefined || e.follow || e.tamed || n.bitFlags & (FL.PLAYER | FL.BEAST | FL.GHOST)) return null;
  if (n.bitFlags & FL.HOSTILE) { const k = rankOf(s, i); return k === 0 || k === 1 ? NTAME.job.bandit : null; }
  const age = n.ageLife & 7; if (age === 0) return null;
  if (age < 3) return e.town !== undefined ? NTAME.job.child : null;
  return NTAME.job[tradeOf(s, i, n, e)] || null;
}

function tame(s, m, b, gid) {
  const e = s.ext[b], me = s.ext[m], mn = getNpc(s, m, P), h = homeOf(me, mn);
  delete e.grp; e.mst = m; e.lead = m; e.den = [h[0], h[1]]; e.home = e.den; e.mf = 0; e.md = s.day;
  if (!(mn.bitFlags & FL.HOSTILE)) e.calm = NTAME.calm; // la bête d'un habitant ne menace personne ; celle d'un brigand garde le camp
  me.bst = b;
  s.events.push({ t: 'npc_tame', k: 'tame', by: m, i: b, sp: spOf(getNpc(s, b, N), e), g: gid, x: h[0], y: h[1], tick: s.tick });
}

// La bête b retourne au sauvage (why : 'hungry' sans pâtée, 'alone' maître mort) : la meute de son espèce la plus proche la reprend.
export function freePet(s, b, why, I) {
  const e = s.ext[b], m = e.mst, n = getNpc(s, b, N), sp = spOf(n, e);
  if (m !== undefined && s.ext[m] && s.ext[m].bst === b) delete s.ext[m].bst;
  delete e.mst; delete e.mf; delete e.md; delete e.lead; if (e.calm >= NTAME.calm) delete e.calm;
  let best = null, bd = NTAME.back;
  if (I) for (const g of I.G.values()) { if (g.hum || g.sp !== sp || g.farm !== undefined) continue; const d = cheb(n, g.x, g.y); if (d < bd) { bd = d; best = g; } }
  if (best) { e.grp = best.id; e.lead = best.lead; e.den = [best.x, best.y]; e.home = e.den; }
  s.events.push({ t: 'npc_tame', k: why, by: m, i: b, sp, g: best ? best.id : -1, tick: s.tick });
}

function feed(s, m, b, n, e) { // la pâtée du jour : viande du sac, garde-manger de la bande, ou un sou de rogatons (un parent paie pour l'enfant)
  const me = s.ext[m], r = me.grp !== undefined && s.w && s.w.cz && s.w.cz.g[me.grp], kid = (getNpc(s, m, P).ageLife & 7) < 3;
  const payer = kid ? (me.parents || []).find((q) => alive(s, q)) ?? m : m, pn = getNpc(s, payer, P), pe = s.ext[payer] || me;
  let ok = false;
  if (me.inv && (me.inv.meat | 0) > 0) { me.inv.meat--; ok = true; }
  else if (r && r.f >= NTAME.meal) { r.f = Math.round((r.f - NTAME.meal) * 10) / 10; ok = true; }
  else if ((pn.copper | 0) >= NTAME.cost) { setNpc(s, payer, { copper: pn.copper - NTAME.cost }); if (pe.town !== undefined) townPay(s, pe.town, NTAME.cost); ok = true; }
  setNpc(s, b, { hunger: ok ? Math.max(0, n.hunger - NTAME.fed) : Math.min(230, n.hunger + NTAME.hunger) });
  e.mf = ok ? 0 : (e.mf | 0) + 1;
  return ok;
}

// Chaque nouveau jour (cause_tick, après les bandes) : soin des bêtes des PNJ, puis de nouvelles prises. Retourne les bêtes prises.
export function stepNpcTame(s, I, R) {
  let pets = 0, made = 0; const per = {};
  for (let b = 0; b < s.npcCount; b++) {
    const e = s.ext[b]; if (!e) continue;
    if (e.bst !== undefined && (!alive(s, e.bst) || !s.ext[e.bst] || s.ext[e.bst].mst !== b)) { s.events.push({ t: 'npc_tame', k: 'lost', by: b, i: e.bst, tick: s.tick }); delete e.bst; } // sa bête est morte
    if (e.mst === undefined) continue;
    const n = getNpc(s, b, N); if (!(n.bitFlags & FL.ALIVE)) { delete e.mst; continue; }
    const m = petOwner(s, b); if (m < 0) { freePet(s, b, 'alone', I); continue; }
    pets++; const sp = spOf(n, e); per[sp] = (per[sp] | 0) + 1;
    if (e.cub != null && !e.kind && s.day - e.cub >= NTAME.grow) { setNpc(s, b, { stage: 1, hp: 80, maxHp: 80 }); delete e.cub; } // le louveteau a grandi chez son maître
    const h = homeOf(s.ext[m], getNpc(s, m, P)); if (e.den[0] !== h[0] || e.den[1] !== h[1]) { e.den = [h[0], h[1]]; e.home = e.den; } // le camp a bougé, le maître a déménagé
    if (!feed(s, m, b, n, e) && e.mf >= NTAME.quit) { freePet(s, b, 'hungry', I); pets--; per[sp]--; }
  }
  if (pets >= NTAME.max || !I) return 0;
  const cubs = [];
  for (const g of I.G.values()) {
    if (g.hum || g.farm !== undefined || g.n - g.ad < NTAME.litter || (per[g.sp] | 0) >= (NTAME.cap[g.sp] | 0) || (R && R[g.id] && R[g.id].k !== 'pack' && R[g.id].k !== 'fox')) continue;
    for (const i of g.ids) { const e = s.ext[i]; if (e && e.cub != null && !e.boss && !e.tamed && !e.follow && e.mst === undefined) { cubs.push({ i, g: g.id, sp: g.sp }); break; } } // un seul petit par portée
  }
  if (!cubs.length) return 0;
  for (let m = 0; m < s.npcCount && pets + made < NTAME.max; m++) {
    const e = s.ext[m]; if (!e || (hash2D(m, s.day, s.seed ^ 0x7a3e) >>> 0) % NTAME.every) continue;
    const n = getNpc(s, m, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    const want = wantOf(s, m, n, e); if (!want) continue;
    const h = homeOf(e, n); let best = -1, bd = NTAME.reach + 1;
    for (let k = 0; k < cubs.length; k++) { const c = cubs[k]; if (!c || !want.includes(c.sp)) continue; const d = cheb(getNpc(s, c.i, M), h[0], h[1]); if (d < bd) { bd = d; best = k; } }
    if (best < 0) continue;
    const c = cubs[best]; tame(s, m, c.i, c.g); made++; per[c.sp] = (per[c.sp] | 0) + 1;
    for (let k = 0; k < cubs.length; k++) if (cubs[k] && (k === best || per[cubs[k].sp] >= NTAME.cap[cubs[k].sp])) cubs[k] = null;
  }
  return made;
}
