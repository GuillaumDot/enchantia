// www/src/guild_hero.js — Le héros dans la faction des voleurs (pur : 0 DOM/Three ; aléa = graine). Il y entre comme les autres : l'œil et la main d'un
// traqueur, ou une mise dans la bourse commune. On lui donne un ouvrage à la fois (soulager un richard désigné, acheter le silence d'un garde, porter
// son écot), chacun compte pour son rang : guetteur, tire-laine, monte-en-l'air, bras droit. Il touche sa part quand la bourse est pleine et
// écoule son butin reconnaissable à qui ne pose pas de question. Sauvé : s.w.hb = [bande, jour d'entrée, jour de la dernière part, ouvrages
// comptés, ouvrage en cours [genre, qui ou combien, avant le jour, fait]] (les trois premiers comme chez les brigands : band_talk.js).
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf } from './climate.js';
import { MATH_CAPS } from './data_world.js';
import { discLevel, D, gainXp } from './disciplines.js';
import { barterTrade } from './locations.js';
import { soc } from './repute.js';
import { note, recOf } from './causes.js';
import { remember } from './memo.js';
import { favor } from './mind_will.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { npcRole } from './npc_look.js';
import { membersOf } from './guild.js';
import { JOB, suspect } from './guild_job.js';
import { findDen } from './guild_find.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, RANK = Object.freeze([[0, 'guetteur', 'guetteuse'], [3, 'tire-laine', 'tire-laine'], [8, 'monte-en-l\'air', 'monte-en-l\'air'], [15, 'bras droit du chef', 'bras droit du chef']]);
// eye : Traque qui ouvre la porte, fee : ou la mise ; due : jours pour un ouvrage ; dues : l'écot ; pts : ce que vaut chaque ouvrage [richard, garde, écot] ; pay : sa part d'un ouvrage (% de la bourse, au plus) ; least : bourse qui vaut un partage ; cut : prix du butin (%)
export const HEIST = Object.freeze({ eye: 12, fee: 25, due: 4, dues: 20, pts: Object.freeze([2, 2, 1]), pay: Object.freeze([20, 25]), least: 10, cut: 45 });
const me = (s) => getNpc(s, s.playerIdx, P), coins = (s, i, d) => setNpc(s, i, { copper: Math.max(0, Math.min(65535, (getNpc(s, i, N).copper | 0) + d)) }), first = (s, i) => personOf(s, i).first, de = (n) => (/^[AEIOUYHÉÈÊÎÔ]/i.test(n) ? `d'${n}` : `de ${n}`);
export const heroGuild = (s) => { const h = s.w && s.w.hb, r = h ? recOf(s, h[0]) : null; return r && r.k === 'gang' ? { gid: h[0], r } : null; }; // la faction du héros, ou null
export const heroRank = (s) => { const h = s.w && s.w.hb, n = h ? h[3] | 0 : 0; let k = 0; RANK.forEach((q, j) => { if (n >= q[0]) k = j; }); return { k, name: RANK[k][s.playerIdx >= 0 && personOf(s, s.playerIdx).sex === 1 ? 2 : 1] }; };

export function joinGuild(s, i, G) {
  const p = me(s), eye = discLevel(s, s.playerIdx, D.TRAQUE) >= HEIST.eye; if (s.ext[i].lead >= 0 && G.r.lt !== i) return `C'est ${first(s, membersOf(s, G.gid)[0])} qui décide. Parle-lui.`;
  if (!eye && p.copper < HEIST.fee) return `Tu marches comme un bœuf et tu n'as pas un sou. Apprends à te faire oublier, ou reviens avec ${HEIST.fee} cuivres.`;
  if (!eye) { coins(s, s.playerIdx, -HEIST.fee); G.r.c = (G.r.c | 0) + HEIST.fee; } worldOf(s).hb = [G.gid, s.day, s.day, 0, 0]; findDen(s, G, 'join');
  note(s, 'join', G.gid, { town: G.r.t[1], why: 'hero', by: s.playerIdx }); s.events.push({ t: 'guild', k: 'join', p: G.r.t[1], g: G.gid, tick: s.tick });
  return `${eye ? 'Je t\'ai vu marcher : on ne t\'entend pas.' : 'Ta mise est au coffre.'} Tu es des nôtres. Ici on ne vole pas les siens, on ne tue pas, et on ne parle pas au guet.`;
}

