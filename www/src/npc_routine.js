// www/src/npc_routine.js — Routines PNJ façon Gothic : emploi du temps jour/nuit par rôle (dormir, travailler, manger, veillée,
// ronde, garde de nuit), ancres maison / travail / feu déterministes, marche case par case dans la bulle proche du joueur.
// Pur (0 DOM/Three/aléa) : le hors-champ reste au Worker (stepOffscreenLod1). État transitoire s.rt[idx], jamais sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { stepPath, occupied } from './npc_path.js';
import { reactOf } from './npc_react.js';
import { haulOf } from './haul.js';
import { roomAt } from './interiors.js'; import { realX, levelOf } from './fold.js';
import { roomEnter, roomStay, roomLeave, roomWalkUse } from './room_walk.js';
import { WATCH_SCHED, wardKind, isGuardKind, isSentryKind, dozing } from './ward.js';
import { postOf } from './ward_posts.js';
import { goUp } from './ward_wall.js';
import { guardStep } from './patrol.js'; import { downOf } from './balance.js'; import { slowOf } from './stance.js'; import { faunaOf } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, FAR = 5;
const BUSY = FL.PLAYER | FL.COMBAT | FL.PRISON | FL.FLEE | FL.DEAD | FL.CARCASS | FL.GHOST; // un fantôme n'a plus d'emploi du temps

// Emplois du temps : [heure de début, activité] (le décalage par PNJ évite les départs synchronisés).
const SCHED = {
  civil: [[0, 'sleep'], [6, 'wake'], [7, 'work'], [12, 'eat'], [13.5, 'work'], [18.5, 'social'], [22, 'sleep']],
  guard: [[0, 'watch'], [2, 'sleep'], [8, 'wake'], [8.5, 'drill'], [10, 'patrol'], [12, 'eat'], [13, 'patrol'], [19, 'social'], [21, 'watch']], // drill : l'exercice dans la cour (drill.js)
  roamer: [[0, 'sleep'], [6, 'wake'], [6.5, 'wander'], [12, 'eat'], [13, 'wander'], [19, 'social'], [22.5, 'sleep']],
  hostile: [[0, 'sleep'], [7, 'wake'], [7.5, 'wander'], [12, 'social'], [14, 'patrol'], [19, 'social'], [23, 'sleep']],
  merc: [[0, 'sleep'], [6, 'wake'], [7, 'eat'], [7.5, 'patrol'], [9.5, 'work'], [12, 'eat'], [13, 'work'], [19, 'social'], [22.5, 'sleep']], // une compagnie : la ronde du camp, son poste, la veillée au feu (merc.js)
  child: [[0, 'sleep'], [7, 'wake'], [7.5, 'play'], [12, 'eat'], [13, 'play'], [19, 'social'], [21, 'sleep']],
  beast: [[0, 'sleep'], [5, 'graze'], [21, 'sleep']],
  wolf: [[0, 'hunt'], [5, 'sleep'], [17.5, 'wake'], [18.5, 'hunt']], // nocturne : dort le jour à la tanière, chasse la nuit
  stag: [[0, 'sleep'], [5, 'graze'], [10.5, 'rest'], [16, 'graze'], [21.5, 'sleep']], // broute à l'aube et au crépuscule
  boar: [[0, 'sleep'], [6.5, 'graze'], [12.5, 'rest'], [15, 'graze'], [20.5, 'sleep']],
  bear: [[0, 'sleep'], [7, 'graze'], [13, 'rest'], [15, 'graze'], [20, 'sleep']],
  dusk: [[0, 'sleep'], [4.5, 'hunt'], [9.5, 'rest'], [16.5, 'hunt'], [22.5, 'sleep']], sun: [[0, 'sleep'], [7.5, 'hunt'], [11.5, 'rest'], [15, 'hunt'], [19.5, 'sleep']], ward: [[0, 'rest']], // faune (champ day de fauna.js) : renard et lynx à l'aube et au crépuscule, basilic au soleil ; ward : le golem à son poste, jour et nuit
  ...WATCH_SCHED // quarts du guet, sentinelles, veilleur (ward.js)
};
const KIND = { guard: 'guard', merc: 'merc', scout: 'roamer', hunter: 'roamer', child: 'child', beast: 'beast', bandit: 'hostile', raider_bow: 'hostile', cultist: 'hostile', warlord: 'hostile' };
const SPECIES = ['wolf', 'boar', 'bear', 'stag'], WILD = /^(wolf|boar|bear|stag|dusk|sun|ward)$/, wildOf = (n, e) => (faunaOf(e) && faunaOf(e).day) || SPECIES[n.beastVar & 3];
const SPEED = { play: 7, patrol: 11, graze: 18, wander: 13, hunt: 8, mourn: 9, haul: 9, rally: 6 }; // ticks par case (100 ms) : 12 ≈ 1,7 m/s
const RADIUS = { wander: 6, play: 4, graze: 6, hunt: 11 };
const OUTDOOR = /^(work|patrol|wander|play)$/, INDOOR = /^(sleep|eat|shelter)$/;
const RING = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2], [-2, 0]];

