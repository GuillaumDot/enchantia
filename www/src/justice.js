// www/src/justice.js — Justice graduée (pur, 0 DOM/Three/aléa). Un méfait connu d'un bourg (repute.js) y laisse un dossier : gravité 1
// tapage/bagarre (amende ou mise dehors), 2 vol/effraction (fouille, restitution, geôle), 3 meurtre/incendie/sacrilège (tête mise à prix,
// chasse à l'homme). Le garde qui reconnaît le héros l'interpelle : payer, se laisser fouiller, suivre le garde, l'intimider si le bourg
// le craint, résister ou détaler. La geôle est une vraie pièce : on y purge sa peine, ou l'on s'évade en creusant sous le mur pendant
// que le geôlier dort, ou en brisant le mur à grand bruit. s.arrest (interpellation en cours) est transitoire ; s.soc.jail est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, roomById, roomSpots } from './interiors.js';
import { passTime } from './rest.js';
import { enterCombat } from './combat.js';
import { provoke } from './relations.js';
import { soc, known, addRepute, reputeOf, placeAt, placeById, placeName } from './repute.js';
import { recognize } from './wanted.js';
import { jailDays, hang, cellNear } from './theft_law.js';
import { settle, exileDue } from './law_settle.js';
export { stepManhunt } from './manhunt.js'; // la chasse à l'homme suit les signalements (manhunt.js)

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, G = {};
export const LAW = Object.freeze({ see: 6, cool: 300, lose: 10, jail: [0, 1, 2, 6, 1], forget: [0, 3, 10, 0, 0], dig: 3, strong: 120, hunt: 60, posse: 2 }); // gravité 4 : la corde (theft_law.js)
const TOOL = /^(pickaxe|hatchet|axe_|knife|sickle)/;
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const isGuard = (s, i, n) => ((((s.ext[i] || {}).cls) ?? n.primaryDisc) & 7) === 0 && n.faction === 1 && (n.ageLife & 7) >= 3;
const awake = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE;

function freeNear(s, x, y) { // case libre la plus proche, hors de toute maison
  for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !roomAt(x + dx, y + dy) && !(s.blocked && s.blocked(x + dx, y + dy))) return [x + dx, y + dy];
  }
  return [x, y];
}

// Dossier du héros dans le lieu tn : { lvl, fine, goods (butin volé ici qu'il porte encore), sus, ban } ou null s'il n'y doit rien.
export function duesOf(s, tn) {
  const S = soc(s), L = S.law[tn]; if (!L || (!L[0] && !(L[3] >= s.day))) return null;
  const O = L[5] !== undefined ? S.law[L[5]] : null; if (L[5] !== undefined && !(O && O[0] >= 3)) { delete S.law[tn]; return null; } // recherché pour un autre lieu, réglé depuis
  const inv = s.playerIdx >= 0 ? ext(s, s.playerIdx).inv : {}, goods = Object.keys(S.hot).filter((k) => S.hot[k][1] === tn && inv[k] > 0);
  return { lvl: O ? Math.max(L[0], O[0]) : L[0], fine: O ? O[1] : L[1], goods, sus: !!L[4], ban: L[3] >= s.day };
}
// Gravité la plus haute que le héros traîne, tous lieux confondus (0 = rien).
export function wantedLevel(s) { let m = 0; const L = soc(s).law; for (const k in L) m = Math.max(m, L[k][0]); return m; }

function clear(s, tn, paid, by = -1) { // dette réglée : le dossier se ferme, ici et partout où l'on recherchait le héros pour ce lieu, pour toute la garde (law_settle.js) ; plus rien de grave ailleurs = plus de prime
  const S = soc(s), L = S.law[tn]; if (!L) return; if (L[5] !== undefined && S.law[L[5]]) { delete S.law[tn]; return clear(s, L[5], paid, by); }
  const due = L[1]; S.law[tn] = [0, 0, s.day, 0]; settle(s, tn, L[0], by);
  let other = 0; for (const k in S.law) { if (S.law[k][5] === tn) delete S.law[k]; else if (S.law[k][0] >= 2) other = 1; }
  const p = getNpc(s, s.playerIdx, P); setNpc(s, s.playerIdx, { bountyOrDebt: other ? Math.max(0, p.bountyOrDebt - (due >> 1)) : 0 });
  if (paid) { addRepute(s, tn, 3, -1); addRepute(s, 'g', 2, 0); }
}

