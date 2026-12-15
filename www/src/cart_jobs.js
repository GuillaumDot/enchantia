// www/src/cart_jobs.js — Ce que le héros fait d'un attelage (pur, 0 DOM/Three ; aléa = graine) : deux missions, deux morales.
// POUSSER : la charrette est enlisée (caravan.js : c.bog), le héros s'arc-boute à la roue avec les siens ; chaque coup d'épaule rend
// des points d'ornière selon sa force (carter.heave), le fatigue, et quand elle sort le roulier le paie sur sa bourse, son bourg le
// sait (repute : « rendre service »), la marchandise arrive. On l'apprend sur la route en lui parlant, ou au bourg (« Quelles
// nouvelles ? ») : la mission entre alors au carnet (quête de genre 'cart') avec sa marque sur la boussole.
// BRAQUER : « Vide ta charrette ! » Le roulier cède (héros plus aguerri, redouté, en bande) ou se défend. S'il cède, le chargement
// s'ouvre comme un coffre : ce qui est pris quitte vraiment la charrette (le bourg qui l'attendait ne l'aura pas) ; le roulier est
// témoin et parlera au prochain bourg (repute : « rançonner »), sauf s'il n'y arrive jamais. Attelage sans meneur, ou meneur
// endormi : on peut jauger, pousser, fouiller (vol, si quelqu'un le voit). À qui est la cargaison : owner.js quand il est là (LINK.owner).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { GOOD_FR, goodPrice } from './economy.js';
import { cartsOf, stepCarts } from './caravan.js';
import { driverOf, heave, freeCart } from './carter.js';
import { mudAt, mudCell, wetOf, WET_FR, roadName, roadLen, LINK } from './cart_road.js';
import { commit, soc } from './repute.js';
import { mates } from './squad.js';
import { provoke } from './relations.js';
import { enterCombat } from './combat.js';
import { questLog, turnInQuest, trackQuest, MAX_QUESTS } from './quests.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, ITEM = stepCarts.items;
const TOWN = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t])), KEY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t.name]));
const load = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };
const cargo = (c) => Object.keys(c.g).filter((k) => c.g[k] >= 1).map((k) => `${Math.floor(c.g[k])} ${GOOD_FR[k]}`).join(', ');
const worth = (s, c) => { let v = Math.floor(c.c); for (const k in c.g) v += c.g[k] * goodPrice(s, c.own, +k); return Math.round(v); };
const mudOf = (s, c) => (c.by ? mudCell(s, c.x, c.y) : mudAt(s, c.r, c.k));
const near = (s, i, c, r = 2) => { const n = getNpc(s, i, N); return Math.max(Math.abs(n.gridX - c.cx), Math.abs(n.gridY - c.cy)) <= r; };
const famOf = (s, i) => (s.ext[i] && s.ext[i].fam) || 'le roulier';
const routeOf = (c) => { const [a, b] = roadName(c.r); return `la route de ${KEY[a] || a} à ${KEY[b] || b}`; };
const news = (s, text) => { const q = s.qnews || (s.qnews = []); if (q.length < 6) q.push(text); };
const jobOf = (s, c) => questLog(s).find((q) => q.kind === 'cart' && q.cart === c.id) || null;
// La charrette que mène le PNJ i (null s'il n'est pas roulier en poste).
export function cartOfDriver(s, i) { const e = s.ext[i]; if (!e || !(e.cart > 0)) return null; const c = cartsOf(s).find((q) => q.id === e.cart); return c && c.drv === i && c.st < 2 ? c : null; }

