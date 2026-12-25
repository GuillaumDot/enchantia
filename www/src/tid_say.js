// www/src/tid_say.js — Comment on raconte une nouvelle (pur, 0 DOM/Three/aléa). Le fait (ce qui est arrivé, où, à qui), puis d'où on le
// tient : « Ça s'est passé ici même », « un roulier l'a raconté hier », « une lettre est arrivée », « c'est dans la Gazette », « c'est
// consigné dans la chronique ». Le héros n'est nommé que si sa renommée le précède (exploit consigné, bourg qui l'estime ou le craint) :
// sinon c'est « un étranger ». Lignes pour les habitants (npc_news.js), le panneau (boards.js), la Gazette et la page Nouvelles.
import { getNpc } from './state.js';
import { DEEDS, PLACES, placeName, reputeOf } from './repute.js';
import { personOf } from './npc_names.js';
import { newsItem } from './realm_news.js';
import { FEATS } from './feats.js';
import { seenLine, seenSig, describe } from './wanted.js';
import { tidOf, newsAt, placeNear, heroHears, tidById } from './tidings.js';
import { BEAST_FR } from './memo_say.js';
import { zoneNews } from './zone_say.js';
import { zoneFact } from './zone_words.js';

const N = {}, KEYS = Object.keys(DEEDS);
export const CRISIS_FR = Object.freeze({ drought: 'la sécheresse', flood: 'une crue', plague: 'la peste', bandits: 'des brigands', wolves: 'des loups', fire: 'un incendie', famine: 'la faim', feud: 'une querelle de familles',
  riot: 'une émeute', heresy: 'des hérétiques', debt: 'des dettes qu\'on ne paie plus', theft: 'un vol', murder: 'un meurtre', desertion: 'des déserteurs', hailstorm: 'la grêle',
  cave_in: 'un éboulement', gas_blast: 'une explosion', poisoned_well: 'un puits empoisonné', fever: 'la fièvre', lost_child: 'un enfant perdu', duel: 'un duel',
  witch_hunt: 'une chasse aux sorcières', tax_revolt: 'une révolte contre l\'impôt', smuggling: 'de la contrebande', ash_king_tithe: 'la dîme des Cendres', stampede: 'une débandade du bétail',
  frost: 'le gel', rats: 'les rats', blight: 'la rouille du blé', mutiny: 'une mutinerie', arson: 'un incendie criminel', kidnap: 'un enlèvement', counterfeit: 'de la fausse monnaie',
  brawl: 'une bagarre', storm: 'la tempête', locusts: 'les sauterelles', collapse: 'un toit effondré', ghost_rumor: 'des revenants', strike: 'des ouvriers qui se croisent les bras',
  scandal: 'un scandale', pilgrims: 'des pèlerins', wedding_feud: 'une noce qui a mal tourné', exode: 'des familles qui s\'en vont', ville_fantôme: 'plus une âme' });
const DID = { slay_beast: 'a tué une bête qui menaçait les gens', slay_bandit: 'a abattu des brigands', help: 'a rendu service', gift: 'a fait des présents', feast: 'a régalé tout le monde',
  brawl: 's\'est battu', assault: 'a frappé un habitant', extort: 'a rançonné un habitant', theft: 'a volé', slay_stock: 'a abattu une bête de ferme', slay_civil: 'a tué un habitant',
  slay_guard: 'a tué un garde', arson: 'a mis le feu', sacrilege: 'a profané le temple', jailbreak: 's\'est évadé de la geôle', disorder: 'a mis le marché sens dessus dessous',
  scale: 'a franchi l\'enceinte', prowl: 'a rôdé sur les toits' };
const FOUND = { slay_civil: 'un corps', slay_guard: 'le corps d\'un garde', theft: 'une maison forcée', slay_stock: 'une bête égorgée', arson: 'une maison brûlée', sacrilege: 'le temple pillé' };
const FEAT_FR = [['a vaincu au contact plus fort que lui', 'a abattu au corps à corps un ours, ou pire'], ['a abattu une cible de très loin', 'a tué d\'une flèche en pleine tête, de très loin'],
  ['a forgé une pièce de grande qualité', 'a forgé un chef-d\'œuvre'], ['a percé bien des secrets d\'herboriste', 'connaît soixante préparations'], ['a cuisiné des plats dont on parle', 'a fondé un fief'],
  ['a apprivoisé une bête adulte', 'a mené une bête jusqu\'au stade suprême'], ['a mené des rituels sans contrecoup', 'a mené les six cercles']];
