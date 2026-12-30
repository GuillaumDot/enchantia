// www/src/mind.js — Le cerveau commun des habitants (pur, 0 DOM/Three/aléa) : ce que le héros peut faire, un habitant le peut.
// Chaque minute de jeu, une tranche d'habitants réfléchit (chacun toutes les 30 minutes environ, jamais en dormant) : mind_goals
// choisit un but selon son corps, son métier, sa bourse, son caractère et ce que le monde lui offre, mind_verbs l'exécute avec
// les gestes du héros. Niveau de détail : près du héros la routine le fait marcher case par case (npc_routine.drive) et l'on voit
// ses gestes ; au loin, la marche et les actes se résument minute par minute, mais leurs effets sont les mêmes (l'arbre tombe, la
// bourse change de main, le loup meurt). Budget : une tranche de npcCount / 30 réflexions par minute, et les plans en cours.
// État transitoire s.mind[idx] (jamais sauvegardé : après un chargement, chacun refait son choix) ; seul le carnet s.w.af reste.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { realX } from './fold.js';
import { npcRole } from './npc_look.js';
import { scheduleAct, stepNpcRoutines } from './npc_routine.js';
import { reactOf } from './npc_react.js';
import { questOffer } from './quests.js';
import { npcChoose, nameOf } from './interact_npc.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { waypoint } from './mind_go.js';
import { takenBy, npcDrop, npcQuestLine, claim, unclaim } from './npc_quests.js';
import { loadMindLinks } from './mind_links.js';
import { stockShop } from './economy.js';
import { setCell } from './grid.js';
import { useLine } from './need_use.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = {};
export const MIND = Object.freeze({ think: 30, life: 1080, hops: 4 });
const SKIP = FL.BEAST | FL.PLAYER | FL.HOSTILE | FL.COMBAT | FL.PRISON | FL.FLEE | FL.EMPLOYEE | FL.DEAD;
const KIND = { guard: 'guard', scout: 'roamer', hunter: 'roamer', child: 'child' }; // emploi du temps (comme npc_routine)
const URGENT = { eat: 1, heal: 1 };
const HERBS = ['yarrow', 'sage', 'moss', 'nightshade', 'wolfsbane', 'mandrake', 'saffron', 'ember_root'];
const LINE = { eat: 'J\'ai le ventre creux. Je vais manger un morceau.', heal: 'Je suis mal en point : je vais me faire soigner.', sell: 'Je vais vendre ce que j\'ai rapporté.',
  learn: 'Je vais prendre une leçon. On n\'en sait jamais assez.', pray: 'Je vais prier au temple.', alms: 'Je donne une pièce à plus pauvre que moi.', beg: 'Je cherche une âme charitable.',
  tool: 'Il me faut un couteau : je passe chez le forgeron.', arms: 'Je vais chez le meilleur forgeron : il me faut une vraie lame.' };

const actOf = (s, i, n, e) => scheduleAct(KIND[npcRole(n, e)] || 'civil', s.minute, i, s.seed | 0, s.weather | 0);
function able(s, i, n, e) { // peut-il décider de quelque chose de lui-même ?
  return !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & SKIP) && (n.ageLife & 7) >= 3 && !!e && !e.follow && !e.tamed && e.cart === undefined
    && !(s.arrest && s.arrest.by === i) && !(s.th && s.th[i] && s.th[i].st >= 2) && !reactOf(s, i);
}

// Branche le cerveau sur un monde (neuf ou rechargé) : routine, quêtes du héros, dialogues, voisins. Sans effet la deuxième fois.
export function installMind(s) {
  if (s.mindOn) return s;
  s.mind = []; s.mindSet = new Set(); s.mindCur = 0;
  stepNpcRoutines.drive = driveNpc; stepNpcRoutines.hold = (s2, i) => !!(s2.mind && s2.mind[i]);
  questOffer.taken = (s2, id) => !!takenBy(s2, id); // une demande prise par un habitant n'est plus offerte au héros
  npcChoose.doing = mindLine;
  loadMindLinks();
  s.mindOn = true;
  return s;
}

function end(s, i, m, ok, why = '') {
  if (m.q && !m.q.done) npcDrop(s, m.q, getNpc(s, i, N).bitFlags & FL.ALIVE ? 2 : 3);
  delete s.mind[i]; s.mindSet.delete(i); unclaim(s, i); if (!ok) chooseGoal.mem(s, i)['f' + m.k] = s.day * 1440 + s.minute; // manqué : il passe à autre chose quelques heures
  s.events.push({ t: 'mind_end', idx: i, k: m.k, ok: !!ok, at: ok ? '' : why || (m.S[m.si] || {}).k || '', tick: s.tick });
}

