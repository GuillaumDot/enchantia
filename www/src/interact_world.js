// www/src/interact_world.js — Les gestes du monde vivant (pur, 0 DOM/Three/aléa) : jeter un seau sur une maison en feu, pousser une
// épave hors de la route ou en tirer du bois, jauger le chargement d'un attelage, lire les traces dans la neige ou la boue, réparer
// une maison délabrée, acheter l'acte d'une maison vide. findWorldAction propose (gameplay.findInteraction), useWorld exécute.
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { readTracks, trackText } from './tracks.js';
import { GOOD_FR } from './economy.js';
import { cartAt, cartsOf, stepCarts } from './caravan.js';
import { blazeNear, douse } from './fire.js';
import { lotNear, repairLot, buyDeed, ENTROPY } from './entropy.js';
import { coinText } from './money.js';
import { cartLook, cartUse } from './cart_jobs.js'; import { careMenu } from './cart_hands.js';
import { pullText } from './cart_load.js';
import { signNear, readSign } from './lgd_trail.js';
import { PRIO } from './act_rank.js';
import { useSite } from './work_use.js'; import { yardAt, useYard } from './yard_use.js'; import { courtNear, pickCourt } from './backyard.js';

const N = {}, NAME = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t.name]));
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cargo = (c) => Object.keys(c.g).filter((k) => c.g[k] >= 1).map((k) => `${Math.floor(c.g[k])} ${GOOD_FR[k]}`).join(', ');

// Geste du monde à portée du héros p : { kind: 'world', sub, label, x, y, menu, text, urgent } ou null. urgent : passe avant tout le reste.
export function findWorldAction(s, p) {
  const b = blazeNear(s, p.gridX, p.gridY, 3);
  if (b) return { kind: 'world', sub: 'douse', label: 'Jeter un seau', x: b.x, y: b.y, urgent: true, key: b.key };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const c = cartAt(s, p.gridX + dx, p.gridY + dy); if (!c) continue;
    if (c.st === 2) return { kind: 'world', sub: 'wreck', label: 'Épave …', x: c.cx, y: c.cy, id: c.id, text: `Une charrette abandonnée${c.off ? ' sur le bas-côté' : ' en travers de la route'}. ${c.ok ? 'Remise en état : il ne lui manque qu\'un cheval.' : `Le bois ${c.rot > 4 ? 'est pourri aux trois quarts' : c.rot > 1 ? 'commence à pourrir' : 'est encore sain'}.`}`,
      menu: [...careMenu(s, c), ...(c.off ? [] : [{ k: 'push', label: 'Pousser sur le bas-côté' }]), { k: 'salvage', label: 'Démonter (planches)' }, { k: 'leave', label: 'Laisser' }] };
    return { kind: 'world', sub: 'cart', label: 'Attelage', x: c.cx, y: c.cy, id: c.id, ...cartLook(s, c) }; // sans meneur, endormi ou enlisé : jauger, pousser, fouiller (cart_jobs.js)
  }
  const L = lotNear(s, p.gridX, p.gridY, 1.5);
  if (L && !L.loc && (L.owned || !L.people || L.stage > 0)) {
    const menu = [{ k: 'look', label: 'Examiner' }], need = Math.ceil(L.wear / ENTROPY.plank);
    if (L.wear >= 1) menu.push({ k: 'mend', label: `Réparer (${need} planche${need > 1 ? 's' : ''})` });
    menu.push(...useSite.menu(s, L)); // bâtir, fouiller les gravats, abattre (work_use.js)
    if (!L.owned && !L.people) menu.push({ k: 'deed', label: `Acheter l'acte (${L.price} c)` });
    return { kind: 'world', sub: 'lot', label: L.owned ? 'Ta maison …' : L.stage === 3 ? 'Ruine …' : 'Maison vide …', x: L.x, y: L.y, key: L.key, menu, text: lotText(L) };
  }
  const yd = yardAt(s, p); if (yd) return yd; // la réserve du bourg
  const ct = courtNear(s, p.gridX, p.gridY); if (ct && ct.q.o === s.playerIdx && ct.C.stage > 1) return { kind: 'world', sub: 'court', label: 'Cueillir', x: p.gridX, y: p.gridY, id: ct.q.i };
  const sg = signNear(s, p.gridX, p.gridY); if (sg) return { kind: 'world', sub: 'spoor', label: 'Examiner', x: sg.r[0], y: sg.r[1], tier: PRIO.use }; // le signe d'une bête légendaire (lgd_trail.js), avant le bois mort et l'arbre d'à côté
  if (readTracks(s, p.gridX, p.gridY, 3).length) return { kind: 'world', sub: 'tracks', label: 'Lire les traces', x: p.gridX, y: p.gridY, tier: PRIO.world + 1 }; // après cueillir, boire, ramasser : ce bouton est leur seul accès
  return null;
}

