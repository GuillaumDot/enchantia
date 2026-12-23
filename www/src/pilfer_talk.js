// www/src/pilfer_talk.js — Le héros et le voleur (pur, 0 DOM ni aléa). Celui qui a senti la main dans sa bourse, ou vu voler autrui, peut
// aller le lui dire : « Rends-moi mon argent », « Rends ce que tu as pris », « Mon silence a un prix ». Il peut aussi prévenir la victime,
// ou le montrer du doigt à un garde. Le voleur cède s'il a peur (la crainte qu'inspire le héros, son propre cran), sinon il nie.
// Branché sur interact_npc comme les autres fournisseurs : { only, list }, puis un choix 'pf:…'.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { personOf } from './npc_names.js';
import { npcRole } from './npc_look.js';
import { knowOf, KNOW } from './kin_know.js';
import { willOf, affOf, favor } from './mind_will.js';
import { sway } from './soul.js';
import { wary } from './stealth.js';
import { remember } from './memo.js';
import { npcCaught } from './theft_law.js';
import { itemInfo } from './inventory.js';
import { lift } from './pilfer.js';
import { heroKnows, chaseThief } from './pilfer_run.js';

const FL = MATH_CAPS.FLAGS, N = {}, V = {}, NONE = Object.freeze({ only: false, list: [] });
export const HUSH = 0.5; // part du butin que rapporte le silence du héros
const name = (s, i) => personOf(s, i).first, what = (L) => (L.item ? itemInfo(L.item).name.toLowerCase() : L.n > 1 ? `${L.n} pièces` : 'une pièce');
const seen = (s, i) => (knowOf(s, i) >= KNOW.name ? name(s, i) : personOf(s, i).sex ? 'cette femme' : 'cet homme'); // le héros ne nomme que ceux qu'il connaît
const guard = (s, i) => npcRole(getNpc(s, i, N), s.ext[i]) === 'guard';
// Les voleurs que le héros peut dénoncer à i : le voleur de i si i est la victime, tous si i est garde.
function known(s, i) { const K = s.wt && s.wt.pfk, out = []; if (K) for (const t of [...K.keys()]) { const k = heroKnows(s, t); if (k && t !== i && getNpc(s, t, V).bitFlags & FL.ALIVE && (k.of === i || guard(s, i))) out.push([t, k]); } return out.slice(0, 2); }

