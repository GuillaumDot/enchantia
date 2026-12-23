// www/src/town_life.js — Habitants des bourgs (pur, 0 DOM/Three) : un foyer par maison (chef de famille + conjoint + enfants,
// même nom de famille, enfants qui ressemblent au parent), métier lié au bâtiment (forgeron à la forge, prêtre au temple,
// fermiers aux champs, marchands sur la place, gardes aux portes) ; caravaniers, aubergiste, bûcherons, pèlerins et bandits occupent les lieux
// de settle_sites.js (repaire = tanière des bandits). Ancres persistantes dans ext : home (porte côté rue),
// house (intérieur), work (+ wf point regardé), hearth (place du bourg), town. Lues par npc_routine.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, setNpc, getNpc, hash2D } from './state.js';
import { generateUniqueNpcProfile } from './progression.js';
import { fitGoal } from './physique.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { USE, homesOf } from './town_use.js';
import { heart } from './settle_halls.js';
import { coronFolk } from './mine_jobs.js';

const FL = MATH_CAPS.FLAGS;
// Métier (indice CLASSES -> rôle npc_look) : 0 garde, 2 érudit, 3 prêtre, 4 forgeron, 5 fermier, 6 chasseur, 7 marchand/mendiant
const JOB = { smithy: 4, temple: 3, barracks: 0, prison: 0, tavern: 7, tavern_port: 7, black_market: 7, mill: 5, herbalist: 3, stable: 6, bathhouse: 7, cemetery: 3 };
const TRADES = [5, 4, 7, 5, 2, 6, 5, 3, 5];
const SURNAMES = ['Lefèvre', 'Meunier', 'Charron', 'Tisserand', 'Berger', 'Vasseur', 'Morel', 'Fournier', 'Dubois', 'Ferrand',
  'Marchal', 'Chevrier', 'Pelletier', 'Lavandier', 'Roux', 'Delaunay'];

const r2 = (p) => [Math.round(p[0]), Math.round(p[1])];
const H = (s, x, y, k) => hash2D(x * 31 + k, y, s.seed) >>> 0;

const RING9 = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]; // 2e cercle : deux portes face à face dans une ruelle
// a : ancres (home/house/work/wf/hearth/town/den) + host (bandit hostile), zone, lvl. Jamais dans un mur ni une maison (collide.js).
function settle(s, x, y, disc, taken, a) {
  for (const [ox, oy] of RING9) { // case de départ libre la plus proche (deux habitants ne s'empilent jamais)
    const xx = x + ox, yy = y + oy, k = xx * 4096 + yy;
    if (taken.has(k) || (s.blocked && s.blocked(xx, yy))) continue;
    taken.add(k);
    const h = H(s, xx, yy, disc), host = !!a.host;
    const idx = dispatchIntent(s, { type: 'spawn', npc: { gridX: xx, gridY: yy, faction: host ? 2 : 1, bitFlags: host ? FL.HOSTILE : FL.CIVIL, zone: a.zone || (SETTLEMENTS[a.town] || {}).zone || 1, copper: 8 + (h % 45) } });
    if (!(idx >= 0)) return -1;
    generateUniqueNpcProfile(s, idx);
    setNpc(s, idx, { primaryDisc: disc }); const e = s.ext[idx]; e.cls = disc;
    setNpc(s, idx, { bodyFitness: fitGoal({ primaryDisc: disc, entityId: idx + 1, ageLife: 3 }) }); // le corps de son métier (physique.js) : sa force en découle (heft.js)
    if (a.lvl || host || disc === 0) setNpc(s, idx, { level: a.lvl || (host ? 4 + (h % 4) : 6 + (h % 6)) }); // gardes aguerris, bandits
    const free = !(s.blocked && s.blocked(x, y)); // ancre sur un décor (feu, étal) : le foyer est la case trouvée
    Object.assign(e, { home: free ? [x, y] : [xx, yy], hearth: a.hearth, town: a.town, work: a.work || [x, y] });
    if (a.wf) e.wf = a.wf; if (a.house) e.house = a.house; if (a.den) e.den = a.den;
    if (disc === 7 && !host) e.job = 'merchant'; // étal / auberge : jamais mendiant (npc_look)
    return idx;
  }
  return -1;
}

function nearest(list, x, y) { let b = null, bd = 1e9; for (const p of list) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; b = p; } } return b; }