function advance(s, i, m, now) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (stepMind.hold && stepMind.hold(s, i)) { m.born++; return; } // il arrête une charrette, ou il est à bord : son but l'attend
  if (!able(s, i, n, e) || now - m.born > m.life) return end(s, i, m, false, now - m.born > m.life ? 'age' : 'off');
  if (e.lg || e.dn || (!URGENT[m.k] && /^(sleep|wake)$/.test(actOf(s, i, n, e)))) { m.born++; return; } // la nuit, on s'arrête (au loin : sur place ; près du héros : drive le fait asseoir) ; la nuit ne vieillit pas le plan
  for (let h = 0; h < MIND.hops; h++) {
    const st = m.S[m.si]; if (!st) return end(s, i, m, true);
    const r = runStep(s, i, m, st, now);
    if (r === 0) return;
    if (r < 0) return end(s, i, m, false);
    stepMind.next(m, r === 2 ? m.S.findIndex((x) => x.k === 'turn') : m.si + 1);
    if (m.si < 0) return end(s, i, m, false);
  }
}

function think(s, i, now) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (!able(s, i, n, e) || n.bitFlags & FL.ASLEEP || e.lg || e.dn) return;
  const act = actOf(s, i, n, e); if (act === 'sleep' || act === 'wake') return;
  const g = chooseGoal(s, i, act); if (!g || (chooseGoal.stay && chooseGoal.stay(s, i, act, g)) || (!URGENT[g.k] && stepMind.site && stepMind.site(s, i))) return; // un marchand qui sert reste à son étal (stall_life.js)
  if (g.mem) chooseGoal.mem(s, i)[g.mem] = s.day;
  s.mind[i] = { k: g.k, S: g.S, si: 0, born: now, life: Math.max(MIND.life, Math.round((g.min | 0) * 1.5)), j: g.j, tg: undefined }; // une longue route a droit à plus de temps
  s.mindSet.add(i); if (g.k === 'quest') claim(s, getNpc(s, g.j, G).entityId, i);
  s.events.push({ t: 'mind', idx: i, k: g.k, tick: s.tick });
}

// Nouveau jour : l'étal de la veille est remballé dans le stock du bourg (il se regarnit à la première vente, comme avant), les dates
// échues s'effacent (toujours comparées au jour courant), le front de taille des habitants est déblayé au bout de 6 jours (la
// roche se retaille) : la sauvegarde ne grossit pas avec les années.
function tidy(s) {
  const mk = npcChoose.market, z = {};
  s.ext.forEach((e, j) => {
    if (!e) return;
    if (e.shopDay < s.day) { const r = npcChoose.roleOf(s, j), st = mk && mk.STOCK[r]; if (st && e.inv && e.town !== undefined) { for (const k in r === 'merchant' ? e.inv : st) z[k] = 0; stockShop(s, j, z); for (const k in z) { if (!(e.inv[k] > 0)) delete e.inv[k]; delete z[k]; } if (npcChoose.no) npcChoose.no.clear(s, j, st); } delete e.shopDay; } // le marchand revend aussi au bourg ce qu'il a racheté ; le trop-plein sans filière part avec les colporteurs (refuse_life.js)
    if (e.qNo < s.day) delete e.qNo; if (e.questDay < s.day) delete e.questDay;
    if (e.inv && !e.follow && j !== s.playerIdx) for (const h of HERBS) if (e.inv[h] > 0) { e.inv.herb = (e.inv.herb | 0) + e.inv[h]; delete e.inv[h]; } // pour un habitant, une simple herbe (l'herbier reste au héros)
  });
  for (const k in s.cut || {}) { const c = s.cut[k]; if (c[0] === 'rubble' && c[3] && s.day - c[3] >= 6) delete s.cut[k]; }
  const g = s.grid; if (g && g.edits) for (const k of [...g.edits.keys()]) setCell.tidy(g, (k >>> 16) << 16 >> 16, (k & 0xffff) << 16 >> 16); // arbre ou buisson repoussé : la retouche s'oublie
}

// À chaque pas de simulation (sim_core) ; ne travaille qu'au changement de minute. Retourne le nombre de plans en cours.
export function stepMind(s, clk) {
  if (!clk || !s.mindOn || s.playerIdx < 0) return 0;
  if (clk === 2) tidy(s);
  const now = s.day * 1440 + s.minute;
  for (const i of s.mindSet) advance(s, i, s.mind[i], now);
  const k = Math.ceil(s.npcCount / MIND.think);
  for (let c = 0; c < k; c++) { const i = s.mindCur = ((s.mindCur | 0) + 1) % s.npcCount; if (!s.mind[i]) think(s, i, now); }
  return s.mindSet.size;
}

stepMind.hold = null; // (s, i) -> son but est suspendu (cart_flag.js)
stepMind.site = null; // (s, i) -> il est d'une équipe, à l'heure du chantier : ses courses attendent le soir (work_crew.js)
stepMind.due = null; // (s, i) -> on l'attend tantôt sur la place : il ne part pas au loin (moot_go.js)
stepMind.next = (m, si = m.si + 1) => { m.si = si; m.t = 0; m.hot = 0; m.c = null; m.a = null; m.tg = undefined; m.wait = 0; m.tx = undefined; m.wp = null; m.bd = undefined; }; // à l'étape si, table rase

