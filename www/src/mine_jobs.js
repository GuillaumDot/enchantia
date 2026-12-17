// www/src/mine_jobs.js — Les métiers de la mine et les foyers du coron (pur, 0 DOM/Three ; aléa = graine). Piqueur au front de
// taille, boiseur qui étaie la galerie, herscheur (ou herscheuse) qui pousse la berline jusqu'au jour, trieuse au carreau, porion qui
// mène l'équipe et écoute la roche, galibot (le gamin passé onze ans) qui porte la lampe et les outils. Chaque coron (settle_coron.js)
// loge ses foyers : le chef de famille descend, sa femme trie ou hersche, l'aîné est galibot. ext.mine = clé de la mine, ext.mj =
// métier ; postes autour du carreau (bouche de la galerie, berline, tas de minerai, pile de bois). Gestes : gest_trade ; outils :
// arsenal ; paie, vivres et rendement : mine.js. Coron d'un bourg : ses foyers sont du bourg (e.town) ; coron d'une mine isolée :
// gens du lieu (e.site), nourris par le garde-manger de la mine et payés par sa caisse.
import { MATH_CAPS } from './data_world.js';
import { setNpc, getNpc, hash2D } from './state.js';
import { MINES } from './settle_coron.js';
import { SITES } from './settle_sites.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const MJ = Object.freeze({ // [nom, gage d'été, gage d'hiver] (livelihood.TRADES), nom au féminin
  hewer: ['piqueur', 6, 6, 'piqueuse'], timberman: ['boiseur', 5, 5, 'boiseuse'], putter: ['herscheur', 4, 4, 'herscheuse'], sorter: ['trieur', 3, 3, 'trieuse'],
  foreman: ['porion', 7, 7, 'porion'], galibot: ['galibot', 1, 1, 'galibote'] });
export const MJ_WORK = Object.freeze({ hewer: ['mine', 'pick_low', 'mine', 'dig'], timberman: ['saw', 'chop', 'build', 'carry_heavy'], putter: ['push_heavy', 'carry_heavy', 'pull_drag', 'carry_sack'],
  sorter: ['gather', 'sweep', 'weigh_goods', 'carry'], foreman: ['hands_behind', 'think', 'arms_crossed', 'tend_fire'], galibot: ['carry', 'carry_sack', 'sweep', 'gather'] }); // gest_trade.TRADE_WORK
export const MJ_TOOL = Object.freeze({ hewer: 'pickaxe', timberman: 'hatchet', putter: '', sorter: '', foreman: 'pickaxe', galibot: '' }); // arsenal.armsKit
const HEADS = ['hewer', 'hewer', 'timberman', 'hewer', 'putter']; // chefs de famille, maison après maison (le porion d'abord, s'il n'y en a pas déjà un)
const FAM = ['Houillon', 'Carlier', 'Delattre', 'Maheu', 'Lemaire', 'Dufour', 'Leclercq', 'Hennebert'];

export const mineOf = (key) => MINES.find((m) => m.key === key) || null;
export const mjName = (e) => { const j = e && MJ[e.mj]; return j ? (e.sex ? j[3] : j[0]) : ''; };

// Poste de travail du métier j à la mine m (k : rang dans l'équipe) : case et point regardé. Autour de la bouche de la galerie (cave).
export function postOf(m, j, k = 0) {
  const c = m.cave || [m.x, m.y], dl = Math.hypot(c[0] - m.x, c[1] - m.y) || 1, dx = (c[0] - m.x) / dl, dy = (c[1] - m.y) / dl, px = -dy, py = dx, sd = k & 1 ? -1 : 1, r = (x, y) => [Math.round(x), Math.round(y)];
  switch (j) {
    case 'hewer': return { w: r(c[0] - dx * 1.4 + px * sd * ((k >> 1) % 2 + 0.6), c[1] - dy * 1.4 + py * sd * ((k >> 1) % 2 + 0.6)), f: c }; // au front, devant la bouche
    case 'timberman': return { w: r(m.x - dx * 2.4 + px * 2 * sd, m.y - dy * 2.4 + py * 2 * sd), f: [m.x, m.y] }; // à la pile de bois, la scie et la hache
    case 'putter': return { w: r(m.x + dx * 0.6 - px * 2.2 * sd, m.y + dy * 0.6 - py * 2.2 * sd), f: c }; // à la berline, entre la galerie et le tas
    case 'sorter': return { w: r(m.x - dx * 0.8 + px * (2.6 + (k >> 1)) * sd, m.y - dy * 0.8 + py * (2.6 + (k >> 1)) * sd), f: [m.x, m.y] }; // au tas, le tri du minerai
    case 'foreman': return { w: r(m.x + dx * 1.6, m.y + dy * 1.6), f: c };
    default: return { w: r(c[0] - dx * 2.2 + px * 1.8 * sd, c[1] - dy * 2.2 + py * 1.8 * sd), f: c }; // galibot : la lampe, près de la bouche
  }
}

