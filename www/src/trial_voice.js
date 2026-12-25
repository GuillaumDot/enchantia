// www/src/trial_voice.js — Le héros prend la parole sur la place (pur, 0 DOM/Three/aléa). À un procès : défendre, charger, payer, mentir ; sa parole
// pèse ce que pèse son nom ici, et davantage quand le bourg l'honore (on lui demande son avis, comme à un juré). À la potence : demander la grâce,
// ou couper la corde. À une assemblée : acclamer, huer, poser une question. Au feu d'une bande dont il est : parler pour celui qu'on accuse. Une
// fois par affaire. La sévérité ajoutée va dans it.h (trial.weigh) ; it.sp : il a parlé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { PRIO } from './act_rank.js';
import { reputeOf, addRepute, placeName, known } from './repute.js';
import { addOpinion, bondOf } from './npc_bonds.js';
import { personOf } from './npc_names.js';
import { traitsOf } from './hero_traits.js';
import { lordOf } from './laws.js';
import { townOf, townPay } from './economy.js';
import { stepJustice } from './justice.js';
import { FINE, isWatch } from './law_npc.js';
import { bookMoot, mootSpot, personIs, MOOT } from './moot.js';
import { CRIMES } from './trial_end.js';
import { escape } from './trial_rope.js';
import './trial.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const VOICE = Object.freeze({ hear: 10, near: 3, juror: 50, base: 6, lie: 22, pay: 20, price: 30, warn: 8 }); // cases d'où l'on parle, d'où l'on coupe la corde ; estime d'un juré ; poids d'un inconnu, d'un mensonge cru, d'un paiement ; prix d'un crime sans tarif ; minutes laissées au héros
const fem = (s, i, a, b) => (personOf(s, i).sex === 1 ? b : a);
// Ce que pèse une parole du héros au lieu tn.
export const voiceWeight = (s, tn) => { const e = reputeOf(s, tn).e; return Math.round((VOICE.base + Math.max(-4, Math.min(10, e / 6))) * (e >= VOICE.juror ? 1.6 : 1)); };
const open = (s, it) => { const B = bookMoot.tr(s).B.get(it.i), v = B ? B.findIndex((b) => b.k === 'verdict' || b.k === 'drop') : -1; return v < 0 || it.n <= v; }; // la sentence n'est pas encore dite

