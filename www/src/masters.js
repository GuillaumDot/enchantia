// www/src/masters.js — Les Maîtres vivants (pur, headless). On ne passe pas le palier 25 d'une discipline sans la leçon de quelqu'un
// qui la domine (niveau 50), ni le palier 75 sans un Grand Maître (niveau 80). Ces maîtres sont de vrais habitants : le forgeron de
// Brumeval, la guérisseuse du Gué, un vieux garde. Ils ont un prix, ils n'enseignent pas aux inconnus, et s'ils meurent leur savoir
// part avec eux. Une recrue aguerrie enseigne gratis à son chef. Entre deux paliers, une leçon par jour fait gagner du temps.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { DISC, GATES, discLevel, nextGate, openGate, gainXp, learn, tierOf } from './disciplines.js';
import { personOf } from './npc_names.js'; import { seesMaster, plainLine } from './zone_master.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const LESSON = Object.freeze({ teach: 40, lead: 10, near: 5, fee: [25, 0, 90, 0], daily: 8, xp: 45, trust: 20 });

// m peut-il enseigner la discipline d à un élève de niveau `to` ? (vivant, adulte, pas une bête, pas un ennemi)
export function canTeach(s, m, d, need = LESSON.teach) {
  if (m < 0 || m >= s.npcCount || m === s.playerIdx) return false;
  const n = getNpc(s, m, N);
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.DEAD) || (n.ageLife & 7) < 3 || n.faction >= 2) return false;
  return discLevel(s, m, d) >= need;
}

const trusts = (s, m) => { const e = s.ext[m] || {}; return !!e.follow || (e.op | 0) >= LESSON.trust || (e.qs | 0) > 0 || e.spouse === s.playerIdx; };

// Ce que m propose au héros aujourd'hui : null, ou { d, gate (indice de palier ou -1), ml (niveau du maître), fee, label, off, why }.
export function lessonOffer(s, m) {
  const p = s.playerIdx; if (p < 0 || m === p || !seesMaster(s, m)) return null; // un maître caché n'enseigne qu'à qui le reconnaît (zone_master.js)
  let best = null;
  for (let d = 0; d < DISC.length; d++) {
    if (!canTeach(s, m, d) || (lessonOffer.bar && lessonOffer.bar(s, m, d))) continue; // un ordre rival n'enseigne rien (mage_order.js)
    const ml = discLevel(s, m, d), hl = discLevel(s, p, d), g = nextGate(s, p, d);
    const gate = g && g.kind === 'master' && hl >= g.lvl - LESSON.near && ml >= g.need ? g.g : -1;
    if (gate < 0 && ml < hl + LESSON.lead) continue; // il n'a plus rien à lui apprendre
    const o = { d, gate, ml, score: (gate >= 0 ? 1000 : 0) + ml };
    if (!best || o.score > best.score) best = o;
  }
  if (!best) return null;
  const e = s.ext[m] || {}, free = !!e.follow || e.spouse === p, fee = free ? 0 : best.gate >= 0 ? LESSON.fee[best.gate] : LESSON.daily, me = getNpc(s, p, P);
  const fr = DISC[best.d].fr, done = best.gate < 0 && e.les === s.day;
  const why = !trusts(s, m) ? 'trust' : done ? 'done' : me.copper < fee ? 'poor' : '';
  const label = best.gate >= 0 ? `Enseigne-moi le palier ${GATES[best.gate].lvl} · ${fr}` + (fee ? ` (${fee} c)` : '') : `Une leçon de ${fr}` + (fee ? ` (${fee} c)` : '');
  return { d: best.d, gate: best.gate, ml: best.ml, fee, label, off: why === 'poor' || why === 'done', why };
}