const h = (i, k, seed) => hash2D(i, k, seed) >>> 0;
const near1 = (n, x, y) => Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) <= 1;

// Activité voulue à l'heure donnée (minute 0..1439) : pure, testable.
export function scheduleAct(kind, minute, idx = 0, seed = 0, weather = 0) {
  const sh = SCHED[kind] || SCHED.civil, m = (minute + (h(idx, 91, seed) % 41) - 20 + 1440) % 1440, hr = m / 60;
  let act = sh[0][1];
  for (const [t, a] of sh) if (hr >= t) act = a;
  if ((weather === 2 || weather === 3) && OUTDOOR.test(act) && kind !== 'guard' && kind !== 'merc' && !WATCH_SCHED[kind] && kind !== 'beast' && !WILD.test(kind)) act = 'shelter'; // pluie : on rentre
  if (act === 'sleep' && (kind === 'hostile' || kind === 'merc') && idx % 3 === 0) act = 'watch'; // un bandit, un mercenaire sur trois veille près du feu
  return act;
}

const homeIn = (n, e) => { const r = roomAt(n.gridX, n.gridY); return !!r && !!r.in && r === roomAt(e.house[0], e.house[1]); }; // partie rechargée, routine relue : déjà chez lui, il y reste (il ne ressort pas par les murs)
function rtOf(s, i, n) {
  const rt = s.rt || (s.rt = []);
  if (!rt[i] || rt[i].id !== n.entityId) {
    const beast = n.bitFlags & FL.BEAST, role = beast ? 'beast' : npcRole(n, s.ext && s.ext[i]), e = (s.ext && s.ext[i]) || {}, home = e.home || [n.gridX, n.gridY];
    const k0 = beast ? wildOf(n, e) : KIND[role] || 'civil';
    rt[i] = { id: n.entityId, role, base: k0, kind: k0, hx: home[0], hy: home[1], act: '', tx: n.gridX, ty: n.gridY, fx: 0, fy: 0, face: 0, stuck: 0, leg: 0, in: e.house && !beast && homeIn(n, e) ? 1 : 0, seen: 0, soc: h(i, 23, s.seed | 0) % 3 };
  }
  return rt[i];
}

function fireNear(s, r, e) { // lieu de veillée : feu du camp / place du bourg (ext.hearth), sinon feu de camp le plus proche, sinon place du hameau
  if (e && e.hearth) return e.hearth;
  let best = null, bd = 197;
  for (const m of s.structures || []) {
    if (m.kind !== 'campfire' || m.broken) continue;
    const d = (m.x - r.hx) ** 2 + (m.y - r.hy) ** 2; if (d < bd) { bd = d; best = m; }
  }
  if (best) return [best.x, best.y];
  const bx = Math.floor(r.hx / 12) * 12 + 6, by = Math.floor(r.hy / 12) * 12 + 6;
  return r.kind === 'hostile' || isSentryKind(r.kind) ? [bx + 3, by - 3] : [bx, by];
}

