// www/src/unrest.js — Colère des bourgs et complots (pur, 0 DOM/Three/aléa). La colère d'un bourg vient de griefs qu'on peut nommer :
// la faim, le froid sans bois, la dîme du roi, les gages que la caisse n'a pas payés, les mendiants sur la place, une menace aux
// portes, une garnison impayée, une répression récente. Elle monte en complot quand quelqu'un a une raison de le mener : les marchands
// qui veulent garder leur argent (guilde : murmures, puis grève de la dîme, que le roi écrase s'il est fort ou à laquelle il cède), la
// troupe sans solde (mutinerie, apaisée dès qu'on la paie). Dans les bois, les Écorcheurs complotent contre le roi : ils recrutent
// leurs agents parmi les miséreux de la capitale, avancent quand la couronne faiblit, et frappent le trésor. On peut les démasquer.
// État : R.ur = { bourg: [colère, stade, genre, meneur, depuis, rancœur] }, R.ec = [avancée, agents…] (crown.realmOf).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { townOf } from './economy.js';
import { frozen } from './climate.js';
import { CROWN, alive, chronicle, crownPay } from './crown.js';
import { ARMY } from './army.js';
import { tradeOf, lvOf } from './livelihood.js';

const FL = MATH_CAPS.FLAGS, N = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
export const UNREST = Object.freeze({ murmur: 48, strike: 3, calm: 30, quiet: 12, crush: 14, agents: 3, coup: 100, spy: 20 });
export const PLOT_FR = Object.freeze(['', 'la guilde des marchands', 'la troupe impayée', 'les Écorcheurs']);
export const GRIEF_FR = Object.freeze({ hunger: 'la faim', cold: 'le froid, faute de bois', tithe: 'la dîme du roi', wages: 'les gages impayés', beggars: 'la misère sur la place',
  danger: 'une menace aux portes', garrison: 'une garnison sans solde', crushed: 'la répression', stalls: 'des étals vides', laws: 'des lois trop dures', feud: 'les portes fermées aux voisins' });
const DEN = SITES.find((t) => t.key === 'ecorcheurs');
export const unrestOf = (s, id) => { const R = s.w && s.w.rk, u = R && R.ur[id]; return { a: u ? u[0] : 0, st: u ? u[1] : 0, kind: u ? u[2] : 0, lead: u ? u[3] : -1, why: (s.wt && s.wt.gr && s.wt.gr[id]) || [] }; };

// Griefs du bourg id ce jour : [[code, poids]…], du plus lourd au plus léger. ctx = { held, threats, beg, merch, unpaid } (realm.js).
export function grievances(s, R, id, ctx) {
  const t = townOf(s, id), g = []; if (!t) return g;
  const add = (k, w) => { if (w > 0) g.push([k, Math.round(w)]); };
  add('hunger', t.want >= 2 ? 22 : t.want >= 1 ? 8 : 0);
  add('cold', frozen(s) && t.g[5] < t.pop / 3 ? 10 : 0);
  add('tithe', ctx.held[id] ? R.tax * 5 - 4 : 0);
  const o = lvOf(s).o[id] | 0; add('wages', o > t.pop ? 14 : o > 0 ? 5 : 0);
  add('beggars', Math.min(12, (ctx.beg[id] | 0) * 3));
  add('danger', Math.min(14, (ctx.threats[id] | 0) * 7));
  add('garrison', ctx.unpaid[id] ? 8 : 0);
  add('stalls', ctx.merch[id] && t.g[4] + t.g[6] + t.g[9] + t.g[10] < 6 ? 6 : 0);
  add('feud', grievances.feud ? grievances.feud(s, id) : 0); add('laws', grievances.laws ? grievances.laws(s, id) : 0); // les portes fermées aux voisins (amity_tick.js) ; la corde pour un pain, le couvre-feu (laws.js)
  const u = R.ur[id]; add('crushed', u ? u[5] : 0);
  return g.sort((a, b) => b[1] - a[1]);
}