// Un coup d'épaule du héros (et des siens à deux cases) sur la charrette enlisée c. Retourne { ok, text, freed, pay, stuck }.
export function pushCart(s, c) {
  if (!(c.bog > 0)) return { ok: false, text: 'Elle n\'est pas enlisée.' };
  const p = getNpc(s, s.playerIdx, P); if (p.fatigue > 235) return { ok: false, text: 'Tes bras ne suivent plus : il faut souffler.' };
  const dn = driverOf(s, c, N), who = [c.h]; if (dn && !(dn.bitFlags & (FL.ASLEEP | FL.COMBAT | FL.FLEE))) who.push(c.drv);
  who.push(s.playerIdx, ...mates(s).filter((i) => near(s, i, c)));
  const full = c.b0 = Math.max(c.b0 | 0, c.bog), gain = heave(s, c, who, mudOf(s, c), 2) * 4; // quatre minutes d'effort mené à la voix
  setNpc(s, s.playerIdx, { fatigue: Math.min(255, p.fatigue + 6) }); if (LINK.heft && LINK.heft.strain) LINK.heft.strain(s, s.playerIdx, 1);
  s.events.push({ t: 'cart_heave', id: c.id, x: c.cx, y: c.cy, gain, n: who.length - 1, tick: s.tick });
  if (!gain && load(c) >= 4) { // trop lourd : on jette bas la moitié des sacs sur le talus (c.lt), ils remonteront une fois sortis
    const lt = c.lt || (c.lt = {}); for (const k in c.g) { const m = Math.ceil(c.g[k] / 2); lt[k] = (lt[k] || 0) + m; c.g[k] -= m; if (!(c.g[k] > 0)) delete c.g[k]; }
    setNpc(s, s.playerIdx, { fatigue: Math.min(255, p.fatigue + 12) });
    return { ok: true, light: true, text: `Vous poussez à vous rompre : rien ne bouge. ${dn ? '« Trop lourd ! Aide-moi à jeter bas la moitié des sacs. »' : 'Trop lourd.'} Vous déchargez sur le talus : il reste ${Math.round(load(c))} sacs à bord.` };
  }
  if (!gain) return { ok: false, stuck: true, text: 'Vous poussez à vous rompre : rien ne bouge. Il faudrait d\'autres bras, ou que le sol ressuie.' };
  c.hp = (c.hp | 0) + Math.min(gain, c.bog); c.bog -= gain;
  if (c.bog > 0) return { ok: true, text: `Ho ! Hisse ! Les roues remontent d'un cran (${Math.round(100 * (1 - c.bog / full))} %).` };
  const share = Math.min(1, c.hp / full), due = Math.round((4 + full / 5 + load(c) * 0.25) * (0.5 + share / 2)), pay = dn ? Math.max(0, Math.min(due, Math.floor(c.c / 2))) : 0, q = jobOf(s, c);
  freeCart(s, c, 'hero'); delete c.b0; delete c.hp; c.c -= pay;
  if (!dn) return { ok: true, freed: true, pay: 0, text: 'La charrette s\'arrache à l\'ornière. Personne pour dire merci.' };
  if (q) { q.have = 1; q.reward = pay; turnInQuest(s, c.drv); } // carnet : la paie et le service rendu passent par la quête (society.js)
  else { setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, P).copper + pay, esteem: Math.min(255, P.esteem + 2) }); commit(s, 'help', c.cx, c.cy, { wit: [c.drv], victim: c.drv, town: c.own, value: pay }); }
  return { ok: true, freed: true, pay, text: `La charrette s'arrache à l'ornière. « Sans toi, j'y passais la nuit. ${pay ? `Tiens, ${pay} cuivres` : 'Ma bourse est vide, mais je n\'oublierai pas'} : on saura chez moi ce que tu as fait. »` };
}

