// www/src/world_quests.js — Quêtes nées de l'état du monde (pur, 0 DOM/Three/aléa). Plus de travail tiré d'une liste : un besoin
// existe parce que le monde le crée (des brigands aux portes, une meute près des fermes, la disette, l'hiver sans bois, une forge sans
// minerai, une maison qui tombe, un complot dans la cité), il a un vrai commanditaire (celui que ça touche), un vrai payeur (le trésor
// du roi, la caisse du bourg, sa propre bourse : on ne paie jamais plus que ce qu'elle contient) et un vrai effet (le grenier se
// remplit, la forge rallume, l'agent des Écorcheurs fuit). Le besoin disparaît-il sans le héros ? La quête s'éteint d'elle-même.
// Les autres domaines (bêtes, bandes, rouliers) branchent leurs propres causes par registerNeedSource(fn) : fn(s) -> [besoins].
// Besoin = { id, k, town, giver, kind, key, n, rw, pay: 'crown'|'town'|'giver', say, ti, x?, y?, place?, lot?, tg? }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { npcRole } from './npc_look.js';
import { beastKind } from './herd.js';
import { townOf, townWage } from './economy.js';
import { townPlight } from './causes.js';
import { frozen } from './climate.js';
import { addWear } from './entropy.js';
import { CROWN, alive, crownPay, chronicle } from './crown.js';
import { tradeOf } from './livelihood.js';
import { expose } from './unrest.js';
import { selfNeeds } from './need_self.js'; import { legendGroup } from './lgd_life.js';
import { faunaNeeds } from './fauna_need.js'; // renard du poulailler, lynx des chèvres, goules des tombes

const FL = MATH_CAPS.FLAGS, N = {}, K = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0), SRC = [faunaNeeds];
export const NEED = Object.freeze({ band: 45, pack: 32, bounty: 22, wolf: 14, food: 4, wood: 4, ore: 3, plank: 4, spy: 40, agent: 60 });
export const registerNeedSource = (fn) => { if (!SRC.includes(fn)) SRC.push(fn); return SRC.length; };
const DIR = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const dirOf = (T, x, y) => DIR[(Math.round(Math.atan2(y - T.y, x - T.x) / (Math.PI / 4)) + 8) % 8];
const of = (T) => (T.name.startsWith('Les ') ? 'des ' + T.name.slice(4) : 'de ' + T.name);

function scan(s) { // un passage : brigands et loups vivants, habitants par bourg et par métier, capitaines
  const out = { host: [], wolf: [], by: {} };
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || i === s.playerIdx) continue;
    if (n.bitFlags & FL.BEAST) { if (beastKind(n, s.ext[i]) === 'wolf' && !(s.ext[i] && (s.ext[i].tamed || s.ext[i].follow || legendGroup(s, s.ext[i].grp)))) out.wolf.push([n.gridX, n.gridY]); continue; }
    if (n.bitFlags & FL.HOSTILE) { out.host.push([n.gridX, n.gridY]); continue; }
    const e = s.ext[i]; if (!e || e.town === undefined || e.site !== undefined || (n.ageLife & 7) < 3 || e.follow) continue;
    const b = out.by[e.town] || (out.by[e.town] = {}), k = e.unit !== undefined ? (e.rank ? 'captain' : 'soldier') : tradeOf(s, i, n, e);
    (b[k] || (b[k] = [])).push(i);
  }
  return out;
}
const near = (list, T, r) => { let c = 0, x = 0, y = 0; for (const p of list) if (Math.hypot(p[0] - T.x, p[1] - T.y) <= r + (T.r || 0)) { c++; x += p[0]; y += p[1]; } return c ? { c, x: Math.round(x / c), y: Math.round(y / c) } : null; };
const first = (b, ...keys) => { for (const k of keys) if (b[k] && b[k].length) return b[k][0]; return -1; };

