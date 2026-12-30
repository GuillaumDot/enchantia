// www/src/memo_feed.js — D'où viennent les souvenirs (pur, 0 DOM/Three/aléa). Rien n'est inventé : chaque souvenir naît d'un événement
// du cœur (s.taps, comme practice.js et nemesis.js) ou d'un acte du héros vu par repute.commit (crochet commit.mem). Une mort donnée par
// quelqu'un, un soin, un service rendu ou reçu, une leçon, un détroussement, une bête qui mord, un mariage, une reddition. Héros et
// habitants passent par la même écoute : l'île se souvient d'elle-même, que le héros soit là ou non.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js'; import { realX } from './fold.js';
import { beastKind } from './herd.js'; import { foes } from './relations.js';
import { commit } from './repute.js';
import { remember, forgetDay, SPECIES } from './memo.js';
import { LGD_KINDS, lgdSheet } from './lgd_data.js';
import { FAUNA } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {};
// Actes du héros (repute.DEEDS) -> genre de souvenir. Les morts passent par l'événement 'death' (avec son auteur), pas par ici.
const DEED_MEM = { extort: 'rob', theft: 'theft', theft_grave: 'theft', theft_crime: 'theft', theft_death: 'theft', break_in: 'theft', assault: 'beat', brawl: 'beat',
  help: 'help', gift: 'gift', arson: 'burn' };
const sp = (s, i) => { const n = getNpc(s, i, B), e = s.ext[i]; if (!(n.bitFlags & FL.BEAST)) return n.bitFlags & FL.HOSTILE || n.faction >= 2 ? 5 : -1; const k = e && e.boss ? 'wyrm' : beastKind(n, e); return SPECIES.indexOf(k); };
const lgdMem = (s, i) => { const e = s.ext[i]; return e && e.lgd ? 40 + LGD_KINDS.indexOf(lgdSheet.kind(getNpc(s, i, B), e)) : -1; }; // rang d'une bête légendaire dans un souvenir (memo_say.BEAST_FR)
const isHuman = (s, i) => i >= 0 && i < s.npcCount && !(getNpc(s, i, N).bitFlags & FL.BEAST);
const wild = (s, i) => { const e = s.ext[i]; return !(e && (e.farm !== undefined || e.tamed || e.follow || e.cart !== undefined)); };
const where = (s, i) => { const n = getNpc(s, i, N); return { x: realX(n.gridX), y: n.gridY }; };