// Le chargement de c, ouvert comme un coffre (boîte vivante pour loot.openLoot / ui_loot) : { id, inv, x, y }. Une seule à la fois.
export function holdOf(s, c, mode = 'look') {
  const T = transientOf(s); if (T.hold && T.hold.id !== c.id) syncHold(s);
  if (!T.hold || T.hold.id !== c.id) { const inv = {}; for (const k in c.g) if (c.g[k] >= 1) inv[ITEM[k]] = Math.floor(c.g[k]); if (c.c >= 1) inv.copper = Math.floor(c.c); T.hold = { id: c.id, inv, was: { ...inv }, x: c.cx, y: c.cy, mode }; }
  T.hold.mode = mode; return T.hold;
}
// Ce qui a quitté la bâche a quitté la charrette. Retourne la valeur prise depuis le dernier passage ; pris sans l'accord du roulier : vol.
export function syncHold(s, close = false) {
  const T = transientOf(s), H = T.hold; if (!H) return 0;
  const c = cartsOf(s).find((q) => q.id === H.id); let v = 0;
  if (c && c.st < 2) for (const key of new Set([...Object.keys(H.was), ...Object.keys(H.inv)])) {
    const d = (H.inv[key] | 0) - (H.was[key] | 0), k = ITEM.indexOf(key); if (!d || (k < 0 && key !== 'copper')) continue;
    if (k < 0) c.c = Math.max(0, c.c + d); else { c.g[k] = Math.max(0, (c.g[k] || 0) + d); if (!(c.g[k] > 0)) delete c.g[k]; }
    H.was[key] = H.inv[key] | 0; if (d < 0) v -= d * (k < 0 ? 1 : goodPrice(s, c.own, k));
  }
  if (v > 0 && c && H.mode === 'search') { const o = claim(s, c); if (o.owned) commit(s, 'theft', c.cx, c.cy, { wit: o.wit, value: Math.round(v), town: c.own }); }
  if (close || !c || c.st >= 2) delete T.hold;
  return v;
}
function claim(s, c) { // la cargaison est-elle à quelqu'un, et qui s'en soucie ici ? (owner.js quand il est là)
  const dn = driverOf(s, c, N), wit = dn && !(dn.bitFlags & FL.ASLEEP) ? [c.drv] : [];
  if (LINK.owner) { const o = LINK.owner.ownerOf(s, { cart: c }); return { owned: o != null && o !== false && o !== s.playerIdx, wit: wit.concat(LINK.owner.keepersOf ? LINK.owner.keepersOf(s, o, c.cx, c.cy, 8) || [] : []) }; }
  return { owned: c.st < 2, wit };
}

// « Vide ta charrette ! » Retourne { text, close, fight | hold }.
export function robCart(s, c) {
  const i = c.drv, n = driverOf(s, c, N); if (!n) return { text: 'Il n\'y a personne à menacer.' };
  const p = getNpc(s, s.playerIdx, P), gang = 1 + mates(s).filter((j) => near(s, j, c, 4)).length, e = s.ext[i];
  if (!(p.level >= n.level + 2 || gang >= 3 || p.dread > 140 || n.moral < 60 || n.hp * 2 < n.maxHp)) { // il défend son bien, et ceux qui voient ça aussi
    e.follow = 0; provoke(s, i, true); enterCombat(s, s.playerIdx); s.events.push({ t: 'cart_rob', id: c.id, idx: i, fight: 1, x: c.cx, y: c.cy, tick: s.tick });
    return { text: '« Touche à ma charge et je t\'ouvre le crâne ! À moi ! »', close: true, combat: true, fight: true };
  }
  c.rob = s.day * 1440 + s.minute; setNpc(s, i, { moral: Math.max(0, n.moral - 30) });
  const r = commit(s, 'extort', c.cx, c.cy, { victim: i, wit: [i], value: worth(s, c), town: c.to ?? c.own }), L = soc(s).cr, cr = L[L.length - 1];
  if (r.lvl && r.n === 1 && cr && cr.t > s.tick) { cr.cart = c.id; cr.t = s.tick + 14400; } // seul témoin : il parlera en arrivant au bourg (stepCartJobs), demain au plus tard
  holdOf(s, c, 'rob'); s.events.push({ t: 'cart_rob', id: c.id, idx: i, x: c.cx, y: c.cy, tick: s.tick }, { t: 'cart_open', id: c.id, x: c.cx, y: c.cy, tick: s.tick });
  return { text: '« Prends… prends ce que tu veux, mais laisse-moi la vie. On saura qui a fait ça. »', close: true, hold: true };
}

