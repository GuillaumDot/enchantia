// www/src/household.js — Le foyer du héros (pur, 0 DOM/Three/aléa hors s.rng) : fiançailles, noce à la paroisse, puis un conjoint qui vit
// sa vie. Il entretient le feu l'hiver avec le bois rentré, cuisine des repas chauds avec ce qu'il y a au garde-manger (son sac),
// cultive le potager à la belle saison, nourrit les enfants d'abord, fait le marché avec la bourse du ménage, et réagit à la vie du
// héros : fierté quand le bourg l'estime, inquiétude quand il tarde ou rentre blessé, reproches quand il sème la peur ou laisse la
// maison sans rien. Le cœur (0..100) suit ; à bout, le conjoint s'en va. État sauvegardé : s.soc.home ; fiançailles : ext.fiance / ext.wed.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, ROOMS } from './interiors.js';
import { marryNpc, conceiveChild } from './family.js';
import { soc, addRepute, reputeOf, standing, placeAt } from './repute.js';
import { townFor, townTake, townPay } from './economy.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, K = {};
export const HOME = Object.freeze({ love: 60, child: 50, kids: 4, meals: 3, wood: 6, leave: 3 });
const RAW = ['meat', 'fish', 'wheat', 'turnip', 'cabbage', 'mushroom', 'milk'], FOOD = ['bread', 'cheese', 'roast', 'stew', ...RAW];
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const alive = (s, i) => i != null && i >= 0 && i < s.npcCount && !!(getNpc(s, i, K).bitFlags & FL.ALIVE);
const fem = (s, i) => ((s.ext[i] || {}).sex | 0) === 1;
const clamp = (v) => Math.max(0, Math.min(100, v));
const heat = (s, tn) => ((soc(s).law[tn] || [0])[0] | 0); // ce que SON bourg sait des méfaits du héros (0 rien, 1 tapage, 2 vol, 3 sang) : un crime ignoré ici ne pèse pas

export const homeOf = (s) => (s.soc && s.soc.home) || null;
// Enfants vivants du héros [idx…] et conjoint (ou -1).
export const kidsOf = (s) => ((s.ext[s.playerIdx] || {}).children || []).filter((c) => alive(s, c));
export const spouseOf = (s) => { const sp = (s.ext[s.playerIdx] || {}).spouse; return alive(s, sp) ? sp : -1; };

// Demande en mariage : il faut être aimé (affection ≥ 60), ne pas être haï ou redouté des siens, ni recherché chez eux. Fiançailles : la noce
// se fait à l'autel d'une paroisse, à partir du lendemain. Retourne { ok, reason, day }.
export function proposeTo(s, a, b) {
  const A = getNpc(s, a, P), B = getNpc(s, b, N), ea = ext(s, a), eb = ext(s, b);
  if (!(A.bitFlags & FL.ALIVE) || !(B.bitFlags & FL.ALIVE) || (B.ageLife & 7) < 3 || (A.bitFlags | B.bitFlags) & FL.MARRIED) return { ok: false, reason: 'ineligible' };
  if (((eb.affection || {})[a] | 0) < HOME.love) return { ok: false, reason: 'affection' };
  const st = eb.town !== undefined ? standing(s, eb.town) : '';
  if (a === s.playerIdx && (st === 'hated' || st === 'feared' || heat(s, eb.town) >= 2)) return { ok: false, reason: 'shame' };
  if (ea.fiance != null && ea.fiance !== b && alive(s, ea.fiance)) return { ok: false, reason: 'promised' };
  ea.fiance = b; eb.fiance = a; eb.wed = s.day + 1;
  s.events.push({ t: 'betrothal', a, b, day: eb.wed, tick: s.tick });
  return { ok: true, day: eb.wed };
}

