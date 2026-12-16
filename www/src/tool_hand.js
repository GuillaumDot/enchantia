// www/src/tool_hand.js — L'outil en main (pur, headless). Couper un arbre, faucher l'herbe, casser la roche, pêcher, dépecer :
// le geste n'a lieu que si l'outil est DANS LES MAINS de celui qui le fait, héros ou PNJ. Une arme qui sert d'outil compte
// (couteau, dague, hache d'arme) ; sinon l'outil tenu est ext.hand. Celui qui l'a au sac le prend d'abord en main (événement
// 'equip', slot 'hand'), puis travaille ; celui qui ne l'a pas ne fait rien. Les mêmes règles pour tous : rien ne sort de nulle part.

// Outil requis par geste : [motif de clé, nom affiché]
export const TOOLS = { chop: [/^(hatchet|axe_)/, 'une hache'], mine: [/^pickaxe/, 'une pioche'], gather: [/^(sickle|knife|dagger_)/, 'une serpe ou un couteau'],
  mow: [/^(sickle|scythe)/, 'une serpe ou une faux'], fish: [/^rod$/, 'une canne à pêche'], skin: [/^(knife|dagger)/, 'un couteau'] };

const has = (s, idx, e, k) => (e.inv && (e.inv[k] | 0) > 0) || (s.items || []).some((it) => it.owner === idx && it.key === k);

// Clé de l'outil tenu pour le geste `act` ; '' si le geste n'en demande pas ; null si les mains n'ont pas ce qu'il faut.
export function toolInHand(s, idx, act) {
  const T = TOOLS[act]; if (!T) return '';
  const e = s.ext[idx]; if (!e) return null;
  const w = e.gear && e.gear.weapon;
  if (w && T[0].test(w) && !e.bare) return w;
  if (e.hand && T[0].test(e.hand)) { if (has(s, idx, e, e.hand)) return e.hand; delete e.hand; } // vendu, perdu, volé : les mains sont vides
  return null;
}

// Outil possédé (en main, au sac ou objet forgé à soi) ; même convention.
export function toolOwned(s, idx, act) {
  const T = TOOLS[act]; if (!T) return '';
  const held = toolInHand(s, idx, act); if (held) return held;
  const e = s.ext[idx]; if (!e) return null;
  for (const k in e.inv || {}) if ((e.inv[k] | 0) > 0 && T[0].test(k)) return k;
  for (const it of s.items || []) if (it.owner === idx && T[0].test(it.key)) return it.key;
  return null;
}

// Prend l'outil en main s'il est au sac. { key, took } ou null. `took` : il a fallu le sortir (un geste de plus, visible).
export function gripTool(s, idx, act) {
  const held = toolInHand(s, idx, act); if (held !== null) return { key: held, took: false };
  const k = toolOwned(s, idx, act); if (!k) return null;
  s.ext[idx].hand = k;
  s.events.push({ t: 'equip', idx, slot: 'hand', key: k, tick: s.tick });
  return { key: k, took: true };
}

// Range l'outil (combat, mains prises ailleurs). Rend la clé rangée, ou ''.
export function stowTool(s, idx) {
  const e = s.ext[idx]; if (!e || !e.hand) return '';
  const k = e.hand; delete e.hand;
  s.events.push({ t: 'equip', idx, slot: 'hand', key: null, tick: s.tick });
  return k;
}
