// www/src/taming.js — Domptage de toute la faune sauvage, en trois stades (pur, headless, 0 aléa). Avant : seul le loup, à la viande.
// Ici chaque espèce a ses goûts et son caractère : le loup veut de la viande, le sanglier des champignons ou des baies, l'ours du
// miel ou du poisson, le cerf des baies offertes accroupi ; le wyrm ne plie que devant un maître de la Traque. Une bête trop
// forte pour le métier du héros se laisse amadouer (elle ne l'attaque plus) sans le suivre.
// Stades (ext.tamed) : 1 Apprivoisée (elle suit) · 2 Dressée (elle obéit à un tour propre à son espèce, elle devient adulte) ·
// 3 Apex (liée pour la vie : elle prend sa taille et sa force d'apex). Le lien (ext.bond) grandit en la nourrissant, en la
// caressant, en chassant et en se battant avec elle : jamais en attendant.
import { MATH_CAPS } from './data_world.js';
import { lgdSheet } from './lgd_data.js';
import { getNpc, setNpc } from './state.js';
import { discLevel, gainXp, D } from './disciplines.js'; import { tameKind } from './fauna.js';
import { knackUse, KN } from './knack.js'; import { jobFx } from './knack_jobs.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, WILD = ['wolf', 'boar', 'bear', 'stag'];
// food : mets acceptés (le premier possédé est donné) ; need : repas pour apprivoiser selon l'âge (jeune, adulte, apex) ;
// lvl : niveau de Traque requis selon l'âge ; calm : pas de simulation de calme après un repas ; trick : son tour une fois dressée.
export const TAME = Object.freeze({
  wolf: { fr: 'Loup', food: ['meat'], need: [2, 3, 5], lvl: [1, 10, 40], calm: 600, trick: 'track', order: 'Cherche !' },
  boar: { fr: 'Sanglier', food: ['mushroom', 'berries', 'turnip'], need: [3, 4, 6], lvl: [5, 20, 45], calm: 400, trick: 'dig', order: 'Fouille !' },
  bear: { fr: 'Ours', food: ['honey', 'fish', 'meat'], need: [4, 6, 8], lvl: [25, 40, 60], calm: 300, trick: 'roar', order: 'Gronde !' },
  stag: { fr: 'Cerf', food: ['berries', 'wheat', 'herb', 'hay'], need: [3, 4, 6], lvl: [10, 25, 45], calm: 500, trick: 'watch', order: 'Guette !', crouch: true },
  wyrm: { fr: 'Wyrm', food: ['heart', 'meat'], need: [9, 9, 9], lvl: [75, 75, 75], calm: 200, trick: 'roar', order: 'Rugis !' },
  fox: { fr: 'Renard', food: ['meat', 'berries'], need: [2, 3, 5], lvl: [3, 12, 35], calm: 500, trick: 'track', order: 'Cherche !' }, // fauna.js : la goule ne se dompte pas
  lynx: { fr: 'Lynx', food: ['meat', 'fish'], need: [3, 5, 7], lvl: [15, 30, 55], calm: 300, trick: 'watch', order: 'Guette !' },
  chamois: { fr: 'Chamois', food: ['herb', 'hay', 'berries'], need: [3, 4, 6], lvl: [8, 20, 40], calm: 500, trick: 'watch', order: 'Guette !', crouch: true },
  roe: { fr: 'Chevreuil', food: ['berries', 'herb', 'hay'], need: [3, 4, 6], lvl: [8, 20, 40], calm: 600, trick: 'watch', order: 'Guette !', crouch: true },
  tarpan: { fr: 'Tarpan', food: ['hay', 'wheat', 'turnip', 'herb'], need: [3, 5, 8], lvl: [10, 25, 50], calm: 400, trick: 'watch', order: 'Guette !' }
});
export const STAGE_FR = Object.freeze(['Sauvage', 'Apprivoisée', 'Dressée', 'Apex']);
export const BOND = Object.freeze({ feed: 8, snack: 2, pet: 3, kill: 6, hunt: 3, drill: 35, apex: 100, grow: 1.4 });
const FOOD_FR = { meat: 'viande', mushroom: 'champignons', berries: 'baies', turnip: 'navet', honey: 'miel', fish: 'poisson', wheat: 'blé', herb: 'herbes', heart: 'cœur', hay: 'foin' };
const PET = ['Croc', 'Brume', 'Cendre', 'Givre', 'Suie', 'Orage'], DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

