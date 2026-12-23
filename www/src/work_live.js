// www/src/work_live.js — Ce qu'il y a de vivant à l'ouvrage (rendu, PNJ proches : anim_live.stepAnimLive, une fois par image et par être ;
// la simulation n'en sait rien). Trois choses :
//  - le souffle : toutes les 15 à 40 s (sa graine), il s'arrête après un coup, se redresse, l'outil en main, et s'éponge le front, s'essuie
//    la paume, se tient les reins ou regarde autour (clips_breath.js) ; la tenue de travail attend dessous (son horloge s'arrête : ni bruit ni
//    étincelle), puis reprend au même point. Chargé ou en faction : la tête seule, la tenue continue ;
//  - les voisins : u.wkN (quelqu'un à moins de 3 m, à l'arrêt) et u.wkB (une bête) disent à npc_life quels gestes ont un sens (causer,
//    étriller : gest_trade.workOf.from) ; pendant ce geste, le corps est tourné vers l'autre ;
//  - en approchant de sa chose, il la regarde déjà.
import { hash2D } from './state.js';
import { holdLook } from './body_focus.js';
import { MATH_CAPS } from './data_world.js';

export const WLIVE = Object.freeze({ every: [15, 40], after: [0.06, 0.6], late: 3, scan: 0.5, near: 3, out: 3.6, eye: 5 }); // s ; fenêtre après l'impact ; au plus tard ; m
const TIRED = ['breath_brow', 'breath_hands', 'breath_back', 'breath_look'], CM = MATH_CAPS.CELL_M;
const MIND = /^(idle|walk|talk|listen|breath_|read|write|pray|bless|meditate|think|trace_rune|beg|rattle_cup|drill|sit_|sleep|lie_|kneel|eat|drink|mourn|crouch|hold_|weep|dance|sing|clap|surrender|bound|cradle|carry_wounded|push_|pull_|strain)/; // rien à souffler, ou les yeux pris
const STILL = /^(carry|guard|arms_crossed|hands_|hand_on_hilt|fish_wait|weigh_goods|count_coins)/, WARD = /^(work|watch|patrol)$/;
const base = (n) => { const i = n.indexOf('@'); return i > 0 ? n.slice(0, i) : n; };

// Dans combien de temps (s) l'être i souffle, après son k-ième souffle ; quel geste, sur quelle tenue ('' : aucun).
export const breathIn = (i, k) => WLIVE.every[0] + ((hash2D(i, k, 0x50F) >>> 0) % 1000) / 999 * (WLIVE.every[1] - WLIVE.every[0]);
export function breathFor(stance, i, k) {
  const n = base(stance || ''); if (!n || MIND.test(n)) return '';
  return STILL.test(n) ? 'breath_watch' : TIRED[((hash2D(i, 1, 0x510) >>> 0) + k) % TIRED.length]; // à la suite : jamais deux fois le même
}

const stOf = (u, i) => u.wlvS || (u.wlvS = { t: breathIn(i, 0) * 0.6, k: 0, w: 0, e: null, a: null, r: 1, sc: (i % 5) * 0.1, ey: '' });
const free = (S) => { if (S.e) { S.e.rate = S.r; S.e = S.a = null; } }; // la tenue repart d'où elle s'était arrêtée

// Le souffle de l'être i (corps m, u ; rig R). ok : à l'ouvrage, éveillé, hors combat.
export function stepBreath(m, u, R, i, dt, ok) {
  const S = stOf(u, i), F = R.flow, e = F.stance && !F.stance.out ? F.stance : null, act = F.act && !F.act.out ? F.act : null;
  if (S.e && (S.a !== F.act || S.a.out || S.e !== e)) free(S);
  if (S.e || !ok || !e || act || F.dead || u.spd > 0.15 || u.talkT > 0 || u.tkT > 0 || u.reach || u.wlS || u.svS || (u.fcs && u.fcs.pri > 1)) return;
  if ((S.t -= dt) > 0) return;
  const c = breathFor(e.D.name, i, S.k); if (!c || !R.has(c)) { S.t = 4; return; }
  const hit = c !== 'breath_watch' && e.D.ev && e.D.ev.length ? e.D.ev[0][0] : -1; S.w += dt;
  if (hit >= 0 && S.w < WLIVE.late && !(e.t >= hit + WLIVE.after[0] && e.t <= hit + WLIVE.after[1])) return; // il finit son coup
  const a = R.play(m, c); S.w = 0; S.t = breathIn(i, ++S.k); if (!a) return;
  if (c !== 'breath_watch') { S.e = e; S.r = e.rate; S.a = a; e.rate = 0; }
}

function around(L, it, u, hero) { // qui est là, à l'arrêt : le plus proche ; celui qu'on avait garde sa place jusqu'à 3,6 m
  const m = it.mesh; let who = null, beast = null, dw = WLIVE.near, db = WLIVE.near;
  const see = (o, v) => {
    const d = Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z), had = v.beast ? u.wkB === o : u.wkN === o; if (d > (had ? WLIVE.out : WLIVE.near) || !o.visible || v.hide || (!had && v.spd > 0.3)) return;
    if (v.beast) { if ((had ? 0 : d) < db) { db = had ? 0 : d; beast = o; } } else if (!v.fight && !/^(sleep|lie_)/.test(v.act || '') && (had ? 0 : d) < dw) { dw = had ? 0 : d; who = o; }
  };
  for (const q of L.near) if (q !== it) see(q.mesh, q.mesh.userData); if (hero) see(hero, hero.userData);
  u.wkN = who; u.wkB = beast;
}

// Par image : it = { i, mesh, a } de L.near ; hero : le corps du héros (il compte comme voisin) ; ok : vivant, éveillé, hors combat.
export function stepWorkLive(L, it, hero, dt, ok) {
  const m = it.mesh, u = m.userData, a = it.a, R = u.rig; if (!R || !R.flow) return;
  if (!u.wlvS && !(ok && a && WARD.test(a.act))) return;
  const on = !!(ok && a && a.arrived && WARD.test(a.act)), S = stOf(u, it.i); stepBreath(m, u, R, it.i, dt, on);
  if (!on || a.act !== 'work') {
    u.wkN = u.wkB = null;
    if (ok && a && a.act === 'work' && a.fx !== null && !(u.talkT > 0)) { // il arrive : les yeux déjà sur la chose
      const x = a.fx * CM, z = a.fy * CM, k = a.fx + ',' + a.fy; if (S.ey !== k && Math.hypot(x - m.position.x, z - m.position.z) < WLIVE.eye) { S.ey = k; holdLook(m, { x, z, h: 0.9, sec: 3, pri: 0 }); }
    }
    return;
  }
  if ((S.sc -= dt) > 0) return; S.sc = WLIVE.scan; around(L, it, u, hero);
  const o = u.act === 'talk' ? u.wkN : u.act === 'curry_horse' ? u.wkB : null;
  if (o && !(u.talkT > 0)) holdLook(m, { m: o, sec: WLIVE.scan * 2.2, pri: 1, face: true }); // tourné vers l'autre, tant que le geste dure
}
