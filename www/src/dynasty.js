// www/src/dynasty.js — Mort définitive et succession (pur, headless). Le héros meurt comme n'importe qui ; la partie, elle, continue :
// le joueur reprend la main d'un des siens (conjoint, enfant adolescent ou adulte, apprenti du fief, compagnon fidèle), qui reste la
// personne qu'il était (son niveau, son corps, sa bourse, sa réputation), ou d'un inconnu qui débarque dans le même royaume.
// Le mort laisse une trace : sa dépouille garde son sac et son cuivre (à aller reprendre, ou à laisser aux rôdeurs), une tombe porte
// son nom, la lignée s'écrit dans le Livre (s.settings.line) et la rumeur de sa mort court les tavernes (eventLog).
import { MATH_CAPS, LOCATIONS } from './data_world.js';
import { getNpc, setNpc, nextItemUid } from './state.js';
import { nameOf } from './interact_npc.js';
import { dropAt } from './ground.js'; import { roomAt } from './interiors.js';
import { startLife } from './hero_start.js'; import { wakeUp } from './rest.js'; import { startScene } from './start_scene.js'; import { release } from './zone_ledger.js'; import { KINDS } from './nemesis_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const TIES = Object.freeze({ spouse: ['Conjoint', 'veuf'], child: ['Enfant', 'héritier'], apprentice: ['Apprenti', 'successeur'], companion: ['Compagnon', 'compagnon'], stranger: ['Inconnu', 'vagabond'] });
const WHY = { hunger: 'de faim', thirst: 'de soif', cold: 'de froid', bleed: 'vidé de son sang', ill: 'de maladie', wild: 'sous les crocs d\'une bête', combat: 'les armes à la main', fall: 'd\'une chute', gallows: 'au bout d\'une corde' };
const LOYAL = 110; // loyauté à partir de laquelle un compagnon reprend le flambeau
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const alive = (s, i) => i != null && i >= 0 && i < s.npcCount && !!(getNpc(s, i, O).bitFlags & FL.ALIVE) && !(O.bitFlags & FL.BEAST);
export const heroName = (s, i) => (s.ext[i] && s.ext[i].name) || nameOf(getNpc(s, i, O), s.ext[i]);

// Cause de la mort en clair, d'après l'événement 'death' ({ cause, why }) : « de soif », « les armes à la main »…
export const whyText = (ev) => WHY[(ev && (ev.why || (ev.cause === 'wild' ? 'wild' : ev.cause === 'needs' ? 'hunger' : ''))) || 'combat'] || WHY.combat;

// Ceux qui peuvent reprendre le flambeau, dans l'ordre de la coutume : [{ idx, tie, name, level, stage }]. Vide = il ne reste qu'un inconnu.
export function heirs(s, dead = s.playerIdx) {
  const e = s.ext[dead] || {}, out = [], seen = new Set([dead]);
  const add = (i, tie, minStage) => { if (!alive(s, i) || seen.has(i) || (O.ageLife & 7) < minStage) return; seen.add(i); out.push({ idx: i, tie, name: heroName(s, i), level: O.level, stage: O.ageLife & 7 }); };
  add(e.spouse, 'spouse', 3);
  for (const c of e.children || []) add(c, 'child', 2); // adolescent ou adulte
  for (const d of s.domains) if (d.owner === dead) for (const m of d.employees) add(m.idx, 'apprentice', 3);
  for (let k = 0; k < s.ext.length; k++) { const q = s.ext[k]; if (q && q.follow && alive(s, k) && O.loyalty >= LOYAL) add(k, 'companion', 3); }
  return out;
}

function nearestLoc(x, y) { let best = LOCATIONS[0], bd = 1e9; for (const l of LOCATIONS) { const d = Math.hypot(l.x - x, l.y - y); if (d < bd) { bd = d; best = l; } } return best.key; }