// Écoute des événements du cœur. Rend le nombre de souvenirs posés.
export function feedMemo(s, ev) {
  let k = 0;
  for (const e of ev) {
    switch (e.t) {
      case 'death': {
        const v = e.idx, by = e.by ?? -1; if (!(v >= 0) || v >= s.npcCount) break;
        if (isHuman(s, v)) {
          if (by >= 0 && e.wit && isHuman(s, by)) { if (e.wit.length) remember(s, 'kill', by, v, { ...where(s, v), wit: e.wit, noWit: 1 }); else remember(s, 'kill', -1, v, { ...where(s, v), noWit: 1 }); k++; } // coup silencieux, assassin : seuls ceux qui l'ont vu savent qui ; sinon « quelqu'un l'a tué »
          else if (by >= 0 && by !== v && isHuman(s, by) && e.cause !== 'war' && !foes.enemy(s, by, v)) { const k5 = sp(s, v) === 5; remember(s, k5 ? 'slay' : 'kill', by, v, { ...where(s, v), x0: k5 ? 5 : 0, w: k5 ? 4 : 9 }); k++; } // un brigand abattu est un exploit ; un habitant tué, un meurtre
          else if (by >= 0 && !isHuman(s, by)) { const q = sp(s, by); if (q >= 0) { remember(s, 'maul', -10 - q, v, { ...where(s, v), x0: q, w: 8 }); k++; } } // la bête a tué : les siens s'en souviennent
        } else if (by >= 0 && isHuman(s, by) && lgdMem(s, v) >= 0) { remember(s, 'slay', by, -1, { ...where(s, v), x0: lgdMem(s, v), w: 14 }); k++; } // une bête légendaire : on le racontera longtemps
          else if (by >= 0 && isHuman(s, by) && wild(s, v)) { const q = sp(s, v), F0 = FAUNA[SPECIES[q]]; if (q >= 0 && q !== 3 && !(F0 && F0.flee)) { remember(s, 'slay', by, -1, { ...where(s, v), x0: q, w: F0 ? Math.max(1, Math.round(F0.wit.worth / 4)) : [3, 3, 7, 1, 9][q] }); k++; } } // le gibier qui fuit (cerf, chamois, renard) ne compte pas pour un exploit
        break;
      }
      case 'scuffle': if (e.dmg > 0 && !e.dead && isHuman(s, e.d) && !isHuman(s, e.a) && wild(s, e.a)) { const q = sp(s, e.a); if (q >= 0) { remember(s, 'maul', -10 - q, e.d, { x0: q, w: 2, noWit: 1 }); k++; } } break; // mordu : il s'en souviendra, la prochaine fois
      case 'care': if (e.a !== e.d && isHuman(s, e.a) && isHuman(s, e.d)) { remember(s, 'save', e.a, e.d, { w: e.k === 'tourniquet' ? 6 : 3 }); k++; } break;
      case 'quest_done': if (e.idx >= 0 && s.playerIdx >= 0) { remember(s, 'help', s.playerIdx, e.idx, { w: e.major ? 6 : 4 }); k++; } break;
      case 'npc_quest': if (e.k === 'done' && e.by >= 0 && e.giver >= 0) { remember(s, 'help', e.by, e.giver, { w: 3 }); k++; } break;
      case 'knack_lesson': case 'lesson': case 'npc_lesson': if (e.by >= 0 && e.idx >= 0 && e.by !== e.idx) { remember(s, 'teach', e.by, e.idx, { noWit: 1 }); k++; } break;
      case 'robbed': if (e.by >= 0 && e.idx >= 0) { remember(s, 'rob', e.by, e.idx, { w: 6 }); k++; } break;
      case 'cart_rob': if (e.idx >= 0 && s.playerIdx >= 0) { remember(s, 'rob', s.playerIdx, e.idx, { x: e.x, y: e.y, w: 6 }); k++; } break;
      case 'ko': if (!e.war && !foes.enemy(s, e.by, e.idx) && e.by >= 0 && e.idx >= 0 && isHuman(s, e.by) && isHuman(s, e.idx) && !(e.wit && !e.wit.length)) { remember(s, 'beat', e.by, e.idx, e.wit ? { wit: e.wit, noWit: 1 } : {}); k++; } break; // assommé par derrière sans témoin : personne ne sait qui (takedown.js)
      case 'yield': if (!e.no && e.to >= 0 && e.idx >= 0 && isHuman(s, e.idx)) { remember(s, 'spare', e.to, e.idx, { w: 4 }); k++; } break;
      case 'wedding': if (e.a >= 0 && e.b >= 0) { remember(s, 'wed', e.a, e.b, { noWit: 1 }); k++; } break;
      default: break;
    }
  }
  return k;
}

// Un acte du héros vu par repute.commit : la victime s'en souvient, les témoins aussi (ceux que le bourg a comptés).
function heroDeed(s, kind, o, x, y, W) {
  const mk = DEED_MEM[kind]; if (!mk || s.playerIdx < 0) return;
  remember(s, mk, s.playerIdx, o.victim ?? -1, { x, y, wit: (W || []).filter((j) => j !== o.victim), noWit: !!(W && W.length) });
}

// Branche les écoutes (monde neuf ou rechargé) ; sans effet la deuxième fois.
export function installMemo(s) {
  if (!s.taps.includes(feedMemo)) s.taps.push(feedMemo);
  commit.mem = heroDeed;
  return s;
}
// Chaque nuit : l'oubli.
export function stepMemoDay(s) { return forgetDay(s); }
