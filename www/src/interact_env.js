// www/src/interact_env.js — Environnement interactif (pur, headless) : couper du bois, cueillir, faucher, boire, pêcher, miner, cuisiner.
// Kenshi / Gothic : chaque case du monde peut servir. Récolter exige l'outil EN MAIN (tool_hand.js : pris au sac d'abord) ; l'arbre
// abattu laisse une souche, le buisson est arraché, l'herbe fauchée redevient pré entretenu (wild.js), la roche cassée devient gravats.
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell, setCell } from './grid.js';
import { occupantAt } from './collide.js';
import { sampleBiome } from './biome.js';
import { fishAction, mineAction } from './ecology.js'; import { emitSound } from './npc_sense.js';
import { cookMeal } from './crafting.js';
import { inspectSecretSite, updateFieldGuide } from './explore.js'; import { pickOf, woodOf } from './zone_res.js'; import { veinOfItem } from './zone_goods.js';
import { itemInfo } from './inventory.js';
import { campMenu, campAct, CAMP_OPTS } from './camp.js';
import { groomMenu, groomAct } from './groom.js';
import { marksOf, washMarks } from './wounds.js'; import { grimeAt, washBody, GRIME } from './grime.js';
import { practice, XP, yieldBonus } from './practice.js'; import { knackUse, KN } from './knack.js'; import { jobFx } from './knack_jobs.js'; import { TOOLS, toolInHand, toolOwned, gripTool } from './tool_hand.js'; import { wildCell } from './wild.js'; import { floraSeason } from './pasture.js'; import { smallAt } from './small_life.js'; import { D } from './disciplines.js'; import { featMeal } from './feats.js'; import { knackFeat } from './knack_trial.js'; import { deadwoodAt, pickDeadwood } from './deadwood.js'; import { aimAt } from './act_rank.js';

const N = {}, OCC = 1 << 20;
const FR = { berries: 'baies', herb: 'herbes médicinales', mushroom: 'champignons', reed: 'roseaux', honey: 'miel', resin: 'résine', plank: 'planches',
  stone: 'pierres', fish: 'poisson', meat: 'viande', pelt: 'fourrure', hide: 'peau', relic: 'relique', bones: 'ossements', ore_silver: 'minerai d\'argent',
  ore_iron: 'minerai de fer', ore_copper: 'minerai de cuivre', ore_coal: 'charbon', ore_gold: 'minerai d\'or', ore_starsteel: 'astracier brut', roast: 'rôti', bread: 'pain',
  torch: 'torche', rope: 'corde', hay: 'foin', milk: 'lait', antler: 'bois de cerf', tusk: 'défense', fat: 'graisse' };
const HERB_FR = Object.fromEntries(updateFieldGuide.lists.herb.map((k) => [k, updateFieldGuide.fr('herb', k)])); // les noms de l'herbier (explore.js)
// Cueillette par biome : [objet, quantité, herbe de l'herbier]
const GATHER = [[['berries', 3, 'yarrow'], ['herb', 2, 'sage']], [['mushroom', 2, 'moss'], ['resin', 1, 'sage']], [['mushroom', 3, 'nightshade'], ['herb', 2, 'wolfsbane']],
  [['reed', 3, 'mandrake'], ['herb', 2, 'moss']], [['herb', 2, 'saffron'], ['berries', 2, 'ember_root']], [['berries', 3, 'yarrow'], ['honey', 1, 'sage']]];
const REGROW = { tree: 5, bush: 2, grass: 3 }; // jours ; la roche cassée ne revient pas
const COOK = [['roast', 'Rôtir la viande', { meat: 2 }], ['fish', 'Griller le poisson', { fish: 1 }], ['bread', 'Cuire du pain', { wheat: 2 }]];

export const itemName = (k) => FR[k] || (itemInfo(k).label || k).toLowerCase();
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const key = (x, y) => x + ',' + y;

