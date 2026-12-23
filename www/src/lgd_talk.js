// www/src/lgd_talk.js — Ce qu'on dit des bêtes légendaires (pur, 0 DOM/Three/aléa). Rien ne se sait sans quelqu'un pour le voir : un
// chasseur ou un berger tombe sur un signe frais (stepLgdTalk), une ferme compte ses bêtes, un homme ne rentre pas, une troupe revient avec
// une dépouille (talkTap). La nouvelle voyage ensuite avec les gens, comme les autres (tidings.js), et dit le lieu du SIGNE, jamais le gîte.
// Nouvelle 'lgd' : a = [rang de l'espèce dans LGD_KINDS, ce qui s'est passé (SAID), qui, combien de morts]. Le bourg qui a perdu des bêtes
// ou des gens, et qui le sait, met la tête à prix (lgdNeeds). Un chasseur vend le dernier signe qu'il a lu (lgdChoices).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { personOf } from './npc_names.js';
import { npcRole } from './npc_look.js';
import { feelOf } from './memo.js';
import { newsAt, placeNear, heroHears, tidByKey } from './tidings.js';
import { bornAt } from './tid_born.js';
import { faunaNeeds } from './fauna_need.js';
import { LEGENDS, LGD_KINDS, lgdDe, lgdCap } from './lgd_data.js';
import { legendsOf, SIGN } from './lgd_life.js';
import { openTrail, trailOver, signState } from './lgd_trail.js';

const N = {}, P = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
export const SAID = Object.freeze({ trace: 0, raid: 1, man: 2, slain: 3, back: 4, gone: 5 });
// find : un signe se trouve à find cases d'un bourg, odds % par jour · fee : le renseignement d'un chasseur · rw : prime [de base, par bête, par homme, plafond]
export const LTALK = Object.freeze({ find: 95, odds: 45, fee: 12, know: 90, rw: [60, 25, 40, 300], old: 9 });
const FINDER = ['hunter', 'farmer', 'peasant', 'watch'], GIVER = ['mayor', 'hunter', 'farmer', 'watch', 'peasant'];
const ki = (k) => LGD_KINDS.indexOf(k), near = (x, y, r = 1e9) => { let b = null, bd = r; for (const t of TOWNS) { const d = Math.hypot(t.x - x, t.y - y) - t.r; if (d < bd) { bd = d; b = t; } } return b; };
const by = (T) => (T.name.startsWith('Les ') ? 'des ' + T.name.slice(4) : (/^[AEIOUÉ]/.test(T.name) ? 'd\'' : 'de ') + T.name);
const tell = (s, k, what, x, y, o) => bornAt(s, 'lgd', x, y, { lv: 1, u: `lg:${k}:${what}:${s.day / 3 | 0}`, ...o });

// Chaque nuit : quelqu'un du pays est tombé sur le signe le plus frais de chaque bête. -> nouvelles nées
export function stepLgdTalk(s) {
  let c = 0;
  for (const q of legendsOf(s)) {
    const r = q.g[q.g.length - 1]; if (!r || s.day * 24 - r[2] > 48 || (hash2D(q.i, s.day, s.seed ^ 0x7e11) >>> 0) % 100 >= LTALK.odds) continue;
    const T = near(r[0], r[1], LTALK.find), who = T ? faunaNeeds.giver(s, T.id, FINDER) : -1; if (who < 0 || tidByKey(s, `lg:${q.k}:0:${s.day / 3 | 0}`)) continue;
    tell(s, q.k, SAID.trace, r[0], r[1], { at: T.id, a: [ki(q.k), SAID.trace, who] }); c++;
  }
  return c;
}

