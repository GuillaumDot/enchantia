// www/src/trial_me.js — Le héros jugé sur la place (pur, 0 DOM/Three/aléa). Arrêté, il peut demander à être jugé devant tous ; condamné à la corde par la
// loi, il l'est de toute façon : plus de potence sans procès. À l'heure, on le sort de sa cellule ; il se défend (pardon, raison, mensonge, défi, ceux qui
// le connaissent) et le même juge pèse les mêmes choses que pour un habitant (trial.weigh). Au pied de la potence il reste ses derniers mots : la
// grâce, la foule, ses bras. s.soc.jail.mt : l'affaire qui l'attend ; .out : il est sur la place ; .post : au pilori jusqu'au soir.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { soc, known, addRepute, reputeOf, placeName } from './repute.js';
import { jailPlayer, arrestMenu, arrestChoose, jailMenu, jailChoose, stepJustice } from './justice.js';
import { lordOf } from './laws.js';
import { opinionOf } from './npc_bonds.js';
import { remorseOf, soulOf, SOUL } from './soul.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { isWatch, FINE } from './law_npc.js';
import { SETTLEMENTS } from './settlement.js';
import { bookMoot, mootSpot, mtOf, personIs, personOfIdx, MOOT } from './moot.js';
import { seatOf } from './law_rope.js';
import { passSentence, CRIMES, SENTENCE } from './trial_end.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, HARD = /^(hot|grim|proud|bold)$/;
export const ME = Object.freeze({ wait: 25, ban: 12, crowd: 45, fight: 150, seen: 14 }); // minutes laissées pour répondre ; jours de bannissement ; estime ou colère qui soulève la foule ; force qu'il faut pour se dégager ; gardes alertés
const jailOf = (s) => (s.soc && s.soc.jail) || null, itemOf = (s, id) => mtOf(s).L.find((q) => q.i === id), hero = (s, it) => s.playerIdx >= 0 && personIs(s, it.a) === s.playerIdx;
const DEED_CRIME = [[/^slay_(civil|guard)|assault/, 'blood'], [/^theft|break_in/, 'theft'], [/brawl|disorder|scale|prowl/, 'brawl'], [/curfew/, 'curfew'], [/slay_stock/, 'stock'], [/sorcery/, 'magic'], [/sacrilege/, 'faith'], [/arson/, 'arson'], [/jailbreak/, 'escape'], [/extort/, 'extort']];
const crimeOf = (s, tn, lvl) => { const w = soc(s).wy, k = w && w[tn], q = k && DEED_CRIME.find((d) => d[0].test(k)); return CRIMES.indexOf(q ? q[1] : lvl >= 3 ? 'blood' : 'theft'); };
// Ce que chaque bourg lui reproche : le pire de son dossier (s.soc.wy[bourg] = l'acte), lu dans les nouvelles de la loi.
function crimeTap(s, evs) { for (const e of evs) { if (e.t !== 'crime_known' || e.anon || !(e.lvl > 0)) continue; const S = soc(s), w = S.wy || (S.wy = {}), L = S.law[e.town]; if (!w[e.town] || !L || L[0] <= e.lvl) w[e.town] = e.kind; } }

