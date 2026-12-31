// www/src/sf_pick.js — Le Souffle, 7 : ce que le pouce a sous la main (pur, 0 DOM). Un gros bouton (Frapper, ou le Coup décisif quand l'élan est
// plein), Parer et Esquiver à places fixes, et une seule place pour « le geste du moment » : celui que la lecture conseille, ou ce que
// l'instant offre (ligoter, fuir, apaiser, un sort, une arme). Tout le reste (Devancer, Frapper fort, Feinter, Pousser, Souffler, la voix,
// les soins, les objets) est dans « Tout ». Ce que le héros a compris du corps d'en face allume la bonne réponse : bien lire se voit, se
// laisser tromper aussi. Pendant l'action, le gros bouton montre le geste choisi et sert à l'appui.
//   sfList(s, me, tg, base, o)  les réponses possibles + les gestes de base qui servent encore (ui_tactics)   pickBreath(list, ap, mine)
import { previewAction } from './combat.js';
import { MOVES, ATT, DEF, worthOf } from './sf_moves.js';
import { elanOf, breathOf, canAct, ELAN } from './sf_mods.js';
import { canDo } from './act_pick.js';
import { armsOf, SWAP } from './sf_swap.js'; import { WEAPON_MATRIX } from './data_gear.js';
import { GROUND, heroDown } from './sf_ground.js';
import { spellPick, SPICO } from './spell_pick.js'; import { SPELLS } from './spells.js'; import { inPeril, QUIT } from './sf_quit.js'; import { bindable, soothable, gazeOdds } from './sf_catch.js'; import { tameInfo } from './taming.js'; import { getNpc } from './state.js';

