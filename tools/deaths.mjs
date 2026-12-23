#!/usr/bin/env node
// tools/deaths.mjs — Qui meurt, de quoi, en faisant quoi : par cause, par état (métier, bête, hostile), par but en cours (mind), à quelle
// distance de chez lui et à quelle heure. Monde complet sous Node (sim_core), voyageur nourri. Sert à voir si une mécanique qui envoie les
// habitants sur les routes les fait tuer : même mesure sur un autre arbre avec --root (un worktree de main), puis comparer.
//   node tools/deaths.mjs [graine=7] [jours=20] [--root /tmp/base] [--list 30] [--goal 'survey|map']
import path from 'path';
import { pathToFileURL } from 'url';
import { ROOT } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, pos = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--'));
const seed = +(pos[0] || 7) >>> 0, days = +(pos[1] || 20), root = path.resolve(opt('--root', ROOT)), list = +opt('--list', 20), goalRe = new RegExp(opt('--goal', '^(survey|map)')); globalThis.ENCHANTIA_SEED = seed;
const imp = (m) => import(pathToFileURL(path.join(root, 'www', 'src', m + '.js')).href);
const [core, state, grid, collide, combat, LV, DW] = await Promise.all(['sim_core', 'state', 'grid', 'collide', 'combat', 'livelihood', 'data_world'].map(imp));
const s = state.createWorldState(seed); collide.installCollide(s, grid.getCell); core.populateWorld(s, { name: 'Veilleur' }); core.installSim(s);
const FL = DW.MATH_CAPS.FLAGS, d0 = s.day, cur = new Map(), by = {}, who = {}, doing = {}, cross = {}, rows = [], bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
const cls = (i) => { if (i < 0 || i >= s.npcCount) return '?'; const n = state.getNpc(s, i, {}), e = s.ext[i] || {}; return n.bitFlags & FL.BEAST ? 'bête' : n.bitFlags & FL.HOSTILE ? 'hostile' : e.cart !== undefined ? 'carter' : e.av ? 'scout' : LV.tradeOf(s, i) || '?'; };
while (s.day < d0 + days) {
  core.simTick(s);
  for (const e of state.drainSimEvents(s) || []) {
    if (e.t === 'mind') cur.set(e.idx, e.k); else if (e.t === 'mind_end') cur.delete(e.idx);
    else if (e.t === 'death') {
      const i = e.idx, n = state.getNpc(s, i, {}), x = s.ext[i] || {}, h = x.home || x.den, far = h ? Math.round(Math.hypot(n.gridX - h[0], n.gridY - h[1])) : -1;
      const c = (e.cause || (e.by >= 0 ? 'combat' : '?')) + (e.why ? ':' + e.why : ''), w = cls(i), g = cur.get(i) || (x.av ? 'voyage' : '-'), k = e.by >= 0 ? cls(e.by) : '';
      bump(by, c); bump(who, w); bump(doing, g); bump(cross, `${w} / ${c}${k ? ' par ' + k : ''}`);
      rows.push({ day: s.day, hour: (s.minute / 60) | 0, w, c, k, g, far, fd: (x.fd || []).length, x: n.gridX, y: n.gridY });
    }
  }
  if (s.combat) { let g = 0; while (s.combat && g++ < 5000) combat.runAiTurn(s, s.combat.slots[s.combat.turn]); }
  const p = s.playerIdx, x = state.getNpc(s, p); if (x.bitFlags & 1) state.setNpc(s, p, { hunger: 40, thirst: 40, cold: 0, fatigue: 20, hp: x.maxHp });
}
const top = (o, n = 30) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v}`).join(' · ') || 'rien';
const folk = rows.filter((r) => r.w !== 'bête' && r.w !== 'hostile'), away = folk.filter((r) => r.far > 40), on = rows.filter((r) => goalRe.test(r.g));
let alive = 0; for (let i = 0; i < s.npcCount; i++) if (state.getNpc(s, i, {}).bitFlags & FL.ALIVE) alive++;
console.log(`${path.relative(process.cwd(), root) || '.'} graine ${seed}, ${days} jours : ${s.npcCount} êtres dont ${alive} vivants, ${rows.length} morts dont ${folk.length} habitants (${away.length} à plus de 40 cases de chez eux)`);
console.log(`causes : ${top(by)}\nqui : ${top(who)}\nbut en cours : ${top(doing)}\nqui / cause : ${top(cross, 40)}`);
console.log(`morts pendant un but ${goalRe.source} : ${on.length}` + on.slice(0, list).map((r) => `\n  j${r.day} ${r.hour}h ${r.w} ${r.c}${r.k ? ' par ' + r.k : ''}, but ${r.g}, à ${r.far} cases de chez lui (${r.x},${r.y})`).join(''));
console.log(`habitants morts loin de chez eux :` + away.slice(0, list).map((r) => `\n  j${r.day} ${r.hour}h ${r.w} ${r.c}${r.k ? ' par ' + r.k : ''}, but ${r.g}, à ${r.far} cases (${r.x},${r.y})${r.fd ? ', ' + r.fd + ' trouvailles en tête' : ''}`).join(''));