// Attelage en peine dont on parle au bourg `town` : enlisé depuis une demi-heure au moins, mené, pas déjà au carnet. null sinon.
export function cartNews(s, town) {
  let best = null, bs = 0;
  for (const c of cartsOf(s)) { if (c.st >= 2 || !(c.bog > 0) || (c.bt | 0) < 30 || !driverOf(s, c, N) || jobOf(s, c)) continue; const sc = (c.own === town || c.to === town ? 1000 : 0) + (c.bt | 0); if (sc > bs) { bs = sc; best = c; } }
  return best;
}
export function takeCartJob(s, c) { // la mission entre au carnet : -> quête, { full } si le carnet est plein
  if (questLog(s).length >= MAX_QUESTS) return { full: true };
  const n = driverOf(s, c, N); if (!n) return null;
  const q = { giver: n.entityId, idx: c.drv, role: 'carter', key: 'cart', n: 1, reward: Math.round(4 + c.bog / 5 + load(c) * 0.25), day: s.day, kind: 'cart', cart: c.id, x: c.cx, y: c.cy, r: 3, have: 0,
    place: `la charrette de ${famOf(s, c.drv)}`, who: famOf(s, c.drv), at: routeOf(c) };
  (s.quests || (s.quests = [])).push(q); if (!questLog(s).some((x) => x.tr)) trackQuest(s, q);
  return q;
}

// Dialogue (interact_npc.js) : sujets propres au roulier, et la nouvelle d'un attelage en peine chez les gens du bourg.
export function cartChoices(s, i, mode) {
  if (mode === 'cartjob') return { only: true, list: [{ k: 'cart:go', label: 'J\'y vais.' }, { k: 'back', label: 'Pas maintenant.' }] };
  const c = mode === 'root' ? cartOfDriver(s, i) : null, list = [];
  if (c) { if (c.bog > 0) list.push({ k: 'cart:push', label: 'Pousser à la roue' }); list.push({ k: 'cart:load', label: 'Que transportes-tu ?' }); if (!s.ext[i].follow) list.push({ k: 'cart:rob', label: 'Vide ta charrette !' }); }
  return { only: false, list };
}
export function cartChoose(s, i, k) {
  const c = cartOfDriver(s, i), e = s.ext[i] || {}, T = transientOf(s);
  if (k === 'news' && !c && e.town !== undefined && TOWN[e.town] && (hash2D(i, s.day, s.seed ^ 0xca7) & 1) === 0) {
    const w = cartNews(s, e.town); if (!w) return null; T.job = w.id;
    return { text: `« ${famOf(s, w.drv)} est embourbé jusqu'aux moyeux sur ${routeOf(w)}${cargo(w) ? `, avec ${cargo(w)}` : ''}${TOWN[w.to] ? ` pour ${TOWN[w.to].name}` : ''}. Si tu as des bras, il te paiera. »`, mode: 'cartjob' };
  }
  if (k === 'cart:go') { const w = cartsOf(s).find((q) => q.id === T.job), q = w && w.bog > 0 ? takeCartJob(s, w) : null; return { text: !q ? 'Trop tard : elle est repartie.' : q.full ? 'Ton carnet est plein : finis d\'abord ce que tu as promis.' : 'Suis la route, tu ne peux pas la manquer.', mode: 'root' }; }
  if (!c) return null;
  if (k === 'who') return { text: `${e.fam || 'Roulier'}, roulier${TOWN[c.own] ? ' de ' + TOWN[c.own].name : ''}. Je mène ce que les bourgs ont de trop là où ça manque. La route nourrit son homme, quand elle ne l'avale pas.` };
  if (k === 'turnin') return { text: 'Pousse donc à la roue, on causera après !' };
  if (k === 'cart:push') { const r = pushCart(s, c); return { text: r.text, close: !!r.freed }; }
  if (k === 'cart:rob') return robCart(s, c);
  if (k === 'cart:load') { const w = wetOf(s), g = cargo(c); return { text: `« ${g ? g.charAt(0).toUpperCase() + g.slice(1) : 'Rien, je roule à vide'}${TOWN[c.to] ? `, pour ${TOWN[c.to].name}` : ''}. ${c.bog > 0 ? 'Et me voilà planté jusqu\'aux moyeux' : `Le chemin est ${WET_FR[w]}${w >= 3 ? ' : on s\'enlise pour un rien' : w ? '' : ', ça roule'}`}. »` }; }
  return null;
}