const svg = (d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E${d}%3C/svg%3E")`, INK = "stroke='%232a2018' stroke-width='2.5' stroke-linejoin='round'";
export const SFICO = Object.freeze({
  quick: svg(`%3Cpath d='M43 6L23 31l-6-6z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M17 25l6 6-4 3-7 8-5-5 8-7z' fill='%238a5a30' ${INK}/%3E%3Cpath d='M5 9h14M4 16h9M11 3h12' stroke='%23e8d2a0' stroke-width='3' stroke-linecap='round'/%3E`),
  heavy: svg(`%3Cpath d='M19 10h10v18l-5 7-5-7z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M12 10h24M24 10V3' fill='none' stroke='%238a5a30' stroke-width='5' stroke-linecap='round'/%3E%3Cpath d='M5 41l9-6M24 46v-7M43 41l-9-6' stroke='%23e06a3a' stroke-width='3.5' stroke-linecap='round'/%3E`),
  feint: svg("%3Cpath d='M27 5L10 24l5 5z' fill='none' stroke='%23b9ac98' stroke-width='2.4' stroke-dasharray='4 3' stroke-linejoin='round'/%3E" + `%3Cpath d='M44 13L25 34l6 5z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M10 38c5 6 12 6 17 2' fill='none' stroke='%23e8d2a0' stroke-width='3.2' stroke-linecap='round'/%3E`),
  dodge: svg(`%3Ccircle cx='14' cy='10' r='5.5' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M9 18h10l3 13-4 12h-7l1-12z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M27 13c10 1 13 9 10 18' fill='none' stroke='%23e8d2a0' stroke-width='4.5' stroke-linecap='round'/%3E%3Cpath d='M29 30l7 11 9-10z' fill='%23e8d2a0' ${INK}/%3E`),
  final: svg(`%3Cpath d='M24 2l5 23-5 21-5-21z' fill='%23ffe9b0' ${INK}/%3E%3Cpath d='M4 25h9M35 25h9M9 9l7 7M39 9l-7 7M9 41l7-7M39 41l-7-7' stroke='%23f0c060' stroke-width='3.4' stroke-linecap='round'/%3E`),
  talk: svg(`%3Cpath d='M7 10h34v21H22l-9 8v-8H7z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M14 18h20M14 24h13' stroke='%238a5a30' stroke-width='2.5' stroke-linecap='round'/%3E`),
  swap: svg(`%3Cpath d='M10 6l15 17-5 5L6 11z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M41 7c-12 6-16 18-13 33' fill='none' stroke='%238a5a30' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M41 7L28 40' stroke='%23efe6d6' stroke-width='1.8'/%3E%3Cpath d='M6 33c4 8 11 9 16 6M6 33l1 8M6 33l8 1' fill='none' stroke='%23e8d2a0' stroke-width='3' stroke-linecap='round'/%3E`),
  gfeign: svg(`%3Cpath d='M4 34h40' stroke='%238a5a30' stroke-width='3'/%3E%3Ccircle cx='11' cy='27' r='5' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M17 23h20l6 9H17z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M20 8h8l-8 8h8M33 5h6l-6 6h6' fill='none' stroke='%23b9ac98' stroke-width='2.6'/%3E`),
  gcrawl: svg(`%3Cpath d='M44 39H4' stroke='%238a5a30' stroke-width='3'/%3E%3Ccircle cx='15' cy='23' r='5.5' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M20 25l19 5v6H20l-9 0 4-6z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M12 9H3l5-5M3 9l5 5' fill='none' stroke='%23e8d2a0' stroke-width='3.4' stroke-linecap='round'/%3E`),
  gbeg: svg(`%3Cpath d='M24 5l5 15v17l-5 6-5-6V20z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M24 9v30' stroke='%238a5a30' stroke-width='2'/%3E%3Cpath d='M9 14l5 4M39 14l-5 4M7 27h6M41 27h-6' stroke='%23e8d2a0' stroke-width='3.2' stroke-linecap='round'/%3E`),
  gkick: svg(`%3Cpath d='M8 40l12-8 6-13 9-4 4 6-6 4-5 12-14 9z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M37 4v7M44 12h-5M31 7l3 4' stroke='%23e06a3a' stroke-width='3.6' stroke-linecap='round'/%3E`),
  flee: svg(`%3Ccircle cx='27' cy='9' r='5.5' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M22 16l9 2 6 8-3 3-6-6-4 8 8 6-3 11-4-1 1-8-9-6-7 9-4-3 9-14 2-7-6 4-2-4z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M3 14h9M2 22h7' stroke='%23e8d2a0' stroke-width='3' stroke-linecap='round'/%3E`),
  purse: svg(`%3Cpath d='M17 15h14l7 16c1 8-4 12-14 12S9 39 10 31z' fill='%23b07a3a' ${INK}/%3E%3Cpath d='M17 15l-4-9 11 4 11-4-4 9z' fill='%238a5a30' ${INK}/%3E%3Ccircle cx='24' cy='30' r='6' fill='%23f0c060' ${INK}/%3E`),
  bind: svg(`%3Cpath d='M9 7l8 11M39 7l-8 11' stroke='%23efe6d6' stroke-width='8' stroke-linecap='round'/%3E%3Cpath d='M13 20c8-5 14-5 22 0M12 27c8-5 16-5 24 0' fill='none' stroke='%23c49a5a' stroke-width='5' stroke-linecap='round'/%3E%3Cpath d='M24 30c-7 3-7 12 0 12s7-9 0-12z' fill='none' stroke='%23c49a5a' stroke-width='4'/%3E`),
  help: svg(`%3Cpath d='M8 20h8l14-10v28L16 28H8z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M35 17c4 4 4 10 0 14M39 12c7 7 7 17 0 24' fill='none' stroke='%23e8d2a0' stroke-width='3.4' stroke-linecap='round'/%3E`),
  soothe: svg(`%3Cpath d='M5 41c1-12 6-18 14-19l3-9 5 7 9 4 7 7-4 5-10 1-4 7z' fill='%23efe6d6' ${INK}/%3E%3Ccircle cx='31' cy='27' r='1.8' fill='%232a2018'/%3E%3Cpath d='M8 17c4-7 9-9 15-10M4 10c3-4 6-5 10-6' fill='none' stroke='%23e8d2a0' stroke-width='3' stroke-linecap='round'/%3E`),
  cast: svg(`%3Cpath d='M9 40l8-11 7-3 7 3 8 11z' fill='%23efe6d6' ${INK}/%3E%3Cpath d='M24 3l4 9 9 3-9 4-4 9-4-9-9-4 9-3z' fill='%23bfe0ff' ${INK}/%3E%3Cpath d='M8 8v6M5 11h6M39 22v5M36 24h6' stroke='%23e8d2a0' stroke-width='2.6' stroke-linecap='round'/%3E`),
  shove: svg(`%3Cpath d='M5 19h21v-9l17 14-17 14v-9H5z' fill='%23e8d2a0' ${INK}/%3E`)
});
const ICON = { strike: 'ui_order_attack', guard: 'ui_order_guard', shoot: 'ui_order_attack', care: 'icon_heal_v2', wait: 'icon_wait', move: 'icon_wait', flee: 'icon_wait' };
export const ORDER = Object.freeze(['strike', 'quick', 'guard', 'dodge', 'heavy', 'feint', 'shove']); // touches 1 à 7
const KEEP = { voice: 1, help: 1, cling: 1, door: 1, lob: 1, use: 1, go: 1 };
export const SF_LEGEND = () => '<b>Chacun choisit, tout part ensemble.</b> Lisez les corps, puis répondez.<br>Parer arrête un coup vif ou franc et riposte. Feinter ouvre une garde. Devancer coupe un coup fort, une feinte ou un sort. Frapper fort enfonce une garde. Esquiver laisse un coup fort dans le vide.';

// La réponse que la lecture conseille : contre la cible, et contre tous ceux dont le héros sait qu'ils viennent sur lui. '' : il ne sait pas.
export function advice(s, me, tg, can = () => true) {
  const br = breathOf(s), rd = br && br.ph === 'read' ? br.rd : null; if (!rd) return ''; const R = Object.keys(rd).map((i) => [+i, rd[i]]).filter(([i, r]) => !r.mate && r.lvl >= 2 && (i === tg || r.on === me)); if (!R.length) return '';
  let best = '', bv = 0.12; for (const k of ORDER) { if (!can(k)) continue; let v = 0; for (const [i, r] of R) v += i === tg ? (DEF[k] && r.on !== me ? 0 : worthOf(k, r.k)) : DEF[k] ? worthOf(k, r.k) * 0.7 : ATT[r.k] ? -0.3 : 0; if (v > bv) { bv = v; best = k; } } return best;
}

// o : { mine, ap, ps: trajet et coup (ap_plan.planStrike), shove: entrée Pousser de base }
export function sfList(s, me, tg, base, o) {
  if (heroDown(s)) { const G = Object.keys(GROUND).map((k) => ({ key: 'sf:' + k, grp: 'sf', k, label: MOVES[k].fr, ap: 0, icon: ICON[k] || 'icon_wait', css: SFICO[k], tip: MOVES[k].tip, off: !o.mine || (k === 'gkick' && !!(s.combat.hf && s.combat.hf.kick)), why: 'Vous avez tout donné' })); G.sf = G.gr = 1; return G; }
  const L = [], el = elanOf(s, me), ammo = o.ammo, near = o.ps.k === 'strike', walk = near ? 0 : o.ps.walk ?? 0;
  const pv = (k) => (tg >= 0 ? previewAction(s, me, { kind: 'attack', targetIdx: tg, part: 0, sf: k }) : null);
  const add = (k, x) => L.push(Object.assign({ key: 'sf:' + k, grp: 'sf', k, label: MOVES[k].fr, ap: 0, icon: ICON[k], css: SFICO[k], tip: MOVES[k].tip, off: !o.mine }, x));
  if (o.mine) for (const k of el >= ELAN.fin ? ['final'].concat(ORDER) : ORDER) {
    if (DEF[k]) { add(k, k === 'dodge' && o.ap < 2 ? { off: true, why: 'Plus la force de bouger' } : {}); continue; }
    if (k === 'shove') { const b = o.shove; add(k, { css: b && b.css, hit: b && b.hit, off: !b || b.off, why: 'Trop loin' }); continue; }
    if (ammo && k !== 'strike' && k !== 'final') continue; const p = pv(k), cost = near && p ? p.ap : walk + o.ps.strike + MOVES[k].ap, none = tg < 0 || o.ps.k === 'none', short = !none && o.ps.k !== 'near' && cost > o.ap;
    const x = { hit: near && p && p.hit > 0 ? Math.round(p.hit) : null, off: none || short, why: none ? 'Personne à atteindre' : 'Trop loin pour ce geste' };
    if (k === 'strike') x.label = ammo && near ? 'Tirer' : near ? MOVES.strike.fr : o.ps.k === 'near' ? 'S\'approcher' : 'Aller frapper'; else if (o.ps.k === 'near') { x.off = true; x.why = 'Trop loin ce souffle'; }
    if (p && near && p.max > 0) x.tip = `${MOVES[k].tip} ${p.min} à ${p.max} dégâts.`; add(k, x);
  }
  if (o.mine) { const b = advice(s, me, tg, (k) => { const e = L.find((x) => x.k === k); return e && !e.off; }); for (const e of L) e.lit = e.k === b; if (el >= ELAN.fin && L[0]) L[0].lit = true; }
  if (o.mine && tg >= 0 && !L.some((e) => e.lit)) { const br = breathOf(s), r = br && br.ph === 'read' && br.rd && br.rd[tg], e = r && !r.mate && r.lvl === 1 && r.fam === 'def' && L.find((x) => x.k === 'feint' && !x.off); if (e) e.now = true; } // il se garde, sans plus : la feinte ouvre toute garde
  if (o.mine) { const now = s.ext[me].gear, bare = !now.weapon || now.weapon === 'fists', W = armsOf(s, me).filter((a) => !a.on).slice(0, SWAP.max); for (const a of W) { const bow = !!(WEAPON_MATRIX[a.w] && WEAPON_MATRIX[a.w].ammo); L.push({ key: 'sf:swap:' + a.k, grp: 'arm', k: 'swap', label: a.fr, ap: MOVES.swap.ap, css: SFICO.swap, off: false, best: bare ? !bow || !near : bow ? !near && walk > 3 : !!ammo && near, tip: `Prendre en main${a.off ? ', bouclier au bras' : ''}. ${MOVES.swap.tip}` }); } }
  for (const b of base) if (KEEP[b.grp] && !(b.key === 'go' && !o.mine)) L.push(b.key === 'talk:yield' ? Object.assign({}, b, { grp: 'quit', label: 'Se rendre' }) : b); if (o.mine) { quits(s, me, tg, L); L.push(...spellPick(s, me, tg)); }
  L.sf = 1; return L;
}

// Sortir de là, prendre vivant, apaiser (sf_quit.js, sf_catch.js) : best, l'instant s'y prête, le bouton monte sous le pouce.
function quits(s, me, tg, L) {
  const put = (k, x) => L.push(Object.assign({ key: 'sf:' + k, grp: 'quit', k, label: MOVES[k].fr, ap: 0, icon: 'icon_wait', css: SFICO[k], tip: MOVES[k].tip, off: false }, x)), n = getNpc(s, me, {});
  const b = bindable(s, me); if (b >= 0) put('bind', { key: 'sf:bind:' + b, best: true }); const t = soothable(s, me, tg); if (t >= 0) { const x = tameInfo(s, t, me), p = x.food ? null : Math.round(gazeOdds(s, me, t, x) * 100); put('soothe', { key: 'sf:soothe:' + t, hit: p, best: !!x.food || p >= 35 }); }
  put('flee', { best: inPeril(s) }); if (!(s.combat.hc > s.combat.round)) put('help', {}); if ((n.copper | 0) >= QUIT.coins * 2 && L.some((a) => a.key === 'talk:yield')) put('purse', {});
}

const by = (L, k) => L.find((a) => a.k === k);
export const SOUFFLER = Object.freeze({ key: 'wait', grp: 'end', label: 'Souffler', ap: 0, icon: 'icon_wait' }); const REST = Object.freeze({ key: 'wait', grp: 'sf', k: 'wait', label: 'Souffler', ap: 0, icon: 'icon_wait', tip: MOVES.wait.tip });
// -> { main, side (Parer, Esquiver, le geste du moment), far (vide), rest, more }, même forme que act_pick.pickCombat.
export function pickBreath(L, ap, mine, doing = null) {
  if (!mine) return { main: Object.assign({ key: 'sf:press', grp: 'end', label: doing ? doing.fr : '', ap: 0, hit: null }, doing ? { css: doing.css, icon: doing.icon } : { icon: 'icon_wait' }), side: [], far: [], rest: [], more: false };
  if (L.gr) return { main: L.find((a) => !a.off) || SOUFFLER, side: L.filter((a) => a !== L.find((b) => !b.off)), far: [], rest: [], more: false }; // à terre : quatre gestes, rien d'autre (sf_ground.js)
  const go = L.find((a) => a.grp === 'go'), fin = by(L, 'final'), st = by(L, 'strike'), held = L.find((a) => a.held && !a.off), main = canDo(go, ap) ? go : held || (fin && !fin.off ? fin : null) || (canDo(st, ap) ? st : SOUFFLER);
  const side = [by(L, 'guard'), by(L, 'dodge')].filter(Boolean), used = [main].concat(side), free = (a) => !!a && !used.includes(a) && canDo(a, ap); // les deux gardes ne changent jamais de place, grisées s'il le faut
  const now = L.find((a) => a.lit && free(a)) || ['bind', 'flee', 'soothe'].map((k) => by(L, k)).find((a) => a && a.best && free(a)) || L.find((a) => a.now && free(a)) || L.find((a) => /^(cast|arm)$/.test(a.grp) && a.best && free(a)); // la voix reste dans « Tout » : elle a toujours un mot à proposer
  if (now) { side.push(now); used.push(now); } const rest = L.filter((a) => !used.includes(a)); if (main !== SOUFFLER) rest.push(REST);
  return { main, side, far: [], rest, more: rest.some((a) => canDo(a, ap)) };
}
// Le geste que le héros joue en ce moment, pour le gros bouton (null : il ne joue pas).
pickBreath.doing = (s) => { const br = breathOf(s), a = br && br.ph === 'play' && (canAct(s, s.playerIdx) || heroDown(s)) && br.A[s.playerIdx]; return !a ? null : a.k === 'cast' && SPELLS[a.sp] ? { k: 'cast', fr: SPELLS[a.sp].fr, css: SPICO[a.sp], icon: 'icon_wait' } : { k: a.k, fr: MOVES[a.k].fr, css: SFICO[a.k], icon: ICON[a.k] || 'icon_wait' }; };
