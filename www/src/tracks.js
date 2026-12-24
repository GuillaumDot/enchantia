// www/src/tracks.js — Ce que le sol fait aux pas (pur, 0 DOM/Three/aléa) : chaque être qui marche dans la neige ou la boue laisse
// des traces qu'on peut lire (qui, combien, vers où, depuis quand) ; la glace mince cède sous les plus lourds ; la neige étouffe
// les pas (détection -1, threat.js) ; les meutes en chasse et les brigands en ronde remontent une piste fraîche du héros.
// État transitoire s.wt (jamais sauvegardé) : anneau de 160 empreintes, trous dans la glace, dernière case de chacun.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { iceAt, groundHolds, transientOf } from './climate.js';
import { wadeAt, wadeLimit } from './elem_water.js'; import { soak } from './elem_decay.js';
import { beastKind } from './herd.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, ST = 64, CAP = 160, NEAR = 40;
export const TRACKS = Object.freeze({ cap: CAP, life: [0, 1800, 3600], fresh: 150, recent: 900, hole: 3000, scent: 600 }); // durées en pas de simu (600 = 1 h de jeu)
export const TRACK_FR = Object.freeze({ human: 'pas', hero: 'tes pas', wolf: 'loup', boar: 'sanglier', bear: 'ours', stag: 'cerf', horse: 'attelage', herd: 'bétail', wyrm: 'reptation',
  ...Object.fromEntries(FAUNA_KINDS.map((k) => [k, FAUNA[k].fr.toLowerCase()])) }); // la faune signe ses traces (en fin : l'indice d'une empreinte est son rang)
const KINDS = Object.keys(TRACK_FR), DIR_FR = ['le nord', 'le nord-est', 'l\'est', 'le sud-est', 'le sud', 'le sud-ouest', 'l\'ouest', 'le nord-ouest'];
const WEIGHT = { hero: 0.22, human: 0.22, wolf: 0.05, stag: 0.08, boar: 0.16, herd: 0.3, bear: 0.6, horse: 0.75, wyrm: 0.9, fox: 0.02, lynx: 0.04, chamois: 0.06, roe: 0.05, ghoul: 0.12, ...Object.fromEntries(FAUNA_KINDS.filter((k) => FAUNA[k].look).map((k) => [k, FAUNA[k].look.ice])) }; // chance de passer au travers de la glace mince, par pas
const dir8 = (dx, dy) => (Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) & 7; // 0 = nord (y décroissant), sens horaire

function buf(s) {
  const T = transientOf(s);
  if (!T.tracks) T.tracks = { x: new Int16Array(CAP), y: new Int16Array(CAP), d: new Uint8Array(CAP), k: new Uint8Array(CAP), g: new Uint8Array(CAP), t: new Float64Array(CAP).fill(-1e9), who: new Int16Array(CAP), n: 0 };
  if (!T.last || T.last.length < s.cap * 2) { T.last = new Int16Array(s.cap * 2).fill(-32768); }
  return T;
}

function kindOf(s, i, n) {
  if (i === s.playerIdx) return 'hero';
  if (!(n.bitFlags & FL.BEAST)) return 'human';
  const k = beastKind(n, s.ext[i]);
  return TRACK_FR[k] ? k : 'herd';
}

// Une empreinte de plus (anneau : la plus vieille disparaît). g = 2 neige, 1 boue.
export function leaveTrack(s, i, x, y, dir, kind, g) {
  const T = buf(s).tracks, j = T.n % CAP;
  T.x[j] = x; T.y[j] = y; T.d[j] = dir; T.k[j] = Math.max(0, KINDS.indexOf(kind)); T.g[j] = g; T.t[j] = s.tick; T.who[j] = i; T.n++;
  return j;
}