// Besoins d'un bourg (detect) : tout ce qu'on peut lire de son état ce jour. Ce que paie la caisse du bourg, c'est le maire qui le donne (mayor.js).
function detect(s, T, sc, R) {
  const id = T.id, t = townOf(s, id), b = sc.by[id] || {}, out = []; if (!t) return out;
  const add = (k, giver, d) => { if (giver >= 0) out.push({ id: k + ':' + id + (d.tg !== undefined ? ':' + d.tg : ''), k, town: id, giver, ...d }); };
  const band = near(sc.host, T, NEED.band), pl = townPlight(s, id), why = (...k) => { const c = pl.find((x) => k.includes(x.kind)); return c ? ' ' + c.line : ''; }; // la cause réelle (causes.js) : ce que le bourg sait d'eux
  if (band) { const n = Math.min(3, band.c), arm = first(b, 'captain', 'soldier', 'watch'), crown = arm >= 0 && !!R; // sans soldat au bourg, c'est la caisse du bourg qui paie
    add('band', crown ? arm : first(b, 'mayor', 'innkeeper', 'merchant', 'farmer', 'peasant'), { kind: 'hunt', key: 'bandit', n, x: band.x, y: band.y, rw: NEED.bounty * n, pay: crown ? 'crown' : 'town', ti: crown ? 'Prime du roi' : 'Les brigands du chemin',
      say: `Des brigands rôdent ${dirOf(T, band.x, band.y)} ${of(T)}, ${band.c > 1 ? band.c + ' au moins' : 'un seul, mais armé'}. ${crown ? 'Le roi' : 'Le bourg'} paie ${NEED.bounty} cuivres par tête : abats-en ${n}.${why('band', 'gang', 'hold', 'camp')}` }); }
  const pack = T.farms && T.farms.length ? near(sc.wolf, T, NEED.pack) : null;
  if (pack) { const n = Math.min(2, pack.c); add('pack', first(b, 'mayor', 'farmer', 'peasant', 'hunter'), { kind: 'hunt', key: 'wolf', n, x: pack.x, y: pack.y, rw: NEED.wolf * n, pay: 'town', ti: 'Les loups aux portes',
    say: `Une meute rôde ${dirOf(T, pack.x, pack.y)} du bourg et vient jusqu'aux bêtes. Abats-en ${n}, la caisse du bourg te paiera.${why('pack')}` }); }
  if (t.want >= 1) add('food', first(b, 'mayor', 'innkeeper', 'merchant', 'miller'), { kind: 'fetch', key: 'meat', n: NEED.food, rw: Math.round(NEED.food * 5 * (1 + t.want * 0.2)), pay: 'town', ti: 'Disette',
    say: `Les greniers ${of(T)} sont presque vides et le marché n'a plus rien à vendre. Rapporte ${NEED.food} viandes : la caisse du bourg te les paiera.` });
  if (frozen(s) && t.g[5] < t.pop / 2) add('wood', first(b, 'mayor', 'home', 'peasant', 'priest'), { kind: 'fetch', key: 'branch', n: NEED.wood, rw: NEED.wood * 3, pay: 'town', ti: 'Du bois pour l\'hiver',
    say: `Le gel mord et les foyers ${of(T)} n'ont plus de bois. Ramasse ${NEED.wood} branches mortes au pied des arbres, le bourg te les paiera.` });
  if (b.smith && t.g[7] < 2 && t.g[8] < 1) add('ore', b.smith[0], { kind: 'fetch', key: 'ore_', n: NEED.ore, rw: NEED.ore * 9, pay: 'giver', ti: 'La forge froide',
    say: `Ma forge est froide : plus un gramme de minerai au bourg. Ramène-m'en ${NEED.ore}, je te paie de ma bourse.` });
  const u = R && R.ur[id], cap = first(b, 'captain');
  if (u && u[1] && u[2] === 1 && alive(s, u[3]) && cap >= 0) { const w = s.ext[u[3]].work || [T.x, T.y];
    add('plot', cap, { kind: 'visit', key: 'plot', n: 1, rw: NEED.spy, pay: 'crown', x: w[0], y: w[1], place: 'l\'étal du meneur', tg: u[3], ti: 'Les murmures de la guilde',
      say: `Les marchands ${of(T)} complotent contre la dîme, et quelqu'un mène la danse. Va observer le plus riche d'entre eux, à son étal, et reviens me dire ce que tu as vu.` }); }
  if (R && id === CROWN.seat && R.ec.length > 1 && R.u[0] && alive(s, R.u[0].c)) { const a = R.ec[1], w = (s.ext[a] && s.ext[a].work) || [T.x, T.y];
    add('spy', R.u[0].c, { kind: 'visit', key: 'spy', n: 1, rw: NEED.agent, pay: 'crown', x: w[0], y: w[1], place: 'la place', tg: a, ti: 'Les yeux des Écorcheurs',
      say: 'Les Écorcheurs ont des yeux dans la capitale : un miséreux de la place leur parle la nuit. Va voir de près qui tend la main, et reviens me le désigner.' }); }
  return out;
}

