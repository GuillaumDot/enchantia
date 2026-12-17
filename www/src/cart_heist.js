// www/src/cart_heist.js — Braquer sur les grands chemins (pur, 0 DOM/Three ; aléa = graine). Menacé (« Vide ta charrette ! »,
// « Descends de cheval ! »), un roulier ou un cavalier fait l'une de trois choses selon qui il est et qui le menace (reactOf) :
//   il CÈDE devant bien plus fort, plus nombreux ou redouté, ou quand il est blessé, à bout : mains levées, il laisse prendre ;
//   il FUIT quand il n'ose ni l'un ni l'autre : le roulier saute de son siège et détale (la charrette reste, avec son cheval), le
//     cavalier pique des deux et file au galop ; dans les deux cas il donnera l'alarme (repute : « rançonner », lui pour témoin) ;
//   il SE BAT s'il est plus aguerri que le héros, d'un moral solide, ou tête brûlée (un sur quatre) : rancune et combat.
// Le JETER À BAS (siège ou selle) : force du héros contre la sienne, la selle d'un bon cheval tient mieux, par surprise (accroupi)
// c'est plus facile. Réussi : il tombe, sonné un quart d'heure, se relève pour fuir ou se battre ; raté : il réagit aussitôt.
// Toujours « frapper un habitant ». Son cheval reste là : à prendre (steed.js). Le cavalier qui a cédé ou qu'on a laissé reprend sa
// bête si elle est encore là quand le héros s'éloigne. Un cavalier retient son cheval une case devant le héros (on peut lui parler),
// trois quarts d'heure au plus. État : charrette c.fl (minute où le roulier l'a quittée) ; s.wt.heist = Map(être -> { k: 'run' |
// 'yield' | 'down', c (charrette), h (cheval), t }) ; s.wt.hail = [cavalier retenu, minute].
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { cartsOf } from './caravan.js';
import { driverOf, forceOf } from './carter.js';
import { stepRiders, mountOf } from './riders.js';
import { horseLv } from './cart_make.js';
import { commit } from './repute.js';
import { mates } from './squad.js';
import { provoke } from './relations.js';
import { enterCombat } from './combat.js';
import { knockOut } from './afflict.js';
import { takeHorse, stepSteed } from './steed.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, K = {};
export const HEIST = Object.freeze({ bold: 150, grip: 0.8, saddle: 6, sneak: 15, fall: 8, stun: 15, gap: 9, leash: 14, far: 8, back: 60, hold: 90, gallop: 30, hail: 45 });
// moral des braves ; part de sa force qui le tient en place ; ce qu'ajoute la selle par niveau du cheval ; surprise ; dégâts de la
// chute ; minutes sonné ; cases où le fuyard se sent en sûreté, où il s'arrête ; héros « parti » de la charrette ; minutes avant de
// revenir, mains levées, de galop, retenu par le héros.
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const clock = (s) => s.day * 1440 + s.minute;
const heat = (s) => { const T = transientOf(s); return T.heist || (T.heist = new Map()); };
const cartOf = (s, i) => { const e = s.ext[i]; return (e && e.cart > 0 && cartsOf(s).find((c) => c.id === e.cart && c.drv === i && c.st < 2)) || null; };
const riderOf = (s, i) => { const e = s.ext[i]; return e && e.ride && !e.follow ? mountOf(s, i) : -1; }; // sa monture, s'il est en selle