// Le garde i en veut au héros et court droit sur lui (npc_react mène la poursuite, threat.js l'annonce à portée de vue).
function chase(s, i) { const e = ext(s, i); e.feud = e.hunt = s.day + 1; (s.react || (s.react = {}))[i] = { act: 'engage', tg: s.playerIdx, t: s.tick + 900 }; if (s.rt) delete s.rt[i]; }

function giveBack(s, tn) { // restitution : le butin volé ici quitte le sac
  const S = soc(s), inv = ext(s, s.playerIdx).inv; let n = 0;
  for (const k in S.hot) if (S.hot[k][1] === tn || tn < 0) { const q = Math.min(inv[k] | 0, S.hot[k][0]); if (q > 0) { inv[k] -= q; if (!inv[k]) delete inv[k]; n += q; } delete S.hot[k]; }
  return n;
}

// Une fois par seconde. guards = gardes éveillés qui voient le héros [idx…]. Ouvre une interpellation (événement 'halt') ou constate la fuite.
export function stepJustice(s, guards) {
  const S = soc(s), p = getNpc(s, s.playerIdx, P), a = s.arrest;
  if (S.jail || s.combat || p.bitFlags & FL.PRISON) return null;
  if (a) { // interpellé : s'il détale, la garde le poursuit et le dossier s'alourdit
    const g = getNpc(s, a.by, G);
    if (!(g.bitFlags & FL.ALIVE)) { s.arrest = null; return null; }
    if (cheb(g, p.gridX, p.gridY) > LAW.lose) {
      const L = S.law[a.tn] || (S.law[a.tn] = [0, 0, s.day, 0]); L[0] = Math.max(L[0], 2); L[1] += 15; L[2] = s.day;
      chase(s, a.by); s.arrest = null; S.halt = s.tick + LAW.cool; s.events.push({ t: 'fled', idx: a.by, town: a.tn, tick: s.tick });
    }
    return s.arrest;
  }
  const here = placeAt(p.gridX, p.gridY), B = here >= 0 && S.law[here];
  if (B && B[3] >= s.day && !B[0]) { const x = exileDue(B[3] - s.day); B[0] = x.lvl; B[1] += x.fine; B[2] = s.day; } // chassé du bourg et revenu avant l'heure : un jour, une broutille ; banni, la geôle ou le rachat
  if ((S.halt | 0) > s.tick) return null;
  for (const i of guards) {
    const tn = (s.ext[i] || {}).town, d = tn !== undefined ? duesOf(s, tn) : null; if (!d || (!d.lvl && !d.sus) || (d.lvl && !recognize(s, i, tn))) continue; // il faut le reconnaître (wanted.js)
    if (d.lvl === 1 && !d.sus && reputeOf(s, 'g').e >= 40) { clear(s, tn, false); continue; } // la garde ferme les yeux pour un ami
    for (const g of guards) { const x = s.ext[g]; if (s.react) delete s.react[g]; if (x && x.hunt) { delete x.hunt; delete x.feud; } } // la traque s'arrête là : on lui laisse une chance de se rendre
    s.arrest = { by: i, tn, lvl: d.lvl, fine: d.fine, t: s.tick };
    s.events.push({ t: 'halt', idx: i, town: tn, lvl: d.lvl, tick: s.tick });
    return s.arrest;
  }
  return null;
}

