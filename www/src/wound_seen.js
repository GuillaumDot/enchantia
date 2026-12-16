// www/src/wound_seen.js — Ce que les autres voient sur un être, et ce qu'ils en font (pur, 0 DOM/Three/aléa). Lecture simple pour tout
// le jeu (dialogues, fiche, journaux) : seenOn(s, i) = les faits visibles du plus frappant au plus discret ; seenText(s, i) = la même
// chose en quelques mots. Puis les regards sur le héros, toutes les 5 minutes : le garde qui voit le sang d'un autre sur un étranger
// le jour d'un meurtre le soupçonne (justice.js le fera fouiller), sinon il le garde à l'œil ; le passant a peur ou s'inquiète, la
// peur du bourg monte d'un cran et la rumeur suit ; le prêtre panse ; la recrue tend un bandage ; le marchand surfacture un client
// couvert de sang ; le brigand repère celui qui boite. Événement 'noticed' { by, idx, k } pour les répliques (gfx_wounds.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { marksOf, pastScars, bandageWound, hourOf, MARK } from './wounds.js';
import { witnesses, soc, placeAt, addRepute } from './repute.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, O = {}, M = {};
export const SEEN = Object.freeze({ see: 5, heal: 2, prey: 7, again: 60, fear: 8, price: 1.15, liked: 20 }); // cases, minutes avant de réagir encore, prix
const AT = ['au torse', 'au visage', 'au bras gauche', 'au bras droit', 'à la jambe gauche', 'à la jambe droite'];
const ON = ['sur la poitrine', 'sur le visage', 'sur la manche gauche', 'sur la manche droite', 'sur la jambe gauche', 'sur la jambe droite'];
const LIMB = ['le bras gauche', 'le bras droit', 'la jambe gauche', 'la jambe droite'], PROS = ['', 'une jambe de bois', 'un crochet', 'un membre articulé'];

// Résumé de ce qui se voit : { bleed, fresh (sang frais 0-3), other (ce sang n'est pas le sien), wound (plaie ouverte, sans bandage), band, limp, pale, torn, stain, scars, any }.
export function looksOf(s, i, n = getNpc(s, i, O), out = {}) {
  const e = s.ext[i], m = marksOf(e, M), fresh = m.t && hourOf(s) - m.t <= MARK.fresh, bone = (e && e.bone) | 0;
  let fb = 0, own = false, tear = 0, stain = 0;
  for (let z = 0; z < 6; z++) { if (fresh && m.blood[z] > fb) fb = m.blood[z]; if (fresh && m.blood[z] && !m.spat[z]) own = true; tear += m.tear[z]; stain = Math.max(stain, m.blood[z]); }
  out.bleed = !!(n.injuryFlags & 32); out.fresh = fb; out.other = fb > 0 && !own && !out.bleed;
  out.wound = m.cut.some((v, z) => v >= 2 && !m.band[z]); out.band = m.band.some((v) => v); out.limp = m.cut[4] >= 2 || m.cut[5] >= 2 || !!(bone & 12) || !!(n.injuryFlags & 12);
  out.pale = n.hp < n.maxHp * MARK.pale; out.torn = tear; out.stain = fresh ? 0 : stain; out.scars = (pastScars(n, e) | m.scar.reduce((a, v, z) => a | ((v && !m.cut[z]) << z), 0));
  out.any = out.bleed || fb > 0 || out.wound || out.limp || out.pale || tear >= 2 || stain >= 2 || !!(out.scars & 2);
  return out;
}

