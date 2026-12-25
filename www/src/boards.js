// www/src/boards.js — Le panneau d'affichage de chaque bourg (pur, 0 DOM/Three/aléa). Rien n'y est cloué par hasard : les primes sont les
// besoins réels du bourg (world_quests.needsOf : bande ou meute qui menace, grenier vide, toit qui fuit ; jamais les missions secrètes) et la
// tête des spectres meurtriers (ghost_hunt.js) ; l'avis de recherche, le signalement que des témoins ont donné d'un méfait dont la nouvelle
// est arrivée ici (wanted.js), avec la dernière fois qu'on l'a vu ; les proclamations du roi qui sont parvenues jusqu'au bourg ; ce qu'on
// raconte d'étrange dans la région (morts, disparus, détroussés, revenants, crises) ; la dernière Gazette arrivée. Le texte se lit selon
// les lettres du lecteur (letters.garble) : un illettré voit le portrait et les sceaux, pas les mots. Lire le panneau, c'est apprendre ce
// qui y est écrit (le héros retient les nouvelles) ; une prime se prend sur place, et se rend au commanditaire.
import { SETTLEMENTS } from './settlement.js';
import { boards } from './board_spot.js';
import { soc, placeName } from './repute.js';
import { getNpc } from './state.js';
import { tidOf, newsAt, heroHears } from './tidings.js';
import { gazetteAt } from './gazette.js';
import { wantedAt, describe } from './wanted.js';
import { factLine, sayTiding, inPl, ago } from './tid_say.js';
import { needsOf, needOffer } from './world_quests.js';
import { spectreBounty } from './ghost_hunt.js';
import { acceptQuest, questOffer } from './quests.js';
import { literacy, garble } from './letters.js';
import { personOf } from './npc_names.js';
import { PRIO, aimAt } from './act_rank.js';

export const BOARD = Object.freeze({ near: 1.8, bounties: 4, wanted: 2, decrees: 2, tales: 4 });
const TALE = /^(crisis|death|missing|rob|body|ghost|fray|pact|ban|lgd|zone|zfact|verdict|merc)$/, SECRET = /^(plot|spy)$/;

