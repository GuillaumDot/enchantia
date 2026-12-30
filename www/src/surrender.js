// www/src/surrender.js — Se rendre : qui accepte, qui refuse, qui laisse filer pour mieux chasser (pur, 0 DOM/Three/aléa). Même règle quand
// le héros cède, quand un PNJ cède au héros et quand un PNJ cède à un autre. Chaque vainqueur tranche selon ce qu'il est (tempérament, âme),
// ce qu'il a à y gagner (la bourse, s'il vit de la route), ce qu'il risque (moins sûr de lui, la trêve l'arrange), son devoir (la garde
// arrête, elle n'égorge pas) et ce qu'il y a entre eux (affection, rancune). Jamais : l'ennemi juré, le contrat, le sang des siens, la
// parole déjà trahie, la bête affamée. Dans une bande, le chef donne le ton ; le doux qui n'est pas d'accord se retire de la mêlée.
// Refus : cb.nq['vainqueur>vaincu'] ; le refusé garde ses PA (se battre ou fuir), le vainqueur le vise encore même rendu (relations.
// stillFighting.spared) et le poursuit après le combat (pursuit.js). Événements : yield { no }, nomercy { idx, d, why, line }, talk accept.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { soulOf } from './soul.js';
import { judge, JUDGE } from './judge.js';
import { opinionOf } from './npc_bonds.js';
import { foes, inParty, sideOf, isFeud, stillFighting, REL, SIDE } from './relations.js';
import { yieldTo } from './restraint.js';
import { hunt, PURSUE } from './pursuit.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, B = {}, E0 = Object.freeze({});
// notes : au-dessus de spare il accepte, entre grim et spare il laisse filer et traque (le sanguin et le sinistre refusent) ; part de l'âme ;
// devoir ; bourse qui tente ; part de la peur de perdre ; sang versé ; parole trahie ; déjà couru ; hasard ± ; blessure qui fait changer d'avis
export const MERCY = Object.freeze({ spare: 50, grim: 30, soul: 0.4, duty: 30, coins: 12, purse: 12, fear: 40, blood: 20, liar: 45, ran: 25, roll: 24, hurt: 0.5 });
const TEMPER = { gentle: 20, pious: 20, greedy: 16, loyal: 10, sly: 10, jovial: 8, dreamy: 5, curious: 5, proud: 5, thrifty: 5, bold: -5, grim: -20, hot: -20 };
const SOFT = { gentle: 1, pious: 1, loyal: 1 }, CRUEL = { hot: 1, grim: 1 }, KEEN = { greedy: 1, sly: 1, thrifty: 1 };
const LINES = Object.freeze({
  take: ['Sage décision. Ta bourse, maintenant.', 'La moitié, et je ne t\'ai jamais vu.', 'Tu vois, quand tu veux.'],
  spare: ['Voilà qui est raisonnable.', 'Relève-toi. C\'est fini.', 'Va. Et ne recommence pas.'], duty: ['Bas les armes, et tiens-toi tranquille.', 'Sage. Le bourg s\'en souviendra.'],
  hunt: ['Cours. Je te laisse un peu d\'avance.', 'Pose tout, et cours. Vite.', 'Sauve-toi donc. J\'aime la chasse.'],
  refuse: ['Pas de quartier !', 'Trop tard pour ça.', 'Relève-toi, et meurs debout.', 'Garde ta pitié pour les dieux.'],
  sworn: ['Toi ? Jamais. Défends-toi !', 'J\'ai trop attendu ce jour.'], contract: ['On m\'a payé pour ta tête, pas pour tes larmes.'], blood: ['Pour les miens !', 'Eux aussi t\'ont supplié.'],
  liar: ['Tu as déjà juré une fois. Menteur !', 'Ta parole ne vaut rien.'], ran: ['Je t\'ai assez fait courir.', 'Cette fois, tu ne t\'enfuis pas.'], chase: ['Reviens ici !', 'Je t\'ai assez laissé d\'avance !', 'Tu ne m\'échapperas pas !']
});
const PERSONAL = { beast: 1, contract: 1, sworn: 1, blood: 1, liar: 1 };
const xt = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const up = (n) => (n.bitFlags & FL.ALIVE) !== 0;
export const mercyLine = (k, h) => { const L = LINES[k]; return L ? L[(h >>> 0) % L.length] : ''; };