export function pilferChoices(s, i, mode = 'root') {
  if (mode !== 'root' || s.playerIdx < 0 || !(s.wt && s.wt.pfk && s.wt.pfk.size)) return NONE; const k = heroKnows(s, i), L = [];
  if (k && k.of === s.playerIdx) L.push({ k: 'pf:mine', label: k.L ? `Rends-moi mes ${what(k.L)}.` : 'Je t\'ai senti fouiller ma bourse.' });
  else if (k && k.L) L.push({ k: 'pf:back', label: `Je t'ai vu voler ${seen(s, k.of)}. Rends-lui.` }, { k: 'pf:hush', label: 'Mon silence a un prix.' });
  for (const [t, q] of known(s, i)) L.push({ k: 'pf:tell:' + t, label: q.of === i ? `C'est ${seen(s, t)} qui t'a volé.` : `J'ai vu ${seen(s, t)} voler ${q.of === s.playerIdx ? 'ma bourse' : seen(s, q.of)}.` });
  return L.length ? { only: false, list: L } : NONE;
}
// Cède-t-il ? Le cran du voleur contre la carrure du héros, sa renommée auprès de lui, un garde tout près.
function yields(s, i) {
  const h = getNpc(s, s.playerIdx, N), lv = h.level | 0, armed = ((s.ext[s.playerIdx] || {}).gear || {}).weapon, n = getNpc(s, i, V); let v = 45 + (lv - (n.level | 0)) * 6 + (armed && armed !== 'fists' ? 12 : 0) - willOf(s, i).brave * 45 - Math.max(0, affOf(s, i, s.playerIdx)) / 5;
  for (let g = 0; g < s.npcCount && v < 90; g++) if (s.ext[g] && Math.abs(s.dv.getInt16(g * 64 + 4, true) - n.gridX) <= 7 && Math.abs(s.dv.getInt16(g * 64 + 6, true) - n.gridY) <= 7 && guard(s, g)) v += 40;
  return v >= 35;
}
export function pilferChoose(s, i, c) {
  if (!c.startsWith('pf:')) return null; const H = s.playerIdx, k = heroKnows(s, i), act = c.slice(3);
  if (act.startsWith('tell:')) {
    const t = +act.slice(5), q = heroKnows(s, t); if (!q) return { text: 'Quel vol ?', mode: 'root' }; const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, r = getNpc(s, t, V), d = Math.max(Math.abs(r.gridX - x), Math.abs(r.gridY - y)), town = (s.ext[t] || {}).town;
    heroKnows.drop(s, t); favor(s, i, H, q.of === i ? 14 : 6); remember(s, 'theft', t, q.of, { wit: [i], noWit: true });
    if (!guard(s, i)) { wary(s, i, t); favor(s, i, t, -30); return { text: `${name(s, t)} ! J'aurais dû m'en douter. Merci, je ne l'oublierai pas.`, mode: 'root' }; }
    if (d <= 20) { chaseThief(s, t, i, q.of, q.L, town ?? -1); return { text: 'Là-bas ? J\'y vais. Il va rendre ce qu\'il a pris.', close: true }; }
    if (q.L) lift.back(s, t, q.of, q.L); if (town >= 0 && town < 100) npcCaught(s, t, town); return { text: `${name(s, t)}, tu dis ? On ira le cueillir chez lui.`, mode: 'root' };
  }
  if (!k) return { text: 'De quoi parles-tu ?', mode: 'root' };
  if (!yields(s, i)) { favor(s, i, H, -8); return { text: ['Moi, voler ? Prouve-le.', 'Tu m\'accuses ? Fais attention à ce que tu dis.', 'Je ne vois pas de quoi tu parles. Passe ton chemin.'][i % 3], mode: 'root' }; }
  if (act === 'mine' && !k.L) { heroKnows.drop(s, i); return { text: 'Je… je me suis trompé de poche. Ça n\'arrivera plus.', mode: 'root' }; }
  if (act === 'mine' || act === 'back') {
    const n = lift.back(s, i, k.of, k.L); heroKnows.drop(s, i); chaseThief.stop(s, i);
    if (act === 'mine') { if (n) s.events.push({ t: 'coin', idx: i }, { t: 'hand', idx: i, from: i, to: H, k: 'back', key: 'copper', pay: 0 }); return { text: n ? 'Tiens, tiens ! Reprends-les. Ne crie pas, je t\'en prie.' : 'Je les ai déjà dépensées… Pardon.', mode: 'root' }; }
    favor(s, k.of, H, 18); sway(s, H, 'help', { victim: k.of }); return { text: `D'accord… Je les rendrai à ${name(s, k.of)}. Garde ça pour toi.`, mode: 'root' };
  }
  if (act === 'hush') {
    const c0 = getNpc(s, i, N).copper | 0, p = Math.min(c0, Math.max(1, Math.round((k.L.n || 4) * HUSH))); heroKnows.drop(s, i); if (!p) return { text: 'Je n\'ai plus un sou. Fouille-moi si tu veux.', mode: 'root' };
    setNpc(s, i, { copper: c0 - p }); setNpc(s, H, { copper: (getNpc(s, H, N).copper | 0) + p }); s.events.push({ t: 'coin', idx: i }); favor(s, i, H, -12); sway(s, H, 'theft', { victim: k.of }); return { text: `Vautour. Tiens, ${p > 1 ? p + ' pièces' : 'une pièce'}. Tu n'as rien vu.`, mode: 'root' };
  }
  return null;
}
