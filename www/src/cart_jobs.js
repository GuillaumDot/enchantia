// www/src/cart_jobs.js — Ce que le héros fait d'un attelage (pur, 0 DOM/Three ; aléa = graine) : deux missions, deux morales.
// POUSSER : la charrette est enlisée (caravan.js : c.bog), le héros s'arc-boute à la roue avec les siens ; chaque coup d'épaule rend
// des points d'ornière selon sa force (carter.heave), le fatigue, et quand elle sort le roulier le paie sur sa bourse, son bourg le
// sait (repute : « rendre service »), la marchandise arrive. On l'apprend sur la route en lui parlant, ou au bourg (« Quelles
// nouvelles ? ») : la mission entre alors au carnet (quête de genre 'cart') avec sa marque sur la boussole.
// BRAQUER : « Vide ta charrette ! » Le roulier cède (héros plus aguerri, redouté, en bande), détale ou se défend (cart_heist.js). S'il cède, le chargement
// s'ouvre comme un coffre : ce qui est pris quitte vraiment la charrette (le bourg qui l'attendait ne l'aura pas) ; le roulier est
// témoin et parlera au prochain bourg (repute : « rançonner »), sauf s'il n'y arrive jamais. Attelage sans meneur, ou meneur
// endormi : on peut jauger, pousser, fouiller (vol, si quelqu'un le voit). À qui est la cargaison : owner.js quand il est là (LINK.owner).
// AIDER encore (cart_wear.js) : redresser une charrette renversée comme on la sort de l'ornière ; réparer une roue cassée avec une
// planche du sac, ou une hache et un arbre à portée ; prêter la main au roulier qui taille ; graisser, reclouer, remonter l'essieu, refaire
// la roue à neuf (cart_hands.js : l'ouvrage prend son temps, le corps y est). Ramasser dans le fossé le chargement
// renversé sous les yeux du roulier : vol.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { GOOD_FR, goodPrice } from './economy.js';
import { cartsOf, stepCarts } from './caravan.js';
import { driverOf, heave, freeCart } from './carter.js';
import { mudAt, mudCell, wetOf, WET_FR, roadName, roadLen, treeNear, LINK, ROAD, CARGO } from './cart_road.js';
import { rightCart, fixStep, wheelText, WEAR } from './cart_wear.js';
import { HORSE_FR, horseLv } from './cart_make.js';
import { pileAt } from './ground.js';
import { commit, soc } from './repute.js';
import { mates } from './squad.js';
import { provoke } from './relations.js';
import { enterCombat } from './combat.js';
import { reactOf, fleeCart, heistChoices, heistChoose } from './cart_heist.js';
import { takeHorse } from './steed.js';
import { careMenu, startCare, stepCare } from './cart_hands.js'; import { hitchCart } from './cart_rescue.js';
import { questLog, turnInQuest, trackQuest, MAX_QUESTS } from './quests.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, ITEM = stepCarts.items;
const TOWN = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t])), KEY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t.name]));
const load = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };
const cargo = (c) => Object.keys(c.g).filter((k) => c.g[k] >= 1).map((k) => `${Math.floor(c.g[k])} ${GOOD_FR[k]}`).join(', ');
const worth = (s, c) => { let v = Math.floor(c.c); for (const k in c.g) v += c.g[k] * goodPrice(s, c.own, +k); return Math.round(v); };
const mudOf = (s, c) => (c.by ? mudCell(s, c.x, c.y) : mudAt(s, c.r, c.k));
const near = (s, i, c, r = 2) => { const n = getNpc(s, i, N); return Math.max(Math.abs(n.gridX - c.cx), Math.abs(n.gridY - c.cy)) <= r; };
const famOf = (s, i) => (s.ext[i] && s.ext[i].fam) || 'le roulier';
const withArt = (n, of, at) => (/^Les? /.test(n) ? (n[2] === 's' ? of[0] + n.slice(4) : of[1] + n.slice(3)) : at + n); // « des Ruchers à Tourbe-Noire », « aux Étançons »
const routeOf = (c) => { const [a, b] = roadName(c.r); return `la route ${withArt(KEY[a] || a, ['des ', 'du '], 'de ')} ${withArt(KEY[b] || b, ['aux ', 'au '], 'à ')}`; };
const news = (s, text) => { const q = s.qnews || (s.qnews = []); if (q.length < 6) q.push(text); };
const jobOf = (s, c) => questLog(s).find((q) => q.kind === 'cart' && q.cart === c.id) || null;
// La charrette que mène le PNJ i (null s'il n'est pas roulier en poste).
export function cartOfDriver(s, i) { const e = s.ext[i]; if (!e || !(e.cart > 0)) return null; const c = cartsOf(s).find((q) => q.id === e.cart); return c && c.drv === i && c.st < 2 ? c : null; }