// Peut-on être jugé au bourg tn ? Une place, et quelqu'un pour juger.
export const canTry = (s, tn) => seatOf(s, tn, true) >= 0; // là où il a fauté, sinon au bourg voisin (law_rope.seatOf)
function ask(s, tn, lvl) { // en cellule jusqu'à demain, onze heures
  const t = seatOf(s, tn, true), why = crimeOf(s, tn, lvl); if (t < 0) return null; const q = jailPlayer(s, t, 2), j = jailOf(s); if (!j) return q; if (t !== tn) j.fr = tn;
  const it = bookMoot(s, { t, k: 'try', d: s.day + 1, m: MOOT.try, a: personOfIdx(s, s.playerIdx), c: why, l: Math.max(1, Math.min(4, lvl)) }); if (!it) { if (lvl >= 4) j.hang = 1; return q; }
  j.mt = it.i; j.until = it.d + 1; return { ...q, text: `La porte claque. Demain, à onze heures, on te jugera sur la place${t === tn ? '' : ' ' + placeName.of(t)}.` };
}
// Chaque minute, avant l'agenda : on vient le chercher ; une cellule vide, et l'affaire tombe.
export function stepMe(s) {
  const M = s.w && s.w.mt; if (!M || s.playerIdx < 0) return; const j = jailOf(s); if (j && j.post && (s.minute >= SENTENCE.post || s.day >= j.until)) { jailChoose(s, 'eve'); bookMoot.tell(s, { i: 0, k: 'post', t: j.tn }, 'untied', { idx: s.playerIdx }); return; } // le soir venu, on le détache
  for (const it of M.L.slice()) {
    if (!it.a || (it.k !== 'try' && it.k !== 'rope') || !hero(s, it)) continue; if (!j) { bookMoot.drop(s, it); continue; } const dt = bookMoot.clock(s) - bookMoot.due(it); if (dt < 0 || j.out) continue;
    const m = mootSpot(it), c = m.big ? m.at(it.k === 'rope' ? -1 : 1, 0) : m.at(2, 0); j.out = 1; setNpc(s, s.playerIdx, { gridX: c[0], gridY: c[1], bitFlags: getNpc(s, s.playerIdx, P).bitFlags & ~FL.ASLEEP }); bookMoot.tell(s, it, 'brought', { idx: s.playerIdx });
  }
}
const cell = (s, days, o = {}) => { // retour en cellule
  const j = jailOf(s), n = getNpc(s, s.playerIdx, P); if (!j) return; const st = j.st, c = n.copper, q = jailPlayer(s, j.tn, days), k = jailOf(s); if (k) { Object.assign(k.st, st); Object.assign(k, o); } setNpc(s, s.playerIdx, { copper: c }); return q;
};
// La peine du héros : dite maintenant, appliquée quand l'assemblée se sépare (after).
passSentence.hero = (s, it, v) => {
  it.hv = v.pen; const n = getNpc(s, s.playerIdx, P), c = Math.min(n.copper | 0, FINE[CRIMES[it.c]] || SENTENCE.fine), T = (t, tone) => { bookMoot.tell(s, it, 'judged', { idx: s.playerIdx, pen: v.pen, law: CRIMES[it.c] }); return { say: t, tone, to: s.playerIdx, k: 'verdict' }; };
  if (v.pen === 'free') return T(it.ad ? 'Va. Rendez-lui ses affaires. Et que je ne te revoie pas ici.' : 'Rien ne tient debout dans cette histoire. Rendez-lui ses affaires.', 'cheer'); if (v.pen === 'fine') { setNpc(s, s.playerIdx, { copper: (n.copper | 0) - c }); return T(c ? `Tu paieras. ${c} cuivres, et on n'en parle plus.` : 'Ta bourse a déjà payé. File.', ''); }
  if (v.pen === 'post') return T('Au pilori, jusqu\'au soir. Que chacun voie ta tête.', 'boo'); if (v.pen === 'jail') return T(`${SENTENCE.days[it.l] || 3} jours de geôle.`, 'nod');
  if (v.pen === 'exile') return T(`Quitte ${placeName(it.t)}. Si on te revoit avant longtemps, ce sera la corde.`, 'gasp'); return T(`Tu seras ${personOf(s, s.playerIdx).sex === 1 ? 'pendue' : 'pendu'} demain, à huit heures.`, 'gasp');
};
function after(s, it) {
  const j = jailOf(s); if (!j) return; delete j.out; delete j.mt; if (soc(s).wy) delete soc(s).wy[it.t]; const pen = it.hv || (it.l >= 4 ? 'rope' : 'jail'), m = mootSpot(it);
  if (pen === 'post' && m.post) { setNpc(s, s.playerIdx, { gridX: m.post[0], gridY: m.post[1] }); j.out = 1; j.post = 1; bookMoot.tell(s, it, 'brought', { idx: s.playerIdx, post: 1 }); j.until = s.day + 1; addRepute(s, it.t, -3, 1); return; }
  if (pen === 'jail' || pen === 'post') { cell(s, SENTENCE.days[it.l] || 3); return; }
  if (pen === 'rope') { cell(s, 3); const k = jailOf(s), r = bookMoot(s, { t: it.t, k: 'rope', d: s.day + 1, m: MOOT.rope, a: it.a, c: it.c, l: it.l }); if (k) { if (r) k.mt = r.i; else k.hang = 1; } return; }
  jailChoose.leave(s, 'free'); const c = stepJustice.freeNear(s, ...m.at(1, 3)); setNpc(s, s.playerIdx, { gridX: c[0], gridY: c[1] });
  if (pen === 'exile') { const T = SETTLEMENTS[it.t], g = stepJustice.freeNear(s, Math.round(T.x), Math.round(T.y + T.r + 12)); soc(s).law[it.t] = [0, 0, s.day, s.day + ME.ban]; setNpc(s, s.playerIdx, { gridX: g[0], gridY: g[1] }); s.events.push({ t: 'expelled', town: it.t, tick: s.tick }); }
}

