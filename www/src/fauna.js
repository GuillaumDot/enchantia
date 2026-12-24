// www/src/fauna.js — La faune venue compléter le pays (pur, données et petites règles, 0 import de règle : causes, beast_mood, herd,
// combat, taming… la lisent sans cycle). Chaque espèce a sa raison d'être dans la chaîne du monde, jamais « pour peupler » :
//   renard  : la lisière des fermes ; lièvres et mulots (small_life), et les poules quand il a faim — c'est le voleur du poulailler.
//   lynx    : le chasseur discret des pinèdes et des hauteurs ; chamois, faons, renards, chèvres égarées. Un seul par grand territoire.
//   chamois : la harde des hautes terres et des névés, là où cerfs et vaches ne montent pas ; elle nourrit lynx, loups et ours d'en haut.
//   chevreuil : le petit cerf des bois ; il broute ronces, pousses et glands sous le couvert, là où le cerf ne trouve pas d'herbe, sort
//             aux lisières à l'aube et au crépuscule ; c'est la proie du lynx et des loups des forêts, et il fait vivre les bois de jour.
//   goule   : la charognarde des ruines et des champs de tombes ; elle vit des morts sans sépulture et des tombes qu'elle fouille la nuit,
//             s'éteint quand le pays enterre ses morts, pullule quand on les laisse. Le feu et la lumière la tiennent à distance.
//   aurochs : le grand bœuf sauvage des prés et des landes ; il tond l'herbe haute en plein découvert, tient tête aux loups (seuls les
//             veaux tombent) et charge qui l'approche. tarpan : le cheval sauvage des landes et des grèves, harde vive qui fuit de loin.
//   élan    : le solitaire des marais et des boulaies ; il broute saules et plantes d'eau où ni cerf ni aurochs ne tiennent.
//   rat géant : la vermine des ruines, des tanières et des marais ; elle vit de restes et de mulots, pille les poulaillers la nuit quand
//             la faim vient, hardie en bande, fuyarde seule. basilic : le lézard venimeux des pierres ; il se chauffe au soleil le jour,
//             chasse rats, renards et chevreuils, siffle avant de frapper. troll : le géant des hautes terres ; il dort le jour sous
//             les rochers, chasse la nuit le gros gibier, enlève moutons et chèvres quand il a faim ; le feu le tient à distance.
//   golem   : la pierre dressée des Ruines (Z4) ; il ne mange ni ne naît : on l'a levé pour garder un lieu, il le garde. vampire : le
//             dormeur des cryptes (Z4) ; il saigne la nuit bêtes et dormeurs sans les tuer, fuit le feu, brûle au soleil (zone_night.js).
// Une espèce = ext.kind sur une base beastVar (0 chasseur, 1 gros brouteur qui charge, 2 colosse, 3 gibier) ; le reste vient d'ici. Tout
// ce qui est écrit ailleurs pour une espèce (voix, allure, modèle…) est contrôlé par le test « Bestiaire : une espèce = une fiche ».
// ORDRE FIGÉ : le rang d'une espèce est sauvé (page du Livre : explore.js ; souvenirs : memo.js ; savoirs : lore.js) ; ajouter à la fin, 15 espèces au plus.
import { LAND as B } from './land.js';