// Un coup d'épaule du héros (et des siens à deux cases) sur la charrette enlisée c. Retourne { ok, text, freed, pay, stuck }.
export function pushCart(s, c) {
  const f = c.tip > 0 ? 'tip' : c.bog > 0 ? 'bog' : ''; if (!f) return { ok: false, text: 'Elle n\'est pas enlisée.' };
  const p = getNpc(s, s.playerIdx, P); if (p.fatigue > 235) return { ok: false, text: 'Tes bras ne suivent plus : il faut souffler.' };
  const dn = driverOf(s, c, N), who = [c.h]; if (dn && !(dn.bitFlags & (FL.ASLEEP | FL.COMBAT | FL.FLEE))) who.push(c.drv);
  who.push(s.playerIdx, ...mates(s).filter((i) => near(s, i, c)));
  const full = c.b0 = Math.max(c.b0 | 0, c[f]), gain = heave(s, c, who, f === 'tip' ? ROAD.slow : mudOf(s, c), 2) * 4; // quatre minutes d'effort mené à la voix
  setNpc(s, s.playerIdx, { fatigue: Math.min(255, p.fatigue + 6) }); if (LINK.heft && LINK.heft.strain) LINK.heft.strain(s, s.playerIdx, 1);
  s.events.push({ t: 'cart_heave', id: c.id, x: c.cx, y: c.cy, gain, n: who.length - 1, tick: s.tick });
  if (!gain && load(c) >= 4) { // trop lourd : on jette bas la moitié des sacs sur le talus (c.lt), ils remonteront une fois sortis
    const lt = c.lt || (c.lt = {}); for (const k in c.g) { const m = Math.ceil(c.g[k] / 2); lt[k] = (lt[k] || 0) + m; c.g[k] -= m; if (!(c.g[k] > 0)) delete c.g[k]; }
    setNpc(s, s.playerIdx, { fatigue: Math.min(255, p.fatigue + 12) });
    return { ok: true, light: true, text: `Vous poussez à vous rompre : rien ne bouge. ${dn ? '« Trop lourd ! Aide-moi à jeter bas la moitié des sacs. »' : 'Trop lourd.'} Vous déchargez sur le talus : il reste ${Math.round(load(c))} sacs à bord.` };
  }
  if (!gain) return { ok: false, stuck: true, text: 'Vous poussez à vous rompre : rien ne bouge. Il faudrait d\'autres bras, ou que le sol ressuie.' };
  c.hp = (c.hp | 0) + Math.min(gain, c[f]); c[f] -= gain;
  if (c[f] > 0) return { ok: true, text: `Ho ! Hisse ! ${f === 'tip' ? 'La caisse se soulève' : 'Les roues remontent'} d'un cran (${Math.round(100 * (1 - c[f] / full))} %).` };
  const share = Math.min(1, c.hp / full), due = Math.round((4 + full / 5 + load(c) * 0.25) * (0.5 + share / 2)), pay = dn ? Math.max(0, Math.min(due, Math.floor(c.c / 2))) : 0, done = f === 'tip' ? 'La charrette retombe sur ses roues.' : 'La charrette s\'arrache à l\'ornière.';
  if (f === 'tip') rightCart(s, c, 'hero'); else freeCart(s, c, 'hero'); delete c.b0; delete c.hp;
  if (!dn) return { ok: true, freed: true, pay: 0, text: `${done} Personne pour dire merci.` };
  thank(s, c, pay);
  return { ok: true, freed: true, pay, text: `${done} « Sans toi, j'y passais la nuit. ${pay ? `Tiens, ${pay} cuivres` : 'Ma bourse est vide, mais je n\'oublierai pas'} : on saura chez moi ce que tu as fait. »` };
}
function thank(s, c, pay) { // le roulier paie le service sur la bourse de la charrette ; la quête du carnet s'il y en a une (society.js)
  const q = jobOf(s, c); c.c -= pay;
  if (q) { q.have = 1; q.reward = pay; turnInQuest(s, c.drv); return; }
  setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, P).copper + pay, esteem: Math.min(255, P.esteem + 2) }); commit(s, 'help', c.cx, c.cy, { wit: [c.drv], victim: c.drv, town: c.own, value: pay });
}