// --- ce qu'il répond ---
const known2 = (s, it) => { let k = 0; for (const [i, q] of bookMoot.tr(s).G) if (q.id === it.i && q.role === 'crowd' && opinionOf(s, i) >= 20) k++; return k; };
export function pleaMenu(s, it) {
  const n = getNpc(s, s.playerIdx, P), key = CRIMES[it.c];
  if (it.k === 'rope') return [{ k: 'mercy', label: 'Demander grâce' }, { k: 'crowd', label: 'Parler à la foule' }, { k: 'fight', label: 'Te débattre' }, { k: 'last', label: 'Ne rien dire' }];
  return [{ k: 'sorry', label: 'Demander pardon' }, { k: 'why', label: key === 'blood' ? 'C\'était lui ou moi.' : (n.hunger | 0) > 120 || (n.copper | 0) < 5 ? 'J\'avais faim.' : 'Dire pourquoi' }, { k: 'deny', label: 'Ce n\'était pas moi.' }, { k: 'mates', label: 'Demandez à ceux qui me connaissent.' }, { k: 'defy', label: 'Faites donc. Je n\'ai pas peur de vous.' }];
}
pleaMenu.text = (s, it) => (it.k === 'rope' ? 'La corde est là. Tout le bourg te regarde. Il te reste tes mots, et tes bras.' : 'Tout le bourg te regarde. Le juge attend.');
export function pleaChoose(s, id, k) {
  const it = typeof id === 'object' ? id : itemOf(s, id), h = s.playerIdx; if (!it || it.sp || h < 0) return ''; it.sp = 1; delete it.ho; if (k === 'sorry' || k === 'why') it.ad = 1; const J = lordOf(s, it.t).idx, tp = J >= 0 ? traitsOf(s, J).temper.k : '', n = getNpc(s, h, P), e = reputeOf(s, it.t).e, lean = (v) => { it.h = (it.h | 0) + v; }, r = (hash2D(it.i, h, s.seed ^ 0x3e) >>> 0) % 100;
  const say = (t, tone = '') => bookMoot.tell(s, it, 'voice', { idx: h, line: t, tone });
  if (it.k === 'rope') {
    if (k === 'mercy') { lean(-Math.round(8 + Math.max(0, e) / 4)); say('Je vous demande la vie. C\'est tout ce qui me reste.', 'hush'); return 'Le juge ne répond pas tout de suite.'; }
    if (k === 'crowd') { const u = s.w.rk && s.w.rk.ur && s.w.rk.ur[it.t], hot = u ? u[0] : 0; say('Demain, ce sera l\'un de vous !', 'gasp'); if (Math.max(e, hot, reputeOf(s, it.t).c) >= ME.crowd) { flee(s, it, 'crowd'); return 'Un cri, puis dix. La foule bouscule les gardes, quelqu\'un tranche tes liens. Cours !'; } return 'Personne ne bouge. Quelques-uns baissent les yeux.'; }
    if (k === 'fight') { if ((n.bodyFitness | 0) + n.level * 12 + (r >> 1) >= ME.fight) { flee(s, it, 'arms'); setNpc(s, h, { hp: Math.max(1, n.hp - 15) }); return 'Un coup d\'épaule, un coup de tête. Tu es libre, et tout le monde crie. Cours !'; } setNpc(s, h, { hp: Math.max(1, n.hp - 10) }); return 'Ils sont trois à te tenir. Tu n\'as fait que les énerver.'; }
    say(e >= 30 ? 'Prenez soin les uns des autres.' : '…', 'hush'); return 'Le vent fait grincer le bois.';
  }
  if (k === 'sorry') { const real = remorseOf(s, h) > 0 || soulOf(s, h) >= SOUL.good; lean(real ? -14 : soulOf(s, h) <= SOUL.cruel ? 0 : -6); say('Je demande pardon. À tout le monde.', real ? 'hush' : ''); return real ? 'Ta voix se brise. On te croit.' : 'Les mots sortent. Le juge t\'observe longtemps.'; }
  if (k === 'why') { const hungry = (n.hunger | 0) > 120 || (n.copper | 0) < 5; lean(CRIMES[it.c] === 'blood' ? -9 : hungry ? -12 : -4); say(CRIMES[it.c] === 'blood' ? 'C\'était lui ou moi.' : hungry ? 'J\'avais faim.' : 'J\'avais mes raisons.'); return 'Un murmure passe dans la foule.'; }
  if (k === 'deny') { const ok = r < 40 + e / 2 - (/^(wary|sly)$/.test(tp) ? 20 : 0); lean(ok ? -16 : 12); say('Ce n\'était pas moi.', ok ? 'gasp' : 'boo'); return ok ? 'Le doute s\'installe. Le juge hésite.' : 'Des rires. On t\'a vu, et ils sont plusieurs à le dire.'; }
  if (k === 'mates') { const c = known2(s, it); lean(c ? -Math.min(21, c * 4) : 5); say('Demandez à ceux qui me connaissent.', c ? 'cheer' : ''); return c > 1 ? `${c} voix s'élèvent pour toi.` : c ? 'Une voix, une seule, s\'élève pour toi.' : 'Tu cherches un visage ami. Il n\'y en a pas.'; }
  lean(HARD.test(tp) && reputeOf(s, it.t).c >= 30 ? -8 : 9); addRepute(s, it.t, -1, 3); say('Faites donc. Je n\'ai pas peur de vous.', 'gasp'); return 'Le silence se fait. On se souviendra de toi.';
}
function flee(s, it, how) { // la foule, ou ses bras : plus de chaînes, plus d'affaires, et la garde au train
  const S = soc(s), p = getNpc(s, s.playerIdx, P); S.jail = null; it.off = 1; setNpc(s, s.playerIdx, { bitFlags: p.bitFlags & ~FL.PRISON }); known(s, 'jailbreak', it.t); if (how === 'crowd') addRepute(s, it.t, 4, 6); bookMoot.tell(s, it, 'fled', { idx: s.playerIdx, how });
  let k = 0; for (let i = 0; i < s.npcCount && k < 3; i++) { const e = s.ext[i]; if (!e || e.town !== it.t || i === s.playerIdx) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP)) === FL.ALIVE && Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) <= ME.seen && isWatch(s, i, n)) { stepJustice.chase(s, i); k++; } }
}
function toDue(s) { const j = jailOf(s), it = j && j.mt !== undefined && itemOf(s, j.mt); return it ? Math.max(0, bookMoot.due(it) - bookMoot.clock(s) - 2) : 0; }

// Branche le procès du héros sur l'arrestation et la geôle (une fois).
export function installTrialMe(s) {
  if (!(s.taps || (s.taps = [])).includes(crimeTap)) s.taps.push(crimeTap);
  arrestMenu.trial = canTry; arrestChoose.trial = ask; jailMenu.due = toDue;
  const T = bookMoot.kind.try, E = T.end; if (!E.me) { T.end = (s, it) => (hero(s, it) ? after(s, it) : E(s, it)); T.end.me = 1; const M = T.miss; T.miss = (s, it) => (hero(s, it) ? after(s, it) : M(s, it)); }
  const R = bookMoot.kind.rope; R.end ??= (s, it) => { if (hero(s, it)) after(s, it); };
  R.turn = T.turn = (s, it) => { if (!hero(s, it) || it.sp) return null; it.ho = ME.wait; bookMoot.tell(s, it, 'myturn', { idx: s.playerIdx }); return { say: '' }; };
}
