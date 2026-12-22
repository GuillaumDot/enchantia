// www/src/wild_adopt.js — Les bêtes et brigands sans raison d'être d'une partie v22.3 à v22.5 (pur, 0 DOM/Three/aléa). Ces versions
// posaient des « foyers » hors du registre des causes : ni groupe, ni fiche, ni gîte connu de la chaîne alimentaire, jusqu'à 478 bêtes
// tenues à un plafond, et un numéro d'être tiré au sort. adoptStrays(s, I, C, room) les reprend au chargement : tant que l'espèce a de la
// place (room), les groupes les plus proches du héros reçoivent un gîte et entrent au registre (cause_tick leur donne leur fiche) ; les
// autres, hors de vue, s'en vont, et leur place sert aux naissances (cause_acts.bring). Sans effet sur une partie saine.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { blank, inView, relead } from './cause_acts.js';

const FL = MATH_CAPS.FLAGS, N = {}, WILD = ['wolf', 'boar', 'bear', 'stag'];

// room : groupes que chaque espèce peut encore accueillir. Retourne { ids : numéros des groupes adoptés, gone : êtres repartis }.
export function adoptStrays(s, C, room) {
  const packs = new Map(), p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, {}) : { gridX: 0, gridY: 0 };
  delete s.w.lairs; delete s.w.lairSeq;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.mobRole === undefined) continue;
    const n = getNpc(s, i, N), lead = e.lead >= 0 ? e.lead : i, key = e.lair ? 'l' + e.lair : 'p' + lead;
    setNpc(s, i, { entityId: i + 1 }); delete e.mobRole; delete e.lair; if (e.kind === 'brigand') delete e.kind; // un numéro d'être vaut son rang + 1, partout
    if (!(n.bitFlags & FL.ALIVE) || e.tamed || e.follow || e.grp !== undefined) continue; // apprivoisé, recruté ou mort : il a déjà sa place
    const g = packs.get(key) || packs.set(key, { ids: [], sp: n.bitFlags & FL.BEAST ? e.kind || WILD[n.beastVar & 3] : 'bandit', x: n.gridX, y: n.gridY, den: e.den, near: false }).get(key);
    g.ids.push(i); if (inView(s, n.gridX, n.gridY)) g.near = true;
  }
  const ids = new Set(); let gone = 0;
  for (const g of [...packs.values()].sort((a, b) => Math.hypot(a.x - p.gridX, a.y - p.gridY) - Math.hypot(b.x - p.gridX, b.y - p.gridY))) {
    if (g.near || (room[g.sp] | 0) > 0) {
      const id = C.n++, den = g.den || [g.x, g.y]; room[g.sp]--; ids.add(id);
      for (const i of g.ids) Object.assign(s.ext[i], { grp: id, den, home: s.ext[i].home || den }, g.sp === 'bandit' ? { hearth: den, work: den } : {});
      relead(s, g.ids); continue;
    }
    for (const i of g.ids) { setNpc(s, i, { hp: 0, gridX: 0, gridY: 0, stateTimer: 0, faction: 3, bitFlags: FL.BEAST }); s.ext[i] = blank(); gone++; } // place de bête libre
  }
  return { ids, gone };
}
adoptStrays.any = (s) => !!(s.w && s.w.lairs) || s.ext.some((e) => e && e.mobRole !== undefined);