// Branché sur la routine (bulle du héros) : où marcher pour son but, ou null (l'emploi du temps reprend la main).
export function driveNpc(s, i, n, r, act) {
  const x = driveNpc.more ? driveNpc.more(s, i, n, r, act) : null; if (x) return x; // le jeu des enfants, le voleur qui file, celui qui le poursuit (sneak_life.js)
  const m = s.mind && s.mind[i]; if (!m) return null;
  const e = s.ext[i] || {}, h = e.home || [r.hx, r.hy];
  if ((act === 'drink' || (act === 'serve' && r.cer)) && !URGENT[m.k]) return null; // l'office, l'audience (hall_life.js), son soir à la taverne (habits.js) : ce qui n'est pas pressé attendra demain
  if (act === 'sleep' || act === 'wake') return URGENT[m.k] || Math.hypot(realX(n.gridX) - h[0], n.gridY - h[1]) < 30 ? null : { act: 'rest', tx: n.gridX, ty: n.gridY }; // loin de chez lui : il veille sur place
  const D = m.t && (m.tx === undefined || Math.max(Math.abs(n.gridX - m.tx), Math.abs(n.gridY - m.ty)) <= (m.tr | 0)) ? driveNpc.at(s, m, n) : null; if (D) return D; // à pied d'œuvre : il reste sur sa case, tourné vers l'autre ou la chose, au lieu de le pousser
  if (m.tx === undefined) return { act: 'work', tx: n.gridX, ty: n.gridY };
  const w = m.wp, by = w ? Math.max(Math.abs(n.gridX - w[0]), Math.abs(n.gridY - w[1])) : 9; // une étape est passée dès qu'il la touche : quelqu'un peut s'y tenir (npc_path.settle)
  if (!w || m.wk !== m.tx * 4096 + m.ty || by === 0 || (by === 1 && Math.max(Math.abs(m.tx - w[0]), Math.abs(m.ty - w[1])) > 2)) { m.wp = waypoint(s, n, m.tx, m.ty); m.wk = m.tx * 4096 + m.ty; }
  return { act: 'work', tx: m.wp[0], ty: m.wp[1], fx: m.c ? m.c[0] : undefined, fy: m.c ? m.c[1] : undefined };
}

driveNpc.more = null; // (s, i, n, r, act) -> { act, tx, ty, fx, fy } ou null

// L'étape en cours sur place : with (l'habitant à qui il a affaire, -1 sinon) et verb (ce qu'il fait), pour que son corps joue un client,
// un bûcheron, un fidèle, et non son métier (gesture.richClip, duo_near.js).
const FACES = /^(buy|sell|order|heal|learn|alms|nurse|beg|shop|turn|ask|stall|swap|repay|parley|report)$/, TO = /^(ask|swap|repay)$/;
driveNpc.at = (s, m, n) => {
  const st = m.S && m.S[m.si]; if (!st) return null;
  const j = !FACES.test(st.k) ? -1 : st.k === 'turn' ? (m.q ? m.q.idx : -1) : TO.test(st.k) ? st.to : m.tg ?? -1, o = j >= 0 ? getNpc(s, j, G) : null, c = o ? [o.gridX, o.gridY] : m.c;
  return { act: 'work', tx: n.gridX, ty: n.gridY, fx: c ? c[0] : undefined, fy: c ? c[1] : undefined, with: j, verb: st.o || st.k };
};

// Ce que l'habitant dirait de ce qu'il fait (1re personne), ou '' s'il suit simplement sa journée.
export function mindLine(s, i) {
  const m = s.mind && s.mind[i]; if (!m) return '';
  if (m.k === 'quest') { if (m.q) return npcQuestLine(s, m.q); const g = m.j >= 0 ? getNpc(s, m.j, G) : null; return g ? `${nameOf(g, s.ext[m.j])} a besoin d'un coup de main : je vais le voir.` : ''; }
  if (m.k === 'nurse') { const j = m.S[0].to; return `Je vais au chevet de ${nameOf(getNpc(s, j, G), s.ext[j])}.`; }
  if (m.k === 'use') return useLine(s, i); // réparer sa maison, se loger, soigner (need_use.js)
  return LINE[m.k] || (mindLine.more ? mindLine.more(s, i, m) : '');
}
mindLine.more = null; // expédition, vendetta, apprentissage (life_tick)
// Seule façon de poser une phrase par-dessus les autres : une fois par chaîne, même au deuxième monde de la page (jamais de boucle) ; f appelle f.prev.
mindLine.chain = (f) => { let q = mindLine.more; while (q && q !== f) q = q.prev; if (!q) { f.prev = mindLine.more; mindLine.more = f; } };
// Plan en cours de i (lecture pour les tests et l'interface), ou null.
export const mindOf = (s, i) => (s.mind && s.mind[i]) || null;
