// www/src/merc_talk.js — Le héros et les compagnies de mercenaires (pur, 0 DOM/Three/aléa), par le dialogue (interact_realm, crochets
// realmChoices.more et realmChoose.more ; clés r_mc_*). Au bourg, le maire, l'aubergiste ou un homme d'armes dit où elles campent. Au camp, le
// capitaine dit qui le paie et ce qu'on lui offre ; le héros peut louer une épée pour trois jours (elle marche avec lui puis rentre), payer
// d'avance pour faire garder un bourg ou déloger une bande, et s'il met assez, prendre la compagnie à un autre employeur. Il peut aussi
// s'enrôler : sa solde court les jours où il est avec eux, il a sa part de prime, et on le raye s'il disparaît.
//   mercChoices(s, i, king)   mercChoose(s, i, k)   heroDay(s) à l'aube   priceOf(s, gid, D) -> { p, no }   dealsOf(s, gid) les marchés possibles
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { groupsOf, recOf, whereIs } from './causes.js';
import { placeName } from './repute.js';
import { opinionOf } from './npc_bonds.js';
import { heroBand } from './band_talk.js';
import { npcRole } from './npc_look.js';
import { willOf } from './mind_will.js';
import { mates } from './squad.js';
import { addMapPin } from './explore.js';
import { loopAt, homeOf, nearTown, living } from './zone_ledger.js';
import { MERC, mercAt, crewOf, captainOf, companyOf, bandName, landOf, discharge, campSpot } from './merc.js';
import { demandsOf } from './merc_need.js';
import { BID, askOf, offersOf, restOf } from './merc_bid.js';
import { WORK, sign } from './merc_work.js';
import { walkOf } from './zone_walk.js';
import { jobLine, BY_FR } from './merc_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, s1 = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`, vb = (C, one, many) => (bandName.pl(C) ? many : one);
// man : jours d'une épée louée ; rate : cuivres par jour d'un homme de niveau 0 ; guard : jours de garde ; reach : bandes qu'on peut viser ;
// lvl, fee : ce qu'il faut savoir faire, ou payer, pour s'enrôler ; near : être « avec eux » ; gone : jours d'absence avant d'être rayé
export const HERO_M = Object.freeze({ man: 3, rate: 4, guard: 5, reach: 180, lvl: 3, fee: 12, near: 45, gone: 4, more: 2 });
const human = { band: 1, hold: 1, gang: 1 }, me = (s) => getNpc(s, s.playerIdx, P);
const give = (s, c) => setNpc(s, s.playerIdx, { copper: (me(s).copper | 0) + c });

// Ce que la compagnie demande au héros pour D ; sous contrat, il faut couvrir ce qu'elle perd, et tomber sur un capitaine qui se vend.
export function priceOf(s, gid, D) {
  const C = mercAt(s).g[gid], a = askOf(s, gid, D); if (a.no) return { p: 0, no: a.no }; if (!C.k) return { p: a.ask, no: '' };
  if (C.k.by[0] === 'h' || C.k.st === 2 || willOf(s, C.cap).greed < BID.sly) return { p: 0, no: 'word' };
  return { p: Math.max(a.ask, Math.ceil(a.cost + Math.max(10, restOf(s, C, crewOf(s, gid).length)) * BID.over + BID.gain)), no: '' };
}
export function dealsOf(s, gid) {
  const C = mercAt(s).g[gid], out = [], ld = landOf(C.x, C.y), T = SETTLEMENTS[nearTown(C.x, C.y)], Q = loopAt(s), base = { by: ['h'], ld, mx: 0, j: HERO_M.guard, n: 6, sc: 15 }; if (C.w) return out;
  if (!(C.k && C.k.at === T.id && C.k.t === 'guard')) { const D = { ...base, id: `xg${T.id}`, t: 'guard', at: T.id, x: C.x, y: C.y, g: -1 }, a = priceOf(s, gid, D); if (!a.no) out.push({ k: 'guard', D, p: a.p, label: `Gardez ${placeName(T.id)} ${s1(D.j, 'jour')} (${a.p} c)` }); }
  if (Q && Q.m.length < WORK.troops) {
    const g = [...groupsOf(s).G.values()].filter((q) => human[(recOf(s, q.id) || {}).k] && q.ids.length && landOf(q.x, q.y) === ld && Math.hypot(q.x - C.x, q.y - C.y) < HERO_M.reach && (homeOf(s, q.id) >= 0 || Q.b.some((b) => b[1] === q.id && !b[5])) && !Q.m.some((m) => m.g === q.id)).sort((a, b) => Math.hypot(a.x - C.x, a.y - C.y) - Math.hypot(b.x - C.x, b.y - C.y))[0];
    if (g) { const D = { ...base, id: `xh${g.id}`, t: 'hunt', at: nearTown(g.x, g.y), x: g.x, y: g.y, g: g.id, j: 3 }, b = Q.b.find((q) => q[1] === g.id && !q[5]); if (b) D.at = b[0]; const a = priceOf(s, gid, D); if (!a.no) out.push({ k: 'hunt', D, p: a.p, label: `Délogez la bande ${whereIs(g.x, g.y).text} (${a.p} c)` }); }
  }
  return out;
}
const manOf = (s, gid) => { const C = mercAt(s).g[gid], L = crewOf(s, gid), near = (i) => { const n = getNpc(s, i, N), h = me(s); return Math.hypot(n.gridX - h.gridX, n.gridY - h.gridY); }; if (C.w || L.length <= (C.k ? MERC.low : 2)) return -1; return L.filter((i) => i !== C.cap && !walkOf(s, i) && near(i) < HERO_M.near).sort((a, b) => getNpc(s, b, N).level - getNpc(s, a, N).level)[0] ?? -1; };
const manFee = (s, i) => Math.round(HERO_M.man * HERO_M.rate * (1 + (getNpc(s, i, N).level | 0) / 20));

