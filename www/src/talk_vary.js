// www/src/talk_vary.js — Variation contextuelle et anti-répétition des dialogues PNJ (CORE pur, 0 DOM/Three/aléa).
// Enrichit salutations, répliques et bavardages selon l'heure, la météo, le métier, l'humeur/fatigue/faim,
// la relation envers le héros et les nouvelles du bourg, avec mémoire courte anti-répétition (transitoire, 0 octet en sauvegarde).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { windVec } from './elem_phys.js';
import { personOf } from './npc_names.js';

const FL = MATH_CAPS.FLAGS, N = {};
const WTH_FR = {
  rain: [
    'Cette pluie n\'en finit plus de détremper les chemins.',
    'L\'averse transperce jusqu\'aux os aujourd\'hui.',
    'Encore de l\'eau… Les toits vont finir par céder.',
    'Un temps à garder la cape serrée et la porte close.',
  ],
  storm: [
    'Le ciel gronde comme une bête blessée.',
    'Sale grain dehors : personne de sensé ne traîne sur la lande.',
    'La bourrasque arrache tout ce qui n\'est pas cloué.',
    'Quand le ciel noircit ainsi, mieux vaut rester près d\'un âtre.',
  ],
  fog: [
    'Dans cette purée de brume, on ne voit pas à dix pas.',
    'Le brouillard étouffe jusqu\'au bruit des pas.',
    'Méfie-toi par ce temps : la brume cache autant les loups que les brigands.',
    'On dirait que les marais ont avalé le bourg entier.',
  ],
  wind: [
    'Le vent coupe le visage comme une lame froide.',
    'Sacrée rafale ! Les bannières claquent depuis l\'aube.',
    'Le vent porte les bruits de loin aujourd\'hui.',
  ],
  clear: [
    'Le ciel est clair pour une fois, profitons-en.',
    'Une éclaircie pareille, ça ne dure jamais bien longtemps ici.',
    'L\'air est sec et vif ; bonne journée pour la route.',
  ],
};

const TIME_FR = {
  dawn: ['Tu es matinal.', 'L\'aube se lève à peine.', 'La rosée n\'est même pas sèche.', 'Les premiers feux fument déjà.'],
  day: ['Bonne journée à toi.', 'Le bourg tourne à plein régime.', 'Tu cherches quelqu\'un ?', 'Qu\'est-ce qui t\'amène par ici ?'],
  eve: ['Le jour décline déjà.', 'Le soir tombe vite en cette saison.', 'Les ombres s\'allongent sur les murs.', 'On range les outils avant la nuit.'],
  night: ['Que fais-tu dehors à cette heure ?', 'La nuit n\'est pas sûre hors des murs.', 'Parle bas, le bourg dort.', 'Tardive visite… tu ne dors donc jamais ?'],
};

const ROLE_FR = {
  guard: [
    'Garde tes mains en vue et tout ira bien.',
    'Les rondes sont longues, mais le guet ne faiblit pas.',
    'Si tu vois quelque chose de louche sur la route, préviens le poste.',
    'La lame reste au fourreau ici, c\'est clair ?',
  ],
  smith: [
    'Le fer n\'attend pas quand la braise est blanche.',
    'Une bonne lame se juge à son équilibre, pas à son éclat.',
    'J\'ai les mains noires de suie et la gorge sèche.',
    'Si ton acier s\'émousse, tu sais où me trouver.',
  ],
  merchant: [
    'Les affaires vont et viennent, mais le cuivre reste roi.',
    'J\'ai rentré quelques bricoles si ta bourse est prête.',
    'Les routes sont rudes pour les convois ces temps-ci.',
    'Un bon marché, c\'est quand chacun repart en croyant y gagner.',
  ],
  farmer: [
    'La terre donne ce qu\'on lui arrache à la sueur.',
    'Entre les corbeaux et la météo, une récolte ne tient à rien.',
    'Mes bottes pèsent dix livres de boue.',
    'Si la pluie tient, le grain lèvera mieux cette saison.',
  ],
  hunter: [
    'Les pistes sont fraîches en lisière ce matin.',
    'Le gibier se fait méfiant quand les meutes rôdent.',
    'Un bon pisteur lit la mousse avant de regarder l\'horizon.',
    'Fais attention dans les fourrés : tout ce qui bouge ne fuit pas.',
  ],
  priest: [
    'Que la veille garde ton pas sur ces terres sombres.',
    'Les âmes sont lourdes dans le bourg ces jours-ci.',
    'Une prière ne guérit pas le fer, mais elle apaise le cœur.',
    'Le sanctuaire reste ouvert à ceux qui cherchent le calme.',
  ],
  beggar: [
    'Un sou ou un quignon, voyageur, la faim ne dort jamais.',
    'Les gens pressés ne regardent jamais en bas.',
    'On voit passer bien des secrets quand on reste assis au coin d\'un mur.',
    'Les nuits sont longues sans toit ni braise.',
  ],
  bandit: [
    'Approche encore et tu verras de quel bois je me chauffe.',
    'La route appartient à ceux qui osent la prendre.',
    'T\'as l\'air d\'avoir quelque chose qui tinte dans ta bourse.',
    'Ne me regarde pas comme ça si tu tiens à tes dents.',
  ],
  child: [
    'T\'as vu des monstres dehors ?',
    'Tu viens de loin ? T\'as une vraie épée ?',
    'Faut pas que je traîne trop loin de la maison.',
    'Dis, tu sais chasser les loups ?',
  ],
  scholar: [
    'Les chroniques anciennes disent que ces terres ont connu pire.',
    'Peu de gens prennent le temps d\'observer avant d\'agir.',
    'Chaque ruine raconte un oubli des hommes.',
  ],
  wanderer: [
    'La route use les semelles, mais elle ouvre les yeux.',
    'Je ne fais que passer, comme le vent sur la lande.',
    'On finit toujours par croiser les mêmes visages sur ces chemins.',
  ],
};

