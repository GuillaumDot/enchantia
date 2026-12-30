// www/src/stake.js — Ce qui regarde le héros (pur : 0 DOM/Three/aléa, cœur headless). Le monde vit sans lui : une barge accoste, une roue casse, un
// maire proclame. Cela se découvre par les yeux et les oreilles (la scène, le bruit, les paroles, le crieur, le panneau, les nouvelles des
// gens), jamais par une phrase à l'écran. Le bandeau ne parle que de ce qui le touche : ses actes, les siens, son patron, une quête en cours, son
// foyer, un bourg où il compte. Chaque module d'effets garde ses sons, ses bulles et ses gestes, et demande ici avant d'écrire.
//   stake(s, e)          l'événement e (brut, du cœur) mérite-t-il une phrase ? Un type absent de RULES : oui (c'est l'affaire du héros)
//   stake.npc(s, i)      cet être compte-t-il pour lui ? recrue, bête domptée, famille, patron, compagnon de route, quête en cours, ennemi ou allié juré
//   stake.town(s, id)    ce bourg : sa maison, son domaine, son patron, la confiance du maire (rang 1 et plus)
//   stake.at(s, x, y, r) ce lieu : sa maison, son domaine, le but d'une quête en cours
//   stake.cart(s, id)    cette charrette : celle qu'il répare, braque, sert, celle d'une quête, d'un proche, celle où il est assis
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { kinOf } from './memo.js';
import { bondSide } from './nemesis.js';
import { inParty } from './relations.js';
import { heroJob } from './boss.js';
import { rankIn } from './power_hero.js';
import { heroBand } from './band_talk.js';
import { careOf } from './cart_hands.js';
import { roadOf } from './travel_with.js';

export const STAKE = Object.freeze({ place: 6, feet: 4, rank: 1 }); // cases autour d'un lieu à lui ; cases où un pont lâche sous ses pas ; rang auprès du maire (power_hero.js) dès lequel la politique du bourg est son affaire
const P = {}, near = (x, y, a, b, r) => Math.max(Math.abs(x - a), Math.abs(y - b)) <= r, homes = (s) => { const S = s.soc || {}; return [S.own, S.home && S.home.h].filter(Boolean); };
const within = (id, x, y) => { const T = SETTLEMENTS[id]; return !!T && near(x, y, T.x, T.y, T.r || 0); }, lands = (s) => (s.domains || []).filter((d) => d.owner === s.playerIdx);
const quests = (s) => (s.quests || []).filter((q) => !q.done); // comme quests.questLog, sans l'importer : ce module se charge seul (cycle avec interact_npc.js)

const npc = (s, i) => {
  const me = s.playerIdx; if (!(i >= 0) || me < 0) return false; if (i === me || inParty(s, i)) return true;
  const J = heroJob(s), R = roadOf(s); if ((J && J.b === i) || (R && R.i === i) || bondSide(s, i)) return true;
  return quests(s).some((q) => q.idx === i || (q.tg === i && q.use !== 'cart')) || kinOf(s, me).includes(i);
};
const town = (s, id) => {
  if (!(id >= 0) || s.playerIdx < 0) return false; const J = heroJob(s), b = J && s.ext[J.b];
  return !!(b && b.town === id) || rankIn(s, id) >= STAKE.rank || homes(s).some((h) => within(id, h[0], h[1])) || lands(s).some((d) => d.town === id);
};
const at = (s, x, y, r = STAKE.place) => homes(s).some((h) => near(x, y, h[0], h[1], r)) || lands(s).some((d) => near(x, y, d.x, d.y, r)) || quests(s).some((q) => q.x !== undefined && near(x, y, q.x, q.y, Math.max(r, q.r | 0)));
const cart = (s, id) => {
  if (!(id >= 0) || s.playerIdx < 0) return false; const W = s.wt || {}, K = careOf(s); if ((W.hold && W.hold.id === id) || (K && K.id === id)) return true;
  if (quests(s).some((q) => q.use === 'cart' && q.tg === id)) return true; const c = ((s.w && s.w.carts) || []).find((q) => q.id === id);
  return !!c && [c.drv, ...(c.ps || [])].some((i) => npc(s, i));
};
const feet = (s, x, y) => { const p = getNpc(s, s.playerIdx, P); return near(x, y, p.gridX, p.gridY, STAKE.feet); };