export function mercChoices(s, i, king) {
  const M = mercAt(s); if (!M || king) return []; const e = s.ext[i] || {}, C = companyOf(s, i), out = [];
  if (!C) { const r = npcRole(getNpc(s, i, N), e); return Object.keys(M.g).length && (e.job === 'mayor' || r === 'innkeeper' || r === 'guard' || e.unit !== undefined) ? [{ k: 'r_mc_find', fam: 'know', label: 'Où trouver des épées à louer ?' }] : []; }
  const gid = +e.grp, cap = captainOf(s, gid) === i, c = me(s).copper | 0, he = M.he && M.he[0] === gid ? M.he : null;
  if (he && cap) { if (he[2] > 0) out.push({ k: 'r_mc_pay', fam: 'now', label: `Ma solde (${he[2]} c)` }); out.push({ k: 'r_mc_quit', fam: 'us', label: 'Je quitte la compagnie.' }); }
  out.push({ k: 'r_mc_who', fam: 'know', label: he ? 'Comment va la compagnie ?' : 'Qui êtes-vous ?' }, { k: 'r_mc_job', fam: 'news', label: 'Pour qui travaillez-vous ?' }); if (!cap) return out;
  const m = manOf(s, gid); if (m >= 0) { const f = manFee(s, m); out.push({ k: 'r_mc_man', fam: 'deal', label: `Loue-moi une épée, ${HERO_M.man} jours (${f} c)`, off: c < f || mates.full(s) }); }
  for (const d of dealsOf(s, gid)) out.push({ k: 'r_mc_' + d.k, fam: 'deal', label: C.k ? `Laissez ${BY_FR[C.k.by[0]]}. ${d.label}` : d.label, off: c < d.p });
  if (!M.he) out.push({ k: 'r_mc_join', fam: 'us', label: 'Je veux m\'enrôler.' });
  return out;
}