export const inPl = (p) => { const n = placeName(p); return n.startsWith('Les ') ? 'aux ' + n.slice(4) : p >= 100 ? 'au ' + n.replace(/^(Le |La )/, '') : 'à ' + n; };
const nearPl = (p) => { const n = placeName(p); return n.startsWith('Les ') ? 'près des ' + n.slice(4) : 'près ' + (/^[AEIOUÉ]/.test(n) ? 'd\'' : 'de ') + n; };
export const ago = (s, d) => (s.day - d <= 0 ? 'aujourd\'hui' : s.day - d === 1 ? 'hier' : `il y a ${s.day - d} jours`);

// Qui est le héros pour ce lieu : son nom si un témoin le connaissait ou si on l'a reconnu depuis (nouvelle « named » sue ici), ou si sa
// renommée le précède ; vu sans visage (capuche, nuit : witness.js), « un inconnu encapuchonné », « une ombre » ; sinon « un étranger ».
export function heroAs(s, place, t) {
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null, P = s.playerIdx >= 0 ? personOf(s, s.playerIdx) : null, r = place >= 0 ? reputeOf(s, place) : { e: 0, c: 0 }, id = seenSig.id(t.sg);
  if (P && (id >= 2 || t.lg || namedAt(s, t, place))) return P.first;
  if (id === 0) { const f = t.sg[0] === 1; return t.sg[4] === 1 || t.sg[4] === 2 ? (f ? 'une inconnue encapuchonnée' : 'un inconnu encapuchonné') : 'une ombre'; }
  return P && (Math.abs(r.e) >= 40 || r.c >= 40 || (p && (p.esteem >= 70 || p.dread >= 70))) ? P.first : P && P.sex ? 'une étrangère' : 'un étranger';
}
const namedAt = (s, t, place) => place >= 0 && tidOf(s).L.some((x) => x.k === 'named' && x.a[0] === t.i && x.kn[place] !== undefined);
const fem = (s, i) => i >= 0 && i < s.npcCount && personOf(s, i).sex === 1;
const who = (s, i) => { if (!(i >= 0) || i >= s.npcCount) return 'quelqu\'un'; const P = personOf(s, i); return P.first; };

// Le fait, sans sa source. place : le lieu qui le raconte (pour « ici même »).
export function factLine(s, t, place = -1) {
  const here = t.at >= 0 && t.at === place, where = t.at >= 0 ? (here ? 'ici même' : inPl(t.at)) : 'sur les chemins';
  switch (t.k) {
    case 'deed': { const k = KEYS[t.a[0]], h = heroAs(s, place, t); return `${h[0].toUpperCase() + h.slice(1)} ${DID[k] || 'a fait parler de lui'} ${where}.`; }
    case 'realm': return (newsItem(s, t.u, t.d) || {}).line || '';
    case 'mine': return `On a ouvert une mine neuve ${nearPl(t.a[0])}. On y embauche.`;
    case 'crisis': { const c = t.a[0]; if (c.startsWith('mort_de_')) return `On dit que ${c.slice(8).replace(/_/g, ' ')} est mort. Paix à son âme.`; if (c === 'ville_fantôme') return `Il ne reste plus une âme ${where}.`; const w = CRISIS_FR[c]; return w ? `On parle ${deArt(w)} ${where}.` : ''; }
    case 'death': { const [v, how, by] = t.a, nm = who(s, v), w = t.at >= 0 ? where : t.x || t.y ? nearPl(nearestPl(t.x, t.y)) : 'sur les chemins', e = fem(s, v) ? 'e' : '';
      return how === 0 ? `${nm} a été tué${e} par ${(BEAST_FR[by] || BEAST_FR[6])[0]} ${w}.` : how === 1 ? `${nm} a été assassiné${e} par des brigands ${w}.` : how === 2 ? `${nm} a été tué${e} par un mort qui ne repose pas, ${w}.` : `${nm} a été tué${e} ${w}, on ne sait par qui.`; }
    case 'missing': return fem(s, t.a[0]) ? `${who(s, t.a[0])} n'est pas rentrée chez elle. On la cherche.` : `${who(s, t.a[0])} n'est pas rentré chez lui. On le cherche.`;
    case 'rob': return `${who(s, t.a[0])} s'est fait détrousser ${t.at >= 0 ? where : 'sur la route'}${t.sg ? ' par ' + lower(describe(t.sg)) : '.'}`;
    case 'body': return `On a trouvé ${FOUND[KEYS[t.a[0]]] || 'de drôles de traces'} ${where}.`;
    case 'feat': { const [d, g] = t.a, h = heroAs(s, place, t), what = d < 0 ? 'a pris un camp de brigands' : (FEAT_FR[d] || [])[g] || 'a accompli un exploit'; return `${h[0].toUpperCase() + h.slice(1)} ${what}${t.at >= 0 ? ' ' + where : ''}.`; }
    case 'ghost': return `On a vu un mort errer ${t.at >= 0 ? where : 'dans la campagne'}, la nuit.`;
    case 'seen': return seenLine(t);
    case 'zone': return zoneNews(s, t);
    case 'zfact': return zoneFact(s, t); // l'état d'un pays, un foyer, un pont (zone_words.js)
    case 'named': { const d = tidById(s, t.a[0]), P = s.playerIdx >= 0 ? personOf(s, s.playerIdx) : null, k = d && d.k === 'deed' ? KEYS[d.a[0]] : '', f = P && P.sex === 1;
      return P ? `${k ? `${f ? 'Celle' : 'Celui'} qui ${DID[k] || 'a fait ça'} ${d.at >= 0 ? (d.at === place ? 'ici même' : inPl(d.at)) : 'sur les chemins'}` : 'Le recherché'}, c'est ${P.first}. ${who(s, t.a[1])} l'a reconnu${f ? 'e' : ''} en face.` : ''; }
    case 'verdict': return factLine.verdict ? factLine.verdict(s, t, place) : ''; // les jugements (moot_news.js)
    default: return factLine.more ? factLine.more(s, t, place) || '' : ''; // héros et prodiges (renown.js, prodigy.js)
  }
}
const lower = (l) => l[0].toLowerCase() + l.slice(1);
const deArt = (w) => (/^le /.test(w) ? 'du ' + w.slice(3) : /^les /.test(w) ? 'des ' + w.slice(4) : /^des /.test(w) ? (/^des (hé|[aeiouéèê])/.test(w) ? 'd\'' : 'de ') + w.slice(4) : /^une? /.test(w) ? 'd\'' + w : /^de /.test(w) ? w : 'de ' + w);
function nearestPl(x, y) { let b = 0, bd = 1e9; for (const P of PLACES) { const d = Math.hypot(P.x - x, P.y - y) - (P.r || 0); if (d < bd) { bd = d; b = P.id; } } return b; }

