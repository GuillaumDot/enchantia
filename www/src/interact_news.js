// www/src/interact_news.js — Le héros et les nouvelles, dans le dialogue (pur, 0 DOM/Three/aléa). Il peut apprendre à un habitant ce qu'il
// a entendu ailleurs, sans savoir si on le sait déjà ici (tid_known.js : « je le savais, un roulier nous l'a dit hier », « première
// nouvelle ! », « d'où tu tiens ça ? » ; du neuf, le lieu le sait désormais : « c'est toi qui nous l'as dit »), raconter un haut fait que personne n'a rapporté (un
// combat sans témoin, un camp pris loin de tout ; ses bonnes actions vues ailleurs), et demander ce qu'on dit de lui ici : ce que le lieu
// sait de ses actes, et l'avis de recherche s'il y en a un. L'habitant qui a lu l'avis et le reconnaît ne s'en cache pas.
// Branché dans interact_npc.js (newsChoices / newsChoose), comme interact_ward.js.
import { getNpc } from './state.js';
import { DEEDS, standing } from './repute.js';
import { tidOf, tidById, heroNews, learn, placeNear } from './tidings.js';
import { factLine, inPl } from './tid_say.js';
import { wantedAt, recognize, describe } from './wanted.js';
import { witChoices, witChoose } from './witness_talk.js';
import { tellNews, toldTo, stanceOf, srcChoices, srcChoose, knewDeed } from './tid_known.js';

export const TELL = Object.freeze({ list: 4, fresh: 10, cut: 70 }); // sujets proposés ; âge max d'une nouvelle qu'on colporte ; longueur d'un libellé
const N = {}, KEYS = Object.keys(DEEDS);
const ok = (s) => !!(s.w && s.w.nv) && s.playerIdx >= 0;
const placeOf = (s, i) => { const n = getNpc(s, i, N); return placeNear(n.gridX, n.gridY); };
const short = (l) => (l.length > TELL.cut ? l.slice(0, TELL.cut - 1).replace(/\s+\S*$/, '') + '…' : l);
const good = (t) => t.k === 'feat' || (t.k === 'deed' && (DEEDS[KEYS[t.a[0]]] || [0])[0] > 0);
const mine = (t) => t.k === 'feat' || t.k === 'deed';

// Ce que le héros a entendu ailleurs qu'ici et n'a pas encore dit à i (le plus grave et le plus frais d'abord) ; jamais ses propres actes.
// Il ne sait pas ce qu'on sait déjà ici : c'est l'habitant qui le lui dira.
export function toTell(s, i) {
  const p = placeOf(s, i); if (!ok(s) || p < 0) return [];
  return heroNews(s).filter((h) => !mine(h.t) && h.t.k !== 'seen' && s.day - h.t.d <= TELL.fresh && (h.at !== p || h.t.kn[p] === undefined) && !toldTo(s, i, h.t.i) && !(newsChoose.told && newsChoose.told(s, i, h.t)))
    .sort((a, b) => b.t.lv - a.t.lv || b.t.d - a.t.d).slice(0, TELL.list).map((h) => h.t);
}
// Les hauts faits et bonnes actions du héros qu'on ignore ici.
export function toBoast(s, i) {
  const p = placeOf(s, i); if (!ok(s) || p < 0) return [];
  return tidOf(s).L.filter((t) => good(t) && t.kn[p] === undefined).slice(-TELL.list);
}
// Ceux qu'on y connaît déjà, et dont il n'a pas encore parlé avec i.
const deedKnown = (s, i, p) => tidOf(s).L.filter((t) => good(t) && t.kn[p] !== undefined && s.day - t.d <= TELL.fresh && !toldTo(s, i, t.i)).slice(-1)[0];

