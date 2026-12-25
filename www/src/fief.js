// www/src/fief.js — Le domaine jouable (pur, 0 DOM/Three/aléa) : racheter l'affaire d'un habitant (forge, taverne, moulin, ferme), fonder
// un domaine ou une mine en terre libre, embaucher de vrais habitants (12 au plus) qui gardent leur maison et viennent travailler à pied,
// verser ou prélever au trésor, prendre la production, et lire le registre. La production et les gages : domain.js (stepDomains).
// Pour les autres fils : foundDomain(s, idx, kind, name, x, y) crée le domaine là où leurs règles de construction l'autorisent.
import { MATH_CAPS, LAWS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt } from './interiors.js';
import { claimDomain, hireEmployee, leaveDomain, FIEFS } from './domain.js';
import { barterTrade } from './locations.js';
import { standing, addRepute, placeAt, placeName } from './repute.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const ROOM_KIND = { smithy: 'forge', tavern: 'tavern', tavern_port: 'tavern', inn: 'tavern', mill: 'mill', farm: 'farm' };
const DEAL = { honored: 0.8, liked: 0.9, '': 1.1, disliked: 1.4, feared: 0.5 }; // prix selon l'accueil ; redouté : on lui cède à vil prix
export const LAW_FR = Object.freeze(['Armes interdites', 'Couvre-feu', 'Pas d\'alcool', 'Dîme', 'Chasse gardée', 'Marché ouvert', 'Conscription', 'Clémence']);
export const FLOW_FR = Object.freeze(['Vendre le surplus', 'Nourrir les gens d\'abord', 'Faire des réserves', 'Acheter ce qui manque', 'Réparer', 'Embaucher']);
const ITEM_FR = { food: 'vivres', wheat: 'blé', bread: 'pain', ore_iron: 'minerai de fer', ingot_iron: 'lingots de fer', plank: 'planches' };
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));

export const myDomains = (s, idx = s.playerIdx) => s.domains.filter((d) => d.owner === idx);
// Domaine du héros à portée (r cases), sinon null : on ne gère son bien que sur place.
export function domainNear(s, r = 8) { const p = getNpc(s, s.playerIdx, P); return myDomains(s).find((d) => cheb(p, d.x, d.y) <= r) || null; }
export const wageOf = (n) => 3 + (n.level >> 2);

// L'habitant i tient-il une affaire qu'on peut lui racheter ? { kind, room, price, st } ou null (déjà vendue, simple employé, enfant…).
export function bizOf(s, i) {
  const e = s.ext[i], n = getNpc(s, i, N); if (!e || !e.house || !(n.bitFlags & FL.CIVIL) || (n.ageLife & 7) < 3 || n.bitFlags & FL.EMPLOYEE) return null;
  const room = roomAt(e.house[0], e.house[1]), kind = room && ROOM_KIND[room.type]; if (!kind || !room.out || e.parents) return null;
  if (kind !== 'farm' && !(e.wf && roomAt(e.wf[0], e.wf[1]) === room)) return null; // celui qui y travaille, pas son conjoint
  if (kind === 'farm' && e.spouse != null && e.spouse < i) return null;
  if (s.domains.some((d) => d.room === room.id)) return null;
  const st = e.town !== undefined ? standing(s, e.town) : '';
  return { kind, room, st, price: st === 'hated' ? 0 : Math.round(FIEFS[kind].price * (DEAL[st] ?? 1.1)) };
}

