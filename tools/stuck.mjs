#!/usr/bin/env node
// tools/stuck.mjs — Quelqu'un reste-t-il coincé ? Journées accélérées sous Node (vrai monde, vrai simTick), héros planté au milieu d'un bourg,
// objets en désordre (en travers des rues, des seuils, des routes), foule : chaque être de la bulle qui veut aller quelque part et n'avance
// plus est suivi. Au-delà de --max secondes (réelles), c'est un blocage : qui, où, vers quoi, à cause de quoi. Code de sortie 1 s'il y en a un.
//   node tools/stuck.mjs [--seeds 7,1,42] [--hours 24] [--from 6] [--town brumeval] [--mess 14] [--crowd] [--max 20] [--list 12] [--gave] [--waits] [--blind] [--trace n:h1:h2] [--probe x0,y0,x1,y1] [--root arbre]
// --mess N : N objets du bourg poussés chaque jour sur les rues et devant les portes. --crowd : la moitié du bourg appelée sur la place, chaque
// heure. Colonnes : blocages (durée la plus longue), renoncements (la routine lâche un but hors d'atteinte), arrivées, solutions trouvées
// (événements « bar »), recours du filet (« unstick »), attentes derrière quelqu'un, faux pas et chutes (« tumble »). --blind : personne n'anticipe.
import { pathToFileURL } from 'url';
import { spawn } from 'child_process';
import path from 'path';
import { ROOT, srcDir } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
if (opt('--seeds')) { // une graine = un processus (les bourgs sont figés au chargement)
  const rest = argv.filter((a, i) => a !== '--seeds' && argv[i - 1] !== '--seeds'), Q = opt('--seeds').split(','); let bad = 0;
  const one = (q) => new Promise((ok) => { const c = spawn(process.execPath, [process.argv[1], ...rest, '--seed', q]); let o = '', e = ''; c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; }); c.on('close', (code) => { if (code) bad = 1; process.stdout.write(o || e); ok(); }); });
  await Promise.all([0, 1, 2].map(async () => { while (Q.length) await one(Q.shift()); })); // trois à la fois
  process.exit(bad);
}
const seed = +opt('--seed', 7) >>> 0, hours = +opt('--hours', 24), from = +opt('--from', 6), only = (opt('--town', '') || '').toLowerCase(), mess = +opt('--mess', 14), crowd = argv.includes('--crowd'), MAX = +opt('--max', 20) * 10, LIST = +opt('--list', 12), TR = (opt('--trace', '') || '').split(':').filter(Boolean).map(Number);
globalThis.ENCHANTIA_SEED = seed;
const src = srcDir(path.resolve(opt('--root', ROOT))), imp = (m) => import(pathToFileURL(src + '/' + m + '.js').href);
const [core, state, grid, collide, town, MV, DW, CR] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'settlement', 'movables', 'data_world', 'crowd'].map(imp));
if (argv.includes('--blind')) (await imp('npc_path')).stepPath.look = false;
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Témoin' }); core.installSim(s);
const p = s.playerIdx, FL = DW.MATH_CAPS.FLAGS, N = {}, TC = town.TC, me = () => state.getNpc(s, p, N);
const T = town.SETTLEMENTS.filter((t) => t.r > 0 && t.lots && t.lots.length > 6 && (!only || (t.name + ' ' + t.key).toLowerCase().includes(only)))[0];
const care = () => { const n = me(); state.setNpc(s, p, { hp: n.maxHp, hunger: 20, thirst: 20, cold: 0, fatigue: 0, bitFlags: (n.bitFlags | FL.ALIVE) & ~(FL.DEAD | FL.COMBAT | FL.ASLEEP) }); };
const rnd = (() => { let a = seed * 2654435761 >>> 0; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; })();
{ // le héros se tient à côté de la place, pas au milieu du passage
  let at = [T.x, T.y]; for (let r = 2; r < 9; r++) { let q = null; for (let k = 0; k < 16 && !q; k++) { const x = Math.round(T.x + Math.cos(k * 0.39) * r), y = Math.round(T.y + Math.sin(k * 0.39) * r); if (!s.blocked(x, y, p)) q = [x, y]; } if (q) { at = q; break; } }
  state.setNpc(s, p, { gridX: at[0], gridY: at[1] });
}
s.minute = from * 60;
const lanes = []; for (let y = T.y - 20; y <= T.y + 20; y++) for (let x = T.x - 20; x <= T.x + 20; x++) { const c = town.townCell(x, y); if (c === TC.STREET || c === TC.ROAD) lanes.push([x, y]); }
for (const l of T.lots) for (let k = 0; k < 3; k++) lanes.push(l.door);
function scatter() { // des objets du bourg, posés n'importe où sur la voie : le désordre d'une vraie partie
  let n = 0; const O = T.props.map((q, i) => MV.objById(s, T.id * 1024 + i)).filter((o) => o && !o.away);
  for (let k = 0; k < 400 && n < mess && O.length; k++) { const o = O[(rnd() * O.length) | 0], [x, y] = lanes[(rnd() * lanes.length) | 0]; if (o.away || MV.canRest(s, o, x, y)) continue; MV.shift(s, o, x, y, -1); o.away = true; n++; }
  return n;
}
const W = new Map(), out = [], cnt = {}, lost = {}, wby = {}; let waits = 0, arrived = 0, gave = 0, worst = 0, seen = 0, day = -1, put = 0;
const SKIP = FL.PLAYER | FL.COMBAT | FL.PRISON | FL.DEAD | FL.CARCASS | FL.ASLEEP;
function why(i, n, r) { // ce qui tient la case d'après
  const P = r.path, x = P && r.pi < P.length ? P[r.pi] : n.gridX + Math.sign(r.tx - n.gridX), y = P && r.pi < P.length ? P[r.pi + 1] : n.gridY + Math.sign(r.ty - n.gridY);
  const o = collide.occupantAt(s, x, y, i); if (o >= 0) return o === p ? 'le héros' : `un être (${(s.rt[o] || {}).act || '?'}${CR.canYield.atPost(s, o) ? ', à son poste' : ''})`;
  const C = s.wt && s.wt.cartAt; if (C && C.get(x * 4096 + y)) return 'une charrette';
  if (s.blocked(x, y)) { const b = MV.objAt(s, x, y); return b && b.away ? 'objet ' + b.k : 'décor'; }
  return P && r.pi >= P.length ? 'aucun chemin' : 'rien (' + r.act + ')';
}
function watch() {
  for (let i = 0; i < s.npcCount; i++) {
    const r = s.rt && s.rt[i]; if (!r || i === p) { W.delete(i); continue; } const n = state.getNpc(s, i, N), w = W.get(i), e = s.ext[i] || {};
    if (s.wd && s.wd.up && s.wd.up[i] !== undefined) { W.delete(i); continue; } const go = (n.bitFlags & FL.ALIVE) && !(n.bitFlags & SKIP) && s.tick - r.seen <= 20 && !r.in && r.act !== 'busy' && !(r.halt && r.halt.t > s.tick) && !e.on && e.cart === undefined && (n.gridX !== r.tx || n.gridY !== r.ty) && Math.max(Math.abs(n.gridX - me().gridX), 0) >= 0;
    const m = state.getNpc(s, i, N); if (go && r.stuck > 0) { waits++; if (argv.includes('--waits')) { const P = r.path, k = r.act + ' → ' + why(i, m, r) + (P && P.length - r.pi <= 2 ? ', au but' : ''); wby[k] = (wby[k] | 0) + 1; } }
    if (w && s.tick - r.seen <= 20 && !r.in && (w.tx !== r.tx || w.ty !== r.ty)) { if (r.tx === m.gridX && r.ty === m.gridY && Math.max(Math.abs(w.tx - m.gridX), Math.abs(w.ty - m.gridY)) > 1 && r.act === w.act && r.act !== 'busy' && !(n.bitFlags & FL.BEAST)) { gave++; const o = collide.occupantAt(s, w.tx, w.ty, i), k = r.act + (s.blocked(w.tx, w.ty) ? ' : but dans le décor' : o >= 0 ? ' : place prise' : Math.max(Math.abs(w.tx - m.gridX), Math.abs(w.ty - m.gridY)) > 18 ? ' : but trop loin' : ' : aucun chemin'); lost[k] = (lost[k] | 0) + 1; if (argv.includes('--gave')) console.log(`  n° ${i} ${k} : en ${m.gridX},${m.gridY}, voulait ${w.tx},${w.ty} à ${(s.minute / 60).toFixed(1)} h`); } }
    if (!go) { if (w && w.go && m.gridX === r.tx && m.gridY === r.ty) arrived++; if (w && w.t0 && s.tick - w.t0 > MAX) end(i, w); W.set(i, { x: m.gridX, y: m.gridY, tx: r.tx, ty: r.ty, act: r.act, go: false, t0: 0 }); continue; }
    if (!w || w.x !== m.gridX || w.y !== m.gridY || !w.go) { if (w && w.t0 && s.tick - w.t0 > MAX) end(i, w); W.set(i, { x: m.gridX, y: m.gridY, tx: r.tx, ty: r.ty, act: r.act, go: true, t0: s.tick }); seen++; continue; }
    w.tx = r.tx; w.ty = r.ty; w.act = r.act; if (s.tick - w.t0 === MAX) w.why = why(i, m, r);
  }
}
function end(i, w) { const d = (s.tick - w.t0) / 10; worst = Math.max(worst, d); out.push({ i, d, x: w.x, y: w.y, tx: w.tx, ty: w.ty, act: w.act, why: w.why || '?', h: s.minute / 60 }); }
const t0 = Date.now(); let last = -1;
for (let k = 0; k < hours * 600; k++) {
  if (s.day !== day) { day = s.day; if (mess) put += scatter(); }
  const h = Math.floor(s.minute / 60); if (h !== last) { last = h; care(); if (mess && h % 3 === 0) put += scatter(); }
  core.simTick(s); if (s.combat) { s.combat = null; care(); }
  if (crowd && s.minute % 60 === 30 && !(s.sub | 0)) for (let i = 0; i < s.npcCount; i++) { const r = s.rt && s.rt[i], e = s.ext[i]; if (r && e && e.town === T.id && i & 1 && !r.in && !r.dv && r.act !== 'busy') { r.tx = T.x + (i % 7) - 3; r.ty = T.y + ((i >> 2) % 7) - 3; r.path = null; } }
  for (const ev of state.drainSimEvents(s) || []) if (/^(bar|unstick|nudge|tumble)$/.test(ev.t)) { if (ev.t === 'nudge' && ev.by === p) continue; const q = ev.t === 'tumble' ? 'chute ' + ev.how + ' (' + ev.why + ')' : ev.t === 'bar' ? ev.t + ' ' + ev.how : ev.t + (ev.how ? ' ' + ev.how : ''); cnt[q] = (cnt[q] | 0) + 1; }
  watch();
  if (TR.length && s.minute >= TR[1] * 60 && s.minute <= TR[2] * 60 && !(s.tick % 10)) { const n = state.getNpc(s, TR[0], N), r = s.rt[TR[0]] || {}; console.log(`${Math.floor(s.minute / 60)}:${String(s.minute % 60).padStart(2, '0')} ${n.gridX},${n.gridY} → ${r.tx},${r.ty} ${r.act} stuck ${r.stuck}${r.halt && r.halt.t > s.tick ? ' halte' : ''}${r.in ? ' dedans ' + r.in : ''} drap ${n.bitFlags.toString(16)} dv ${r.dv} b${r.bh ?? '-'} bt ${r.bt ? r.bt - s.tick : '-'} chemin ${r.path ? r.path.slice(r.pi, r.pi + 6) : '-'} but ${s.blocked(r.tx, r.ty) ? 'bloqué ' + ((MV.objAt(s, r.tx, r.ty) || {}).k || '') : 'libre'}`); }
}
const PR = (opt('--probe', '') || '').split(',').filter(Boolean).map(Number); if (PR.length) { const B = await imp('bar'), i = TR[0] ?? -1, q = B.wayThrough(s, i, ...PR, null, { busy: 1 }); console.log('trajet', q.ok ? 'trouvé' : 'fermé', q.n, 'cases ; au plus près', q.x + ',' + q.y, 'à', q.h, JSON.stringify(B.barAt(s, PR[2], PR[3], i))); for (let j = 0; j < s.npcCount; j++) { const m = state.getNpc(s, j, N); if (Math.abs(m.gridX - PR[2]) < 6 && Math.abs(m.gridY - PR[3]) < 6) { const r = s.rt[j] || {}; console.log(`  n° ${j} en ${m.gridX},${m.gridY} : ${r.kind || '?'} ${r.act || '?'} → ${r.tx},${r.ty}${r.in ? ', dedans' : ''}${s.wd && s.wd.up && s.wd.up[j] !== undefined ? ', au rempart' : ''}${s.tick - r.seen > 20 ? ', pas suivi' : ''}`); } } const x0 = Math.min(PR[0], PR[2]) - 8, x1 = Math.max(PR[0], PR[2]) + 8, y0 = Math.min(PR[1], PR[3]) - 6, y1 = Math.max(PR[1], PR[3]) + 6, on = new Set(); for (let k = 0; k < q.path.length; k += 2) on.add(q.path[k] * 4096 + q.path[k + 1]); for (let y = y0; y <= y1; y++) { let l = ''; for (let x = x0; x <= x1; x++) l += x === PR[0] && y === PR[1] ? 'A' : x === PR[2] && y === PR[3] ? 'B' : on.has(x * 4096 + y) ? '+' : collide.occupantAt(s, x, y, i) >= 0 ? 'o' : s.blocked(x, y) ? { water: '~', wall: '#', gate: 'P', obj: 'x', log: 'L' }[B.barAt(s, x, y, i, true)?.k] || '?' : '.'; console.log(l); } }
for (const [i, w] of W) if (w.t0 && w.go && s.tick - w.t0 > MAX) end(i, w);
const by = {}; for (const o of out) { const q = by[o.why] || (by[o.why] = { n: 0, d: 0 }); q.n++; q.d = Math.max(q.d, o.d); }
console.log(`graine ${seed}, ${T.name}, ${hours} h, ${put} objets en désordre${crowd ? ', foule' : ''} : ${out.length} blocages de plus de ${MAX / 10} s (le pire ${worst.toFixed(0)} s), ${gave} renoncements, ${arrived} arrivées · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const [k, v] of Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 10)) console.log(`  ${String(v.n).padStart(4)} × ${k} (le plus long ${v.d.toFixed(0)} s)`);
for (const o of out.sort((a, b) => b.d - a.d).slice(0, LIST)) console.log(`    ${o.d.toFixed(0)} s : n° ${o.i} (${o.act}) en ${o.x},${o.y} vers ${o.tx},${o.ty} à ${o.h.toFixed(1)} h, ${o.why}`);
if (gave) console.log('  renoncements : ' + Object.entries(lost).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => v + ' ' + k).join(', '));
console.log('  attentes derrière quelqu\'un : ' + Math.round(waits / 10) + ' s en tout'); for (const [k, v] of Object.entries(wby).sort((a, b) => b[1] - a[1]).slice(0, LIST)) console.log('    ' + Math.round(v / 10) + ' s : ' + k);
if (Object.keys(cnt).length) console.log('  solutions : ' + Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
process.exit(out.length ? 1 : 0);
