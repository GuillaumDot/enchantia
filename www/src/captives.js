// www/src/captives.js — Un vaincu qu'on emmène (pur, 0 DOM/Three/aléa hors s.rng). Lié d'une corde (ou de ce qu'on a), il marche derrière qui
// l'a pris ; on l'interroge, on le livre à la garde contre une prime, on lui rend sa liberté pour de l'argent ou pour rien, on lui propose de
// se battre à ses côtés. Un nœud se défait : la nuit, quand on le perd des yeux, quand la corde n'en est pas une. Les gardes font de même
// des brigands qu'ils ont couchés : ils les mènent à la geôle. Le héros pris, lui, c'est defeat.js.
//   ext[i].bd = [qui le tient, jour, solidité 1..3, hostile avant 0|1, refus de parler]   ext[i].go = 1 (hors de la routine)
//   bind(s, by, t)   unbind(s, t, why)   stepCaptives(s, clk) (sim_core)   capChoices / capChoose (dialogue)   findBeaten / useBeaten (gameplay)
// Événements : 'bound' {idx, by, q, w}, 'unbound' {idx, by, k: 'slip' | 'free' | 'paid' | 'join' | 'law', c}.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { fall, isDown } from './combat_body.js'; import { staggered } from './combat_env.js';
import { koNow } from './afflict.js';
import { inParty, sideOf, SIDE } from './relations.js';
import { traitsOf } from './hero_traits.js';
import { stepSquad, mates } from './squad.js';
import { memoChoices } from './interact_memo.js';
import { npcSentence, watchNear, isWatch } from './law_npc.js';
import { townWage } from './economy.js';
import { groupsOf, recOf } from './causes.js';
import { tellDen } from './lore.js';
import { addOpinion, opinionOf } from './npc_bonds.js';
import { note } from './nemesis.js';
import { commit } from './repute.js';
import { hunt } from './pursuit.js';
import { roomAt } from './interiors.js';
import { placeNear } from './tidings.js';
import { cellNear } from './theft_law.js';
import { takedown } from './takedown.js';
import { bookMoot } from './moot.js';
import { arrest } from './law_hunt.js';
import { surfX } from './under.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, TIES = [['rope', 3], ['leather', 2], ['cloth', 2], ['bandage', 2]];
export const CAP = Object.freeze({ far: 16, walk: 4, slip: 0.025, night: 0.1, calm: 28800, run: 500, base: 8, lvl: 4, watch: 10, ask: 2, lead: 180 }); // cases où on le perd ; pas entre deux enjambées ; chance de filer par heure et par nœud qui manque ; la nuit ; trêve après la grâce ; course ; prime ; garde à portée de voix ; questions
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const ev = (s, t, x) => s.events.push(Object.assign({ t, tick: s.tick }, x));
export const boundTo = (s, i) => { const e = s.ext[i]; return e && e.bd ? e.bd[0] : -1; };
const list = (s) => { if (!s.bdl) { s.bdl = new Set(); for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].bd) s.bdl.add(i); } return s.bdl; }; // refaite au chargement, jamais sauvegardée
export const captivesOf = (s, by) => [...list(s)].filter((i) => boundTo(s, i) === by);