const NO = { few: 'On n\'est plus assez.', far: 'C\'est trop loin.', owed: 'Ils nous doivent encore de l\'argent.', shame: 'On n\'y est plus les bienvenus.', just: 'On ne travaille pas pour ces gens-là.', odds: 'Ils sont trop nombreux pour nous.' };
export function mercChoose(s, i, k) {
  if (!k.startsWith('r_mc_')) return null; const M = mercAt(s), e = s.ext[i] || {}, act = k.slice(5); if (!M) return { text: 'Je ne sais pas.' }; if (act === 'find') return { text: find(s, i, M) };
  const C = companyOf(s, i), gid = +e.grp, r = C && recOf(s, gid); if (!C || !r) return { text: 'La compagnie n\'est plus.' }; const L = crewOf(s, gid), he = M.he && M.he[0] === gid ? M.he : null;
  if (act === 'who') return { text: `Tu parles ${bandName(C, 2)} : ${s1(L.length, 'épée')}${he ? ' et toi' : ''}, à qui paie. ${C.rp >= 60 ? 'On tient parole, et cela se sait.' : C.rp < 30 ? 'On dit du mal de nous. On dit aussi qu\'on gagne.' : 'Pas de seigneur, pas de bourg.'} ${C.un ? `Voilà ${s1(C.un, 'jour')} qu'on n'a pas touché de solde.` : r.c > L.length * 40 ? 'La bourse est pleine.' : 'La bourse pourrait être plus lourde.'}` };
  if (act === 'job') { const o = offersOf(s, gid).filter((q) => !C.k || q.D.id !== C.k.id)[0]; let t = jobLine(s, C); if (o && captainOf(s, gid) === i) t += ` ${o.D.by[0] === 'g' ? `Une bande m'offre ${o.bid} cuivres` : o.D.by[0] === 't' ? `On m'offre ${o.bid} cuivres ${placeName.at(o.D.at)}` : `${BY_FR[o.D.by[0]].replace(/^l/, 'L')} m'offre ${o.bid} cuivres`}.${o.ok ? '' : ` J'en veux ${o.ask}.`}`; else if (!C.k) { const D = demandsOf(s).map((q) => askOf(s, gid, q).no).find((q) => NO[q]); if (D) t += ' ' + NO[D]; } return { text: t }; }
  if (captainOf(s, gid) !== i) return { text: 'Vois ça avec le capitaine.' }; const c = me(s).copper | 0;
  if (act === 'man') {
    const m = manOf(s, gid), f = m >= 0 ? manFee(s, m) : 0; if (m < 0) return { text: 'Je n\'ai plus personne à te prêter.' }; if (mates.full(s)) return { text: 'Tu as déjà trop de monde avec toi.' }; if (c < f) return { text: 'Paie d\'abord.' };
    const x = s.ext[m], v = getNpc(s, m, N); give(s, -f); r.c += f; Object.assign(x, { follow: 1, hired: s.day, order: 'follow', mcTo: s.day + HERO_M.man }); setNpc(s, m, { faction: 0, bitFlags: v.bitFlags & ~FL.CIVIL, loyalty: Math.max(v.loyalty, 150) }); if (s.rt) s.rt[m] = null;
    s.events.push({ t: 'coin', idx: i, tick: s.tick }); return { text: `Marché conclu. Il est à toi ${s1(HERO_M.man, 'jour')}, pas un de plus. Ramène-le entier.`, close: true };
  }
  if (act === 'guard' || act === 'hunt') {
    const d = dealsOf(s, gid).find((q) => q.k === act); if (!d) return { text: C.k ? 'On a donné notre parole ailleurs.' : 'Plus maintenant.' }; if (c < d.p) return { text: `C'est ${d.p} cuivres, d'avance.` };
    give(s, -d.p); if (!sign(s, gid, d.D, d.p)) { give(s, d.p); return { text: 'Non. Garde ton argent.' }; } s.events.push({ t: 'coin', idx: i, tick: s.tick });
    return { text: act === 'guard' ? `Payé d'avance, on tient parole. On veille sur ${placeName(d.D.at)} pendant ${s1(d.D.j, 'jour')}.` : 'On part. Ce qu\'ils ont volé nous revient, c\'est l\'usage.', close: true };
  }
  if (act === 'join') return { text: join(s, i, M, C, gid, L, r) };
  if (act === 'pay' || act === 'quit') { if (!he) return { text: 'Tu n\'es pas des nôtres.' }; const due = he[2]; he[2] = 0; if (due) { give(s, due); s.events.push({ t: 'coin', idx: i, tick: s.tick }); } if (act === 'pay') return { text: due ? `${due} cuivres. Tu les as gagnés.` : 'Rien encore. Reste avec nous, elle viendra.' }; delete M.he; return { text: `${due ? `Voilà tes ${due} cuivres. ` : ''}Bonne route. Une bonne lame a toujours sa place ici.` }; }
  return null;
}

function join(s, i, M, C, gid, L, r) {
  if (M.he) return 'Une compagnie à la fois.'; const p = me(s), free = (p.level | 0) >= HERO_M.lvl; if (heroBand(s) >= 0) return 'Tu cours avec des brigands. Pas de ça chez nous.';
  if (opinionOf(s, i) <= -10) return 'Toi ? Non.'; if (L.length >= MERC.men) return 'On est au complet.'; if (C.un) return 'On ne paie déjà plus les nôtres. Reviens plus tard.';
  if (!free && (p.copper | 0) < HERO_M.fee) return `Tu n'as pas l'air de savoir te battre. Avance ${HERO_M.fee} cuivres pour ton équipement, ou reviens plus aguerri.`; if (!free) { give(s, -HERO_M.fee); r.c += HERO_M.fee; }
  M.he = [gid, s.day, 0, s.day]; return `Tu es des nôtres. ${MERC.wage + HERO_M.more} cuivres par jour de contrat, ${MERC.idle} au repos, ta part des primes. Reste avec nous : ${HERO_M.gone} jours sans te voir et je te raye.`;
}