// Sous une bannière : l'ost où il sert (même s'il s'en est éloigné), la place qu'il a promis d'ouvrir ; deux minutes encore après la fin (ost_tick.js pose `was`), sinon l'issue de sa guerre se tait.
const arms = (s, e) => { const R = ((s.w && s.w.ost) || {}).hr, q = ((s.wt && s.wt.ost) || {}).was, t = R ? R.t ?? R.v : q && e.tick - q[1] <= 20 ? q[0] : undefined; return (s.ext[s.playerIdx] || {}).ost !== undefined || (t !== undefined && [e.town, e.to, e.a, e.b].includes(t)); };
const no = () => false, his = (s, e) => npc(s, e.idx) || npc(s, e.of), here = (s, e) => town(s, e.town), both = (s, e) => town(s, e.a) || town(s, e.b), road = (s, e) => e.by === 'hero' || e.by === s.playerIdx || cart(s, e.id) || npc(s, e.idx) || npc(s, e.drv);
const all = (keys, f) => Object.fromEntries(keys.split(' ').map((k) => [k, f]));
// Les pays (zone_call.js) : ce qu'il a fait lui-même, ce qui cède sous ses pas, ce qui menace sa quête ou les siens. L'île PvP (pvp_*) n'est que son affaire.
const ZONE = { ...all('turn bounty river under', no), foyer: (s, e) => e.by === s.playerIdx || at(s, e.x, e.y), bridge: (s, e) => !e.on && feet(s, e.x, e.y), raiders: here, raid: (s, e) => here(s, e) || at(s, e.x, e.y), occupied: (s, e) => here(s, e) || at(s, e.x, e.y) };
// La place publique (moot_fx.js) : un proche qu'on juge, sa bande qu'on rassemble. L'appel à parler s'adresse à lui.
const MOOT = { ...all('judged fled pardon', his), call: (s, e) => (e.kind === 'band' ? heroBand(s) >= 0 : npc(s, e.idx)), next: (s, e) => npc(s, e.idx) };
const RULES = Object.freeze({
  // le ciel, les champs, les maisons
  ...all('ice snow omen harvest crop_lost field_burnt wildfire decay roof_fall yard work_open work_done work_mend way_open', no), shortage: here, blaze: (s, e) => here(s, e) || at(s, e.x, e.y), blaze_out: (s, e) => !!e.helped || here(s, e) || at(s, e.x, e.y),
  ice_break: his, site: (s, e) => !!e.mine || npc(s, e.idx), work_home: his,
  // la route et l'eau
  ...all('cart_wreck cart_push cart_rot cart_new barge_in barge_iced escort porter', no), ...all('ride_out cart_bog cart_aid cart_lone carter_hired cart_drv cart_left cart_turn cart_blow cart_flee cart_break cart_tip cart_fixed cart_right cart_collapse carter_off cart_snap cart_back cart_call cart_care cart_camp cart_flag cart_dash toll', road),
  bridge_weak: (s, e) => feet(s, e.x, e.y), bridge_dunk: his, zone: (s, e) => !ZONE[e.k] || ZONE[e.k](s, e),
  // les bourgs entre eux : seulement ceux où il compte
  ...all('envoy fray clan corner hostage spy', no), pact: both, ban: both, charter: here, decree: here, edict: here, brig: here, embargo: (s, e) => here(s, e) || town(s, e.from), claim: (s, e) => here(s, e) || town(s, e.from),
  barrage: (s, e) => (e.k === 'seize' ? cart(s, e.id) : here(s, e) || town(s, e.from)), war: (s, e) => arms(s, e) || (e.k === 'levy' ? here(s, e) : both(s, e)), camp: (s, e) => !!e.by, merc: (s, e) => (e.by && e.by[0] === 'h') || /^(back|pay|struck)$/.test(e.k),
  exodus: (s, e) => npc(s, e.idx) || (e.from === undefined && (!!e.ghost || here(s, e))), // un proche s'en va ; ou sa terreur a vidé le bourg (ashes.js)
  // la loi et le guet : lui, ou les siens, d'un côté ou de l'autre
  ...all('judged blood_price law_wanted captured law_pardon law_bribe confess sentence hanged takedown pilfer', (s, e) => his(s, e) || npc(s, e.a) || npc(s, e.d)), hall: his, lock: (s, e) => (e.k === 'spot' ? at(s, e.x, e.y, 3) : true),
  guild: (s, e) => (e.k === 'heist' ? here(s, { town: e.p }) : e.k !== 'bust' || !!e.kn || here(s, { town: e.p })),
  ost: (s, e) => /^(free|pay|share|far|desert|traitor)$/.test(e.k) || arms(s, e) || here(s, e) || town(s, e.to) || town(s, e.from) || npc(s, e.idx), // LINK : batailles (ost_lines.js) : soldat de l'ost, son bourg, un des siens ; sinon, une armée se voit
  ward: (s, e) => (e.k === 'alarm' ? e.what === 'hero' || e.tg === s.playerIdx || npc(s, e.tg) || town(s, e.p) : e.k === 'burgled' ? town(s, e.p) : e.k === 'thief' ? npc(s, e.idx) : false),
  moot: (s, e) => !MOOT[e.k] || MOOT[e.k](s, e), ghost_rise: (s, e) => !e.seen, ghost_rest: (s, e) => e.how === 'avenge' || quests(s).some((q) => q.kind === 'spectre' && near(e.x, e.y, q.x, q.y, 40)), // le mort qu'il voit n'a pas besoin d'être annoncé ; celui qu'il sent, si
  jostle: no, uphand: no, crisis: no
});

export function stake(s, e) { const f = RULES[e.t]; return s.playerIdx >= 0 && (!f || !!f(s, e)); }
Object.assign(stake, { npc, town, at, cart, RULES });
