// www/src/interact_more.js — Interactions enrichies PNJ, animaux et mobs (CORE pur, 0 DOM/Three/aléa).
// PNJ : prendre des nouvelles, partager vivres/boisson, demander les dangers, proposer un coup de main, apaiser/intimider.
// Animaux : observer/pister, apaiser/caresser, offrir de la nourriture, effrayer sans combat.
// Mobs hostiles : observer/jauger, provoquer/intimider, distraire au bruit (npc_sense.emitSound), parlementer avec les bandits.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { emitSound, setFacing } from './npc_sense.js';
import { chatLine } from './talk_vary.js';
import { updateFieldGuide } from './explore.js';
import { tameInfo, feedWild, foodFr } from './taming.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const FOOD_SHARE = ['bread', 'meat', 'berries', 'fish', 'ale', 'stew', 'apple', 'cheese'];
const BEAST_FOOD = ['meat', 'berries', 'fish', 'bread', 'hay', 'honey'];
const BEAST_KIND = ['wolf', 'boar', 'bear', 'stag'];
const BEAST_FR = ['Loup', 'Sanglier', 'Ours', 'Cerf'];
const DIR_FR = ['au nord', 'au nord-est', 'à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest'];
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

const dirTo = (ax, ay, bx, by) => DIR_FR[((Math.round(Math.atan2(bx - ax, -(by - ay)) / (Math.PI / 4)) % 8) + 8) % 8];

const firstItem = (inv, list) => (inv && list.find((k) => (inv[k] | 0) > 0)) || '';

function nearestDanger(s, x, y) {
  let best = null, bd = 999;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.ALIVE) || f & FL.CARCASS) continue;
    const e = s.ext[i] || {};
    const hostile = !!(f & FL.HOSTILE) || (!!(f & FL.BEAST) && (n.beastVar & 3) !== 3 && !e.tamed && !e.follow);
    if (!hostile) continue;
    const d = Math.hypot(n.gridX - x, n.gridY - y);
    if (d < bd && d <= 90) {
      bd = d;
      best = { i, d: Math.round(d), x: n.gridX, y: n.gridY, beast: !!(f & FL.BEAST), kind: e.kind || (f & FL.BEAST ? BEAST_FR[n.beastVar & 3] : 'brigand') };
    }
  }
  return best;
}

export function moreNpcChoices(s, i, mode = 'root') {
  if (mode !== 'root') return [];
  const n = getNpc(s, i, N), e = ext(s, i), me = ext(s, s.playerIdx), out = [];
  out.push({ k: 'm_chat', fam: 'know', label: 'Prendre des nouvelles' });
  const share = firstItem(me.inv, FOOD_SHARE);
  if (share) out.push({ k: 'm_share', fam: 'us', label: 'Partager (' + (foodFr(share) || share) + ')' });
  out.push({ k: 'm_rumor', fam: 'news', label: 'Demander les dangers du secteur' });
  if ((e.helpDay | 0) !== s.day && !(n.bitFlags & FL.HOSTILE)) out.push({ k: 'm_help', fam: 'work', label: 'Proposer un coup de main' });
  if ((e.op | 0) < 0 || (n.bitFlags & FL.HOSTILE)) out.push({ k: 'm_calm', fam: 'us', label: 'Apaiser la tension' });
  else if (!e.follow) out.push({ k: 'm_dare', fam: 'hot', label: 'Intimider / Défier' });
  return out;
}

