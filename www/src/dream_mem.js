// www/src/dream_mem.js — Les souvenirs du rêve, plantés dans le vrai monde (pur, headless, aléa = sel du rêve). Un proche, un ennemi : de vrais
// habitants des bourgs voisins, qui savent qui il est (Livre des Liens, nemesis.js). Une faute : un vrai dossier, que la garde de là-bas garde
// ouvert (repute.js). Une cicatrice : une vraie marque (wounds.js). Aucun n'aide : le proche est aussi pauvre que lui et le croyait mort.
//   dreamMem(s)        une fois, règles branchées (start_scene.late) ; le héros en garde la trace : ext.past = [proche, ennemi, bourg de la faute, faute]
//   dreamMem.lines(s)  ce qui lui revient au réveil, une phrase par souvenir (hints.js les grave une à une)
//   dreamMem.greet(s, i)  la première fois qu'il retrouve l'un d'eux
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { marksOf, putMarks } from './wounds.js';
import { note, recOf } from './nemesis.js';
import { KINDS } from './nemesis_lines.js';
import { learn, KNOW } from './kin_know.js';
import { personOf } from './npc_names.js';
import { soc } from './repute.js';
import { surfX } from './under.js'; import { aP, deP } from './npc_story.js';

const FL = MATH_CAPS.FLAGS, N = {}, H = {}, E0 = {}, DIRS = ['au nord', 'au nord-est', 'à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest'];
// Genre du lien (KINDS de nemesis_lines.js), sexe voulu (-1 : les deux), sans arme de préférence (un ennemi juré armé traque : trop tôt), et comment il le nomme.
const KIN = [null, ['mother', 1, 0, 'ta mère'], ['father', 0, 0, 'ton père'], ['sister', 1, 0, 'ta sœur'], ['brother', 0, 0, 'ton frère'], ['mate', -1, 0, 'que tu connais depuis l\'enfance']];
const FOE = [null, ['owed', -1, 1, 'à qui tu dois de l\'argent'], ['rivalry', -1, 1, 'qui a juré de te voir à terre'], ['served', -1, 1, 'chez qui tu servais, avant de t\'enfuir']];
const FAULT = [null, ['theft', 2, 12, 'un vol'], ['brawl', 2, 8, 'une rixe'], ['theft', 1, 10, 'du bois pris au seigneur']]; // jamais 'poach' : la chasse est libre, laws.js efface ces dossiers ; acte au dossier (trial_me.js), gravité, amende (cuivres), en mots
const SCAR = [-1, 1, 2, 4, 0]; // zone de la marque (wounds.ZONE_FR) : visage, bras, jambe, flanc
const PLACES = SETTLEMENTS.filter((t) => t.r > 0 && t.locs.length); // la capitale et ses trois bourgs
const COURT = /^(king|consort|prince|dowager|mayor)$/, ELDER = 38; // un vagabond n'est ni fils de roi ni valet du maire ; un parent a l'âge de l'être
const isGuard = (s, i, n) => ((((s.ext[i] || E0).cls) ?? n.primaryDisc) & 7) === 0;

function pick(s, salt, w, towns, not, top) { // un habitant qui convient, dans le premier de ces bourgs qui en a un
  const elder = w[0] === 'mother' || w[0] === 'father'; for (const lax of [0, 1, 2]) for (const T of towns) {
    const L = []; for (let i = 0; i < top; i++) {
      const e = s.ext[i] || E0; if (e.town !== T.id || i === s.playerIdx || i === not) continue; const n = getNpc(s, i, N);
      if (!(n.bitFlags & FL.ALIVE) || !(n.bitFlags & FL.CIVIL) || n.bitFlags & (FL.BEAST | FL.PRISON | FL.HOSTILE) || isGuard(s, i, n) || e.job === 'beggar' || COURT.test(e.job || '') || (n.ageLife & 7) < 3) continue; if (lax < 2 && elder && !((e.age | 0) >= ELDER)) continue;
      if ((w[1] >= 0 && personOf(s, i).sex !== w[1]) || (!lax && w[2] && ((e.gear || E0).weapon || 'fists') !== 'fists')) continue; L.push(i);
    }
    if (L.length) return L[(hash2D(salt, L.length, 0x9e3) >>> 0) % L.length];
  }
  return -1;
}

