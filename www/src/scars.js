// www/src/scars.js — Le vécu change les gens (pur, 0 DOM/Three/aléa). Ce qu'un habitant a vécu (memo.js) se lit dans ce qu'il fait,
// héros ou PNJ, que le héros soit là ou non : mordu par un loup, il n'ose plus le traquer et fuit plus tôt quand il en voit un ; qui en a
// abattu plusieurs ose davantage ; volé, il garde sa bourse et ferme sa porte à clé, même le jour ; sauvé par le héros, il accourt à ses
// côtés quand une bande ou une bête l'attaque ; un proche assassiné, il cherche le meurtrier s'il a du cœur (vendetta) et, s'il le tue,
// c'est une vengeance (souvenir 'avenge') autant qu'un meurtre : la famille du mort s'en souviendra à son tour.
// Rien n'est sauvegardé ici : tout se relit dans les souvenirs (cache par version de la mémoire et par jour).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { beastKind } from './herd.js';
import { draft, foes, sideOf, SIDE } from './relations.js';
import { remember, heldBy, holds, strength, kinOf, MKEY, SPECIES } from './memo.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const SCAR = Object.freeze({ fear: 0.22, brave: 0.06, shy: 6, wary: 3, debt: 3, joinR: 9, feud: 6, vend: 5, far: 90 });
const alive = (s, i) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, O).bitFlags & FL.ALIVE);
// Espèce d'un être pour la peur (indice de memo.SPECIES ; 5 = brigand) ; -1 pour un habitant paisible.
export function speciesOf(s, j) {
  const n = getNpc(s, j, O), e = s.ext[j];
  if (!(n.bitFlags & FL.BEAST)) return n.bitFlags & FL.HOSTILE || n.faction >= 2 ? 5 : -1;
  return SPECIES.indexOf(e && e.boss ? 'wyrm' : beastKind(n, e));
}

// Le vécu de i : { fear[rang de SPECIES] (mordu, un proche tué : + ; bêtes abattues : -), wary (volé), debt [sauveurs], feud [[meurtrier, force]] }.
export function scarsOf(s, i) {
  const v = s.w && s.w.mo ? s.w.mo.v : 0, C = s._sc && s._sc.v === v && s._sc.d === s.day ? s._sc : (s._sc = { v, d: s.day, m: new Map() });
  let o = C.m.get(i); if (o) return o;
  o = { fear: SPECIES.map(() => 0), wary: 0, debt: [], feud: [] };
  for (const m of heldBy(s, i)) {
    const r = holds(s, i, m), w = strength(s, m), k = m[1];
    if (k === MKEY.maul && (r === 'b' || r === 'kin') && o.fear[m[6]] !== undefined) o.fear[m[6]] += w * (r === 'b' ? 1 : 0.6);
    else if (k === MKEY.slay && r === 'a' && o.fear[m[6]] !== undefined) o.fear[m[6]] -= w * 0.5;
    else if ((k === MKEY.rob || k === MKEY.theft) && r === 'b') o.wary += w;
    else if ((k === MKEY.save || k === MKEY.spare) && r === 'b' && m[2] >= 0 && w >= SCAR.debt && !o.debt.includes(m[2])) o.debt.push(m[2]);
    else if (k === MKEY.kill && r === 'kin' && m[2] >= 0 && m[2] !== s.playerIdx && w >= SCAR.feud && alive(s, m[2])) o.feud.push([m[2], w, m[3]]);
  }
  C.m.set(i, o); return o;
}
// Peur de i pour l'espèce de j (0 = aucune, au-delà de 0 : il la craint ; négatif : il s'y connaît, il ose).
export function fearOf(s, i, j) { const q = speciesOf(s, j); return q < 0 ? 0 : scarsOf(s, i).fear[q]; }

// mind_will.dares : courage devant j (multiplie la part de PV qu'il accepte de risquer). En expédition, la troupe donne du cœur.
export function daresMem(s, i, j) {
  const f = fearOf(s, i, j), k = f > 0 ? 1 / (1 + f * SCAR.fear) : Math.min(1.35, 1 - f * SCAR.brave);
  const P = daresMem.party ? daresMem.party(s, i) : 0; return k * (P ? (P > 1 ? P : 1.5) : 1); // un nombre : ceux qui sont partis pour cette bête-là (lgd_hunt.js)
}
daresMem.party = null; // posé par expedition.js
// npc_react : de combien de cases plus tôt il fuit ce qu'il craint (0..6). Un combattant qui craint la bête ne s'y frotte plus seul.
export const shyOf = (s, i, j) => Math.max(0, Math.min(SCAR.shy, Math.round(fearOf(s, i, j) / 2)));