// Ressource détruite : la case perd arbre/buisson (plus de collision) ou son herbe haute (bits 17-19 : stade de reconquête) ;
// s.cut garde [nature, valeur d'origine, jour de repousse] (fauché deux fois : la valeur d'origine reste la première).
const MASK = { grass: 7 << 17 }, mask = (k) => MASK[k] || (OCC | (3 << 10));
function fell(s, x, y, kind, ore = 0, by = -1) { // ore : la roche cassée était un filon (gfx_flora en montre le reste entamé)
  const v = getCell(s.grid, x, y), cut = s.cut || (s.cut = {}), c0 = cut[key(x, y)], v0 = c0 && c0[0] === kind ? c0[1] : v;
  if (kind !== 'rubble') setCell(s.grid, x, y, (v & ~mask(kind)) >>> 0);
  cut[key(x, y)] = kind === 'rubble' ? [kind, ore ? 1 : 0, 0] : [kind, v0, s.day + REGROW[kind]];
  s.grid.cut = cut; // lu par gfx_flora (souche, branches cassées, gravats)
  const ev = { t: 'placed', kind: 'harvest', sub: kind, x, y, tick: s.tick };
  if (by >= 0) ev.by = by;
  s.events.push(ev);
}

// Nouveau jour : arbres et buissons repoussent (jamais sous les pieds de quelqu'un).
function regrowAll(s) {
  const cut = s.cut; if (!cut) return 0;
  let n = 0;
  for (const k in cut) {
    const rc = cut[k], [kind, v0, d] = rc; if (kind === 'rubble' && d) { cut[k] = [kind, v0, 0]; continue; } // partie v22.2 à v22.5 : la roche devait y repousser
    if (!d || d > s.day) continue;
    const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1);
    if ((v0 & OCC) && occupantAt(s, x, y) >= 0) continue; // arbre qui revient (coupe, chablis, semis de forest_life.js) : jamais sous les pieds de quelqu'un
    const m = mask(kind); setCell(s.grid, x, y, ((getCell(s.grid, x, y) & ~m) | (v0 & m)) >>> 0);
    delete cut[k]; n++;
  }
  if (n) s.events.push({ t: 'placed', kind: 'regrow', tick: s.tick });
  return n;
}

// Nature d'une case : tree | bush | water | ore | rock | null
function kindAt(s, x, y) {
  const v = getCell(s.grid, x, y), surf = v & 15, cover = (v >> 10) & 3;
  if (surf === 4) return 'water';
  if (surf === 6) return 'ore';
  if (surf === 3) return 'rock';
  if (v >>> 24) return null; // structure posée
  if (v & OCC && cover === 2) return 'tree';
  if (cover === 1 && !(v & OCC)) return 'bush';
  return null;
}
// Herbe haute (stade ≥ 2 : herbes moyennes, friche, fourré, pré naturel) : se fauche. Pas sur les routes ni les champs.
const tallAt = (s, x, y) => { const v = getCell(s.grid, x, y); return (v & 15) === 0 && !((v >> 10) & 3) && !(v >>> 24) && !(v & (1 << 22)) && wildCell(s.grid, x, y, v) >= 2; };

function menuFor(s, idx, k, x, y) {
  const p = getNpc(s, idx, N), need = (o) => toolOwned(s, idx, o.k) === null ? { ...o, label: o.label + ' (outil requis)', need: TOOLS[o.k][1] } : o;
  const m = menuRaw(p, k).map(need);
  if (k === 'tree' && deadwoodAt(s, x, y)) m.splice(toolInHand(s, idx, 'chop') ? 1 : 0, 0, { k: 'deadwood', label: 'Ramasser du bois mort' }); // à la main ; hache en main : couper d'abord (deadwood.js)
  if (k === 'water' && (marksOf(s.ext[idx]).blood.some((v) => v) || grimeAt(s, idx) >= GRIME.wash)) m.splice(1, 0, { k: 'wash', label: 'Se laver' }); // le sang s'en va à l'eau froide (wounds.js), la crasse aussi (grime.js)
  if (useEnv.menu) useEnv.menu(s, idx, k, m, x, y); // remplir la gourde (water_hero.js)
  return m;
}
function menuRaw(p, k) {
  if (k === 'tree') return [{ k: 'chop', label: 'Couper du bois' }];
  if (k === 'bush') return [{ k: 'gather', label: 'Cueillir' }];
  if (k === 'grass') return [{ k: 'mow', label: 'Faucher l\'herbe' }];
  if (k === 'water') return p.thirst > 30 ? [{ k: 'drink', label: 'Boire' }, { k: 'fish', label: 'Pêcher' }] : [{ k: 'fish', label: 'Pêcher' }, { k: 'drink', label: 'Boire' }];
  if (k === 'ore') return [{ k: 'mine', label: 'Extraire le minerai' }, { k: 'search', label: 'Fouiller' }];
  if (k === 'rock') return [{ k: 'search', label: 'Fouiller' }, { k: 'mine', label: 'Casser la roche' }];
  return [];
}

