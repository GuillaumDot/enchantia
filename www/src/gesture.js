// www/src/gesture.js — Quel geste pour quelle situation (pur : 0 Three, 0 DOM, 0 aléa). Le monde dit ce qu'un être fait (routine de
// npc_routine, humeur de life_anim, option choisie par le joueur, coup reçu en combat) ; ce fichier dit quel clip de la bibliothèque
// (anim_lib.js) le montre : le métier par tranches de 20 min, le repas assis, la veillée, le salut selon le rôle et l'opinion, les
// petits gestes d'attente selon l'heure, la force d'un coup et la zone touchée, le geste du héros pour chaque interaction.
import { actMore } from './gest_more.js';
import { waitBeat } from './duo.js';
import { workOf, fitList } from './gest_trade.js'; // les gestes du métier réel, chacun dans son ordre
import { calmWork, HCALM } from './hands_calm.js'; // bras le long du corps quand le geste n'a pas de raison visible

// Gestes de métier qui alternent toutes les 20 min de jeu (deux voisins ne font pas le même au même moment) ; des boucles seulement
export const JOBS = { farmer: ['hoe', 'harvest', 'sow', 'dig'], smith: ['forge_strike', 'sharpen', 'forge_hammer', 'tend_fire'], hunter: ['sharpen', 'crouch', 'hands_hips'],
  merchant: ['talk', 'arms_crossed', 'hands_hips', 'read'], priest: ['pray', 'read', 'talk'], guard: ['guard', 'arms_crossed', 'guard', 'hands_hips'], scout: ['hands_hips', 'guard', 'think'],
  scholar: ['read', 'think', 'talk'], beggar: ['beg'], bandit: ['sharpen', 'arms_crossed'], cultist: ['pray', 'kneel'], warlord: ['arms_crossed', 'hands_hips'], wanderer: ['sit_warm', 'arms_crossed'],
  homemaker: ['sweep', 'knead', 'wash', 'stir'], innkeeper: ['wipe_mug', 'talk', 'carry', 'sweep'], host: ['wipe_mug', 'talk', 'sweep'], servant: ['sweep', 'carry', 'wipe_mug'],
  scribe: ['write_desk', 'read', 'write_desk'], clerk: ['write_desk', 'read', 'think'], copyist: ['write_desk', 'read'], chronicler: ['write_desk', 'think', 'read'] }; // les quatre derniers : fil Écrits
const KEEPER = /^(innkeeper|host|servant)$/, chest = (m) => (m < 6 ? 'rummage' : m < 9 ? 'count_coins' : m < 11 ? 'loot_chest' : 'idle_breath'); // au coffre, par tranches de 16 min : fouiller, regarder ce qu'on a en main, refermer, souffler
const CALM = /^(idle|idle_breath)?$/, SEATED = ['sit_warm', 'sit_ground', 'sit_drink', 'sit_eat'], PLAY = ['clap', 'dance', 'cheer', 'laugh'];

// L'exercice (drill.js, rôle dr : 1 meneur, 2 et 3 assaut et parade, 4 seul) selon la minute de jeu : salut toutes les demi-heures, l'un
// attaque pendant que l'autre pare (puis on change), le sergent crie les ordres, le solitaire fend l'air.
function drillClip(dr, minute) {
  const m = minute | 0; if (dr !== 1 && m % 30 === 0) return 'salute';
  if (dr === 1) return m % 6 === 0 ? 'call_out' : m % 6 === 3 ? 'point' : 'hands_behind';
  if (dr === 5) return 'guard_blade'; if (dr === 6) return 'idle'; // au mannequin, à la cible : en garde entre deux coups (train_fx.js joue les coups)
  if (dr !== 2 && dr !== 3) return 'drill';
  const k = m & 3, atk = (((m >> 3) & 1) === 0) === (dr === 2); if (k & 1) return 'guard_blade';
  return atk ? (k ? 'slash_rise' : 'lunge_thrust') : (k ? 'block_high' : 'parry_high');
}

