// www/src/locations.js — 13 lieux (tavernes, dés, bagarres), troc, marché noir.
import { MATH_CAPS, LOCATIONS, LAWS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { lgdInfo } from './lgd_data.js'; import { goodPrice } from './zone_goods.js';

const FL = MATH_CAPS.FLAGS;
const VALUE = { bread: 3, ale: 2, wine: 6, meat: 4, fish: 3, wheat: 1, barley: 1, plank: 2, stone: 1, ingot_iron: 12, ingot_steel: 30,
  ore_iron: 5, pelt: 9, hide: 6, bandage: 4, tourniquet: 6, potion: 15, relic: 80, arrow: 1, tusk: 12, wool: 3, milk: 2, honey: 5, rope: 2, lockpick: 14, thread: 1, sinew: 1, needle: 2, waterskin: 8, satchel: 12, hidebag: 14, basket: 8, pack: 26, bigpack: 45 }; // fil, gourde : surv_items.js
const valueOf = (k) => (valueOf.sp && /^(rn|sc)_/.test(k) ? valueOf.sp(k) : k.startsWith('wr_') && valueOf.wr ? valueOf.wr(k) : k.startsWith('lgd_') && lgdInfo(k) ? lgdInfo(k).price : VALUE[k] ?? goodPrice(k) ?? (k.startsWith('waterskin') ? VALUE.waterskin : k.startsWith('potion_') ? 15 : k.startsWith('ore_') ? 6 : 2)); // écrits : wr_store.js
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

function locs(s) {
  if (!s.locations) s.locations = LOCATIONS.map((l) => ({ ...l, stock: { bread: 10, ale: 20, bandage: 5, plank: 12 }, heat: 0, open: true, rumor: 0 }));
  return s.locations;
}

export function stepLocations(s) {
  for (const l of locs(s)) {
    l.open = l.key === 'tavern' || l.key === 'tavern_port' ? true : s.minute >= 7 * 60 && s.minute <= 20 * 60;
    for (const k in l.stock) l.stock[k] = Math.min(40, l.stock[k] + (s.season === 1 ? 0 : 1));
    l.heat = Math.max(0, l.heat - 5);
    l.rumor = (l.rumor + 1) % 64;
  }
}

export function interactTavern(s, idx, locId, action) {
  const l = locs(s)[locId], n = getNpc(s, idx);
  if (!l || !l.key.startsWith('tavern')) return { ok: false, reason: 'not_tavern' };
  if (action === 'drink') {
    if (n.copper < 2 || (l.stock.ale | 0) < 1) return { ok: false, reason: 'copper' };
    l.stock.ale--;
    setNpc(s, idx, { copper: n.copper - 2, thirst: n.thirst - 30, intox: n.intox + 15, moral: n.moral + 4 });
    return { ok: true };
  }
  if (action === 'eat') {
    if (n.copper < 3 || (l.stock.bread | 0) < 1) return { ok: false, reason: 'copper' };
    l.stock.bread--; setNpc(s, idx, { copper: n.copper - 3, hunger: n.hunger - 40 });
    return { ok: true };
  }
  if (action === 'room') {
    if (n.copper < 8) return { ok: false, reason: 'copper' };
    setNpc(s, idx, { copper: n.copper - 8, fatigue: 0, cold: 0, bitFlags: n.bitFlags | FL.ASLEEP });
    return { ok: true, sleep: true };
  }
  if (action === 'rumor') return { ok: true, rumor: l.rumor };
  return { ok: false, reason: 'action' };
}

export function playDice(s, idx, bet) {
  const n = getNpc(s, idx);
  bet = Math.max(1, Math.min(n.copper, bet | 0));
  if (n.copper < 1) return { ok: false, reason: 'copper' };
  const me = 2 + ((s.rng() * 6) | 0) + ((s.rng() * 6) | 0), them = 2 + ((s.rng() * 6) | 0) + ((s.rng() * 6) | 0);
  const delta = me > them ? bet : me < them ? -bet : 0;
  setNpc(s, idx, { copper: n.copper + delta, moral: n.moral + (delta > 0 ? 3 : delta < 0 ? -2 : 0) });
  return { ok: true, me, them, delta };
}

export function startBrawl(s, idx, locId) {
  const l = locs(s)[locId], n = getNpc(s, idx);
  if (!l) return { ok: false };
  l.heat += 30;
  const win = s.rng() * (n.bodyFitness + n.level * 4) > s.rng() * 160 + n.intox;
  const loss = win ? 4 + ((s.rng() * 6) | 0) : 10 + ((s.rng() * 12) | 0);
  setNpc(s, idx, { hp: Math.max(1, n.hp - loss), esteem: n.esteem + (win ? 6 : -3), dread: n.dread + (win ? 3 : 0) }); // non létal
  if (l.heat > 60) { setNpc(s, idx, { bountyOrDebt: n.bountyOrDebt + 5 }); s.events.push({ t: 'guards_called', loc: l.key, tick: s.tick }); }
  return { ok: true, win, loss };
}

export function interactPlace(s, idx, locId, action) {
  const l = locs(s)[locId], n = getNpc(s, idx), e = ext(s, idx);
  if (!l) return { ok: false, reason: 'loc' };
  if (!l.open) return { ok: false, reason: 'closed' };
  switch (l.key) {
    case 'temple': if (action === 'pray') { setNpc(s, idx, { moral: n.moral + 10, dread: n.dread - 10 }); return { ok: true }; } break;
    case 'bathhouse': if (n.copper >= 2) { setNpc(s, idx, { copper: n.copper - 2, disease: Math.max(0, n.disease - 1), moral: n.moral + 5 }); return { ok: true }; } break;
    case 'herbalist': if (n.copper >= 4) { setNpc(s, idx, { copper: n.copper - 4 }); e.inv.bandage = (e.inv.bandage | 0) + 1; return { ok: true }; } break;
    case 'prison': if (action === 'pay_debt' && n.copper >= n.bountyOrDebt) { setNpc(s, idx, { copper: n.copper - n.bountyOrDebt, bountyOrDebt: 0, bitFlags: n.bitFlags & ~FL.PRISON }); return { ok: true }; } break;
    case 'barracks': if (action === 'bounty' && n.bountyOrDebt === 0) { setNpc(s, idx, { copper: n.copper + 10, esteem: n.esteem + 2 }); return { ok: true }; } break;
    case 'cemetery': if (action === 'dig') { e.inv.bones = (e.inv.bones | 0) + 1; setNpc(s, idx, { dread: n.dread + 4 }); return { ok: true }; } break;
    case 'black_market': return runBlackMarket(s, idx, action, 'relic');
    default: return { ok: true, visited: l.key };
  }
  return { ok: false, reason: 'unavailable' };
}

export function barterTrade(s, idx, partnerIdx, give, take) {
  const a = ext(s, idx), b = ext(s, partnerIdx);
  let gv = 0, tv = 0;
  for (const k in give) { if ((a.inv[k] | 0) < give[k]) return { ok: false, reason: 'missing_give' }; gv += valueOf(k) * give[k]; }
  for (const k in take) { if ((b.inv[k] | 0) < take[k]) return { ok: false, reason: 'missing_take' }; tv += valueOf(k) * take[k]; }
  const p = getNpc(s, partnerIdx), margin = 1 + Math.max(-0.15, (60 - p.esteem) / 400);
  if (gv < tv * margin) return { ok: false, reason: 'unfair', gv, tv: Math.ceil(tv * margin) };
  for (const k in give) { a.inv[k] -= give[k]; b.inv[k] = (b.inv[k] | 0) + give[k]; }
  for (const k in take) { b.inv[k] -= take[k]; a.inv[k] = (a.inv[k] | 0) + take[k]; }
  return { ok: true, gv, tv };
}

export function runBlackMarket(s, idx, action, item) {
  const n = getNpc(s, idx), e = ext(s, idx), price = valueOf(item);
  const banned = s.domains.some((d) => d.laws & (1 << LAWS.indexOf('open_market'))) ? 0.5 : 1;
  if (action === 'sell') {
    if ((e.inv[item] | 0) < 1) return { ok: false, reason: 'missing' };
    e.inv[item]--;
    const pay = Math.round(price * 0.6 * banned);
    setNpc(s, idx, { copper: n.copper + pay, esteem: Math.max(0, n.esteem - 1) });
    if (s.rng() < 0.08) { setNpc(s, idx, { bountyOrDebt: n.bountyOrDebt + 15 }); return { ok: true, pay, caught: true }; }
    return { ok: true, pay };
  }
  if (action === 'buy') {
    const cost = Math.round(price * 1.8);
    if (n.copper < cost) return { ok: false, reason: 'copper' };
    setNpc(s, idx, { copper: n.copper - cost }); e.inv[item] = (e.inv[item] | 0) + 1;
    return { ok: true, cost };
  }
  return { ok: false, reason: 'action' };
}
barterTrade.valueOf = valueOf; // prix de référence (commerce en dialogue, interact_npc)
