// www/src/apprentice_hero.js — Le héros en apprentissage (pur, headless). « Prends-moi comme apprenti » : le maître accepte ou non
// (pas un voleur ni qui lui a fait du tort, memo.feelOf ; pas quand le carnet est plein) et donne trois épreuves qui sont de vraies
// quêtes du journal (quests.js : rapporter, abattre). Chaque remise appelle l'épreuve suivante ; la dernière vaut la leçon : le
// savoir du métier (lore.js), une main qui progresse d'un coup (knack.js, jamais au-delà du rang du maître), le nom du maître gardé
// (ext.kml, fiche du geste), un souvenir de gratitude des deux côtés. Les habitants passent par la même porte (apprentice.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { beastKind } from './herd.js';
import { questLog, trackQuest, MAX_QUESTS } from './quests.js';
import { townNear } from './quest_data.js';
import { rankOf, knackUse, KN } from './knack.js';
import { LORE, LKEY, learnLore } from './lore.js';
import { remember, feelOf } from './memo.js';
import { memoPrice } from './asks_do.js';
import { personOf } from './npc_names.js';
import { CRAFT, APP, craftOf } from './apprentice.js';
import { homeLine } from './quest_home.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const NONE = Object.freeze({}), ext = (s) => s.ext[s.playerIdx] || NONE; // jamais créé ici : interact_npc lui donne sa forme (sac, équipement)
// La proie de l'épreuve vit-elle à 140 cases du maître ? Sinon l'épreuve de repli (ou de la viande : rien à chasser par ici).
function preyThere(s, key, m) {
  const g = getNpc(s, m, N);
  for (let j = 0; j < s.npcCount; j++) {
    const q = getNpc(s, j, P); if (!(q.bitFlags & FL.ALIVE) || j === s.playerIdx || Math.max(Math.abs(q.gridX - g.gridX), Math.abs(q.gridY - g.gridY)) > 140) continue;
    if ((q.bitFlags & FL.BEAST ? beastKind(q, s.ext[j]) : q.bitFlags & FL.HOSTILE ? 'bandit' : '') === key) return true;
  }
  return false;
}
function stepOf(s, c, k, m) {
  const st = CRAFT[c][5][k]; if (!st || st[0] !== 'hunt' || preyThere(s, st[1], m)) return st;
  const alt = st[4]; return alt && (alt[0] !== 'hunt' || preyThere(s, alt[1], m)) ? alt : ['fetch', 'meat', 2, 'Il n\'y a rien à chasser par ici : rapporte-moi deux morceaux de viande.'];
}
// L'épreuve k du métier c chez le maître m, en quête du journal.
function questFor(s, m, c, k) {
  const st = stepOf(s, c, k, m), C = CRAFT[c], g = getNpc(s, m, N), last = k + 1 >= C[5].length, nx = last ? null : stepOf(s, c, k + 1, m);
  const q = { giver: g.entityId, idx: m, role: 'apprentice', key: st[1], n: st[2], reward: 0, done: false, day: s.day, kind: st[0], ch: 0, have: 0,
    ti: `Apprentissage : ${C[2]} (${k + 1}/${C[5].length})`, say: st[3], rwT: last ? `la leçon de ${personOf(s, m).first}` : 'l\'épreuve suivante', ap: [c, k],
    endT: last ? `Tu es prêt. Écoute bien, c'est ce que mon maître m'a appris : ${LORE[LKEY[C[3]]][1]}` : `C'est bien. ${nx[3]}`, who: personOf(s, m).first, at: townNear(g.gridX, g.gridY) };
  (s.quests || (s.quests = [])).push(q); trackQuest(s, q);
  return q;
}

// Dialogue (memoChoices.more) : demander à être pris en apprentissage. low : rangé avec « Autres ».
export function apChoices(s, i) {
  const c = craftOf(s, i), e = ext(s); if (c < 0 || e.ap || ((e.apd | 0) >> c) & 1) return [];
  return [{ k: 'ap:ask', label: `Prends-moi comme apprenti : ${CRAFT[c][2]}.`, low: true }];
}
export function apChoose(s, i, k) {
  if (k !== 'ap:ask') return null; const c = craftOf(s, i), e = ext(s), me = s.playerIdx; if (c < 0 || e === NONE) return { text: 'Je n\'ai rien à t\'apprendre.' };
  if (memoPrice(s, i) === Infinity || feelOf(s, i, me) <= -15) return { text: 'Toi, sous mon toit ? Après ce que tu as fait ? Non.' };
  if (e.ap) return { text: 'Finis d\'abord ce que tu as commencé chez ton maître.' };
  if (questLog(s).length >= MAX_QUESTS) return { text: 'Tu as déjà trop à faire. Reviens les mains libres.' };
  const q = questFor(s, i, c, 0); e.ap = [i, c, 0, s.day, getNpc(s, i, N).entityId];
  s.events.push({ t: 'apprentice', k: 'start', idx: me, by: i, c, tick: s.tick });
  return { text: `Bon. On verra ce que tu vaux. ${q.say} ${homeLine.back(s, i)}`.trim(), close: false }; // où revenir le voir, entre deux épreuves (quest_home.js)
}
// Écoute (s.taps) : une épreuve remise appelle la suivante ; la dernière, la leçon.
export function feedApprentice(s, ev) {
  let n = 0; const me = s.playerIdx; if (me < 0) return 0;
  for (const x of ev) {
    if (x.t !== 'quest_done') continue; const e = ext(s), a = e.ap; if (!a || a[0] !== x.idx) continue;
    const q = (s.quests || []).find((y) => y.ap && y.done && !y.fail && y.idx === x.idx && !y.apx); if (!q) continue; q.apx = 1;
    const [c, k] = q.ap; if (k + 1 < CRAFT[c][5].length) { a[2] = k + 1; questFor(s, x.idx, c, k + 1); n++; continue; }
    graduate(s, x.idx, c); n++;
  }
  return n;
}
function graduate(s, m, c) {
  const me = s.playerIdx, e = ext(s), C = CRAFT[c], b = LKEY[C[3]];
  delete e.ap; e.apd = (e.apd | 0) | (1 << c);
  learnLore(s, me, b, m); knackUse(s, me, C[4], APP.hero, KN.need[Math.min(4, Math.max(2, rankOf(s, m, C[4])))]); (e.kml || (e.kml = {}))[C[4]] = m; // la main monte, jamais au-delà du rang du maître (habile au moins)
  remember(s, 'teach', m, me, { w: 7, noWit: 1, x0: b + 1 }); remember(s, 'help', me, m, { w: 4, noWit: 1 });
  s.events.push({ t: 'apprentice', k: 'done', idx: me, by: m, c, tick: s.tick });
}
// Pour la chronique : l'apprentissage en cours et les métiers reçus.
export function heroCrafts(s) { const e = ext(s); return { now: e.ap ? { m: e.ap[0], c: CRAFT[e.ap[1]][2], k: e.ap[2] + 1, n: CRAFT[e.ap[1]][5].length } : null, done: CRAFT.filter((c, k) => ((e.apd | 0) >> k) & 1).map((c) => c[2]) }; }