// Paroisse (temple) la plus proche de (x, y) : la pièce, ou null.
export function parishOf(x, y) { let best = null, bd = 1e9; for (const r of ROOMS) { if (r.type !== 'temple' && r.type !== 'chapel') continue; const d = Math.hypot(r.x - x, r.y - y); if (d < bd) { bd = d; best = r; } } return best; }

// La noce peut-elle se dire maintenant à l'autel ? '' = oui, sinon la raison en clair.
export function weddingBlock(s, a) {
  const b = ext(s, a).fiance;
  if (!alive(s, b)) return 'Tu n\'es fiancé à personne.';
  if (s.day < (ext(s, b).wed | 0)) return 'La noce est pour demain : laisse aux tiens le temps de venir.';
  if (s.minute < 8 * 60 || s.minute >= 20 * 60) return 'La paroisse marie de jour. Reviens entre huit heures et la brune.';
  return s.combat ? 'Pas le moment !' : '';
}

// Noce à l'autel (x, y) : le fiancé rejoint l'autel, les anneaux s'échangent, le bourg s'en réjouit, et le héros a désormais un foyer.
export function weddingAt(s, a, x, y) {
  const why = weddingBlock(s, a); if (why) return { ok: false, text: why };
  const b = ext(s, a).fiance, A = getNpc(s, a, P);
  let c = [A.gridX, A.gridY];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const cx = A.gridX + dx, cy = A.gridY + dy; if (roomAt(cx, cy) === roomAt(A.gridX, A.gridY) && !(s.blocked && s.blocked(cx, cy, b))) { c = [cx, cy]; break; } }
  const B = getNpc(s, b, N); setNpc(s, b, { gridX: c[0], gridY: c[1], bitFlags: B.bitFlags & ~(FL.ASLEEP | FL.FLEE) }); if (s.rt) delete s.rt[b];
  const r = marryNpc(s, a, b); if (!r.ok) return { ok: false, text: 'Le cœur n\'y est plus.' };
  delete ext(s, a).fiance; delete ext(s, b).fiance; delete ext(s, b).wed;
  const tn = placeAt(x, y); if (tn >= 0) addRepute(s, tn, 4, 0);
  if (a === s.playerIdx) setHome(s, b, ...(soc(s).own || [])); // une maison à soi (acte) : c'est là qu'on s'installe
  return { ok: true, text: 'Devant l\'autel, vous échangez vos vœux. Les cloches sonnent pour vous.', spouse: b };
}

// Fonde le foyer du héros chez son conjoint (ou en (x, y) : maison à soi — acte de propriété, construction).
export function setHome(s, sp, x, y) {
  const S = soc(s), e = ext(s, sp), me = ext(s, s.playerIdx), h = x !== undefined ? [x, y] : e.house || e.home || null, old = S.home;
  if (x !== undefined) { e.house = h; e.home = h; for (const c of kidsOf(s)) Object.assign(ext(s, c), { house: h, home: h }); if (s.rt) delete s.rt[sp]; }
  if (h) me.house = h;
  S.home = { sp, h, heart: old ? old.heart : 60, mood: '', meal: old ? old.meal : 0, coin: old ? old.coin : 0, last: s.day, fire: 0, e0: 0, bad: 0 };
  return S.home;
}

// Maison achetée par acte (entropy.buyDeed, événement title_deed) : la première devient le foyer. Marié, la famille y emménage ; sinon la noce s'y installera.
export function ownHome(s, x, y) {
  const S = soc(s), H = homeOf(s); if (S.own) return null;
  S.own = [x, y]; return H && H.sp >= 0 ? setHome(s, H.sp, x, y) : null;
}

// Le héros est-il chez lui (dans la maison, ou sur le seuil) ?
export function isHome(s) {
  const H = homeOf(s); if (!H || !H.h || s.playerIdx < 0) return false;
  const p = getNpc(s, s.playerIdx, P), r = roomAt(H.h[0], H.h[1]);
  return r ? roomAt(p.gridX, p.gridY) === r || (r.out && Math.max(Math.abs(p.gridX - r.out[0]), Math.abs(p.gridY - r.out[1])) <= 1) : Math.max(Math.abs(p.gridX - H.h[0]), Math.abs(p.gridY - H.h[1])) <= 2;
}