const AXE = /^(hatchet|axe_)/;
const TIRED = 'Tes bras ne suivent plus : il faut souffler.', hasAxe = (s, i) => { const e = s.ext[i] || {}; if (AXE.test((e.gear && e.gear.weapon) || '')) return true; for (const k in e.inv || {}) if (e.inv[k] > 0 && AXE.test(k)) return true; return (s.items || []).some((it) => it.owner === i && AXE.test(it.key)); };
// Réparer la roue cassée de c : une planche du sac (roue de fortune aussitôt), ou une hache et un arbre à portée ; le roulier taille
// déjà ? on lui tient la roue (trois quarts d'heure de gagnés). Retourne { ok, text, fixed }.
export function mendCart(s, c) {
  if (!(c.wh > 1)) return { ok: false, text: 'Ses roues tiennent.' };
  const i = s.playerIdx, e = s.ext[i] || {}, p = getNpc(s, i, P), dn = driverOf(s, c, N), plank = e.inv && e.inv.plank > 0, no = mendCart.need(s, c); if (p.fatigue > 235) return { ok: false, text: TIRED };
  if (c.fix > 0 && !plank) { setNpc(s, i, { fatigue: Math.min(255, p.fatigue + 15) }); if (!fixStep(s, c, 45, 'hero')) return { ok: true, text: 'Tu tiens la roue pendant qu\'il ajuste les rais. Encore un peu.' }; }
  else if (no) return { ok: false, text: no };
  else { if (plank) { e.inv.plank -= 1; if (!(e.inv.plank > 0)) delete e.inv.plank; } setNpc(s, i, { fatigue: Math.min(255, p.fatigue + (plank ? 10 : 30)) }); c.fix = 0; fixStep(s, c, 0, 'hero'); }
  if (!dn) return { ok: true, fixed: true, text: 'Roue de fortune posée. Personne sur le siège pour s\'en réjouir.' };
  const pay = Math.max(0, Math.min(6 + (plank ? 3 : 0), Math.floor(c.c / 2))); thank(s, c, pay);
  return { ok: true, fixed: true, text: `Roue de fortune posée. « Elle tiendra jusqu'au charron. ${pay ? `Tiens, ${pay} cuivres` : 'Je n\'ai rien à te donner, mais je m\'en souviendrai'}. »` };
}
mendCart.need = (s, c) => { const i = s.playerIdx, v = (s.ext[i] || {}).inv; return (v && v.plank > 0) || (hasAxe(s, i) && treeNear(s, c.cx, c.cy, WEAR.wood)) ? '' : hasAxe(s, i) ? 'Pas un arbre à portée pour tailler un rai : il faudrait une planche.' : 'Il faudrait une hache et un arbre, ou une planche.'; }; // ce qui manque pour la roue ('' : rien)
mendCart.axe = hasAxe; mendCart.thank = thank;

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
  if (LINK.owner) { const o = LINK.owner.ownerOf(s, { cart: c }); return { owned: !o.free, wit: wit.concat(LINK.owner.keepersOf ? LINK.owner.keepersOf(s, o, c.cx, c.cy, 8) || [] : []) }; }
  return { owned: c.st < 2, wit };
}