const mark = (s, id, gid) => { const L = []; for (let j = 0; j < s.npcCount; j++) { const e = s.ext[j]; if (!e || e.town !== id || e.grp !== undefined || e.follow || j === s.playerIdx || e.go || e.cart !== undefined || e.unit !== undefined) continue; const n = getNpc(s, j, N); if ((n.bitFlags & (FL.ALIVE | FL.CIVIL | FL.HOSTILE)) === (FL.ALIVE | FL.CIVIL) && (n.ageLife & 7) >= 3 && n.copper >= JOB.purse && !/^(guard|king)$/.test(npcRole(n, e))) L.push([n.copper, j]); } L.sort((a, b) => b[0] - a[0]); return L.length ? L[(hash2D(s.day, gid, s.seed) >>> 0) % Math.min(4, L.length)][1] : -1; }; // un richard du bourg
export const softGuard = (s, id) => { for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === id && e.qt !== undefined && getNpc(s, i, N).bitFlags & FL.ALIVE && !/^(loyal|pious|proud)$/.test(traitsOf(s, i).temper.k)) return i; } return -1; };
const TASK = { // [ce que dit le chef, ce qu'il en reste à faire]
  0: (s, j) => [`${personOf(s, j).full} dort sur une bourse trop lourde. Soulage-l${personOf(s, j).sex === 1 ? 'a' : 'e'}, sans te faire voir.`, `la bourse ${de(first(s, j))}`],
  1: (s, j) => [`Le guet pose trop de questions. Voilà ${JOB.bribe} cuivres : porte-les à ${first(s, j)}, du guet. Il comprendra.`, `la bourse à porter à ${first(s, j)}, du guet`],
  2: () => [`Chacun met au pot. Rapporte ${HEIST.dues} cuivres, d'où qu'ils viennent.`, `ton écot, ${HEIST.dues} cuivres`] };

// Un ouvrage : en prendre un, dire où il en est, ou le rendre et être payé.
export function jobTalk(s, i, G) {
  const h = s.w.hb, id = G.r.t[1], r = G.r; let J = h[4]; if (r.lay > s.day) return 'On se terre. Rentre chez toi, vis comme un honnête homme, et attends.';
  if (J && !J[3] && J[0] === 2 && me(s).copper >= HEIST.dues) { coins(s, s.playerIdx, -HEIST.dues); r.c = (r.c | 0) + HEIST.dues; J[3] = 1; }
  if (J && J[3]) { h[3] = (h[3] | 0) + HEIST.pts[J[0]]; h[4] = 0; const was = heroRank(s).k, c = J[0] === 2 ? 0 : Math.min(HEIST.pay[1], Math.floor(((r.c | 0) * HEIST.pay[0]) / 100)); r.c -= c; if (c) coins(s, s.playerIdx, c); favor(s, i, s.playerIdx, 6); gainXp(s, s.playerIdx, D.TRAQUE, 10);
    const up = RANK.some((q) => q[0] > h[3] - HEIST.pts[J[0]] && q[0] <= h[3]); return `Du beau travail.${c ? ` Voilà ${c} cuivres.` : ''}${up ? ` Désormais, tu es ${heroRank(s).name} : ta part grossit.` : ''}`; }
  if (J && (J[2] < s.day || (J[0] < 2 && !(getNpc(s, J[1], N).bitFlags & FL.ALIVE)))) { h[4] = 0; J = 0; } // trop tard, on n'en parle plus
  if (J) return `Tu as déjà de l'ouvrage : ${TASK[J[0]](s, J[1])[1]}. Avant ${J[2] - s.day > 1 ? `${J[2] - s.day} jours` : 'demain'}.`;
  const g = (r.sp | 0) >= 20 && !(r.br >= s.day) && (r.c | 0) >= JOB.bribe ? softGuard(s, id) : -1, j = g < 0 ? mark(s, id, G.gid) : -1; J = h[4] = g >= 0 ? [1, g, s.day + HEIST.due, 0] : j >= 0 && (h[3] | 0) % 3 !== 2 ? [0, j, s.day + HEIST.due, 0] : [2, HEIST.dues, s.day + HEIST.due, 0];
  if (J[0] === 1) { r.c -= JOB.bribe; coins(s, s.playerIdx, JOB.bribe); } return TASK[J[0]](s, J[1])[0];
}
// Le héros remet la bourse au garde (guild_talk, 'gd:hush') : une semaine de silence.
export function hush(s, i) { const G = heroGuild(s), J = G && s.w.hb[4]; if (!J || J[0] !== 1 || J[1] !== i) return 'De quoi parles-tu ?'; if (me(s).copper < JOB.bribe) return 'Ta main est vide.'; coins(s, s.playerIdx, -JOB.bribe); coins(s, i, JOB.bribe); G.r.br = s.day + JOB.days; J[3] = 1; return 'Il regarde ailleurs, et sa main se referme. « Je n\'ai rien vu cette semaine. »'; }
// Écoute (s.taps) : la bourse du richard désigné est passée dans la main du héros.
export function feedHeist(s, evs) { const J = s.w && s.w.hb && s.w.hb[4]; if (!J || J[0] !== 0 || J[3]) return; for (const e of evs) if (e.t === 'pilfer' && e.idx === s.playerIdx && e.of === J[1] && e.n > 0) { J[3] = 1; const G = heroGuild(s); if (G && e.seen) suspect(s, G.r, JOB.sus[0]); s.events.push({ t: 'guild', k: 'done', p: G ? G.r.t[1] : -1, tick: s.tick }); } }

