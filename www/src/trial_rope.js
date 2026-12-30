// www/src/trial_rope.js — La potence, à huit heures du matin (pur, 0 DOM/Three/aléa). On lit la sentence, le condamné dit ses derniers mots, un proche
// crie, puis plus personne ne parle. Rien n'est montré de plus que ce que montre le reste du jeu : un corps, une foule qui se tait. Tant que la trappe
// n'est pas tombée, tout peut changer : quelqu'un coupe la corde (trial_voice.js) et le condamné s'enfuit ; le seigneur gracie celui pour qui l'on
// a assez parlé. Personne pour officier : la garde s'en charge, sans discours.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { lordOf } from './laws.js';
import { hang } from './theft_law.js';
import { isWatch } from './law_npc.js';
import { remorseOf } from './soul.js';
import { traitsOf } from './hero_traits.js';
import { bondOf } from './npc_bonds.js';
import { personOf } from './npc_names.js';
import { placeName } from './repute.js';
import { SITES } from './settle_sites.js';
import { bookMoot, mootSpot, personIs } from './moot.js';
import { release, CRIMES, CRIME_FR } from './trial_end.js';

const FL = MATH_CAPS.FLAGS, N = {}, pick = (A, h) => A[(h >>> 0) % A.length], fem = (s, i, a, b) => (personOf(s, i).sex === 1 ? b : a);
export const ROPE = Object.freeze({ drop: 4, mercy: 18 }); // la parole où tout s'arrête ; ce qu'il faut avoir pesé pour le héros au procès et à l'échafaud pour arracher la grâce
const LAST = { hot: 'Allez tous au diable.', proud: 'Je n\'ai pas besoin de votre pitié.', bold: 'On se retrouvera. Gardez-moi une place.', grim: 'Fais ton travail, et vite.', sly: 'J\'avais encore un tour… Tant pis.', stoic: 'Je suis prêt.', gentle: 'Dites à ma mère que je n\'ai pas eu peur.', pious: 'Je m\'en vais en paix. Restez-y, vous.', wary: 'Je le savais. Je l\'ai toujours su.', jovial: 'Au moins, il fait beau.', greedy: 'Il y a de l\'or sous… Non. Vous chercherez.', dreamy: 'Regardez le ciel. On ne le regarde jamais assez.', curious: 'Je vais enfin savoir.', thrifty: 'Mes bottes sont pour mon frère.', hardy: 'Je n\'ai pas mal. Je n\'ai même pas froid.', loyal: 'Je n\'ai donné personne. Souvenez-vous-en.' };