export function moreNpcChoose(s, i, k) {
  if (!k || !k.startsWith('m_')) return null;
  const n = getNpc(s, i, N), p = getNpc(s, s.playerIdx, P), e = ext(s, i), me = ext(s, s.playerIdx);
  if (k === 'm_chat') {
    if ((e.chatDay | 0) !== s.day) { e.chatDay = s.day; e.op = Math.min(100, (e.op | 0) + 2); }
    return { text: chatLine(s, i) };
  }
  if (k === 'm_share') {
    const it = firstItem(me.inv, FOOD_SHARE);
    if (!it) return { text: 'Tu n\'as rien à partager pour l\'instant.' };
    me.inv[it]--;
    setNpc(s, i, { hunger: Math.max(0, n.hunger - 70), thirst: Math.max(0, n.thirst - 60), moral: Math.min(255, n.moral + 12) });
    e.op = Math.min(100, (e.op | 0) + 8);
    return { text: 'Merci ! Un geste pareil ne s\'oublie pas par les temps qui courent.' };
  }
  if (k === 'm_rumor') {
    const dg = nearestDanger(s, n.gridX, n.gridY);
    if (!dg) return { text: 'Rien de menaçant à signaler près d\'ici pour l\'heure, mais reste sur tes gardes la nuit.' };
    return { text: 'Fais attention ' + dirTo(n.gridX, n.gridY, dg.x, dg.y) + ', à environ ' + dg.d + ' pas : on a repéré ' + (dg.beast ? 'une bête sauvage' : 'des rôdeurs') + ' (' + dg.kind + ').' };
  }
  if (k === 'm_help') {
    if ((e.helpDay | 0) === s.day) return { text: 'Tu m\'as déjà bien aidé aujourd\'hui, merci.' };
    e.helpDay = s.day; e.op = Math.min(100, (e.op | 0) + 6);
    const pay = npcRole(n, e) === 'beggar' ? 0 : 2;
    if (pay) setNpc(s, s.playerIdx, { copper: p.copper + pay });
    return { text: pay ? 'Merci pour le coup de main ! Tiens, ' + pay + ' cuivres pour ta peine.' : 'Merci pour ton aide, que la route te soit douce.' };
  }
  if (k === 'm_calm') {
    const h = hash2D(i, s.day, (s.seed | 0) ^ 0xca1a) >>> 0;
    const ok = (p.hp >= p.maxHp * 0.4) && ((e.op | 0) > -60 || (h & 1) === 0);
    if (ok) {
      e.op = Math.min(20, (e.op | 0) + 15);
      e.calm = s.tick + 900;
      setNpc(s, i, { bitFlags: n.bitFlags & ~FL.HOSTILE, moral: Math.min(255, n.moral + 8) });
      return { text: 'Bon… D\'accord. Je baisse d\'un ton. Mais reste tranquille.' };
    }
    return { text: 'Tes belles paroles ne suffiront pas à me calmer !' };
  }
  if (k === 'm_dare') {
    const strong = p.hp >= n.hp && (me.gear && me.gear.weapon && me.gear.weapon !== 'fists');
    if (strong && n.moral < 180) {
      e.op = Math.max(-100, (e.op | 0) - 12);
      setNpc(s, i, { bitFlags: n.bitFlags | FL.FLEE, moral: Math.max(0, n.moral - 25) });
      return { text: 'C\'est bon, c\'est bon ! Je ne veux pas d\'histoires avec toi.', close: true };
    }
    e.op = Math.max(-100, (e.op | 0) - 18);
    return { text: 'Tu crois m\'impressionner ? Tu te trompes de cible.' };
  }
  return null;
}

export function moreBeastChoices(s, i, d) {
  const e = s.ext[i] || {}, me = ext(s, s.playerIdx), out = [];
  out.push({ k: 'b_track', label: 'Observer / Pister' });
  if (d <= 3) out.push({ k: 'b_soothe', label: 'Apaiser / Caresser' });
  const fd = firstItem(me.inv, BEAST_FOOD);
  if (fd && d <= 4) out.push({ k: 'b_offer', label: 'Offrir (' + (foodFr(fd) || fd) + ')' });
  if (!e.tamed && !e.follow && d <= 5) out.push({ k: 'b_shoo', label: 'Effrayer sans combat' });
  return out;
}

export function moreBeastUse(s, idx, i, k) {
  if (!k || !k.startsWith('b_')) return null;
  const n = getNpc(s, i, N), p = getNpc(s, idx, P), e = ext(s, i), me = ext(s, idx);
  const v = n.beastVar & 3, sp = e.kind || BEAST_KIND[v] || 'wolf', fr = BEAST_FR[v] || sp;
  if (k === 'b_track') {
    updateFieldGuide(s, sp, 1);
    const den = e.den ? ' Sa tanière semble ' + dirTo(p.gridX, p.gridY, e.den[0], e.den[1]) + '.' : '';
    const mood = n.hunger > 140 ? 'affamée' : e.calm > s.tick ? 'apaisée' : 'sur ses gardes';
    return { ok: true, text: fr + ' (' + mood + ', ' + n.hp + '/' + n.maxHp + ' PV).' + den };
  }
  if (k === 'b_soothe') {
    e.calm = Math.max(e.calm | 0, s.tick + 500);
    setNpc(s, i, { bitFlags: n.bitFlags & ~FL.HOSTILE, moral: Math.min(255, n.moral + 6) });
    return { ok: true, text: 'Tu parles doucement au ' + fr.toLowerCase() + ' : ses oreilles s\'apaisent.' };
  }
  if (k === 'b_offer') {
    const fd = firstItem(me.inv, BEAST_FOOD);
    if (!fd) return { ok: false, text: 'Tu n\'as rien à lui offrir.' };
    const info = tameInfo(s, i);
    if (info && info.food) return feedWild(s, idx, i);
    me.inv[fd]--;
    e.calm = Math.max(e.calm | 0, s.tick + 900);
    setNpc(s, i, { hunger: Math.max(0, n.hunger - 90), bitFlags: n.bitFlags & ~FL.HOSTILE });
    return { ok: true, text: 'La bête renifle ton offrande et se calme.', clip: 'loot_chest' };
  }
  if (k === 'b_shoo') {
    emitSound(s, p.gridX, p.gridY, 9, 'shout', idx);
    const dx = Math.sign(n.gridX - p.gridX) || 1, dy = Math.sign(n.gridY - p.gridY) || 0;
    setNpc(s, i, { bitFlags: (n.bitFlags | FL.FLEE) & ~FL.HOSTILE, gridX: n.gridX + dx, gridY: n.gridY + dy });
    return { ok: true, text: 'Tu pousses un cri sec : le ' + fr.toLowerCase() + ' détale sans combattre.' };
  }
  return null;
}