// Clip d'arrêt d'un PNJ : « base » est ce que donnaient la routine et l'humeur (npc_life.activityClip, life_anim), on l'enrichit.
// a : activité (npc_routine) ; i : index ; minute : minute du jour ; mood : humeur (life_anim) ; trade : métier réel (livelihood.tradeOf).
// o (facultatif) : { job : il fait un vrai ouvrage, base est son geste (work_act.activeWork), th : sa place (work_fit.standAt), near : quelqu'un à portée de voix, beast : une bête }.
export function richClip(base, a, i, minute, mood, trade, o) {
  const slot = workOf.slot(i, minute), act = a && a.arrived ? a.act : '';
  if (base === 'wipe_mug' && act && a.use === 'bar' && !KEEPER.test(a.role || '')) base = 'lean_rail'; // le client s'accoude au comptoir, le tavernier essuie ses chopes
  if (mood === 'mourn') return base === 'crouch' ? (slot % 2 ? 'mourn' : 'pray') : base;
  if (mood === 'play') return act === 'play' ? PLAY[slot % PLAY.length] : base;
  if (mood === 'cold') return CALM.test(base || '') ? 'shiver' : base;
  if (mood === 'hurt') return CALM.test(base || '') ? 'hold_wound' : base;
  if (mood) return base; // peur, garde, alerte : life_anim a déjà choisi
  if (act && a.use === 'chest' && base === 'loot_chest') return chest(((minute | 0) + i * 5) % 16);
  if (act === 'work' && !(o && o.job) && a.verb && waitBeat.hold(a.verb)) return waitBeat.hold(a.verb); // une course, un but à lui : le geste de la chose, ou il attend debout ; pas son métier (duo.js)
  if (act === 'work') { if (o && o.job && base) return base; // verbe « stand » : il tient un étal, il compte, pèse, vante sa marchandise (stall_life.js)
    const w = a.verb === 'stand' ? workOf('merchant', 'merchant', i, slot, o) : trade !== undefined ? workOf(a.role, trade, i, slot, o) : null; if (w) return calmWork(w, o); const j = JOBS[a.role]; return j ? calmWork(workOf.from(o ? fitList(j, o.th) : j, slot, 1, o), o) : base; } // un geste sans raison visible : bras le long du corps (hands_calm.js)
  if (base === 'guard' && a && /^(watch|patrol)$/.test(a.act) && /^(guard|scout)$/.test(a.role || '')) return calmWork(workOf(a.role, a.role === 'scout' ? 'scout' : 'watch', i, slot), undefined, 'guard'); // de garde le jour : il change de pose, pas une boucle de 1,2 s
  if (act === 'drill') return drillClip(a.dr, minute);
  if (act === 'eat' && (a.use || base === 'sit_tavern')) return base === 'sit_tavern' ? (slot % 3 === 2 ? 'chair_drink' : 'chair_eat') : base; // sur un siège (pas en tailleur au travers), ou debout à l'âtre, au comptoir
  if ((act === 'drink' || act === 'social') && a.use === 'seat' && base === 'sit_tavern') return slot % (act === 'drink' ? 3 : 4) < (act === 'drink' ? 2 : 1) ? 'chair_drink' : base; // à la taverne, à la veillée : une chope de temps en temps
  if (act === 'eat') return slot % 3 === 2 ? 'sit_drink' : 'sit_eat';
  if (act === 'social' && base === 'sit_ground') return SEATED[slot % SEATED.length];
  if (act === 'social' && base === 'talk') return HCALM.idle; // debout à la veillée : les bras le long du corps, il parle quand il a une phrase (hands_free.talkHold)
  if (act === 'rest') return 'sit_ground';
  return base;
}

// Salut d'un PNJ au passage du héros. tone : 'warm', '', 'cold', 'fear' (npc_bonds.toneOf) ; busy : au travail, à table ; h : hachage (autre à
// chaque rencontre) ; o : { walk (il marche : rien qui prenne les jambes), last (son salut d'avant, jamais redit), high (le héros est noble :
// on s'incline), both (les deux mains prises : la tête seule) }. Tous durent une seconde au moins et se lisent de la caméra du jeu.
const NOPT = {}, HI = { hail: ['wave', 'raise_hand', 'wave', 'hand_heart'], day: ['wave', 'raise_hand', 'nod_slow', 'wave_low'], armed: ['salute', 'raise_hand', 'nod_slow'], calm: ['raise_hand', 'nod_slow', 'salute', 'raise_hand'], bow: ['bow', 'hand_heart', 'nod_slow'],
  shop: ['wave', 'beckon', 'hand_heart'], kid: ['wave', 'cheer', 'wave_big'], kidly: ['wave', 'wave_big'], work: ['raise_hand', 'wave_low', 'nod_slow'], some: ['raise_hand', 'nod_slow', 'wave_low'], head: ['nod_slow', 'nod_up'],
  vow: ['hand_heart', 'raise_hand', 'nod_slow'], go: ['wave_big', 'raise_hand', 'wave'], pass: ['raise_hand', 'wave_low', 'nod_slow', 'wave'] };