function watchPost(s, i, r, e) { // poste de nuit tiré du plan du lieu (ward_posts.js) ; feu : la veillée autour, comme avant
  r.post = null; if (!isGuardKind(r.kind) && !isSentryKind(r.kind)) return false;
  const q = postOf(s, i); if (!q || q.k === 'fire' || q.k === 'beat' || (q.k === 'work' && !e.work)) return false; // beat : patrol.guardStep le mène
  if (q.k === 'work') { const f = e.wf || e.hearth || [r.tx, r.ty + 1]; r.tx = e.work[0]; r.ty = e.work[1]; r.fx = 2 * e.work[0] - f[0]; r.fy = 2 * e.work[1] - f[1]; r.face = 1; return true; }
  r.tx = q.x; r.ty = q.y; r.fx = q.fx; r.fy = q.fy; r.face = 1; r.post = q; return true;
}

function plan(s, i, n, r, act) { // cible (tx, ty) + point regardé (fx, fy) selon l'activité
  const seed = s.seed | 0, slot = h(i, 17, seed), bucket = Math.floor(s.minute / 45), e = s.ext[i] || {};
  r.face = 0; r.path = null;
  if ((act === 'drink' || act === 'serve') && stepNpcRoutines.tavern && stepNpcRoutines.tavern.plan(s, i, r)) return; // le seuil de la taverne (habits.js), de la salle où il sert (hall_life.js)
  if (n.bitFlags & FL.BEAST && stepNpcRoutines.water && stepNpcRoutines.water(s, i, n, r, act)) return; // assoiffée : la berge la plus proche de son gîte (wild_water.js)
  if (act === 'mourn' || act === 'haul' || act === 'tend' || act === 'hide' || act === 'gawk') { const o = reactOf(s, i) || haulOf(s, i) || { x: r.hx, y: r.hy, cx: r.hx, cy: r.hy }; r.tx = o.x; r.ty = o.y; r.fx = o.cx; r.fy = o.cy; r.face = 1; return; } // veillée d'un proche ; objet à remettre en place (haul.js) ; soigner un blessé (blood_seen.js)
  if (act === 'shelter') { const o = reactOf(s, i); if (o && o.x !== undefined) { r.tx = o.x; r.ty = o.y; return; } } // couru par qui lui a refusé la grâce : loin de lui, pas forcément chez soi (pursuit.js)
  if (act === 'sleep' || act === 'wake' || act === 'shelter' || act === 'rest' || (act === 'eat' && e.house)) { r.tx = r.hx; r.ty = r.hy; return; }
  if (act === 'social' && e.house && r.soc) { r.tx = r.hx; r.ty = r.hy; return; } // veillée : un sur trois va sur la place, les autres restent au seuil ou chez eux
  if (act === 'social' || act === 'eat' || act === 'watch') {
    if (act === 'watch' && watchPost(s, i, r, e)) return;
    if (act === 'watch' && e.work && r.kind === 'guard') { r.tx = e.work[0]; r.ty = e.work[1]; r.fx = e.hearth ? 2 * e.work[0] - e.hearth[0] : r.tx; r.fy = e.hearth ? 2 * e.work[1] - e.hearth[1] : r.ty + 1; r.face = 1; return; } // garde de nuit à la porte, dos au bourg
    const [cx, cy] = fireNear(s, r, e), a = ((slot % 8) / 8) * Math.PI * 2, rad = act === 'watch' ? 3 : 1 + (slot >> 3) % 2 + (e.town !== undefined ? 1 : 0);
    r.tx = cx + Math.round(Math.cos(a) * rad); r.ty = cy + Math.round(Math.sin(a) * rad); r.fx = cx; r.fy = cy; r.face = 1; return;
  }
  if (act === 'work') {
    const g = stepNpcRoutines.site && stepNpcRoutines.site(s, i, slot); if (g) { r.tx = g[0]; r.ty = g[1]; r.fx = g[2]; r.fy = g[3]; r.face = 1; return; } // de l'équipe d'un chantier : il y passe sa journée (work_crew.js)
    if (e.work) { const [dx, dy] = RING[slot % 5]; r.tx = e.work[0] + dx; r.ty = e.work[1] + dy; const f = e.wf || [r.tx + 1, r.ty]; r.fx = f[0]; r.fy = f[1]; r.face = 1; if (stepNpcRoutines.post) stepNpcRoutines.post(s, i, n, r); return; } // post : rien de son métier ici, une case voisine d'une chose à lui (work_fit.js)
    if (r.role === 'merchant' || r.role === 'beggar' || r.role === 'priest') { plan(s, i, n, r, 'social'); return; } // la place du hameau
    r.tx = r.hx + (slot % 7) - 3; r.ty = r.hy + ((slot >> 3) % 7) - 3; r.fx = r.tx + ((slot >> 6) & 1 ? 1 : -1); r.fy = r.ty; r.face = 1; return;
  }
  if (act === 'drill') { const d = stepNpcRoutines.drill && stepNpcRoutines.drill(s, i, n, r); r.drl = d ? d.role : 0; if (d) { r.tx = d.x; r.ty = d.y; r.fx = d.fx; r.fy = d.fy; r.face = 1; return; } act = 'patrol'; } // l'exercice dans la cour de la caserne (drill.js) ; sans cour, la ronde
  if (act === 'rally') { const o = s.wd && s.wd.rally[i]; if (o) { r.tx = o.x; r.ty = o.y; return; } }
  if (act === 'patrol') { // ronde : garde entre sa porte et la place, brigand entre le camp et son guet sur la route ; demi-tour toutes les 40 min
    const far = Math.floor(s.minute / 40) & 1, w = e.work, c = e.hearth;
    if (w && c && isGuardKind(r.kind)) { r.tx = far ? Math.round((w[0] + c[0]) / 2) : w[0]; r.ty = far ? Math.round((w[1] + c[1]) / 2) : w[1]; return; }
    if (w && (r.kind === 'hostile' || r.kind === 'merc' || isSentryKind(r.kind))) { r.tx = far ? w[0] + (slot % 3) - 1 : r.hx; r.ty = far ? w[1] + ((slot >> 2) % 3) - 1 : r.hy; return; }
    const dx = (slot % 2 ? 5 : -5), dy = ((slot >> 1) % 2 ? 4 : -4);
    r.tx = r.hx + (far ? dx : 0); r.ty = r.hy + (far ? dy : 0); return;
  }
  let lead = e.lead >= 0 ? e.lead : -1;
  if (act === 'play' && e.town !== undefined) for (let j = 0; j < i && lead < 0; j++) if (s.rt[j] && s.rt[j].kind === 'child' && s.rt[j].act === 'play' && s.ext[j] && s.ext[j].town === e.town) lead = j; // jeux d'enfants : la bande suit l'aîné
  const L = lead >= 0 && s.rt && s.rt[lead]; // meute / harde : on suit le chef, chacun à sa place autour de lui
  if (L && (L.act === act || (e.mst === lead && !L.in))) { const [dx, dy] = RING[1 + (slot % 8)]; r.tx = L.tx + dx; r.ty = L.ty + dy; return; } // la bête d'un PNJ suit son maître (npc_tame.js)
  const R = (act === 'graze' && faunaOf(e) && faunaOf(e).roam) || RADIUS[act] || 4, w = h(i, bucket, seed), c = e.den || [r.hx, r.hy]; // territoire autour de la tanière / du foyer (aurochs, tarpans : plus large)
  r.tx = c[0] + (w % (2 * R + 1)) - R; r.ty = c[1] + ((w >> 8) % (2 * R + 1)) - R;
}