// Ce que fait l'être i menacé par le héros : 'yield' | 'flee' | 'fight'. edge : ce que le héros paraît de plus (ou de moins) fort.
export function reactOf(s, i, edge = 0) {
  const n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P);
  const gang = 1 + mates(s).filter((j) => { const q = getNpc(s, j, K); return !(q.bitFlags & FL.BEAST) && cheb(q, n) <= 4; }).length;
  if (p.level + edge >= n.level + 2 || gang >= 3 || p.dread > 140 || n.moral < 60 || n.hp * 2 < n.maxHp) return 'yield';
  return n.level > p.level + edge || n.moral >= HEIST.bold || (hash2D(i, 0xb01d, s.seed) >>> 0) % 4 === 0 ? 'fight' : 'flee';
}
function fight(s, i, text) { // il défend son bien, et ceux qui voient ça aussi (relations.provoke)
  const e = s.ext[i], n = getNpc(s, i, N); if (e && e.follow) e.follow = 0;
  provoke(s, i, true); enterCombat(s, s.playerIdx); s.events.push({ t: 'cart_rob', drv: i, idx: i, fight: 1, x: n.gridX, y: n.gridY, tick: s.tick });
  return { text, close: true, combat: true, fight: true };
}
function bolt(s, i, tx, ty, away, steps = 2) { // deux cases par minute : loin de (tx, ty), ou vers lui ; false s'il est coincé
  for (let m = 0; m < steps; m++) {
    const n = getNpc(s, i, K); let best = null, bd = away ? Math.hypot(n.gridX - tx, n.gridY - ty) : 1e9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = n.gridX + dx, y = n.gridY + dy; if ((!dx && !dy) || s.blocked(x, y, i)) continue;
      const d = Math.hypot(x - tx, y - ty); if (away ? d > bd : d < bd) { bd = d; best = [x, y]; }
    }
    if (!best) return m > 0; setNpc(s, i, { gridX: best[0], gridY: best[1] });
  }
  return true;
}

// Le roulier de c lâche tout et détale (menacé, ou relevé après sa chute). Retourne la réplique du dialogue.
export function fleeCart(s, c, quiet = false) {
  const i = c.drv, p = getNpc(s, s.playerIdx, P); c.fl = c.fl ?? clock(s); delete c.rob; heat(s).set(i, { k: 'run', c: c.id }); bolt(s, i, p.gridX, p.gridY, true);
  if (!quiet) commit(s, 'extort', c.cx, c.cy, { victim: i, wit: [i], value: 0, town: c.to ?? c.own });
  s.events.push({ t: 'cart_flee', id: c.id, drv: i, x: c.cx, y: c.cy, tick: s.tick });
  return { text: '« Au voleur ! Au voleur ! » Il saute à bas de son siège et détale à travers champs. La charrette reste là, son cheval dans les brancards ; lui donnera l\'alarme.', close: true, flee: true };
}
function spur(s, i, text, quiet = false) { // le cavalier pique des deux (riders.stepRiders.hold : galop)
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY; heat(s).set(i, { k: 'run', t: clock(s) });
  if (!quiet) commit(s, 'extort', x, y, { victim: i, wit: [i], value: 0 });
  s.events.push({ t: 'cart_flee', drv: i, rider: 1, x, y, tick: s.tick });
  return { text, close: true, flee: true };
}
function unhorse(s, i, h) { const e = s.ext[i], he = s.ext[h], n = getNpc(s, i, N); delete e.mount; delete he.rider; delete he.cart; he.of = i; he.home = [n.gridX, n.gridY]; } // à terre : la bête reste là, toujours à lui
function remount(s, i, h) { // sa bête est encore là, à trois cases : il se remet en selle
  const e = s.ext[i], he = h >= 0 ? s.ext[h] : null; if (!e || !he || he.of !== i || he.follow || !(getNpc(s, h, K).bitFlags & FL.ALIVE) || cheb(getNpc(s, h, K), getNpc(s, i, N)) > 3) return false;
  delete he.of; he.rider = i; he.cart = 0; e.mount = h; return true;
}

// « Descends de cheval ! » au cavalier i. Retourne { text, close, fight | flee }.
export function holdUp(s, i) {
  const h = riderOf(s, i); if (h < 0) return { text: 'Il n\'est pas en selle.' };
  const r = reactOf(s, i), n = getNpc(s, i, N), x = n.gridX, y = n.gridY;
  if (r === 'fight') return fight(s, i, '« Mon cheval ? Viens donc le prendre ! »');
  if (r === 'flee') return spur(s, i, '« Hue ! » Il pique des deux et file au galop : au prochain bourg, on saura.');
  unhorse(s, i, h); setNpc(s, i, { moral: Math.max(0, n.moral - 30) }); heat(s).set(i, { k: 'yield', h, t: clock(s) });
  s.events.push({ t: 'cart_rob', drv: i, idx: i, x, y, tick: s.tick });
  const t = takeHorse(s, h, 'threat');
  return { text: `Il met pied à terre, les mains levées, et te tend les rênes. « Prends-le… mais on saura qui a fait ça. »${t.ok ? '' : ' ' + t.text}`, close: true, horse: t.ok ? h : -1 };
}