// Ce qui est cloué au panneau du lieu `place` : { place, name, bounties, wanted, decrees, tales, gazette } (texte en clair).
// Le maire y cloue les avis à son passage (mayor.js, boardOf.posted : clés déjà clouées) ; all = tout ce qui pourrait l'être.
export function boardOf(s, place, all = false) {
  const T = SETTLEMENTS[place], out = { place, name: placeName(place), bounties: [], wanted: [], decrees: [], tales: [], gazette: null };
  if (!T || !(T.r > 0)) return out;
  const P = !all && boardOf.posted ? boardOf.posted(s, place) : null;
  if (P) { const B = boardOf(s, place, true), on = (k) => P.has(k); B.bounties = B.bounties.filter((x) => on('b:' + x.id)); B.wanted = B.wanted.filter((x) => on('w:' + x.id)); B.decrees = B.decrees.filter((x) => on('d:' + x.id)); B.tales = B.tales.filter((x) => on('t:' + x.id)); if (B.gazette && !on('g:' + B.gazette.no)) B.gazette = null; return B; }
  const mine = new Set((s.quests || []).filter((q) => !q.done && q.w).map((q) => q.w));
  const ND = needsOf(s, place), prime = (d) => d.id.startsWith('prime:');
  for (const d of [...ND.filter(prime), ...ND.filter((d) => !prime(d))]) { // la prime d'un bourg saigné en haut du panneau : elle passe avant les petits services (zone_bounty.js)
    if (SECRET.test(d.id.split(':')[0]) || out.bounties.length >= BOARD.bounties) continue;
    const g = getNpc(s, d.giver, {}), taken = !!(questOffer.taken && questOffer.taken(s, g.entityId));
    out.bounties.push({ id: d.id, giver: d.giver, ti: d.ti || 'Avis', say: d.say || '', rw: d.rw | 0, pay: d.pay === 'crown' ? 'la Couronne' : d.pay === 'town' ? 'la caisse du bourg' : personOf(s, d.giver).first,
      who: personOf(s, d.giver).first, taken, mine: mine.has(d.id) });
  }
  const sb = spectreBounty(s, T.x, T.y);
  if (sb) out.bounties.push({ id: 'spectre:' + sb.key, giver: -1, ti: 'Prime pour un spectre', rw: sb.rw, pay: 'la garde', who: 'la garde', taken: false, mine: (s.quests || []).some((q) => !q.done && q.key === sb.key),
    say: `Un mort meurtrier hante ${sb.place} : ${sb.vic} victime${sb.vic > 1 ? 's' : ''} déjà. La garde paie ${sb.rw} cuivres à qui le fera taire. S'adresser au poste de garde.` });
  if (!s.w || !s.w.nv) return out;
  const S = soc(s), L = tidOf(s).L;
  for (const { t, d } of wantedAt(s, place).slice(0, BOARD.wanted)) {
    const law = S.law[t.at] || [0, 0], seen = L.filter((v) => v.k === 'seen' && v.a[0] === t.i && v.kn[place] !== undefined).sort((a, b) => b.d - a.d)[0];
    out.wanted.push({ id: t.i, sg: t.sg, look: describe(t.sg), crime: factLine(s, t, place), prize: Math.max(10, law[1] | 0), at: t.at, since: d,
      seen: seen ? `Vu ${seen.at >= 0 ? inPl(seen.at) : 'sur les chemins'}, ${ago(s, seen.d)}.` : '' });
  }
  const N = newsAt(s, place, 1);
  for (const o of N) if (o.t.k === 'realm' && out.decrees.length < BOARD.decrees) { const l = factLine(s, o.t, place); if (l) out.decrees.push({ id: o.t.i, line: l, d: o.t.d }); }
  if (boardOf.extra) for (const d of boardOf.extra(s, place)) out.decrees.push(d); // avis du maire : octroi, portes fermées, pactes (amity_lines.js)
  if (boardOf.moots) for (const d of boardOf.moots(s, place)) out.decrees.unshift(d); // assemblées, procès et exécutions à venir (moot_news.js)
  for (const o of N) if (TALE.test(o.t.k) && out.tales.length < BOARD.tales) { const l = sayTiding(s, o.t, o.how, o.d, place); if (l) out.tales.push({ id: o.t.i, line: l, lv: o.t.lv, k: o.t.k }); }
  const g = gazetteAt(s, place); if (g) out.gazette = { no: g.no, d: g.d, items: g.items.map((t) => ({ id: t.i, line: factLine(s, t, place) })).filter((x) => x.line) };
  return out;
}

// Le panneau tel que le lit i (le héros par défaut) : mêmes champs, mots brouillés selon ses lettres ; lit = son niveau (0 à 4).
export function readBoard(s, place, i = s.playerIdx) {
  const B = boardOf(s, place), lit = i >= 0 ? literacy(s, i) : 4, sd = (place + 1) * 977, G = (l, k) => garble(l, lit, sd + k);
  B.lit = lit;
  B.bounties.forEach((b, k) => { b.ti = G(b.ti, k); b.say = G(b.say, k + 50); });
  B.wanted.forEach((w, k) => { w.look = G(w.look, k + 100); w.crime = G(w.crime, k + 110); w.seen = G(w.seen, k + 120); });
  B.decrees.forEach((d, k) => { d.line = G(d.line, k + 200); });
  B.tales.forEach((t, k) => { t.line = G(t.line, k + 300); });
  if (B.gazette) B.gazette.items.forEach((x, k) => { x.line = G(x.line, k + 400); });
  return B;
}
// Le héros a lu le panneau : il retient ce qu'il a pu lire (rien s'il ne déchiffre pas ses lettres). Rend le nombre de nouvelles apprises.
export function heroReads(s, place) {
  if (!s.w || !s.w.nv || s.playerIdx < 0 || literacy(s, s.playerIdx) < 1) return 0;
  const B = boardOf(s, place); let n = 0;
  for (const x of [...B.wanted, ...B.decrees, ...B.tales]) if (heroHears(s, x.id, 'letter', place)) n++;
  if (B.gazette) for (const x of B.gazette.items) if (heroHears(s, x.id, 'gazette', place)) n++;
  if (heroReads.more) heroReads.more(s, place, readBoard(s, place)); // les primes lues restent sur sa carte (zone_ken.js)
  return n;
}