// L'affaire à laquelle le héros peut se mêler, ou null.
export function voiceOn(s) {
  const M = s.w && s.w.mt; if (!M || s.playerIdx < 0 || s.combat || (s.soc && s.soc.jail)) return null; const p = getNpc(s, s.playerIdx, P), c = bookMoot.clock(s);
  for (const it of M.L) {
    if (!it.o || it.sp || it.k === 'post' || c < bookMoot.due(it) || !open(s, it)) continue; if (it.k === 'band' && !(s.w.hb && s.w.hb[0] === it.t - MOOT.camp)) continue;
    const m = mootSpot(it); if (m && Math.max(Math.abs(m.x - p.gridX), Math.abs(m.y - p.gridY)) <= VOICE.hear && personIs(s, it.a) !== s.playerIdx) return it;
  }
  return null;
}
// Bouton du contexte : { kind: 'moot', label, name, x, y, dist, id }.
export function findMoot(s, p) {
  const it = voiceOn(s); if (!it) return null; const m = mootSpot(it), a = personIs(s, it.a), nm = a >= 0 ? personOf(s, a).first : '';
  return { kind: 'moot', label: 'Prendre la parole', name: it.k === 'try' ? `Procès de ${nm}` : it.k === 'rope' ? `Exécution de ${nm}` : it.k === 'band' ? 'Conseil de la bande' : 'Assemblée', id: it.i, x: m.x, y: m.y, top: m.big ? 3.8 : 2.6, dist: Math.round(Math.hypot(m.x - p.gridX, m.y - p.gridY)), tier: PRIO.halt + 0.5 };
}
// Tant que le héros cherche ses mots (menu ouvert), la scène attend, une minute de jeu au plus.
voiceOn.hold = (s, id) => { const it = itemOf(s, id); if (!it || it.sp || (it.hz | 0) >= 60) return false; if ((it.ho | 0) < 2) { it.ho = 2; it.hz = (it.hz | 0) + 1; } return true; };
const itemOf = (s, id) => s.w.mt.L.find((q) => q.i === id);
const cost = (it) => Math.max(VOICE.price, (FINE[CRIMES[it.c]] | 0) * 2);
// Ce qu'il peut dire : [{ k, label, off }].
export function voiceMenu(s, it) {
  const p = getNpc(s, s.playerIdx, P), a = personIs(s, it.a), out = [];
  if (it.k === 'try' || (it.k === 'band' && a >= 0)) {
    out.push({ k: 'for', label: 'Prendre sa défense' }, { k: 'against', label: 'Demander la rigueur' });
    if (it.k === 'try') out.push({ k: 'pay', label: `Payer pour ${fem(s, a, 'lui', 'elle')} (${cost(it)} c)`, off: p.copper < cost(it) }, { k: 'lie', label: `Mentir : « ${fem(s, a, 'Il', 'Elle')} était avec moi. »` });
  } else if (it.k === 'rope') { const m = mootSpot(it), d = Math.max(Math.abs(m.x - p.gridX), Math.abs(m.y - p.gridY)); out.push({ k: 'mercy', label: 'Demander sa grâce' }, { k: 'cut', label: d <= VOICE.near ? 'Couper la corde' : 'Couper la corde (approche-toi)', off: d > VOICE.near }); }
  else { out.push({ k: 'cheer', label: 'Acclamer' }, { k: 'boo', label: 'Huer' }); if (it.k === 'say') out.push({ k: 'ask', label: 'Poser une question' }); }
  return out;
}
function kinOf(s, i, d) { for (let j = 0; j < s.npcCount; j++) if (j !== i && j !== s.playerIdx && s.ext[j] && bondOf(s, i, j) === 'kin') addOpinion(s, j, d); } // les siens n'oublient pas
const say = (s, it, line, tone = '') => bookMoot.tell(s, it, 'voice', { idx: s.playerIdx, line, tone });

