// www/src/guild_find.js — Trouver le repaire des voleurs (pur : 0 DOM/Three ; aléa = graine). Trois façons, les mêmes pour qui cherche : entendre des voix
// sous le plancher, la nuit, dans la grange où ils se retrouvent ; de jour, avoir l'œil d'un traqueur ; ou payer la langue d'un aubergiste ou d'un
// mendiant. Trouvée, la trappe se voit et l'escalier y mène (stairs.js, r.kn = la pièce connue du héros ; oubliée quand la bande déménage).
// En bas, la bourse commune : y toucher sous leurs yeux, c'est la bagarre ; en leur absence, ils déménagent le lendemain. Le héros peut aussi parler
// au guet (guild_talk.js) : le repaire tombe dans la nuit. denGate(s, town) dit à qui arrive par les égouts où l'on débouche (réseau des égouts).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { roomAt, roomById } from './interiors.js';
import { levelOf } from './fold.js';
import { findStair } from './stairs.js';
import { addMapPin } from './explore.js';
import { discLevel, D, gainXp } from './disciplines.js';
import { note, recOf } from './causes.js';
import { remember } from './memo.js';
import { provoke } from './relations.js';
import { enterCombat } from './combat.js';
import { membersOf, guildOf } from './guild.js';
import { DEN, denRoom } from './guild_den.js';

const FL = MATH_CAPS.FLAGS, N = {};
// eye : Traque qu'il faut pour voir la trappe en plein jour ; look : une chance sur combien par minute ; pin : icône de la carte ; tip : prix d'une langue déliée ; back : jours avant qu'une bourse vidée fasse déménager
export const FIND = Object.freeze({ eye: 15, look: 3, pin: 2, tip: 8, back: 1 });
const hero = (s) => getNpc(s, s.playerIdx, N), mineG = (s) => (s.w && s.w.hb ? s.w.hb[0] : -1);

export const denUnder = (s, rm) => { if (!rm || !DEN.towns.test((SETTLEMENTS[rm.town] || {}).kind || '')) return null; const G = guildOf(s, rm.town); return G && G.r.dn === rm.id ? G : null; }; // la bande dont le repaire est sous la pièce rm
export const denKnown = (s, G) => !!G && (G.r.kn === G.r.dn || mineG(s) === G.gid); // le héros connaît-il le repaire (il en est, ou il l'a trouvé) ?
export const denFolk = (s, gid) => { const rm = denRoom(recOf(s, gid)); return rm ? membersOf(s, gid).filter((i) => { const n = getNpc(s, i, N); return levelOf(n.gridX) !== null && roomAt(n.gridX, n.gridY) === rm && roomAt.lv(rm, n.gridX) === DEN.k; }) : []; }; // ceux qui y sont en ce moment
findStair.den = (s, rm) => denKnown(s, denUnder(s, rm));

// Le héros apprend où est le repaire (how : 'voices', 'eye', 'tip', 'join') : un repère sur sa carte, la trappe se voit.
export function findDen(s, G, how) {
  const rm = G && denRoom(G.r); if (!rm || G.r.kn === rm.id) return false; G.r.kn = rm.id; roomAt.hatch(rm, true);
  if (!s.pins.some((p) => p.label === DEN.pin && p.x === rm.out[0] && p.y === rm.out[1])) addMapPin(s, rm.out[0], rm.out[1], FIND.pin, DEN.pin);
  s.events.push({ t: 'guild', k: 'found', p: rm.town, g: G.gid, how, rid: rm.id, tick: s.tick }); return true;
}
// Chaque minute (guild_night.stepDen) : la trappe suit ce que sait le héros ; dans la grange même, il entend ou voit ; en bas, on lui demande ce qu'il veut.
export function stepFind(s) {
  const mg = mineG(s), mr = mg >= 0 ? recOf(s, mg) : null; if (mr && mr.k === 'gang' && mr.dn && mr.kn !== mr.dn) findDen(s, { gid: mg, r: mr }, 'moved'); // les siens ont déménagé : on le lui dit
  const p = hero(s), rm = roomAt(p.gridX, p.gridY); if (!rm || rm.town === undefined) return false; const G = denUnder(s, rm), kn = denKnown(s, G); roomAt.hatch(rm, kn);
  if (!G || p.bitFlags & FL.ASLEEP) return false; const L = denFolk(s, G.gid), lv = roomAt.lv(rm, p.gridX);
  if (lv === DEN.k) { const w = L.find((i) => !(getNpc(s, i, N).bitFlags & FL.ASLEEP)); if (w !== undefined && s._ghi !== s.day) { s._ghi = s.day; s.events.push({ t: 'guild', k: 'greet', p: rm.town, g: G.gid, idx: w, mine: mg === G.gid ? 1 : 0, tick: s.tick }); } return false; }
  if (kn || lv) return false; if (L.length) return findDen(s, G, 'voices');
  return discLevel(s, s.playerIdx, D.TRAQUE) >= FIND.eye && (hash2D(s.day * 1440 + Math.floor(s.minute), rm.id, s.seed ^ 0x3e1) >>> 0) % FIND.look === 0 && findDen(s, G, 'eye');
}

