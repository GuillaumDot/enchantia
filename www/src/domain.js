// www/src/domain.js — Fief : 12 employés (poste de travail à moins de 24 m : DomainTether), FlowRulesMask, LocalLawsBitfield, caravanes,
// rivalités, intendant. Économie matérielle : chaque genre de domaine (FIEFS) transforme ce qu'il a en stock, par ouvrier présent et payé ;
// les employés sont de vrais habitants qui gardent leur maison et viennent travailler à pied (ext.work), plus personne n'est téléporté.
import { MATH_CAPS, LAWS, LOCATIONS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { checkClearance } from './grid.js';
import { barterTrade } from './locations.js';
import { standing } from './repute.js';

const FL = MATH_CAPS.FLAGS, TETHER = MATH_CAPS.DOMAIN_TETHER_M / MATH_CAPS.CELL_M;
const FLOW = { SELL_SURPLUS: 1, FEED_FIRST: 2, HOARD_FOOD: 4, BUY_TOOLS: 8, REPAIR: 16, HIRE: 32 };
// Genres de domaine : prix d'achat d'une affaire, rent = ce que la clientèle du bourg rapporte par jour (selon l'accueil fait au maître),
// make = [produit, par ouvrier et par jour, intrant, quantité] ('copper' = recette).
export const FIEFS = Object.freeze({ hold: { fr: 'Domaine', price: 200, rent: 0, make: ['food', 3] }, farm: { fr: 'Ferme', price: 260, rent: 5, make: ['wheat', 6] }, mine: { fr: 'Mine', price: 420, rent: 0, make: ['ore_iron', 2] },
  forge: { fr: 'Forge', price: 380, rent: 8, make: ['ingot_iron', 1, 'ore_iron', 2] }, tavern: { fr: 'Taverne', price: 340, rent: 10, make: ['copper', 6, 'food', 1] }, mill: { fr: 'Moulin', price: 300, rent: 7, make: ['bread', 4, 'wheat', 2] } });
const EAT = ['food', 'bread', 'wheat'], TRADE = { honored: 1.4, liked: 1.2, '': 1, disliked: 0.6, hated: 0.2, feared: 0.3 };
const eat = (d) => { for (const k of EAT) if ((d.stock[k] | 0) > 0) { d.stock[k]--; return true; } return false; };
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

export function claimDomain(s, idx, x, y, name = 'Fief') {
  if (s.domains.length >= 250) return { ok: false, reason: 'cap' };
  if (s.domains.some((d) => Math.abs(d.x - x) < 24 && Math.abs(d.y - y) < 24)) return { ok: false, reason: 'too_close' };
  if (!checkClearance(s.grid, x, y, MATH_CAPS.CLEARANCE)) return { ok: false, reason: 'clearance' };
  const n = getNpc(s, idx);
  if (n.copper < 200) return { ok: false, reason: 'copper' };
  const d = { id: s.domains.length + 1, owner: idx, name, kind: 'hold', town: -1, x, y, employees: [], flow: FLOW.FEED_FIRST | FLOW.REPAIR, laws: 0,
    stock: { food: 20, plank: 10 }, treasury: 0, caravans: [], rivals: {}, steward: -1, lastSeen: s.day };
  s.domains.push(d);
  setNpc(s, idx, { copper: n.copper - 200, domainId: d.id });
  if (!(s.milestones & 2)) { s.milestones |= 2; s.events.push({ t: 'milestone', key: 'domain_claimed', tick: s.tick }); }
  return { ok: true, id: d.id };
}

const dom = (s, id) => s.domains[id - 1] || null;

export function hireEmployee(s, domainId, npcIdx, wage = 6) {
  const d = dom(s, domainId);
  if (!d) return { ok: false, reason: 'domain' };
  if (d.employees.length >= MATH_CAPS.DOMAIN_EMPLOYEES) return { ok: false, reason: 'full' };
  const n = getNpc(s, npcIdx);
  if (!(n.bitFlags & FL.ALIVE) || (n.ageLife & 7) < 3 || n.bitFlags & FL.EMPLOYEE) return { ok: false, reason: 'ineligible' };
  const e = ext(s, npcIdx), k = d.employees.length, em = { idx: npcIdx, wage, task: d.kind || 'farm' };
  if (!d.room || k) { em.w = e.work || 0; e.work = [d.x + (k % 4) - 1, d.y + ((k >> 2) % 3) + 1]; e.wf = [d.x, d.y]; if (s.rt) delete s.rt[npcIdx]; } // son poste : au domaine, il y vient à pied chaque matin
  d.employees.push(em);
  setNpc(s, npcIdx, { bitFlags: n.bitFlags | FL.EMPLOYEE, domainId, loyalty: Math.max(n.loyalty, 140) });
  if (d.steward < 0) d.steward = npcIdx;
  return { ok: true, count: d.employees.length };
}

export function setFlowRules(s, domainId, mask) { const d = dom(s, domainId); if (!d) return false; d.flow = mask & 63; return d.flow; }

export function setLocalLaws(s, domainId, bits) {
  const d = dom(s, domainId);
  if (!d) return false;
  d.laws = bits & ((1 << LAWS.length) - 1);
  return d.laws;
}

export function runCaravan(s, domainId, locKey, cargo) {
  const d = dom(s, domainId), loc = LOCATIONS.find((l) => l.key === locKey);
  if (!d || !loc) return { ok: false, reason: 'route' };
  for (const k in cargo) if ((d.stock[k] | 0) < cargo[k]) return { ok: false, reason: 'stock' };
  for (const k in cargo) d.stock[k] -= cargo[k];
  const days = Math.max(1, Math.round(Math.hypot(loc.x - d.x, loc.y - d.y) / 40));
  const c = { cargo, dest: locKey, arrive: s.day + days, risk: 0.05 * loc.zone, guards: Math.min(4, d.employees.length >> 2) };
  d.caravans.push(c);
  return { ok: true, days };
}

// Renvoie l'employé i du domaine (ou le laisse partir) : il reprend son ancien poste.
export function leaveDomain(s, d, i) {
  const em = d.employees[i]; if (!em) return false;
  d.employees.splice(i, 1); const n = getNpc(s, em.idx), e = ext(s, em.idx);
  if (em.w !== undefined) { if (em.w) e.work = em.w; else delete e.work; if (s.rt) delete s.rt[em.idx]; }
  setNpc(s, em.idx, { bitFlags: n.bitFlags & ~FL.EMPLOYEE, domainId: 0 });
  if (d.steward === em.idx) d.steward = d.employees.length ? d.employees[0].idx : -1;
  return true;
}

// Chaque aube : gages, vivres, production par ouvrier, vente du surplus, caravanes, intendant. d.led = registre de la veille.
export function stepDomains(s) {
  const winter = s.season === 1;
  for (const d of s.domains) {
    const led = { in: 0, out: 0, made: {} }, K = FIEFS[d.kind] || FIEFS.hold; let hands = 0;
    for (let i = d.employees.length - 1; i >= 0; i--) {
      const em = d.employees[i], n = getNpc(s, em.idx);
      if (!(n.bitFlags & FL.ALIVE)) { d.employees.splice(i, 1); continue; }
      const paid = d.treasury >= em.wage;
      if (paid) { d.treasury -= em.wage; led.out += em.wage; }
      let loy = n.loyalty + (paid ? 1 : -12);
      if (d.flow & FLOW.FEED_FIRST && eat(d)) loy += 1;
      setNpc(s, em.idx, { loyalty: loy, copper: n.copper + (paid ? em.wage : 0) });
      if (loy < 30) { leaveDomain(s, d, i); s.events.push({ t: 'quit', idx: em.idx, domain: d.id, tick: s.tick }); }
      else if (paid || loy >= 100) hands++; // sans gages, seuls les fidèles travaillent encore
    }
    const [raw, per, inp, need] = K.make, out = d.ore || raw; let made = 0; // d.ore : le minerai d'une vraie mine (mine_found.js)
    for (let h = 0; h < hands; h++) { // chaque ouvrier transforme ce qu'il y a : pas d'intrant, pas de produit
      if (winter && K.make[0] !== 'copper' && !inp && d.kind !== 'mine') break; // l'hiver, la terre ne donne rien
      const lack = inp === 'food' ? !eat(d) : inp && (d.stock[inp] | 0) < need, cost = lack ? barterTrade.valueOf(inp) * need : 0;
      if (lack && !(d.flow & FLOW.BUY_TOOLS && d.town >= 0 && d.treasury >= cost)) break; // rien en stock, et pas de consigne (ou de quoi) l'acheter au marché
      if (lack) { d.treasury -= cost; led.out += cost; } else if (inp !== 'food' && inp) d.stock[inp] -= need;
      made += per;
    }
    const fame = TRADE[d.town >= 0 ? standing(s, d.town) : ''] ?? 1, rent = d.room && d.employees.length ? Math.round(K.rent * fame * (winter && d.kind === 'farm' ? 0.4 : 1)) : 0;
    if (rent) { d.treasury += rent; led.in += rent; led.rent = rent; } // la clientèle : une affaire vit de la réputation de son maître
    if (out === 'copper') { made = Math.round(made * fame); d.treasury += made; led.in += made; }
    else if (made) { d.stock[out] = (d.stock[out] | 0) + made; led.made[out] = made; }
    if (d.flow & FLOW.SELL_SURPLUS && out !== 'copper') { // vend ce qui dépasse la réserve (deux jours de vivres par bouche)
      const keep = EAT.includes(out) ? d.employees.length * 2 + 6 : 0, n = Math.max(0, (d.stock[out] | 0) - keep), v = Math.round(n * barterTrade.valueOf(out) * 0.6);
      if (v > 0) { d.stock[out] -= n; d.treasury += v; led.in += v; led.sold = n; }
    }
    for (let i = d.caravans.length - 1; i >= 0; i--) {
      const c = d.caravans[i];
      if (s.day < c.arrive) continue;
      d.caravans.splice(i, 1);
      if (s.rng() < c.risk * (1 - c.guards * 0.2)) { s.events.push({ t: 'caravan_lost', domain: d.id, tick: s.tick }); continue; }
      let v = 0; for (const k in c.cargo) v += c.cargo[k] * 4;
      d.treasury += v; led.in += v; s.events.push({ t: 'caravan_ok', domain: d.id, value: v, tick: s.tick });
    }
    d.led = led;
    if (s.day - d.lastSeen > 2) runStewardAutonomy(s, d.id);
  }
}

export function handleRivalry(s, domainId, rivalId, action = 'tension') {
  const d = dom(s, domainId), r = dom(s, rivalId);
  if (!d || !r || d === r) return { ok: false };
  const cur = d.rivals[rivalId] | 0;
  const delta = action === 'gift' ? -20 : action === 'raid' ? 35 : action === 'truce' ? -50 : 5;
  d.rivals[rivalId] = r.rivals[domainId] = Math.max(0, Math.min(100, cur + delta));
  if (action === 'raid') { const loot = Math.min(r.stock.food | 0, 10); r.stock.food -= loot; d.stock.food += loot; }
  if (d.rivals[rivalId] >= 80) s.events.push({ t: 'feud', a: d.id, b: r.id, tick: s.tick });
  return { ok: true, tension: d.rivals[rivalId] };
}

export function runStewardAutonomy(s, domainId) {
  const d = dom(s, domainId);
  if (!d || d.steward < 0) return { ok: false, reason: 'no_steward' };
  const acts = [];
  if (d.flow & FLOW.SELL_SURPLUS && d.stock.food > 40) { const sell = d.stock.food - 40; d.stock.food = 40; d.treasury += sell * 2; acts.push('sell'); }
  if (d.flow & FLOW.REPAIR) {
    for (const st of s.structures) {
      if (st.owner !== d.owner || st.hp >= st.max || (d.stock.plank | 0) < 1) continue;
      d.stock.plank--; st.hp = Math.min(st.max, st.hp + 30); if (st.broken && st.hp > st.max / 2) st.broken = false; acts.push('repair');
    }
  }
  if (d.flow & FLOW.HOARD_FOOD && s.season === 0) { d.stock.food += 1; acts.push('hoard'); }
  if (s.season === 1 && d.stock.food < d.employees.length) { // WinterSpawnSafety côté fief : rationnement
    for (const em of d.employees) em.task = 'gather';
    acts.push('ration');
  }
  const own = ext(s, d.owner);
  own.domainLog = acts.slice(-8);
  return { ok: true, acts };
}
