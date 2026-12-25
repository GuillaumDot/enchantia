// www/src/shop_words.js — Ce que dit l'ardoise d'un commerce fermé, en français (pur, 0 DOM/Three/aléa) : « Garin est à table », « de retour vers »,
// « 13 h 30 ». Les mêmes mots partout : l'ardoise peinte (gfx_slate.js), l'étiquette au-dessus de l'étal, de la porte ou du comptoir, la porte
// close, l'étal que l'on regarde, l'habitant venu acheter.
//   shopWords(s, P) -> { i, who (« Garin »), does (« est à table »), lead (« de retour vers »), h (« 13 h 30 », '?'), tag (« de retour vers 13 h 30 »), line } ou null
import { hhmm } from './boss.js';
import { personOf } from './npc_names.js';
import { shopsOf } from './shop_hours.js';
import { slateOf, installSlates } from './shop_slate.js';
import { chooseGoal } from './mind_goals.js';
import { findUseAction } from './obj_use.js';
import { findRoomAction } from './room_use.js';
import { doorLock } from './locks.js';

const WHY = { meal: 'est à table', rain: 'attend la fin de la pluie', mass: 'est à l\'office', plead: 'plaide sa cause au château', feast: 'est au banquet du château', tell: 'raconte une histoire à l\'auberge', fear: 'ne sort plus le soir : une bête rôde',
  come: 'arrive', mate: 'marche avec toi', jail: 'est au cachot', road: 'est sur les routes', moot: 'est à l\'assemblée, sur la place', judged: 'passe en jugement sur la place', post: 'est au pilori sur la place', left: 'a quitté le bourg', rope: 'est mené à la potence' };
const RUN = { quest: 'rend un service', market: 'est au marché', fair: 'est au marché', stall: 'est aux étals', stand: 'tient un étal', water: 'est au puits', drink: 'est au puits', trough: 'est au puits', heal: 'se fait soigner', learn: 'prend une leçon', apprent: 'prend une leçon',
  pray: 'est à la chapelle', swap: 'est chez un voisin', peddle: 'est chez un voisin', garb: 'choisit un habit', survey: 'relève une carte', train: 's\'exerce aux armes', rig: 'dresse un mannequin', envoy: 'porte un message', alms: 'fait l\'aumône' };
const SHUT = /^(night|rain|fear)$/, FAR = ['', ' demain', ' après-demain'], LAST = 17 * 60; // plus tard, on repassera demain

export function shopWords(s, P) {
  const o = slateOf(s, P); if (!o) return null; const now = s.day * 1440 + (s.minute | 0), who = personOf(s, o.i).first;
  const does = `${o.why === 'errand' ? RUN[o.k] || 'est en course' : o.why === 'night' ? (o.at > (s.day + 1) * 1440 && o.t >= s.day * 1440 && o.t % 1440 < 300 ? 'n\'ouvre pas aujourd\'hui' : s.minute < 720 ? 'n\'a pas encore ouvert' : 'a fermé pour la nuit') : WHY[o.why] || 'est en course'}`, why = `${who} ${does}`;
  if (o.at === null) return { i: o.i, who, does, lead: 'retour', h: '?', tag: 'retour incertain', line: `${why}, retour incertain.` };
  const h = hhmm(o.at % 1440), d = Math.floor(o.at / 1440) - s.day, lead = now > o.at ? 'attendu depuis' : `${SHUT.test(o.why) || d > 0 ? 'rouvre' : 'de retour'}${FAR[d] ?? ` dans ${d} jours`} vers`;
  return { i: o.i, who, does, lead, h, tag: `${lead} ${h}`, line: `${why}, ${lead} ${h}.` };
}
// L'ardoise sur la porte de la pièce rid, et celle de l'étal sid ; null : ouvert, ou ce n'est pas un commerce.
shopWords.room = (s, rid) => { for (const P of shopsOf.room(s, rid)) { const w = shopWords(s, P); if (w) return w; } return null; };
shopWords.stall = (s, sid) => { const P = shopsOf.stall(s, sid); return P ? shopWords(s, P) : null; };

// Un habitant devant l'étal sid fermé lit l'ardoise : si c'est pour aujourd'hui, il repassera à cette heure-là (mémoire du but : slb), et le dit.
export function readSlate(s, i, sid) {
  const P = shopsOf.stall(s, sid), o = slateOf(s, P), now = s.day * 1440 + (s.minute | 0); if (!o || o.at === null || o.at < now || o.at > s.day * 1440 + LAST) return false;
  const M = chooseGoal.mem(s, i); M.slb = o.at; M.stl = 0; s.events.push({ t: 'job_say', idx: i, to: -1, text: `Personne ? L'ardoise dit : ${shopWords(s, P).tag}. Je repasserai.`, tick: s.tick }); return true;
}
// À poser une fois par monde (sim_core.installSim, après installBarter). Idempotent.
export function installShops() {
  installSlates(); const tag = (w) => (w ? ' · ' + w.tag : '');
  findUseAction.tag = (s, o) => (o.k === 'market_stall' ? tag(shopWords.stall(s, o.id)) : ''); findRoomAction.tag = (s, rid) => tag(shopWords.room(s, rid)); doorLock.slate = (s, rid) => { const w = shopWords.room(s, rid); return w && w.line; };
}