function find(s, i, M) { // la plus proche sur cette île, marquée sur la carte
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, ld = landOf(x, y), e = s.ext[i], L = Object.values(M.g).filter((C) => landOf(C.x, C.y) === ld).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)), C = L[0], D = e.job === 'mayor' ? demandsOf(s).find((q) => q.t === 'guard' && q.at === e.town) : null;
  if (!C) return 'Il n\'y a plus une compagnie de ce côté de l\'eau.'; const [px, py] = C.w ? C.w.b : [C.x, C.y], q = (s.pins || []).find((p) => p.label === bandName(C, 3).slice(0, 24)); if (q) { q.x = px; q.y = py; } const ok = q || addMapPin(s, px, py, 4, bandName(C, 3)).ok; // en route : là où elle va
  return `${bandName(C, 3)} ${C.w ? `${vb(C, 'est', 'sont')} en route : tu ${vb(C, 'la', 'les')} trouveras` : vb(C, 'campe', 'campent')} ${whereIs(px, py).text}${ok ? ' (marqué sur ta carte)' : ''}. ${C.k ? `C'est ${BY_FR[C.k.by[0]]} qui ${vb(C, 'la', 'les')} paie.` : `${vb(C, 'Elle cherche', 'Ils cherchent')} de l'ouvrage.`}${D ? ` On en cherche justement : ${s1(D.n, 'homme')}, ${s1(D.mx, 'cuivre')} au plus.` : ''}`;
}

const beside = (s, gid) => { const h = me(s), x = h.gridX, y = h.gridY; return crewOf(s, gid).some((j) => { const n = getNpc(s, j, N); return Math.hypot(n.gridX - x, n.gridY - y) <= HERO_M.near; }); };
heroDay.part = (s, gid, men, n) => { const M = mercAt(s); if (!M.he || M.he[0] !== +gid || !beside(s, gid)) return 0; const c = Math.floor(men / (n + 1)); M.he[2] += c; return c; }; // sa part de prime (merc_work.purseOf)
// L'homme loué rentre à sa compagnie, là où elle campe maintenant ; si elle n'est plus, il raccroche.
function back(s, i, M) {
  const e = s.ext[i], C = M.g[e.grp]; delete e.mcTo; if (e.follow) { e.follow = 0; e.hired = 0; e.order = null; const n = getNpc(s, i, N); setNpc(s, i, { faction: 1, bitFlags: (n.bitFlags | FL.CIVIL) & ~FL.HOSTILE }); if (C) sign.tell(s, 'back', e.grp, { idx: i, n: 1 }); }
  if (!C) { discharge(s, i); return; } const b = campSpot.free(s, e.grp, i); Object.assign(e, { den: [C.x, C.y], hearth: [C.x, C.y], home: b, work: [C.x + 4, C.y] }); if (s.rt) s.rt[i] = null;
}
// Sorti de cellule : sa compagnie a levé le camp sans lui, ou n'est plus.
const stray = (s, e, M) => { if (e.job !== 'merc' || e.follow || e.jl !== undefined) return false; const C = M.g[e.grp]; return !C || (!C.w && !!e.den && (e.den[0] !== C.x || e.den[1] !== C.y)); };
export function heroDay(s) {
  const M = mercAt(s); let k = 0; if (!M || s.playerIdx < 0) return 0;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || (e.mcTo === undefined && !stray(s, e, M))) continue; if (!living(s, i) || i === s.playerIdx) delete e.mcTo; else if ((!e.follow || s.day >= e.mcTo) && !s.combat) { back(s, i, M); k++; } }
  if (k) groupsOf(s, true);
  const he = M.he, C = he && M.g[he[0]], r = C && recOf(s, he[0]); if (!he) return k; if (!C || !r) { delete M.he; return k; }
  if (beside(s, he[0])) { const w = C.k ? MERC.wage + HERO_M.more : MERC.idle; he[3] = s.day; if (r.c >= w) { r.c -= w; he[2] += w; } if (he[2] >= 8 && !((s.day - he[1]) % 3)) sign.tell(s, 'pay', he[0], { c: he[2] }); } else if (s.day - he[3] > HERO_M.gone) { sign.tell(s, 'struck', he[0]); r.c += he[2]; delete M.he; }
  return k + 1;
}