// Choix offerts pendant l'interpellation : [{ k, label, off }].
export function arrestMenu(s) {
  const a = s.arrest; if (!a) return [];
  const d = duesOf(s, a.tn) || { lvl: 0, fine: 0, goods: [] }, p = getNpc(s, s.playerIdx, P), out = [], days = jailDays(s, d.lvl, LAW.jail), r = reputeOf(s, a.tn);
  if (d.sus && d.lvl <= 1 && !d.fine) out.push({ k: 'search', label: 'Se laisser fouiller' });
  else if (d.lvl >= 4) out.push({ k: 'hang', label: arrestMenu.trial && arrestMenu.trial(s, a.tn) ? 'Se rendre (jugé demain, sur la place)' : 'Se rendre (une nuit en geôle, la corde à l\'aube)' }); // plus rien ne s'achète ; le procès : trial_me.js
  else if (d.lvl >= 3) out.push({ k: 'pay', label: `Payer le prix du sang (${d.fine * 2} c)`, off: p.copper < d.fine * 2 }, { k: 'jail', label: `Se rendre (${days} jours de geôle, bourse saisie)` });
  else {
    out.push({ k: 'pay', label: d.goods.length ? `Payer ${d.fine} c et rendre le butin` : `Payer l'amende (${d.fine} c)`, off: p.copper < d.fine });
    if (d.lvl === 1) out.push({ k: 'leave', label: 'Quitter le bourg jusqu\'à demain' });
    out.push({ k: 'jail', label: `Suivre le garde (${days} jour${days > 1 ? 's' : ''} de geôle)` });
  }
  if (d.lvl >= 2 && d.lvl < 4 && arrestMenu.trial && arrestMenu.trial(s, a.tn)) out.push({ k: 'trial', label: 'Demander à être jugé sur la place' });
  const br = d.lvl < 4 && arrestMenu.bribe ? arrestMenu.bribe(s, a) : 0; if (br) out.push({ k: 'bribe', label: `Glisser ${br} c dans sa main`, off: p.copper < br }); // garde corrompu (witness.bribeFor) ; un condamné à la corde ne s'achète pas
  if (arrestMenu.more) out.push(...arrestMenu.more(s, a, d)); // la corvée (law_pay.js)
  if (r.c >= 50 || reputeOf(s, 'g').c >= 40) out.push({ k: 'menace', label: 'Tu sais qui je suis.' });
  out.push({ k: 'resist', label: 'Résister' });
  return out;
}
arrestMenu.text = (s) => { const a = s.arrest; if (!a) return ''; const d = duesOf(s, a.tn) || {}, S = soc(s), k = (S.wy || {})[a.tn] || ''; // k : l'acte qu'on lui reproche (trial_me.js)
  return d.sus && d.lvl <= 1 && !d.fine ? 'Halte. On a trouvé des choses louches par ici. Vide ton sac.' : a.lvl >= 4 ? 'Halte ! Tu es condamné à la corde. Au nom du roi, suis-moi.' : a.lvl >= 3 ? `Halte, ${k && !/^slay/.test(k) ? 'criminel' : 'assassin'} ! Ta tête est mise à prix. Rends-toi.` : a.lvl === 2 ? ((d.goods || []).length || /^(theft|extort)/.test(k) ? 'Halte, voleur ! Tu vas rendre ce que tu as pris.' : k === 'slay_stock' ? 'Halte ! Cette bête n\'était pas à toi. Tu vas la payer.' : /^(assault|brawl)$/.test(k) || (S.wv || {})[a.tn] ? 'Halte ! Tu as versé le sang ici. Tu vas en répondre.' : 'Halte ! Le bourg a des comptes à te demander.') : 'Halte. On ne veut pas de tapage ici.'; };