// « Vide ta charrette ! » Retourne { text, close, fight | hold }.
export function robCart(s, c) {
  const i = c.drv, n = driverOf(s, c, N); if (!n) return { text: 'Il n\'y a personne à menacer.' };
  if (c.rob !== undefined) { holdOf(s, c, 'rob'); s.events.push({ t: 'cart_open', id: c.id, x: c.cx, y: c.cy, tick: s.tick }); return { text: '« Prends, prends… »', close: true, hold: true }; } // déjà les mains levées : la bâche se rouvre
  const how = reactOf(s, i), e = s.ext[i]; if (how === 'flee') return fleeCart(s, c); // ni l'un ni l'autre : il saute de son siège et détale (cart_heist.js)
  if (how === 'fight') { // il défend son bien, et ceux qui voient ça aussi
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
  for (const c of cartsOf(s)) { if (c.st >= 2 || !(c.bog > 0 || c.tip > 0) || (c.bt | 0) < 30 || !driverOf(s, c, N) || jobOf(s, c)) continue; const sc = (c.own === town || c.to === town ? 1000 : 0) + (c.bt | 0); if (sc > bs) { bs = sc; best = c; } }
  return best;
}
export function takeCartJob(s, c) { // la mission entre au carnet : -> quête, { full } si le carnet est plein
  if (questLog(s).length >= MAX_QUESTS) return { full: true };
  const n = driverOf(s, c, N); if (!n) return null;
  const q = { giver: n.entityId, idx: c.drv, role: 'carter', key: 'cart', n: 1, reward: Math.round(4 + (c.bog || c.tip || 0) / 5 + load(c) * 0.25), day: s.day, kind: 'cart', cart: c.id, x: c.cx, y: c.cy, r: 3, have: 0,
    place: `la charrette de ${famOf(s, c.drv)}`, who: famOf(s, c.drv), at: routeOf(c) };
  (s.quests || (s.quests = [])).push(q); if (!questLog(s).some((x) => x.tr)) trackQuest(s, q);
  return q;
}

// Dialogue (interact_npc.js) : sujets propres au roulier, et la nouvelle d'un attelage en peine chez les gens du bourg.
export function cartChoices(s, i, mode) {
  if (mode === 'cartjob') return { only: true, list: [{ k: 'cart:go', label: 'J\'y vais.' }, { k: 'back', label: 'Pas maintenant.' }] };
  const care = (mode === 'root' || mode === 'cartcare') && cartOfDriver(s, i) ? careMenu(s, cartOfDriver(s, i)).map((o) => ({ k: 'cart:' + o.k, label: o.label, fam: o.k === 'do:axle' ? 'now' : 'work' })) : [];
  if (mode === 'cartcare') return { only: true, list: [...care, { k: 'back', label: 'Plus tard.' }] };
  const c = mode === 'root' ? cartOfDriver(s, i) : null, list = [];
  if (c) { if (c.bog > 0 || c.tip > 0) list.push({ k: 'cart:push', fam: 'now', label: c.tip > 0 ? 'Aider à la redresser' : 'Pousser à la roue' }); if (c.wh > 1) list.push({ k: 'cart:mend', fam: 'now', label: c.fix > 0 ? 'Tenir la roue qu\'il taille' : 'Réparer la roue' }); list.push(...(care.length > 1 ? [{ k: 'cart:care', label: 'Entretenir la charrette' }] : care)); list.push({ k: 'cart:load', label: 'Que transportes-tu ?' }); if (!s.ext[i].follow) list.push({ k: 'cart:rob', label: 'Vide ta charrette !' }); }
  list.push(...heistChoices(s, i, mode, c)); // le jeter à bas, lui prendre son cheval ; cavalier : « Descends de cheval ! » (cart_heist.js)
  return { only: false, list };
}
export function cartChoose(s, i, k) {
  const c = cartOfDriver(s, i), e = s.ext[i] || {}, T = transientOf(s);
  if (k === 'news' && !c && e.town !== undefined && TOWN[e.town] && (hash2D(i, s.day, s.seed ^ 0xca7) & 1) === 0) {
    const w = cartNews(s, e.town); if (!w) return null; T.job = w.id;
    return { text: `« ${famOf(s, w.drv)} ${w.tip > 0 ? 'a versé dans le fossé' : 'est embourbé jusqu\'aux moyeux'} sur ${routeOf(w)}${cargo(w) ? `, avec ${cargo(w)}` : ''}${TOWN[w.to] ? ` pour ${TOWN[w.to].name}` : ''}. Si tu as des bras, il te paiera. »`, mode: 'cartjob' };
  }
  if (k === 'cart:go') { const w = cartsOf(s).find((q) => q.id === T.job), q = w && (w.bog > 0 || w.tip > 0) ? takeCartJob(s, w) : null; return { text: !q ? 'Trop tard : elle est repartie.' : q.full ? 'Ton carnet est plein : finis d\'abord ce que tu as promis.' : 'Suis la route, tu ne peux pas la manquer.', mode: 'root' }; }
  if (k.startsWith('heist:')) return heistChoose(s, i, k, c);
  if (!c) return null;
  if (k === 'who') return { text: `${e.fam || 'Roulier'}, roulier${TOWN[c.own] ? ' de ' + TOWN[c.own].name : ''}. Je mène ce que les bourgs ont de trop là où ça manque. La route nourrit son homme, quand elle ne l'avale pas.` };
  if (k === 'turnin') return { text: 'Pousse donc à la roue, on causera après !' };
  if (k === 'cart:push') { const r = pushCart(s, c); return { text: r.text, close: !!r.freed }; }
  if (k === 'cart:rob') return robCart(s, c);
  if (k === 'cart:care') return { text: `« Elle ${wheelText(c) ? 'est ' + wheelText(c) : 'roule encore bien'}. Un coup de main ne se refuse pas. »`, mode: 'cartcare' };
  if (k === 'cart:mend' || k.startsWith('cart:do:')) { const r = startCare(s, c, k === 'cart:mend' ? 'mend' : k.slice(8)); return { text: r.text, close: r.ok, mode: 'root' }; }
  if (k === 'cart:load') { const w = wetOf(s), g = cargo(c); return { text: `« ${g ? g.charAt(0).toUpperCase() + g.slice(1) : 'Rien, je roule à vide'}${TOWN[c.to] ? `, pour ${TOWN[c.to].name}` : ''}, sur des roues ${c.rim ? 'cerclées de fer' : 'tout bois'}, avec ${HORSE_FR[horseLv(s, c.h)]} pour tirer. ${c.bog > 0 ? 'Et me voilà planté jusqu\'aux moyeux' : wheelText(c) ? `Et la charrette ${wheelText(c)}` : `Le chemin est ${WET_FR[w]}${w >= 3 ? ' : on s\'enlise pour un rien' : w ? '' : ', ça roule'}`}. »` }; }
  return null;
}

// Geste du monde sur un attelage sans meneur attentif (interact_world.js) : { label, text, menu } ; {} si le roulier est là et veille.
export function cartLook(s, c) {
  const dn = driverOf(s, c, N), zz = dn && dn.bitFlags & FL.ASLEEP, off = c.fl !== undefined, w = wheelText(c); if (dn && !zz && !off && !(c.bog > 0 || c.tip > 0 || c.wh > 1 || c.bk > 0)) return {}; // off : il a fui le héros, ou gît à côté (cart_heist.js)
  const menu = [{ k: 'look', label: 'Jauger le chargement' }]; if (c.bog > 0 || c.tip > 0) menu.push({ k: 'push', label: c.tip > 0 ? 'Aider à la redresser' : 'Pousser à la roue' }); if (c.wh > 1) menu.push({ k: 'mend', label: c.fix > 0 ? 'Tenir la roue qu\'il taille' : 'Réparer la roue' }); menu.push(...careMenu(s, c)); if (!dn || zz || off) menu.push({ k: 'search', label: 'Fouiller sous la bâche' }, ...(c.h >= 0 ? [{ k: 'unhitch', label: 'Dételer le cheval' }] : []));
  return { label: c.tip > 0 ? 'Charrette renversée …' : c.bog > 0 ? 'Charrette enlisée …' : c.bk > 0 ? 'Essieu rompu …' : c.wh > 1 ? 'Roue cassée …' : 'Attelage …', menu: menu.concat({ k: 'leave', label: 'Laisser' }),
    text: `${c.bog > 0 ? 'Les roues sont prises dans la boue jusqu\'aux moyeux. ' : w ? `La charrette est ${w}. ` : ''}${!dn ? 'Personne sur le siège : le cheval attend dans ses brancards.' : off ? (zz ? 'Le roulier gît au bord du chemin, sonné.' : 'Le roulier a détalé : il guette de loin.') : zz ? 'Le roulier dort, roulé dans sa bâche.' : c.fix > 0 ? 'Le roulier taille des rais à la hache.' : c.tip > 0 ? 'Le roulier s\'arc-boute sous la caisse.' : c.bog > 0 ? 'Le roulier s\'échine à la roue.' : c.jb ? 'Le roulier est à l\'ouvrage dessous.' : `Le roulier jure en regardant ${c.bk > 0 ? 'son essieu' : 'sa roue'}.`}` };
}
export function cartUse(s, idx, c, opt) { // -> { ok, text } ; null : laisser faire le geste d'origine (jauger)
  if (opt === 'leave') return { ok: true, text: '' };
  if (opt === 'push') { const r = pushCart(s, c); return { ok: r.ok, text: r.text }; }
  if (opt === 'hitch') return hitchCart(s, c);
  if (opt === 'mend' || opt.startsWith('do:')) { const r = startCare(s, c, opt === 'mend' ? 'mend' : opt.slice(3)); return { ok: r.ok, text: r.text }; }
  if (opt === 'unhitch') { const r = takeHorse(s, c.h); return { ok: r.ok, text: r.text }; } // le cheval suit le héros, la charrette reste là (steed.js)
  if (opt !== 'search') return null;
  holdOf(s, c, 'search'); s.events.push({ t: 'cart_open', id: c.id, x: c.cx, y: c.cy, tick: s.tick });
  return { ok: true, text: '' };
}

// Une minute de jeu : le chargement ouvert suit ce qu'on y prend, le roulier braqué repart quand le héros s'éloigne et parle en
// arrivant au bourg, les missions du carnet se ferment si la charrette s'est dégagée sans le héros.
export function stepCartJobs(s) {
  const T = s.wt, L = cartsOf(s); if (s.playerIdx < 0) return 0; stepCare(s);
  if (T && T.hold) { const c = L.find((q) => q.id === T.hold.id); syncHold(s, !c || !near(s, s.playerIdx, c, 3)); }
  const now = s.day * 1440 + s.minute; let k = 0;
  for (const c of L) if (c.rob !== undefined && (c.st >= 2 || now - c.rob > 90 || !near(s, s.playerIdx, c, 6))) delete c.rob;
  for (const cr of soc(s).cr) { if (cr.cart === undefined) continue; const c = L.find((q) => q.id === cr.cart); if (c && c.st === 1 && c.rob === undefined && (c.k === 0 || c.k === roadLen(c.r) - 1)) { cr.t = Math.min(cr.t, s.tick); delete cr.cart; k++; } }
  spilled(s, L);
  for (const q of questLog(s)) { if (q.kind !== 'cart') continue; const c = L.find((x) => x.id === q.cart); if (c && (c.bog > 0 || c.tip > 0) && c.st < 2) continue; q.done = true; q.fail = 3; q.end = s.day; news(s, `${q.place} s'est dégagée sans vous.`); if (q.tr) trackQuest(s, questLog(s)[0] || null); }
  return k;
}
// Le chargement renversé dans le fossé (cart_wear.tipCart) : ce que le héros y ramasse sous les yeux du roulier éveillé est un vol.
function spilled(s, L) {
  const S = transientOf(s).spill || (transientOf(s).spill = new Map());
  for (const c of L) {
    if (!(c.tip > 0) || !c.sp || !c.spx) { S.delete(c.id); continue; }
    const p = pileAt(s, c.spx[0], c.spx[1]), now = {}, was = S.get(c.id); let v = 0;
    for (const k in c.sp) { now[k] = p ? Math.min(p.inv[CARGO[k]] | 0, c.sp[k]) : 0; if (was && was[k] > now[k]) v += (was[k] - now[k]) * goodPrice(s, c.own, +k); }
    S.set(c.id, now); if (!v || !near(s, s.playerIdx, c, 3)) continue;
    const dn = driverOf(s, c, N); if (dn && !(dn.bitFlags & (FL.ASLEEP | FL.COMBAT))) commit(s, 'theft', c.cx, c.cy, { wit: [c.drv], victim: c.drv, value: Math.round(v), town: c.own });
  }
}