// Lieu de travail d'un métier dans le bourg t (le bâtiment du métier s'il existe, sinon le lieu naturel).
function workOf(t, disc, lot, h, sites) {
  if (lot && (lot.loc || lot.shop) && disc !== 0) return { work: lot.door, wf: [lot.x, lot.y] };
  if (disc === 0) { const g = sites.gates[h % Math.max(1, sites.gates.length)]; return g ? { work: g } : { work: sites.plaza }; }
  if (disc === 5 && t.farms.length) { const f = t.farms[h % t.farms.length]; return { work: r2([f.x, f.y]), wf: r2([f.x + Math.cos(f.a), f.y + Math.sin(f.a)]) }; }
  if (disc === 4 && sites.smithy) return { work: sites.smithy.door, wf: [sites.smithy.x, sites.smithy.y] };
  if (disc === 3 && sites.temple) return { work: sites.temple.door, wf: [sites.temple.x, sites.temple.y] };
  if (disc === 7 && sites.stalls.length) { const st = sites.stalls[h % sites.stalls.length]; return { work: st, wf: sites.plaza }; }
  if (disc === 6) { const a = (h % 628) / 100, d = t.r + 7; return { work: r2([t.x + Math.cos(a) * d, t.y + Math.sin(a) * d]) }; } // chasseur : lisière
  return { work: sites.plaza, wf: sites.plaza };
}

// Le guet du bourg : un garde à chaque porte, plus cité 3, ville close 2, fort 1, village 1 (avec les gardes de porte, deux ou trois quarts ;
// le double affamait les bourgs l'hiver : fusion 85-100).
// Tous logent à la caserne (sinon la prison, sinon une maison du quartier d'armes) : ils n'y dorment plus au pied de la porte.
// Le garde de porte sert le roi (garnison, army.js) ; les autres sont les miliciens du bourg (ext.guet), payés par sa caisse.
const GARRISON = { city: 3, town: 2, village: 1, fort: 1 };
function garrison(s, t, sites, plaza, taken) {
  const bar = t.lots.find((l) => l.loc === 'barracks' || l.shop === 'barracks') || t.lots.find((l) => l.loc === 'prison') || t.lots.find((l) => l.q === 'arms');
  const lodge = (i) => { if (i < 0) return 0; if (bar) { s.ext[i].house = [Math.round(bar.x), Math.round(bar.y)]; s.ext[i].home = bar.door; } return 1; };
  let n = 0;
  if (t.kind !== 'hamlet') for (const g of sites.gates) n += lodge(settle(s, g[0], g[1], 0, taken, { hearth: plaza, town: t.id, work: g })); // garde posté à chaque porte
  const add = GARRISON[t.kind === 'hamlet' && t.walls.length ? 'fort' : t.kind] | 0;
  const posts = sites.gates.length ? sites.gates : t.gates.filter((g) => g.a !== undefined).map((g) => r2([g.x, g.y]));
  for (let k = 0; k < add; k++) {
    const w = posts.length ? posts[k % posts.length] : plaza, a = { hearth: plaza, town: t.id, work: w };
    let i = bar ? settle(s, bar.door[0], bar.door[1], 0, taken, a) : -1; if (i < 0) i = settle(s, w[0], w[1], 0, taken, a);
    if (i >= 0) s.ext[i].guet = 1; n += lodge(i); // milicien du guet, payé par la caisse du bourg (livelihood 'watch'), pas soldat du roi
  }
  return n;
}