function plunge(s, i, n, x, y, ox, oy, kind) { // la glace cède : bain glacé, on se hisse sur la case d'où l'on vient
  transientOf(s).holes.set(x * 4096 + y, s.tick + TRACKS.hole);
  const back = iceAt(s, ox, oy) > 0 || !(s.blocked && s.blocked(ox, oy));
  setNpc(s, i, { cold: Math.min(255, n.cold + 90), fatigue: Math.min(255, n.fatigue + 25), hp: Math.max(1, n.hp - (kind === 'hero' || kind === 'human' ? 8 : 15)), ...(back ? { gridX: ox, gridY: oy } : null) });
  soak(s, i, 1); s.events.push({ t: 'ice_break', idx: i, x, y, tick: s.tick });
}

// À chaque pas de simulation : qui a changé de case près du héros ? Traces, glace mince, pas étouffés. Retourne le nombre d'empreintes posées.
export function stepFooting(s) {
  if (s.playerIdx < 0 || !s.cellAt) return 0;
  const T = buf(s), L = T.last, dv = s.dv, pb = s.playerIdx * ST, px = dv.getInt16(pb + 4, true), py = dv.getInt16(pb + 6, true);
  let made = 0;
  for (let i = 0, b = 0; i < s.npcCount; i++, b += ST) {
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true), ox = L[i * 2], oy = L[i * 2 + 1];
    if (x === ox && y === oy) continue;
    L[i * 2] = x; L[i * 2 + 1] = y;
    if (ox === -32768 || Math.abs(x - px) > NEAR || Math.abs(y - py) > NEAR || Math.abs(x - ox) > 1 || Math.abs(y - oy) > 1) continue; // apparition, téléport, hors-champ
    const f = dv.getUint32(b + 32, true); if (!(f & FL.ALIVE)) continue;
    const v = s.cellAt(x, y), n = getNpc(s, i, N), kind = kindOf(s, i, n);
    if ((v & 15) === 4 && s.ext[i] && s.ext[i].afloat) continue; // en barque ou sur une barge : la coque le porte
    if ((v & 15) === 4) { // sur l'eau : gué, glace franche, glace mince (peut céder), ou plus de glace du tout
      const deep = wadeAt(s, i); if (deep > 0 && deep <= wadeLimit(s, i)) { soak(s, i, deep / wadeLimit(s, i)); continue; } // un gué : il a pied, il en sort trempé
      const ice = iceAt(s, x, y, v), roll = (hash2D(x * 31 + i, y * 17 + s.tick, s.seed ^ 0x1ce) & 1023) / 1024;
      const load = i === s.playerIdx ? Math.min(0.5, n.carryGrams / 120000) : 0;
      if (ice === 0 || (ice === 1 && roll < (WEIGHT[kind] || 0.2) + load)) plunge(s, i, n, x, y, ox, oy, kind);
      else if (ice === 1 && i === s.playerIdx) s.events.push({ t: 'ice_creak', x, y, tick: s.tick });
      continue;
    }
    const g = groundHolds(s, x, y, v);
    if (i === s.playerIdx) T.hush = g === 2 ? 1 : 0;
    if (g) { leaveTrack(s, i, x, y, dir8(x - ox, y - oy), kind, g); made++; }
  }
  return made;
}

const alive = (T, j, tick) => tick - T.t[j] < TRACKS.life[T.g[j]];