function richest(s, id, keys) { // meneur : le plus riche des gens de ce métier dans le bourg
  let best = -1, bc = -1;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || e.site !== undefined || !alive(s, i)) continue; const n = getNpc(s, i, N); if (n.copper > bc && keys.includes(tradeOf(s, i, n, e))) { bc = n.copper; best = i; } }
  return best;
}
const crisis = (s, kind, id) => { const ev = { t: 'crisis', crisis: kind, loc: (SETTLEMENTS[id] || {}).key || '', day: s.day, tick: s.tick, real: 1 }; s.events.push(ev); (s.eventLog || (s.eventLog = [])).push(ev); };

// Le jour de la colère (realm.js). might = niveau du roi, ro = rôles des unités (army.rosters). Retourne { strike: { id: 1 } }.
export function stepUnrestDay(s, R, ctx, might, ro) {
  const strike = {}, gr = (s.wt || (s.wt = {})).gr = {};
  for (const T of TOWNS) {
    const id = T.id, u = R.ur[id] || (R.ur[id] = [0, 0, 0, -1, 0, 0]), g = grievances(s, R, id, ctx), sum = g.reduce((a, x) => a + x[1], 0);
    gr[id] = g.map((x) => x[0]);
    u[0] = Math.max(0, Math.min(100, Math.round(u[0] + (sum - u[0]) * 0.3))); u[5] = Math.max(0, u[5] - 1);
    if (u[1] && u[2] === 1 && !alive(s, u[3])) { u[1] = 0; u[2] = 0; } // le meneur est mort : la guilde se tait
    if (u[2] === 2) { if (!ctx.unpaid[id]) { u[1] = 0; u[2] = 0; chronicle(s, R, 'mutiny_end', id); } continue; }
    if (ctx.unpaid[id] >= ARMY.mutiny && !u[1]) { u[1] = 1; u[2] = 2; u[3] = -1; u[4] = s.day; chronicle(s, R, 'mutiny', id); crisis(s, 'mutiny', id); continue; }
    const tithe = (g.find((x) => x[0] === 'tithe') || [0, 0])[1]; // les marchands sentent la dîme deux fois : c'est leur argent
    if (!u[1] && u[0] + tithe >= UNREST.murmur && (ctx.merch[id] | 0) >= 2 && (!u[4] || s.day - u[4] >= UNREST.quiet)) { u[1] = 1; u[2] = 1; u[3] = richest(s, id, ['merchant', 'innkeeper']); u[4] = s.day; chronicle(s, R, 'guild', id); continue; } // après la geôle ou la victoire, la guilde se tient coite un temps
    if (u[2] !== 1) continue;
    if (u[0] + tithe < UNREST.calm) { u[1] = 0; u[2] = 0; chronicle(s, R, 'guild_end', id); continue; }
    if (u[1] === 1 && s.day - u[4] >= UNREST.strike && ctx.held[id]) { u[1] = 2; u[4] = s.day; chronicle(s, R, 'strike', id); crisis(s, 'tax_revolt', id); }
    if (u[1] === 2) { strike[id] = 1; if (s.day - u[4] >= 2) judge(s, R, id, u, might, ro); }
  }
  return { strike };
}

// La couronne tranche une grève de la dîme : un roi fort, une troupe sur place -> le meneur paie l'amende et passe en geôle, la
// rancœur reste ; un roi faible cède et baisse la dîme.
function judge(s, R, id, u, might, ro) {
  let men = 0; R.u.forEach((x, k) => { if (x.t === id) men += ro[k].length; });
  if (might >= UNREST.crush && men >= 2 && alive(s, u[3])) {
    const n = getNpc(s, u[3], N), fine = n.copper >> 1; setNpc(s, u[3], { copper: n.copper - fine, moral: Math.max(0, n.moral - 60) }); R.c += fine;
    if (!(stepUnrestDay.trial && stepUnrestDay.trial(s, u[3], id))) s.ext[u[3]].jl = s.day + 4; u[5] = 12; u[0] = Math.min(100, u[0] + 10); chronicle(s, R, 'crushed', id);
  } else { R.tax = Math.max(0, R.tax - 1); u[0] = Math.max(0, u[0] - 25); chronicle(s, R, 'conceded', id); }
  u[1] = 0; u[2] = 0; u[4] = s.day;
}

