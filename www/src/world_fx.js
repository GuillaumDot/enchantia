// www/src/world_fx.js — Le monde vivant annoncé au joueur (côté interface) : une ligne quand la rivière gèle ou cède, quand l'hiver
// approche, quand un bourg manque de pain, quand une maison brûle ou qu'un attelage reste en travers de la route ; les sons qui vont
// avec (tocsin, cloche de l'aube, sabots, seau) ; et l'Almanach du Livre (saison, froid, vent, rivières, routes, bourse, marchés notés).
import { causesOf, placeOf, placeTo } from './causes.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { playAt, playUi } from './audio.js';
import { lifeToast } from './life_fx.js';
import { worldBrief } from './world_tick.js';
import { GOOD_FR, GOODS } from './economy.js';
import { purseOf, coinText, COIN } from './money.js';
import { feedGhostFx } from './ghost_fx.js'; import { feedZoneFx } from './zone_fx.js';
import { feedCartFx } from './cart_fx.js'; import { feedFlagFx } from './cart_flag_fx.js';
import { stake } from './stake.js';

const N = {}, TOWN = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t])), nm = (id) => (TOWN[id] ? TOWN[id].name : 'Le bourg'), to = (id) => (TOWN[id] ? placeTo(TOWN[id].name) : 'au bourg'), of = (id) => (TOWN[id] ? placeOf(TOWN[id].name) : 'du bourg'), HEAR = 60;
const CAUSE = { drought: 'La sécheresse a grillé', blight: 'La rouille a gâté', locusts: 'Les criquets ont rasé', hailstorm: 'La grêle a haché', frost: 'Le gel a tué' };
const ICE = ['Débâcle : les rivières sont libres, les barques repartent.', 'Les rivières se prennent : la glace est mince, elle peut céder sous toi.', 'La glace porte : on traverse les rivières à pied. Les barques sont au sec.'];
const OMEN = { autumn: (e) => `Les nuits fraîchissent. L'hiver dans ${e.days} jours : fais du bois, remplis ton grenier.`, frost: () => 'Gelée blanche ce matin. L\'hiver sera là dans deux jours.',
  winter: () => 'L\'hiver est là. Plus rien ne poussera avant le dégel, et le bois va manquer.', thaw: () => 'Le dégel. On ressort les charrues ; les greniers sont au plus bas.' };

// La phrase d'un événement du monde ('' s'il ne se dit pas). near : le héros est à portée de vue ou de voix du lieu.
export function worldToast(e, near = true, mine = false) {
  switch (e.t) {
    case 'ice': return e.st === 1 && e.was === 2 ? 'La glace s\'amincit : traverser redevient risqué.' : ICE[e.st];
    case 'snow': return e.on ? 'La neige tient : elle étouffe tes pas, mais garde tes traces.' : 'La neige a fondu.';
    case 'omen': return OMEN[e.k] ? OMEN[e.k](e) : '';
    case 'ice_break': return mine ? 'La glace cède ! Tu te hisses hors de l\'eau, trempé jusqu\'aux os.' : near ? 'Un craquement, un plongeon : la glace a cédé sous quelqu\'un.' : '';
    case 'ice_creak': return 'La glace craque sous ton poids…';
    case 'tracked': return 'On suit tes traces.';
    case 'shortage': return near ? (e.good === 'wood' ? `Plus une bûche ${to(e.town)} : les foyers sont froids.` : `${nm(e.town)} manque de vivres : les prix flambent.`) : '';
    case 'crop_lost': return near ? `${CAUSE[e.cause] || 'Le gel a tué'} les blés ${of(e.town)}.` : '';
    case 'field_burnt': return near ? `Le feu a mangé les blés ${of(e.town)}.` : '';
    case 'harvest': return near ? `On moissonne ${to(e.town)}.` : '';
    case 'cart_wreck': return !near ? '' : e.left ? 'Une charrette reste sur la route, brancards à terre : on a emmené son cheval.' : 'Un cheval de trait gît sur la route : sa charrette barre le passage.';
    case 'cart_push': return !near ? '' : e.sunk ? 'L\'épave bascule dans la rivière : le pont est libre.' : 'L\'épave est poussée sur le bas-côté : la route est libre.';
    case 'cart_rot': return near ? 'L\'épave n\'est plus qu\'un tas de bois pourri.' : '';
    case 'cart_new': return near ? `Un nouvel attelage quitte ${nm(e.town)}${e.rim ? ', roues cerclées de fer' : e.rim === 0 ? ', roues tout bois' : ''}.` : '';
    case 'blaze': return near ? `Au feu ! Une maison brûle ${to(e.town)} !` : '';
    case 'blaze_out': return !near ? '' : e.saved ? (e.chain ? `La chaîne de seaux a tenu : la maison est sauvée${e.helped ? ', et l\'on sait que tu en étais' : ''}.` : 'Le feu s\'éteint de lui-même. Il s\'en est fallu de peu.') : `La maison n'est plus que cendres${e.chain ? ' malgré les seaux' : ' : personne n\'a bougé'}.`;
    case 'wildfire': return 'De la fumée au vent : l\'herbe sèche a pris feu.';
    case 'decay': return near && e.stage === 3 && e.was < 3 ? `Une maison abandonnée s'est effondrée ${to(e.town)}.` : '';
    case 'roof_fall': return near ? 'Sans mur porteur à côté, le toit s\'effondre.' : '';
    default: return '';
  }
}