export const tamedName = (n) => PET[(n.entityId | 0) % PET.length];
export const speciesOf = (n, e) => (e && e.boss ? 'wyrm' : e && e.kind ? e.kind : WILD[n.beastVar & 3]);
export const foodFr = (k) => FOOD_FR[k] || k;

// Où en est le héros avec la bête i : null si elle ne se dompte pas (bétail), sinon
// { kind, T, food (met possédé ou null), need, have, lvl, skilled, stage, bond }.
export function tameInfo(s, i, hero = s.playerIdx) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, kind = speciesOf(n, e), T = TAME[kind];
  if (!T || !(n.bitFlags & FL.BEAST) || e.mst !== undefined || (e.lgd && !lgdSheet(n, e).tame)) return null; // la bête d'un PNJ (npc_tame.js) n'a qu'un maître
  const inv = ext(s, hero).inv, age = Math.min(2, n.stage | 0), food = T.food.find((k) => (inv[k] | 0) > 0) || null;
  return { kind, T, food, need: T.need[age], have: e.tame | 0, lvl: T.lvl[age], skilled: discLevel(s, hero, D.TRAQUE) >= T.lvl[age], stage: e.tamed | 0, bond: e.bond | 0 };
}

function grow(s, i, to) { // la bête grandit : taille (n.stage), vie, et tout le monde le voit
  const n = getNpc(s, i, O); if ((n.stage | 0) >= to) return false;
  const k = Math.pow(BOND.grow, to - (n.stage | 0)), hp = Math.min(MATH_CAPS.HP_APEX[1], Math.round(n.maxHp * k));
  setNpc(s, i, { stage: to, maxHp: hp, hp });
  return true;
}

// Le lien grandit de k ; franchit les stades Dressée (35) puis Apex (100, si le héros a le métier). Retourne le stade atteint.
export function bondAdd(s, i, k, hero = s.playerIdx) {
  const e = s.ext[i]; if (!e || !e.tamed || !(k > 0)) return 0;
  e.bond = Math.min(BOND.apex, (e.bond | 0) + k);
  const n = getNpc(s, i, O), T = TAME[speciesOf(n, e)] || TAME.wolf;
  let st = e.tamed | 0;
  if (st === 1 && e.bond >= BOND.drill) st = 2;
  if (st === 2 && e.bond >= BOND.apex && discLevel(s, hero, D.TRAQUE) >= T.lvl[2]) st = 3;
  if (st === e.tamed) return st;
  e.tamed = st; grow(s, i, st - 1); gainXp(s, hero, D.TRAQUE, 30 * st);
  s.events.push({ t: 'beast_stage', idx: i, st, name: tamedName(n), tick: s.tick });
  return st;
}