export function greetFor(role, tone, h, busy, o = NOPT) {
  if (tone === 'fear' || tone === 'cold' || /^(bandit|raider_bow|beggar)$/.test(role || '')) return null;
  const warm = tone === 'warm', arm = /^(guard|scout|warlord)$/.test(role);
  if (busy) return greetFor.pick(o.both ? HI.head : warm ? HI.work : HI.some, h, o.last);
  if (o.walk) return greetFor.pick(o.high ? HI.vow : warm ? HI.go : HI.pass, h, o.last);
  if (arm || o.high) return greetFor.pick(!arm ? HI.bow : warm || o.high ? HI.armed : HI.calm, h, o.last);
  return greetFor.pick(/^(priest|scholar|cultist)$/.test(role) ? HI.bow : role === 'merchant' ? (warm ? HI.shop : HI.some) : role === 'child' ? (warm ? HI.kid : HI.kidly) : warm ? HI.hail : HI.day, h, o.last);
}
greetFor.pick = (L, h, last) => { const x = Math.imul(h >>> 0, 2654435761) >>> 0, k = (x ^ (x >>> 15)) >>> 0; for (let j = 0; j < L.length; j++) if (L[(k + j) % L.length] !== last) return L[(k + j) % L.length]; return L[0]; }; // pas deux fois de suite le même
greetFor.list = HI;
// Celui qui n'aime pas ou qui craint : il fixe froidement ('stare') ou détourne la tête ('away') ; g : un geste de tête ou null.
greetFor.cold = (tone, h) => (tone === 'fear' ? { look: 'away', g: 'eyes_down' } : tone === 'cold' ? { look: greetFor.pick(['away', 'stare', 'away'], h), g: null } : null);

// Petit geste d'attente d'un PNJ debout sans rien à faire (ou null : il reste tranquille). hour : heure du jour ; ill : malade.
export function fidgetFor(hour, mood, role, h, ill) {
  if (mood && mood !== 'cold') return null;
  const k = h % 8;
  if (ill && k < 4) return 'cough';
  if (k === 7) return null;
  if (hour >= 21 || hour < 6) return k < 3 ? 'yawn' : k < 4 ? 'stretch' : 'look_around'; // la fatigue se voit : il bâille
  if (hour < 8) return k < 2 ? 'stretch' : k < 4 ? 'yawn' : 'look_around';
  if (mood === 'cold') return 'look_around';
  if ((role === 'guard' || role === 'scout') && hour >= 10 && hour < 16 && k < 2) return 'shade_eyes'; // le guetteur, au grand jour
  return k < 5 ? 'look_around' : null; // en plein jour, les mains restent le long du corps : il regarde autour de lui, ou rien (hands_calm.js)
}

// Force d'un coup reçu : 0 il encaisse sur place, 1 il recule d'un pas, 2 il est projeté (coup critique ou très lourd).
export function hitForce(dmg, maxHp, crit) { const k = dmg / Math.max(1, maxHp); return k >= 0.3 || (crit && k >= 0.12) ? 2 : crit || k >= 0.12 ? 1 : 0; }
const ZONES = [null, 'head', 'arm_l', 'arm_r', 'leg_l', 'leg_r'];
export function hitZone(part) { return ZONES[part | 0] || null; } // partie visée (combat.js) -> zone du geste de douleur

// Objet utilisé (événement « use ») : il se boit, il se mange, ou il se pose sur une plaie.
export function useGesture(key) {
  const k = String(key || '');
  if (/bandage|tourniquet|splint|salve|herb|poultice|ointment/.test(k)) return 'use';
  return /potion|elixir|ale|beer|wine|water|milk|tea|brew|draught|tonic|flask|mead/.test(k) ? 'drink' : 'eat';
}

