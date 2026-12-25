// www/src/interact_social.js — Sujets de société dans les conversations (pur, 0 DOM/Three/aléa) : répondre de ses actes devant un garde,
// faire sa cour jour après jour, demander la main, parler de la maison avec son conjoint, racheter l'affaire d'un artisan, embaucher un
// habitant pour son domaine, rançonner. L'accueil, les prix et ce qu'un marchand accepte de reprendre dépendent de la renommée LOCALE
// (repute.js) : il n'y a plus de jauge universelle derrière les dialogues. Branché sur interact_npc.js (npcChoices / npcChoose).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { courtNpc } from './family.js';
import { enterCombat } from './combat.js';
import { provoke } from './relations.js';
import { soc, commit, standing, reputeOf, placeName } from './repute.js';
import { duesOf, arrestMenu, arrestChoose } from './justice.js';
import { proposeTo, homeOf, homeChoices, homeChoose, homeGreet, isHome, parishOf, HOME } from './household.js';
import { bizOf, buyBusiness, myDomains, employ, dismiss, wageOf, fiefView } from './fief.js';
import { embargo } from './ashes.js';
import { intrudeChoices, intrudeChoose } from './intrude.js'; import { lendKey, KEYS } from './keys.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, E0 = Object.freeze({});
const PRICE = { honored: 1.1, liked: 1.2, '': 1.3, disliked: 1.45, hated: 1.7, feared: 1 }; // redouté : personne n'ose le voler sur le prix
const ART = { forge: 'la forge', tavern: 'la taverne', mill: 'le moulin', farm: 'la ferme' };
const cls = (n, e) => ((e.cls ?? n.primaryDisc) & 7);
const townSt = (s, e) => (e.town !== undefined ? standing(s, e.town) : '');
const mine = (s, n) => !!(n.bitFlags & FL.EMPLOYEE) && (s.domains[n.domainId - 1] || E0).owner === s.playerIdx;

const where = (n) => { const r = parishOf(n.gridX, n.gridY); return r ? `du temple ${placeName.of(r.town)}` : 'de la paroisse'; };

// Domaine du héros où l'habitant i pourrait venir travailler : le plus proche de chez lui qui a encore de la place.
function jobFor(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || E0, h = e.home || [n.gridX, n.gridY]; let best = null, bd = 1e9;
  for (const d of myDomains(s)) { if (d.employees.length >= MATH_CAPS.DOMAIN_EMPLOYEES) continue; const q = Math.hypot(d.x - h[0], d.y - h[1]); if (q < bd) { bd = q; best = d; } }
  return best;
}