// Faits visibles sur l'être i, du plus frappant au plus discret : [{ k, z, lvl, w, fr }]. Un dialogue peut s'en servir tel quel.
export function seenOn(s, i) {
  const n = getNpc(s, i, O), e = s.ext[i], m = marksOf(e, {}), v = looksOf(s, i, n, {}), F = [], beast = !!(n.bitFlags & FL.BEAST), f = n.injuryFlags | 0;
  const add = (k, z, lvl, w, fr) => F.push({ k, z, lvl, w, fr });
  if (v.bleed) add('bleed', -1, 3, 10, 'saigne');
  for (let l = 0; l < 4; l++) if ((f >> l) & 1) { const pr = (f >> 6) & 3; if (pr && !beast) add('pros', l + 2, 1, 6, PROS[pr]); else add('stump', l + 2, 3, 9, 'a perdu ' + LIMB[l]); }
  if (v.other) add('other', -1, v.fresh, 8, 'du sang qui n\'est pas le sien');
  else if (v.fresh && !v.bleed) { const z = m.blood.indexOf(Math.max(...m.blood)); add('blood', z, v.fresh, 7, beast ? 'pelage poisseux de sang' : 'sang frais ' + ON[z]); }
  if (v.limp) add('limp', -1, 2, 7, 'boite');
  if (v.pale && !beast) add('pale', -1, 2, 6, 'pâle comme un linge');
  if (beast) return F.sort((a, b) => b.w - a.w);
  for (let z = 0; z < 6; z++) {
    if (m.band[z]) add('band', z, m.cut[z], 5, 'bandage ' + AT[z]);
    else if (z >= 2 && ((e && e.splint) >> (z - 2)) & 1) add('splint', z, 2, 5, 'attelle ' + AT[z]);
    if (m.cut[z] && !m.band[z] && (z === 1 || m.cut[z] >= 3)) add('cut', z, m.cut[z], 5, (m.cut[z] >= 3 ? 'plaie ouverte ' : 'entaille ') + AT[z]);
  }
  if (m.bruise[1]) add('bruise', 1, m.bruise[1], 4, m.bruise[1] >= 3 ? 'visage tuméfié' : 'œil poché');
  if (v.stain >= 2) add('stain', -1, v.stain, 3, 'habits tachés de sang séché');
  if (v.torn >= 2) add('torn', -1, Math.min(3, v.torn >> 1), 3, v.torn >= 5 ? 'habits en lambeaux' : 'habits déchirés');
  if (v.scars & 2) add('scar', 1, 1, 2, 'balafre au visage');
  else if (v.scars & 12) add('scar', v.scars & 8 ? 3 : 2, 1, 1, 'vieille cicatrice ' + AT[v.scars & 8 ? 3 : 2]);
  if (m.patch.some((x) => x)) add('patch', -1, 1, 1, 'habits rapiécés');
  return F.sort((a, b) => b.w - a.w);
}

