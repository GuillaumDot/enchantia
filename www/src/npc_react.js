// www/src/npc_react.js — Les PNJ réagissent à ce qui se passe autour d'eux (pur, 0 DOM/Three/aléa), sans attendre le joueur :
// un loup ou un brigand en vue -> les villageois crient l'alarme et courent s'enfermer, gardes et chasseurs vont au contact et se battent
// (coups hors combat tactique, eco_hunt.strike) ; la bête blessée regagne sa tanière, le brigand amoché son camp ; chef abattu = bande en
// déroute ; un proche tombé est veillé par les siens ; les villageois qui ont fui un combat rentrent puis reprennent leur journée
// (avant : drapeau FLEE jamais retiré -> statues). Recrues et bêtes apprivoisées couvrent le héros : attitude agressive, elles vont au-devant
// de la menace annoncée ; défensive, elles frappent ce qui arrive au contact ; passive, rien. Brigands et meutes affamées s'en prennent
// aussi à une recrue laissée seule. Près du héros, le contact ouvre le combat tactique. État transitoire s.react[idx] = { act: shelter|engage|mourn, tg, x, y, cx, cy, t }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { occupied } from './npc_path.js';
import { isPredator, packSize, fireNear } from './beast_mood.js';
import { strike } from './eco_hunt.js';
import { enterCombat } from './combat.js'; import { roomAt } from './interiors.js';
import { inParty, isFeud, aggress } from './relations.js';
import { begOff } from './surrender.js'; import { hunt, packOff, PURSUE } from './pursuit.js'; import { judge } from './judge.js'; import { quicker, opener } from './initiative.js'; import { sneaking, noticed } from './perceive.js';

const FL = MATH_CAPS.FLAGS, N = {}, T = {}, O = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
export const REACT = Object.freeze({ see: 7, leash: 16, shelterT: 300, engageT: 450, mournT: 600, alarmGap: 60, routT: 3000, quit: 0.3, meet: 8, reach: 3, rank: 2, tether: 10, bubble: 7, maraud: 125 });
const ARMED = [1, 1, 0, 0, 0, 0, 1, 0]; // classes qui se battent : garde, éclaireur, chasseur
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const adult = (n) => (n.ageLife & 7) >= 3;
const awake = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.COMBAT)) === FL.ALIVE;
const calm = (s, e) => !!e && (e.follow || e.tamed || e.calm > s.tick);

// Réaction en cours du PNJ i (ou null) : lue par npc_routine (shelter / mourn remplacent l'emploi du temps, engage le suspend).
export function reactOf(s, i) { const o = s.react && s.react[i]; return o && o.t > s.tick ? o : null; }

// Ce PNJ se bat-il quand le danger vient (garde, éclaireur, chasseur adulte) ?
export const isFighter = (n, e) => adult(n) && !!ARMED[((e && e.cls) ?? n.primaryDisc) & 7] && !(n.bitFlags & FL.HOSTILE);

function alarm(s, R, i, by, kind) { if ((R._al | 0) > s.tick) return; R._al = s.tick + REACT.alarmGap; s.events.push({ t: 'alarm', idx: i, by, kind, tick: s.tick }); }

