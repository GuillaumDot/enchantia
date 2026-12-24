// www/src/lore.js — Le savoir vrai (pur, 0 DOM/Three/aléa). Ce qu'un habitant sait lui vient de son métier, de son âge et de ce qu'il a
// vécu (souvenirs : la bête qu'il a tuée, celle qui l'a mordu) ; ce qu'il a appris en parlant reste dans ext.lr (un bit par savoir ; ext.lo est l'huile de la lanterne, light.js).
// Un savoir sert vraiment : contre la bête qu'on connaît le coup porte mieux (héros et habitants, même règle), un tour de main fait
// gagner de la pratique (knack.js), et l'on sait où gîte la meute qui ronge le bourg (registre des causes, repère sur la carte).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { beastKind } from './herd.js';
import { tradeOf } from './livelihood.js';
import { npcRole } from './npc_look.js';
import { knackUse } from './knack.js';
import { causesOf } from './causes.js';
import { addMapPin } from './explore.js';
import { SPECIES, MKEY } from './memo.js';
import { qid } from './asks.js';
import { FAUNA, FAUNA_KINDS, faunaName } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {};
// [clé, ce qu'il dit, famille de knack (tour de main) ou '' (bête), effet lisible]. L'ordre est celui des bits d'ext.lr : ne jamais réordonner.
export const LORE = Object.freeze([
  ['wolf', 'Le loup chasse en meute et tâte d\'abord. Frappe celui qui mène : les autres hésitent.', '', 'loup'],
  ['boar', 'Le sanglier charge tout droit. Un pas de côté au dernier moment, et son flanc est à toi.', '', 'sanglier'],
  ['bear', 'L\'ours se dresse avant de frapper. C\'est là que le ventre s\'offre : vise-le à ce moment.', '', 'ours'],
  ['stag', 'Le cerf sent l\'homme au vent. Approche-le le vent dans la figure, jamais dans le dos.', '', 'cerf'],
  ['wyrm', 'Le wyrm crache, puis il lui faut reprendre son souffle. C\'est l\'instant de frapper, pas avant.', '', 'wyrm'],
  ['bandit', 'Le brigand frappe pour faire peur, pas pour mourir. Tiens bon trois coups et il lâche pied.', '', 'brigands'],
  ['herbs', 'Sauge mâchée et miel ferment une plaie mieux qu\'un linge propre. Serre, puis desserre au bout d\'une heure.', 'bandage', 'pansements'],
  ['brew', 'Une décoction se fait à petit feu : l\'eau qui bout tue la plante avant qu\'elle donne.', 'mortar', 'alambic'],
  ['forge', 'On trempe l\'acier à l\'huile, pas à l\'eau : il casse moins. Et on ne bat jamais un fer qui pâlit.', 'hammer', 'forge'],
  ['wood', 'Un arbre s\'abat du côté où il penche. Entaille d\'abord de ce côté : la cognée travaille deux fois moins.', 'hatchet', 'cognée'],
  ['fish', 'Le poisson monte à l\'aube et au soir. Le reste du jour, il boude au fond, sous les racines.', 'rod', 'pêche'],
  ['trap', 'Un collet se pose sur la sente, pas à côté, et sans y laisser ton odeur : frotte-le de terre.', 'trap', 'pièges'],
  ['haggle', 'Le premier qui dit un prix a déjà perdu. Laisse parler l\'autre, et regarde ses mains.', 'haggle', 'marchandage'],
  ['cook', 'Le sel se met à la fin, la graisse au début. Une viande qui repose est une viande qui reste tendre.', 'pot', 'cuisine'],
  ['ore', 'La bonne veine sonne clair sous la pioche. Si ça sonne sourd, tu tapes dans la pierre morte.', 'pickaxe', 'pioche'],
  ['tame', 'On ne regarde pas une bête dans les yeux tant qu\'elle n\'a pas mangé dans ta main.', 'tame', 'dressage'],
  ...FAUNA_KINDS.map((k) => [k, `${faunaName.le(k).replace(/^l/, 'L')} ${FAUNA[k].lore}`, '', FAUNA[k].frs])]); // la faune : sa fiche (fauna.js), toujours en fin
export const LKEY = Object.freeze(Object.fromEntries(LORE.map((l, b) => [l[0], b])));
export const LORE_FX = Object.freeze({ hit: 8, guard: 5, hunt: 0.08, pts: 40, far: 90 }); // précision contre la bête connue ; contre qui la connaît ; chasse des habitants ; pratique d'un tour de main ; tanière jusqu'à
const M = (...k) => k.reduce((m, x) => m | (1 << LKEY[x]), 0);
const MF = (f) => M(...FAUNA_KINDS.filter((k) => f(FAUNA[k]))); // les espèces de la faune dont la fiche répond à f : le chasseur connaît le gibier, la ferme ce qui la vole, le prêtre ce qui fouille les tombes
const BY_TRADE = { hunter: M('wolf', 'boar', 'stag', 'trap') | MF((f) => f.game), scout: M('wolf', 'stag', 'bandit'), watch: M('bandit', 'wolf'), soldier: M('bandit'), farmer: M('boar') | MF((f) => f.prey && f.prey.includes('chicken')),
  peasant: M('boar') | MF((f) => f.prey && f.prey.includes('chicken')), smith: M('forge'), miner: M('ore'), logger: M('wood', 'bear'), fisher: M('fish'), herbalist: M('herbs', 'brew'), priest: M('herbs') | MF((f) => f.carrion),
  innkeeper: M('cook', 'haggle'), merchant: M('haggle'), groom: M('tame'), miller: M('cook'), mage: M('wyrm', 'brew'), beggar: M('haggle') };