const SMALL = { city: 10, town: 6, village: 5, hamlet: 3 }; // les premiers foyers d'un bourg ont des enfants ; les suivants, un ou deux adultes
const discOf = (s, l) => JOB[l.loc || l.shop] ?? TRADES[H(s, l.x, l.y, 7) % TRADES.length];
// La capitale a toujours deux lettrés : l'un finit maire (mayor.js), l'autre enseigne et l'on vient de loin. Le tirage en manque : ce sont ses derniers foyers sans atelier.
const sagesOf = (s, t, homes) => { const n = t.id ? 0 : 2 - homes.filter((l) => discOf(s, l) === 2).length; return n > 0 ? homes.filter((l) => !l.loc && !l.shop && discOf(s, l) !== 2).slice(-n) : []; };
function household(s, t, lot, taken, sites, hh, small, sage) {
  const h = H(s, lot.x, lot.y, 7), disc = sage ? 2 : discOf(s, lot), plaza = sites.plaza;
  const base = { hearth: plaza, town: t.id, house: [Math.round(lot.x), Math.round(lot.y)] }, fam = SURNAMES[(h >>> 5) % SURNAMES.length];
  const head = settle(s, lot.door[0], lot.door[1], disc, taken, { ...base, ...workOf(t, disc, lot, h >>> 9, sites) });
  if (head < 0) return 0;
  const he = s.ext[head], sex = disc === 0 ? 0 : (h >>> 12) % 100 < 28 ? 1 : 0, mem = [head];
  Object.assign(he, { sex, fam }); setNpc(s, head, { householdId: hh });
  if ((h >>> 3) % 100 < (small ? 45 : 70)) { // conjoint : tient le foyer ou travaille aux champs
    const job = 5, sp = settle(s, lot.door[0], lot.door[1], job, taken,
      { ...base, ...((h >>> 16) & 1 ? { work: lot.door, wf: [lot.x, lot.y] } : workOf(t, job, null, h >>> 17, sites)) });
    if (sp >= 0) {
      Object.assign(s.ext[sp], { sex: 1 - sex, fam, spouse: head, age: Math.max(18, he.age + ((h >>> 20) % 11) - 5) }); he.spouse = sp; mem.push(sp);
      setNpc(s, head, { bitFlags: FL.CIVIL | FL.ALIVE | FL.MARRIED }); setNpc(s, sp, { bitFlags: FL.CIVIL | FL.ALIVE | FL.MARRIED, householdId: hh });
      const kids = small ? 0 : (h >>> 22) % 3;
      for (let k = 0; k < kids; k++) {
        const c = settle(s, lot.door[0], lot.door[1], 5, taken, { ...base, work: lot.door });
        if (c < 0) break;
        const ce = s.ext[c]; Object.assign(ce, { fam, kin: k & 1 ? sp : head, sex: (h >>> (24 + k)) & 1, age: 5 + ((h >>> (26 + k)) % 9), parents: [head, sp] });
        setNpc(s, c, { ageLife: ce.age < 11 ? 1 : 2, hp: 50, maxHp: 50, level: 1, householdId: hh });
        (he.children || (he.children = [])).push(c); (s.ext[sp].children || (s.ext[sp].children = [])).push(c); mem.push(c);
      }
    }
  }
  return mem.length;
}

// Artisans des ateliers (town_use : lot.use 'workshop') : un adulte du bourg dont le travail n'a pas de lieu propre (la place) y passe
// ses journées ; il en a la clé (owner.js lit ext.atel).
function crafts(s, t, i0) {
  const free = [], home = [], last = [], at = (p, q) => !!p && !!q && p[0] === q[0] && p[1] === q[1];
  for (let i = i0; i < s.npcCount; i++) { // d'abord qui n'a pas de lieu de travail (la place), puis le conjoint qui tient la maison
    const e = s.ext[i]; if (!e || e.town !== t.id || (e.cls | 0) === 0 || (getNpc(s, i).ageLife & 7) < 3) continue;
    if (at(e.work, e.hearth)) free.push(i); else if (e.spouse !== undefined && at(e.wf, e.house)) (i < e.spouse && t.lots.some((l) => (l.loc || l.shop) && Math.round(l.x) === e.house[0] && Math.round(l.y) === e.house[1]) ? last : home).push(i); // l'aubergiste, le prêtre, le forgeron ne quittent leur maison qu'en dernier recours
  }
  free.push(...home, ...last);
  for (const l of t.lots) {
    if (l.use !== 'workshop') continue;
    const i = free.shift(); if (i === undefined) break;
    if (l.part) { const h = t.lots[l.part - 1]; Object.assign(s.ext[i], { work: h.door, wf: heart(h), craft: 'cuisinier' }); continue; } // l'atelier est devenu la cuisine de la taverne (settle_halls.js)
    Object.assign(s.ext[i], { work: l.door, wf: [l.x, l.y], atel: [l.x, l.y], craft: l.craft });
  }
}