export function dreamMem(s, top = s.npcCount) { // top : au-delà, les gens que la scène vient de poser autour de lui
  const sc = s.start, f = sc && sc.fate, me = s.playerIdx, e = me >= 0 && s.ext[me]; if (!f || !e || !s.w || e.past) return null;
  const near = PLACES.slice().sort((a, b) => Math.hypot(a.x - sc.x, a.y - sc.y) - Math.hypot(b.x - sc.x, b.y - sc.y)), away = near.filter((t) => t.id !== sc.town), towns = away.length ? away : near;
  const bind = (w, salt, L, not, lv) => { const i = w ? pick(s, salt, w, L, not, top) : -1; if (i >= 0) { const h = getNpc(s, i, N); note(s, i, w[0], h.gridX, h.gridY); learn(s, i, lv); } return i; };
  const kin = bind(KIN[f.kin], f.salt, towns, -1, KNOW.life), foe = bind(FOE[f.foe], f.salt ^ 0x51, towns.slice(1).concat(towns.slice(0, 1)), kin, KNOW.name);
  if (kin >= 0 && f.kin < 3) e.parents = [kin]; else if (kin >= 0 && f.kin < 5) s.ext[kin].sib = me; // memo.kinOf, bondOf : le sang se sait. Pas ext.kin : ce serait son parent, qui paie ses repas (needs.payer)
  let tn = -1; const F = FAULT[f.fault]; if (F && sc.kind !== 'jail') { tn = foe >= 0 ? s.ext[foe].town : towns[(hash2D(f.salt, 3, 0x77) >>> 0) % towns.length].id; const S = soc(s), L = S.law[tn] || (S.law[tn] = [0, 0, s.day, 0]); L[0] = Math.max(L[0], F[1]); L[1] += F[2]; L[2] = s.day; (S.wy || (S.wy = {}))[tn] = F[0]; }
  const z = SCAR[f.scar] ?? -1; if (z >= 0) { const m = marksOf(e, {}); m.scar[z === 2 || z === 4 ? z + (f.salt & 1) : z] = 1; putMarks(e, m); }
  e.past = [kin, foe, tn, F ? f.fault : 0]; return e.past;
}
const townOf = (id) => SETTLEMENTS.find((t) => t.id === id);
const way = (s, T) => { const h = getNpc(s, s.playerIdx, H), x = surfX(h.gridX), b = Math.atan2(T.x - x, -(T.y - h.gridY)); return DIRS[((Math.round(b / (Math.PI / 4)) % 8) + 8) % 8]; };
const word = (s, i, T) => { const r = recOf(s, i), k = r && (KINDS[r[3]] || KINDS[0]).k, w = T.find((q) => q && q[0] === k); return w ? w[3] : ''; };
dreamMem.lines = (s) => {
  const p = (s.ext[s.playerIdx] || E0).past, out = []; if (!p) return out; const who = (i) => personOf(s, i).first, alive = (i) => i >= 0 && !!(getNpc(s, i, N).bitFlags & FL.ALIVE);
  if (alive(p[0]) && word(s, p[0], KIN)) { const T = townOf(s.ext[p[0]].town); out.push(`Un visage te revient : ${who(p[0])}, ${word(s, p[0], KIN)}. ${T.name}, ${way(s, T)}.`); }
  if (alive(p[1]) && word(s, p[1], FOE)) { const T = townOf(s.ext[p[1]].town); out.push(`${out.length ? 'Un autre aussi' : 'Un visage te revient'} : ${who(p[1])}, ${word(s, p[1], FOE)}. ${aP(T.id).replace(/^./, (c) => c.toUpperCase())}, on ne t'aime pas.`); }
  if (p[2] >= 0 && FAULT[p[3]]) out.push(`${out.length ? 'Et une faute' : 'Une faute te revient'} : ${FAULT[p[3]][3]}. La garde ${deP(p[2])} n'a pas oublié.`);
  return out;
};
const HELLO = { // la première parole de celui qui le croyait perdu
  mother: ['C\'est toi ? On m\'avait dit… Approche, que je te voie.', 'Tu es si maigre. Je n\'ai rien à te donner. Mais tu es là.'], father: ['Tiens. Te voilà. En vie.', 'Ta mère a porté le deuil. Moi, j\'attendais.'],
  sister: ['Toi ! On te croyait au fond d\'un fossé !', 'Tu pourrais prévenir, avant de mourir.'], brother: ['Par la flamme, c\'est bien toi ! Tu as une tête à faire peur.', 'J\'avais déjà dit adieu à ta part de soupe.'],
  mate: ['Je te reconnaîtrais entre mille. Où étais-tu ?', 'On grimpait au même arbre, tu te rappelles ?'],
  owed: ['Tiens, tiens. Ma bourse se souvient de toi.', 'Tu dors dehors et tu me dois encore de l\'argent.'], rivalry: ['Toujours debout ? Pour combien de temps ?', 'Regarde-toi. Je n\'ai même plus besoin de te pousser.'], served: ['Tu oses revenir ? Tu as quitté mon service sans un mot.', 'Je nourrissais mieux mes chiens que toi. J\'avais raison.']
};
dreamMem.greet = (s, i) => { const r = recOf(s, i); if (!r || r[6] !== 1 || r[11] || (r[7] | 0) !== ((s.ext[s.playerIdx] || E0).generation | 0)) return ''; const L = HELLO[(KINDS[r[3]] || KINDS[0]).k]; if (!L) return ''; r[11] = 1; return L[(hash2D(i, r[3], s.seed) >>> 0) % L.length]; };
dreamMem.HELLO = HELLO;
