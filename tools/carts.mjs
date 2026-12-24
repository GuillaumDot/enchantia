#!/usr/bin/env node
// tools/carts.mjs — La circulation des attelages, minute par minute (Node, sans rendu) : cases roulées par jour, minutes perdues à attendre,
// attelage sur attelage, sauts de case, demi-tours sur place, croisements (arrêtés ou non), dépassements, cases hors chaussée.
//   node tools/carts.mjs [--seed 7] [--days 6] [--root /tmp/base] [--where]      --where : où l'on attend le plus (case, route, qui)
//   --why : chaque attente de 15 minutes, chaque demi-tour sur place, chaque attelage sur un autre, avec celui qui barre
//   --wear : casses, réparations et entretien (qui, quoi), minutes à terre, état des roues, des caisses et des essieux à la fin
//   --flags : qui arrête les charrettes, pourquoi, ce que répond le roulier, comment ça finit (cart_flag.js), et des échanges mot à mot
//   node tools/carts.mjs --loops [--seed 7]                                     voies qui repassent sur leurs propres cases (boucles)
//   node tools/carts.mjs --plan 2,60 [--seed 7]                                  plan ASCII des deux voies de la route 2 autour de l'indice 60
import path from 'path';
import { pathToFileURL } from 'url';
import { ROOT } from './lib/repo.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const SRC = path.join(path.resolve(opt('--root', ROOT)), 'www', 'src'), seed = +opt('--seed', 7) >>> 0, days = +opt('--days', 6);
globalThis.ENCHANTIA_SEED = seed;
const [core, state, grid, collide, combat, CV, CR, ST] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'caravan', 'cart_road', 'settlement'].map((m) => import(pathToFileURL(path.join(SRC, m + '.js')).href)));
const lanes = await import(pathToFileURL(path.join(SRC, 'cart_lane.js')).href).catch(() => null);
const cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y)), s = state.createWorldState(seed); collide.installCollide(s, grid.getCell);

if (opt('--plan')) {
  const { lanePath } = await import(pathToFileURL(path.join(SRC, 'cart_lane.js')).href), [r, k0] = opt('--plan').split(',').map(Number), P = CR.PATHS[r], set = (L) => { const S = new Set(); for (let k = 0; k < L.length; k += 2) S.add(L[k] + ',' + L[k + 1]); return S; };
  const F = set(lanePath(s, r, 1)), B = set(lanePath(s, r, -1)), M = set(P), cx = P[k0 * 2], cy = P[k0 * 2 + 1];
  console.log(`route ${r} ${CR.roadName(r).join(' → ')} autour de ${cx},${cy} : > aller, < retour, X les deux, · fil, - chaussée, # mur ou maison`);
  for (let y = cy - 14; y <= cy + 14; y++) { let l = ''; for (let x = cx - 40; x <= cx + 40; x++) { const k = x + ',' + y, c = ST.townCell(x, y); l += F.has(k) ? (B.has(k) ? 'X' : '>') : B.has(k) ? '<' : M.has(k) ? '·' : c >= 7 ? '-' : c === 5 || c === 6 ? '#' : ' '; } console.log(l); }
  process.exit(0);
}