// Exécute le choix : { text, close, combat? }.
export function arrestChoose(s, k) {
  const a = s.arrest, S = soc(s); if (!a) return { text: '', close: true };
  const d = duesOf(s, a.tn) || { lvl: 0, fine: 0, goods: [] }, p = getNpc(s, s.playerIdx, P), g = getNpc(s, a.by, G), L = S.law[a.tn] || (S.law[a.tn] = [0, 0, s.day, 0]);
  s.arrest = null; S.halt = s.tick + LAW.cool;
  if (k === 'search') {
    L[4] = 0;
    if (!d.goods.length) { L[0] = 0; return { text: 'Rien. Circule, et qu\'on ne t\'y reprenne pas.', close: true }; }
    let v = 0; for (const q of d.goods) v += S.hot[q][0] * 3; known(s, 'theft', a.tn, v); s.arrest = { by: a.by, tn: a.tn, lvl: 2, fine: L[1], t: s.tick }; S.halt = 0; s.events.push({ t: 'halt', idx: a.by, town: a.tn, lvl: 2, tick: s.tick });
    return { text: 'Et ça, ça sort d\'où ? Voleur !', close: true };
  }
  if (k === 'pay') {
    const cost = d.lvl >= 3 ? d.fine * 2 : d.fine; if (p.copper < cost) return { text: 'Tu n\'as pas de quoi payer.', close: true };
    setNpc(s, s.playerIdx, { copper: p.copper - cost }); if (jailPlayer.seize) jailPlayer.seize(s, a.tn, cost, a.by); else setNpc(s, a.by, { copper: g.copper + (cost >> 2) }); const n = giveBack(s, a.tn); clear(s, a.tn, true, a.by);
    return { text: n ? 'Le butin est rendu, l\'amende payée. File droit.' : 'C\'est payé. File droit, maintenant.', close: true };
  }
  if (k === 'leave') { L[0] = 0; L[1] = 0; L[3] = s.day + 1; const t = placeById(a.tn), ang = Math.atan2(p.gridY - t.y, p.gridX - t.x), c = freeNear(s, Math.round(t.x + Math.cos(ang) * (t.r + 12)), Math.round(t.y + Math.sin(ang) * (t.r + 12)));
    setNpc(s, s.playerIdx, { gridX: c[0], gridY: c[1] }); s.events.push({ t: 'expelled', town: a.tn, tick: s.tick }); return { text: `On te jette hors ${placeName.of(a.tn)}. Ne reviens pas avant demain.`, close: true }; }
  if (k === 'jail') return jailPlayer(s, a.tn, jailDays(s, Math.max(1, d.lvl), LAW.jail));
  if (k === 'hang' || k === 'trial') { const q = arrestChoose.trial && arrestChoose.trial(s, a.tn, Math.max(2, d.lvl)); if (q || k === 'trial') return q || { text: 'Personne pour te juger, ici.', close: true }; }
  if (k === 'hang') { const q = jailPlayer(s, a.tn, 1); if (S.jail) S.jail.hang = 1; return { ...q, text: 'La porte claque. Une nuit, puis la corde.' }; }
  const mo = arrestChoose.more && arrestChoose.more(s, k, a, d); if (mo) return mo;
  const br = k === 'bribe' && d.lvl < 4 && arrestMenu.bribe ? arrestMenu.bribe(s, a) : 0;
  if (br && p.copper >= br) { setNpc(s, s.playerIdx, { copper: p.copper - br }); setNpc(s, a.by, { copper: g.copper + br }); ext(s, a.by).hu = s.day; if (d.lvl < 3) clear(s, a.tn, false, a.by); else settle.calm(s, a.tn); S.halt = s.tick + (d.lvl < 3 ? LAW.cool : 14400); s.events.push({ t: 'bribed', by: a.by, c: br, tick: s.tick }); return { text: d.lvl < 3 ? 'Il empoche les pièces. « Quel dossier ? Je n\'ai rien vu, et les autres non plus. »' : 'Il empoche les pièces. « Tu as un jour. Après, je ne réponds plus des autres. »', close: true }; } // une petite affaire se perd ; le sang, on ne ferme les yeux qu'un jour
  if (k === 'bribe') { L[1] += 10; return { text: 'Il repousse ta main. « Tu crois m\'acheter ? Dix cuivres de plus à l\'amende. »', close: true }; }
  if (k === 'menace' && (reputeOf(s, a.tn).c >= 75 || p.level + 2 >= g.level)) { S.halt = s.tick + 3000; addRepute(s, a.tn, -1, 2); return { text: 'Il blêmit et recule. « Je… je n\'ai rien vu. »', close: true }; }
  L[0] = Math.max(L[0], 2); L[1] += 30; L[2] = s.day; provoke(s, a.by, true); enterCombat(s, s.playerIdx); // résister (ou menace ratée)
  return { text: k === 'menace' ? '« Tu ne me fais pas peur. Aux armes ! »' : '« Aux armes ! Il résiste ! »', close: true, combat: true };
}

