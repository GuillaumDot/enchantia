// www/src/talk_clock.js — Le temps compte en parlant (pur, 0 DOM/Three/aléa). Le monde tourne pendant un dialogue (1 min de jeu = 1 s) :
// chacun a le temps que lui laissent sa journée et ce qui le presse. Le ventre creux, un blessé, un malade à veiller, un service promis
// (mind.js) : quelques échanges. À l'ouvrage : le temps d'une pause ; au comptoir, à l'aumône, au temple : écouter fait partie du
// métier ; le soir, à la taverne : tout son temps. Son ouvrage, son quart, l'exercice, son lit, son repas approchent (emploi du temps de
// npc_routine) : il ne restera pas au-delà. Aux deux tiers il presse le héros, au bout il coupe, s'en va, et ne s'arrête plus pour lui un
// moment (npc_routine lit s._tc). Quelqu'un qui court à une affaire urgente ne s'arrête pas non plus pour un héros planté devant lui.
// État transitoire s._tc (jamais sauvegardé) : idx -> { t0, tl (pas), why, warned, open, go (pas jusqu'auquel il passe son chemin) }.
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { scheduleAct, stepNpcRoutines } from './npc_routine.js';

// Minutes de jeu (= secondes réelles) selon ce qui l'occupe ; tpm : pas par minute ; warn : part du temps où il presse ; gone : pas où il
// passe son chemin ; look : minutes regardées dans son emploi du temps ; floor : de quoi lire l'accueil et une réponse.
export const CLOCK = Object.freeze({ tpm: 10, warn: 0.6, gone: 300, look: 60, floor: 12,
  min: Object.freeze({ urgent: 15, quest: 25, plan: 35, sleep: 20, watch: 20, work: 45, job: 180, deal: 180, free: 240, child: 90, roam: 60 }) });
const URGENT = /^(eat|heal|nurse)$/, DUTY = /^(work|watch|patrol|drill|sleep|eat)$/, JOB = /^(merchant|beggar|priest|innkeeper)$/;
const TEMPER = { gentle: 2, jovial: 2, curious: 2, loyal: 1, pious: 1, dreamy: 1, stoic: 1, hot: -2, grim: -2, proud: -1, wary: -1, thrifty: -1 };
const ACT = { sleep: 'sleep', watch: 'watch', work: 'work', drill: 'work', patrol: 'work', social: 'free', eat: 'free', drink: 'free', shelter: 'free', play: 'child' };
export const LEAVE = Object.freeze({ eat: 'Je n\'en peux plus, je vais manger. À plus tard !', heal: 'Je dois me faire soigner. Laisse-moi passer.',
  nurse: 'On m\'attend au chevet d\'un malade. Je file.', quest: 'On compte sur moi, je ne peux pas traîner. Une autre fois !', plan: 'J\'ai à faire. Une autre fois.',
  work: 'L\'ouvrage ne se fait pas tout seul. J\'y retourne.', job: 'D\'autres attendent. Une autre fois.', sleep: 'Je tombe de sommeil. Bonne nuit.',
  watch: 'Je suis de garde, je ne peux pas rester là. Circule.', late_work: 'Déjà cette heure ? Je vais être en retard à l\'ouvrage !', late_watch: 'C\'est l\'heure de mon quart. Je file.',
  late_patrol: 'La ronde n\'attend pas. Je file.', late_drill: 'Le sergent nous attend dans la cour. Je file.', late_sleep: 'Il se fait tard, je rentre me coucher.',
  late_eat: 'C\'est l\'heure de manger, on m\'attend. À plus tard.', '': 'Bon, le temps file. Je dois y aller.' });
export const WARN = Object.freeze({ eat: 'Dépêche-toi, j\'ai le ventre creux.', heal: 'Dépêche-toi, je saigne.', nurse: 'Dépêche-toi, un malade m\'attend.',
  quest: 'Dépêche-toi, on compte sur moi.', late_work: 'Fais vite, l\'ouvrage commence bientôt.', late_watch: 'Fais vite, mon quart approche.',
  late_patrol: 'Fais vite, la ronde va partir.', late_drill: 'Fais vite, l\'exercice va commencer.', late_sleep: 'Fais vite, il se fait tard.', late_eat: 'Fais vite, la soupe refroidit.',
  '': 'Fais vite, le temps file.' });
const st = (s) => s._tc || (s._tc = new Map());