// Écoute du cœur (s.taps) : rapine, homme tué, mort de la bête. -> nouvelles nées
export function talkTap(s, ev) {
  let c = 0;
  for (const e of ev) {
    if (e.t !== 'lgd' || !s.w || !s.w.nv) continue;
    if (e.k === 'sign' && (e.code === SIGN.raid || e.code === SIGN.man)) {
      const T = near(e.x, e.y, LTALK.find); if (!T) continue; const m = e.code === SIGN.man;
      tell(s, e.sp, m ? SAID.man : SAID.raid, e.x, e.y, { at: m ? -1 : T.id, a: [ki(e.sp), m ? SAID.man : SAID.raid, -1], lv: m ? 2 : 1 }); c++;
    } else if (e.k === 'slain' && e.by >= 0 && e.how !== 'tame') { // qui l'a tuée le raconte, là où il va
      bornAt(s, 'lgd', e.x, e.y, { lv: 2, u: `lg:${e.sp}:x:${s.day}`, a: [ki(e.sp), SAID.slain, e.by], carry: e.by === s.playerIdx ? [] : [e.by, ...(talkTap.party ? talkTap.party(s, e.by) : [])] }); c++;
    }
    else if (e.k === 'gone') { const T = near(e.x, e.y); tell(s, e.sp, SAID.gone, e.x, e.y, { at: T.id, a: [ki(e.sp), SAID.gone, -1] }); c++; } // morte seule : on finit par remarquer qu'on ne la voit plus
  }
  return c;
}
talkTap.party = null; // f(s, i) -> ceux qui étaient avec i (lgd_hunt.js)

// Ce qu'on en dit (tid_say.factLine.more).
export function lgdLine(s, t, place = -1) {
  if (t.k !== 'lgd') return ''; const k = LGD_KINDS[t.a[0]], L = LEGENDS[k]; if (!L) return '';
  const T = near(t.x, t.y), w = t.at >= 0 && t.at === place ? 'par ici' : T ? 'du côté ' + by(T) : 'dans le pays', who = t.a[2] >= 0 ? personOf(s, t.a[2]).first : '';
  switch (t.a[1]) {
    case SAID.trace: return `${who || 'Quelqu\'un'} a vu les traces ${lgdDe(k)} ${w} : ${L.look}.`;
    case SAID.raid: return `${lgdCap(k)} a pris une bête ${w}. On parle d'${L.look}.`;
    case SAID.man: return `${lgdCap(k)} a tué quelqu'un ${w}. On parle d'${L.look}.`;
    case SAID.slain: return `${who || 'Quelqu\'un'} a abattu ${L.fr} ${w}. On n'y croyait plus.`;
    case SAID.back: return `${who || 'Une troupe'} et les siens ont traqué ${L.fr} ${w}. ${t.a[3] > 0 ? (t.a[3] > 1 ? `${t.a[3]} ne sont pas revenus.` : 'L\'un d\'eux n\'est pas revenu.') : 'Ils sont rentrés les mains vides.'}`;
    default: return `On ne voit plus ${L.fr} ${w}.`;
  }
}

// Le héros apprend une nouvelle (tidings.heroHears.more) : la traque s'ouvre là où le signe a été vu, ou se ferme.
export function heardLgd(s, t, place = -1) {
  if (t.k !== 'lgd') return false; const k = LGD_KINDS[t.a[0]]; if (t.a[1] === SAID.slain || t.a[1] === SAID.gone) return trailOver(s, k) > 0;
  const q = legendsOf(s).find((r) => r.k === k) || (s.w.lgd ? s.w.lgd.K.find((r) => r.k === k && r.z && r.d >= t.d) : null);
  return q ? openTrail(s, q, t.x, t.y, place >= 0 && place === t.at ? 1 : 0, t.d) : false;
}

// La bête dont on parle au lieu p : la nouvelle la plus fraîche, encore bonne à suivre.
function talkedOf(s, p) {
  for (const { t } of newsAt(s, p, 1)) { if (t.k !== 'lgd' || t.a[1] > SAID.man || s.day - t.d > LTALK.old) continue; const q = legendsOf(s).find((r) => r.k === LGD_KINDS[t.a[0]]); if (q) return { t, q }; }
  return null;
}
const tracker = (s, i) => /^(hunter|scout)$/.test(npcRole(getNpc(s, i, N), s.ext[i])), price = (s, i) => (feelOf(s, i, s.playerIdx) >= 25 || ((s.ext[i] || {}).op | 0) >= 40 ? 0 : LTALK.fee);
// Un chasseur lit les signes de son pays : le plus frais qui soit encore du bon gîte.
const freshOf = (s, q, n) => q.g.slice().reverse().find((r) => signState(s, q, r) === 'warm' && Math.hypot(r[0] - n.gridX, r[1] - n.gridY) <= LTALK.know + 40);

