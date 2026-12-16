// www/src/witness_talk.js — Le témoin et le recherché en face du héros, dans le dialogue (pur, 0 DOM/Three/aléa). En parlant, on se voit
// de près : la capuche ne cache plus le visage (wanted.viewOf talk). Le témoin d'un méfait qui le reconnaît réagit selon ce qu'il compte
// en faire (witness.stanceOf) : il menace d'aller à la garde, demande son prix, jure n'avoir rien vu, ou promet de se taire ; l'habitant
// qui a lu l'avis le démasque (« recognized » : le guet l'apprend, et son nom s'il le savait). Le héros peut acheter le silence d'un
// témoin ou le menacer : un honnête homme refuse et court à la garde, un brave ne plie pas. Branché par interact_npc (greet) et
// interact_news (choix).
import { getNpc, setNpc } from './state.js';
import { soc, known, placeAt, deedLine, DEEDS } from './repute.js';
import { viewOf, seenSig, likeness, recognize, wantedAt, WANTED } from './wanted.js';
import { birth } from './tidings.js';
import { give } from './tid_carry.js';
import { addOpinion } from './npc_bonds.js';
import { stanceOf, priceOf, witnessOf, nameKnownBy } from './witness.js';

const N = {}, P = {}, KEYS = Object.keys(DEEDS);
const act = (k) => deedLine.fr[k] || 'faire ça';
const ext = (s, i) => s.ext[i] || (s.ext[i] = {});
const seenToday = (s, i) => { const M = s._fg || (s._fg = new Map()); if (M.get(i) === s.day) return true; M.set(i, s.day); return false; }; // une réaction par jour (transitoire)

// i reconnaît-il, en face, l'auteur du méfait c ? Il avait vu son visage, ou ce qu'il voit ressemble à la silhouette d'alors.
function knowsCulprit(s, i, c) {
  if (seenSig.id(c.sg) >= 1) return true;
  const k = likeness(c.sg, seenSig(s, s.playerIdx, viewOf(s, i, s.playerIdx, true)), 1);
  return k !== null && k >= WANTED.ok;
}
// Il sait désormais qui c'était : le signalement gagne un visage, et le nom s'il le connaissait.
const unveil = (c, knew) => { if (c.sg && c.sg.length > 12) c.sg[12] = Math.max(c.sg[12] | 0, knew ? 2 : 1); };
// Le témoin i va à la garde tout de suite (méfait pas encore rapporté : au prochain pas ; méfait tu : maintenant).
function tellNow(s, i, w) {
  if (!w.held) { w.c.t = s.tick; return; }
  const K = soc(s).sc, j = K.indexOf(w.c); if (j >= 0) K.splice(j, 1);
  known(s, w.c.k, w.c.tn, w.c.v, 1, w.c.sg); s.events.push({ t: 'denounced', by: i, kind: w.c.k, town: w.c.tn, late: 1, tick: s.tick });
}