function goInside(s, i, n, r, e, inside) { // entrer chez soi par la porte, marcher jusqu'au lit ou au siège (room_walk.js) / revenir à la porte, ressortir sur le seuil
  if (inside) {
    const rm = roomAt(e.house[0], e.house[1]);
    if (stepNpcRoutines.door && rm && !stepNpcRoutines.door(s, i, rm)) return; // sans clé ni personne pour ouvrir : il attend sur le seuil (keys.mayGoIn)
    if (rm && rm.in) { roomEnter(s, i, n, r, rm, r.act, stepNpcRoutines.knock && stepNpcRoutines.knock(s, i, rm)); return; } // sans clé : il toque (knock.js)
    setNpc(s, i, { gridX: e.house[0], gridY: e.house[1] }); r.in = 1; r.sa = r.act; return;
  }
  if (s.wt && s.wt.cartAt && s.wt.cartAt.get(r.hx * 4096 + r.hy)) return; // une charrette garée sur le seuil : on attend
  if (roomLeave(s, i, n, r, r.hx, r.hy) === null && !occupied(s, r.hx, r.hy, i)) { setNpc(s, i, { gridX: r.hx, gridY: r.hy }); r.in = 0; }
}

// À appeler à chaque pas de simulation (100 ms ; 1 minute de jeu = 10 pas). Retourne le nombre de PNJ qui ont marché.
export function stepNpcRoutines(s) {
  if (s.combat || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P);
  let moved = 0; const d = s.dv, up = s.wd ? s.wd.up : null, C = s.wt && s.wt.wkNear && s.wt.wkNear.size ? s.wt.wkNear : null; // C : l'équipe d'un chantier que le héros a sous les yeux vient de plus loin que les autres (work_crew.js)
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const b = i * 64; // loin du héros : trois champs lus bruts suffisent (seul l'état « busy » de la routine y change), deux fois par seconde
    if ((Math.abs(d.getInt16(b + 6, true) - p.gridY) > NEAR || Math.abs(realX(d.getInt16(b + 4, true)) - p.gridX) > NEAR) && !(up && up[i] !== undefined) && !(C && C.has(i))) { if ((s.tick + i) % FAR) continue; const f = d.getUint32(b + 32, true); if (s.rt && s.rt[i] && (!(f & FL.ALIVE) || f & BUSY || (s.th && s.th[i] && s.th[i].st >= 2) || (s.eco && s.eco[i]))) s.rt[i].act = 'busy'; else if (s.rt && s.rt[i] && s.rt[i].act === 'moot' && !(s._moot && s._moot.G.has(i))) s.rt[i].act = ''; continue; } // la séance levée pendant que le héros est loin : il n'écoute plus
    const n = getNpc(s, i, N), e = s.ext[i];
    // traqueur annoncé (s.th, threat.js) : c'est lui qui le déplace
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & BUSY || (s.th && s.th[i] && s.th[i].st >= 2) || (s.eco && s.eco[i])) { if (s.rt && s.rt[i]) s.rt[i].act = 'busy'; continue; }
    if (up && up[i] !== undefined) { const r = rtOf(s, i, n); r.act = 'watch'; r.tx = n.gridX; r.ty = n.gridY; r.seen = s.tick; continue; } // sur le chemin de ronde : ward_wall.js le mène
    if (e && (e.lg || e.dn) && !e.follow && stepNpcRoutines.lodge && stepNpcRoutines.lodge(s, i, n, rtOf(s, i, n), p)) { moved++; continue; } // sa nuit à l'auberge (inn_night.js) : roulier et éclaireur compris ; ou ce qu'il fait dans les égouts (drain_crew.js)
    if (e && (e.follow || e.tamed || e.cart !== undefined || e.go)) continue; // compagnon : interact_beast.stepCompanions ; cheval attelé : caravan.js ; éclaireur en route : explorers.js
    if ((Math.abs(realX(n.gridX) - p.gridX) > NEAR || Math.abs(n.gridY - p.gridY) > NEAR) && !(C && C.has(i))) continue;
    const ov = reactOf(s, i) || haulOf(s, i); // réaction en cours (npc_react.js) : à l'abri / veillée remplacent l'emploi du temps, le combat le suspend
    if (ov && (ov.act === 'engage' || ov.act === 'hail' || ov.act === 'fray')) { if (s.rt && s.rt[i]) s.rt[i].act = 'busy'; continue; } // hélé par un brigand, ou qui hèle : on reste sur place (hail_npc.js)
    if (e && e.ko > s.tick) { if (!(n.bitFlags & FL.ASLEEP)) setNpc(s, i, { bitFlags: n.bitFlags | FL.ASLEEP }); if (s.rt && s.rt[i]) s.rt[i].act = 'busy'; continue; } // assommé (afflict.js) : il reste à terre jusqu'à son réveil
    if (downOf(s, i)) { if (s.rt && s.rt[i]) s.rt[i].seen = s.tick; continue; } // il a trébuché, il est tombé : le temps de se reprendre (balance.js)
    const r = rtOf(s, i, n); r.kind = wardKind(s, i, n, r.base); // quart du guet, sentinelle, veilleur de la nuit (ward.js)
    const ral = s.wd && s.wd.rally[i] && s.wd.rally[i].t > s.tick, a0 = ov ? ov.act : ral ? 'rally' : scheduleAct(r.kind, s.minute, i, s.seed | 0, n.gridX < -1024 ? 0 : s.weather | 0);
    const a1 = !ov && s.minute >= 1020 && (a0 === 'social' || a0 === 'play' || a0 === 'work') && (r.kind === 'civil' || r.kind === 'child') && stepNpcRoutines.dread && e && stepNpcRoutines.dread(s, e.town) ? 'shelter' : a0; // une bête a tué l'un des leurs : on rentre dès 17 h (news.dreadOf)
    const ah = !ov && !ral && stepNpcRoutines.habit ? stepNpcRoutines.habit(s, i, n, a1) : a1; // ses soirs à la taverne (habits.js)
    const dr = !ov && !ral && a0 !== 'watch' && stepNpcRoutines.drive ? stepNpcRoutines.drive(s, i, n, r, ah) : null, act = dr ? dr.act : ah; // un but à lui (mind.js) passe avant l'emploi du temps, pas avant le guet
    r.seen = s.tick;
    const bucket = Math.floor(s.minute / 45);
    const gd = !ov && !dr && (isGuardKind(r.kind) || isSentryKind(r.kind) || r.kind === 'hostile') && guardStep(s, i, n, r, act); // ronde, fouille, « je vais voir » (patrol.js)
    if (gd) r.dv = 0;
    else if (dr) { const k = dr.tx * 4096 + dr.ty + 1; if (act !== r.act || r.dv !== k) { r.act = act; r.dv = k; r.tx = dr.tx; r.ty = dr.ty; r.path = null; r.stuck = 0; } r.face = dr.fx === undefined ? 0 : 1; if (r.face) { r.fx = dr.fx; r.fy = dr.fy; } r.wit = dr.with ?? -1; r.vb = dr.verb || ''; }
    else if (act !== r.act || r.dv || (bucket !== r.leg && RADIUS[act])) { r.dv = 0; r.act = act; r.leg = bucket; plan(s, i, n, r, act); }
    else if (act === 'patrol' && s.minute % 40 === 0 && !(s.sub | 0)) plan(s, i, n, r, act);
    else if (RADIUS[act] && e && (e.lead >= 0 || act === 'play') && !(s.tick % 30)) plan(s, i, n, r, act); // la meute recolle au chef
    if (r.halt && stepNpcRoutines.halt && stepNpcRoutines.halt(s, i, n, r, ov)) continue; // il parle à quelqu'un : ils s'arrêtent, face à face (npc_halt.js)
    if ((r.in === 2 || act === 'serve' || (act === 'drink' && !r.in)) && stepNpcRoutines.tavern && stepNpcRoutines.tavern(s, i, n, r, act)) continue; // à la taverne : entrer, boire, ressortir (habits.js)
    const home = near1(n, r.hx, r.hy) || (r.in && e && e.house), indoor = (INDOOR.test(act) || (act === 'social' && r.soc === 2)) && e && e.house;
    if (r.rw && r.rw.look && !(r.wk > s.tick)) { r.rw = null; r.sa = ''; } // descendu voir ce bruit : il remonte se coucher
    if (indoor && home && (!r.in || r.sa !== act)) goInside(s, i, n, r, e, true);
    else if (r.in && !indoor) goInside(s, i, n, r, e, false);
    const sleep = (act === 'sleep' && !(r.wk > s.tick) && ((r.in && !roomWalkUse.moving(r)) || (n.gridX === r.hx && n.gridY === r.hy) || (n.bitFlags & FL.BEAST && home))) || dozing(s, i); // ASLEEP une fois rentré (la garde de nuit reste éveillée, sauf s'il pique du nez)
    const f = getNpc(s, i, N).bitFlags;
    if (!!(f & FL.ASLEEP) !== sleep) setNpc(s, i, { bitFlags: sleep ? f | FL.ASLEEP : f & ~FL.ASLEEP });
    if (r.in === 1 && indoor && !sleep) roomStay(s, i, getNpc(s, i, N), r, act); // dans la pièce : il marche, se sert des meubles (room_walk.js)
    if (r.in) continue;
    const talking = n.bitFlags & FL.CIVIL && Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) <= 1 && act !== 'sleep' && act !== 'haul';
    if (r.gvT > s.tick) continue; // il remet son cadeau au héros (npc_bonds.greetGift) : quatre secondes sur place
    if (talking && !(stepNpcRoutines.pass && stepNpcRoutines.pass(s, i)) && !(stepNpcRoutines.tire && stepNpcRoutines.tire(s, i, n, r))) continue; // 3 à 4 s, deux personnes au plus à la fois (npc_halt.js) ; le joueur est à côté : on s'arrête pour lui parler (Gothic), sauf pressé ou qui vient de le planter là (talk_clock.js)
    if (sleep) continue;
    if (e && e.on && stepNpcRoutines.seated && stepNpcRoutines.seated(s, i, act)) continue; // assis au repas ou à la veillée (obj_use.js)
    if (stepNpcRoutines.layer && stepNpcRoutines.layer(s, i, n, r, act)) { moved++; continue; } // un mineur va au fond, ou en remonte (mine_crew.js)
    if ((act === 'watch' || act === 'patrol') && r.post && r.post.top && n.gridX === r.post.x && n.gridY === r.post.y && r.tx === r.post.x && r.ty === r.post.y && e && goUp(s, i, e.town, r.post)) continue; // au pied de la tour : on monte
    if ((s.tick + i * 5) % Math.round((ov ? ov.pace || 6 : SPEED[act] || 12) * slowOf(n)) === 0 && stepPath(s, i, getNpc(s, i, N), r, p, !!ov && (ov.pace || 6) <= 6)) moved++;
  }
  return moved;
}