function scan(s, R, p) { // 1 fois par seconde
  const dang = [], folk = [], dead = [], mates = [];
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), f = n.bitFlags, e = s.ext[i] || {};
    if (Math.abs(n.gridX - p.gridX) > NEAR || Math.abs(n.gridY - p.gridY) > NEAR) { if (R[i]) delete R[i]; continue; }
    if (!(f & FL.ALIVE)) { if (f & FL.DEAD && !(f & FL.BEAST) && n.faction === 1) dead.push(i); continue; }
    if (inParty(s, i)) { if (awake(n) && (n.ageLife & 7) >= 2) mates.push(i); continue; }
    if (calm(s, e) && !(f & FL.CIVIL)) continue;
    if (f & FL.CIVIL && !(f & FL.BEAST)) { if (!e.peer) folk.push(i); continue; } // un invité décide pour lui
    if (!awake(n)) continue;
    if (f & FL.HOSTILE && adult(n)) {
      if (e.lead >= 0 && !e.rout && n.level < 9 && !(getNpc(s, e.lead, O).bitFlags & FL.ALIVE)) { // le chef est tombé : la bande décroche
        e.rout = 1; e.calm = s.tick + REACT.routT; R[i] = { act: 'shelter', t: s.tick + REACT.mournT };
        s.events.push({ t: 'rout', idx: i, tick: s.tick }); continue;
      }
      dang.push(i);
    } else if (isPredator(n, e)) dang.push(i);
  }
  if (mates.length) cover(s, R, p, mates, dang, folk);
  for (const i of folk) {
    const n = getNpc(s, i, N), e = s.ext[i] || {}, fighter = isFighter(n, e), r = s.rt && s.rt[i];
    if (isFeud(s, i)) continue; // il en veut au héros : threat.js le mène
    if (n.bitFlags & FL.FLEE) { // a fui un combat : la peur passe, on rentre se remettre (les combattants reprennent leur poste)
      setNpc(s, i, { bitFlags: n.bitFlags & ~FL.FLEE });
      if (!fighter) R[i] = { act: 'shelter', t: s.tick + REACT.shelterT };
      continue;
    }
    if (e.ost !== undefined && e.go) { if (awake(n) && !R[i]) { const j = dang.find((q) => cheb(getNpc(s, q, O), n) <= REACT.rank); if (j !== undefined) R[i] = { act: 'engage', tg: j, t: s.tick + REACT.mournT }; } continue; } // un homme d'ost garde le rang : il ne frappe que ce qui vient sur lui
    if (!awake(n) || (r && r.in) || (R[i] && R[i].act === 'hail')) continue; // endormi, déjà enfermé chez lui, ou hélé par un brigand : il répond (hail_npc.js)
    let by = -1, bd = REACT.see + 1, hd = null;
    for (const j of dang) { const q = getNpc(s, j, O), d0 = cheb(q, n), d = d0 - (stepReactions.shy ? stepReactions.shy(s, i, j) : 0); if (d < bd && (!sneaking(s, j) || noticed(s, i, j))) { bd = d; by = j; } } // celui qui se glisse sans bruit (assassin, guetteur) passe sous ses yeux s'il ne le voit pas (perceive.noticed) ; stepReactions.shy : ce qu'il craint, il le fuit de plus loin (scars.js)
    if (by < 0) continue;
    const q = getNpc(s, by, O), kind = q.bitFlags & FL.BEAST ? 'beast' : 'bandit', post = e.work || e.home;
    if (fighter && kind === 'beast' && !prowls(s, by, q)) continue; // une bête repue qui passe au large : on l'a à l'œil, on ne la court pas (elle compte dans le pays)
    if (fighter && n.hp > n.maxHp * REACT.quit && !(stepReactions.shy && stepReactions.shy(s, i, by) >= 3) && (!post || Math.max(Math.abs(post[0] - q.gridX), Math.abs(post[1] - q.gridY)) <= REACT.leash) && (R[i] && R[i].act === 'engage' || judge(s, i, by).k !== 'shun')) { // seul contre plus fort que lui (ours, bande) : il donne l'alarme au lieu d'y aller (judge.js)
      if (!R[i] || R[i].act !== 'engage') { R[i] = { act: 'engage', tg: by, t: s.tick + REACT.engageT }; alarm(s, R, i, by, kind === 'beast' ? 'guard_beast' : 'guard'); }
    } else if ((hd = stepReactions.hide ? stepReactions.hide(s, i, n, R[i], by, q, bd) : null)) { // loin de chez lui : il se cache derrière ce qu'il trouve, et ne bouge plus (stoop_life.js)
      if (hd !== R[i]) { R[i] = hd; setNpc(s, i, { moral: n.moral - 8 }); alarm(s, R, i, by, kind); }
    } else if (!R[i] || R[i].act !== 'shelter') {
      R[i] = { act: 'shelter', t: s.tick + REACT.shelterT }; setNpc(s, i, { moral: n.moral - 12 }); alarm(s, R, i, by, kind);
    } else R[i].t = s.tick + REACT.shelterT; // le danger est toujours là : on reste à l'abri
  }
  for (const c of dead) { // veillée : conjoint, parent, enfant viennent se recueillir près du corps, une fois
    const C = s.ext[c] || {}, d = getNpc(s, c, T);
    for (const i of folk) {
      const e = s.ext[i]; if (!e || R[i] || e.mourn === d.entityId || !awake(getNpc(s, i, N)) || (s.rt && s.rt[i] && s.rt[i].in)) continue;
      if (!(e.spouse === c || e.kin === c || C.kin === i || (e.fam !== undefined && e.fam === C.fam && e.town === C.town))) continue;
      const k = (hash2D(i, c, s.seed) >>> 0) % 8;
      for (let t = 0; t < 8; t++) {
        const [dx, dy] = D8[(k + t) % 8], x = d.gridX + dx, y = d.gridY + dy;
        if ((s.blocked && s.blocked(x, y)) || occupied(s, x, y, i)) continue;
        R[i] = { act: 'mourn', x, y, cx: d.gridX, cy: d.gridY, t: s.tick + REACT.mournT }; e.mourn = d.entityId;
        setNpc(s, i, { moral: getNpc(s, i, N).moral - 40 }); s.events.push({ t: 'mourn', idx: i, of: c, tick: s.tick }); break;
      }
    }
  }
}