// Peut-on lier t ? '' oui. Il faut qu'il ne se défende plus : assommé, à terre, rendu, endormi, ou sonné et presque mort.
export function canBind(s, by, t) {
  const n = getNpc(s, t, B), cb = s.combat, e = s.ext[t] || {}; if (t === by || t === s.playerIdx || n.bitFlags & FL.BEAST || (n.ageLife & 7) < 3 || e.boss || e.bd || e.peer || inParty(s, t)) return 'who'; const dn = isDown(s, t); if (!dn && !(n.bitFlags & FL.ALIVE)) return 'who';
  if (!(dn || koNow(s, t) || n.bitFlags & FL.ASLEEP || (cb && cb.out && cb.out.has(t)) || (n.hp <= n.maxHp * 0.3 && cb && staggered(s, t)))) return 'fights'; return cheb(getNpc(s, by, A), getNpc(s, t, B)) > 1 ? 'far' : '';
}
// Le nœud : la meilleure attache du sac, sinon sa propre ceinture ; on lui prend l'arme de la main.
export function bind(s, by, t) {
  const why = canBind(s, by, t); if (why) return { ok: false, why }; const cb = s.combat, E = ext(s, by), e = ext(s, t), inv = E.inv || (E.inv = {}); let q = 1; for (const [k, v] of TIES) if (inv[k] > 0) { q = v; if (--inv[k] <= 0) delete inv[k]; break; }
  if (isDown(s, t)) { delete cb.down[t]; fall.rise(s, t, 0.12, by); } if (cb) { (cb.out || (cb.out = new Set())).add(t); if (cb.ko) delete cb.ko[t]; } if (e.ko > s.tick) ev(s, 'ko_wake', { idx: t, how: 'hand' }); delete e.ko; delete e.kk; delete e.prov; delete e.mount;
  const n = getNpc(s, t, B), w = e.gear && e.gear.weapon, arm = w && w !== 'fists' ? w : ''; if (arm) { const it = s.items && s.items.find((x) => x.owner === t && x.key === w); if (it) it.owner = by; else inv[w] = (inv[w] | 0) + 1; e.gear.weapon = 'fists'; }
  e.bd = [by, s.day, q, n.bitFlags & FL.HOSTILE ? 1 : 0, 0]; e.go = 1; e.calm = s.tick + CAP.calm; setNpc(s, t, { hp: Math.max(n.hp, Math.ceil(n.maxHp * 0.08)), bitFlags: n.bitFlags & ~(FL.HOSTILE | FL.ASLEEP | FL.FLEE), actionAnim: 0 });
  list(s).add(t); if (s.react) delete s.react[t]; if (s.rt) delete s.rt[t]; if (s.th) delete s.th[t]; hunt.off(s, t); if (by === s.playerIdx) note(s, t, 'humbled'); ev(s, 'bound', { idx: t, by, q, w: arm }); return { ok: true, q, w: arm };
}
export function unbind(s, t, why = 'free', c = 0) {
  const e = s.ext[t], b = e && e.bd; if (!b) return false; delete e.bd; delete e.go; list(s).delete(t); const n = getNpc(s, t, B), live = n.bitFlags & FL.ALIVE; if (live && b[3] && why !== 'join' && why !== 'law') setNpc(s, t, { bitFlags: n.bitFlags | FL.HOSTILE });
  e.calm = s.tick + (why === 'slip' ? CAP.run : CAP.calm); if (live && why === 'slip') (s.react || (s.react = {}))[t] = { act: 'shelter', t: s.tick + CAP.run, ...hunt.away(s, t, b[0]) }; if (s.rt) delete s.rt[t]; ev(s, 'unbound', { idx: t, by: b[0], k: why, c }); return true;
}

// À chaque pas : il suit qui le tient ; à chaque heure, son nœud tient ou non.
const SLY = { sly: 0.05, bold: 0.03, proud: 0.02, hot: 0.03, curious: 0.02 };
export function stepCaptives(s, clk = 0) {
  const L = list(s); if (!L.size) return 0; let k = 0;
  for (const t of [...L]) {
    const e = s.ext[t], n = Object.assign({}, getNpc(s, t, B)), by = boundTo(s, t); if (!e || !e.bd || !(n.bitFlags & FL.ALIVE)) { L.delete(t); if (e) { delete e.bd; delete e.go; } continue; } if (s.combat) continue;
    const p = Object.assign({}, getNpc(s, by, A)), gone = !(p.bitFlags & FL.ALIVE), in1 = !!roomAt(p.gridX, p.gridY) !== !!roomAt(n.gridX, n.gridY), d = cheb(p, n); if (gone || (d > CAP.far && !in1)) { unbind(s, t, 'slip'); k++; continue; } // resté dehors : attaché à la porte
    if (clk && s.minute % 60 === 7) { const dark = s.minute < 330 || s.minute >= 1260, r = (hash2D(t * 31 + s.day, s.minute, (s.seed ^ 0xb0d) >>> 0) >>> 0) % 1000 / 1000; if (r < (4 - e.bd[2]) * CAP.slip + (SLY[traitsOf(s, t).temper.k] || 0) + (dark && p.bitFlags & FL.ASLEEP ? CAP.night : 0) + (in1 ? 0.04 : 0)) { unbind(s, t, 'slip'); k++; continue; } }
    if (n.bitFlags & FL.ASLEEP && !(p.bitFlags & FL.ASLEEP)) setNpc(s, t, { bitFlags: n.bitFlags & ~FL.ASLEEP }); if (!in1 && d > 1 && (s.tick + t) % CAP.walk === 0) stepSquad.walk(s, t, p.gridX, p.gridY);
  }
  return k;
}

