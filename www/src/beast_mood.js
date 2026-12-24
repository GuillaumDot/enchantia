// www/src/beast_mood.js — Tempérament des bêtes sauvages (pur, 0 DOM/Three/aléa). Une bête n'attaque plus « parce que c'est une bête » :
// le loup compte sa meute et craint le feu, le sanglier défend ses marcassins et sa distance, l'ours son antre ; la faim et les
// blessures changent tout. 2 = agressive (menace, threat.js), 1 = sur ses gardes (grogne, tient sa place), 0 = craintive (fuit).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { bloodScent } from './wounds.js';
import { faunaOf, tameKind, nightOut } from './fauna.js';
import { LGD, lgdSheet } from './lgd_data.js';
import { lawOf } from './zone_law.js';

const FL = MATH_CAPS.FLAGS, O = {}, Q = {};
export const TEMPER = Object.freeze({ FEAR: 0, WARY: 1, ANGRY: 2 });
export const MOOD = Object.freeze({ fire: 4, far: 12, boar: 3, den: 6, cub: 4, pack: 3, post: 9 }); // rayons (cases) et taille de meute hardie
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// Un feu de camp allumé à moins de r cases de (x, y) : les bêtes n'approchent pas d'un bivouac.
export function fireNear(s, x, y, r = MOOD.fire) {
  for (const m of s.structures || []) if (m.kind === 'campfire' && !m.broken && !m.taken && !m.out && Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= r) return true;
  return false;
}

// Adultes vivants du groupe de i (meute, harde). Sans groupe connu : 9 (bête isolée « à l'ancienne », toujours hardie).
export function packSize(s, i) {
  const g = s.ext[i] && s.ext[i].grp; if (g === undefined) return 9;
  let c = 0;
  for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (e && e.grp === g) { const o = getNpc(s, j, O); if (o.bitFlags & FL.ALIVE && (o.stage | 0) >= 1) c++; } }
  return c;
}

// Suit-elle un alpha vivant (ext.alf, zone_threats.js) ? L'alpha lui-même : oui.
export function ledByAlpha(s, e) {
  if (e.alf) return true; const L = e.lead >= 0 ? s.ext[e.lead] : null;
  return !!(L && L.alf && L.grp === e.grp && getNpc(s, e.lead, O).bitFlags & FL.ALIVE);
}

function cubNear(s, g, p) { // un petit du groupe g à portée du joueur : la mère charge
  for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (e && e.grp === g) { const o = getNpc(s, j, O); if (o.bitFlags & FL.ALIVE && !(o.stage | 0) && cheb(o, p) <= MOOD.cub) return true; } }
  return false;
}

