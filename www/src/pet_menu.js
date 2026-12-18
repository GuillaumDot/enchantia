// www/src/pet_menu.js — Ce qu'on peut faire avec sa bête domptée, selon son espèce (pur, 0 DOM/Three/aléa). Branché dans le menu de la bête
// (interact_beast.findBeastAction.more / useBeast.more) : la nourrir de ce que mange son espèce (le sanglier ses navets, l'ours son
// poisson, le cerf son foin), lancer le bâton au loup et au renard, jouer avec le petit, rassurer le cerf qui tremble, envoyer le
// chasseur au lièvre (il le dévore s'il a faim, sinon il le rapporte), envoyer l'ours pêcher. Le lien grandit (taming.bondAdd).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { sendOn, nearKind } from './mate_go.js';
import { smallAt, huntSmall } from './small_life.js';
import { takeFish } from './fish_stock.js';
import { tameInfo, speciesOf, tamedName, bondAdd, BOND, STAGE_FR } from './taming.js';
import { itemName } from './interact_env.js';
import { petState, petAskOf, petClose, petFood, petEat, HUNT, PLAY } from './pet_life.js';
import { petDo } from './pet_lines.js';
import { findBeastAction, useBeast } from './interact_beast.js';
import { stepBody } from './body.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
const nm = (s, i) => tamedName(getNpc(s, i, N));
const act = (s, i, k, text) => { s.events.push({ t: 'pet_act', idx: i, k, text, tick: s.tick }); return { ok: true }; };

// Les gestes de plus pour la bête i (au contact) : [{ k, label }], deux au plus.
export function petMenu(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, sp = speciesOf(n, e), x = tameInfo(s, i), q = petAskOf(s, i), T = petState(s), now = clock(s), out = [];
  if (x && !x.food) { const f = petFood(s, i); if (f) out.push({ k: 'pfeed', label: `Nourrir (${itemName(f)})` }); }
  if (q && q.k === 'fear') out.push({ k: 'pcalm', label: 'Rassurer ' + nm(s, i) });
  if (out.length < 2 && T.played[i] !== s.day && (PLAY.has(sp) || (n.stage | 0) === 0 || (q && q.k === 'play'))) out.push({ k: 'pplay', label: PLAY.has(sp) ? 'Lancer le bâton' : 'Jouer avec ' + nm(s, i) });
  if (out.length < 2 && HUNT.has(sp) && !((T.cd[i + ':hunt'] | 0) > now) && smallAt(s, n.gridX, n.gridY).hare >= 0.1) out.push({ k: 'phunt', label: 'Va chasser !' });
  if (out.length < 2 && sp === 'bear' && !((T.cd[i + ':fish'] | 0) > now) && nearKind(s, n.gridX, n.gridY, 'water', 9)) out.push({ k: 'pfish', label: 'Va pêcher !' });
  return out;
}

function hunted(s, a, g) { // au bout de la course : le lièvre, s'il y en a
  const n = getNpc(s, a, N), share = smallAt(s, g.x, g.y).hare, ok = ((hash2D(a, clock(s), (s.seed | 0) ^ 0x7e7) >>> 0) % 100) < 30 + share * 70;
  if (!ok) return act(s, a, 'hunt', petDo('huntNo', nm(s, a)));
  huntSmall(s, g.x, g.y, 1); bondAdd(s, a, BOND.hunt);
  if (n.hunger > 80) { setNpc(s, a, { hunger: Math.max(0, n.hunger - 70) }); petClose(s, a); return act(s, a, 'hunt', petDo('huntOk', nm(s, a)) + ' Il n\'en reste rien.'); }
  const v = s.ext[s.playerIdx].inv; v.meat = (v.meat | 0) + 1;
  return act(s, a, 'hunt', petDo('huntOk', nm(s, a)) + ' Le lièvre est à tes pieds.');
}
function fished(s, a, g) {
  const n = getNpc(s, a, N); if (!takeFish(s, g.x, g.y, 1)) return act(s, a, 'fish', `${nm(s, a)} sort de l'eau, bredouille.`);
  if (n.hunger > 80) { setNpc(s, a, { hunger: Math.max(0, n.hunger - 80) }); petClose(s, a); return act(s, a, 'fish', `${nm(s, a)} attrape un poisson et le dévore sur la berge.`); }
  const v = s.ext[s.playerIdx].inv; v.fish = (v.fish | 0) + 1; bondAdd(s, a, BOND.hunt);
  return act(s, a, 'fish', `${nm(s, a)} rapporte un poisson qui frétille encore.`);
}

// Le geste o sur la bête i. { ok, text } ; null : ce n'est pas un des siens (le menu ordinaire s'en charge).
export function petUse(s, hero, i, o) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, T = petState(s), now = clock(s);
  if (o === 'pfeed') {
    const f = petFood(s, i, hero); if (!f) return { ok: false, text: `Tu n'as rien pour ${nm(s, i)}.` };
    const v = s.ext[hero].inv; v[f]--; if (!v[f]) delete v[f];
    const first = e.fed !== s.day, was = e.tamed | 0; e.fed = s.day; setNpc(s, i, { hp: Math.min(n.maxHp, n.hp + Math.ceil(n.maxHp * 0.2)), hunger: 0 }); petClose(s, i);
    const st = bondAdd(s, i, first ? BOND.feed : BOND.snack, hero);
    return { ok: true, clip: 'loot_chest', text: `${nm(s, i)} mange ${itemName(f) === 'foin' ? 'le foin' : itemName(f)} dans ta main. Lien ${e.bond | 0} / ${BOND.apex}` + (st > was ? ` — ${STAGE_FR[st]} !` : '') };
  }
  if (o === 'pplay') {
    T.played[i] = s.day; const p = getNpc(s, hero, P); setNpc(s, hero, { moral: Math.min(255, p.moral + 8), fatigue: Math.min(255, p.fatigue + 4) });
    bondAdd(s, i, 2, hero); if (petAskOf(s, i) && petAskOf(s, i).k === 'play') petClose(s, i);
    return { ok: true, text: petDo('play', nm(s, i), hash2D(i, s.day | 0, s.seed | 0)) };
  }
  if (o === 'pcalm') { petClose(s, i); bondAdd(s, i, 2, hero); return { ok: true, clip: 'loot_chest', text: petDo('calm', nm(s, i)) }; }
  if (o === 'phunt') {
    const a = ((hash2D(i, now, s.seed | 0) >>> 0) % 8) * Math.PI / 4, x = n.gridX + Math.round(Math.cos(a) * 5), y = n.gridY + Math.round(Math.sin(a) * 5);
    if (!sendOn(s, i, 'hunt', x, y, { life: 20, act: hunted })) return { ok: false, text: `${nm(s, i)} ne t'écoute pas, là.` };
    T.cd[i + ':hunt'] = now + 180; return { ok: true, text: petDo('hunt', nm(s, i)) };
  }
  if (o === 'pfish') {
    const w = nearKind(s, n.gridX, n.gridY, 'water', 9); if (!w || !sendOn(s, i, 'fish', w[0], w[1], { life: 20, act: fished })) return { ok: false, text: `${nm(s, i)} ne veut pas se mouiller.` };
    T.cd[i + ':fish'] = now + 180; return { ok: true, text: petDo('fish', nm(s, i)) };
  }
  return null;
}

// Branché une fois (sim_core.installSim).
export function installPetMenu() { findBeastAction.more = petMenu; useBeast.more = petUse; stepBody.pet = petEat; } // chaque heure, la bête mange selon son espèce (pet_life.js)