// La même chose en quelques mots (« Boite, bandage au bras droit, habits déchirés ») ; '' s'il n'y a rien à remarquer.
export function seenText(s, i, max = 3) {
  const t = seenOn(s, i).slice(0, max).map((x) => x.fr).join(', ');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

// Prix demandé au héros par le marchand i : un client couvert de sang frais ou qui saigne fait peur, sauf à un ami.
export function priceMood(s, i) {
  if (s.playerIdx < 0 || ((s.ext[i] && s.ext[i].op) | 0) >= SEEN.liked) return 1;
  const v = looksOf(s, s.playerIdx, undefined, P); return v.bleed || v.other || v.fresh >= 2 ? SEEN.price : 1;
}

const cls = (s, i, n) => (((s.ext[i] && s.ext[i].cls) ?? n.primaryDisc) & 7);
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const say = (s, by, idx, k) => s.events.push({ t: 'noticed', by, idx, k, tick: s.tick });
function mem(s) { return s.wsn || (s.wsn = { w: new Map(), d: {} }); } // transitoire, jamais sauvegardé : à qui on a déjà réagi, et quand

// Un crime de ce jour, encore impuni, dans le lieu tn (méfait vu pas encore rapporté, preuve laissée, dossier ouvert aujourd'hui).
function crimeHere(s, tn) {
  const S = soc(s), L = S.law[tn];
  return S.cr.some((c) => c.tn === tn) || S.ev.some((e) => e[3] === tn && e[4] === s.day) || !!(L && L[0] >= 2 && L[2] === s.day);
}

// Les regards sur le héros (toutes les 5 minutes de jeu, hors combat). Retourne le nombre de réactions.
export function stepNotice(s) {
  const p = s.playerIdx; if (p < 0) return 0;
  const h = getNpc(s, p, P); if (!(h.bitFlags & FL.ALIVE)) return 0;
  const v = looksOf(s, p, h, {}), R = mem(s), now = s.day * 1440 + s.minute; let k = 0;
  if (v.bleed || v.wound) k += mates(s, p, h, v);
  if (!v.any) return k;
  for (let i = 0; i < s.npcCount && (v.limp || v.bleed || v.pale); i++) { // le brigand repère la proie qui traîne la jambe
    const b = getNpc(s, i, N); if (!(b.bitFlags & FL.HOSTILE) || b.bitFlags & (FL.BEAST | FL.ASLEEP) || !(b.bitFlags & FL.ALIVE) || cheb(b, h) > SEEN.prey) continue;
    if (now - (R.w.get(i) ?? -1e9) < SEEN.again) continue;
    R.w.set(i, now); say(s, i, p, 'prey'); k++; break;
  }
  let w = -1, bd = 99;
  for (const i of witnesses(s, h.gridX, h.gridY, -1, SEEN.see)) { const d = cheb(getNpc(s, i, N), h); if (d < bd && now - (R.w.get(i) ?? -1e9) >= SEEN.again) { bd = d; w = i; } }
  if (w < 0) return k;
  const n = getNpc(s, w, N), c = cls(s, w, n), e = s.ext[w] || {}, tn = placeAt(h.gridX, h.gridY), day = (key) => { const kk = tn + key; if (R.d[kk] === s.day) return false; R.d[kk] = s.day; return true; };
  const bloody = v.other || (v.fresh >= 2 && !v.wound && !v.bleed && !v.band), hurt = v.bleed || v.pale || v.wound;
  let kind = '';
  if (c === 0 && bloody) {
    if (tn >= 0 && crimeHere(s, tn)) { const L = soc(s).law[tn] || (soc(s).law[tn] = [0, 0, s.day, 0]); L[0] = Math.max(L[0], 1); L[2] = s.day; L[4] = 1; kind = 'suspect'; }
    else kind = 'blood_guard';
  } else if (c === 3 && hurt) kind = bd <= SEEN.heal ? heal(s, w, p, h) : 'heal_call';
  else if (bloody) { kind = 'fear'; setNpc(s, w, { moral: Math.max(0, n.moral - SEEN.fear) }); if (tn >= 0 && day('f')) addRepute(s, tn, 0, 1); } // la peur gagne le bourg, la rumeur suit (repute.js)
  else if (hurt) kind = c === 0 ? 'guard_care' : 'worry';
  else if (v.limp) kind = 'limp';
  else if ((v.torn >= 3 || v.stain >= 2) && e.job === 'merchant') kind = 'rags';
  else if (v.scars & 2 && day('s' + w)) kind = 'scar';
  if (!kind) return k;
  R.w.set(w, now); say(s, w, p, kind);
  return k + 1;
}

function heal(s, w, p, h) { // le prêtre panse sur place, une fois par jour : l'hémorragie cesse, la plaie est bandée
  const R = mem(s); if (R.d['h' + w] === s.day) return 'heal_call';
  R.d['h' + w] = s.day; setNpc(s, p, { injuryFlags: h.injuryFlags & ~32, hp: Math.min(h.maxHp, h.hp + 12) }); bandageWound(s, p);
  s.events.push({ t: 'care', a: w, d: p, k: 'priest', tick: s.tick });
  return 'heal';
}

function mates(s, p, h, v) { // une recrue proche, un bandage dans son sac : elle panse son chef sans qu'on le lui demande
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.follow || !(e.inv && e.inv.bandage > 0)) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.BEAST) || cheb(n, h) > SEEN.heal) continue;
    if (!v.bleed && bandageWound(s, p) < 0) return 0;
    if (v.bleed) { setNpc(s, p, { injuryFlags: h.injuryFlags & ~32, hp: Math.min(h.maxHp, h.hp + 12) }); bandageWound(s, p); }
    e.inv.bandage--; if (!e.inv.bandage) delete e.inv.bandage;
    s.events.push({ t: 'care', a: i, d: p, k: 'mate', tick: s.tick }); say(s, i, p, 'mate_heal');
    return 1;
  }
  return 0;
}