// Lecture côté rendu : activité + point regardé (cases) du PNJ idx, ou null hors bulle. inside : chez lui (mesh masqué).
export function npcActivity(s, idx) {
  const r = s.rt && s.rt[idx];
  if (!r) return null;
  const n = getNpc(s, idx, N), home = n.gridX === r.tx && n.gridY === r.ty, w = r.halt && r.halt.t > s.tick && !r.in && r.act !== 'busy' && !(n.bitFlags & FL.COMBAT) ? r.halt.w : -1;
  if (w >= 0) { const on = s.ext[idx] && s.ext[idx].on, o = getNpc(s, w, P); return { act: on ? r.act : 'talk', was: r.act, with: w, role: r.role, kind: r.kind, arrived: true, inside: false, use: '', fx: o.gridX, fy: o.gridY, dr: 0, wat: 0 }; } // en halte avec w (npc_halt.js) ; assis, il le reste
  const u = r.in ? roomWalkUse(s, idx) : null; // le meuble dont il se sert (room_walk.js) : geste et regard
  return { act: r.act, role: r.role, kind: r.kind, arrived: home || (!!r.in && !roomWalkUse.moving(r)), inside: !!r.in, use: u ? u.use : '', fx: u ? u.x : r.face ? r.fx : null, fy: u ? u.y : r.face ? r.fy : null, dr: r.act === 'drill' ? r.drl | 0 : 0, wat: r.wat | 0, with: r.dv && r.wit >= 0 ? r.wit : -1, verb: (r.dv && r.vb) || '' }; // with, verb : à qui il a affaire, ce qu'il fait là (mind.driveNpc.at) ; dr : rôle à l'exercice (drill.js) ; wat : la bête boit à la berge (wild_water.js)
}