// Le héros vient de mourir : sa dépouille garde ses biens, une tombe porte son nom, la lignée et la rumeur s'écrivent. Idempotent.
// Retourne la notice { n nom, s statut, d jour, yr an, w cause, g génération, x, y }.
export function bury(s, dead, ev) {
  const e = ext(s, dead), L = s.settings.line || (s.settings.line = []);
  if (s.settings.dead && s.settings.dead.i === dead) return L[L.length - 1];
  const n = getNpc(s, dead, N), gen = (e.generation | 0) + 1, name = heroName(s, dead);
  const rec = { n: name, s: e.status || 'vagabond', d: s.day, yr: s.year, w: whyText(ev), g: gen, x: n.gridX, y: n.gridY };
  L.push(rec); if (L.length > 12) L.shift();
  const inv = {}; for (const k in e.inv) if (e.inv[k] > 0) inv[k] = e.inv[k];
  if (n.copper > 0) inv.copper = n.copper;
  dropAt(s, n.gridX, n.gridY, inv, { title: 'Dépouille de ' + name, keep: 1 }); // ses biens l'attendent là, tant qu'on ne les a pas repris (ground.js)
  const hr = roomAt(n.gridX, n.gridY); let [gx, gy] = hr && hr.out ? hr.out : [n.gridX, n.gridY]; // la pierre se dresse à côté du corps, sur une case libre ; mort chez quelqu'un, devant la maison
  for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) if (s.blocked && !roomAt(gx + dx, gy + dy) && !s.blocked(gx + dx, gy + dy)) { gx += dx; gy += dy; break; }
  s.structures.push({ uid: nextItemUid(s), kind: 'grave', x: gx, y: gy, text: epitaph(rec), hp: 1, max: 1, dt: 0, broken: false });
  e.inv = {}; e.gear = { weapon: 'fists', armor: null }; e.belt = [null, null];
  setNpc(s, dead, { copper: 0, carryGrams: 0, bitFlags: n.bitFlags & ~(FL.ASLEEP | FL.COMBAT) });
  (s.eventLog || (s.eventLog = [])).push({ t: 'crisis', crisis: 'mort_de_' + name.replace(/ /g, '_'), loc: nearestLoc(n.gridX, n.gridY), day: s.day, tick: s.tick });
  s.settings.dead = { i: dead, w: rec.w }; s.settings.camp = null; delete s.settings.nap;
  s.events.push({ t: 'buried', idx: dead, name, why: rec.w, gen, tick: s.tick });
  return rec;
}
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const epitaph = (r) => `${ROMAN[r.g] || r.g}. ${r.n}, ${r.s} — mort ${r.w}, jour ${r.d} de l'an ${r.yr}.`;
// La lignée, du plus ancien au plus récent (Livre Ancien, écran de succession).
export const lineage = (s) => (s.settings.line || []).map(epitaph);

function settle(s, dead, heir, tie) { // le flambeau passe : drapeaux, génération, statut, fin d'un combat où le nouveau héros n'est pas
  const d = getNpc(s, dead, N), h = getNpc(s, heir, O), eh = ext(s, heir), gen = (ext(s, dead).generation | 0) + 1;
  setNpc(s, dead, { bitFlags: d.bitFlags & ~FL.PLAYER });
  setNpc(s, heir, { bitFlags: (h.bitFlags | FL.PLAYER) & ~(FL.CIVIL | FL.ASLEEP | FL.FLEE | FL.EMPLOYEE), faction: 0, lanOwner: d.lanOwner, posture: 0 });
  s.playerIdx = heir; if (s.wt) s.wt.nvt = s.wt.nvq = s.wt.les = null; s._th = s._thd = null; // ce que le mort avait dit à chacun ne vaut pas pour lui (tid_known.js, talk_thread.js), ni ses souvenirs (lessons.js)
  Object.assign(eh, { generation: gen, kit: 2, name: eh.name || heroName(s, heir), status: eh.status || TIES[tie][1], belt: eh.belt || [null, null] });
  release(s, heir); delete eh.follow; delete eh.order; delete eh.stance; delete eh.hired; delete eh.work; delete eh.wf; if (eh.job === 'merc') for (const k of ['mcTo', 'grp', 'lead', 'den', 'hearth', 'job', 'was']) delete eh[k];
  const P = s.w && s.w.pw; if (P) { delete P.hs; if (tie === 'stranger') delete P.hr; else for (const id in P.hr || {}) { const r = P.hr[id]; r[0] >>= 1; r[3] = Math.min(r[3], 1); } } // la confiance des maires s'hérite de moitié ; un inconnu repart de rien
  const M = s.w && s.w.mc; if (M && M.he) { const r = s.w.cz && s.w.cz.g[M.he[0]]; if (r) r.c += M.he[2]; delete M.he; } // sa solde due reste à la bourse ; l'engagement du mort chez les mercenaires ne lie pas son héritier (merc_talk.js)
  const g = eh.gear || (eh.gear = { weapon: 'fists', armor: null }); eh.inv = eh.inv || {}; // ce qu'il porte entre dans son sac (inventory.js : l'objet équipé y reste, marqué)
  for (const k of ['weapon', 'armor', 'off', 'head', 'bag']) { if (g[k] === undefined && k !== 'bag') g[k] = null; if (g[k] && g[k] !== 'fists' && !(eh.inv[g[k]] > 0)) eh.inv[g[k]] = 1; }
  if (s.combat && !s.combat.slots.includes(heir)) { s.combat.over = true; s.combat = null; s.events.push({ t: 'combat_end', rounds: 0, tick: s.tick }); }
  if (gen >= 2 && tie !== 'stranger') s.milestones |= 128; // troisième du même sang ou de la même maison
  delete s.settings.dead; s.settings.wp = null; wakeUp(s); // quittée devant l'écran de succession, la partie avait pu rendormir les siens : l'héritier et eux sont debout
  s.graceT = s.tick + 30; // trois secondes pour reprendre ses esprits (rest.js)
  s.events.push({ t: 'succession', from: dead, to: heir, tie, gen: gen + 1, tick: s.tick });
  return gen + 1;
}