export function findMobAction(s, p) {
  if (s.combat) return null;
  let best = null, bd = 99;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N), f = n.bitFlags;
    if (!(f & FL.ALIVE) || f & FL.CARCASS || f & FL.BEAST || !(f & FL.HOSTILE)) continue;
    const e = s.ext[i] || {};
    if (e.follow || e.calm > s.tick) continue;
    const d = cheb(n, p);
    if (d <= 6 && d < bd) {
      bd = d;
      const isHuman = e.kind !== 'ghoul';
      const menu = [
        { k: 'mob_gauge', label: 'Observer / Jauger' },
        { k: 'mob_distract', label: 'Distraire (caillou / appât)' },
        { k: 'mob_intimidate', label: 'Provoquer / Intimider' },
      ];
      if (isHuman) menu.push({ k: 'mob_parley', label: 'Parlementer (15 cuivres)' });
      best = { kind: 'mob', sub: 'mob_gauge', idx: i, x: n.gridX, y: n.gridY, dist: d, label: 'Jauger / Agir', name: e.kind === 'ghoul' ? 'Goule' : 'Ennemi', menu };
    }
  }
  return best;
}

export function useMob(s, idx, it, opt) {
  const i = it.idx, k = opt || it.sub || 'mob_gauge';
  const n = getNpc(s, i, N), p = getNpc(s, idx, P), e = ext(s, i), me = ext(s, idx);
  if (!(n.bitFlags & FL.ALIVE)) return { ok: false, text: 'Déjà neutralisé.' };
  if (k === 'mob_gauge') {
    const weak = n.hp < n.maxHp * 0.5 ? 'blessé' : n.moral < 90 ? 'fébrile' : e.kind === 'ghoul' ? 'craint le feu' : 'vigilant';
    const role = e.mobRole ? ' (' + e.mobRole + ')' : '';
    return { ok: true, text: 'Observation' + role + ' : ' + n.hp + '/' + n.maxHp + ' PV, moral ' + n.moral + ', état ' + weak + '.' };
  }
  if (k === 'mob_distract') {
    const dx = Math.sign(n.gridY - p.gridY) || 1, dy = -Math.sign(n.gridX - p.gridX) || 1;
    const tx = n.gridX + dx * 3, ty = n.gridY + dy * 3;
    emitSound(s, tx, ty, 10, 'distract', -1);
    setFacing(s, i, tx - n.gridX, ty - n.gridY);
    e.calm = Math.max(e.calm | 0, s.tick + 120);
    return { ok: true, text: 'Tu lances un caillou à l\'écart : l\'ennemi détourne le regard vers le bruit.' };
  }
  if (k === 'mob_intimidate') {
    const armed = me.gear && me.gear.weapon && me.gear.weapon !== 'fists';
    const win = (p.hp >= n.hp * 0.9 && armed) || n.hp < n.maxHp * 0.45 || n.moral < 80;
    if (win) {
      e.calm = s.tick + 600;
      setNpc(s, i, { bitFlags: (n.bitFlags | FL.FLEE) & ~FL.HOSTILE, moral: Math.max(0, n.moral - 40) });
      return { ok: true, text: 'Ton assurance le fait reculer : il renonce au combat et détale.' };
    }
    setNpc(s, i, { moral: Math.min(255, n.moral + 15) });
    return { ok: true, text: 'Il serre son arme sans ciller : l\'intimidation échoue.' };
  }
  if (k === 'mob_parley') {
    const toll = 15;
    if (p.copper < toll) return { ok: false, text: 'Il exige ' + toll + ' cuivres pour te laisser passer.' };
    setNpc(s, idx, { copper: p.copper - toll });
    setNpc(s, i, { copper: n.copper + toll, bitFlags: n.bitFlags & ~FL.HOSTILE });
    e.calm = s.tick + 1500;
    return { ok: true, text: 'Tu glisses ' + toll + ' cuivres : la bande te laisse passer sans coup férir.' };
  }
  return { ok: false, text: '' };
}