// Ce qu'on peut lui dire, tant qu'on le tient. Rien d'autre : ni commerce, ni service.
const guardOf = (s, i) => { const n = getNpc(s, i, B), tn = placeNear(n.gridX, n.gridY, 30); return tn >= 0 ? [watchNear(s, i, tn, CAP.watch), tn] : [-1, -1]; };
export function capChoices(s, i) {
  if (boundTo(s, i) !== s.playerIdx) return null; const e = s.ext[i], out = [], g = guardOf(s, i)[0]; if (g >= 0) out.push({ k: 'cap:law', label: 'La garde s\'occupera de toi.' });
  if (e.grp !== undefined && e.bd[4] < CAP.ask) out.push({ k: 'cap:ask', label: 'Où se cachent les tiens ?' }); out.push({ k: 'cap:pay', label: 'Ta liberté a un prix.' }, { k: 'cap:join', label: 'Bats-toi plutôt à mes côtés.' }, { k: 'cap:free', label: 'Va. Tu es libre.' }, { k: 'bye', label: 'Marche.' }); return out;
}
const TALKS = { gentle: 0.7, wary: 0.75, greedy: 0.6, thrifty: 0.6, sly: 0.5, dreamy: 0.6, curious: 0.5, jovial: 0.5, pious: 0.3, hot: 0.25, bold: 0.25, hardy: 0.25, proud: 0.15, stoic: 0.15, grim: 0.15, loyal: 0.05 };
const JOINS = { greedy: 0.45, jovial: 0.5, bold: 0.5, curious: 0.5, wary: 0.3, sly: 0.4, hardy: 0.35, thrifty: 0.3, dreamy: 0.4, gentle: 0.4, pious: 0.25, hot: 0.2, stoic: 0.2, proud: 0.1, grim: 0.08, loyal: 0.05 };
export function capChoose(s, i, k) {
  if (!k.startsWith('cap:') || boundTo(s, i) !== s.playerIdx) return null; const me = s.playerIdx, e = s.ext[i], n = Object.assign({}, getNpc(s, i, B)), tk = traitsOf(s, i).temper.k, o = k.slice(4);
  if (o === 'free') { note(s, i, 'spared'); addOpinion(s, i, 14); unbind(s, i, 'free'); return { text: tk === 'proud' || tk === 'hot' ? 'Je ne t\'ai rien demandé. … Merci quand même.' : 'Je n\'oublierai pas.', close: true }; }
  if (o === 'ask') {
    const p = (TALKS[tk] ?? 0.35) + (n.hp < n.maxHp * 0.3 ? 0.1 : 0) + e.bd[4] * 0.1; e.bd[4]++; if (s.rng() >= p) return { text: tk === 'loyal' ? 'Plutôt mourir.' : 'Tu perds ton temps.' }; const g = groupsOf(s, true).G.get(e.grp); if (!g) return { text: 'Les miens ? Il n\'en reste plus.' };
    return { text: tellDen(s, { x: surfX(g.x), y: g.y, kind: 'band' }) ? 'Bon, bon ! Je te le montre sur ta carte. Mais je n\'ai rien dit.' : 'Tu sais déjà où. Laisse-moi, maintenant.' };
  }
  if (o === 'pay') {
    const r = recOf(s, e.grp), own = n.copper | 0, box = Math.min(Math.floor(((r && r.c) | 0) * 0.3), CAP.base + n.level * 6), c = own + box; if (c < 3) return { text: 'Regarde-moi. Tu crois que j\'ai de quoi ?' };
    if (r && box) r.c -= box; const p = getNpc(s, me, A); setNpc(s, i, { copper: 0 }); setNpc(s, me, { copper: Math.min(65535, (p.copper | 0) + c) }); note(s, i, 'robbed'); unbind(s, i, 'paid', c); return { text: box ? `Tiens. Et les miens ajouteront ce qu'ils peuvent. ${c} cuivres. Tu me laisses filer ?` : `Prends. ${c} cuivres, c'est tout ce que j'ai.`, close: true };
  }
  if (o === 'join') {
    if (mates.full(s)) return { text: 'Tu as déjà trop de monde avec toi.' }; const p = (JOINS[tk] ?? 0.25) + Math.max(-0.3, Math.min(0.3, opinionOf(s, i) / 100)) + (getNpc(s, me, A).level - n.level) * 0.03 - (e.jo === s.day ? 1 : 0); e.jo = s.day;
    if (s.rng() >= p) return { text: 'Avec toi ? Après ça ? Non.' }; unbind(s, i, 'join'); delete e.grp; delete e.lead; e.follow = 1; e.order = 'follow'; e.hired = s.day; setNpc(s, i, { faction: 0, bitFlags: getNpc(s, i, B).bitFlags & ~(FL.CIVIL | FL.HOSTILE), loyalty: 90 }); addOpinion(s, i, 10); return { text: 'Tu te bats bien. D\'accord. Rends-moi de quoi me battre, et je te suis.', close: true };
  }
  if (o === 'law') return deliver(s, i, n);
  return null;
}
function deliver(s, i, n) { // le garde le prend, la caisse du bourg paie
  const [g, tn] = guardOf(s, i), me = s.playerIdx; if (g < 0) return { text: 'Aucun garde en vue.' }; const b = s.ext[i].bd, w = s.ext[i].wtd; if (!b[3] && !w && sideOf(s, i, n) !== SIDE.OUTLAW) { unbind(s, i, 'free'); commit(s, 'assault', n.gridX, n.gridY, { victim: i, wit: [g] }); return { text: 'Garde ! Cet homme m\'a enlevé !', close: true }; }
  const c = townWage(s, tn, CAP.base + n.level * CAP.lvl); if (c) setNpc(s, me, { copper: Math.min(65535, (getNpc(s, me, A).copper | 0) + c) }); unbind(s, i, 'law', c); addOpinion(s, g, 10); commit(s, 'help', n.gridX, n.gridY, {}); if (!w || !arrest(s, i, g, tn)) lead(s, i, tn, g); return { text: c ? `Le garde vous compte ${c} cuivres et l'emmène.` : 'Le garde l\'emmène. La caisse du bourg est vide : il vous doit une chope.', close: true };
}
// Mené à la geôle à pied, sous les yeux du bourg (trial_end.stepLed), ou jugé tout de suite s'il n'y a pas de cellule.
function lead(s, i, tn, g) {
  const r = cellNear(tn), n = getNpc(s, i, B); setNpc(s, i, { bitFlags: n.bitFlags & ~(FL.HOSTILE | FL.ASLEEP) }); s.ext[i].calm = s.tick + CAP.calm; if (!r || !r.out) return npcSentence(s, i, 'theft', tn, g);
  const T = bookMoot.tr(s); (T.led || (T.led = new Map())).set(i, { x: r.out[0], y: r.out[1], end: bookMoot.clock(s) + CAP.lead, cell: [tn, 6] }); ev(s, 'judged', { idx: i, law: 'theft', lvl: 2, town: tn, by: g }); return 2;
}
// Fin d'un combat : un garde encore debout lie les brigands couchés ou rendus près de lui (jamais ceux que le héros tient).
const given = (s, t) => (s._cap || []).some((c) => c[0] === t) || s.events.some((v) => v.t === 'yield' && v.idx === t && !v.no && v.to >= 0); // il s'est rendu : la loi le prend déjà (law_hunt.captureTap)
export function guardsBind(s, cb) {
  let k = 0; for (let a = 0; a < cb.n; a++) {
    const t = cb.slots[a], n = getNpc(s, t, B), e = s.ext[t] || {}; if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.BEAST || e.bd || e.boss || e.peer || inParty(s, t) || sideOf(s, t, n) !== SIDE.OUTLAW || !(koNow(s, t) || (cb.ko && cb.ko[t] > cb.round) || (cb.out && cb.out.has(t))) || given(s, t)) continue; const x = n.gridX, y = n.gridY, tn = placeNear(x, y, 30); if (tn < 0) continue;
    for (let b = 0; b < cb.n; b++) { const g = cb.slots[b], q = getNpc(s, g, A); if (g === s.playerIdx || !isWatch(s, g, q) || Math.max(Math.abs(q.gridX - x), Math.abs(q.gridY - y)) > 8) continue; delete e.ko; if (e.gear) e.gear.weapon = 'fists'; lead(s, t, tn, g); ev(s, 'bound', { idx: t, by: g, q: 3, w: '' }); k++; break; }
  } return k;
}