export function takeShare(s, i, G) {
  const h = s.w.hb, r = G.r, n = membersOf(s, G.gid).length; if (h[1] === s.day) return 'Tu viens d\'arriver. Travaille d\'abord.'; if (h[2] === s.day) return 'Tu as eu ta part aujourd\'hui.'; if ((r.c | 0) < HEIST.least) return 'La bourse est plate. Travaille, et on en reparle.';
  const c = Math.max(1, Math.floor(((r.c | 0) / (n + 2)) * (1 + heroRank(s).k * 0.25))); r.c -= c; h[2] = s.day; coins(s, s.playerIdx, c); return `Ta part : ${c} cuivre${c > 1 ? 's' : ''}. Compte-les, ici personne ne s'en vexe.`;
}
// Le butin que le bourg reconnaîtrait (repute.soc.hot) : objets encore dans le sac du héros.
export const hotGoods = (s) => { const H = soc(s).hot, v = (s.ext[s.playerIdx] || {}).inv || {}; return Object.keys(H).filter((k) => (v[k] | 0) > 0); };
export function fenceGoods(s, i, G) {
  const H = soc(s).hot, e = s.ext[s.playerIdx], o = s.ext[i].inv || (s.ext[i].inv = {}); let got = 0, k = 0;
  for (const key of hotGoods(s)) { const q = Math.min(e.inv[key] | 0, H[key][0] | 0), v = Math.max(1, Math.floor((barterTrade.valueOf(key) * HEIST.cut) / 100)); for (let n = 0; n < q; n++) { const mine = getNpc(s, i, N).copper | 0; if (mine + (G.r.c | 0) < v) break; if (mine >= v) coins(s, i, -v); else G.r.c -= v; coins(s, s.playerIdx, v); e.inv[key]--; o[key] = (o[key] | 0) + 1; got += v; k++; H[key][0]--; } if (!(e.inv[key] > 0)) delete e.inv[key]; if (!(H[key][0] > 0)) delete H[key]; }
  return k ? `Ça a déjà servi, hein ? ${got} cuivres pour le tout. Je ne t'ai jamais vu.` : 'Je n\'ai plus de quoi te payer. Repasse après un bon coup.';
}
export function quitGuild(s, i, G) { delete s.w.hb; note(s, 'quit', G.gid, { town: G.r.t[1], why: 'hero' }); favor(s, i, s.playerIdx, -10); return `On ne retient personne. Mais si le guet descend ici après ton départ, ${SETTLEMENTS[G.r.t[1]].name} sera trop petit pour toi.`; }
// Il a vendu les siens (guild_talk, au guet) : ils l'apprendront.
export function betrayGuild(s) { const G = heroGuild(s); if (!G) return; delete s.w.hb; for (const i of membersOf(s, G.gid)) { remember(s, 'broke', s.playerIdx, i, { noWit: 1 }); favor(s, i, s.playerIdx, -40); } }