// Prendre la prime `id` (besoin du bourg) : le commanditaire l'engage comme s'il la donnait lui-même. -> { ok, text, q }.
export function takeBounty(s, place, id) {
  const d = needsOf(s, place).find((x) => x.id === id);
  if (!d) return { ok: false, text: id.startsWith('spectre:') ? 'Pour cette prime-là, il faut voir la garde.' : 'L\'avis a été arraché : l\'affaire est réglée.' };
  if ((s.quests || []).some((q) => !q.done && q.w === id)) return { ok: false, text: 'Tu t\'en occupes déjà.' };
  needOffer.want = id; const q = acceptQuest(s, d.giver, personOf(s, d.giver).first); needOffer.want = ''; // l'avis qu'on arrache, pas une autre demande du même homme
  if (!q) return { ok: false, text: 'Quelqu\'un s\'en occupe déjà.' };
  if (q.full) return { ok: false, text: 'Ton carnet est plein : finis d\'abord ce que tu as promis.' };
  return { ok: true, q, text: `${d.ti || 'Prime'} : à rendre à ${personOf(s, d.giver).first}${q.reward ? `, ${q.reward} cuivres promis` : ''}.` };
}

// Au rang de « se servir » (le puits voisin garde son tour) ; mais le héros planté face à lui le lit, même
// si quelqu'un traîne à côté (l'étal du marché est contre lui : sans cela, « Parler » ou « Prendre » le cachaient sur toutes ses cases) ; tourné vers
// l'homme, c'est à l'homme qu'il parle.
const faced = (p, b) => { const L = aimAt.look, dx = b.x - p.gridX, dy = b.y - p.gridY, d = Math.hypot(dx, dy); return !!(L && d > 0 && (L.fx || L.fy) && (dx * L.fx + dy * L.fy) / d >= 0.8); };
// Panneau à portée du héros (case + voisines) -> intention { kind:'board', label, name, x, y, dist, place, text }.
export function findBoard(s, p) {
  let best = null, bd = 99;
  for (const b of boards()) { const d = Math.max(Math.abs(b.x - p.gridX), Math.abs(b.y - p.gridY)); if (d <= BOARD.near && d < bd) { bd = d; best = b; } }
  if (!best) return null;
  const B = boardOf(s, best.place), n = B.bounties.length + B.wanted.length + B.decrees.length + B.tales.length + (B.gazette ? 1 : 0);
  return { kind: 'board', label: 'Lire le panneau', name: 'Panneau d\'affichage', x: best.x, y: best.y, dist: Math.round(bd), place: best.place, tier: faced(p, best) ? PRIO.talk - 0.5 : PRIO.use, text: n ? `${n} avis cloué${n > 1 ? 's' : ''}.` : 'Le panneau est vide.' };
}
// Sans écran (tests, partie sans DOM) : lecture en une ligne, ou prise d'une prime (opt 'take:<id>').
export function useBoard(s, it, opt = '') {
  if (opt.startsWith('take:')) return takeBounty(s, it.place, opt.slice(5));
  const n = heroReads(s, it.place), B = readBoard(s, it.place), first = B.wanted[0] ? `Recherché : ${B.wanted[0].look}` : B.bounties[0] ? `${B.bounties[0].ti} — ${B.bounties[0].rw} c.` : B.tales[0] ? B.tales[0].line : '';
  return { ok: true, text: first ? first + (n ? ` (+${n} nouvelle${n > 1 ? 's' : ''})` : '') : 'Rien de cloué au panneau.' };
}