// Les siens et leurs ennemis (1 fois par seconde). Une recrue va au-devant de la menace qui charge (threat.js : traque ; pendant l'alerte
// « ! » elle attend, le héros garde le temps de fuir ou de frapper le premier) ou vers l'ennemi
// tout proche ; un brigand, une meute affamée ou un ours en maraude s'en prennent à la recrue qui passe à leur portée.
const prowls = (s, j, q) => q.hunger >= REACT.maraud || !!(s.eco && s.eco[j] && s.eco[j].st !== 'flee') || (s.th && s.th[j] && s.th[j].st >= 2) || (q.beastVar & 3) === 2; // affamée, en chasse, qui charge, ou un ours
function cover(s, R, p, mates, dang, folk) {
  const th = s.th || {}, foe = dang.concat(folk.filter((i) => isFeud(s, i) && th[i] && th[i].st >= 2));
  for (const i of mates) {
    const n = getNpc(s, i, N), e = s.ext[i], st = e.stance || 'agg', hold = e.order === 'hold';
    if (R[i] || st === 'pas' || e.order === 'retreat' || e.order === 'attack' || n.hp <= n.maxHp * REACT.quit) continue;
    let by = -1, bd = 99;
    for (const j of foe) {
      const q = getNpc(s, j, O), hot = th[j] && th[j].st >= 3, beast = q.bitFlags & FL.BEAST, d = cheb(q, n);
      if (beast && !hot && !(R[j] && R[j].tg === i)) continue; // une bête qui ne menace personne : on la laisse
      if (th[j] && !hot && d > 1) continue; // elle s'annonce (doute, alerte) : on attend qu'elle charge
      const r = st === 'def' || hold ? (hot ? 2 : 1) : hot ? REACT.meet : REACT.reach;
      if (d <= r && d < bd && cheb(q, p) <= (hold ? 99 : REACT.tether)) { bd = d; by = j; }
    }
    if (by >= 0) { R[i] = { act: 'engage', tg: by, mate: 1, t: s.tick + REACT.engageT }; s.events.push({ t: 'ally_engage', idx: i, by, tick: s.tick }); }
  }
  for (const j of dang) {
    if (R[j] || th[j]) continue; // il a repéré le héros : threat.js le mène (doute, alerte, traque), l'annonce n'est pas court-circuitée
    const q = getNpc(s, j, O), e = s.ext[j] || {};
    if (q.bitFlags & FL.BEAST && (q.hunger < REACT.maraud || ((q.beastVar & 3) === 0 && packSize(s, j) < 2) || (e.rest | 0) > s.tick || (s.eco && s.eco[j]))) continue;
    for (const i of mates) {
      const n = getNpc(s, i, N);
      if (cheb(n, q) > REACT.reach || (q.bitFlags & FL.BEAST && fireNear(s, n.gridX, n.gridY))) continue;
      const v = judge(s, j, i); if (v.k !== 'attack' && v.k !== 'ambush' && !(v.k === 'stand' && judge.hold(v))) continue; // il jauge la recrue (et ceux qui l'entourent) avant de s'y frotter
      R[j] = { act: 'engage', tg: i, t: s.tick + REACT.engageT }; alarm(s, R, i, j, 'ally'); break;
    }
  }
}