// D'où on le tient (how), quand (d), dit au lieu `place`.
export function sourceLine(s, t, how, d, place = -1) {
  const a = ago(s, d);
  switch (how) {
    case 'seen': return t.at === place ? 'Ça s\'est passé ici, tout le monde l\'a vu.' : 'Des gens l\'ont vu de leurs yeux.';
    case 'carter': return `Un roulier l'a raconté ${a}.`;
    case 'rider': return `Un cavalier l'a apporté ${a}.`;
    case 'letter': return `Une lettre est arrivée ${a}.`;
    case 'gazette': return 'C\'est écrit dans la Gazette.';
    case 'book': return 'C\'est consigné dans la chronique.';
    case 'hero': return 'C\'est toi qui nous l\'as dit.';
    default: return `Un voyageur l'a raconté ${a}.`;
  }
}
// La réplique complète d'un habitant du lieu `place` : le fait et sa source.
export function sayTiding(s, t, how, d, place = -1) { const f = factLine(s, t, place); return f ? `${f} ${sourceLine(s, t, how, d, place)}` : ''; }

// Ce que sait l'habitant posté en (x, y) : les nouvelles de son lieu, en répliques [{ line, lvl, id: 'n:' + numéro }], les plus graves
// d'abord (npc_news.js, par talk_links). Les affaires du roi passent par realm_news (même registre, autre tournure).
export function heardHere(s, x, y, min = 1, max = 3) {
  if (!s.w || !s.w.nv) return [];
  const p = placeNear(x, y), out = [];
  for (const o of newsAt(s, p, min)) { if (o.t.k === 'realm') continue; const line = sayTiding(s, o.t, o.how, o.d, p); if (line) out.push({ line, lvl: o.t.lv, id: 'n:' + o.t.i }); if (out.length >= max) break; }
  return out;
}
// Le héros retient la nouvelle 'n:<numéro>' que l'habitant by vient de lui dire (npc_meet.hear) : elle s'inscrit à la page Nouvelles.
export function hearTiding(s, id, by = -1) {
  if (typeof id !== 'string' || !id.startsWith('n:') || !s.w || !s.w.nv) return false;
  const t = tidById(s, +id.slice(2)), n = by >= 0 && by < s.npcCount ? getNpc(s, by, N) : null; if (!t) return false;
  return heroHears(s, t.i, 'walker', n ? placeNear(n.gridX, n.gridY) : -1);
}
