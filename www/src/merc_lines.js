// www/src/merc_lines.js — Tout ce qui se dit et s'écrit des compagnies de mercenaires (pur, 0 DOM/Three/aléa) : ce qui devient une nouvelle,
// sa phrase, les avis que le maire cloue (« on cherche des épées », contrat en cours), ce que le héros en a entendu, l'annonce à l'écran.
//   mercNews(s, e) événement du cœur -> nouvelle   newsLine(s, t, lieu) sa phrase   boardMercs(s, lieu) avis   heardMercs(s) onglet Royaume
//   MERC_TOAST.merc(s, e) annonce   travelLine(s, i) « que fais-tu ? » en route   jobLine(s, C) son contrat, dit par un homme de la compagnie
// Nouvelle « merc » : a = [sorte, compagnie (rang dans BANDS), qui paie ('t' | 'c' | 'p' | 'g' | 'h'), bourg quitté]
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { nearTown } from './zone_ledger.js';
import { placeName } from './repute.js';
import { birth, heroNews } from './tidings.js';
import { factLine, inPl } from './tid_say.js';
import { mercAt, bandName, companyOf } from './merc.js';
import { demandsOf } from './merc_need.js';

const H = {}, nm = placeName, of = (id) => placeName.of(id), s1 = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`, vb = (C, one, many) => (bandName.pl(C) ? many : one);
export const BY_FR = Object.freeze({ t: 'la caisse du bourg', c: 'le roi', p: 'le prétendant', g: 'une bande', h: 'un voyageur' });

// Ce qui vaut d'être raconté, et à quel point (0 le courant, 1 on en parle, 2 grosse nouvelle). Une trêve achetée par une bande ne se sait pas ; par un bourg en guerre, si.
const LV = { sign: (e) => (e.on === 'truce' ? (e.by[0] === 't' ? 1 : -1) : e.on === 'rebel' || (e.on === 'crown' && e.by[0] === 'c') ? 2 : 0), end: (e) => (e.why === 'betray' ? 2 : e.why === 'unpaid' || e.why === 'lost' ? 1 : -1), band: () => 2, gone: () => 0, found: () => 1 };
export function mercNews(s, e) {
  if (e.t !== 'merc' || !LV[e.k] || !s.w || !s.w.nv) return; const lv = LV[e.k](e), at = e.at >= 0 ? e.at : e.x !== undefined ? nearTown(e.x, e.y) : -1; if (lv < 0 || !(at >= 0)) return;
  const k = e.k === 'end' ? e.why : e.k === 'sign' ? e.on : e.k, a = [k, e.nm, e.by ? e.by[0] : '']; if (e.k === 'end' && e.at2 >= 0) a.push(e.at2); birth(s, 'merc', { at, lv, a, u: `mc:${e.g}:${k}:${s.day}` });
}

export function newsLine(s, t, place = -1) {
  if (t.k !== 'merc') return ''; const [k, C, by] = t.a, N = bandName(C, 3), n = bandName(C), w = t.at === place ? 'ici même' : inPl(t.at), T = t.at === place ? 'le bourg' : nm(t.at);
  if (k === 'guard' || (k === 'crown' && by === 'h')) return `${N} ${vb(C, 'garde', 'gardent')} ${T}. ${by === 't' ? 'Le bourg paie leurs épées.' : by === 'c' ? 'C\'est le roi qui paie.' : 'C\'est un voyageur qui paie.'}`;
  if (k === 'truce') return `${nm(t.at)} ${/^Les /.test(nm(t.at)) ? 'ont' : 'a'} payé ${n} pour qu'${vb(C, 'elle reste', 'ils restent')} au camp.`;
  if (k === 'hunt') return `${N} ${vb(C, 'est partie', 'sont partis')} déloger une bande ${by === 'h' ? 'pour le compte d\'un voyageur' : `pour la prime ${of(t.at)}`}.`;
  if (k === 'crown') return `Le roi s'est payé les épées ${bandName(C, 1)}.`;
  if (k === 'rebel') return `${N} ${vb(C, 's\'est vendue', 'se sont vendus')} au prétendant.`;
  if (k === 'unpaid') return `On n'a pas payé ${n} ${w}. ${vb(C, 'Elle est repartie', 'Ils sont repartis')}, et cela se saura.`;
  if (k === 'betray') return `${N} ${vb(C, 'a', 'ont')} lâché ${T} : quelqu'un payait mieux${t.a[3] >= 0 && t.a[3] !== t.at ? ` ${inPl(t.a[3])}` : ''}.`;
  if (k === 'lost') return `${N} ${vb(C, 'est revenue', 'sont revenus')} ${by === 'h' ? 'sans avoir délogé la bande' : `sans la prime ${of(t.at)}`}. ${by === 'h' ? 'Ils étaient trop nombreux en face.' : 'La bande était trop forte.'}`;
  if (k === 'band') return `${N} n'${vb(C, 'avait', 'avaient')} plus de pain. ${vb(C, 'La voilà qui rançonne', 'Les voilà qui rançonnent')} la route ${w === 'ici même' ? 'près d\'ici' : `près ${of(t.at)}`}.`;
  if (k === 'gone') return `${N} ${vb(C, 's\'est dispersée', 'se sont dispersés')}. Plus de solde, plus de compagnie.`;
  if (k === 'found') return `Des gens sans ouvrage ont pris l'épée ${w === 'ici même' ? 'ici même' : `près ${of(t.at)}`}. Ils se font appeler ${n}.`;
  return '';
}