const BEASTS = M('wolf', 'boar', 'bear', 'stag', 'bandit') | MF(() => 1);
const DEN = new Set(['pack', 'bear', 'apex', 'band', 'lynx', 'ghoul', 'golem', 'vampire', 'circle']); // ce qui gîte et menace (registre des causes) ; la harde, seuls chasseurs et éclaireurs en parlent

// Ce que i sait de naissance et de métier (sans ce qu'il a appris) : caché pour la journée (s._lo, jamais sauvegardé).
function innate(s, i) {
  const C = s._lo && s._lo.d === s.day ? s._lo : (s._lo = { d: s.day, m: new Map() }); let v = C.m.get(i);
  if (v !== undefined) return v;
  const n = getNpc(s, i, N), e = s.ext[i] || {}; v = 0;
  if (!(n.bitFlags & FL.BEAST) && i !== s.playerIdx && ((n.ageLife ?? 3) & 7) >= 3) {
    v = BY_TRADE[tradeOf(s, i, n, e)] | 0; const r = npcRole(n, e);
    if (r === 'guard') v |= M('bandit', 'wolf'); if (r === 'bandit' || r === 'warlord' || r === 'raider_bow') v |= M('bandit', 'wolf', 'boar'); // le brigand vit dans les bois
    if ((n.ageLife & 7) >= 5) v |= M('wyrm', 'troll'); // les vieux savent les histoires du wyrm et du troll
    const h = hash2D(n.entityId | 0, 41, s.seed | 0) >>> 0; if (h % 3 === 0) v |= 1 << ((h >>> 4) % 6); // ce qu'il tient de son père, de sa vie
  }
  C.m.set(i, v); return v;
}
// Tous les savoirs de i (bits).
export const loreOf = (s, i) => (i >= 0 && i < s.npcCount ? innate(s, i) | ((s.ext[i] && s.ext[i].lr) | 0) : 0);
export const knows = (s, i, key) => !!((loreOf(s, i) >>> (typeof key === 'number' ? key : LKEY[key])) & 1);
// Genre de l'être j pour le savoir : bit de son espèce (bête) ou 'bandit' (brigand), sinon −1.
export function kindBit(s, j) {
  if (!(j >= 0 && j < s.npcCount)) return -1; const n = getNpc(s, j, B), e = s.ext[j];
  if (n.bitFlags & FL.BEAST) { const k = e && e.boss ? 'wyrm' : beastKind(n, e); return LKEY[k] ?? -1; }
  return n.bitFlags & FL.HOSTILE || n.faction >= 2 ? LKEY.bandit : -1;
}

// i apprend le savoir b (de qui : -1 si de lui-même). Un tour de main fait gagner de la pratique tout de suite. Rend true si c'est neuf.
export function learnLore(s, i, b, from = -1) {
  if (!(i >= 0 && i < s.npcCount) || b < 0 || b >= LORE.length || knows(s, i, b)) return false;
  const e = s.ext[i] || (s.ext[i] = {}); e.lr = (e.lr | 0) | (1 << b);
  if (LORE[b][2]) knackUse(s, i, LORE[b][2], LORE_FX.pts); // hors suiveurs et héros, knackUse ne garde rien : le savoir reste, à transmettre
  s.events.push({ t: 'lore', idx: i, b, by: from, tick: s.tick });
  return true;
}
// Ce que i sait et que j ignore, du plus utile au moins utile pour j (la bête qui ronge le bourg de j d'abord, puis le métier de j).
export function loreFor(s, i, j, max = 3, min = 0) { // min 2 : seulement ce qui lui sert (menace du pays, son métier)
  const miss = loreOf(s, i) & ~loreOf(s, j); if (!miss) return [];
  const want = threatBits(s, j), job = BY_TRADE[tradeOf(s, j)] | 0, out = [];
  for (let b = 0; b < LORE.length; b++) if ((miss >>> b) & 1) out.push([b, ((want >>> b) & 1) * 4 + ((job >>> b) & 1) * 2 + ((BEASTS >>> b) & 1)]);
  return out.filter((x) => x[1] >= min).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map((x) => x[0]);
}
// Bêtes et bandes qui pèsent sur les environs de j (registre des causes) : bits de leur espèce.
function threatBits(s, j) {
  const n = getNpc(s, j, N); let v = 0;
  for (const c of near(s, n.gridX, n.gridY)) { const b = c.kind === 'band' ? LKEY.bandit : LKEY[c.sp]; if (b !== undefined) v |= 1 << b; }
  return v;
}
// Tanières et repaires à moins de LORE_FX.far cases de (x, y), du plus nuisible au moins nuisible.
function near(s, x, y) { return causesOf.near(s, x, y, LORE_FX.far); }