const lotText = (L) => `Maison ${L.fr}${L.owned ? ', à toi' : L.people ? '' : ', vide'} (${L.name}).${L.stage === 3 ? ' Il n\'en reste que des murs.' : L.stage === 2 ? ' Le toit prend l\'eau.' : ''}`;

// Exécute le geste (opt = choix du menu). Retourne { ok, text }.
export function useWorld(s, idx, it, opt) {
  const p = getNpc(s, idx, N), e = ext(s, idx);
  if (it.sub === 'douse') {
    const b = blazeNear(s, p.gridX, p.gridY, 4); if (!b) return { ok: false, text: 'Le feu est éteint.' };
    const r = douse(s, idx, b);
    return r.ok ? { ok: true, text: r.heat <= 0 ? 'Le dernier foyer s\'éteint dans un sifflement.' : `Tu jettes ton seau. ${b.chain ? 'La chaîne tient bon.' : 'Personne ne t\'aide.'}` } : { ok: false, text: r.reason === 'water' ? 'Pas de puits ni de mare ici : rien pour remplir un seau.' : 'Tes bras ne suivent plus.' };
  }
  if (it.sub === 'yard') return useYard(s, idx, it, opt);
  if (it.sub === 'court') { const c = courtNear(s, p.gridX, p.gridY); return c ? pickCourt(s, idx, c.q) : { ok: false, text: 'Trop loin.' }; }
  if (it.sub === 'spoor') return readSign(s, idx, it.x, it.y);
  if (it.sub === 'tracks') return { ok: true, text: trackText(readTracks(s, p.gridX, p.gridY, 4)) };
  if (it.sub === 'cart' || it.sub === 'wreck') {
    const c = cartsOf(s).find((q) => q.id === it.id); if (!c) return { ok: false, text: 'Il n\'y a plus rien.' };
    const cu = opt && (it.sub === 'cart' || /^(do:|hitch)/.test(opt)) ? cartUse(s, idx, c, opt) : null; if (cu) return cu;
    if (it.sub === 'cart') return { ok: true, text: `${cargo(c) ? 'Sous la bâche : ' + cargo(c) : 'La charrette roule à vide'}${c.to !== undefined && NAME[c.to] ? `. Elle ${c.st === 1 ? 'repartira pour' : 'roule vers'} ${NAME[c.to]}` : ''}. ${c.h >= 0 ? pullText.here(s, c) : 'Les brancards sont vides.'}` };
    if (opt === 'leave') return { ok: true, text: '' };
    if (opt === 'push') { const ok = stepCarts.shove(s, c, { x: p.gridX, y: p.gridY }); if (ok) setNpc(s, idx, { fatigue: Math.min(255, p.fatigue + 12), esteem: Math.min(255, p.esteem + 2) }); if (ok && c.rot >= 99) stepCarts.rot(s); return { ok, text: !ok ? 'Pas la place de la pousser.' : c.rot >= 99 ? 'Tu t\'arc-boutes : l\'épave bascule par-dessus le parapet et sombre. Le pont est libre.' : 'Tu t\'arc-boutes : l\'épave bascule sur le bas-côté. La route est libre.' }; }
    const n = Math.max(1, 4 - Math.floor(c.rot / 2)); e.inv.plank = (e.inv.plank | 0) + n; c.rot = 99; stepCarts.rot(s); // démontée : il ne reste rien
    return { ok: true, text: `+ ${n} planche${n > 1 ? 's' : ''}` };
  }
  if (it.sub === 'lot') {
    const L = lotNear(s, p.gridX, p.gridY, 2.5); if (!L || L.key !== it.key) return { ok: false, text: 'Trop loin.' };
    if (opt === 'mend') { const r = repairLot(s, idx, L.key); return r.ok ? { ok: true, text: r.wear < 1 ? 'Dernier clou planté : la maison est comme neuve.' : `Tu remplaces ${r.used} planche${r.used > 1 ? 's' : ''}. Il en faudrait encore ${Math.ceil(r.wear / ENTROPY.plank)}.` } : { ok: false, text: r.reason === 'materials' ? `Il te faut des planches (${r.need}).` : 'Rien à réparer.' }; }
    if (/^(raise|sift|raze)$/.test(opt || '')) return useSite.lot(s, idx, L, opt);
    if (opt === 'deed') { const r = buyDeed(s, idx, L.key); return r.ok ? { ok: true, text: `Acte signé pour ${coinText(r.price)}. Cette maison est à toi : les gardes du bourg veillent sur ton bien, et tu peux bâtir autour.` } : { ok: false, text: r.reason === 'copper' ? `L'acte coûte ${coinText(r.price)}.` : r.reason === 'lived' ? 'Quelqu\'un vit ici.' : 'Elle n\'est pas à vendre.' }; }
    return { ok: true, text: lotText(L) + (L.owned ? '' : L.people ? '' : ` L'acte se négocie à ${coinText(L.price)}.`) };
  }
  return { ok: false, text: '' };
}