// Tempérament de la bête i (n = son état) face au joueur. Loin du joueur (> 12 cases) : inchangé (2) pour rester bon marché.
export function beastTemper(s, i, n) {
  const e = s.ext[i] || {}, v = n.beastVar & 3;
  if (e.boss) return 2;
  if (e.lgd && s.playerIdx >= 0 && lgdSheet(n, e).war) return cheb(n, getNpc(s, s.playerIdx, Q)) <= LGD.anger ? 2 : 1; // la légende laisse venir, puis charge
  if (beastTemper.heart) { const h = beastTemper.heart(s, i, n, e); if (h >= 0) return h; } // terrifiée : elle fuit ; attachée au héros : elle ne l'attaque pas (beast_heart.js)
  if (v === 3) return 0; // cerfs et bétail : jamais une menace
  if (e.grp === undefined || s.playerIdx < 0) return 2;
  const p = getNpc(s, s.playerIdx, Q), d = cheb(n, p);
  if (d > MOOD.far) return 2;
  if (e.kind === 'golem') { const w = e.den || e.home; return (!w || Math.max(Math.abs(n.gridX - w[0]), Math.abs(n.gridY - w[1])) <= MOOD.post) && (d <= faunaOf(e).ring[1] || (e.prov | 0) > s.tick) ? 2 : 1; } // il garde sa ruine : il frappe dans son cercle, ne craint ni feu ni blessure, et retourne à son poste
  if ((e.prov | 0) > s.tick) return 2; // provoquée (blessée par le joueur ou les siens)
  const hurt = n.hp < n.maxHp * 0.35, starving = n.hunger > 200 / lawOf(s, i).bold || (v === 0 && d <= 8 && bloodScent(s, s.playerIdx) > 0); // l'odeur du sang rend la meute hardie (wounds.js)
  if (faunaOf(e)) return faunaTemper(s, e, n, p, d, hurt, starving, i);
  if (hurt) return v === 2 ? 2 : 0; // l'ours blessé devient fou, les autres décrochent
  const alf = ledByAlpha(s, e); if (alf && v === 0 && packSize(s, i) >= 2) return 2; // derrière un alpha (Z5), ni le feu ni le jour ne les arrêtent
  if (!starving && !alf && (fireNear(s, p.gridX, p.gridY) || fireNear(s, n.gridX, n.gridY))) return 1; // le feu les tient à distance
  if (v === 0) { // loup : hardi en meute ou affamé, prudent à deux, fuyant seul
    const k = packSize(s, i), night = s.minute < 360 || s.minute >= 1200;
    if (k >= MOOD.pack || starving) return 2;
    if (k === 2) return night || n.hunger > 120 ? 2 : 1;
    return 0;
  }
  if (v === 1) return d <= MOOD.boar || cubNear(s, e.grp, p) ? 2 : 1; // sanglier : charge si on entre dans sa distance ou près des marcassins
  const den = e.den || e.home; // ours : défend son antre, attaque s'il a faim ou si on le serre de trop près
  if (d <= 2 || n.hunger > 150 || (den && Math.max(Math.abs(den[0] - p.gridX), Math.abs(den[1] - p.gridY)) <= MOOD.den)) return 2;
  return 1;
}

// Renard : fuit, sauf acculé. Lynx : se tient à l'écart, gronde si l'on approche, frappe à deux pas ou blessé, ou près de ses petits.
// Goule : la nuit elle attaque, le jour elle se terre ; le feu et la blessure la font fuir (fauna.js).
// La fiche dit le reste (mood, ring = [se méfie, frappe] en cases) : bull, le gros brouteur qui charge qui le serre ou approche son veau ;
// swarm, la vermine hardie en bande la nuit ; brute, le troll, lourd de sommeil le jour, qui attaque à vue la nuit ; guard, la règle du lynx.
function faunaTemper(s, e, n, p, d, hurt, starving, i) {
  const F0 = faunaOf(e), m = F0.mood, R = F0.ring || [6, 2], fire = fireNear(s, p.gridX, p.gridY) || fireNear(s, n.gridX, n.gridY), night = nightOut(s.minute) || n.gridX < -1024; // sous terre, il fait toujours nuit
  if (m === 'shy') return d <= R[0] && !hurt ? 1 : 0;
  if (m === 'night') return fire || hurt ? 0 : night || starving ? 2 : 1;
  if (m === 'blood') return !night || fire || hurt ? 0 : 2; // le vampire : maître la nuit, en fuite au jour et devant le feu
  if (m === 'bull') return hurt || d <= R[1] || cubNear(s, e.grp, p) ? 2 : 1;
  if (m === 'swarm') return fire || hurt || packSize(s, i) < 3 ? 0 : (night || starving) && d <= R[0] ? 2 : 1;
  if (m === 'brute') return hurt ? 2 : fire ? 1 : night ? 2 : d <= R[1] ? 2 : 1;
  if (hurt || d <= R[1] || cubNear(s, e.grp, p)) return 2;
  return fire ? 1 : d <= R[0] || starving ? 1 : 0;
}

// Espèce chasseuse (loup, ours, renard, lynx, goule ; hors bétail / wyrm) ; proie (cerf, chamois, bétail, marcassin).
export const isPredator = (n, e) => !!(n.bitFlags & FL.BEAST) && !(e && (tameKind(e) || e.tamed || e.follow || e.mst !== undefined || (e.kind && !faunaOf(e).pred))) && ((n.beastVar & 3) === 0 || (n.beastVar & 3) === 2);
export const isPrey = (n, e) => !!(n.bitFlags & FL.BEAST) && !(e && (e.boss || e.tamed || e.follow || e.mst !== undefined)) && ((n.beastVar & 3) === 3 || ((n.beastVar & 3) === 1 && !(n.stage | 0)));