// Accueil (avant tout autre) : la réaction du témoin ou de celui qui a lu l'avis ; '' sinon. Ensuite il connaît le nom du héros.
export function faceGreet(s, i) {
  if (s.playerIdx < 0 || !s.w || !s.w.nv) return '';
  const e = ext(s, i), knew = nameKnownBy(s, i), out = seenToday(s, i) ? '' : react(s, i, knew); e.hn = 1;
  return out;
}
function react(s, i, knew) {
  const w = witnessOf(s, i);
  if (w && knowsCulprit(s, i, w.c)) {
    unveil(w.c, knew); const st = stanceOf(s, i, w.c), what = act(w.c.k);
    if (st === 'tell') { tellNow(s, i, w); s.events.push({ t: 'recognized', by: i, place: w.c.tn, nm: knew ? 1 : 0, tick: s.tick }); return `C'est toi ! Je t'ai vu ${what}. La garde va le savoir.`; }
    if (st === 'sell') return `Je t'ai vu ${what}, tu sais. Se taire, ça vaut bien ${priceOf(s, i, w.c)} cuivres.`;
    if (st === 'fear') return 'Je… je n\'ai rien vu. Rien du tout, je le jure.';
    return `J'ai vu ce que tu as fait. Ça reste entre nous, mais ne recommence pas.`;
  }
  const n = getNpc(s, i, N), tn = placeAt(n.gridX, n.gridY) >= 0 ? placeAt(n.gridX, n.gridY) : (s.ext[i] || {}).town ?? -1, L = wantedAt(s, tn);
  if (!L.length || !recognize(s, i, tn, true)) return '';
  const t = L[0].t, st = stanceOf(s, i, { k: KEYS[t.a[0]], d: t.d, vi: -1 });
  if (st === 'keep' || st === 'fear') return 'Ton visage me dit quelque chose… Non. Je n\'ai rien vu, et je ne veux pas d\'ennuis.';
  const p = getNpc(s, s.playerIdx, P), at = placeAt(p.gridX, p.gridY), sn = birth(s, 'seen', { u: 'v:' + s.day + ':' + at, at, x: p.gridX, y: p.gridY, lv: 1, a: [t.i, i] }); give(s, i, sn.i);
  s.events.push({ t: 'recognized', by: i, place: tn, nm: knew ? 1 : 0, tick: s.tick });
  return st === 'sell' ? 'Attends… C\'est toi, sur l\'avis du panneau ! Il y a une prime sur ta tête, l\'ami.' : 'Attends… Ce visage… C\'est toi, sur l\'avis du panneau !';
}

// Choix offerts au héros devant un témoin : acheter son silence, le menacer.
export function witChoices(s, i) {
  const w = s.playerIdx >= 0 && s.w && s.w.nv ? witnessOf(s, i) : null; if (!w) return [];
  const e = s.ext[i] || {}; if (e.hu !== undefined && e.hu >= (w.c.d | 0)) return [];
  const pr = priceOf(s, i, w.c), cu = getNpc(s, s.playerIdx, P).copper;
  return [{ k: 'hush', label: `Oublie ce que tu as vu. (${pr} c)`, off: cu < pr }, { k: 'threat', label: 'Tu n\'as rien vu. Compris ?' }];
}
// Exécute 'hush' ou 'threat' ; null sinon.
export function witChoose(s, i, k) {
  if (k !== 'hush' && k !== 'threat') return null;
  const w = witnessOf(s, i); if (!w) return { text: 'De quoi tu parles ?' };
  const st = stanceOf(s, i, w.c), e = ext(s, i), n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P); unveil(w.c, true); // il sait désormais à qui il a affaire
  if (k === 'hush') {
    if (st === 'keep') { e.hu = s.day; return { text: 'Garde ton argent. Je me tairai, je te l\'ai dit.' }; }
    if (st === 'tell') { addOpinion(s, i, -10); tellNow(s, i, w); s.events.push({ t: 'bribe_refused', by: i, tick: s.tick }); return { text: 'Garde ton argent sale. Tout le monde saura.' }; }
    const pr = priceOf(s, i, w.c); if (p.copper < pr) return { text: 'Reviens quand tu auras de quoi payer.' };
    setNpc(s, s.playerIdx, { copper: p.copper - pr }); setNpc(s, i, { copper: n.copper + pr }); e.hu = s.day; addOpinion(s, i, 5);
    s.events.push({ t: 'bribed', by: i, c: pr, tick: s.tick }); return { text: 'Marché conclu. Je n\'ai rien vu, rien entendu.' };
  }
  const cows = st === 'fear' || st === 'keep' || (p.level + 1 >= n.level && !stanceOf.brave(s, i) && st !== 'tell');
  if (cows) { e.hu = s.day; addOpinion(s, i, -15); setNpc(s, i, { moral: Math.max(0, n.moral - 20) }); s.events.push({ t: 'cowed', by: i, tick: s.tick }); return { text: 'D\'accord, d\'accord ! Je n\'ai rien vu ! Laisse-moi tranquille.' }; }
  addOpinion(s, i, -20); tellNow(s, i, w); s.events.push({ t: 'threat_refused', by: i, tick: s.tick });
  return { text: 'Tu me menaces, en plus ? La garde saura tout, et ça aussi.' };
}