const PRI = { ore: 0, bush: 1, tree: 2, water: 3, rock: 4, grass: 5 };
// Ressource à portée (case du joueur + 8 voisines) ; null si rien d'utile (buisson/arbre déjà récoltés ignorés).
export function findEnvAction(s, p) {
  let best = null, bs = 99; const mower = toolOwned(s, s.playerIdx, 'mow'); // l'herbe haute n'est une action que pour qui a de quoi faucher
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = p.gridX + dx, y = p.gridY + dy, k = kindAt(s, x, y) || (mower && tallAt(s, x, y) ? 'grass' : null);
    if (!k || (useEnv.bar && useEnv.bar(s, x, y))) continue; // bar : au fond de la mine, la roche qu'on ne percera pas (mine_dig.js)
    const sc = PRI[k] * 2 + (dx || dy ? 1 : 0) + aimAt(p, x, y) / 10; // à genre égal : sous les pieds, puis celui qu'il regarde (act_rank.js)
    if (sc < bs) { bs = sc; best = { k, x, y }; }
  }
  if (!best) return null;
  const menu = menuFor(s, s.playerIdx, best.k, best.x, best.y);
  return { kind: 'env', sub: best.k, name: (best.x < -1024 && useEnv.nom && useEnv.nom(s, best.x, best.y)) || { tree: 'Arbre', bush: 'Buisson', water: 'Eau', ore: 'Filon', rock: 'Rocher', grass: 'Herbe haute' }[best.k], x: best.x, y: best.y, dist: Math.max(Math.abs(best.x - p.gridX), Math.abs(best.y - p.gridY)),
    label: menu[0].label + (menu.length > 1 ? ' …' : ''), menu };
}

// Options du feu de camp : dormir, se réchauffer (sauvegarde), recettes faisables avec le sac (sinon « Cuisiner » explique), ramasser.
export function fireMenu(s, idx, it) {
  const inv = ext(s, idx).inv, out = campMenu(s, idx, it), cook = [];
  for (const [meal, label, need] of COOK) if (Object.keys(need).every((k) => (inv[k] | 0) >= need[k])) cook.push({ k: 'cook_' + meal, label });
  out.splice(2, 0, ...(out[0].k === 'fire_light' ? [] : cook.length ? cook : [{ k: 'cook', label: 'Cuisiner' }]), ...groomMenu(s, idx)); // se raser, se couper les cheveux (groom.js)
  return out;
}

const gain = (o) => '+ ' + Object.keys(o).map((k) => `${o[k]} ${itemName(k)}`).join(', ');
const add = (e, k, n) => { e.inv[k] = (e.inv[k] | 0) + n; };

const gone = (s, it, o) => ((o === 'chop' || o === 'gather') && kindAt(s, it.x, it.y) !== (o === 'chop' ? 'tree' : 'bush')) || (o === 'mow' && !tallAt(s, it.x, it.y));