// Geste du héros pour une interaction : [clip, hauteur de la main sur la cible en m (-1 : le clip suffit), durée de la tenue en s
// (0 : geste simple), distance d'arrêt devant la cible en m]. null : on garde le clip d'avant. tall : la cible est haute (cheval, cerf), ou sa hauteur en m.
export function actGesture(kind, o, sub, tall) {
  const more = actMore(kind, o, sub, tall); if (more) return more; // serrures, guet, charges, charrettes, écrits (gest_more.js)
  if (kind === 'beast') {
    const H = typeof tall === 'number' ? tall : tall ? 1.7 : 0.97, hi = H > 1.2; // la main va où est la bête : sa hauteur, mesurée sur son modèle (body_data.js)
    if (o === 'pet') return [hi ? 'pet_high' : 'pet', hi ? Math.min(1.25, H * 0.74) : Math.max(0.35, H * 0.72), 0, 0.95];
    if (o === 'feed') return ['feed_hand', hi ? Math.min(1.1, H * 0.65) : Math.max(0.3, H * 0.62), 0, 1];
    if (o === 'tame' || o === 'lure' || o === 'trick') return ['tame', -1, 0, 1.6];
    if (o === 'come') return ['beckon', -1, 0, 9]; if (o === 'stay') return ['point', -1, 0, 9];
    if (o === 'observe') return ['think', -1, 2.2, 9];
    return o === 'lait' ? ['milk', -1, 2.4, 0.9] : null;
  }
  if (o === 'chop') return ['chop', -1, 2.6, 1.05]; if (o === 'mine') return ['mine', -1, 2.5, 1.2];
  if (o === 'planche' || o === 'planches') return ['saw', -1, 2.7, 1.05];
  if (o === 'rummage' || kind === 'search') return ['rummage', -1, 2.2, 0.85]; // sac, tas, dépouille au sol (ground.js) : un genou à terre, tant que la fenêtre de fouille est ouverte
  if (o === 'gather' || o === 'search' || o === 'salvage' || o === 'deadwood') return ['gather', -1, 1.9, 0.8];
  if (o === 'fish') return ['fish_cast', -1, 4, 1.3]; if (o === 'drink') return ['scoop', -1, 0, 1.05]; if (o === 'wash') return ['wash', -1, 2.4, 1.05];
  if (o === 'lait') return ['milk', -1, 2.4, 0.9]; if (o === 'pour') return ['pour_grain', -1, 0, 1.05]; // vider les seaux dans la cruche ou l'auge (water_goals.js)
  if (/^cook/.test(o || '')) return ['stir', -1, 2.6, 1.05];
  if (o === 'take' || kind === 'pickup' || kind === 'drop') return ['pickup', 0.06, 0, 0.6];
  if (kind === 'butcher') return ['butcher', -1, 2.4, 0.8]; if (kind === 'harvest') return ['harvest', -1, 2.2, 0.8];
  if (kind === 'grave') return ['pray', -1, 3, 1.2];
  if (o === 'rest') return ['sit_warm', -1, 5, 1.5]; if (o === 'fire_feed' || o === 'fire_light') return ['tend_fire', -1, 2.4, 1.05]; // remettre du bois, rallumer (hearth.js)
  if (o === 'push') return ['push', -1, 0, 1.05]; if (o === 'mend') return ['build', -1, 2.6, 1.05];
  if (o === 'look') return ['look_around', -1, 0, 9]; if (o === 'deed') return ['read', -1, 2.5, 9];
  if (kind === 'board') return ['read_board', -1, 0.8, 0.95]; // panneau d'affichage : il va devant les planches et y reste tant qu'il lit (ui_board.js)
  if (kind === 'doc') return [o === 'read_map' || o === 'read_scroll' ? o : 'read', -1, 0.8, 9]; // lire un écrit : livre, rouleau ou carte (ui_read.js), tenu tant que la fenêtre est ouverte
  if (sub === 'altar') return ['pray', -1, 2.6, 1.2]; if (sub === 'bar') return ['drink', -1, 0, 9];
  return null;
}