// Dialogue (interact_memo.memoChoices.more) : demander ce qu'on sait, ou payer un chasseur pour mieux.
export function lgdChoices(s, i) {
  if (!s.w || !s.w.lgd || !s.w.nv) return []; const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, a = talkedOf(s, placeNear(x, y)); if (!a) return [];
  const z = a.q.z, step = z ? z[2] : -1, D = lgdDe(a.q.k);
  if (tracker(s, i) && step < 2) { const c = price(s, i); return [{ k: 'lgd:track', label: `Tu saurais retrouver la trace ${D} ?${c ? ` (${c} c)` : ''}`, off: getNpc(s, s.playerIdx, P).copper < c }]; }
  return step < 0 ? [{ k: 'lgd:ask', label: `Qu'est-ce qu'on raconte ${D} ?`, low: 1 }] : [];
}
export function lgdChoose(s, i, k) {
  if (k !== 'lgd:ask' && k !== 'lgd:track') return null; const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, p = placeNear(x, y), a = talkedOf(s, p); if (!a) return { text: 'Plus personne n\'en parle.' };
  heroHears(s, a.t.i, 'walker', p); const fact = lgdLine(s, a.t, p);
  if (k === 'lgd:ask') { openTrail(s, a.q, a.t.x, a.t.y, 0, a.t.d); return { text: `${fact} Je te montre où sur ta carte.` }; }
  const c = price(s, i), me = getNpc(s, s.playerIdx, P); if (me.copper < c) return { text: 'Pas de cuivre, pas de piste.' };
  const r = freshOf(s, a.q, { gridX: x, gridY: y }); if (!r) return { text: `${fact} Mais je n'ai rien vu de frais. Garde ton argent.` };
  if (c) { setNpc(s, s.playerIdx, { copper: me.copper - c }); setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) + c }); }
  openTrail(s, a.q, r[0], r[1], 2); const h = s.day * 24 + (s.minute / 60 | 0) - r[2];
  return { text: `${LEGENDS[a.q.k].trace}, ${h < 24 ? 'pas plus tard qu\'aujourd\'hui' : h < 48 ? 'hier' : `il y a ${Math.round(h / 24)} jours`}. Je te marque l'endroit. N'y va pas seul.` };
}

// Primes (world_quests.registerNeedSource) : le bourg lésé, et qui le sait, paie la tête. L'avis mène au dernier signe connu, pas au gîte.
export function lgdNeeds(s) {
  const out = []; if (!s.w || !s.w.nv) return out;
  for (const q of legendsOf(s)) {
    if (!(q.b + q.n > 0)) continue; let T = null, t = null;
    for (const V of TOWNS) { const o = newsAt(s, V.id, 1).find((v) => v.t.k === 'lgd' && LGD_KINDS[v.t.a[0]] === q.k && v.t.a[1] <= SAID.man && v.t.d >= q.d); if (o && Math.hypot(V.x - o.t.x, V.y - o.t.y) <= LTALK.know + V.r && (!t || o.t.d > t.d)) { T = V; t = o.t; } }
    const giver = T ? faunaNeeds.giver(s, T.id, GIVER) : -1; if (giver < 0) continue;
    const [b, c, d, m] = LTALK.rw, rw = Math.min(m, b + c * q.b + d * q.n), harm = [q.n ? `${q.n} mort${q.n > 1 ? 's' : ''}` : '', q.b ? `${q.b} bête${q.b > 1 ? 's' : ''} prise${q.b > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');
    out.push({ id: `lgd:${T.id}:${q.k}`, k: 'lgd', town: T.id, giver, kind: 'stalk', key: q.k, n: 1, tg: q.i, x: t.x, y: t.y, rw, pay: 'town', ti: `Traque : ${LEGENDS[q.k].fr}`,
      say: `${lgdCap(q.k)} : ${LEGENDS[q.k].look}. ${harm}. Personne ne sait où ${LEGENDS[q.k].f ? 'elle' : 'il'} gîte. Le bourg paie ${rw} cuivres pour sa tête : commence par les dernières traces, puis lis les signes.` });
  }
  return out;
}
export const bountyOf = (s, q) => lgdNeeds(s).find((d) => d.tg === q.i) || null;