export function populateTowns(s) {
  const taken = new Set(); let n = 0, hh = 1;
  for (const t of SETTLEMENTS) {
    if (t.camp) for (let i = 0; i < 3; i++) if (settle(s, t.camp[0] + (i - 1) * 2, t.camp[1] + (i & 1 ? 2 : -2), [7, 7, 0][i], taken, { hearth: t.camp, town: t.id, wf: t.camp }) >= 0) n++; // caravaniers au carrefour
    if (!USE.CAP[t.kind]) continue;
    const by = (k) => t.lots.find((l) => l.loc === k), plaza = [Math.round(t.x), Math.round(t.y) + 1];
    const sites = { plaza, smithy: by('smithy'), temple: by('temple') || by('cemetery'), stalls: [],
      gates: t.walls.filter((w) => w.k === 'gate' && !w.post).map((w) => r2([t.x + (w.x - t.x) * 0.86, t.y + (w.y - t.y) * 0.86])) };
    if (t.stalls && t.stalls.length) sites.stalls = t.stalls; // villes tracées : devant chaque étal (settle_urban.js)
    else if (t.market) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5, r = (t.kind === 'city' ? 4 : 2.6) - 2.2; sites.stalls.push(r2([t.x + Math.cos(a) * r, t.y + Math.sin(a) * r])); }
    const homes = homesOf(t), sages = sagesOf(s, t, homes), i0 = s.npcCount; // logis (town_use.js) : échoppes des bourgs lointains (lot.shop) d'abord ; au-delà des premiers, petits foyers sans enfant
    homes.forEach((l, k) => { n += household(s, t, l, taken, sites, hh, k >= SMALL[t.kind], sages.includes(l)); hh = hh % 254 + 1; });
    crafts(s, t, i0); // chaque atelier a son artisan, pris parmi les habitants du bourg
    for (const f of t.farms) if (f.house) { // fermier qui vit à sa ferme
      const home = r2(f.hay), i = settle(s, home[0], home[1], 5, taken, { hearth: plaza, town: t.id, house: [f.house.x, f.house.y], work: r2([f.x, f.y]), wf: r2([f.x + Math.cos(f.a), f.y + Math.sin(f.a)]) });
      if (i >= 0) { s.ext[i].fam = SURNAMES[(H(s, f.house.x, f.house.y, 3) >>> 4) % SURNAMES.length]; n++; }
    }
    n += garrison(s, t, sites, plaza, taken); // gardes des portes et guet : deux ou trois quarts de nuit (ward.js)
    if (sites.stalls.length > 1) for (let i = 0; i < 2; i++) if (settle(s, plaza[0] + (i ? -2 : 2), plaza[1], 7, taken, { hearth: plaza, town: t.id, work: sites.stalls[i], wf: plaza }) >= 0) n++; // marchands ambulants
  }
  for (const t of SITES) { const n0 = s.npcCount; // aubergiste, palefrenier, bûcherons, pèlerins, bandits : chacun à son poste, veillée au feu du lieu
    const fire = t.camp || [t.x, t.y], lot = t.lots[0], house = lot && t.kind !== 'bandit' ? heart(lot) : null;
    for (const a of t.anchors) { if (a.fam) continue; // maison du coron : un foyer entier (mine_jobs.coronFolk)
      const i = settle(s, a.x, a.y, a.disc, taken, { hearth: fire, town: t.id, work: [a.x, a.y], wf: fire, house, host: a.host, zone: t.zone, lvl: a.lvl,
        den: a.host ? [t.x, t.y] : null }); // repaire = tanière : les bandits y patrouillent et y dorment
      if (i >= 0) { n++; s.ext[i].site = t.key; }
    }
    if (t.kind === 'hut') pair(s, n0, t); // cabane des bois : un couple qui vit de la forêt (settle_huts.js)
  }
  n += coronFolk(s, taken, settle, hh); // les corons : piqueurs, boiseurs, herscheurs, trieuses, galibots (mine_jobs.js)
  return n;
}
populateTowns.SURNAMES = SURNAMES;

function pair(s, i0, t) { // les deux premiers habitants d'une cabane : mari et femme, même nom, foyer commun
  const a = i0, b = i0 + 1; if (b >= s.npcCount || s.ext[a].site !== t.key || s.ext[b].site !== t.key) return;
  const h = H(s, t.x, t.y, 11), fam = SURNAMES[(h >>> 4) % SURNAMES.length], sex = (h >>> 9) & 1, hh = 200 + (t.id % 50);
  Object.assign(s.ext[a], { fam, sex, spouse: b }); Object.assign(s.ext[b], { fam, sex: 1 - sex, spouse: a });
  for (const i of [a, b]) setNpc(s, i, { bitFlags: FL.CIVIL | FL.ALIVE | FL.MARRIED, householdId: hh });
}