// Jeter à bas de son siège le roulier i, ou de sa selle le cavalier i. Retourne { text, close, down | fight | flee }.
export function unseat(s, i) {
  const c = cartOf(s, i), h = c ? -1 : riderOf(s, i); if (!c && h < 0) return { text: 'Il a déjà les pieds sur terre.' };
  const hero = s.playerIdx, p = getNpc(s, hero, P), n = getNpc(s, i, N), x = n.gridX, y = n.gridY, now = clock(s);
  if (p.fatigue > 235) return { text: 'Tes bras ne suivent plus : il faut souffler.' };
  const pull = forceOf(s, hero) + (p.posture % 3 ? HEIST.sneak : 0) + ((hash2D(i, now >> 2, s.seed ^ 0x9a11) >>> 0) % 21) - 10, grip = forceOf(s, i) * HEIST.grip + (h >= 0 ? horseLv(s, h) * HEIST.saddle : 0);
  setNpc(s, hero, { fatigue: Math.min(255, p.fatigue + 8) }); commit(s, 'assault', x, y, { victim: i, wit: [i], town: c ? c.to ?? c.own : undefined });
  s.events.push({ t: 'cart_pull', drv: i, idx: i, ok: pull >= grip ? 1 : 0, rider: c ? 0 : 1, x, y, tick: s.tick });
  if (pull < grip) { // il tient bon, et sait maintenant à qui il a affaire
    if (reactOf(s, i, -2) === 'fight') return fight(s, i, c ? 'Tu l\'empoignes par le col : il se cale contre la ridelle et te repousse du pied. « À moi ! »' : 'Tu saisis sa botte : il serre les genoux, sa bête fait un écart, et il tire sa lame. « À moi ! »');
    return c ? Object.assign(fleeCart(s, c, true), { text: 'Tu l\'empoignes par le col : il t\'échappe, saute de l\'autre côté et détale en criant au voleur.' }) : spur(s, i, 'Tu saisis sa botte : il t\'arrache son pied d\'un coup de talon et file au galop.', true);
  }
  setNpc(s, i, { hp: Math.max(1, n.hp - HEIST.fall * (c ? 1 : 2)), moral: Math.max(0, n.moral - 20) });
  if (c) { c.fl = now; delete c.rob; bolt(s, i, p.gridX, p.gridY, false, 1); } else unhorse(s, i, h); // à terre, du côté du héros
  knockOut(s, i, hero, 0); s.ext[i].ko = s.tick + HEIST.stun * 10; heat(s).set(i, { k: 'down', c: c ? c.id : 0, h, t: now });
  return { text: c ? 'Tu l\'empoignes par le col et le jettes à bas de son siège : il roule dans l\'ornière, sonné. La charrette est à toi, le temps qu\'il se relève.' : 'Tu saisis sa botte et pousses : il vide les étriers et s\'écrase sur la route, sonné. Son cheval fait trois pas et s\'arrête.', close: true, down: true };
}

// Sujets de dialogue (cart_jobs.cartChoices) : roulier (c = sa charrette) ou cavalier en selle.
export function heistChoices(s, i, mode, c) {
  if (mode !== 'root' || !s.ext[i] || s.ext[i].follow) return [];
  if (c) return c.fl !== undefined ? [] : c.rob === undefined ? [{ k: 'heist:pull', label: 'Le jeter à bas de son siège' }] : c.h >= 0 ? [{ k: 'heist:horse', label: 'Dételle ton cheval, je le prends.' }] : [];
  return riderOf(s, i) >= 0 && !heat(s).has(i) ? [{ k: 'heist:down', label: 'Descends de cheval !' }, { k: 'heist:pull', label: 'Le jeter à bas de sa selle' }] : [];
}
export function heistChoose(s, i, k, c) {
  if (k === 'heist:pull') return unseat(s, i);
  if (k === 'heist:down') return holdUp(s, i);
  if (k !== 'heist:horse' || !c || c.rob === undefined) return null;
  const r = takeHorse(s, c.h, 'threat');
  return { text: r.ok ? 'Il défait les traits d\'une main qui tremble. « Sans lui, ma charrette ne vaut plus rien… » Le cheval te suit ; la charrette reste là, brancards à terre.' : r.text, close: r.ok, horse: r.ok ? c.h : -1 };
}

