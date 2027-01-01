// www/src/regards_fx.js — Ce que l'on voit des regards dans la rue (rendu) : le témoin de regards.js se tourne vers celui qu'il juge et le
// montre par un geste (s'incliner devant le rang, un signe de tête au cran, un salut à l'ami, un regard admiratif, tendre la main au
// riche, reculer devant la menace, bras croisés d'envie, secouer la tête devant la crasse, rire du dépareillé, cracher de mépris) ; le fier
// méprisé réplique en le toisant ; celui qui a peur recule et cherche un abri. Une ou deux voix par vague (celles près du héros), les
// autres se taisent. Les acclamations, remerciements et félicitations d'acclaim.js passent par le même journal. Lit s.rgs.log sans rien
// écrire dans le cœur. Appelé par gfx_carry.stepCarryGfx, après carry_fx.
import { hash2D } from './state.js';
import { showBark } from './npc_barks.js';

const F = { seen: new WeakSet(), barkT: 0 };
// Réaction -> gestes (le premier qui existe dans le squelette).
export const RG_GEST = Object.freeze({ bow: ['bow_curt', 'bow', 'nod'], nod: ['nod', 'nod_curt'], admire: ['nod_slow', 'wave_low'], wave: ['wave_low', 'wave'],
  pity: ['nod_slow', 'shake_head'], beg: ['beg'], back: ['back_off'], envy: ['arms_crossed'], sniff: ['shake_head'], mock: ['laugh', 'taunt'],
  spit: ['spit', 'shake_head'], scorn: ['arms_crossed', 'shake_head'], retort: ['taunt', 'arms_crossed'], cower: ['back_off'], warn: ['arms_crossed', 'shake_head'], // warn : le guet devant une bête à crocs (beast_fear.js)
 
  cheer: ['cheer', 'clap', 'nod'], bet: ['count_coins', 'handshake', 'nod'], calm: ['calm_hands', 'back_off'], call: ['call_out', 'point'], gasp: ['gasp', 'cover_head', 'startle'], thank: ['bow_deep', 'bow', 'nod'], praise: ['clap', 'nod', 'wave_low'] }); // les trois derniers : exploits, bonté, progrès (acclaim.js)
const LOUD = { calm: 0, call: 0, bet: 1, warn: 0, retort: 0, cower: 0, thank: 0, cheer: 1, praise: 1, spit: 1, mock: 1, beg: 1, bow: 2, admire: 2, wave: 2, pity: 2 };

function react(ctx, s, r) {
  const [, w, i, k] = r, m = ctx.entityMeshes.get(w + 1), o = i >= 0 ? ctx.entityMeshes.get(i + 1) : null; if (!(i === s.playerIdx ? showBark.there(m) : m && m.visible)) return null;
  const u = m.userData;
  if (o) u.ntc = { x: o.position.x, z: o.position.z, t: 0, life: 2.4, look: 2.4, fl: false, face: k !== 'cower' }; // npc_life.npcPost : il se tourne vers lui (celui qui a peur le regarde sans lui faire face)
  const R = u.rig; if (R && R.has) for (const g of RG_GEST[k] || []) if (R.has(g)) { R.play(m, g); break; }
  return m;
}

// Une ou deux répliques par vague : la réplique du fier et la peur d'abord, puis le plus proche du héros.
function barks(ctx, s, wave) {
  if (!ctx.barks || F.barkT > 0 || !wave.length) return 0;
  const h = ctx.entityMeshes.get(s.playerIdx + 1), hx = h ? h.position.x : 0, hz = h ? h.position.z : 0;
  const d2 = (m) => (m.position.x - hx) ** 2 + (m.position.z - hz) ** 2, loud = (k) => LOUD[k] ?? 3;
  wave.sort((a, b) => loud(a[0][3]) - loud(b[0][3]) || d2(a[1]) - d2(b[1]));
  let n = 0;
  for (const [r, m] of wave) {
    const t = r[5]; if (!t || d2(m) > 900) continue;
    showBark(ctx.barks, m, t, r[3] === 'retort' || r[3] === 'cower' || r[3] === 'warn' || r[3] === 'call', 0, r[2]); m.userData.talkT = 2.2; if (++n >= 2) break;
  }
  if (n) F.barkT = 2 + ((hash2D(n, s.minute | 0, 7) >>> 0) % 3) * 0.4;
  return n;
}

// Par image : les réactions nouvelles du journal (chacune une fois).
export function stepRegardsFx(ctx, s, dt) {
  F.barkT -= dt;
  const L = (s.rgs && s.rgs.log) || [], wave = [];
  for (const r of L) if (!F.seen.has(r)) { F.seen.add(r); const m = react(ctx, s, r); if (m) wave.push([r, m]); }
  return barks(ctx, s, wave);
}