if (argv.includes('--loops')) { // une voie qui repasse sur une de ses cases à moins de 10 indices : l'attelage y tournerait en rond
  const { lanePath } = lanes, rep = (L) => { const o = []; for (let k = 0; k < L.length; k += 2) for (let j = k + 2; j <= k + 20 && j < L.length; j += 2) if (L[k] === L[j] && L[k + 1] === L[j + 1]) { o.push(k / 2 + '=' + j / 2); break; } return o; };
  let n = 0, m = 0; CR.PATHS.forEach((P, r) => { const f = rep(P); m += f.length; for (const d of [1, -1]) { const l = rep(lanePath(s, r, d)); n += l.length; if (l.length) console.log(`  r${r}${d > 0 ? '>' : '<'} voie : ${l.join(' ')}${f.length ? ' · fil : ' + f.join(' ') : ''}`); } });
  console.log(`graine ${seed} : ${n} case(s) de voie repassée(s), ${m} sur le fil`); process.exit(n ? 1 : 0);
}
core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const front = (c) => { const P = lanes ? lanes.lanePath(s, c.r, c.d) : CR.PATHS[c.r], k = c.by ? c.kb : c.k + c.d, x = c.by && c.by.length ? c.by[0] : P[k * 2], y = c.by && c.by.length ? c.by[1] : P[k * 2 + 1], o = collide.occupantAt(s, x, y, c.h), e = o >= 0 ? s.ext[o] || {} : {}, n = o >= 0 ? state.getNpc(s, o, {}) : null; return ` · devant (${x},${y}) ${collide.solidAt(s, x, y) ? 'mur' : ''}${s.blocked(x, y, c.h) ? ' barré' : ' libre'}${CV.cartAt(s, x, y) ? ' charrette ' + CV.cartAt(s, x, y).id : ''} ${o >= 0 ? `être ${o} ${e.job || e.sp || ''} site ${e.site} ${n.bitFlags.toString(16)}` : ''}`; };
const L = () => CV.cartsOf(s), last = new Map(), seen = new Map(), where = new Map(), T = { trot: 0, cells: 0, wait: 0, over: 0, jump: 0, flip: 0, cross: 0, halted: 0, pass: 0, off: 0, on: 0, roll: 0 }, ev = {}, daily = [], W = {}, down = { n: 0, max: 0 };
const FQ = {}, talk = new Map(), said = []; // --flags
function flags(e) {
  if (e.t === 'cart_off') { FQ['descend/' + e.how] = (FQ['descend/' + e.how] | 0) + 1; return; }
  const k = e.w + '/' + (e.k === 'done' ? 'fait:' + e.r : e.k === 'no' ? 'non:' + e.why : e.k); if (e.k !== 'do') FQ[k] = (FQ[k] | 0) + 1;
  if (e.k === 'call') talk.set(e.id, [`j${s.day} ${(s.minute / 60) | 0}h${String(s.minute % 60).padStart(2, '0')} n°${e.id} ${e.x},${e.y}`]); const q = talk.get(e.id); if (!q) return; q.push(`${e.k === 'yes' || e.k === 'no' || e.k === 'rush' || e.why === 'slow' ? 'roulier' : 'l\'autre'} : ${e.line}`); if (/done|huff/.test(e.k)) { said.push(q.join('\n    ')); talk.delete(e.id); }
}
for (let m = 0; m < days * 1440; m++) {
  state.setNpc(s, s.playerIdx, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: 100 });
  for (let i = 0; i < 10; i++) { core.simTick(s); let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  for (const e of s.events.splice(0)) if (/^cart_|^carter_/.test(e.t)) { if (e.t === 'cart_flag' || e.t === 'cart_off') flags(e); ev[e.t] = (ev[e.t] | 0) + 1; if (/^cart_(care|snap|call|back|aid|collapse|left)$/.test(e.t)) { const k = e.t.slice(5) + (e.k ? ':' + e.k : '') + (e.by ? '/' + e.by : '') + (e.fx ? ':' + e.fx : '') + (e.why ? ':' + e.why : ''); W[k] = (W[k] | 0) + 1; } }
  for (const c of L()) if (c.st < 2 && c.bk > 0) { down.n++; down.max = Math.max(down.max, c.bk); }
  const A = L().filter((c) => c.st < 2), now = new Map();
  for (const c of A) {
    const p = last.get(c.id), live = c.st === 0 && c.drv >= 0; if (live) T.roll++;
    if (p) {
      const h = cheb(p.x, p.y, c.x, c.y); if (h) { T.cells += h; if (h > 1) T.trot++; if (h > 2 || cheb(p.cx, p.cy, c.cx, c.cy) > 2) { T.jump++; if (argv.includes('--why')) console.log(`saut : j${s.day} ${(s.minute / 60) | 0}h${s.minute % 60} n°${c.id} r${p.r}:${p.k}${p.d > 0 ? '>' : '<'} (${p.x},${p.y})/(${p.cx},${p.cy}) -> r${c.r}:${c.k}${c.d > 0 ? '>' : '<'} (${c.x},${c.y})/(${c.cx},${c.cy}) hs ${c.hs | 0} by ${c.by ? c.by.length / 2 : '-'} stuck ${p.stuck}`); } if (c.x === p.cx && c.y === p.cy && c.cx === p.x && c.cy === p.y) { T.flip++; if (argv.includes('--why')) console.log(`demi-tour sur place : j${s.day} ${(s.minute / 60) | 0}h${s.minute % 60} n°${c.id} r${p.r}:${p.k}${p.d > 0 ? '>' : '<'} -> r${c.r}:${c.k}${c.d > 0 ? '>' : '<'} (${c.x},${c.y}) by ${c.by ? c.by.length / 2 : '-'}`); } if (!c.hs && ST.townCell(c.x, c.y) < 7) T.off++; else T.on++; }
      if (live && (c.stuck | 0) > (p.stuck | 0) && !h) { T.wait++; const k = `${c.r}:${c.k}${c.d > 0 ? '>' : '<'}`; where.set(k, (where.get(k) || 0) + 1); if (argv.includes('--why') && (c.stuck | 0) % 15 === 14) { const w = s.wt.cartNb && s.wt.cartNb.get(c.id + 0.25), q = A.find((z) => z.id === w); console.log(`j${s.day} ${(s.minute / 60) | 0}h${s.minute % 60} n°${c.id} ${k} (${c.x},${c.y}) stuck ${c.stuck} by ${c.by ? c.by.length / 2 + '→' + c.kb : '-'} hs ${c.hs | 0} pk ${c.pk | 0} attend ${q ? `n°${q.id} r${q.r}:${q.k}${q.d > 0 ? '>' : '<'} st ${q.st} (${q.x},${q.y})/(${q.cx},${q.cy}) by ${q.by ? q.by.length / 2 : '-'} drv ${q.drv >= 0 ? state.getNpc(s, q.drv, {}).bitFlags.toString(16) : -1} bog ${q.bog | 0} fix ${q.fix | 0} w ${q.w}` : w}${front(c)}`); } }
    }
    now.set(c.id, { x: c.x, y: c.y, cx: c.cx, cy: c.cy, k: c.k, r: c.r, d: c.d, stuck: c.stuck | 0, h: p ? cheb(p.x, p.y, c.x, c.y) : 0, st: c.st });
  }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], b = A[j], key = a.id * 100 + b.id; if (cheb(a.x, a.y, b.x, b.y) > 6) { seen.delete(key); continue; }
    if ([[a.x, a.y], [a.cx, a.cy]].some(([x, y]) => (x === b.x && y === b.y) || (x === b.cx && y === b.cy))) {
      T.over++; if (argv.includes('--why')) console.log('l\'un sur l\'autre : j' + s.day + ' ' + ((s.minute / 60) | 0) + 'h' + s.minute % 60 + [a, b].map((c) => ` · n°${c.id} st${c.st} r${c.r}:${c.k}${c.d > 0 ? '>' : '<'} cheval ${c.x},${c.y} caisse ${c.cx},${c.cy} détour ${c.by ? c.by.length / 2 : '-'} avant ${JSON.stringify(last.get(c.id) || null)}`).join(''));
    }
    if (a.st || b.st || a.r !== b.r) continue; const q = seen.get(key) || { stop: 0, sg: Math.sign((a.k - b.k) * a.d), d: a.d === b.d }; seen.set(key, q);
    if (now.get(a.id).stuck || now.get(b.id).stuck) q.stop++; const sg = Math.sign((a.k - b.k) * a.d); if (sg && q.sg && sg !== q.sg) { if (q.d) T.pass++; else { T.cross++; if (q.stop) T.halted++; } q.sg = sg; q.stop = 0; }
  }
  last.clear(); for (const [k, v] of now) last.set(k, v);
  if (m % 1440 === 1439) { daily.push(T.cells - (daily.sum | 0)); daily.sum = T.cells; }
}
console.log(`graine ${seed}, ${days} jours, ${L().filter((c) => c.st < 2).length} attelages : cases par jour ${daily.join(' ')} · en route ${T.roll} min dont ${T.wait} à attendre (${(100 * T.wait / Math.max(1, T.roll)).toFixed(1)} %)`);
console.log(`  attelage sur attelage ${T.over} · trot ${T.trot} · sauts ${T.jump} · retournés sur place ${T.flip} · croisements ${T.cross} dont ${T.halted} avec arrêt · dépassements ${T.pass} · hors chaussée ${(100 * T.off / Math.max(1, T.off + T.on)).toFixed(1)} %`);
console.log('  ' + Object.entries(ev).map(([k, v]) => `${k} ${v}`).join(' · '));
if (argv.includes('--wear')) { const A = L().filter((c) => c.st < 2), q = (k) => { const v = A.map((c) => c[k] || 0).sort((a, b) => a - b); return `${k} ${v.map((x) => Math.round(x)).join(' ')}`; }; console.log('  entretien : ' + Object.entries(W).sort().map(([k, v]) => `${k} ${v}`).join(' · ') + ` · à terre ${down.n} min (au plus ${down.max})`); console.log('  ' + ['wr', 'bd', 'dry'].map(q).join('\n  ')); }
if (argv.includes('--where')) console.log('  attentes : ' + [...where].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + ' ' + v).join(' · '));
if (argv.includes('--flags')) { console.log('  arrêts : ' + Object.entries(FQ).sort().map(([k, v]) => k + ' ' + v).join(' · ')); const n = Math.max(1, Math.floor(said.length / 12)); said.filter((_, i) => i % n === 0).slice(0, 12).forEach((q) => console.log('  ' + q)); }