// Rachète l'affaire de l'habitant i : il empoche le prix, reste y travailler (premier employé, intendant) et le héros en devient le maître.
export function buyBusiness(s, idx, i) {
  const b = bizOf(s, i), p = getNpc(s, idx, P); if (!b) return { ok: false, text: 'Je n\'ai rien à vendre.' };
  if (!b.price) return { ok: false, text: 'À toi ? Jamais. Plutôt y mettre le feu.' };
  if (p.copper < b.price) return { ok: false, text: `Il m'en faut ${b.price} cuivres. Reviens quand tu les auras.` };
  if (myDomains(s, idx).length >= 6 || s.domains.length >= 250) return { ok: false, text: 'Tu as déjà trop de biens à tenir.' };
  const n = getNpc(s, i, N), e = ext(s, i), d = { id: s.domains.length + 1, owner: idx, name: `${FIEFS[b.kind].fr} ${placeName.of(b.room.town)}`, kind: b.kind, town: b.room.town, room: b.room.id,
    x: b.room.out[0], y: b.room.out[1], employees: [], flow: b.kind === 'tavern' || b.kind === 'mill' ? 11 : 3, laws: 0, stock: { food: 8 }, treasury: 20, caravans: [], rivals: {}, steward: -1, lastSeen: s.day };
  s.domains.push(d);
  setNpc(s, idx, { copper: p.copper - b.price, domainId: d.id }); setNpc(s, i, { copper: n.copper + b.price });
  hireEmployee(s, d.id, i, 0); e.sold = d.id; // l'ancien maître reste pour son couvert : pas de gages, c'est lui qui tient la boutique
  if (b.st === 'feared') addRepute(s, b.room.town, -2, 3); else addRepute(s, 'm', 2, 0);
  if (!(s.milestones & 2)) { s.milestones |= 2; s.events.push({ t: 'milestone', key: 'domain_claimed', tick: s.tick }); }
  s.events.push({ t: 'fief', kind: b.kind, id: d.id, tick: s.tick });
  return { ok: true, id: d.id, text: b.st === 'feared' ? 'Prends… prends tout. Mais laisse-nous vivre.' : 'Topez là. La maison est à vous, maître ; je reste à l\'ouvrage.' };
}

// Fonde un domaine en terre libre (200 cuivres, clairière dégagée : règles de claimDomain). Mine : seulement hors du Foyer (zone ≥ 2).
export function foundDomain(s, idx, kind = 'hold', name = '', x, y) {
  const p = getNpc(s, idx, P); x = x ?? p.gridX; y = y ?? p.gridY;
  if (!FIEFS[kind] || kind === 'tavern' || kind === 'mill' || kind === 'forge') return { ok: false, text: 'Cela se bâtit ou se rachète dans un bourg.' };
  if (placeAt(x, y) >= 0) return { ok: false, text: 'Cette terre appartient au bourg : il y faut un acte de propriété (une maison vide s\'achète sur place, et l\'on bâtit autour).' };
  if (kind === 'mine' && p.zone < 2) return { ok: false, text: 'Pas de filon par ici. Cherche vers les marches et la montagne.' };
  const r = claimDomain(s, idx, x, y, name || `${FIEFS[kind].fr} de ${(s.ext[idx] || {}).name || 'personne'}`);
  if (!r.ok) return { ok: false, text: r.reason === 'copper' ? 'Il te faut 200 cuivres pour borner la terre.' : r.reason === 'too_close' ? 'Trop près d\'un autre domaine.' : 'Il faut une clairière dégagée.' };
  s.domains[r.id - 1].kind = kind; s.events.push({ t: 'fief', kind, id: r.id, tick: s.tick });
  if (kind === 'mine' && foundDomain.mine && foundDomain.mine(s, idx, s.domains[r.id - 1])) return { ok: true, id: r.id, text: 'Mine fondée : la bouche est percée, là, dans le versant. À toi de creuser, ou d\'embaucher.' }; // mine_found.js
  return { ok: true, id: r.id, text: `${FIEFS[kind].fr} fondé${kind === 'hold' ? '' : 'e'}. Il te faut des bras, à présent.` };
}

// Pourquoi l'habitant i ne peut pas (ou ne veut pas) travailler au domaine d ; '' s'il accepte.
export function employBlock(s, d, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {};
  if (!d || d.owner !== s.playerIdx) return 'Tu n\'as pas de domaine ici.';
  if (!(n.bitFlags & FL.ALIVE) || (n.ageLife & 7) < 3 || !(n.bitFlags & FL.CIVIL) || n.bitFlags & FL.EMPLOYEE || e.follow) return 'Non merci.';
  if (e.job === 'merc') return 'J\'ai déjà un engagement.'; // il est à sa compagnie (merc.js)
  if (d.employees.length >= MATH_CAPS.DOMAIN_EMPLOYEES) return 'Tu as déjà douze personnes à ton service.';
  const st = e.town !== undefined ? standing(s, e.town) : '';
  if (st === 'hated') return 'Travailler pour toi ? Plutôt mendier.';
  const far = e.home && Math.hypot(e.home[0] - d.x, e.home[1] - d.y) > 40;
  if (far && e.spouse != null) return 'C\'est trop loin de chez moi. J\'ai une famille.';
  return '';
}