// Il parle : le texte de ce qui se passe.
export function voiceChoose(s, id, k) {
  const it = typeof id === 'object' ? id : itemOf(s, id), h = s.playerIdx; if (!it || it.sp || h < 0) return ''; const a = personIs(s, it.a), tn = it.t, w = tn < MOOT.camp ? voiceWeight(s, tn) : 12, lord = tn < MOOT.camp ? lordOf(s, tn).idx : -1, J = lord >= 0 ? traitsOf(s, lord).temper.k : '', f = a >= 0 && personOf(s, a).sex === 1; it.sp = 1; delete it.ho;
  const heavy = w >= 14, lean = (v) => { it.h = (it.h | 0) + v; };
  if (k === 'for' || k === 'mercy') { lean(-w); addOpinion(s, a, 25); kinOf(s, a, 12); if (it.b) kinOf(s, it.b[0], -8); say(s, it, k === 'mercy' ? 'Attendez ! Personne ne mérite ça.' : `Je réponds ${f ? 'd\'elle' : 'de lui'}.`, 'hush'); return heavy ? 'On se tourne vers toi. Ta parole compte, ici.' : 'Quelques têtes se tournent. On t\'a entendu, c\'est tout.'; }
  if (k === 'against') { lean(w); addOpinion(s, a, -30); kinOf(s, a, -18); if (it.b) kinOf(s, it.b[0], 14); say(s, it, `Qu'on ne ${f ? 'la' : 'le'} laisse pas s'en tirer comme ça !`, 'boo'); return heavy ? 'La foule gronde avec toi.' : 'Quelqu\'un approuve, au fond.'; }
  if (k === 'pay') { const p = getNpc(s, h, P), c = Math.min(p.copper | 0, cost(it)); setNpc(s, h, { copper: p.copper - c }); townPay(s, tn, c); lean(-VOICE.pay - (w >> 1)); addOpinion(s, a, 40); kinOf(s, a, 20); addRepute(s, tn, 2, 0); say(s, it, `${c} cuivres pour sa liberté. Comptez-les.`, 'gasp'); return `Tu poses ${c} cuivres sur le bois. Plus personne ne parle.`; }
  if (k === 'lie') {
    const wary = /^(wary|sly|grim)$/.test(J) ? 30 : 0, ok = (hash2D(it.i, h, s.seed ^ 0x11e) >>> 0) % 100 < 45 + reputeOf(s, tn).e / 2 - wary; addOpinion(s, a, 30); say(s, it, `${f ? 'Elle' : 'Il'} était avec moi ce soir-là.`, 'gasp'); if (ok) { lean(-VOICE.lie); return 'On te croit. Du moins, on fait semblant.'; }
    lean(8); addRepute(s, tn, -6, 1); if (lord >= 0) addOpinion(s, lord, -15); return 'Un rire, puis un autre. Personne n\'y croit, et on s\'en souviendra.';
  }
  if (k === 'cut') return cut(s, it, a, tn);
  const R = s.w.rk, u = R && R.ur && R.ur[tn], mad = u && u[0] >= 45;
  if (k === 'cheer') { if (lord >= 0) addOpinion(s, lord, 6); if (u) u[0] = Math.max(0, u[0] - 2); say(s, it, 'Bien parlé !', 'cheer'); return mad ? 'Tu cries dans le silence. On te regarde de travers.' : 'D\'autres voix suivent la tienne.'; }
  if (k === 'boo') { if (lord >= 0) addOpinion(s, lord, -14); if (u) u[0] = Math.min(100, u[0] + 4); addRepute(s, tn, mad ? 3 : -2, 1); say(s, it, 'Descends de là !', 'boo'); return mad ? 'D\'un coup, tout le monde crie avec toi.' : 'Un froid. Deux gardes te cherchent des yeux.'; }
  const T = townOf(s, tn), pop = Math.max(1, (T && T.pop) || 12), d = T ? Math.floor((T.g[0] + T.g[1]) / pop) : 0; say(s, it, 'Il reste combien de grain ?'); // la question que tout le monde se pose ; la réponse est vraie
  it.qa = d; if (lord >= 0) bookMoot.tell(s, it, 'say', { idx: lord, to: h, line: d > 8 ? `De quoi tenir ${d > 40 ? 'jusqu\'à la prochaine moisson' : d + ' jours'}. Je l'ai fait compter hier.` : d > 2 ? `${d} jours. Pas un de plus. Je préfère que vous le sachiez.` : 'Presque plus rien. Voilà. C\'est dit.', tone: d > 8 ? 'nod' : 'gasp' });
  addRepute(s, tn, 1, 0); return 'La question fait taire tout le monde.';
}
function cut(s, it, a, tn) { // la corde tombe, le condamné court, la garde est sur toi
  if (a < 0) return ''; addOpinion(s, a, 80); kinOf(s, a, 45); escape(s, a, it); known(s, 'jailbreak', tn); addRepute(s, tn, -6, 8); say(s, it, 'Cours !', 'gasp');
  const p = getNpc(s, s.playerIdx, P); for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== tn || i === s.playerIdx) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP)) === FL.ALIVE && Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) <= 14 && isWatch(s, i, n)) stepJustice.chase(s, i); }
  return `La corde tombe. ${personOf(s, a).first} est déjà loin, et toute la garde ${placeName.of(tn)} te regarde.`;
}
// « Quelqu'un veut parler ? » : si le héros est là, on lui en laisse le temps ; un homme honoré, on le lui demande en face.
bookMoot.kind.try.ask = (s, it) => {
  if (it.sp || !voiceOn(s)) return null; it.ho = VOICE.warn; bookMoot.tell(s, it, 'floor'); if (reputeOf(s, it.t).e < VOICE.juror) return null;
  return { to: s.playerIdx, say: `Et toi, ${personOf(s, s.playerIdx).first} ? On t'écoute.` };
};
// Sans écran (tests) : la première chose à dire, ou opt.
export const useMoot = (s, it, opt = '') => ({ ok: true, text: voiceChoose(s, it.id, opt || 'for') });