// Lecture des traces autour de (x, y) : une ligne par espèce, la plus fraîche d'abord.
// { kind, fr, n (êtres distincts), dir 0..7, dirFr, age 0 fraîches / 1 récentes / 2 anciennes, x, y (dernière empreinte) }
export function readTracks(s, x, y, r = 3, own = false) {
  const T = s.wt && s.wt.tracks, out = []; if (!T) return out;
  const by = {};
  for (let j = 0; j < CAP; j++) {
    if (!alive(T, j, s.tick) || Math.abs(T.x[j] - x) > r || Math.abs(T.y[j] - y) > r) continue;
    const k = KINDS[T.k[j]]; if (k === 'hero' && !own) continue;
    const o = by[k] || (by[k] = { kind: k, fr: TRACK_FR[k], ids: new Set(), t: -1e9, dir: 0, x: 0, y: 0 });
    o.ids.add(T.who[j]);
    if (T.t[j] > o.t) { o.t = T.t[j]; o.dir = T.d[j]; o.x = T.x[j]; o.y = T.y[j]; }
  }
  for (const k in by) { const o = by[k], a = s.tick - o.t; out.push({ kind: k, fr: o.fr, n: o.ids.size, dir: o.dir, dirFr: DIR_FR[o.dir], age: a < TRACKS.fresh ? 0 : a < TRACKS.recent ? 1 : 2, x: o.x, y: o.y, t: o.t }); }
  return out.sort((a, b) => b.t - a.t);
}

// Phrase d'une ligne pour le joueur (toast / Livre) : « Traces de loup, fraîches : trois bêtes, vers le nord-est. »
export function trackText(list) {
  if (!list || !list.length) return '';
  const o = list[0], age = ['toutes fraîches', 'récentes', 'anciennes'][o.age], beast = o.kind !== 'human' && o.kind !== 'horse';
  const many = o.n > 1 ? `${['', '', 'deux', 'trois', 'quatre'][o.n] || 'plusieurs'} ${beast ? 'bêtes' : o.kind === 'horse' ? 'attelages' : 'marcheurs'}, ` : '';
  return `${o.kind === 'human' ? 'Traces de pas' : o.kind === 'horse' ? 'Ornières d\'un attelage' : 'Traces ' + (/^[aeéiou]/.test(o.fr) ? 'd\'' : 'de ') + o.fr}, ${age} : ${many}vers ${o.dirFr}.` + (list.length > 1 ? ` Plus loin, ${list[1].kind === 'human' ? 'des pas' : list[1].fr}.` : '');
}

// Empreintes vivantes pour le rendu : appelle cb(x, y, dir, kind, sol, âge 0..1) ; retourne le nombre.
export function eachTrack(s, cb) {
  const T = s.wt && s.wt.tracks; if (!T) return 0; let n = 0;
  for (let j = 0; j < CAP; j++) { const a = (s.tick - T.t[j]) / TRACKS.life[T.g[j]]; if (a >= 0 && a < 1) { cb(T.x[j], T.y[j], T.d[j], KINDS[T.k[j]], T.g[j], a); n++; } }
  return n;
}

// Pisteurs : meute en chasse ou brigands en ronde qui croisent une piste fraîche du héros la remontent (cible de routine s.rt).
// Toutes les 2 s. Retourne le nombre de pisteurs. Un feu, la pluie qui efface, ou de l'eau libre font perdre la piste.
export function stepTrackers(s) {
  const T = s.wt && s.wt.tracks; if (!T || !s.rt || s.combat || s.tick % 20) return 0;
  let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const r = s.rt[i]; if (!r || s.tick - r.seen > 20 || (r.act !== 'hunt' && !(r.act === 'patrol' && r.kind === 'hostile'))) continue;
    const n = getNpc(s, i, N); let best = -1, bt = s.tick - TRACKS.scent;
    for (let j = 0; j < CAP; j++) { // l'empreinte la plus fraîche du héros à portée de flair : on avance d'empreinte en empreinte
      if (KINDS[T.k[j]] !== 'hero' || T.t[j] <= bt || !alive(T, j, s.tick)) continue;
      if (Math.max(Math.abs(T.x[j] - n.gridX), Math.abs(T.y[j] - n.gridY)) <= 6) { bt = T.t[j]; best = j; }
    }
    if (best < 0) { if (r.trail) r.trail = 0; continue; }
    if (!r.trail) s.events.push({ t: 'tracked', idx: i, tick: s.tick });
    r.tx = T.x[best]; r.ty = T.y[best]; r.path = null; r.trail = s.tick; k++;
  }
  return k;
}
