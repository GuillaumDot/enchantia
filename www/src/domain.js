// www/src/domain.js — Fief : 12 employés (DomainTether 24 m), FlowRulesMask, LocalLawsBitfield, caravanes, rivalités, intendant.
import { MATH_CAPS, LAWS, LOCATIONS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { checkClearance } from './grid.js';

const FL = MATH_CAPS.FLAGS, TETHER = MATH_CAPS.DOMAIN_TETHER_M / MATH_CAPS.CELL_M;
const FLOW = { SELL_SURPLUS: 1, FEED_FIRST: 2, HOARD_FOOD: 4, BUY_TOOLS: 8, REPAIR: 16, HIRE: 32 };
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

export function claimDomain(s, idx, x, y, name = 'Fief') {
  if (s.domains.length >= 250) return { ok: false, reason: 'cap' };
  if (s.domains.some((d) => Math.abs(d.x - x) < 24 && Math.abs(d.y - y) < 24)) return { ok: false, reason: 'too_close' };
  if (!checkClearance(s.grid, x, y, MATH_CAPS.CLEARANCE)) return { ok: false, reason: 'clearance' };
  const n = getNpc(s, idx);
  if (n.copper < 200) return { ok: false, reason: 'copper' };
  const d = { id: s.domains.length + 1, owner: idx, name, x, y, employees: [], flow: FLOW.FEED_FIRST | FLOW.REPAIR, laws: 0,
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
  d.employees.push({ idx: npcIdx, wage, task: 'farm' });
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

export function stepDomains(s) {
  for (const d of s.domains) {
    d.stock.food = (d.stock.food | 0) + d.employees.filter((e) => e.task === 'farm').length * (s.season === 1 ? 0 : 2);
    for (let i = d.employees.length - 1; i >= 0; i--) {
      const em = d.employees[i], n = getNpc(s, em.idx);
      if (!(n.bitFlags & FL.ALIVE)) { d.employees.splice(i, 1); continue; }
      const paid = d.treasury >= em.wage;
      if (paid) d.treasury -= em.wage;
      let loy = n.loyalty + (paid ? 1 : -12);
      if (d.flow & FLOW.FEED_FIRST && d.stock.food > 0) { d.stock.food--; loy += 1; }
      const patch = { loyalty: loy, copper: n.copper + (paid ? em.wage : 0) };
      if (Math.abs(n.gridX - d.x) > TETHER || Math.abs(n.gridY - d.y) > TETHER) { patch.gridX = d.x + (i % 5) - 2; patch.gridY = d.y + ((i / 5) | 0) - 1; } // DomainTether
      setNpc(s, em.idx, patch);
      if (loy < 30) { d.employees.splice(i, 1); setNpc(s, em.idx, { bitFlags: n.bitFlags & ~FL.EMPLOYEE, domainId: 0 }); s.events.push({ t: 'quit', idx: em.idx, tick: s.tick }); }
    }
    for (let i = d.caravans.length - 1; i >= 0; i--) {
      const c = d.caravans[i];
      if (s.day < c.arrive) continue;
      d.caravans.splice(i, 1);
      if (s.rng() < c.risk * (1 - c.guards * 0.2)) { s.events.push({ t: 'caravan_lost', domain: d.id, tick: s.tick }); continue; }
      let v = 0; for (const k in c.cargo) v += c.cargo[k] * 4;
      d.treasury += v; s.events.push({ t: 'caravan_ok', domain: d.id, value: v, tick: s.tick });
    }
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
