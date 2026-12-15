// www/src/ghost_hunt.js — Les spectres meurtriers (pur, headless). Loin du héros, à 2 h du matin, un meurtrier tue une nuit sur trois
// le premier vivant qui s'attarde dans son périmètre (les brigands, ses semblables, passent). Le garde du bourg le plus proche met
// sa tête à prix dès qu'il a tué (quête « spectre » de quests.js) : la prime tombe quand il est brisé au combat ou que ses os sont
// en terre. Victimes de la partie comptées dans s.w.gh.k (clé -> nombre) ; celles d'avant viennent de l'histoire de la ruine.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { heroName } from './dynasty.js';
import { ghostsOf, seedOf, moodOfRec, G, ST, GH } from './ghosts.js';
import { ruinList, atName, nearTown } from './ruin_past.js';
import { MOOD, REACH } from './ghost_mind.js';

const FL = MATH_CAPS.FLAGS, N = {}, BOUNTY_R = 160, HOUR = 2 * 60;
const killsOf = (s) => { const gh = ghostsOf(s); return gh.k || (gh.k = {}); };
const de = (n) => (/^[AEIOUYÉÈ]/i.test(n) ? 'd\'' : 'de ') + n;

// Tous les spectres meurtriers qui hantent encore l'île : { key, n, x, y, r, vic, place, rec }.
// key = clé de ruine (« f123:2 »), ou « g » + id pour un mort de la partie (brigand cruel, par exemple).
export function murderers(s) {
  const gh = ghostsOf(s), K = killsOf(s), out = [];
  for (const p of ruinList(seedOf(s))) p.ghosts.forEach((g, k) => {
    const key = p.id + ':' + k; if (g.mood !== MOOD.MURDER || gh.a.includes(key)) return;
    out.push({ key, n: g.n, x: g.at[0], y: g.at[1], r: REACH[MOOD.MURDER], vic: g.vic + (K[key] | 0), place: atName(p), rec: gh.g.find((q) => q[G.KEY] === key) || null });
  });
  for (const rec of gh.g) {
    if (rec[G.SRC] < 0 || rec[G.ST] === ST.CORPSE || moodOfRec(s, rec) !== MOOD.MURDER) continue;
    const key = 'g' + rec[G.ID], t = nearTown(rec[G.X], rec[G.Y]);
    out.push({ key, n: heroName(s, rec[G.SRC]), x: rec[G.X], y: rec[G.Y], r: REACH[MOOD.MURDER], vic: K[key] | 0, place: t ? `${t.dir} ${de(t.name)}` : 'sur la lande', rec });
  }
  return out;
}

// Une fois par nuit : chaque meurtrier hors de vue du héros prend une vie dans son périmètre, une nuit sur trois.
export function stepProwl(s, clk) {
  if (!clk || s.minute !== HOUR) return 0;
  const me = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N) : null, px = me ? me.gridX : 1e9, py = me ? me.gridY : 1e9, K = killsOf(s);
  let dead = 0;
  for (const m of murderers(s)) {
    if (Math.hypot(m.x - px, m.y - py) <= GH.NEAR + 4 || (m.rec && (m.rec[G.SLOT] >= 0 || m.rec[G.ST] === ST.BANISHED))) continue; // devant le héros, il se montre au lieu de tuer dans l'ombre
    if ((hash2D(s.day, m.x * 131 + m.y, 0x9a1) >>> 0) % 3) continue;
    let v = -1, bd = m.r + 0.5;
    for (let i = 0; i < s.npcCount; i++) {
      if (i === s.playerIdx) continue;
      const n = getNpc(s, i, N), f = n.bitFlags;
      if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.GHOST | FL.COMBAT | FL.HOSTILE) || (n.ageLife & 7) < 2) continue;
      const d = Math.hypot(n.gridX - m.x, n.gridY - m.y); if (d < bd) { bd = d; v = i; }
    }
    if (v < 0) continue;
    const n = getNpc(s, v, N);
    setNpc(s, v, { hp: 0, bitFlags: (n.bitFlags & ~(FL.ALIVE | FL.ASLEEP)) | FL.DEAD, stateTimer: 0 });
    s.events.push({ t: 'death', idx: v, cause: 'ghost', key: m.key, tick: s.tick }); // tué par un mort : il ne revient pas (ghosts.js)
    K[m.key] = (K[m.key] | 0) + 1; dead++;
  }
  return dead;
}

// Prime qu'un garde posté en (x, y) peut offrir : le meurtrier le plus proche qui a déjà tué. null s'il n'y en a pas.
export function spectreBounty(s, x, y) {
  let best = null, bd = BOUNTY_R;
  for (const m of murderers(s)) { if (m.vic < 1) continue; const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m; } }
  return best && { k: 'spectre', key: best.key, n: 1, rw: 60 + 25 * Math.min(6, best.vic), x: best.x, y: best.y, r: best.r, place: best.place, foe: best.n, vic: best.vic };
}
export const spectreGone = (s, key) => !murderers(s).some((m) => m.key === key);