// Sujets de société pour l'habitant i. { only, list } : only = ces choix remplacent tous les autres (interpellation, foyer).
export function socialChoices(s, i, mode = 'root') {
  const out = [];
  if (s.arrest && s.arrest.by === i) return { only: true, list: arrestMenu(s).map((c) => ({ k: 'a_' + c.k, label: c.label, off: c.off })) };
  if (mode === 'home') return { only: true, list: homeChoices(s) };
  const xi = intrudeChoices(s, i); if (xi) return { only: true, list: xi }; // trouvé chez lui : il attend une explication (intrude.js)
  const n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P), e = s.ext[i] || E0;
  if (mode !== 'root' || (n.ageLife & 7) < 3) return { only: false, list: out };
  const H = homeOf(s), aff = (e.affection || E0)[s.playerIdx] | 0, single = !((n.bitFlags | p.bitFlags) & FL.MARRIED);
  if (cls(n, e) === 0 && n.faction === 1 && e.town !== undefined) { const d = duesOf(s, e.town); if (d && d.lvl) out.push({ k: 's_law', label: 'Je viens répondre de mes actes.' }); }
  if (H && H.sp === i) out.push({ k: 's_home', label: 'La maison' });
  else if (e.fiance === s.playerIdx) out.push({ k: 's_wed', label: 'Notre noce' });
  else if (single && n.faction === 1 && !e.follow) {
    if (aff >= 10) out.push({ k: 's_court', label: `Rester un moment avec ${e.sex ? 'elle' : 'lui'}`, off: e.cd === s.day });
    if (aff >= HOME.love && e.job !== 'merc') out.push({ k: 'marry', label: 'Veux-tu m\'épouser ?' });
  }
  if (Math.max(aff, e.op | 0) >= KEYS.trust && e.house && !(H && H.sp === i)) out.push({ k: 's_key', label: 'Me confierais-tu une clé de chez toi ?' }); // habilité à entrer (keys.js)
  const b = bizOf(s, i);
  if (b) out.push({ k: 's_buy', label: b.price ? `Racheter ${ART[b.kind]} (${b.price} c)` : `Racheter ${ART[b.kind]}`, off: b.price > 0 && p.copper < b.price });
  if (mine(s, n)) out.push({ k: 's_report', label: 'Où en est l\'ouvrage ?' }, { k: 's_fire', label: 'Je n\'ai plus besoin de toi.' });
  else if (n.bitFlags & FL.CIVIL && cls(n, e) !== 0 && !e.follow && !e.sold && e.job !== 'merc') { const d = jobFor(s, i); if (d) out.push({ k: 's_job', label: `Viens travailler à ${d.name} (${wageOf(n)} c par jour)` }); }
  if (n.faction === 1 && !e.follow && !(H && H.sp === i)) out.push({ k: 's_fight', label: 'Dégainer' }); // morale sans filtre : on peut s'en prendre à n'importe quel adulte, et en répondre
  return { only: false, list: out };
}

// Exécute un sujet de société ; null si la clé n'en est pas un (interact_npc poursuit).
export function socialChoose(s, i, k) {
  const n = getNpc(s, i, N), e = s.ext[i] || E0;
  if (k.startsWith('a_')) return arrestChoose(s, k.slice(2));
  if (k.startsWith('h_')) return homeChoose(s, k);
  if (k.startsWith('x_')) return intrudeChoose(s, i, k);
  if (k === 's_key') return { text: lendKey(s, i).text };
  if (k === 'trade' && townSt(s, e) === 'hated') return { text: 'Je ne vends rien à ceux de ton espèce. Dehors.' };
  if (k === 's_law') {
    const d = duesOf(s, e.town); if (!d) return { text: 'Tu ne dois rien ici. Circule.' };
    s.arrest = { by: i, tn: e.town, lvl: d.lvl, fine: d.fine, t: s.tick };
    return { text: d.lvl >= 3 ? 'Tu oses te présenter ? Ta tête est mise à prix. Rends-toi.' : d.lvl === 2 ? 'Tiens, le voleur. Tu vas rendre ce que tu as pris.' : 'On ne veut pas de tapage ici. Alors ?' };
  }
  if (k === 's_home') return { text: isHome(s) ? 'Dis-moi.' : 'Ici, devant tout le monde ? Bon. Dis-moi.', mode: 'home' };
  if (k === 's_wed') return { text: (e.wed | 0) > s.day ? `Demain, devant l'autel ${where(n)}. Ne me fais pas attendre.` : `C'est le jour ! Va jusqu'à l'autel ${where(n)}, entre huit heures et la brune : j'y serai.` };
  if (k === 's_court') {
    const r = courtNpc(s, s.playerIdx, i); if (!r.ok) return { text: 'Pas maintenant.' };
    return { text: r.gain <= 0 ? 'On s\'est déjà tout dit aujourd\'hui. À demain ?' : r.affection >= HOME.love ? 'Le temps file quand tu es là. Reviens vite.' : r.affection >= 30 ? 'Tu reviens souvent, ces temps-ci… Ça me plaît.' : 'C\'est gentil de t\'arrêter.' };
  }
  if (k === 'marry') {
    const r = proposeTo(s, s.playerIdx, i);
    return { text: r.ok ? `Oui ! Mille fois oui. Demain, devant l'autel ${where(n)} : je préviens les miens.` : r.reason === 'shame' ? 'Pas tant que les miens te regardent comme ça. Répare d\'abord ce que tu as fait.'
      : r.reason === 'promised' ? 'Tu as donné ta parole à quelqu\'un d\'autre.' : 'Pas encore… apprends à me connaître.' };
  }
  if (k === 's_fight') { provoke(s, i, true); enterCombat(s, s.playerIdx); return { text: cls(n, e) === 0 ? 'Aux armes !' : 'À l\'aide ! À l\'assassin !', close: true, combat: true }; }
  if (k === 's_buy') { const r = buyBusiness(s, s.playerIdx, i); return { text: r.text, close: r.ok }; }
  if (k === 's_job') { const d = jobFor(s, i); return { text: d ? employ(s, d, i).text : 'Tu n\'as plus de place pour moi.' }; }
  if (k === 's_fire') { const d = s.domains[n.domainId - 1]; return { text: d ? dismiss(s, d, i).text : '', close: true }; }
  if (k === 's_report') { const d = s.domains[n.domainId - 1], v = d && fiefView(s, d); return { text: v ? `${v.lines[0]}. Trésor : ${v.treasury} c.` : '' }; }
  return null;
}