const MOOD_FR = {
  tired: ['Je tombe de fatigue…', 'J\'ai hâte de retrouver mon lit ce soir.', 'Mes paupières pèsent du plomb.'],
  hungry: ['Mon ventre crie famine.', 'Je ne dirais pas non à un morceau de pain.', 'Difficile de travailler le ventre creux.'],
  cold: ['Je suis gelé jusqu\'aux os.', 'Un bon feu ne serait pas de refus.', 'Mes doigts sont gourds de froid.'],
  warm: ['Content de te revoir !', 'Toujours un plaisir de croiser ta route.', 'Tu es le bienvenu ici, l\'ami.'],
  hostile: ['Qu\'est-ce que tu me veux encore ?', 'Abrège, je n\'ai pas de temps à perdre avec toi.', 'Passe ton chemin.'],
};

const CHAT_FR = [
  'On raconte que les bêtes s\'enhardissent dès que la nuit tombe.',
  'Les anciens disent que l\'eau qui stagne dans les creux nourrit les meilleures herbes.',
  'Si tu manques de souffle sur la route, un vrai lit vaut mieux que dix feux de camp.',
  'Les patrons du bourg surveillent les rendements de près ces derniers jours.',
  'Garde l\'œil ouvert hors des murs : un caillou bien lancé détourne parfois un prédateur.',
  'La farine et le fer ne manquent jamais de preneurs au marché.',
];

function mem(s) {
  const w = s.wt || (s.wt = {});
  return w.tv || (w.tv = { r: new Map(), seq: 0 });
}

export function pickFresh(s, idx, topic, pool, salt = 0) {
  if (!pool || !pool.length) return '';
  const m = mem(s), key = idx + ':' + topic;
  let hist = m.r.get(key);
  if (!hist) { hist = []; m.r.set(key, hist); }
  const h = hash2D(idx * 31 + (m.seq++), (s.day | 0) * 97 + ((s.minute | 0) >> 4), (s.seed | 0) ^ (salt * 2654435761)) >>> 0;
  let pick = h % pool.length;
  if (pool.length > 1) {
    for (let k = 0; k < pool.length; k++) {
      const c = (pick + k) % pool.length;
      if (!hist.includes(c)) { pick = c; break; }
    }
  }
  hist.push(pick);
  if (hist.length > Math.min(3, Math.max(1, pool.length - 1))) hist.shift();
  return pool[pick];
}

export function timeSlot(minute) {
  const h = ((minute | 0) / 60) % 24;
  return h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 18 ? 'day' : h >= 18 && h < 21 ? 'eve' : 'night';
}

export function weatherSlot(s, x = 0, y = 0) {
  const w = s.weather | 0;
  if (w === 3) return 'storm';
  if (w === 2) return 'rain';
  if (w === 4) return 'fog';
  const wn = windVec(s, x, y);
  if (wn && wn.spd > 4.5) return 'wind';
  return 'clear';
}

export function contextGreet(s, idx, base = '') {
  const n = getNpc(s, idx, N);
  if (n.bitFlags & FL.ASLEEP) return base;
  const e = (s.ext && s.ext[idx]) || {}, r = npcRole(n, e), op = e.op | 0;
  const slot = timeSlot(s.minute), wth = weatherSlot(s, n.gridX, n.gridY);
  const f = personOf(s, idx).sex;
  let mood = '';
  if (op <= -25) mood = pickFresh(s, idx, 'mood_h', MOOD_FR.hostile, 11);
  else if (n.fatigue > 155) mood = pickFresh(s, idx, 'mood_t', MOOD_FR.tired, 12);
  else if (n.hunger > 155) mood = pickFresh(s, idx, 'mood_f', MOOD_FR.hungry, 13);
  else if (n.cold > 140) mood = pickFresh(s, idx, 'mood_c', MOOD_FR.cold, 14);
  else if (op >= 40) mood = pickFresh(s, idx, 'mood_w', MOOD_FR.warm, 15).replace('l\'ami', f ? 'l\'amie' : 'l\'ami');

  const flavorPool = [];
  if (mood) flavorPool.push(mood);
  flavorPool.push(pickFresh(s, idx, 'role', ROLE_FR[r] || ROLE_FR.wanderer, 21));
  if (wth !== 'clear') flavorPool.push(pickFresh(s, idx, 'wth', WTH_FR[wth], 31));
  flavorPool.push(pickFresh(s, idx, 'time', TIME_FR[slot], 41));

  const add = pickFresh(s, idx, 'greet_add', flavorPool, 53);
  if (!base) return add;
  if (base.length > 95 || !add || base.includes(add)) return base;
  return base + ' ' + add;
}

export function chatLine(s, idx) {
  const n = getNpc(s, idx, N), e = (s.ext && s.ext[idx]) || {}, r = npcRole(n, e);
  const slot = timeSlot(s.minute), wth = weatherSlot(s, n.gridX, n.gridY);
  const pool = [
    ...(ROLE_FR[r] || ROLE_FR.wanderer),
    ...(WTH_FR[wth] || WTH_FR.clear),
    ...(TIME_FR[slot] || TIME_FR.day),
    ...CHAT_FR,
  ];
  return pickFresh(s, idx, 'chat', pool, 71);
}

export function ambientBark(s, idx) {
  const n = getNpc(s, idx, N);
  if (n.bitFlags & FL.ASLEEP) return 'Zzz…';
  return contextGreet(s, idx, '');
}