// Qui officie : le seigneur s'il est là, sinon le premier garde du bourg.
function officer(s, tn) {
  const l = lordOf(s, tn); if (l.idx >= 0 && l.idx !== s.playerIdx) return l.idx;
  for (let i = 0; i < s.npcCount; i++) if ((s.ext[i] || {}).town === tn && i !== s.playerIdx && isWatch(s, i)) return i; return -1;
}
function open(s, it) {
  const i = personIs(s, it.a), J = officer(s, it.t); if (i < 0 || J < 0 || !(getNpc(s, i, N).bitFlags & FL.ALIVE)) return null;
  const nm = personOf(s, i), h = hash2D(it.i, i, s.seed ^ 0x80e) >>> 0; let kin = -1; for (let j = 0; j < s.npcCount && kin < 0; j++) { const x = s.ext[j]; if (j !== i && j !== s.playerIdx && x && x.town === it.t && bondOf(s, i, j) === 'kin' && (getNpc(s, j, N).ageLife & 7) >= 3 && getNpc(s, j, N).bitFlags & FL.ALIVE) kin = j; }
  return [{ i: J, say: `Par la loi ${placeName.of(it.t)}, ${nm.full || nm.first} a été ${fem(s, i, 'condamné', 'condamnée')} pour ${CRIME_FR[CRIMES[it.c]]}.`, k: 'say', tone: 'hush' },
    { i: J, to: i, say: 'Tu as quelque chose à dire ?' }, { i, say: remorseOf(s, i) > 0 ? 'Je demande pardon. À vous tous.' : LAST[traitsOf(s, i).temper.k] || 'Je n\'ai rien à dire.', k: 'last', run: (s2, t2) => (bookMoot.kind.rope.turn ? bookMoot.kind.rope.turn(s2, t2) : null) },
    kin >= 0 ? { i: kin, to: i, say: pick(['Non ! Pas ça !', 'Je suis là ! Regarde-moi, regarde-moi !', 'Vous n\'avez pas le droit !'], h), k: 'cry', tone: 'hush' } : { i: J, say: pick(['Bien.', 'Que ceux qui ne veulent pas voir baissent les yeux.'], h) },
    { i: J, say: 'Allez.', k: 'drop', tone: 'gasp', run: drop }, { i: J, say: '' }, { i: J, say: pick(['C\'est fini. Rentrez chez vous.', 'Qu\'on le descende. Et qu\'on l\'enterre décemment.', 'Je ne veux plus revoir ça. À vous d\'y veiller.'], h >>> 5).replace('le descende', fem(s, i, 'le', 'la') + ' descende') }];
}
function drop(s, it) {
  const i = personIs(s, it.a), J = officer(s, it.t); if (i < 0) return null;
  if ((it.h | 0) <= -ROPE.mercy) { if (i === s.playerIdx) it.hv = 'free'; else release(s, i, it); bookMoot.tell(s, it, 'pardon', { idx: i, by: J }); return { say: `Attendez. … Descendez-${fem(s, i, 'le', 'la')}. Une vie contre une parole : ne me le fais pas regretter.`, tone: 'cheer', k: 'pardon' }; }
  const e = s.ext[i], m = mootSpot(it), n = getNpc(s, i, N); for (const k of ['jl', 'go', 'rope']) delete e[k]; if (n.bitFlags & FL.PRISON && m) { const c = m.big ? m.at(-1, 0) : m.at(2, 0); setNpc(s, i, { gridX: c[0], gridY: c[1] }); } // loin du héros : le corps est sur la place, pas en cellule
  if (i === s.playerIdx && s.soc) s.soc.jail = null; hang(s, i, it.t); return null;
}
function miss(s, it) { const i = personIs(s, it.a); if (i >= 0 && getNpc(s, i, N).bitFlags & FL.ALIVE) drop(s, { ...it, h: 0 }); }
bookMoot.kind.rope = { open, miss, cast: (s, it) => ({ speaker: officer(s, it.t) }) };

// Il s'échappe : plus de peine, plus de bourg ; il rejoint les hors-la-loi le plus proche repaire (comme unrest.expose), et court.
export function escape(s, i, it) {
  s.ext[i].wtd = [it.c | 0, it.t, it.k === 'rope' ? 5 : Math.max(2, it.l | 0), s.day]; // recherché (law_hunt.js) ; 5 : déjà condamné à la corde, repris il y va tout droit
  const e = s.ext[i], n = getNpc(s, i, N), T = SITES.filter((q) => q.kind === 'bandit').sort((a, b) => Math.hypot(a.x - n.gridX, a.y - n.gridY) - Math.hypot(b.x - n.gridX, b.y - n.gridY))[0], den = T ? [Math.round(T.x) + 2, Math.round(T.y)] : e.work;
  for (const k of ['jl', 'go', 'rope', 'house', 'job', 'lead', 'grp']) delete e[k]; Object.assign(e, { den, work: den, home: den, hearth: den, wf: den }); if (T) e.site = T.key; delete e.town;
  setNpc(s, i, { faction: 2, bitFlags: (n.bitFlags & ~(FL.PRISON | FL.CIVIL | FL.ASLEEP)) | FL.HOSTILE }); if (s.rt) s.rt[i] = undefined; bookMoot.tr(s).G.delete(i); it.off = 1;
  if (it.k !== 'flee') bookMoot.tell(s, it, 'fled', { idx: i }); // parti la nuit, sans témoin : personne ne crie
}