const take = (inv, k, n = 1) => { if ((inv[k] | 0) < n) return false; inv[k] -= n; if (!inv[k]) delete inv[k]; return true; };

// Chaque heure de jeu : feu, cuisine, potager, marché, repas des enfants. Retourne l'activité du conjoint ('' si pas de foyer).
export function stepHousehold(s) {
  const H = homeOf(s); if (!H) return '';
  if (!alive(s, H.sp)) { H.sp = -1; return ''; }
  const inv = ext(s, H.sp).inv, hour = Math.floor(s.minute / 60) % 24, winter = s.season === 1; let act = '';
  if (winter && hour % 6 === 0) { H.fire = take(inv, 'plank') ? 1 : 0; if (H.fire) act = 'fire'; } // l'hiver, une planche toutes les six heures
  else if (!winter) H.fire = hour >= 18 && hour < 23 && (inv.plank | 0) > 0 ? 1 : 0;
  if (!winter && hour === 9 && s.day % 2 === 0 && (inv.turnip | 0) + (inv.cabbage | 0) < 8) { const k = s.day % 4 ? 'turnip' : 'cabbage'; inv[k] = (inv[k] | 0) + 2; act = 'garden'; } // potager
  if ((hour === 10 || hour === 16) && !RAW.some((k) => inv[k] > 0) && !(inv.bread > 0) && H.coin >= 3) { const t = townFor(s, { work: H.h }); if (townTake(s, t, 'bread', 2)) { H.coin -= 3; townPay(s, t, 3); inv.bread = (inv.bread | 0) + 2; act = 'market'; } } // le marché : la bourse du ménage paie la caisse du bourg, le pain sort de son stock
  if ((hour === 11 || hour === 18) && H.meal < HOME.meals) { // un repas chaud par personne servie, avec ce qu'il y a
    const k = RAW.find((q) => inv[q] > 0);
    if (k && take(inv, k)) { H.meal += 2; act = 'cook'; } else if (take(inv, 'bread')) { H.meal += 1; act = 'cook'; }
  }
  if (hour === 7 || hour === 12 || hour === 19) for (const c of kidsOf(s)) { // les enfants d'abord
    const k = getNpc(s, c, N); if ((k.ageLife & 7) >= 3) continue;
    if (H.meal > 0) { H.meal--; setNpc(s, c, { hunger: Math.max(0, k.hunger - 90), cold: H.fire ? 0 : k.cold }); } else if (hour === 19) H.bad = (H.bad | 0) + 1;
  }
  if (hour === 5) H.meal = Math.min(H.meal, 1); // la soupe d'hier ne se garde pas
  ext(s, H.sp).homeAct = act;
  return act;
}