// Peuple les corons (après les bourgs et les lieux, town_life.populateTowns). settle : town_life.settle ; hh : prochain numéro de foyer.
// Retourne le nombre d'habitants.
export function coronFolk(s, taken, settle, hh = 1) {
  let n = 0;
  for (const t of SITES) {
    if (t.kind !== 'coron') continue;
    const m = mineOf(t.mine); if (!m) continue;
    const site = m.town < 0, crew = {}; let fore = false;
    for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.site === m.key && site) { e.mine = m.key; if ((e.cls | 0) === 5 && !fore) { e.mj = 'foreman'; fore = true; crew.foreman = 1; const p = postOf(m, 'foreman'); e.work = p.w; e.wf = p.f; } } } // les gens du carreau (settle_camps) : l'un d'eux mène l'équipe
    const hire = (j) => { const k = crew[j] | 0; crew[j] = k + 1; return { mj: j, ...postOf(m, j, k) }; };
    let hd = 0; t.anchors.forEach((a, k) => {
      const l = t.lots[a.fam - 1]; if (!l) return;
      const h = hash2D(l.x * 31 + 7, l.y, s.seed) >>> 0, fam = FAM[(h >>> 5) % FAM.length], base = { hearth: t.camp, town: site ? t.id : m.town, house: [l.x, l.y] };
      const job = !fore ? (fore = true, 'foreman') : HEADS[hd++ % HEADS.length], w = hire(job);
      const head = settle(s, l.door[0], l.door[1], 5, taken, { ...base, work: w.w, wf: w.f }); if (head < 0) return;
      const he = s.ext[head], mem = [head]; Object.assign(he, { sex: 0, fam, mine: m.key, mj: job }); if (site) he.site = t.key; setNpc(s, head, { householdId: hh });
      if ((h >>> 3) % 100 < 85) { // sa femme : au tri, à la berline, ou à la maison
        const sj = (h >>> 11) % 3 === 0 ? '' : (h >>> 13) & 1 ? 'putter' : 'sorter', sw = sj ? hire(sj) : { w: l.door, f: [l.x, l.y] };
        const sp = settle(s, l.door[0], l.door[1], 5, taken, { ...base, work: sw.w, wf: sw.f });
        if (sp >= 0) {
          const se = s.ext[sp]; Object.assign(se, { sex: 1, fam, spouse: head, mine: m.key, age: Math.max(18, he.age + ((h >>> 20) % 9) - 4) }); if (sj) se.mj = sj; if (site) se.site = t.key;
          he.spouse = sp; mem.push(sp);
          setNpc(s, head, { bitFlags: FL.CIVIL | FL.ALIVE | FL.MARRIED }); setNpc(s, sp, { bitFlags: FL.CIVIL | FL.ALIVE | FL.MARRIED, householdId: hh });
          for (let c = 0; c < (h >>> 22) % 3; c++) { // les enfants ; l'aîné passé onze ans descend avec son père (0 à 2)
            const age = 4 + ((h >>> (24 + c * 2)) % 10), gj = age >= 11 ? hire('galibot') : null;
            const ci = settle(s, l.door[0], l.door[1], 5, taken, { ...base, ...(gj ? { work: gj.w, wf: gj.f } : { work: l.door }) }); if (ci < 0) break;
            const ce = s.ext[ci]; Object.assign(ce, { fam, kin: c & 1 ? sp : head, sex: (h >>> (9 + c)) & 1, age, parents: [head, sp], mine: m.key }); if (gj) ce.mj = 'galibot'; if (site) ce.site = t.key;
            setNpc(s, ci, { ageLife: age < 11 ? 1 : 2, hp: 50, maxHp: 50, level: 1, householdId: hh });
            (he.children || (he.children = [])).push(ci); (se.children || (se.children = [])).push(ci); mem.push(ci);
          }
        }
      }
      n += mem.length; hh = hh % 254 + 1;
    });
  }
  return n;
}

// L'équipe de chaque mine ce jour : { clé: { hewer, timberman, putter, sorter, foreman, galibot, eat, hands: [piqueurs] } } (vivants, debout).
export function crewsOf(s) {
  const C = {};
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.mine === undefined || e.follow) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.PRISON | FL.HOSTILE)) continue;
    const c = C[e.mine] || (C[e.mine] = { hewer: 0, timberman: 0, putter: 0, sorter: 0, foreman: 0, galibot: 0, eat: 0, hands: [] });
    c.eat++; if (!e.mj || n.hp < n.maxHp * 0.4 || (e.unit !== undefined)) continue; // blessé, malade, enrôlé : il ne descend pas
    c[e.mj]++; if (e.mj === 'hewer') c.hands.push(i);
  }
  return C;
}
