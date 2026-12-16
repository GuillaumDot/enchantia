// www/src/keys.js — Les clés (pur, 0 DOM/Three/aléa). Chaque membre du foyer (adolescent et plus) a la clé de sa maison : porte et coffre ;
// le commis d'une affaire rachetée a celle de l'échoppe ; les gardes du bourg ont celle des poternes. Une clé restée chez son
// porteur n'est jamais stockée : elle se déduit de qui habite où (owner.residents) et de qui sert où. Seule une clé sortie (prise sur
// un mort, confiée au héros) devient un objet du sac : 'key_h<pièce>' ou 'key_g<portail>' (dictionnaire du sac, quelques octets).
// Une maison est fermée à clé quand personne du foyer n'y est (PRIVATE) ; un enfant sans clé attend sur le seuil qu'un grand rentre.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { roomAt, roomById, GATES } from './interiors.js';
import { residents } from './owner.js';
import { SETTLEMENTS } from './settlement.js';

const FL = MATH_CAPS.FLAGS, N = {}, E0 = Object.freeze({});
export const KEYS = Object.freeze({ kid: 2, trust: 60 }); // âge (ageLife & 7) à partir duquel on a sa clé ; affection ou estime (ext.op) pour confier un double
export const PRIVATE = /^(house|cottage|manor|farm|cabin|shack)$/; // maisons d'habitation : fermées quand le foyer est sorti
export const keyOf = (what, id) => 'key_' + (what === 'gate' ? 'g' : 'h') + id;
export function keyRef(key) { const m = /^key_([hg])(\d+)$/.exec(key || ''); return m ? { what: m[1] === 'g' ? 'gate' : 'door', id: +m[2] } : null; }
const stage = (n) => n.ageLife & 7;
const alive = (n) => (n.bitFlags & (FL.ALIVE | FL.DEAD)) === FL.ALIVE;
const isGuard = (s, i, n) => ((((s.ext[i] || E0).cls) ?? n.primaryDisc) & 7) === 0 && n.faction === 1 && stage(n) >= 3 && !(n.bitFlags & FL.HOSTILE);
const carries = (s, i, key) => (((s.ext[i] || E0).inv || E0)[key] | 0) > 0;

// Qui a la clé de la pièce rid (index, vivants) : les membres du foyer en âge, les commis d'une affaire. Le héros n'y est pas (voir hasKey).
export function holdersOf(s, rid) {
  const out = [];
  for (const i of residents(s, rid)) { if (i !== s.playerIdx && stage(getNpc(s, i, N)) >= KEYS.kid) out.push(i); }
  for (const d of s.domains || []) if (d.room === rid) for (const i of d.employees || []) if (i >= 0 && !out.includes(i) && alive(getNpc(s, i, N))) out.push(i);
  return out;
}

// i a-t-il la clé ? what 'door' | 'chest' (id = pièce) | 'gate' (id = portail). Le double au sac ouvre comme l'original.
export function hasKey(s, i, what, id) {
  if (i < 0) return false;
  if (carries(s, i, keyOf(what === 'gate' ? 'gate' : 'door', id))) return true;
  if (what === 'gate') { const g = GATES[id - 1], n = getNpc(s, i, N); return !!g && i !== s.playerIdx && isGuard(s, i, n) && (s.ext[i] || E0).town === g.town; }
  return i !== s.playerIdx && holdersOf(s, id).includes(i);
}

// Quelqu'un du foyer est-il chez lui (dans la pièce, ou sur le seuil, la main sur la porte) ? skip : ne pas compter celui-là.
export function homeNow(s, r, skip = -1) {
  if (!r) return false;
  for (const i of residents(s, r.id)) {
    if (i === skip || i === s.playerIdx) continue;
    const n = getNpc(s, i, N); if (!alive(n)) continue;
    if (roomAt(n.gridX, n.gridY) === r || (r.out && Math.max(Math.abs(n.gridX - r.out[0]), Math.abs(n.gridY - r.out[1])) <= 1)) return true;
  }
  return false;
}
// Maison d'habitation dont tout le foyer est sorti (une maison sans habitant n'a personne pour la fermer : elle reste comme elle est).
export function awayShut(s, r) { return !!r && PRIVATE.test(r.type) && residents(s, r.id).length > 0 && !homeNow(s, r); }

// Un PNJ peut-il rentrer chez lui ? Oui s'il a sa clé, ou si quelqu'un est là pour lui ouvrir (crochet npc_routine.goInside).
export function mayGoIn(s, i, r) {
  if (!r || !PRIVATE.test(r.type) || stage(getNpc(s, i, N)) >= KEYS.kid) return true;
  return homeNow(s, r, i) || carries(s, i, keyOf('door', r.id));
}

// Clés que portait le mort idx (ground.stripCorpse) : sa maison, et la poterne de son bourg s'il était garde. { clé: 1 }
export function keysOn(s, idx) {
  const out = {}, e = s.ext[idx] || E0, n = getNpc(s, idx, N); if (idx === s.playerIdx || n.bitFlags & (FL.BEAST | FL.HOSTILE) || stage(n) < KEYS.kid) return out;
  const r = e.house ? roomAt(e.house[0], e.house[1]) : null; if (r && r.in) out[keyOf('door', r.id)] = 1;
  if (isGuard(s, idx, n) && e.town !== undefined) { const g = GATES.find((q) => q.town === e.town && q.cells.length <= 2); if (g) out[keyOf('gate', g.id)] = 1; }
  return out;
}

// Un habitant qui aime assez le héros lui confie un double de chez lui (dialogue). -> { ok, text }
export function lendKey(s, i, to = s.playerIdx) {
  const e = s.ext[i] || E0, r = e.house ? roomAt(e.house[0], e.house[1]) : null; if (!r || !r.in || !holdersOf(s, r.id).includes(i)) return { ok: false, text: 'Je n\'ai pas de clé à te donner.' };
  const k = keyOf('door', r.id), t = s.ext[to]; if (!t) return { ok: false, text: '' };
  if (carries(s, to, k)) return { ok: false, text: 'Tu as déjà la clé de chez nous.' };
  if (Math.max((e.affection || E0)[to] | 0, to === s.playerIdx ? e.op | 0 : 0) < KEYS.trust && e.spouse !== to && !(e.parents || []).includes(to)) return { ok: false, text: 'La clé de chez moi ? On ne se connaît pas assez.' };
  (t.inv || (t.inv = {}))[k] = 1; (t.kl || (t.kl = [])).push(r.id); s.events.push({ t: 'key', k: 'lent', idx: i, to, key: k, tick: s.tick });
  return { ok: true, text: 'Tiens, un double. Ferme bien derrière toi.' };
}

// Nom d'une clé pour le sac : « Clé de chez les Corbin (Brumeval) », « Clé de la poterne de Brumeval ».
export function keyName(s, key) {
  const k = keyRef(key); if (!k) return 'Clé';
  if (k.what === 'gate') { const g = GATES[k.id - 1], t = g && SETTLEMENTS[g.town]; return 'Clé de la poterne' + (t ? ' de ' + t.name : ''); }
  const r = roomById(k.id), t = r && SETTLEMENTS[r.town], L = r && s ? residents(s, r.id) : [], fam = L.length ? (s.ext[L[0]] || E0).fam : '';
  return (fam ? 'Clé de chez les ' + fam : 'Clé ' + (r ? (/^[AEIOUÉ]/.test(r.name) ? 'de l\'' : 'de la ') + r.name.toLowerCase() : 'd\'une maison')) + (t ? ' (' + t.name + ')' : '');
}