// Le verdict de by devant who qui baisse les armes : { r: 'take' | 'spare' | 'hunt' | 'refuse', why, line, v (sa note) }.
export function mercyOf(s, by, who) {
  const n = getNpc(s, by, N), e = s.ext[by] || E0, hero = who === s.playerIdx, h = hash2D(by * 31 + who, s.day | 0, s.seed | 0) >>> 0;
  const say = (r, why, v = 0) => ({ r, why, v, line: why === 'beast' ? '' : mercyLine(LINES[why] ? why : r, h >>> 7) });
  if (n.bitFlags & FL.BEAST) return say(judge(s, by, who).want >= JUDGE.hot ? 'refuse' : 'spare', 'beast');
  const tk = traitsOf(s, by).temper.k, soft = SOFT[tk], q = getNpc(s, who, O), age = q.ageLife & 7, coins = q.copper | 0, out = sideOf(s, by, n) === SIDE.OUTLAW, town = sideOf(s, by, n) === SIDE.TOWN;
  if (e.asn && e.go) return say('refuse', 'contract'); // l'assassin en mission
  if (hero && e.nm && e.nm[0] < 0 && e.nm[1] >= 1) return say(soft || (!CRUEL[tk] && e.nm[1] < 2) ? 'hunt' : 'refuse', 'sworn'); // ennemi juré (nemesis.js)
  if (mercyOf.blood && mercyOf.blood(s, by, who)) return say(soft ? 'hunt' : 'refuse', 'blood'); // il a tué l'un des siens (scars.js)
  const J = judge(s, by, who), ran = hunt.count(s, by, who), lied = s.prl && s.prl[who] >= (s.day | 0) - 1;
  let v = 50 + (TEMPER[tk] | 0) + soulOf(s, by) * MERCY.soul + (h % (2 * MERCY.roll + 1)) - MERCY.roll + (town ? MERCY.duty : 0);
  if (out && coins >= MERCY.coins) v += MERCY.purse * (KEEN[tk] ? 2 : 1);
  if (hero) v += Math.max(-20, Math.min(20, opinionOf(s, by) / 3));
  v += Math.max(0, Math.min(1, 1 - J.grit)) * MERCY.fear - (1 - n.hp / Math.max(1, n.maxHp)) * MERCY.blood - (lied ? MERCY.liar : 0) - (ran ? MERCY.ran : 0) - (mercyOf.toll ? mercyOf.toll(s, by, who) : 0);
  if (age < 2) v = Math.max(v, 60); // on ne tue pas un enfant à genoux
  if (v >= MERCY.spare) return say(out && coins >= 2 ? 'take' : 'spare', town ? 'duty' : '', v);
  return say(CRUEL[tk] || v < MERCY.grim || ran ? 'refuse' : 'hunt', lied ? 'liar' : ran ? 'ran' : '', v);
}
mercyOf.toll = null; // f(s, by, who) -> ce que pèsent les blessés et les morts que who a faits dans ce combat, parmi les siens (blood_toll.js)
mercyOf.blood = null; // f(s, by, who) -> vrai si who a tué l'un des siens (life_tick : scars.js)

// En combat, le verdict tient tant que rien ne change : une blessure sérieuse le fait revenir dessus. Le chef de la bande donne le ton.
function ruling(s, cb, by, who) {
  const M = cb.mq || (cb.mq = {}), k = by + '>' + who, n = getNpc(s, by, B), w = n.hp < n.maxHp * MERCY.hurt ? 1 : 0;
  return M[k] && M[k].w === w ? M[k] : (M[k] = Object.assign(mercyOf(s, by, who), { w }));
}
function headOf(s, cb, by) {
  const e = s.ext[by]; if (!e || e.grp === undefined) return by; let b = by, bl = -1;
  for (let k = 0; k < cb.n; k++) { const j = cb.slots[k], g = s.ext[j], n = getNpc(s, j, B); if (!g || g.grp !== e.grp || !up(n) || stillFighting.quit(cb, j)) continue; if (j === e.lead) return j; if (n.level > bl) { bl = n.level; b = j; } }
  return b;
}
function decide(s, cb, by, who) {
  const a = ruling(s, cb, by, who); if (PERSONAL[a.why]) return a; const h = headOf(s, cb, by); if (h === by) return a;
  const b = ruling(s, cb, h, who); return b.r === 'refuse' && a.r !== 'refuse' && SOFT[traitsOf(s, by).temper.k] ? { r: 'spare', why: 'soft', line: mercyLine('spare', by) } : { r: b.r, why: 'band', line: '' };
}
// Ceux à qui who se rend (hors du groupe du héros, qui décide lui-même) : [[être, verdict]].
function court(s, cb, who) {
  const V = [];
  for (let k = 0; k < cb.n; k++) { const j = cb.slots[k]; if (j !== who && !inParty(s, j) && up(getNpc(s, j, B)) && foes(s, who, j) && !stillFighting.quit(cb, j)) V.push(j); }
  return V.map((j) => [j, decide(s, cb, j, who)]);
}