// Exécute l'option `opt` (défaut : première du menu). Retourne { ok, text, clip }.
export function useEnv(s, idx, it, opt) {
  const e = ext(s, idx), n = getNpc(s, idx, N), o = opt || (it.menu && it.menu[0] && it.menu[0].k) || '';
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (it.trace !== undefined && useEnv.trace) return useEnv.trace(s, idx, it); // une chope vide, des tessons (bar_hero.js)
  if (it.raise !== undefined && useEnv.raise) return useEnv.raise(s, idx, it); // quelqu'un par terre (bar_hero.js)
  if (it.log && useEnv.log) return useEnv.log(s, idx, it, o); // un tronc couché en travers de la route (bar_hero.js)
  if (CAMP_OPTS.includes(o)) return campAct(s, idx, it, o);
  if (useEnv.more) { const r = useEnv.more(s, idx, it, o); if (r) return r; } // boire et remplir la gourde (water_hero.js)
  if (o.startsWith('groom_')) return groomAct(s, idx, o);
  if (o === 'cook') return { ok: false, text: 'Rien à cuire : 2 viandes, 1 poisson ou 2 blés.' };
  if (o === 'deadwood') { const r = pickDeadwood(s, idx, it.x, it.y); if (r && r.ok) { emitSound(s, it.x, it.y, 6, 'work', idx); } return r; }
  if (o.startsWith('cook_')) {
    const r = cookMeal(s, idx, o.slice(5));
    if (r.ok || r.reason === 'burnt') { practice(s, idx, D.TERRE, XP.cook); knackUse(s, idx, 'pot', KN.pts.tool); } if (r.ok) featMeal(s, idx, r.out); // la main du cuisinier (knack.js)
    if (r.reason === 'burnt') return { ok: false, text: 'Brûlé ! Le repas part en fumée.', clip: 'loot_chest' };
    return r.ok ? { ok: true, text: gain({ [r.out]: r.n || 1 }) + ' (cuit au feu)', clip: 'loot_chest' } : { ok: false, text: 'Il te manque des ingrédients.' };
  }
  if (gone(s, it, o)) return { ok: false, text: 'Il n\'y a plus rien ici.' };
  const g = gripTool(s, idx, o); // l'outil passe du sac aux mains avant le geste ; sans outil, rien
  if (!g) return { ok: false, text: `Il te faut ${TOOLS[o][1]}.`, need: TOOLS[o][1] };
  const r = act(s, idx, it, o, g.key, e, n);
  if (g.took && r.ok) r.text += ` (${itemName(g.key)} en main)`; // sorti du sac : un geste de plus
  return r;
}
function act(s, idx, it, o, tool, e, n) {
  if (o === 'chop') {
    const q = Math.max(1, (/^axe_(steel|starsteel)/.test(tool) ? 4 : 3) + yieldBonus(s, idx) + jobFx(s, idx, tool, 'more') + woodOf(s.seed, it.x, it.y)); // le bois de la zone (zone_res.js) ; le novice gâche du bois, le génie n'en perd pas (knack_jobs.js)
    add(e, 'plank', q); fell(s, it.x, it.y, 'tree');
    setNpc(s, idx, { fatigue: Math.max(0, Math.min(255, n.fatigue + 10 + jobFx(s, idx, tool, 'tire'))) }); knackUse(s, idx, tool, KN.pts.tool);
    return { ok: true, text: gain({ plank: q }) + ' — l\'arbre est abattu', clip: 'forge_hammer', loot: { plank: q } };
  }
  if (o === 'mow') { // l'andain sèche sur place : du foin au sac (plus dans le fourré), la case redevient pré entretenu
    const q = Math.max(1, (wildCell(s.grid, it.x, it.y, getCell(s.grid, it.x, it.y)) >= 4 ? 2 : 1) + jobFx(s, idx, tool, 'more')); // la main du faucheur (knack_jobs.js)
    add(e, 'hay', q); fell(s, it.x, it.y, 'grass');
    setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 6) }); knackUse(s, idx, tool, KN.pts.tool);
    return { ok: true, text: gain({ hay: q }) + ' — l\'herbe est fauchée', clip: 'loot_chest', loot: { hay: q } };
  }
  if (o === 'gather') {
    const b = sampleBiome(s.seed, it.x, it.y).b | 0, h = hash2D(it.x, it.y, s.seed ^ s.day), [k0, q0, herb] = pickOf(s.seed, it.x, it.y, h >>> 0, GATHER[b % GATHER.length][h & 1]), nh = pickOf.many(s.seed, it.x, it.y, herb), fs = floraSeason(s);
    const k = k0 === 'berries' && (fs === 0 || fs === 3) ? 'herb' : k0, q = Math.max(1, q0 + yieldBonus(s, idx) + jobFx(s, idx, tool, 'more')) + (k === 'berries' && smallAt(s, it.x, it.y).bee >= 0.5 ? 1 : 0) + (fs === 2 && (k === 'berries' || k === 'mushroom') ? 1 : 0); knackUse(s, idx, tool, KN.pts.tool); // baies d'été et d'automne, fleurs butinées
    add(e, k, q); add(e, herb, nh); fell(s, it.x, it.y, 'bush'); // l'herbe de l'herbier est enfin cueillie pour de bon (alchimie)
    const g = updateFieldGuide(s, 'herb', herb), extra = g.isNew ? ` — Herbier : ${HERB_FR[herb]} !` : `, ${nh} ${HERB_FR[herb].toLowerCase()}`;
    return { ok: true, text: gain({ [k]: q }) + extra, clip: 'loot_chest', loot: { [k]: q, [herb]: nh } };
  }
  if (o === 'wash') { // à genoux au bord de l'eau : le sang frais part, le sang séché pâlit ; on en ressort trempé
    const k = washMarks(s, idx), g = grimeAt(s, idx); if (!k && g < GRIME.wash) return { ok: false, text: 'Rien à laver.' };
    washBody(s, idx); setNpc(s, idx, { cold: Math.min(255, n.cold + 25) });
    return { ok: true, text: marksOf(e).blood.some((v) => v) ? 'Le sang séché résiste : il en reste.' : k ? 'Tes habits sont propres, et trempés.' : 'La crasse s\'en va à l\'eau froide. Te voilà propre comme un sou neuf.', clip: 'loot_chest' };
  }
  if (o === 'drink') {
    setNpc(s, idx, { thirst: Math.max(0, n.thirst - 120) });
    return { ok: true, text: n.thirst > 30 ? 'L\'eau est froide. Ta soif s\'apaise.' : 'Tu bois une gorgée.', clip: 'loot_chest' };
  }
  if (o === 'fish') {
    const r = fishAction(s, idx, it.x, it.y, 'line');
    setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 4) });
    if (r.ok && r.fish) { practice(s, idx, D.TERRE, XP.fish); knackUse(s, idx, tool, KN.pts.tool); }
    return r.ok && r.fish ? { ok: true, text: gain({ fish: 1 }), clip: 'loot_chest', loot: { fish: 1 } } : { ok: false, text: r.reason === 'not_water' ? 'Pas d\'eau ici.' : 'Rien n\'a mordu…' };
  }
  if (o === 'mine') {
    const r = mineAction(s, idx, it.x, it.y, false);
    if (r.ok) { emitSound(s, it.x, it.y, 11, 'work', idx); const more = jobFx(s, idx, 'pickaxe', 'more'); if (more) add(e, r.item, more); knackUse(s, idx, tool, KN.pts.tool); if (/^ore_(gold|silver|starsteel|orichalc)$/.test(r.item)) knackFeat(s, idx, 'pickaxe'); fell(s, it.x, it.y, 'rubble', it.sub === 'ore' || veinOfItem(r.item).length ? 1 : 0); return { ok: true, text: gain({ [r.item]: r.amt + more }) + ' — la roche vole en éclats', clip: 'forge_hammer', loot: { [r.item]: r.amt + more } }; } // le doué trouve le bon filon
    return { ok: false, text: r.reason === 'cave_in' ? 'Éboulement ! Tu es blessé.' : r.reason === 'firedamp' ? 'Une odeur de grisou… recule !' : 'La roche résiste.' };
  }
  if (o === 'search') {
    const r = inspectSecretSite(s, idx, it.x, it.y);
    return r.ok ? { ok: true, text: `${inspectSecretSite.FR[r.kind] || 'Fissure'} : ${gain({ [r.loot]: 1 })}`, clip: 'loot_chest' }
      : { ok: false, text: r.reason === 'dark' ? 'Trop sombre sans torche.' : r.reason === 'known' ? 'Déjà fouillé.' : 'Rien d\'intéressant.' };
  }
  return { ok: false, text: '' };
}
useEnv.kindAt = kindAt;
useEnv.toolFor = toolOwned; // possédé (en main ou au sac) : peut-il le faire ? (mind_will, gameplay)
useEnv.inHand = toolInHand; useEnv.grip = gripTool; useEnv.tallAt = tallAt;
useEnv.regrow = regrowAll; useEnv.fell = fell;
useEnv.TOOLS = TOOLS;
// Ce qui empêche ce geste, dit avant qu'il parte ('' : rien) : l'outil qu'il n'a pas, ou l'arbre qu'un autre vient d'abattre. L'écran ne joue ni geste ni bruit.
useEnv.lack = (s, i, it, o) => {
  const k = it.kind === 'butcher' ? 'skin' : it.kind === 'env' ? o : ''; if (!TOOLS[k] && k !== 'gather') return '';
  if (toolOwned(s, i, k) === null) return k === 'skin' ? 'Il te faut un couteau en main pour dépecer.' : `Il te faut ${TOOLS[k][1]}.`;
  return it.kind === 'env' && gone(s, it, k) ? 'Il n\'y a plus rien ici.' : '';
};
useEnv.gives = (s, x, y) => GATHER[(sampleBiome(s.seed, x, y).b | 0) % GATHER.length].map((g) => g[0]); // ce qu'un buisson de ce pays peut donner (mind_verbs.js)