const F = (o) => Object.freeze(o);
// v : beastVar de base · hp : PV [petit, adulte] · lvl : niveau adulte · sz : têtes d'un groupe au peuplement · cause : nature de la fiche
// (s.w.cz) · bio : biomes du gîte · spot : curiosités du gîte (biome_feat : 3 pierres, 4 chaos, 5 bosquet, 7 ruines, 8 tanière) ·
// night : nocturne · pred : chasseur (isPredator) · flee : fuit au combat · prey : ce qu'il prend vivant · tr : comme BEAST_TRAITS ·
// birth : un jour sur `birth` une portée (nourri ; renard et lynx au printemps, chamois hors de l'hiver) · litter : petits · room : têtes au plus.
// wit : réflexes (initiative), sens [œil, flair, oreille] en cases, vue de nuit 0..1, allure [pas, course] en cases/s, poids au combat (judge).
// meat : points de faim pour qui la mange · game : gibier des meutes (2 : les petits seulement) · wood : vit du sous-bois · dry : ne boit pas ·
// who : [seul, « … de % … »] · say : phrases de la fiche par état ({town}) · mood + ring [se méfie, frappe] : tempérament (beast_mood) ·
// need : [titre, plainte, cuivres par tête] de la quête née de ses rapines (fauna_need) · day : emploi du temps (npc_routine) · land : { far, cover } (wild_water) · nest : gîtes (fauna_niche ; nest.zone : les ruines de cette zone, zone_lairs.js) · still : de pierre, ni faim ni soif · kg : [force, kg, a pied jusqu'à] · look : allure, voix, pas, cri, empreinte (rendu et sons) · venom : dose par morsure · torpor : engourdi l'hiver · roam : rayon du territoire où il pâture (6 sinon) ·
// lore : ce qu'un chasseur en dit (« Le renard … », « Renard : … », « Ça … » : commence par un verbe ; où elle vit, ce qu'elle fait. Le danger.) · cry : ce qu'elle fait quand elle menace · fem : « une goule ».
export const FAUNA = F({
  fox: F({ v: 0, fr: 'Renard', frs: 'renards', hp: F([20, 32]), lvl: 2, sz: F([1, 2]), cause: 'fox', bio: F([B.MEADOW, B.BIRCH, B.HEATH, B.DEEPWOOD, B.PINEWOOD]), spot: F([5, 8, 2]),
    lore: 'vit aux lisières des fermes, de mulots et de poules volées la nuit. Il file au moindre bruit ; acculé, il mord.',
    night: 1, pred: 1, flee: 1, prey: F(['chicken', 'rat']), tr: F({ hp: [20, 32, 48], dmg: [4, 7, 11], dt: [0, 1, 2], loot: ['pelt'], flee: true }), birth: 2, litter: F([2, 3]), room: 4, wit: F({ init: 15, eye: [6, 5, 7], nv: 0.9, pace: [1.1, 2.8], worth: 5 }), meat: 60, mood: 'shy', ring: F([1, 0]), day: 'dusk', land: F({ cover: 0.3 }), kg: F([4, 7, 0.35]) }),
  lynx: F({ v: 0, fr: 'Lynx', frs: 'lynx', hp: F([38, 80]), lvl: 7, sz: F([1, 1]), cause: 'lynx', bio: F([B.PINEWOOD, B.HIGHLAND, B.BIRCH, B.DEEPWOOD]), spot: F([4, 8]),
    lore: 'chasse seul et sans bruit dans les pins et sur les hauteurs. À deux pas, il te saute au visage : garde tes distances.', cry: F(['*crache*', '*feule, les oreilles couchées*']),
    pred: 1, prey: F(['roe', 'chamois', 'fox', 'rat', 'goat', 'sheep', 'stag0']), tr: F({ hp: [38, 80, 130], dmg: [8, 15, 24], dt: [1, 2, 4], loot: ['pelt', 'meat'] }), birth: 3, litter: F([1, 2]), room: 3, wit: F({ init: 16, eye: [7, 6, 7], nv: 0.95, pace: [1.2, 2.9], worth: 13 }), meat: 150, mood: 'guard', ring: F([6, 2]), day: 'dusk', land: F({ far: 1, cover: 0.5 }), kg: F([16, 22, 0.35]), nest: F({ n: 4, d: 45, apart: 60, near: 12, mesh: 20, spots: 1, rim: 1, quiet: F([14, 40]), R: 200, shy: 1, hunt: F([60, 4]) }) }),
  chamois: F({ v: 3, fr: 'Chamois', frs: 'chamois', hp: F([26, 48]), lvl: 2, sz: F([3, 5]), cause: 'herd', bio: F([B.HIGHLAND, B.ALPINE, B.HEATH]), spot: F([4, 3]),
    lore: 'tient les hautes roches, là où personne ne le suit. La harde détale au premier caillou qui roule.',
    flee: 1, tr: F({ hp: [26, 48, 70], dmg: [4, 8, 12], dt: [1, 2, 3], loot: ['hide', 'meat'], flee: true }), birth: 4, litter: F([1, 1]), room: 7, wit: F({ init: 15, eye: [7, 5, 7], nv: 0.5, pace: [1.2, 3], worth: 4 }), meat: 260, game: 1, day: 'stag', kg: F([14, 40, 0.5]), nest: F({ n: 7, d: 30, apart: 32, near: 10, mesh: 16, quiet: F([10, 40]), R: 200, top: 2 }) }),
  roe: F({ v: 3, fr: 'Chevreuil', frs: 'chevreuils', hp: F([18, 36]), lvl: 2, sz: F([2, 3]), cause: 'herd', bio: F([B.DEEPWOOD, B.BIRCH, B.PINEWOOD]), spot: F([5, 2]),
    lore: 'broute sous le couvert et sort aux lisières à l\'aube et au soir. Il entend tout : une branche qui casse, et il est loin.',
    flee: 1, tr: F({ hp: [18, 36, 52], dmg: [3, 6, 9], dt: [0, 1, 2], loot: ['hide', 'meat'], flee: true }), birth: 4, litter: F([1, 2]), room: 3, wit: F({ init: 15, eye: [7, 5, 8], nv: 0.6, pace: [1.2, 3.2], worth: 3 }), meat: 200, game: 1, wood: 1, day: 'stag', land: F({ cover: 0.4 }), kg: F([10, 25, 0.5]) }),
  ghoul: F({ v: 0, fr: 'Goule', frs: 'goules', fem: 1, hp: F([50, 90]), lvl: 8, sz: F([2, 3]), cause: 'ghoul', bio: F([B.MARSH, B.BOG, B.DEEPWOOD, B.HEATH, B.HIGHLAND]), spot: F([7]),
    lore: 'dort sous les ruines et mange les morts sans sépulture. La nuit, elle attaque ; garde une torche, elle craint le feu.', cry: F(['*râle*', '*claque des mâchoires*']),
    night: 1, pred: 1, carrion: 1, prey: F([]), tr: F({ hp: [50, 90, 140], dmg: [9, 16, 26], dt: [2, 3, 5], loot: ['bones'] }), birth: 6, litter: F([1, 1]), room: 5, wit: F({ init: 12, eye: [5, 5, 6], nv: 1, pace: [1, 2.3], worth: 16 }), meat: 0, dry: 1, mood: 'night', ring: F([12, 12]), day: 'wolf', kg: F([45, 45, 0.8]) }),
  aurochs: F({ v: 1, fr: 'Aurochs', frs: 'aurochs', hp: F([70, 190]), lvl: 9, sz: F([3, 5]), cause: 'herd', bio: F([B.MEADOW, B.HEATH]), spot: F([1, 2]), tr: F({ hp: [70, 190, 280], dmg: [8, 18, 28], dt: [2, 4, 6], loot: ['hide', 'meat', 'fat'] }),
    lore: 'paît l\'herbe haute en troupeau, en plein découvert. Passe au large de ses veaux : il charge qui l\'approche.', cry: F(['*souffle et gratte le sol*', '*baisse les cornes*']),
    birth: 6, litter: F([1, 1]), room: 6, wit: F({ init: 11, eye: [6, 4, 6], nv: 0.4, pace: [1, 2.7], worth: 15 }), meat: 700, game: 2, who: F(['Un aurochs solitaire', 'Un troupeau de % aurochs']), say: F({ graze: 'pâture l\'herbe haute en plein découvert et charge qui l\'approche' }),
    mood: 'bull', ring: F([7, 3]), day: 'boar', roam: 10, kg: F([120, 700, 0.9]), nest: F({ n: 8, d: 34, apart: 36, near: 10, mesh: 22, quiet: F([7, 30]), R: 150 }),
    look: F({ gait: F({ head: 0.06, sway: 0.045, nod: 0.6, wag: 1.2, atk: 'ram', sit: 0, watch: 0.5, gal: 0.8 }), voice: F(['syn_cow', 0.75]), step: F([0.65, 0.65, 1]), call: F([20, 50, 0.7]), size: 0.65, ice: 0.75, print: F([0.5, 0.6]), blow: 'charge', horns: 1, spread: 1, big: 1 }) }),
  tarpan: F({ v: 3, fr: 'Tarpan', frs: 'tarpans', hp: F([40, 100]), lvl: 4, sz: F([3, 5]), cause: 'herd', bio: F([B.HEATH, B.SHORE, B.MEADOW]), spot: F([1, 2]), flee: 1, tr: F({ hp: [40, 100, 150], dmg: [5, 11, 17], dt: [1, 2, 3], loot: ['hide', 'meat', 'sinew'], flee: true }),
    lore: 'court les landes et les grèves en harde. Il te voit de loin et part au galop : seul un pas lent l\'approche.',
    birth: 5, litter: F([1, 1]), room: 6, wit: F({ init: 16, eye: [8, 5, 8], nv: 0.5, pace: [1.3, 3.5], worth: 6 }), meat: 600, game: 1, who: F(['Un tarpan isolé', 'Une harde de % tarpans']), say: F({ graze: 'court la lande et les grèves, prête à fuir au premier bruit' }),
    day: 'stag', roam: 10, kg: F([110, 380, 0.9]), nest: F({ n: 7, d: 34, apart: 36, near: 10, mesh: 22, quiet: F([8, 32]), R: 150, top: 2 }),
    look: F({ gait: F({ head: -0.12, sway: 0.025, nod: 1.4, wag: 1.5, atk: 'rear', sit: 0, watch: 1 }), voice: F(['beast_horse', 1.15]), step: F([0.55, 0.85, 1]), call: F([22, 50, 0.45]), size: 0.85, ice: 0.6, print: F([0.4, 0.5]), blow: 'charge', paw: 1, spread: 1, big: 1 }) }),
  elk: F({ v: 1, fr: 'Élan', frs: 'élans', hp: F([60, 160]), lvl: 7, sz: F([1, 2]), cause: 'herd', bio: F([B.MARSH, B.BOG, B.BIRCH, B.PINEWOOD]), spot: F([1, 5]), tr: F({ hp: [60, 160, 230], dmg: [7, 15, 23], dt: [1, 3, 5], loot: ['hide', 'meat', 'antler'] }),
    lore: 'broute les saules au bord des marais, les pieds dans l\'eau. Il a l\'air lent ; à deux pas, il baisse les bois et charge.', cry: F(['*souffle, les bois baissés*', '*frappe du sabot*']),
    birth: 7, litter: F([1, 1]), room: 3, wit: F({ init: 12, eye: [6, 5, 7], nv: 0.6, pace: [1.1, 2.9], worth: 12 }), meat: 650, game: 2, wood: 1, who: F(['Un élan solitaire', '% élans']), say: F({ graze: 'broute les saules et les plantes d\'eau, les pieds dans la vase' }),
    mood: 'bull', ring: F([6, 2]), day: 'stag', land: F({ far: 1, cover: 0.3 }), kg: F([100, 450, 1.1]), nest: F({ n: 7, d: 34, apart: 38, near: 10, mesh: 16, clear: 1, quiet: F([7, 34]), R: 160, top: 2 }),
    look: F({ gait: F({ head: 0.05, sway: 0.035, nod: 0.7, wag: 0.2, atk: 'toss', sit: 0, watch: 0.6, gal: 0.5 }), voice: F(['beast_stag', 0.7]), step: F([0.5, 0.75, 1]), call: F([40, 90, 0.4]), size: 0.7, ice: 0.6, print: F([0.45, 0.65]), blow: 'charge', horns: 1, spread: 1, big: 1 }) }),
  rat: F({ v: 0, fr: 'Rat géant', frs: 'rats géants', hp: F([14, 30]), lvl: 2, sz: F([3, 4]), cause: 'fox', bio: F([B.MARSH, B.BOG, B.DEEPWOOD, B.MEADOW, B.HEATH, B.BIRCH]), spot: F([7, 8, 3]), night: 1, pred: 1, prey: F(['chicken']),
    lore: 'niche dans les ruines, les terriers et les marais, et sort la nuit. Seul, il détale ; en bande, il mord, et sa morsure empoisonne.', cry: F(['*couine*', '*fait crisser ses dents*']),
    tr: F({ hp: [14, 30, 46], dmg: [4, 7, 11], dt: [0, 1, 1], loot: ['pelt', 'bones'], flee: true }), birth: 3, litter: F([2, 3]), room: 6, wit: F({ init: 14, eye: [4, 6, 6], nv: 0.9, pace: [1, 2.4], worth: 3 }), meat: 40,
    who: F(['Un rat géant', 'Une bande de % rats géants']), say: F({ hunt: 'vit de restes, de mulots et de charogne au fond de son trou', raid: 'affamée, pille la nuit les poulaillers {town}', starve: 'maigrit : plus rien à ronger', roam: 'a changé de trou' }),
    need: F(['Les rats du poulailler', 'Des rats gros comme des chiens pillent nos poulaillers la nuit', 7]), mood: 'swarm', ring: F([5, 1]), day: 'dusk', land: F({ cover: 0.3 }), kg: F([5, 9, 0.35]), venom: 4, nest: F({ n: 7, d: 34, apart: 40, mesh: 24, spots: 1, quiet: F([8, 40]), R: 150, rim: 1 }),
    look: F({ gait: F({ head: 0.1, sway: 0.035, nod: 0.6, wag: 0.15, atk: 'bite', sit: 0, watch: 0.7, gal: 0.6 }), voice: F(['beast_rat', 0.7]), step: F([0.14, 1.7, 0]), call: F([10, 24, 0.3]), size: 1.6, ice: 0.03, print: F([0.2, 0.3]), blow: 'bite' }) }),
  basilisk: F({ v: 0, fr: 'Basilic', frs: 'basilics', hp: F([40, 110]), lvl: 9, sz: F([1, 1]), cause: 'lynx', bio: F([B.HEATH, B.HIGHLAND, B.SHORE, B.MEADOW]), spot: F([3, 4, 7]), pred: 1, dry: 1, prey: F(['rat', 'fox', 'roe', 'chicken', 'goat', 'stag0']),
    lore: 'se chauffe le jour sur les pierres et chasse rats, renards et chevreuils. Il siffle avant de frapper : recule, son venin tue lentement.', cry: F(['Ssssss…', '*siffle, la gueule ouverte*']),
    tr: F({ hp: [40, 110, 170], dmg: [9, 17, 26], dt: [3, 5, 7], loot: ['scale', 'bones'] }), birth: 20, litter: F([1, 1]), room: 2, wit: F({ init: 13, eye: [7, 4, 5], nv: 0.3, pace: [0.9, 2.5], worth: 17 }), meat: 120,
    who: F(['Un basilic', '% basilics']), say: F({ hunt: 'se chauffe au soleil sur les pierres et chasse rats, renards et chevreuils', raid: 'affamé, prend les chèvres et les poules {town}', den: 'dort engourdi sous les pierres en attendant le soleil' }), torpor: 1,
    need: F(['Le basilic des chèvres', 'Un basilic descend des pierres prendre nos chèvres et nos poules', 45]), mood: 'guard', ring: F([5, 3]), day: 'sun', kg: F([40, 90, 0.5]), venom: 14, nest: F({ n: 5, d: 34, apart: 56, quiet: F([9, 60]), R: 240, rim: 1, shy: 1, top: 2 }),
    look: F({ gait: F({ head: 0.05, sway: 0.06, nod: 0.4, wag: 0.4, atk: 'bite', sit: 0, watch: 0.3, gal: 0.3 }), voice: F(['beast_wyrm', 1.25]), step: F([0.3, 0.9, 0]), size: 0.9, ice: 0.25, print: F([0.4, 0.45]), blow: 'bite' }) }),
  troll: F({ v: 2, fr: 'Troll', frs: 'trolls', hp: F([120, 300]), lvl: 13, sz: F([1, 1]), cause: 'lynx', bio: F([B.HIGHLAND, B.ALPINE, B.DEEPWOOD, B.PINEWOOD]), spot: F([4, 8]), night: 1, pred: 1, prey: F(['chamois', 'roe', 'tarpan', 'goat', 'sheep', 'stag0']),
    lore: 'dort le jour sous les rochers des hauteurs et chasse la nuit. Le feu le tient à distance ; sans torche, ne reste pas.', cry: F(['GROUAAR !', '*se dresse en grondant*']),
    tr: F({ hp: [120, 300, 420], dmg: [14, 26, 38], dt: [3, 6, 8], loot: ['hide', 'fat', 'bones'] }), birth: 20, litter: F([1, 1]), room: 2, wit: F({ init: 9, eye: [5, 6, 6], nv: 1, pace: [1, 2.4], worth: 26 }), meat: 0,
    who: F(['Un troll', '% trolls']), say: F({ hunt: 'dort le jour sous les rochers et chasse la nuit le gros gibier des hauteurs', raid: 'affamé, enlève la nuit les moutons et les chèvres {town}' }),
    need: F(['Le troll des hauteurs', 'Un troll descend la nuit enlever nos moutons et nos chèvres', 90]), mood: 'brute', ring: F([12, 3]), day: 'wolf', land: F({ far: 1, cover: 0.5 }), kg: F([160, 600, 1.3]), nest: F({ n: 3, d: 60, apart: 80, near: 8, quiet: F([14, 90]), R: 240, rim: 1, shy: 1, top: 2 }),
    look: F({ gait: F({ head: 0.1, sway: 0.085, nod: 0.5, wag: 0, atk: 'rear', sit: 0, watch: 0.15, gal: 0.45 }), voice: F(['beast_bear', 0.6]), step: F([0.8, 0.5, 0]), size: 0.5, ice: 0.9, print: F([0.75, 0.9]), blow: 'claw', big: 1 }) }),
  golem: F({ v: 2, fr: 'Golem', frs: 'golems', hp: F([160, 380]), lvl: 15, sz: F([1, 1]), cause: 'golem', bio: F([B.HIGHLAND, B.ALPINE, B.HEATH, B.MARSH, B.DEEPWOOD]), spot: F([7]), pred: 0, dry: 1, still: 1, prey: F([]),
    lore: 'garde les ruines du pays mort, immobile comme un pilier, jour et nuit. Il ne poursuit personne ; n\'entre pas dans son cercle.', cry: F(['*les pierres grincent*', '*un grondement de meule*']),
    tr: F({ hp: [160, 380, 520], dmg: [16, 30, 42], dt: [10, 16, 20], loot: ['stone', 'crystal'] }), birth: 1e9, litter: F([1, 1]), room: 1, wit: F({ init: 4, eye: [4, 0, 5], nv: 1, pace: [0.6, 1.3], worth: 30 }), meat: 0,
    who: F(['Un golem', '% golems']), say: F({ guard: 'garde ces ruines depuis que les siens sont morts, et frappe qui entre dans son cercle' }), mood: 'ward', ring: F([8, 3]), day: 'ward', kg: F([400, 1400, 2.2]), nest: F({ zone: 4, n: 4, d: 0, apart: 46, near: 4, still: 1 }),
    look: F({ gait: F({ head: 0.05, sway: 0.1, nod: 0.2, wag: 0, atk: 'rear', sit: 0, watch: 0.05, gal: 0.3 }), voice: F(['', 0.55]), cry: F(['syn_mat_stone', 'act_climb_scrape_stone', 'act_rock_crumble', 'syn_mat_stone', 'act_rock_crumble']), call: F([45, 100, 0.35]), step: F([1, 0.4, 0]), size: 0.45, ice: 0.98, print: F([0.8, 0.8]), blow: 'charge', big: 1 }) }),
  vampire: F({ v: 0, fr: 'Vampire', frs: 'vampires', hp: F([70, 150]), lvl: 13, sz: F([1, 2]), cause: 'vampire', bio: F([B.HIGHLAND, B.ALPINE, B.HEATH, B.MARSH, B.DEEPWOOD]), spot: F([7]), night: 1, pred: 1, dry: 1, prey: F(['roe', 'chamois', 'goat', 'sheep', 'stag0']),
    lore: 'dort le jour dans les cryptes et sort la nuit saigner bêtes et dormeurs. Le soleil le brûle et le feu le chasse : garde une torche.', cry: F(['*siffle, les crocs découverts*', '*hume l\'air, la tête penchée*']),
    tr: F({ hp: [70, 150, 220], dmg: [10, 20, 30], dt: [2, 4, 6], loot: ['bones'] }), birth: 1e9, litter: F([1, 1]), room: 2, wit: F({ init: 17, eye: [7, 7, 8], nv: 1, pace: [1.2, 3], worth: 24 }), meat: 0,
    who: F(['Un vampire', '% vampires']), say: F({ den: 'dort dans une crypte et attend la nuit', hunt: 'saigne la nuit le gibier des hauteurs, sans le tuer', raid: 'saigne la nuit les troupeaux {town}', sleepers: 'se penche la nuit sur les dormeurs {town}', starve: 'dépérit dans sa crypte : plus une goutte à prendre', roam: 'a changé de crypte' }),
    need: F(['Le vampire des cryptes', 'On retrouve nos bêtes blanches au matin, et des gens qui ne tiennent plus debout', 110]),
    mood: 'blood', ring: F([12, 12]), day: 'wolf', kg: F([90, 72, 0.9]), nest: F({ zone: 4, n: 3, d: 0, apart: 50, near: 4, crypt: 1 }),
    look: F({ gait: F({ head: 0.18, sway: 0.045, nod: 0.4, wag: 0, atk: 'bite', sit: 0, watch: 0.5, gal: 0.7 }), voice: F(['beast_lynx', 0.72]), step: F([0.18, 0.95, 0]), call: F([40, 90, 0.35]), size: 0.75, ice: 0.3, print: F([0.35, 0.45]), blow: 'bite' }) })
});
export const FAUNA_KINDS = Object.freeze(Object.keys(FAUNA));
// Ce que vaut une proie pour qui la mange (points de faim), en plus de food_chain.MEAT.
export const FAUNA_MEAT = F(Object.fromEntries(FAUNA_KINDS.map((k) => [k, FAUNA[k].meat | 0])));