// Chaque aube : l'humeur du conjoint et le cœur. Retourne l'humeur ('pride', 'worry', 'reproach', '') ; 'gone' s'il est parti.
export function stepHouseholdDay(s) {
  const H = homeOf(s); if (!H || H.sp < 0 || s.playerIdx < 0) return '';
  const e = ext(s, H.sp), tn = e.town !== undefined ? e.town : -1, r = reputeOf(s, tn), away = s.day - H.last, w = heat(s, tn), winter = s.season === 1;
  const mood = w >= 3 || r.c > r.e + 30 ? 'reproach' : away >= 6 || (H.bad | 0) >= 2 ? 'reproach' : away >= 3 || w === 2 ? 'worry' : r.e - H.e0 >= 5 || r.e >= 60 ? 'pride' : '';
  H.heart = clamp(H.heart + (mood === 'pride' ? 3 : mood === 'worry' ? -1 : mood === 'reproach' ? -4 : away <= 1 ? 1 : 0) - (winter && !H.fire ? 1 : 0));
  H.mood = mood; H.e0 = r.e; H.bad = 0;
  const sp = getNpc(s, H.sp, N); setNpc(s, H.sp, { loyalty: 60 + H.heart * 1.6, moral: Math.max(40, Math.min(230, sp.moral + (mood === 'pride' ? 8 : mood === 'reproach' ? -10 : 0))) });
  H.low = H.heart <= 5 ? (H.low | 0) + 1 : 0;
  if (H.low >= HOME.leave) { // à bout : le conjoint reprend sa vie, les enfants restent avec lui
    setNpc(s, H.sp, { bitFlags: sp.bitFlags & ~FL.MARRIED }); const p = getNpc(s, s.playerIdx, P); setNpc(s, s.playerIdx, { bitFlags: p.bitFlags & ~FL.MARRIED });
    e.spouse = null; ext(s, s.playerIdx).spouse = null; delete ext(s, s.playerIdx).house; soc(s).home = null;
    s.events.push({ t: 'separation', idx: s.playerIdx, kind: 'heart', tick: s.tick }); return 'gone';
  }
  return mood;
}

// Mot d'accueil du conjoint quand le héros rentre (une fois par jour : le retour compte, et une plaie est pansée).
export function homeGreet(s) {
  const H = homeOf(s); if (!H || H.sp < 0) return '';
  const p = getNpc(s, s.playerIdx, P), f = fem(s, H.sp), away = Math.max(s.day - H.last, H.back | 0), hurt = p.hp < p.maxHp * 0.5, first = H.note !== s.day;
  H.last = s.day; H.note = s.day; H.back = 0;
  if (hurt && first) { setNpc(s, s.playerIdx, { hp: Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.15)), injuryFlags: p.injuryFlags & ~32 }); return 'Tu saignes ! Assieds-toi, ne bouge pas… Voilà. Ne me refais jamais ça.'; }
  if (H.mood === 'reproach') return heat(s, ext(s, H.sp).town) >= 3 || reputeOf(s, ext(s, H.sp).town).c > 40 ? 'Les voisins changent de chemin quand je passe. Qu\'as-tu fait de nous ?' : away >= 6 ? `${away} jours ! Les petits demandent où tu es, et je ne sais plus quoi répondre.` : 'Le garde-manger est vide et tu rentres les mains dans les poches.';
  if (away >= 3 || H.mood === 'worry') return `${away >= 3 ? away + ' jours sans nouvelles…' : 'On dit que la garde te cherche…'} J'ai cru ne jamais te revoir.`;
  if (H.mood === 'pride') return `Tout le bourg parle de toi. Je suis ${f ? 'fière' : 'fier'} de porter ton nom.`;
  return H.meal > 0 ? 'Te voilà. La soupe est chaude, viens t\'asseoir.' : H.fire ? 'Te voilà. Le feu est allumé.' : 'Te voilà. Rentre, il fait meilleur dedans.';
}

// Sujets du foyer dans le dialogue avec le conjoint.
export function homeChoices(s) {
  const H = homeOf(s); if (!H || H.sp < 0) return [];
  const p = getNpc(s, s.playerIdx, P), me = ext(s, s.playerIdx), sp = getNpc(s, H.sp, N), kids = kidsOf(s).length, food = FOOD.filter((k) => me.inv[k] > 0);
  const out = [{ k: 'h_state', label: 'Comment va la maison ?' }];
  if (H.meal > 0) out.push({ k: 'h_eat', label: 'Manger un repas chaud' });
  out.push({ k: 'h_coin', label: 'Voici pour le ménage (20 c)', off: p.copper < 20 });
  if (food.length) out.push({ k: 'h_food', label: 'Remplir le garde-manger' });
  if (me.inv.plank > 0) out.push({ k: 'h_wood', label: `Rentrer du bois (${me.inv.plank})` });
  if (H.h && kids < HOME.kids && !(sp.bitFlags & FL.PREGNANT) && !(p.bitFlags & FL.PREGNANT)) out.push({ k: 'h_child', label: 'Et si nous avions un enfant ?', off: H.try === s.day });
  out.push({ k: 'back', label: 'Parlons d\'autre chose.' });
  return out;
}