const SND = { ice: ['syn_rumble', 0.5], ice_break: ['syn_splash', 1], ice_creak: ['syn_drop', 0.5], blaze: ['syn_toll', 0.9], wildfire: ['syn_ignite', 0.8], douse: ['syn_splash', 0.8], cart_wreck: ['syn_thud', 0.9], cart_push: ['syn_thud', 0.7],
  cart_in: ['syn_hoof', 0.6], cart_new: ['syn_hoof', 0.7], harvest: ['syn_scythe', 0.5], roof_fall: ['wood_shatter', 1], decay: ['syn_rumble', 0.6], title_deed: ['syn_fanfare', 0.7], mend: ['syn_hammer', 0.8], omen: ['syn_season', 0.7], tracked: ['syn_sting', 0.6], bridge_down: ['wood_shatter', 1], bridge_up: ['syn_hammer', 0.9] }; // leurs mots : zone_call.js

// Événements du cœur drainés par main.onEvents. Retourne le nombre d'annonces faites.
export function feedWorldFx(app, ev) {
  const s = app.state; let k = 0; if (s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, N), F = app.worldFx || (app.worldFx = { creak: 0, jingle: 0 }); k += feedGhostFx(app, ev); k += feedZoneFx(app, ev); // les morts qui ne reposent pas (ghost_fx.js) ; les pays qu'on traverse (zone_fx.js)
  for (const e of ev) {
    const T = e.town !== undefined ? TOWN[e.town] : null, x = e.x !== undefined ? e.x : T ? T.x : p.gridX, y = e.y !== undefined ? e.y : T ? T.y : p.gridY;
    const near = Math.abs(x - p.gridX) < HEAR && Math.abs(y - p.gridY) < HEAR, mine = e.idx === s.playerIdx;
    if (e.t === 'bell') { if (near && e.k !== 'dawn') playAt('syn_toll', x * 2, 6, y * 2, 0.5); continue; } // l'aube est déjà sonnée par le clocher lointain (audio_macro.js, 6 h, 12 h, 18 h) : ici le seul couvre-feu
    if (e.t === 'ice_creak') { if (s.tick - F.creak < 80) continue; F.creak = s.tick; }
    const snd = SND[e.t]; if (snd && near && (e.t !== 'decay' || e.stage === 3)) { if (e.x === undefined && !T) playUi(snd[0], snd[1]); else playAt(snd[0], x * 2, 1, y * 2, snd[1]); }
    const txt = stake(s, e) ? worldToast(e, near, mine) : ''; if (txt && lifeToast(app, txt)) k++;
    k += feedCartFx(app, e, near) + feedFlagFx(app, e, near); // rouliers : enlisement, entraide, relève, braquage, chargement ouvert
    if (e.t === 'blaze' || e.t === 'blaze_out' || e.t === 'decay' || e.t === 'cart_wreck' || e.t === 'cart_rot') app.ctx.needsResync = app.ctx.needsResync || false;
  }
  const j = s.wt && s.wt.jingle ? 1 : 0;
  if (j && !F.jingle) k += lifeToast(app, `Ta bourse pèse ${Math.round(purseOf(s).grams / 100) / 10} kg et tinte à chaque pas : on t'entend venir. Un marchand change la mitraille en argent.`) ? 1 : 0;
  F.jingle = j;
  return k;
}

const h = (tag, cls, parent, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; parent.appendChild(el); return el; };
// Onglet « Almanach » du Livre : ce que le héros sait du monde aujourd'hui.
export function renderAlmanac(el, s) {
  el.replaceChildren();
  const b = worldBrief(s), ph = b.phase, pu = purseOf(s), box = h('div', 'guide', el);
  h('h4', '', box, `Jour ${s.day} · ${ph.fr}`);
  h('p', '', box, ph.toWinter ? `L'hiver dans ${ph.toWinter} jour${ph.toWinter > 1 ? 's' : ''}.` : `Le dégel dans ${ph.toSpring} jour${ph.toSpring > 1 ? 's' : ''}.`);
  h('p', '', box, `Il fait ${b.temp} °C, ${b.night} °C au creux de la nuit. Vent : ${b.wind}.${b.snow ? ' La neige tient au sol.' : ''}${b.dry > 4 ? ' Pas une goutte depuis ' + b.dry + ' jours : gare au feu.' : ''}`);
  h('p', '', box, `Rivières : ${b.river}.`);
  h('p', '', box, `Routes : ${b.carts} attelage${b.carts > 1 ? 's' : ''} en chemin${b.wrecks ? `, ${b.wrecks} épave${b.wrecks > 1 ? 's' : ''} sur la chaussée` : ''}.`);
  h('p', '', box, `Bourse : ${coinText(pu.total)} (${pu.grams} g${pu.grams > COIN.heavy ? ', elle tinte' : ''}).`);
  const mk = (s.w && s.w.mk) || {}, box2 = h('div', 'guide', el); h('h4', '', box2, 'Marchés notés');
  const ids = Object.keys(mk).sort((a, c) => mk[c][0] - mk[a][0]);
  if (!ids.length) h('p', '', box2, 'Passe dans un bourg : tu noteras ses prix ici. Acheter où l\'on a trop, vendre où l\'on manque.');
  for (const id of ids) { const r = mk[id]; h('span', r[0] === s.day ? 'chip on' : 'chip', box2, `${nm(+id)} (j. ${r[0]}) : ` + r.slice(1).map((v, i) => `${GOOD_FR[GOODS.indexOf(MK[i])]} ${v} c`).join(', ')); }
  const news = causesOf(s).filter((c) => c.harm > 0).slice(0, 4); // ce qui fait parler : meutes, monstres, bandes qui frappent pour de vrai (causes.js)
  if (news.length) { const box3 = h('div', 'guide', el); h('h4', '', box3, 'Ce qu\'on raconte'); for (const c of news) h('p', '', box3, c.line); }
  return el;
}
const MK = ['bread', 'grain', 'meat', 'wood', 'iron']; // ordre des prix notés (world_tick.note)