// Le héros peut-il (encore) céder ? '' oui ; 'deaf' : rien que des bêtes affamées ; 'nomercy' : on le lui a refusé, et rien n'a changé depuis.
export function canPlead(s, who) {
  const cb = s.combat; if (!cb || (cb.out && cb.out.has(who))) return 'deaf'; const V = court(s, cb, who), no = V.filter((x) => x[1].r === 'refuse');
  if (V.length && no.length === V.length && no.every((x) => x[1].why === 'beast')) return 'deaf';
  return cb.nq && no.some((x) => cb.nq[x[0] + '>' + who]) ? 'nomercy' : '';
}

// by accepte : il se calme pour de bon, lui et ceux de sa bande restés hors de la mêlée ; la rancune du bourg s'éteint (la prime reste).
function standDown(s, by, who, lead = 0) {
  const n = getNpc(s, by, B), g = s.ext[by] && s.ext[by].grp, man = !(n.bitFlags & FL.BEAST), hero = who === s.playerIdx, cb = s.combat;
  for (let i = 0; i < s.npcCount; i++) {
    if (i !== by && (g === undefined || !s.ext[i] || s.ext[i].grp !== g || (cb && cb.slots.subarray(0, cb.n).includes(i)))) continue;
    const e = xt(s, i); e.calm = Math.max(e.calm | 0, s.tick + (i === by && lead ? lead : REL.routT)); e.prov = 0; if (!lead || i !== by) hunt.off(s, i);
    if (hero && i === by && isFeud(s, i) && !lead) { delete e.feud; delete e.hunt; }
    if (hero && man && !lead) { const H = s.hl || (s.hl = { b: {}, dn: {}, hh: {} }); (H.hh || (H.hh = {}))[i] = s.day; } // réglé pour aujourd'hui : il ne le hèle plus (hail_hero.js)
  }
}
function purse(s, by, who) { // un brigand prend la moitié de la bourse de celui qui cède
  const q = getNpc(s, who, B), c = Math.floor((q.copper | 0) / 2); if (c <= 0) return 0;
  setNpc(s, who, { copper: (q.copper | 0) - c }); setNpc(s, by, { copper: (getNpc(s, by, B).copper | 0) + c }); s.events.push({ t: 'robbed', idx: who, by, c, how: 'yield', tick: s.tick }); return c;
}
const accept = (s, by, who, v) => s.events.push({ t: 'talk', k: 'accept', a: by, d: who, ok: true, line: v.line, fx: v.r === 'hunt' ? 'hunt' : '', tick: s.tick });
function refuse(s, cb, by, who, v) { if (cb) { (cb.nq || (cb.nq = {}))[by + '>' + who] = 1; if (cb.rs && cb.rs[by]) cb.rs[by].k = 'serious'; } s.events.push({ t: 'nomercy', idx: by, d: who, why: v.why, line: v.line, tick: s.tick }); }
const spoken = (V) => V.find((x) => x[1].line) || V[0];