// Les Écorcheurs et la couronne : le complot avance quand le roi faiblit, que la capitale gronde et que la misère y fournit des agents ;
// il s'éteint quand leur chef tombe. À terme, coup de main sur le trésor (la garde royale le repousse si elle tient).
export function stepPlotDay(s, R, might, ro, capAnger, beggars) {
  const ec = R.ec, boss = DEN ? chief(s) : -1;
  if (boss < 0) { if (ec[0]) chronicle(s, R, 'ec_end', DEN ? DEN.id : -1); R.ec = [0]; return 0; }
  for (let k = ec.length - 1; k >= 1; k--) if (!alive(s, ec[k]) || !s.ext[ec[k]] || s.ext[ec[k]].plot !== 'ec') ec.splice(k, 1);
  const royal = ro[0] ? ro[0].length : 0, unpaid = R.u[0] ? R.u[0].n : 0;
  ec[0] = Math.max(0, Math.min(UNREST.coup, ec[0] + Math.max(0, 16 - might) + Math.round(capAnger / 25) + Math.min(3, beggars.length) + unpaid * 2 - royal));
  if (ec[0] >= UNREST.spy && ec.length - 1 < UNREST.agents && beggars.length) { const i = beggars[(s.day + ec.length) % beggars.length]; if (s.ext[i].plot === undefined) { s.ext[i].plot = 'ec'; ec.push(i); s.events.push({ t: 'plot', kind: 3, idx: i, town: CROWN.seat, tick: s.tick }); } }
  if (ec[0] < UNREST.coup) return ec[0];
  if (royal >= 2 && !unpaid) { chronicle(s, R, 'coup_foiled', CROWN.seat); for (const i of ec.slice(1)) if (!(stepPlotDay.taken && stepPlotDay.taken(s, R, i))) expose(s, R, i); R.ec = [0]; return 0; } // le premier pris est jugé (trial_src.js), les autres filent
  if (R.c < 60) { ec[0] = UNREST.coup - 10; return 0; } // un trésor vide ne vaut pas le risque : ils attendent qu'il se remplisse
  const loot = crownPay(s, R, Math.floor(R.c * 0.4)), b = getNpc(s, boss, N); setNpc(s, boss, { copper: b.copper + loot });
  chronicle(s, R, 'treasury_robbed', CROWN.seat); crisis(s, 'theft', CROWN.seat); ec[0] = 30;
  return loot;
}
function chief(s) { // le plus aguerri des brigands vivants du repaire
  let best = -1, bl = -1;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.site !== DEN.key || !alive(s, i)) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.HOSTILE && n.level > bl) { bl = n.level; best = i; } }
  return best;
}
// Un agent des Écorcheurs démasqué (le héros le dénonce, ou le coup échoue) : il fuit rejoindre le repaire, le complot recule.
export function expose(s, R, i) {
  const e = s.ext[i]; if (!e || e.plot !== 'ec') return false;
  const den = DEN ? [DEN.x + 2, DEN.y] : e.work, n = getNpc(s, i, N);
  delete e.plot; delete e.house; delete e.job; Object.assign(e, { was: 'agent', den, work: den, home: den, hearth: den, wf: den, site: DEN ? DEN.key : e.site });
  setNpc(s, i, { faction: 2, bitFlags: (n.bitFlags & ~FL.CIVIL) | FL.HOSTILE });
  if (s.rt) s.rt[i] = null;
  const k = R.ec.indexOf(i, 1); if (k > 0) R.ec.splice(k, 1); R.ec[0] = Math.max(0, R.ec[0] - 30);
  s.events.push({ t: 'plot', kind: 3, idx: i, exposed: 1, tick: s.tick });
  return true;
}
// Rôle de l'habitant i dans un complot : 'lead' (meneur de la guilde), 'agent' (Écorcheurs), 'pretender' (révolte), '' sinon.
export function plotRole(s, i) {
  const R = s.w && s.w.rk; if (!R) return '';
  if (s.ext[i] && s.ext[i].plot === 'ec') return 'agent';
  if (s.ext[i] && s.ext[i].plot === 'pr') return 'pretender'; // uprising.js
  for (const id in R.ur) if (R.ur[id][1] && R.ur[id][2] === 1 && R.ur[id][3] === i) return 'lead';
  return '';
}