// Accueil selon ce que le lieu pense du héros ('' = réplique ordinaire). Le conjoint accueille selon son humeur (household.js).
socialChoose.greet = (s, i) => {
  const n = getNpc(s, i, N), e = s.ext[i] || E0, H = homeOf(s);
  if (s.arrest && s.arrest.by === i) return arrestMenu.text(s);
  const xg = intrudeChoices.greet(s, i); if (xg) return xg;
  if (H && H.sp === i) return homeGreet(s);
  if (e.fiance === s.playerIdx) return (e.wed | 0) > s.day ? 'Demain… J\'ai du mal à y croire.' : 'Tout est prêt. Allons à l\'autel.';
  if ((n.ageLife & 7) < 3) return '';
  if (mine(s, n)) return 'Maître. L\'ouvrage avance.';
  const st = townSt(s, e);
  return st === 'feared' && (e.op | 0) < 30 ? 'Je… je ne veux pas d\'ennuis. Prends ce que tu veux.' : st === 'hated' ? 'Toi. Tu as du cran de te montrer ici.' : st === 'honored' ? 'C\'est un honneur. Tout le bourg te doit beaucoup.' : '';
};
// Coefficient du prix d'achat chez l'habitant i : accueil de son bourg, et ce que la guilde des marchands pense du héros.
socialChoose.price = (s, i) => (PRICE[townSt(s, s.ext[i] || E0)] ?? 1.3) - Math.max(-0.1, Math.min(0.1, reputeOf(s, 'm').e / 400));
// Les navires ne viennent plus (ashes.js) : les étals des marchands ne sont plus réapprovisionnés.
socialChoose.dry = (s, role) => role === 'merchant' && embargo(s);
// Butin volé dans ce bourg : le marchand le reconnaît, refuse, et la garde voudra fouiller le héros. '' si l'objet est vendable ici.
socialChoose.hot = (s, i, key) => {
  const S = soc(s), h = S.hot[key], e = s.ext[i] || E0; if (!h || e.town === undefined || h[1] !== e.town) return '';
  const L = S.law[e.town] || (S.law[e.town] = [0, 0, s.day, 0]); L[0] = Math.max(L[0], 1); L[2] = s.day; L[4] = 1;
  return 'Je connais cet objet. Il n\'est pas à toi… Remporte ça avant que j\'appelle la garde.';
};
// Rançonner l'habitant i (take cuivres pris) : il a tout vu, et le dira.
socialChoose.rob = (s, i, take) => { const p = getNpc(s, s.playerIdx, P); return commit(s, 'extort', p.gridX, p.gridY, { victim: i, wit: [i], value: take }); };