// Geste du monde sur un attelage sans meneur attentif (interact_world.js) : { label, text, menu } ; {} si le roulier est là et veille.
export function cartLook(s, c) {
  const dn = driverOf(s, c, N), zz = dn && dn.bitFlags & FL.ASLEEP; if (dn && !zz && !(c.bog > 0)) return {};
  const menu = [{ k: 'look', label: 'Jauger le chargement' }]; if (c.bog > 0) menu.push({ k: 'push', label: 'Pousser à la roue' }); if (!dn || zz) menu.push({ k: 'search', label: 'Fouiller sous la bâche' });
  return { label: c.bog > 0 ? 'Charrette enlisée …' : 'Attelage …', menu: menu.concat({ k: 'leave', label: 'Laisser' }),
    text: `${c.bog > 0 ? 'Les roues sont prises dans la boue jusqu\'aux moyeux. ' : ''}${!dn ? 'Personne sur le siège : le cheval attend dans ses brancards.' : zz ? 'Le roulier dort, roulé dans sa bâche.' : 'Le roulier s\'échine à la roue.'}` };
}
export function cartUse(s, idx, c, opt) { // -> { ok, text } ; null : laisser faire le geste d'origine (jauger)
  if (opt === 'leave') return { ok: true, text: '' };
  if (opt === 'push') { const r = pushCart(s, c); return { ok: r.ok, text: r.text }; }
  if (opt !== 'search') return null;
  holdOf(s, c, 'search'); s.events.push({ t: 'cart_open', id: c.id, x: c.cx, y: c.cy, tick: s.tick });
  return { ok: true, text: '' };
}

// Une minute de jeu : le chargement ouvert suit ce qu'on y prend, le roulier braqué repart quand le héros s'éloigne et parle en
// arrivant au bourg, les missions du carnet se ferment si la charrette s'est dégagée sans le héros.
export function stepCartJobs(s) {
  const T = s.wt, L = cartsOf(s); if (s.playerIdx < 0) return 0;
  if (T && T.hold) { const c = L.find((q) => q.id === T.hold.id); syncHold(s, !c || !near(s, s.playerIdx, c, 3)); }
  const now = s.day * 1440 + s.minute; let k = 0;
  for (const c of L) if (c.rob !== undefined && (c.st >= 2 || now - c.rob > 90 || !near(s, s.playerIdx, c, 6))) delete c.rob;
  for (const cr of soc(s).cr) { if (cr.cart === undefined) continue; const c = L.find((q) => q.id === cr.cart); if (c && c.st === 1 && c.rob === undefined && (c.k === 0 || c.k === roadLen(c.r) - 1)) { cr.t = Math.min(cr.t, s.tick); delete cr.cart; k++; } }
  for (const q of questLog(s)) { if (q.kind !== 'cart') continue; const c = L.find((x) => x.id === q.cart); if (c && c.bog > 0 && c.st < 2) continue; q.done = true; q.fail = 3; q.end = s.day; news(s, `${q.place} s'est dégagée sans vous.`); if (q.tr) trackQuest(s, questLog(s)[0] || null); }
  return k;
}