// Où gîte ce qui ronge le pays de i, s'il le sait (habitant du coin, chasseur, éclaireur, garde) et si le héros n'a pas déjà le repère.
export function denFor(s, i) {
  const n = getNpc(s, i, N), r = npcRole(n, s.ext[i]), local = (s.ext[i] || {}).town !== undefined;
  if (!local && r !== 'hunter' && r !== 'scout') return null;
  for (const c of near(s, n.gridX, n.gridY)) {
    if ((s.pins || []).some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) <= 4)) continue;
    if (!DEN.has(c.kind) && !(c.kind === 'herd' && (r === 'hunter' || r === 'scout'))) continue; // pas un camp de chasseurs, pas un ermite
    if (!(c.harm > 0 || r === 'hunter' || r === 'scout' || r === 'guard')) continue; // un repaire tranquille, seuls ceux qui battent la campagne le connaissent
    return c;
  }
  return null;
}
// Le héros (ou who) reçoit le repère : marqué sur sa carte.
export function tellDen(s, c) { return addMapPin(s, c.x, c.y, c.kind === 'herd' ? 0 : 1, (c.kind === 'band' ? 'Repaire' : c.kind === 'herd' ? 'Harde' : 'Tanière') + (c.sp && LKEY[c.sp] !== undefined ? ' : ' + LORE[LKEY[c.sp]][3] : '')).ok; }

// Combat : contre la bête (ou le brigand) qu'il connaît, le coup porte mieux ; contre qui le connaît lui, moins bien (mastery.duelMods).
export function loreDuel(s, a, t, res) {
  if (!(res && typeof res.hit === 'number')) return res;
  const kt = kindBit(s, t), ka = kindBit(s, a);
  if (kt >= 0 && knows(s, a, kt)) { res.hit = Math.min(95, res.hit + LORE_FX.hit); res.lore = LORE[kt][3]; if (res.notes && a === s.playerIdx) res.notes.push(`Savoir : ${LORE[kt][3]} +${LORE_FX.hit}`); }
  if (ka >= 0 && knows(s, t, ka)) res.hit = Math.max(5, res.hit - LORE_FX.guard);
  return res;
}
// Chasse des habitants (mind_will.odds, mind_verbs.duel) : précision en plus contre l'espèce connue (k = clé d'espèce de preyOf).
export const loreHunt = (s, i, k) => (LKEY[k] !== undefined && knows(s, i, LKEY[k]) ? LORE_FX.hunt : 0);

// Ce que la vie apprend (crochet remember.after) : celui qui a tué une bête la connaît ; celui qu'elle a mordu et qui vit aussi.
export function loreFromMemo(s, m) {
  const k = m[1], sp = SPECIES[m[6]];
  if (k === MKEY.slay && m[2] >= 0 && sp && LKEY[sp] !== undefined) learnLore(s, m[2], LKEY[sp]); // slay
  else if (k === MKEY.maul && m[3] >= 0 && SPECIES[-10 - m[2]] && getNpc(s, m[3], N).bitFlags & FL.ALIVE) learnLore(s, m[3], LKEY[SPECIES[-10 - m[2]]]); // maul
}

// La question qu'il pose au héros (asks.ASK_SRC, code 10) : ce qui ronge son pays, le héros sait s'y prendre et lui non. Le héros enseigne.
export function loreAsk(s, i) {
  const me = s.playerIdx, b = loreFor(s, me, i, 1)[0]; if (b === undefined || LORE[b][2] || !((threatBits(s, i) >>> b) & 1)) return null;
  return { t: 'lore', id: qid(10, b * 64 + (s.day >> 4)), w: 2.5, line: `${LORE[b][3] === 'brigands' ? 'Les brigands' : 'Les bêtes'} nous rongent, par ici. Toi qui cours le pays… tu sais comment on s'y prend avec ${LORE[b][3] === 'wyrm' ? 'le wyrm' : 'les ' + LORE[b][3] + (/[sx]$/.test(LORE[b][3]) ? '' : 's')} ?`,
    ans: [['teach', 'Écoute bien. Voilà ce qu\'on m\'a appris…'], ['no', 'Évite-les, c\'est tout ce que je sais.']],
    do: (s2, i2, code) => (code === 'teach' && learnLore(s2, i2, b, me) ? { text: 'Je retiens. Et je le dirai aux autres.', op: 8 } : { text: 'Bon. On fera comme on pourra.' }) };
}