// Nourrir une bête sauvage : la calme toujours ; l'apprivoise au bout de `need` repas si le héros a le métier. { ok, text, tamed }
export function feedWild(s, hero, i) {
  const x = tameInfo(s, i, hero), me = ext(s, hero), e = ext(s, i);
  if (!x) return { ok: false, text: 'Cette bête-là ne se dompte pas.' };
  const lure = !x.food && (me.inv.meat | 0) > 0 && x.kind !== 'stag' ? 'meat' : null, food = x.food || lure; // la viande détourne tout carnassier
  if (!food) return { ok: false, text: `Il te faut ${x.T.food.map(foodFr).join(' ou ')}.` };
  const fr = x.T.fr.toLowerCase(), n = getNpc(s, i, N);
  me.inv[food]--; e.calm = s.tick + x.T.calm; setNpc(s, i, { hunger: 0 });
  if (!x.food) return { ok: true, text: `Le ${fr} se jette sur la viande et t'oublie un moment.` };
  if (!x.skilled) { gainXp(s, hero, D.TRAQUE, 4); return { ok: true, text: `Le ${fr} mange et te tolère, sans plus. Il te faudrait plus de métier (Traque ${x.lvl}).` }; }
  e.tame = x.have + 1 + jobFx(s, hero, 'tame', 'more'); gainXp(s, hero, D.TRAQUE, 6); knackUse(s, hero, 'tame', KN.pts.tame); // le dresseur génie gagne la bête plus vite (knack_jobs.js)
  if (e.tame < x.need) return { ok: true, text: `Le ${fr} dévore ${foodFr(food) === 'viande' ? 'la viande' : 'ton offrande'} et te fixe… encore ${x.need - e.tame} repas.` };
  e.tamed = 1; e.follow = 1; e.bond = 0;
  setNpc(s, i, { faction: 0, bitFlags: n.bitFlags & ~(FL.HOSTILE | FL.FLEE | FL.ASLEEP), loyalty: 200 });
  s.events.push({ t: 'tamed', idx: i, kind: x.kind, adult: (n.stage | 0) >= 1, tick: s.tick });
  return { ok: true, tamed: true, text: `Le ${fr} baisse la tête. ${tamedName(n)} te suivra désormais.` };
}

// Nourrir ou caresser une bête apprivoisée (le lien ne compte pleinement qu'une fois par jour).
export function feedPet(s, hero, i) {
  const x = tameInfo(s, i, hero), e = ext(s, i), n = getNpc(s, i, N);
  if (!x || !x.food) return { ok: false, text: `${tamedName(n)} voudrait ${x ? x.T.food.map(foodFr).join(' ou ') : 'autre chose'}.` };
  ext(s, hero).inv[x.food]--;
  const first = e.fed !== s.day; e.fed = s.day;
  setNpc(s, i, { hp: Math.min(n.maxHp, n.hp + Math.ceil(n.maxHp * 0.2)), hunger: 0 });
  const st = bondAdd(s, i, first ? BOND.feed : BOND.snack, hero);
  return { ok: true, text: `${tamedName(n)} mange dans ta main. Lien ${e.bond} / ${BOND.apex}` + (st > x.stage ? ` — ${STAGE_FR[st]} !` : '') };
}
export function petBeast(s, hero, i) {
  const e = ext(s, i), n = getNpc(s, i, N), p = getNpc(s, hero, O);
  setNpc(s, hero, { moral: Math.min(255, p.moral + 6) });
  if (e.pet !== s.day) { e.pet = s.day; bondAdd(s, i, BOND.pet, hero); }
  return { ok: true, text: `${tamedName(n)} ${speciesOf(n, e) === 'wolf' ? 'remue la queue' : 'se laisse faire'}.` };
}

function nearest(s, from, pick, r) { // être vivant le plus proche qui satisfait pick, dans un rayon r
  let best = -1, bd = r + 1;
  for (let j = 0; j < s.npcCount; j++) {
    const o = getNpc(s, j, O); if (!(o.bitFlags & FL.ALIVE) && !(o.bitFlags & FL.CARCASS)) continue;
    const d = cheb(o, from); if (d < bd && pick(o, s.ext[j] || {}, j)) { bd = d; best = j; }
  }
  return best < 0 ? null : { idx: best, d: bd, n: getNpc(s, best, {}) };
}
const toward = (a, b) => DIRS[((Math.round(Math.atan2(b.gridY - a.gridY, b.gridX - a.gridX) / (Math.PI / 4)) % 8) + 8) % 8];