// Le héros baisse les armes. Tous acceptent (ou le laissent filer) : il sort du combat avec les siens. Un seul refuse : ceux qui voulaient
// bien se retirent, il garde ses PA et se bat. Retourne { ok, hit, kind, c (pièces prises), no (combien refusent), hunt }.
export function plead(s, who, at = -1) { // at : celui qui le tenait, quand il parle à quelqu'un (combat_talk.js)
  const cb = s.combat, V = court(s, cb, who), no = V.filter((x) => x[1].r === 'refuse'), yes = V.filter((x) => x[1].r !== 'refuse'), hot = yes.filter((x) => x[1].r === 'hunt');
  if (no.length) {
    for (const [j, v] of no) if (v !== spoken(no)[1]) { (cb.nq || (cb.nq = {}))[j + '>' + who] = 1; if (cb.rs && cb.rs[j]) cb.rs[j].k = 'serious'; }
    refuse(s, cb, spoken(no)[0], who, spoken(no)[1]);
    for (const [j, v] of yes) { yieldTo.leave(s, j); standDown(s, j, who); if (v.line) accept(s, j, who, v); }
    return { ok: true, hit: false, kind: 'yield', c: 0, no: no.length };
  }
  const to = yes.length ? spoken(yes) : null, rob = yes.find((x) => x[1].r === 'take');
  yieldTo(s, who, to ? to[0] : at);
  let left = PURSUE.pack; for (const [j, v] of yes) standDown(s, j, who, v.r === 'hunt' && left-- > 0 && hunt(s, j, who, PURSUE.lead) ? PURSUE.lead : 0);
  for (let k = 0; k < cb.n; k++) { const j = cb.slots[k]; if (cb.ko && cb.ko[j] > cb.round && !inParty(s, j) && foes(s, who, j)) standDown(s, j, who); } // l'assommé se réveille dans la trêve des siens
  (s.prw || (s.prw = {}))[who] = s.tick; // il a donné sa parole
  const c = rob ? purse(s, rob[0], who) : 0; if (to) accept(s, rob ? rob[0] : to[0], who, rob ? (rob[1].line ? rob[1] : { r: 'take', line: mercyLine('take', rob[0]) }) : to[1]);
  return { ok: true, hit: true, kind: 'yield', c, no: 0, hunt: hot.length };
}

// Un PNJ cède au combat devant to : il sort de la mêlée, mais chaque ennemi tranche (le héros et les siens l'épargnent d'eux-mêmes).
export function giveIn(s, who, to) {
  const cb = s.combat, V = court(s, cb, who), mine = V.find((x) => x[0] === to), no = !!mine && mine[1].r === 'refuse';
  yieldTo(s, who, to, no);
  for (const [j, v] of V) {
    if (v.r === 'refuse') refuse(s, cb, j, who, v); else if (v.r === 'hunt') hunt(s, j, who, PURSUE.lead);
    if (j === to && !no) { accept(s, j, who, v); if (v.r === 'take') purse(s, j, who); }
  }
  return !no;
}

// Hors du combat tactique (npc_react.fight) : who demande grâce à by. Même verdict ; rend 'refuse' s'il faut continuer.
export function begOff(s, by, who) {
  const v = inParty(s, by) ? { r: 'spare', why: '', line: mercyLine('spare', by) } : mercyOf(s, by, who), no = v.r === 'refuse', e = xt(s, who); // une recrue épargne, comme son maître : ni bourse ni chasse sans ordre
  s.events.push({ t: 'yield', idx: who, to: by, no: no ? 1 : 0, tick: s.tick });
  if (no) { refuse(s, null, by, who, v); return 'refuse'; }
  e.calm = Math.max(e.calm | 0, s.tick + REL.routT); accept(s, by, who, v); if (v.r === 'take') purse(s, by, who); if (v.r === 'hunt') hunt(s, by, who, PURSUE.lead);
  return v.r;
}

// Fin du combat tactique (combat.endTurn) : qui a refusé la grâce poursuit ; le héros qui a fui est couru par ceux qui ne l'auraient pas épargné.
export function afterFight(s, cb) {
  const H = s.playerIdx, fled = H >= 0 && cb.slots.subarray(0, cb.n).includes(H) && up(getNpc(s, H, O)) && !(cb.out && cb.out.has(H)); let k = 0, left = PURSUE.pack;
  for (let a = 0; a < cb.n; a++) {
    const j = cb.slots[a], n = getNpc(s, j, B); if (j === H || !up(n) || n.bitFlags & (FL.BEAST | FL.FLEE) || inParty(s, j) || stillFighting.quit(cb, j) || hunt.count(s, j, H) >= PURSUE.again) continue;
    let t = -1; for (let b = 0; b < cb.n && t < 0; b++) { const w = cb.slots[b]; if (w !== H && cb.nq && cb.nq[j + '>' + w] && up(getNpc(s, w, O))) t = w; }
    if (t < 0 && fled && foes(s, j, H) && left > 0) { const v = decide(s, cb, j, H).r; if (v === 'refuse' || v === 'hunt') { t = H; left--; } }
    if (t >= 0 && hunt(s, j, t, t === H ? PURSUE.flee : 1)) k++;
  }
  return k;
}

// Il avait donné sa parole et il frappe : parjure, on le saura jusqu'au lendemain (relations.noteAttack).
export function breakWord(s, who) { const t = s.prw && s.prw[who]; if (!(t >= 0) || s.tick - t > REL.routT) return false; delete s.prw[who]; (s.prl || (s.prl = {}))[who] = s.day | 0; return true; }