// Le PNJ i dort-il à cette heure ? (stepAmbientLife : hors de la bulle, mêmes horaires que la routine, loups nocturnes compris)
stepNpcRoutines.sleeps = (s, i, n) => {
  const e = s.ext && s.ext[i]; if (e && (e.follow ? !e.go : e.lg || e.dn)) return !!(n.bitFlags & FL.ASLEEP); // compagnon : il dort quand on le lui dit (mate_bed.js) ; client de l'auberge : inn_stay.js le couche et le lève
  if (e && (e.tamed || e.go)) return false; // bête domptée, éclaireur en route : jamais à l'horaire de son espèce
  if (e && e.cart > 0 && stepNpcRoutines.cart) { const z = stepNpcRoutines.cart(s, i, n); if (z !== undefined) return z; } // roulier au bivouac (cart_camp.cartSleeps, posé par sim_core)
  const r = s.rt && s.rt[i];
  if (r && s.tick - r.seen < 20) return !!(n.bitFlags & FL.ASLEEP); // dans la bulle : la routine décide
  const kind = wardKind(s, i, n, n.bitFlags & FL.BEAST ? wildOf(n, s.ext && s.ext[i]) : KIND[npcRole(n, s.ext && s.ext[i])] || 'civil');
  return scheduleAct(kind, s.minute, i, s.seed | 0) === 'sleep';
};

// Ancres hors-champ pour le Worker LOD1 : [x, y] du foyer / de la tanière par PNJ (-32768 = aucune), Int16Array transférable.
// Un habitant occupé à un but (hold, mind.js) marche déjà lui-même : son ancre est sa place.
stepNpcRoutines.anchors = (s) => {
  const a = new Int16Array(s.npcCount * 2).fill(-32768);
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i], r = s.rt && s.rt[i], c = e && !e.follow && !e.tamed && (!e.go || e.lg) && ((r && r.in && e.house) || e.lg || e.dn || levelOf(getNpc(s, i, N).gridX) !== null || getNpc(s, i, N).gridX < -1024 || (stepNpcRoutines.hold && stepNpcRoutines.hold(s, i)) ? [getNpc(s, i, N).gridX, getNpc(s, i, N).gridY] : e.home || e.den); if (c) { a[i * 2] = c[0]; a[i * 2 + 1] = c[1]; } } // rentré chez soi : l'ancre est sa place (lit, siège), le Worker ne le déplace pas
  return a;
};