// La fiche d'espèce d'un être (null : bête d'avant, bétail, humain).
export const faunaOf = (e) => (e && e.kind && FAUNA[e.kind]) || null;
// e.kind marque d'ordinaire le bétail ou un monstre unique : vrai si ce kind-là n'est PAS de la faune sauvage d'ici.
export const tameKind = (e) => !!(e && e.kind && !FAUNA[e.kind]);
// Nom d'espèce (« Renard ») ou null.
export const faunaName = (k) => (FAUNA[k] ? FAUNA[k].fr : null);
faunaName.un = (k) => (FAUNA[k].fem ? 'une ' : 'un ') + FAUNA[k].fr.toLowerCase();
faunaName.le = (k) => (/^[aeiouyéèê]/i.test(FAUNA[k].fr) ? 'l\'' : FAUNA[k].fem ? 'la ' : 'le ') + FAUNA[k].fr.toLowerCase();
// S'observe-t-elle (elle fuit ou reste sur ses gardes) ? Le chasseur qui fait face, lui, n'entre au bestiaire qu'au combat.
faunaOf.shy = (e) => { const F0 = faunaOf(e); return !!F0 && (!F0.pred || !!F0.flee || !!F0.tr.flee); };
// Crocs, griffes, dépouille : la table de combat de l'espèce, sinon null (combat.js garde BEAST_TRAITS par beastVar).
export const faunaTraits = (e) => { const F0 = faunaOf(e); return F0 ? F0.tr : null; };