// Le héros est conduit en geôle pour `days` jours : armes et outils confisqués (rendus à la sortie), butin restitué.
export function jailPlayer(s, tn, days) {
  const S = soc(s), r = cellNear(tn), e = ext(s, s.playerIdx), p = getNpc(s, s.playerIdx, P), L = S.law[tn] || [0, 0, s.day, 0];
  const purse = !r || L[0] >= 3; if (purse && jailPlayer.seize) jailPlayer.seize(s, tn, p.copper); // la bourse saisie va aux blessés et à la caisse du bourg (law_pay.js)
  if (!r) { setNpc(s, s.playerIdx, { copper: 0 }); clear(s, tn, true); return { text: 'Pas de geôle ici : on te prend ta bourse et on te chasse.', close: true }; }
  const st = {}; giveBack(s, -1);
  if (e.gear && e.gear.weapon && e.gear.weapon !== 'fists') { st['@' + e.gear.weapon] = 1; e.gear.weapon = 'fists'; }
  for (const k in e.inv) if (e.inv[k] > 0 && (WEAPON_MATRIX[k] || TOOL.test(k))) { st[k] = e.inv[k]; delete e.inv[k]; }
  const spot = roomSpots(r, 'bed')[0] || r.in;
  setNpc(s, s.playerIdx, { gridX: spot[0], gridY: spot[1], bitFlags: (p.bitFlags | FL.PRISON) & ~FL.COMBAT, copper: purse ? 0 : p.copper, injuryFlags: p.injuryFlags & ~32, hp: Math.max(p.hp, p.maxHp >> 2) }); // on le panse avant de fermer
  S.jail = { tn, rid: r.id, until: s.day + days, dig: 0, st }; s.arrest = null;
  s.events.push({ t: 'jailed', town: tn, days, rid: r.id, tick: s.tick });
  return { text: `La porte claque. ${days} jour${days > 1 ? 's' : ''} à tirer.`, close: true, jail: true };
}

// Le héros en geôle peut-il poser le pied en (x, y) ? Non hors de sa cellule (branché sur s.blocked par society.js).
export function jailBlocks(s, x, y) { const j = s.soc && s.soc.jail; if (!j) return false; const r = roomAt(x, y); return !r || r.id !== j.rid; }

function pass(s, mins) { // le temps passe en geôle, pour tout le monde (rest.passTime : la loi du corps vaut aussi dehors) ; une écuelle par heure, on n'y meurt ni de faim ni de froid, et l'on dort la nuit
  const gruel = () => { const p = getNpc(s, s.playerIdx, P); setNpc(s, s.playerIdx, { hunger: Math.min(p.hunger, 150), thirst: Math.min(p.thirst, 110), cold: Math.min(p.cold, 90) }); };
  for (let left = mins; left > 0; left -= 60) { gruel(); passTime(s, Math.min(60, left), { asleep: s.minute >= 1320 || s.minute < 360 ? [s.playerIdx] : [] }); }
  gruel();
}
function jailer(s, r, R) { for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (awake(n) && isGuard(s, i, n) && cheb(n, r.x, r.y) <= R) return i; } return -1; }

export function jailMenu(s) {
  const j = soc(s).jail; if (!j) return [];
  if (j.post) return [{ k: 'post', label: 'Tenir jusqu\'au soir' }];
  const p = getNpc(s, s.playerIdx, P), left = Math.max(1, j.until - s.day), due = jailMenu.due ? jailMenu.due(s) : 0;
  return [{ k: 'serve', label: due ? 'Attendre qu\'on vienne te chercher' : j.hang ? 'Attendre l\'aube, et la corde' : `Purger ta peine (${left} jour${left > 1 ? 's' : ''})` }, { k: 'wait', label: 'Attendre une heure' },
    { k: 'dig', label: `Creuser sous le mur (${j.dig}/${LAW.dig}) — ${jailer(s, roomById(j.rid), 6) >= 0 ? 'on marche dans le couloir' : 'tout dort'}` }, { k: 'break', label: 'Briser le mur', off: p.bodyFitness < LAW.strong && p.level < 6 }, ...(jailMenu.more ? jailMenu.more(s, j) : [])]; // travailler, racheter (law_pay.js)
}

function leave(s, how) { // sortie de geôle : libéré (affaires rendues, dossier clos) ou évadé (affaires perdues, tête mise à prix)
  const S = soc(s), j = S.jail, r = roomById(j.rid), e = ext(s, s.playerIdx), p = getNpc(s, s.playerIdx, P);
  const c = how === 'free' ? freeNear(s, r.out[0], r.out[1]) : freeNear(s, r.x - r.d[0] * 2, r.y - r.d[1] * 2);
  setNpc(s, s.playerIdx, { gridX: c[0], gridY: c[1], bitFlags: p.bitFlags & ~FL.PRISON, fatigue: how === 'free' ? 0 : Math.min(255, p.fatigue + 40) });
  S.jail = null;
  if (how === 'free' && j.hang) return hang.hero(s, j); // condamné : à l'aube, la corde (theft_law.js)
  if (how === 'free') {
    if (j.fr !== undefined) clear(s, j.fr, true); // jugé au bourg voisin (trial_me.js) : quitte là où il a fauté
    for (const k in j.st) { if (k[0] === '@') e.gear.weapon = k.slice(1); else e.inv[k] = (e.inv[k] | 0) + j.st[k]; }
    clear(s, j.tn, true); s.events.push({ t: 'released', town: j.tn, tick: s.tick });
    return { text: 'On te rend tes affaires. Tu as payé ta dette.', close: true };
  }
  known(s, 'jailbreak', j.tn); S.halt = s.tick + LAW.cool;
  if (how === 'break') for (let i = 0; i < s.npcCount; i++) { const n = getNpc(s, i, N); if (awake(n) && isGuard(s, i, n) && cheb(n, r.x, r.y) <= 12) chase(s, i); }
  s.events.push({ t: 'jailbreak', town: j.tn, how, x: c[0], y: c[1], tick: s.tick });
  return { text: how === 'dig' ? 'La terre cède. Tu rampes dehors, sans arme, dans la nuit.' : 'Le mur s\'effondre dans un fracas. Cours !', close: true };
}