// locks : serrure de plus d'un cran (et porte close même le jour) quand un des habitants de la maison a été volé.
export function lockMem(s, ids) { for (const j of ids || []) if (scarsOf(s, j).wary >= SCAR.wary) return 1; return 0; }

// Début d'un combat du héros contre une bande ou des bêtes : ceux qui lui doivent la vie et sont à portée accourent (relations.draft).
export function debtJoin(s) {
  const cb = s.combat, H = s.playerIdx; if (!cb || H < 0) return 0;
  let wild = false; for (let k = 0; k < cb.n; k++) { const j = cb.slots[k]; if (j !== H && foes(s, H, j) && sideOf(s, j) >= SIDE.OUTLAW) wild = true; }
  if (!wild) return 0; // contre la garde ou des gens du bourg, la dette ne va pas jusque-là
  let n = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === H || cb.slots.includes(i)) continue; const q = getNpc(s, i, N);
    if (!(q.bitFlags & FL.ALIVE) || q.bitFlags & (FL.ASLEEP | FL.COMBAT | FL.BEAST | FL.HOSTILE) || (q.ageLife & 7) < 3) continue;
    if (Math.max(Math.abs(q.gridX - cb.cx), Math.abs(q.gridY - cb.cy)) > SCAR.joinR || !scarsOf(s, i).debt.includes(H)) continue;
    if (draft(s, i) < 0) continue;
    s.events.push({ t: 'scar', k: 'debt', idx: i, to: H, tick: s.tick }); n++;
  }
  return n;
}

// mind_goals (chooseGoal.more) : la vendetta. Un adulte qui a du cœur, dont un proche a été assassiné par un habitant encore en vie
// et pas trop loin, part le chercher (étape 'hunt' sur le meurtrier). Une fois par jour au plus, une chance sur SCAR.vend.
export function vendettaGoal(s, i, W) {
  if (!W || W.brave < 0.6 || i === s.playerIdx) return null;
  const n = getNpc(s, i, N); if ((n.ageLife & 7) < 3 || n.bitFlags & (FL.HOSTILE | FL.BEAST)) return null;
  const F = scarsOf(s, i).feud; if (!F.length || (hash2D(i * 31 + s.day, 7, s.seed | 0) >>> 0) % SCAR.vend) return null;
  const [j, w] = F.sort((a, b) => b[1] - a[1])[0], t = getNpc(s, j, O);
  if (Math.max(Math.abs(t.gridX - n.gridX), Math.abs(t.gridY - n.gridY)) > SCAR.far) return null;
  return { k: 'avenge', sc: 40 + w * 4 + W.brave * 20, S: [{ k: 'hunt', j }], o: { mem: 'avenge', tg: j } };
}
// mind_verbs (runStep.prey) : la cible d'une traque sans commanditaire : le meurtrier nommé (vendetta), sinon la bête d'un groupe.
export function preyOfStep(s, i, st) {
  if (st.j >= 0) return alive(s, st.j) ? [st.j] : [];
  return preyOfStep.more ? preyOfStep.more(s, i, st) : [];
}
preyOfStep.more = null; // expedition.js : les bêtes du repaire visé

// remember.after : l'habitant qui tue le meurtrier d'un des siens le venge (souvenir 'avenge' envers le mort qu'il pleurait).
export function avengeAfter(s, m) {
  if (m[1] !== MKEY.kill || m[2] < 0 || m[3] < 0) return;
  const F = scarsOf(s, m[2]).feud.find((f) => f[0] === m[3]); if (!F) return;
  remember(s, 'avenge', m[2], F[2], { w: 6, noWit: 1, wit: kinOf(s, F[2]).filter((j) => j !== m[2]).slice(0, 3) });
  s.events.push({ t: 'scar', k: 'avenge', idx: m[2], tg: m[3], tick: s.tick });
}