// Le héros prend la leçon proposée par m. Retourne { ok, text } (réplique du maître).
export function takeLesson(s, m) {
  const o = lessonOffer(s, m), p = s.playerIdx;
  if (!o) return { ok: false, text: 'Je n\'ai rien à t\'apprendre.' };
  if (o.why === 'trust') return { ok: false, text: 'Je n\'enseigne pas aux inconnus. Rends-moi d\'abord service, ou fais parler de toi en bien.' };
  if (o.why === 'done') return { ok: false, text: 'Assez pour aujourd\'hui. Va pratiquer, reviens demain.' };
  if (o.why === 'poor') return { ok: false, text: `Mon temps se paie. ${o.fee} cuivres.` };
  const me = getNpc(s, p, P), n = getNpc(s, m, N), e = s.ext[m] || (s.ext[m] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
  if (o.fee) { setNpc(s, p, { copper: me.copper - o.fee }); setNpc(s, m, { copper: n.copper + o.fee }); }
  learn(s, p); e.les = s.day;
  s.events.push({ t: 'lesson', idx: p, by: m, d: o.d, gate: o.gate, tick: s.tick });
  const T = o.gate >= 0 && takeLesson.trial ? takeLesson.trial(s, m, o) : ''; if (T) return { ok: true, text: T }; // le Cercle se gravit par l'épreuve (mage_order.js)
  if (o.gate >= 0) {
    openGate(s, p, o.d, o.gate);
    return { ok: true, text: o.gate === 0 ? 'Regarde bien, je ne le montrerai qu\'une fois… Voilà. Le reste, c\'est des années de pratique.' : 'Peu de gens arrivent jusqu\'ici. Ce que je vais te montrer, mon propre maître me l\'a montré.' };
  }
  const got = gainXp(s, p, o.d, LESSON.xp + o.ml);
  return { ok: true, text: got ? 'Non. Recommence. Encore… Là. Tu vois ? Reviens demain.' : 'Tu sais déjà tout ce qu\'on apprend en écoutant. Il te faut franchir ton palier.' };
}

// Ce qu'un habitant dit de son art quand on lui demande qui il est ('' s'il n'est maître de rien).
export function masterLine(s, m) {
  if (!seesMaster(s, m)) return plainLine(s, m); const word = seesMaster.word(s, m); if (word) return ' ' + word;
  let best = -1, bl = LESSON.teach - 1;
  for (let d = 0; d < DISC.length; d++) { const l = discLevel(s, m, d); if (l > bl) { bl = l; best = d; } }
  if (best < 0) return '';
  const at = AT[DISC[best].k] || `En ${DISC[best].fr.toLowerCase()}`, T = tierOf(bl), f = personOf(s, m).sex;
  if (T === 'Légende') return ` ${at}, on me tient pour une légende.`;
  if (T === 'Compagnon') return ` ${at}, j'ai fini mon apprentissage.`;
  return ` ${at}, ${bl >= GATES[2].need ? 'peu me valent : ' : ''}je suis ${(f ? TIER_F[T] : T).toLowerCase()}.`;
}
const AT = { melee: 'Au corps à corps', tir: 'Au tir', forge: 'À la forge', remedes: 'Pour les remèdes', terre: 'Aux travaux de la terre', traque: 'À la traque', cercle: 'En magie' };
const TIER_F = { 'Maître': 'Maîtresse', Expert: 'Experte', Compagnon: 'Compagne', Apprenti: 'Apprentie' };

// Le maître vivant le plus proche du héros pour la discipline d (niveau >= need) : { idx, dist, lvl } ou null. Sert de rumeur à la fiche.
export function nearestMaster(s, d, need) {
  const p = s.playerIdx; if (p < 0) return null;
  const me = getNpc(s, p, P); let best = null;
  for (let i = 0; i < s.npcCount; i++) {
    if (!canTeach(s, i, d, need) || (s.ext[i] && s.ext[i].hm === 1)) continue; // celui qui se cache, personne n'en parle
    const dist = Math.hypot(N.gridX - me.gridX, N.gridY - me.gridY) - ((s.ext[i] || {}).follow ? 1e4 : 0); // une recrue qui sait passe avant tout le monde
    if (!best || dist < best.dist) best = { idx: i, dist, lvl: discLevel(s, i, d) };
  }
  if (best) best.dist = Math.max(0, best.dist);
  return best;
}