// Un des siens reprend le flambeau. Il hérite du fief, des objets forgés au nom du mort, de la carte et du Livre ; pas de sa bourse
// ni de son sac, restés sur la dépouille. Les habitants se souviennent à moitié (le nom), les rancunes s'éteignent avec le mort.
export function succeed(s, dead, heir, tie = 'companion') {
  if (!alive(s, heir) || heir === dead) return { ok: false, reason: 'heir' };
  const e = ext(s, dead), eh = ext(s, heir);
  for (const d of s.domains) if (d.owner === dead) { d.owner = heir; d.employees = d.employees.filter((m) => m.idx !== heir); }
  for (const it of s.items) if (it.owner === dead) it.owner = heir;
  if (eh.spouse === dead) { eh.spouse = null; setNpc(s, heir, { bitFlags: getNpc(s, heir, O).bitFlags & ~FL.MARRIED }); eh.status = 'veuf'; }
  if (tie === 'child' && !eh.children) eh.kin = undefined;
  for (let i = 0; i < s.npcCount; i++) {
    const q = s.ext[i]; if (!q) continue;
    if (q.op) q.op = Math.trunc(q.op / 2);
    if (q.feud) delete q.feud;
    if (q.follow && i !== heir && alive(s, i)) setNpc(s, i, { loyalty: Math.max(0, O.loyalty - 20) }); // les autres suivent encore, ébranlés
    if (q.affection && q.affection[dead]) delete q.affection[dead];
  }
  setNpc(s, heir, { bountyOrDebt: 0 }); // la prime visait le mort
  if (!e.name) e.name = heroName(s, dead);
  return { ok: true, heir, gen: settle(s, dead, heir, tie), tie };
}

// Personne pour reprendre le flambeau (ou le joueur le préfère) : un inconnu débarque dans le même royaume, les mains vides. Le monde,
// lui, n'a rien oublié de ce qui s'est passé ; mais l'inconnu ne connaît ni la carte, ni les gens, et l'escouade du mort se disperse.
export function newSurvivor(s, hero, dead = s.playerIdx) {
  const gen = (ext(s, dead).generation | 0) + 1;
  for (let i = 0; i < s.npcCount; i++) {
    const q = s.ext[i]; if (!q) continue;
    delete q.op; delete q.feud; delete q.gift; if (q.nm && (KINDS[q.nm[3]] || KINDS[0]).past) { delete q.nm; s._nmi = null; } // la mère du mort n'est pas la sienne (dream_mem.js)
    if (q.tamed) { delete q.tamed; delete q.follow; }
    if (q.follow) { delete q.follow; delete q.order; q.hired = 0; if (alive(s, i)) setNpc(s, i, { faction: 1, bitFlags: O.bitFlags | FL.CIVIL }); }
  }
  for (const d of s.domains) if (d.owner === dead) d.owner = -1; // fief sans maître : il reste debout, à qui saura le reprendre
  const was = s.playerIdx; s.playerIdx = -1;
  const p = startLife(s, hero, gen);
  if (p < 0) { s.playerIdx = was; return { ok: false, reason: 'cap' }; }
  startScene(s); startScene.late(s); startScene.winter(s); ext(s, p).nosac = 1; // ce que ce départ-là trouve autour de lui ; l'hiver, haillons doublés et feu tout près (start_scene.js)
  s.playerIdx = was;
  s.fog.fill(0); if (s.fogx) s.fogx.clear(); if (s.w) delete s.w.zs; s.pins.length = 0; s.guide = { herb: 0, beast: 0, fauna: 0 }; s.quests = (s.quests || []).filter((q) => q.done);
  const B = s.w && s.w.lgd; if (B) for (const q of [...B.L, ...B.K]) { // ni les pistes, ni le nom des grandes bêtes
    delete q.z; delete q.nm; delete q.kn; if (B.K.includes(q)) delete q.h; for (const r of q.g || []) r.length = 4; const e = s.ext[q.i]; if (e && e.lgd > 1) e.lgd = 1;
  }
  return { ok: true, heir: p, gen: settle(s, dead, p, 'stranger'), tie: 'stranger' };
}