// Embauche l'habitant i au domaine d (gages par jour selon son métier). Trop loin de chez lui : il vient s'installer au domaine.
export function employ(s, d, i) {
  const why = employBlock(s, d, i); if (why) return { ok: false, text: why };
  const n = getNpc(s, i, N), e = ext(s, i), far = e.home && Math.hypot(e.home[0] - d.x, e.home[1] - d.y) > 40, w = wageOf(n);
  const r = hireEmployee(s, d.id, i, w); if (!r.ok) return { ok: false, text: 'Non merci.' };
  if (far) { e.home = [d.x + 1, d.y + 2]; e.hearth = [d.x, d.y]; delete e.house; }
  return { ok: true, text: `Entendu. ${w} cuivres par jour, et je suis à vous dès demain.`, wage: w };
}

export function dismiss(s, d, i) { const k = d.employees.findIndex((em) => em.idx === i); if (k < 0) return { ok: false, text: '' }; leaveDomain(s, d, k); return { ok: true, text: 'Bien. Je reprends ma vie d\'avant.' }; }

// Verse n cuivres au trésor (n < 0 : prélève). Sur place seulement.
export function fund(s, d, n) {
  const p = getNpc(s, s.playerIdx, P); n = n > 0 ? Math.min(n, p.copper) : -Math.min(-n, d.treasury);
  if (!n) return 0;
  setNpc(s, s.playerIdx, { copper: p.copper + -n }); d.treasury += n; d.lastSeen = s.day;
  return n;
}

// Dépose au domaine ce que le héros porte d'utile : vivres pour ses gens, et la matière que l'affaire transforme. Retourne { clé: n }.
export function supply(s, d) {
  const inv = ext(s, s.playerIdx).inv, inp = (FIEFS[d.kind] || FIEFS.hold).make[2], got = {};
  for (const k of ['bread', 'wheat', 'meat', 'fish', 'turnip', 'cabbage', inp]) {
    const n = inv[k] | 0, to = k === inp || k === 'bread' || k === 'wheat' ? k : 'food'; if (!k || k === 'food' || n <= 0 || got[k]) continue;
    d.stock[to] = (d.stock[to] | 0) + n; delete inv[k]; got[k] = n;
  }
  d.lastSeen = s.day; return got;
}

// Prend la production en stock (tout, ou la clé donnée) dans le sac du héros.
export function takeStock(s, d, key) {
  const inv = ext(s, s.playerIdx).inv, got = {};
  for (const k of key ? [key] : Object.keys(d.stock)) { const n = d.stock[k] | 0; if (n <= 0 || k === 'food') continue; inv[k] = (inv[k] | 0) + n; got[k] = n; delete d.stock[k]; }
  d.lastSeen = s.day;
  return got;
}

// Registre du fief : tout ce que la page affiche, en clair. { title, sub, lines[], staff[{ idx, name?, wage, loy }], stock[[fr, n, clé]], laws, flow }.
export function fiefView(s, d) {
  const K = FIEFS[d.kind] || FIEFS.hold, led = d.led || { in: 0, out: 0, made: {} }, wages = d.employees.reduce((a, em) => a + em.wage, 0);
  const made = Object.keys(led.made).map((k) => `${led.made[k]} ${ITEM_FR[k] || k}`).join(', ');
  const lines = [`Hier : ${made || (led.in ? 'la clientèle' : 'rien de produit')}${led.sold ? `, ${led.sold} vendus` : ''} · recettes ${led.in} c · dépenses ${led.out} c`,
    `Gages dus chaque aube : ${wages} c${d.treasury < wages ? ' — le trésor ne suffit pas, tes gens vont partir' : ''}`];
  if (K.make[2] && K.make[2] !== 'food' && (d.stock[K.make[2]] | 0) < K.make[3]) lines.push(`Il manque ${ITEM_FR[K.make[2]] || K.make[2]} : rien ne sortira demain.`);
  if (!d.employees.length) lines.push('Personne à l\'ouvrage. Parle aux habitants pour les embaucher.');
  return { title: d.name, sub: `${K.fr}${d.town >= 0 ? ' · ' + placeName(d.town) : ''}`, treasury: d.treasury, lines,
    staff: d.employees.map((em) => ({ idx: em.idx, wage: em.wage, loy: getNpc(s, em.idx, N).loyalty, steward: d.steward === em.idx })),
    stock: Object.keys(d.stock).filter((k) => d.stock[k] > 0).map((k) => [ITEM_FR[k] || k, d.stock[k], k, barterTrade.valueOf(k)]), laws: LAWS.map((l, i) => [LAW_FR[i], !!(d.laws & (1 << i))]), flow: FLOW_FR.map((l, i) => [l, !!(d.flow & (1 << i))]) };
}