// Au panneau du bourg : l'offre du jour, et le contrat qui court (boards.boardOf.extra).
export function boardMercs(s, id) {
  const M = mercAt(s), out = [], mk = (key, line, d) => ({ id: `mc:${id}:${key}`, line, d, ti: 'Par ordre du maire', seal: '✦ sceau du bourg' }); if (!M) return out;
  for (const g in M.g) { const C = M.g[g], k = C.k; if (k && k.at === id && k.t === 'guard') out.push(mk('k' + g, `${bandName(C, 3)} ${vb(C, 'garde', 'gardent')} le bourg jusqu'au jour ${k.u}, payé${vb(C, 'e', 's')} par ${BY_FR[k.by[0]]}. Qu'on leur laisse le passage.`, k.d)); }
  for (const D of demandsOf(s)) if (D.at === id && (D.by[0] === 't' || D.by[0] === 'c') && D.mx >= 4) {
    if (D.t === 'guard') out.push(mk('w', `On cherche ${s1(D.n, 'épée')} à louer pour garder le bourg ${s1(D.j, 'jour')}. Jusqu'à ${s1(D.mx, 'cuivre')}, ${D.by[0] === 'c' ? 'sur le trésor du roi' : 'sur la caisse'}.`, s.day));
    else if (D.t === 'crown' && D.by[0] === 'c') out.push(Object.assign(mk('c', `Le roi prend à sa solde toute compagnie d'épées. Jusqu'à ${s1(D.mx, 'cuivre')}.`, s.day), { ti: 'Par ordre du roi' }));
  }
  return out;
}

export function heardMercs(s) {
  if (!s.w || !s.w.nv || !mercAt(s)) return [];
  return heroNews(s).filter((h) => h.t.k === 'merc').map((h) => ({ id: 'n:' + h.t.i, kind: 's', lvl: h.t.lv, line: factLine(s, h.t, -1), at: h.t.at, day: h.t.d, heard: h.d })).filter((x) => x.line).slice(0, 6);
}

// Son contrat, dit par l'un des leurs.
export function jobLine(s, C) {
  const k = C.k; if (!k) return C.w ? `On lève le camp, vers ${nm(nearTown(C.w.b[0], C.w.b[1]))}.` : 'Personne ne nous paie en ce moment. On attend qu\'on ait besoin de nous.';
  const who = BY_FR[k.by[0]], left = Math.max(1, k.u - s.day), pay = `${k.p} cuivres en tout, ${k.pd} déjà touchés`;
  if (k.t === 'hunt') return k.by[0] === 'h' ? 'On va déloger ta bande. C\'est payé.' : `On va déloger une bande pour ${nm(k.at)}. La prime est au bout.`;
  if (k.t === 'truce') return 'On se repose. Il y a des gens qui paient pour ça.';
  if (k.t === 'crown' && k.id === 'c') return `Le roi nous paie contre le prétendant : ${pay}.`;
  if (k.t === 'rebel') return `Le prétendant nous paie : ${pay}. Le roi n'avait qu'à offrir plus.`;
  return `On garde ${nm(k.at)}, encore ${s1(left, 'jour')}. ${k.by[0] === 'h' ? 'Tu as payé d\'avance, on tient parole.' : `C'est ${who} qui paie : ${pay}.`}`;
}
export const travelLine = (s, i) => { const C = companyOf(s, i); return C && C.w ? (C.k ? `On marche vers ${nm(C.k.at)} : on nous y paie.` : jobLine(s, C)) : ''; };

// À l'écran : seulement ce qui se passe là où est le héros, ou ce qu'il a payé.
const near = (s, e) => { if (s.playerIdx < 0) return false; const h = getNpc(s, s.playerIdx, H), T = e.at >= 0 ? SETTLEMENTS[e.at] : null; return (T && Math.hypot(T.x - h.gridX, T.y - h.gridY) < T.r + 30) || (e.x !== undefined && Math.hypot(e.x - h.gridX, e.y - h.gridY) < 40); };
export const MERC_TOAST = Object.freeze({
  merc: (s, e) => {
    const N = bandName(e.nm, 3), C = e.nm, mine = e.by && e.by[0] === 'h';
    if (e.k === 'end' && mine) return e.why === 'done' ? `${N} ${vb(C, 'a', 'ont')} tenu parole : ton contrat est fini.` : e.why === 'lost' ? `${N} ${vb(C, 'est rentrée', 'sont rentrés')} sans avoir délogé la bande.` : `${N} ${vb(C, 'rompt', 'rompent')} ton contrat.`;
    if (e.k === 'back') return e.n === 1 ? 'Ton mercenaire a fait son temps : il rentre à sa compagnie.' : ''; if (e.k === 'pay') return `Ta solde t'attend chez ${bandName(C)} : ${s1(e.c, 'cuivre')}.`; if (e.k === 'struck') return `${N} t'${vb(C, 'a rayé', 'ont rayé')} : tu n'étais plus à ton poste.`;
    if (!near(s, e) || mine) return ''; if (e.k === 'sign') return e.on === 'guard' ? `On engage ${bandName(C)} ${inPl(e.at)}.` : e.on === 'hunt' ? `${N} ${vb(C, 'part', 'partent')} pour la prime ${of(e.at)}.` : '';
    if (e.k === 'camp') return `${N} ${vb(C, 'plante', 'plantent')} le camp.`; if (e.k === 'end') return e.why === 'unpaid' ? `${N} ${vb(C, 's\'en va', 's\'en vont')} : la solde n'est pas venue.` : e.why === 'betray' ? `${N} ${vb(C, 'plie', 'plient')} bagage : un autre paie mieux.` : ''; return '';
  }
});