export function jailChoose(s, k) {
  const j = soc(s).jail; if (!j) return { text: '', close: true };
  const r = roomById(j.rid), p = getNpc(s, s.playerIdx, P);
  const due = jailMenu.due ? jailMenu.due(s) : 0;
  if (k === 'post' || k === 'eve') { if (k === 'post') pass(s, Math.max(10, 1110 - s.minute)); return soc(s).jail ? leave(s, 'free') : { text: 'On te détache, on te rend tes affaires.', close: true }; } // le pilori, jusqu'à 18 h 30
  if (j.mt !== undefined && k !== 'dig' && k !== 'break') { if (k === 'out' || !due) return { text: '', close: true }; pass(s, k === 'wait' ? Math.min(60, due) : due); return { text: k === 'wait' ? 'Une heure passe.' : 'Des pas dans le couloir. On vient te chercher.', close: true }; } // jugé, ou pendu, à son heure (trial_me.js)
  if (k === 'serve') { pass(s, Math.max(60, (j.until - s.day) * 1440 - s.minute + 360)); return leave(s, 'free'); }
  if (k === 'wait' || k === 'out') { if (k === 'wait') pass(s, 60); return s.day >= j.until && s.minute >= 360 ? leave(s, 'free') : { text: k === 'out' ? '' : 'Une heure passe. Les murs suintent.', close: true }; } // 'out' : peine purgée (society.js)
  if (k === 'dig') {
    if (jailer(s, r, 6) >= 0) { j.dig = 0; j.until++; pass(s, 30); return { text: 'Le geôlier t\'a entendu gratter. Un jour de plus, et le trou est rebouché.', close: true }; }
    pass(s, 60); setNpc(s, s.playerIdx, { fatigue: Math.min(255, getNpc(s, s.playerIdx, P).fatigue + 30) });
    return ++j.dig >= LAW.dig ? leave(s, 'dig') : { text: 'Tu grattes la terre sous la paillasse, une heure durant. Personne n\'a rien entendu.', close: true };
  }
  if (k === 'break') { if (p.bodyFitness < LAW.strong && p.level < 6) return { text: 'Tu n\'as pas la force.', close: true }; setNpc(s, s.playerIdx, { hp: Math.max(1, p.hp - 8) }); return leave(s, 'break'); }
  return (jailChoose.more && jailChoose.more(s, k, j)) || { text: '', close: true };
}

// Chaque aube : les petites fautes s'oublient (3 jours pour un tapage, 10 pour un vol), jamais le sang.
export function stepJusticeDay(s) {
  const S = soc(s); let hot = 0;
  for (const k in S.law) { const L = S.law[k], f = LAW.forget[L[0]]; if (L[0] && f && s.day - L[2] >= f) { L[0] = 0; L[1] = 0; L[4] = 0; } if (!L[0] && !L[4] && !(L[3] >= s.day)) delete S.law[k]; else if (L[0]) hot++; }
  if (!hot && s.playerIdx >= 0) { const p = getNpc(s, s.playerIdx, P); if (p.bountyOrDebt > 0) setNpc(s, s.playerIdx, { bountyOrDebt: Math.max(0, p.bountyOrDebt - 5) }); }
  return hot;
}

jailChoose.leave = leave; jailChoose.pass = pass; jailChoose.clear = clear; stepJustice.chase = chase; stepJustice.freeNear = freeNear; // pour la chasse à l'homme (manhunt.js)