// Un cavalier retient-il sa bête cette minute ? 1 : oui (mains levées, à terre, ou le héros le hèle) ; < 0 : cases de plus (il fuit).
stepRiders.hold = (s, i, e, n) => {
  const H = s.wt && s.wt.heist, st = H && H.get(i); if (st) return st.k === 'run' ? (mountOf(s, i) >= 0 ? -2 : -1) : 1;
  if (s.hl && s.hl.gal && s.hl.gal[i] > s.tick) return -2; const ov = s.react && s.react[i]; if (ov && ov.act === 'hail') return 1; // un brigand le hèle : il s'arrête, ou file au galop (hail_road.js)
  if (s.playerIdx < 0 || s.combat) return 0;
  const T = transientOf(s), d = cheb(n, getNpc(s, s.playerIdx, P)), now = clock(s);
  if (d > 1) { if (T.hail && T.hail[0] === i && d > 3) delete T.hail; return 0; }
  if (!T.hail || T.hail[0] !== i) T.hail = [i, now];
  return now - T.hail[1] < HEIST.hail ? 1 : 0;
};

function rise(s, i, st, c, dh, x, y) { // relevé de sa chute : il se bat si le héros est encore là et qu'il en a le cœur, sinon il file
  if (dh <= HEIST.gap && !s.combat && reactOf(s, i) === 'fight') { heat(s).delete(i); if (c) delete c.fl; fight(s, i, ''); return; }
  st.k = 'run'; st.t = clock(s); if (c) fleeCart(s, c, true); else { remount(s, i, st.h); s.events.push({ t: 'cart_flee', drv: i, rider: 1, x, y, tick: s.tick }); }
}
// Une minute : les rouliers qui ont fui se cachent puis reviennent, les cavaliers à terre se relèvent ou reprennent leur bête, le
// cheval du héros suit (steed.stepSteed). Retourne le nombre d'affaires en cours.
export function stepHeist(s) {
  stepSteed(s); if (s.playerIdx < 0) return 0;
  const H = heat(s), L = cartsOf(s), p = getNpc(s, s.playerIdx, P), now = clock(s); let k = 0;
  for (const c of L) {
    if (c.fl === undefined) continue;
    const i = c.drv, n = c.st < 2 ? driverOf(s, c, N) : null, st = n ? H.get(i) || (H.set(i, { k: 'run', c: c.id }), H.get(i)) : null;
    if (!n) { delete c.fl; H.delete(i); continue; } // mort, ou la charrette est perdue : il rentre à pied (carter.strand)
    k++; if (n.bitFlags & (FL.ASLEEP | FL.COMBAT)) continue; // sonné au bord du chemin, ou il se bat
    const dh = cheb(n, p), dc = Math.max(Math.abs(n.gridX - c.cx), Math.abs(n.gridY - c.cy)), hc = Math.max(Math.abs(p.gridX - c.cx), Math.abs(p.gridY - c.cy)), t = now - c.fl;
    if (st.k === 'down') { rise(s, i, st, c, dh, n.gridX, n.gridY); continue; }
    if (t < HEIST.back && hc <= HEIST.far) { if (dh < HEIST.gap && dc < HEIST.leash) bolt(s, i, p.gridX, p.gridY, true); continue; } // le héros est à sa charrette : il se tient loin
    if (dc <= 1 || t > HEIST.back * 2 || !bolt(s, i, c.cx, c.cy, false)) { delete c.fl; H.delete(i); } // il revient, remonte (carter.stepCarter) et repart
  }
  for (const [i, st] of H) {
    if (st.c) { const c = L.find((q) => q.id === st.c); if (!c || c.fl === undefined || c.drv !== i) H.delete(i); continue; }
    const e = s.ext[i], n = getNpc(s, i, N); if (!e || !e.ride || !(n.bitFlags & FL.ALIVE)) { H.delete(i); continue; }
    k++; if (n.bitFlags & FL.COMBAT) continue;
    const dh = cheb(n, p);
    if (st.k === 'down') { if (!(n.bitFlags & FL.ASLEEP)) rise(s, i, st, null, dh, n.gridX, n.gridY); }
    else if (st.k === 'yield' ? dh > HEIST.gap || now - st.t > HEIST.hold : now - st.t > HEIST.gallop) { if (st.k === 'yield') remount(s, i, st.h); H.delete(i); }
  }
  return k;
}