// Tous les besoins du jour (mis en cache jusqu'au lendemain), ou ceux d'un seul bourg.
export function needsOf(s, town) {
  if (!s.w || !s.w.eco) return []; // monde sans bourgs vivants (tests unitaires) : pas de besoins
  const wt = s.wt || (s.wt = {});
  if (!wt.nd || wt.nd.d !== s.day) {
    const sc = scan(s), R = s.w && s.w.rk, list = [];
    for (const T of TOWNS) list.push(...detect(s, T, sc, R));
    list.push(...selfNeeds(s, sc)); // maison qui prend l'eau, sans-toit, malade, roue de fortune : ce que l'habitant ne peut se procurer seul (need_self.js)
    for (const fn of SRC) for (const d of fn(s) || []) if (d && d.id && alive(s, d.giver)) list.push(d);
    wt.nd = { d: s.day, list: list.filter((d) => !(d.pay === 'town' && (d.k === 'band' || d.k === 'pack') && !d.id.startsWith('prime:') && list.some((q) => q.k === d.k && q.town === d.town && q.id.startsWith('prime:')))) }; // la caisse ne paie pas deux fois les mêmes : la prime (zone_bounty.js) tient lieu de battue
  }
  return town === undefined ? wt.nd.list : wt.nd.list.filter((d) => d.town === town);
}
// Le besoin existe-t-il encore (relu sur l'état du monde, pas sur le cache) ? Ce qu'on rapporte reste toujours bienvenu.
export function needLive(s, q) {
  if (!q.w || q.kind === 'fetch' || q.kind === 'stalk') return true; // la traque d'une bête légendaire se clôt quand il apprend sa fin (lgd_trail.stalkState)
  const [k, id] = q.w.split(':'), T = SETTLEMENTS[+id]; if (!T) return true;
  if (k === 'band' || k === 'pack') { const sc = scan(s); return !!near(k === 'band' ? sc.host : sc.wolf, T, k === 'band' ? NEED.band : NEED.pack); }
  return detect(s, T, scan(s), s.w && s.w.rk).some((d) => d.id === q.w) || SRC.some((fn) => (fn(s) || []).some((d) => d && d.id === q.w)); // besoins des sources branchées (registerNeedSource)
}

// Demande que l'habitant i peut faire au héros ce jour, née d'un besoin réel (quests.questOffer la préfère à tout). null sinon.
export function needOffer(s, i) {
  const list = needsOf(s); if (!list.length) return null;
  const busy = new Set((s.quests || []).filter((q) => !q.done && q.w).map((q) => q.w));
  const d = list.find((x) => x.giver === i && (!needOffer.want || x.id === needOffer.want) && !busy.has(x.id) && !(x.kind === 'stalk' && (s.quests || []).some((q) => !q.done && q.kind === 'stalk' && q.tg === x.tg))); if (!d) return null;
  const n = getNpc(s, i, N), q = { giver: n.entityId, idx: i, role: npcRole(n, s.ext[i]), key: d.key, n: d.n, reward: d.rw, done: false, day: s.day, kind: d.kind, ch: 0, have: 0,
    w: d.id, pay: d.pay, town: d.town, say: d.say, ti: d.ti };
  if (d.kind === 'visit') Object.assign(q, { x: d.x, y: d.y, r: 3, place: d.place, tg: d.tg });
  if (d.kind === 'stalk') Object.assign(q, { tg: d.tg, x: d.x, y: d.y });
  if (d.lot) q.lot = d.lot;
  if (d.use) Object.assign(q, { use: d.use, tg: d.tg }); // à quoi ça va servir, et pour qui (need_use.js)
  return q;
}

// À la remise : le payeur verse ce qu'il peut (jamais plus que sa bourse), puis l'effet sur le monde. Retourne les cuivres versés.
export function questPay(s, q, i) {
  const want = q.reward | 0, R = s.w && s.w.rk; let paid = 0;
  if (q.pay === 'crown' && R) paid = crownPay(s, R, want);
  else if (q.pay === 'town') paid = townWage(s, q.town, want);
  if (paid < want && alive(s, i)) { const g = getNpc(s, i, K), more = Math.max(0, Math.min(g.copper, want - paid)); setNpc(s, i, { copper: g.copper - more }); paid += more; }
  const [k] = (q.w || '').split(':');
  // vivres, bois, minerai remis : ils rejoignent les réserves du bourg par quests.turnInQuest -> outfit.takeIn ; le reste sert au commanditaire (need_use)
  if (k === 'ruin' && q.lot) addWear(s, q.lot, -45); // anciennes sauvegardes
  if (k === 'plot' && R && alive(s, q.tg)) { const u = R.ur[q.town], g = getNpc(s, q.tg, K), fine = g.copper >> 1; setNpc(s, q.tg, { copper: g.copper - fine }); R.c += fine; s.ext[q.tg].jl = s.day + 3; if (u) { u[1] = 0; u[2] = 0; u[0] = Math.max(0, u[0] - 15); } chronicle(s, R, 'plot_bared', q.town); }
  if (k === 'spy' && R) expose(s, R, q.tg);
  if (s.wt && s.wt.nd) s.wt.nd.d = -1; // les besoins se relisent
  return paid;
}