// Un vaincu assommé, à portée de main : le lier, le fouiller, l'achever (gameplay.findInteraction).
export function findBeaten(s, p) {
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(e.ko > s.tick) || i === s.playerIdx) continue; const n = getNpc(s, i, B); const why = canBind(s, s.playerIdx, i); if (cheb(n, p) > 1 || (why && !(e.peer && n.bitFlags & FL.ALIVE))) continue;
    const menu = why ? [] : [{ k: 'bind', label: 'Ligoter' }]; // un invité (ext.peer) ne se mène pas en laisse : la loi, elle, le tient (law_hunt.js)
    if ((n.copper | 0) > 0) menu.push({ k: 'rob', label: 'Prendre sa bourse' }); menu.push({ k: 'wake', label: 'Relever' }, { k: 'kill', label: 'Achever' }); return { kind: 'beaten', tier: 5, idx: i, label: 'À terre …', menu, dist: cheb(n, p), x: n.gridX, y: n.gridY, text: 'Il ne se défend plus. À vous de voir.' };
  } return null;
}
export function useBeaten(s, it, opt = 'bind') {
  const i = it.idx, me = s.playerIdx, n = Object.assign({}, getNpc(s, i, B)); if (opt === 'kill') { const r = takedown(s, me, i, 'kill'); return { ok: r.ok, text: r.ok ? 'C\'est fini pour lui.' : 'Pas maintenant.' }; }
  if (opt === 'rob') { const c = n.copper | 0; setNpc(s, i, { copper: 0 }); setNpc(s, me, { copper: Math.min(65535, (getNpc(s, me, A).copper | 0) + c) }); note(s, i, 'robbed'); ev(s, 'robbed', { idx: i, by: me, c, f: '', g: 0, how: 'beaten' }); return { ok: true, text: `+ ${c} cuivre${c > 1 ? 's' : ''}.` }; }
  if (opt === 'wake') { const e = ext(s, i); if (e.ko > s.tick) ev(s, 'ko_wake', { idx: i, how: 'hand' }); delete e.ko; e.calm = s.tick + CAP.calm; setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP, hp: Math.max(n.hp, Math.ceil(n.maxHp * 0.25)) }); note(s, i, 'helped'); addOpinion(s, i, 18); return { ok: true, text: 'Il se relève, vous regarde longuement, et s\'en va.' }; }
  const r = bind(s, me, i); return { ok: r.ok, text: !r.ok ? 'Impossible de le lier.' : (r.q > 2 ? 'La corde tient bon. Il vous suit.' : r.q > 1 ? 'Le lien est de fortune : gardez l\'œil sur lui.' : 'Sa ceinture pour tout lien : il filera à la première occasion.') };
}
memoChoices.held = capChoices; memoChoices.more.choose.unshift(capChoose);