// Sujets du dialogue : { only (sous-menu à soi seul), list }.
export function newsChoices(s, i, mode = 'root') {
  if (!ok(s)) return { only: false, list: [] };
  if (mode === 'tell') return { only: true, list: toTell(s, i).map((t) => ({ k: 'tell:' + t.i, label: short(factLine(s, t, -1)) })).concat({ k: 'back', label: 'Rien d\'autre.' }) };
  if (mode === 'src') return { only: true, list: srcChoices(s, i) }; // il doute : d'où tu tiens ça ?
  const p = placeOf(s, i), out = witChoices(s, i); // devant un témoin : acheter son silence, le menacer
  if (toTell(s, i).length) out.push({ k: 'tell', label: 'Tu connais la nouvelle ?' });
  if (toBoast(s, i).length || (p >= 0 && deedKnown(s, i, p))) out.push({ k: 'boast', label: 'Laisse-moi te raconter ce que j\'ai fait.' });
  out.push({ k: 'said', label: 'Que dit-on de moi, ici ?' });
  return { only: false, list: out };
}

// Exécute le sujet k ; null si ce n'est pas un sujet des nouvelles.
export function newsChoose(s, i, k) {
  const wt = witChoose(s, i, k); if (wt) return wt;
  if (!ok(s) || !/^(tell|boast|said)/.test(k)) return null;
  const p = placeOf(s, i);
  if (k === 'tell') return { text: 'Quelle nouvelle ? Raconte.', mode: 'tell' };
  const next = () => (toTell(s, i).length ? 'tell' : 'root');
  if (k.startsWith('tell:src:')) return { ...srcChoose(s, i, k.slice(9)), mode: next() };
  if (k.startsWith('tell:')) {
    const t = tidById(s, +k.slice(5)); if (!t || p < 0) return { text: 'De quoi tu parles ?', mode: 'root' };
    const no = newsChoose.deaf && stanceOf(s, i, t).k === 'new' ? newsChoose.deaf(s, i, t) : ''; if (no) return { text: no, mode: next() }; // ça ne l'intéresse pas (refuse_life.js) : à dire à un autre
    const r = tellNews(s, i, t); return { text: r.text, mode: r.src ? 'src' : next() };
  }
  if (k === 'boast') {
    const L = toBoast(s, i), K = p >= 0 ? deedKnown(s, i, p) : null; if (!L.length || p < 0) return { text: K ? knewDeed(s, i, K) : 'On sait déjà tout ça, va.' };
    for (const t of L) { learn(s, t, p, 'hero'); toldTo.mark(s, i, t.i); }
    s.events.push({ t: 'told', id: L[0].i, by: s.playerIdx, to: i, place: p, boast: L.length, tick: s.tick });
    const st = standing(s, p);
    return { text: st === 'hated' || st === 'feared' || st === 'disliked' ? 'Hm. On verra si c\'est vrai. Les gens d\'ici ont la mémoire longue.'
      : L.length > 1 ? 'Tout ça ? On ne m\'en avait rien dit. Je le répéterai, compte sur moi.' : 'Ça, on ne me l\'avait pas dit. Je le répéterai.' };
  }
  return { text: saidHere(s, i, p) };
}

// « Que dit-on de moi, ici ? » : ce que le lieu sait des actes du héros, puis l'avis de recherche (et s'il le reconnaît).
export function saidHere(s, i, p = placeOf(s, i)) {
  if (p < 0) return 'Ici ? Personne ne parle de personne. Va au bourg si tu veux des ragots.';
  const T = tidOf(s).L.filter((t) => (mine(t) || t.k === 'seen') && t.kn[p] !== undefined).sort((a, b) => b.lv - a.lv || b.d - a.d).slice(0, 2);
  const W = wantedAt(s, p), parts = T.map((t) => factLine(s, t, p));
  if (W.length) {
    const g = W[0].t.sg, seen = recognize(s, i, p, true); // en face : la capuche ne cache plus le visage
    parts.push(seen ? `On cloue ton signalement au panneau : « ${describe(g)} » C'est toi, n'est-ce pas ?` : `Un avis est cloué au panneau : « ${describe(g)} » On cherche ce gaillard ${inPl(W[0].t.at)}.`);
    if (seen) s.events.push({ t: 'recognized', by: i, place: p, tick: s.tick }); // pour le guet : un habitant l'a reconnu en face
  }
  if (!parts.length) return 'On ne parle pas de toi, ici. Pas encore.';
  return parts.join(' ');
}