// Le chasseur he (ext) prend-il la proie vivante q (état) / qe (ext) ? Bêtes d'avant : oui (règle inchangée d'eco_hunt).
export function eats(he, q, qe) {
  const H = faunaOf(he), Q = faunaOf(qe); if (!H) return !Q || Q.game === 1 || (Q.game === 2 && !(q.stage | 0)); // loups et ours : le gibier de la faune, les veaux seuls des gros brouteurs
  const k = (qe && qe.kind) || ['wolf', 'boar', 'bear', 'stag'][q.beastVar & 3];
  return H.prey.includes(k) || (k === 'stag' && !(q.stage | 0) && H.prey.includes('stag0'));
}

// Venin de la morsure (dose par coup porté, 0 sans) : rat géant, basilic ; venomOf.more : les bêtes légendaires y ajoutent le leur.
export const venomOf = (e) => { const F0 = faunaOf(e); return ((F0 && F0.venom) | 0) + (venomOf.more ? venomOf.more(e) | 0 : 0); };

// Heure de sortie : la nuit pour un nocturne (crépuscule à l'aube, 20 h 30 - 5 h 30).
export const nightOut = (minute) => minute < 330 || minute >= 1230;

// Un petit grandit au bout de `grow` jours (populateHerds.breed les fait grandir) : PV adultes de son espèce.
export const GROW = 8;
export const adultHp = (e) => { const F0 = faunaOf(e); return F0 ? F0.hp[1] : 80; };

// Une bête de l'espèce k au peuplement ou à l'arrivée : champs de l'état chaud (pour state.spawn / cause_acts.bring).
export function faunaNpc(k, young = false, hunger = 60) {
  const F0 = FAUNA[k], hp = F0.hp[young ? 0 : 1];
  return { faction: 3, bitFlags: 256, beastVar: F0.v, stage: young ? 0 : 1, hp, maxHp: hp, level: young ? 1 : F0.lvl, hunger };
}