// Le temps qu'a l'habitant i pour parler : { min (minutes de jeu), why (clé de LEAVE / WARN) } ; min Infinity : il ne part pas.
export function talkBudget(s, i) {
  const n = getNpc(s, i, {}), e = s.ext[i] || {}, r = s.rt && s.rt[i], role = npcRole(n, e), m = s.mind && s.mind[i], op = e.op | 0;
  if (e.follow === s.playerIdx || (s.arrest && s.arrest.by === i)) return { min: Infinity, why: '' }; // compagnon ; le garde qui t'arrête
  const act = r ? r.act : '', kind = r ? r.kind : role === 'child' ? 'child' : 'civil';
  let why = ACT[act] || 'roam'; if (why === 'work' && JOB.test(role)) why = 'job';
  let min = CLOCK.min[why];
  if (m && URGENT.test(m.k)) { min = CLOCK.min.urgent; why = m.k; } else if (m) { const q = m.k === 'quest'; if (CLOCK.min[q ? 'quest' : 'plan'] < min) { min = CLOCK.min[q ? 'quest' : 'plan']; why = q ? 'quest' : 'plan'; } }
  min *= (1 + 0.15 * (TEMPER[traitsOf(s, i).temper.k] || 0)) * (op >= 60 ? 2 : op >= 30 ? 1.5 : op <= -20 ? 0.6 : 1); // son caractère, ce qu'il pense du héros
  if (!(m && URGENT.test(m.k))) { // ce qui l'attend bientôt dans sa journée
    const now = scheduleAct(kind, s.minute, i, s.seed | 0, s.weather | 0);
    for (let k = 5; k <= Math.min(CLOCK.look, min); k += 5) { const a = scheduleAct(kind, (s.minute + k) % 1440, i, s.seed | 0, s.weather | 0); if (a !== now && DUTY.test(a)) { if (k + 1 < min) { min = k + 1; why = 'late_' + a; } break; } }
  }
  if (why === 'roam' || why === 'free' || why === 'child') why = '';
  return { min: Math.max(CLOCK.floor, Math.round(min)), why };
}

// À l'ouverture du dialogue : null (il s'arrête pour parler), ou { text } s'il vient de te planter là et passe son chemin.
export function talkStart(s, i) {
  const S = st(s), P = S.get(i);
  if (P && P.go > s.tick) return { text: P.why && /^late_/.test(P.why) ? 'Pas maintenant, je suis déjà en retard !' : 'Pas maintenant, je suis pressé.' };
  const b = talkBudget(s, i);
  S.set(i, { t0: s.tick, tl: b.min * CLOCK.tpm, why: b.why, warned: 0, open: 1, go: 0 });
  return null;
}

// À chaque image du dialogue : null, { text } (il presse le héros, une fois), ou { text, close } (il coupe et s'en va).
export function talkClock(s, i) {
  const P = s._tc && s._tc.get(i); if (!P || !P.open || !Number.isFinite(P.tl)) return null;
  const el = s.tick - P.t0;
  if (el >= P.tl) {
    P.open = 0; P.go = s.tick + CLOCK.gone;
    if (s.events) s.events.push({ t: 'talk_left', idx: i, why: P.why, tick: s.tick });
    return { text: LEAVE[P.why] || LEAVE[''], close: true };
  }
  if (!P.warned && el >= P.tl * CLOCK.warn) { P.warned = 1; return { text: WARN[P.why] || WARN[''] }; }
  return null;
}

// On fait affaire : de quoi regarder et peser, même chez qui n'avait qu'un moment ; seul celui qui court à une urgence n'attend pas.
talkClock.deal = (s, i) => { const P = s._tc && s._tc.get(i); if (!P || !P.open || URGENT.test(P.why)) return; const tl = s.tick - P.t0 + CLOCK.min.deal * CLOCK.tpm; if (tl > P.tl) { P.tl = tl; P.warned = 0; } };

// Fin du dialogue côté héros (Au revoir, éloignement) : l'habitant reprend sa journée.
export function talkStop(s, i) { const P = s._tc && s._tc.get(i); if (P) P.open = 0; }

// Lu par npc_routine : l'habitant passe-t-il son chemin plutôt que de s'arrêter devant le héros ? (vient de le planter là, ou court à
// une affaire urgente sans lui parler)
export function passesBy(s, i) {
  const P = s._tc && s._tc.get(i);
  if (P && P.go > s.tick) return true;
  if (P && P.open) return false;
  const m = s.mind && s.mind[i]; return !!(m && (URGENT.test(m.k) || m.k === 'quest'));
}
stepNpcRoutines.pass = passesBy;