function fight(s, R, i, o, p) { // un combattant au contact de sa cible : échange de coups, puis l'un des deux décroche
  const n = getNpc(s, i, N), q = getNpc(s, o.tg, T), e = s.ext[o.tg] || {}, party = o.mate ? i : inParty(s, o.tg) ? o.tg : -1;
  if (!(n.bitFlags & FL.ALIVE) || !(q.bitFlags & FL.ALIVE) || q.bitFlags & FL.COMBAT || s.tick > o.t || (calm(s, e) && party !== o.tg && !o.hunt) || (party === o.tg && s.th && s.th[i])) { delete R[i]; return; }
  const d = cheb(n, q);
  if (d > (o.hunt ? PURSUE.npc : REACT.leash) || (o.mate && cheb(n, p) > REACT.tether && (s.ext[i].order || 'follow') !== 'hold')) { delete R[i]; return; } // une recrue ne poursuit pas au loin
  if (o.tg === s.playerIdx && roomAt.apart(n.gridX, n.gridY, q.gridX, q.gridY)) { delete R[i]; return; } // un mur ou un plancher entre eux : pas de combat où le héros serait seul
  if (party >= 0 && d <= 1 && cheb(party === i ? n : q, p) <= REACT.bubble) { // les siens au contact, le héros tout près : combat tactique
    delete R[i]; aggress(s, party === i ? o.tg : i, party === i ? i : s.playerIdx); if (party !== i) opener(s, i, o.tg); enterCombat(s, s.playerIdx); s.events.push({ t: 'haptic', style: 'heavy' }); return;
  }
  if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP });
  if (d > 1) { if ((s.tick + i) % 5 === 0) strike.toward(s, i, n, q.gridX, q.gridY); return; }
  if (o.c === undefined) o.c = s.tick + (quicker(s, i, o.tg, 2) ? 0 : 6); // au premier contact, le plus vif porte le premier coup (initiative.js)
  const run = R[o.tg]; if (o.hunt && run && run.x === q.gridX && run.y === q.gridY) Object.assign(run, hunt.away(s, o.tg, i)); // rattrapé au bout de sa course : il repart
  const ph = (s.tick - o.c + 120) % 12, h = (hash2D(i, s.tick, s.seed) >>> 0) % 5, hit = o.war && stepReactions.blow ? stepReactions.blow : strike; // en bataille : battle_near.blow
  if (ph === 0) {
    if (hit(s, i, o.tg, 5 + (n.level >> 1) + h)) { delete R[i]; return; }
    const t = getNpc(s, o.tg, T);
    if (t.hp < t.maxHp * 0.35 && !e.boss && !(s.ext[o.tg] || {}).lgd && !o.nq) { // la cible en a assez : elle demande grâce, le vainqueur tranche (surrender.js)
      if (t.bitFlags & FL.BEAST) { strike.rout(s, o.tg, n.gridX, n.gridY); (s.ext[o.tg] || {}).rest = s.tick + REACT.routT; }
      else { const no = begOff(s, i, o.tg) === 'refuse'; R[o.tg] = { act: 'shelter', t: s.tick + REACT.mournT, ...(no ? hunt.away(s, o.tg, i) : null) }; if (no) { o.nq = o.hunt = 1; o.t = s.tick + PURSUE.last; return; } } // pas de quartier : il court à l'abri, l'autre à ses trousses
      delete R[i];
    }
  } else if (ph === 6) {
    if (hit(s, o.tg, i, (q.bitFlags & FL.BEAST ? 6 + (q.stage | 0) * 4 : 4) + (q.level >> 1) + h)) return;
    if (getNpc(s, i, N).hp < n.maxHp * REACT.quit) R[i] = { act: 'shelter', t: s.tick + REACT.mournT }; // trop amoché : il rompt le combat
  }
}

// À chaque pas de simulation (100 ms), AVANT stepNpcRoutines. Retourne le nombre de réactions en cours.
stepReactions.shy = null; // posé par memo_tick (scars.shyOf)
export function stepReactions(s) {
  if (s.combat || s.playerIdx < 0) return 0;
  const R = s.react || (s.react = {}), p = getNpc(s, s.playerIdx, P);
  if (s.tick % 10 === 0) { scan(s, R, p); if (s.prs) packOff(s, R); } // qui a laissé filer se met en chasse (pursuit.js)
  let k = 0;
  for (const key in R) {
    if (key === '_al') continue;
    const i = +key, o = R[i];
    if (s.tick > o.t) { delete R[i]; continue; }
    k++;
    if (o.act === 'engage') fight(s, R, i, o, p);
  }
  return k;
}