const STAGE_FR = ['nourrisson', 'enfant', 'adolescent', 'adulte'];
// Exécute un sujet du foyer : { text, mode } (null si la clé n'est pas du foyer).
export function homeChoose(s, k) {
  const H = homeOf(s); if (!H || H.sp < 0 || k.slice(0, 2) !== 'h_') return null;
  const p = getNpc(s, s.playerIdx, P), me = ext(s, s.playerIdx), inv = ext(s, H.sp).inv, f = fem(s, H.sp);
  if (k === 'h_eat') { if (H.meal < 1) return { text: 'Il ne reste rien.', mode: 'home' }; H.meal--; setNpc(s, s.playerIdx, { hunger: Math.max(0, p.hunger - 130), thirst: Math.max(0, p.thirst - 40), cold: H.fire ? 0 : p.cold, moral: Math.min(255, p.moral + 12) }); return { text: 'Un bol fumant, le coin du feu, quelqu\'un en face. Tu avais oublié ce que c\'était.', mode: 'home' }; }
  if (k === 'h_coin') { if (p.copper < 20) return { text: 'Tu n\'as pas vingt cuivres.', mode: 'home' }; setNpc(s, s.playerIdx, { copper: p.copper - 20 }); H.coin += 20; if (H.gave !== s.day) { H.gave = s.day; H.heart = clamp(H.heart + 2); } return { text: 'Merci. On ne manquera de rien cette semaine.', mode: 'home' }; }
  if (k === 'h_food') { let n = 0; for (const q of FOOD) if (me.inv[q] > 0) { inv[q] = (inv[q] | 0) + me.inv[q]; n += me.inv[q]; delete me.inv[q]; } if (n && H.gave !== s.day) { H.gave = s.day; H.heart = clamp(H.heart + 2); } return { text: n ? 'De quoi tenir quelques jours. Je m\'en occupe.' : 'Tu n\'as rien à ranger.', mode: 'home' }; }
  if (k === 'h_wood') { const n = me.inv.plank | 0; inv.plank = (inv.plank | 0) + n; delete me.inv.plank; return { text: s.season === 1 ? 'Du bois ! Le feu tiendra.' : 'Je le mets à sécher pour l\'hiver.', mode: 'home' }; }
  if (k === 'h_child') {
    H.try = s.day;
    if (H.heart < HOME.child) return { text: 'Pas maintenant. Sois d\'abord là, vraiment là.', mode: 'home' };
    const r = conceiveChild(s, s.playerIdx, H.sp);
    return { text: !r.ok ? 'Ce n\'est pas le moment.' : r.conceived ? `${f ? 'Elle' : 'Il'} te prend la main, les yeux brillants. Dans quinze jours, vous serez un de plus.` : 'Pas cette fois. La nature prend son temps.', mode: 'home' };
  }
  const kids = kidsOf(s).map((c) => STAGE_FR[Math.min(3, getNpc(s, c, N).ageLife & 7)]), food = FOOD.reduce((a, q) => a + (inv[q] | 0), 0), wood = inv.plank | 0;
  return { text: `${food ? 'Le garde-manger tient (' + food + ')' : 'Le garde-manger est vide'}, ${H.meal ? H.meal + ' repas au chaud' : 'rien sur le feu'}, ${wood ? wood + ' planches pour l\'âtre' : 'plus de bois'}, ${H.coin} cuivres dans la bourse du ménage.` +
    (kids.length ? ` Chez nous : ${kids.join(', ')}.` : '') + (s.season === 1 && wood < HOME.wood ? ' Il faudra du bois avant le gel.' : ''), mode: 'home' };
}
