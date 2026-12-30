#!/usr/bin/env node
// scripts/soak.mjs — Validation du cœur headless : le monde complet (bourgs, meutes, bétail, héros) simulé N jours sous Node,
// avec le même code que le jeu (www/src/sim_core.js), sans Three.js, sans DOM, sans audio.
//   node scripts/soak.mjs [graine=7] [jours=100] [--dream vie,saison]   (monde né d'un rêve : --dream jail,2 ; saison 2 = la neige)
// Vérifie : déterminisme (deux mondes de même graine restent identiques), invariants (population, PV, horloge, file d'événements, royaume),
// sauvegarde sous 90 Ko et relue à l'identique, aucun combat bloqué, temps de calcul par jour. Sortie 1 au premier défaut.
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'www', 'src') + path.sep;
const imp = (m) => import(pathToFileURL(SRC + m + '.js').href);
const seed = +(process.argv[2] || 7) >>> 0, days = Math.max(1, +(process.argv[3] || 100) | 0), TWIN_DAYS = Math.min(days, 2);
globalThis.ENCHANTIA_SEED = seed; // la graine fixe les bourgs : posée avant de charger le jeu
const [core, state, grid, collide, combat, save, town, mv, realm] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'save', 'settlement', 'movables', 'realm'].map(imp));
const fail = (msg) => { console.error('ÉCHEC : ' + msg); process.exit(1); };

const DR = process.argv.indexOf('--dream') > 0 ? process.argv[process.argv.indexOf('--dream') + 1].split(',') : null, born = DR && [await imp('dream_core'), await imp('world_gen')];
function makeWorld() {
  if (born) { const s = born[1].bakeWorld(seed, born[0].dreamOf({ name: 'Veilleur', fate: { life: DR[0], season: +(DR[1] || 0), kin: 1, foe: 2, fault: 1, scar: 1 } }, seed)); if (s.start.kind !== DR[0]) fail('réveil introuvable : ' + DR[0]); return s; }
  const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell);
  core.populateWorld(s, { name: 'Veilleur' });
  core.installSim(s); // société, pratique, monde vivant : comme main.startGame
  return s;
}

// Voyageur d'essai : il mange, boit et dort (sans quoi il meurt de faim vers le jour 25 et la bulle active ne bouge plus),
// et il change de bourg toutes les deux heures pour que la simulation fine (routines, chasse, réactions) passe partout.
const TOWNS = town.SETTLEMENTS.filter((t) => t.r > 0);
function tend(s, hour) {
  const p = s.playerIdx, n = state.getNpc(s, p);
  if (!(n.bitFlags & 1)) return;
  state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: n.maxHp });
  if (hour % 2 || !TOWNS.length) return;
  const t = TOWNS[((s.day * 12 + (hour >> 1)) >>> 0) % TOWNS.length];
  for (let r = t.r + 3; r < t.r + 30; r++) for (let k = 0; k < 8; k++) {
    const x = Math.round(t.x + Math.cos(k * 0.785) * r), y = Math.round(t.y + Math.sin(k * 0.785) * r);
    if (!s.blocked(x, y, p)) { state.setNpc(s, p, { gridX: x, gridY: y }); shove(s, t); return; }
  }
}
// Et il bouscule ce qu'il trouve : trois objets du bourg poussés d'une ou deux cases (movables.js) ; les habitants rangent (haul.js).
let shoved = 0;
function shove(s, t) {
  const p = s.playerIdx, n = state.getNpc(s, p), x0 = n.gridX, y0 = n.gridY, D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let k = 0, done = 0; k < t.props.length && done < 3; k++) {
    const o = mv.objById(s, t.id * 1024 + ((k + s.day * 7) % t.props.length)); if (!o) continue;
    const [dx, dy] = D[(o.id + s.day) & 3]; if (s.blocked(o.x - dx, o.y - dy, p)) continue;
    state.setNpc(s, p, { gridX: o.x - dx, gridY: o.y - dy });
    for (let q = 0; q < 1 + (o.id & 1); q++) if (mv.pushObj(s, p, o, dx, dy).ok) { shoved++; state.setNpc(s, p, { gridX: o.x - dx, gridY: o.y - dy }); }
    done++;
  }
  state.setNpc(s, p, { gridX: x0, gridY: y0 });
}