// Le tour de la bête dressée : piste (loup), fouille (sanglier, une fois par jour), intimide (ours, wyrm), guette (cerf).
export function doTrick(s, hero, i) {
  const e = ext(s, i), n = getNpc(s, i, N), T = TAME[speciesOf(n, e)], nm = tamedName(n), me = getNpc(s, hero, {});
  if (!T || (e.tamed | 0) < 2) return { ok: false, text: `${nm} ne sait pas encore faire ça.` };
  const wild = (o, x, j) => j !== i && !!(o.bitFlags & FL.BEAST) && !x.tamed && !tameKind(x); // ni bétail ni cheval ; la faune à fiche, si
  if (T.trick === 'track') {
    const t = nearest(s, me, (o, x, j) => wild(o, x, j) && ((o.beastVar & 3) === 3 || (o.beastVar & 3) === 1 || !!(o.bitFlags & FL.CARCASS)), 40);
    return t ? { ok: true, x: t.n.gridX, y: t.n.gridY, text: `${nm} flaire ${t.n.bitFlags & FL.CARCASS ? 'une carcasse' : 'du gibier'} ${toward(me, t.n)}, à ${t.d * 2} m.` } : { ok: true, text: `${nm} tourne en rond : rien à pister par ici.` };
  }
  if (T.trick === 'watch') {
    const t = nearest(s, me, (o, x, j) => j !== hero && !x.follow && (!!(o.bitFlags & FL.HOSTILE) || o.faction === 2 || (wild(o, x, j) && (o.beastVar & 3) !== 3)), 30);
    return t ? { ok: true, x: t.n.gridX, y: t.n.gridY, text: `${nm} dresse les oreilles ${toward(me, t.n)} : quelque chose rôde à ${t.d * 2} m.` } : { ok: true, text: `${nm} broute, tranquille. Rien ne rôde.` };
  }
  if (T.trick === 'dig') {
    if (e.trk === s.day) return { ok: false, text: `${nm} a déjà retourné tout le sous-bois aujourd'hui.` };
    e.trk = s.day; const inv = ext(s, hero).inv, q = e.tamed >= 3 ? 3 : 2;
    inv.mushroom = (inv.mushroom | 0) + q;
    return { ok: true, loot: { mushroom: q }, text: `${nm} fouille le sol et déterre ${q} champignons.` };
  }
  let k = 0; // roar : les bêtes sauvages et les rôdeurs à 6 cases décrochent un moment
  for (let j = 0; j < s.npcCount; j++) {
    const o = getNpc(s, j, O), x = s.ext[j] || {};
    if (j === i || j === hero || x.follow || x.boss || !(o.bitFlags & FL.ALIVE) || cheb(o, n) > 6 || !(o.bitFlags & (FL.BEAST | FL.HOSTILE))) continue;
    ext(s, j).calm = s.tick + 900; setNpc(s, j, { bitFlags: o.bitFlags | FL.FLEE }); k++;
  }
  s.events.push({ t: 'growl', idx: i, tick: s.tick });
  return { ok: true, text: k ? `${nm} se dresse et gronde : ${k > 1 ? k + ' rôdeurs décrochent' : 'le rôdeur décroche'}.` : `${nm} gronde dans le vide.` };
}

// Un des siens (k) vient de tuer v : la bête qui a tué s'attache, les autres bêtes proches aussi (elles ont chassé ensemble).
export function tameKill(s, k) {
  const a = getNpc(s, k, N), hero = s.playerIdx; let m = 0;
  for (let j = 0; j < s.ext.length; j++) {
    const e = s.ext[j]; if (!e || !e.tamed || !e.follow) continue;
    if (+j === k) { bondAdd(s, k, BOND.kill, hero); m++; } else if (cheb(getNpc(s, +j, O), a) <= 8) { bondAdd(s, +j, BOND.hunt, hero); m++; }
  }
  return m;
}