// Le coffre commun (room_use.useRoom, usage 'gang') : { ok, text }. Des yeux sur lui : un avertissement, puis la bagarre.
export function takePurse(s, idx, rm) {
  const G = denUnder(s, rm); if (!G) return { ok: false, text: 'Le coffre est vide. Ils sont partis.' }; const { gid, r } = G, c = r.c | 0, L = denFolk(s, gid).filter((i) => !(getNpc(s, i, N).bitFlags & FL.ASLEEP)), mine = mineG(s) === gid;
  if (c < 1) return { ok: false, text: 'La bourse commune est vide. Les temps sont durs, même pour eux.' };
  if ((L.length || mine) && !(r.dr && r.dr[0] === idx && s.tick - r.dr[1] < 80)) { r.dr = [idx, s.tick]; return { ok: false, text: L.length ? 'On te regarde. Touche encore à cette bourse et il faudra te battre.' : 'C\'est la bourse des tiens. Y toucher encore, c\'est les trahir.' }; }
  delete r.dr; r.c = 0; setNpc(s, idx, { copper: Math.min(65535, (getNpc(s, idx, N).copper | 0) + c) }); s.events.push({ t: 'guild', k: 'purse', p: rm.town, g: gid, coins: c, seen: L.length, tick: s.tick });
  if (mine) delete s.w.hb; const boss = membersOf(s, gid)[0]; if (L.length || mine) for (const i of L.length ? L : [boss]) remember(s, 'theft', idx, i, { wit: L, noWit: 1 });
  if (L.length) { const bn = getNpc(s, idx, N).bountyOrDebt; for (const i of L) provoke(s, i, true); setNpc(s, idx, { bountyOrDebt: bn }); enterCombat(s, idx); } else r.mv = s.day + FIND.back; // ni vu (ou plainte au guet : ils se gardent bien d'en déposer) : la bande change de cache
  gainXp(s, idx, D.TRAQUE, 8); return { ok: true, text: `Tu prends ${c} cuivre${c > 1 ? 's' : ''} dans la bourse des voleurs.${L.length ? ' Ils te tombent dessus !' : ''}` };
}
// Ce que le héros fait savoir au guet du bourg id : la descente est pour cette nuit. Rend la prime versée (à la caisse du bourg de payer).
export function denounce(s, by, G, pay) { G.r.sp = 100; delete G.r.br; delete G.r.rd; note(s, 'told', G.gid, { town: G.r.t[1], by }); s.events.push({ t: 'guild', k: 'told', p: G.r.t[1], g: G.gid, by, coins: pay, tick: s.tick }); return pay; }
// Pour qui vient par les égouts (LINK égouts : findDrain.more) : la case du repaire, écrite, et celle de sa trappe ; null si le héros ne le connaît pas.
export function denGate(s, town) { const G = guildOf(s, town), rm = G && denRoom(G.r); return rm && denKnown(s, G) ? { rid: rm.id, town, x: rm.stair.x, y: rm.stair.y, X: roomAt.x(rm, rm.stair.x, DEN.k) } : null; }
export const denName = (r) => { const rm = roomById(r.dn); return (rm && { barn: 'la grange', granary: 'le grenier', workshop: 'l\'atelier', mill: 'le moulin', farm: 'la ferme', house: 'une maison', cottage: 'une chaumière', smithy: 'la forge', herbalist: 'l\'herboristerie' }[rm.type]) || 'une maison'; }; // « sous la grange »