function settle(s) { // un combat déclenché par une réaction : résolu par l'IA des deux camps, borné
  let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]);
  if (s.combat) fail(`combat bloqué au jour ${s.day}`);
}

const t0 = performance.now(), a = makeWorld(), b = makeWorld(), d0 = a.day;
if (core.worldHash(a) !== core.worldHash(b)) fail('deux mondes de même graine diffèrent dès la création');
console.log(`graine ${seed} : ${a.npcCount} habitants et bêtes, création ${(performance.now() - t0).toFixed(0)} ms pour deux mondes`);
let minds = 0, npcQuests = 0, events = 0, combats = 0, peak = 0, maxSave = 0, tDay = performance.now(), slow = 0;
while (a.day < d0 + days) {
  const twin = a.day < d0 + TWIN_DAYS;
  const clk = core.simTick(a); if (a.combat) { combats++; settle(a); }
  for (const e of state.drainSimEvents(a)) { events++; if (e.t === 'mind') minds++; else if (e.t === 'npc_quest' && e.k === 'done') npcQuests++; } // buts des habitants, quêtes rendues par eux (mind.js)
  if (twin) { core.simTick(b); if (b.combat) settle(b); state.drainSimEvents(b); }
  if (!clk) continue;
  if (a.minute % 60 === 0) {
    tend(a, a.minute / 60); if (twin) tend(b, b.minute / 60);
    if (twin && core.worldHash(a) !== core.worldHash(b)) fail(`déterminisme rompu au jour ${a.day}, ${a.minute / 60} h`);
  }
  if (clk !== 2) continue;
  const err = core.worldCheck(a); if (err) fail(`jour ${a.day} : ${err}`);
  const now = performance.now(), ms = now - tDay; tDay = now; slow = Math.max(slow, ms); peak = Math.max(peak, a.npcCount);
  if ((a.day - d0) % 10 === 0 || a.day === d0 + days) {
    const r = await save.saveLocalTlv(a); maxSave = Math.max(maxSave, r.size);
    if (r.size >= core.SIM.SAVE_MAX) fail(`sauvegarde de ${r.size} octets au jour ${a.day} (limite ${core.SIM.SAVE_MAX})`);
    let alive = 0; for (let i = 0; i < a.npcCount; i++) if (a.dv.getUint32(i * 64 + 32, true) & 1) alive++;
    if (mv.displaced(a).length > mv.MOVE.cap + 3) fail(`${mv.displaced(a).length} objets hors de leur place au jour ${a.day}`);
    console.log(`jour ${String(a.day).padStart(3)} : ${a.npcCount} êtres dont ${alive} vivants, ${shoved} poussées, ${mv.displaced(a).length} objets hors place, sauvegarde ${(r.size / 1024).toFixed(1)} Ko, ${ms.toFixed(0)} ms par jour, empreinte ${core.worldHash(a).toString(16)}, ${minds} buts et ${npcQuests} quêtes rendues par des habitants`);
    if (a.w && a.w.rk) console.log('          royaume : ' + realm.realmLine(a));
  }
}
const r = await save.saveLocalTlv(a), back = await save.loadLocalTlv(r.bytes);
if (!back || back.npcCount !== a.npcCount || back.day !== a.day) fail('la sauvegarde du dernier jour ne se relit pas');
if (new Uint8Array(back.npcBuf, 0, a.npcCount * 64).join() !== new Uint8Array(a.npcBuf, 0, a.npcCount * 64).join()) fail('la sauvegarde relue diffère de l\'état simulé');
console.log(`OK : ${days} jours en ${((performance.now() - t0) / 1000).toFixed(0)} s, ${events} événements, ${combats} combats résolus, pic ${peak} êtres, sauvegarde max ${(maxSave / 1024).toFixed(1)} Ko, jour le plus lent ${slow.toFixed(0)} ms`);
