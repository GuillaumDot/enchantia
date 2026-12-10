// www/src/ui_icons.js — Icônes d'objets en traits SVG (style gravure, teinte = matériau). Aucune image à charger.
const P = {
  sword: '<path d="M20 4l-1 4-9 9-3-3 9-9z"/><path d="M5.5 12.5l6 6M3.5 20.5l3.5-3.5"/>',
  dagger: '<path d="M18 6l-1 3-5 5-2-2 5-5z"/><path d="M7.5 10.5l6 6M5 19l3.5-3.5"/>',
  axe: '<path d="M4 21L15 8"/><path d="M12 5c3-3 8-1 9 4-3 2-6 1-8-1z"/>',
  mace: '<path d="M4 21l8.5-8.5"/><circle cx="15.5" cy="8.5" r="4"/><path d="M15.5 2.5v2M21.5 8.5h-2M19.8 4.2l-1.4 1.4"/>',
  spear: '<path d="M3 21L16 8"/><path d="M14 6l7-3-3 7-2 0-2-2z"/>',
  bow: '<path d="M5 3c9 1 15 7 16 16"/><path d="M5 3l16 16"/><path d="M3 13l10-2-2 10"/>',
  sling: '<path d="M5 3c3 6 5 10 7 13M19 3c-3 6-5 10-7 13"/><circle cx="12" cy="18.5" r="2.5"/>',
  fists: '<path d="M7 11V7.5a1.5 1.5 0 013 0V10M10 10V6a1.5 1.5 0 013 0v4M13 10V7a1.5 1.5 0 013 0v5c0 5-2 8-5 8s-5-2-5-5v-3a1.5 1.5 0 013 0"/>',
  gambeson: '<path d="M8 3L4 6l2 5v10h12V11l2-5-4-3-2 2h-4z"/><path d="M6 13h12M6 16h12M6 19h12"/>',
  leather: '<path d="M8 3L4 6l2 5v10h12V11l2-5-4-3-2 2h-4z"/><path d="M6 14h12M12 5v16"/>',
  mail: '<path d="M8 3L4 6l2 5v10h12V11l2-5-4-3-2 2h-4z"/><path d="M8 12h.01M12 12h.01M16 12h.01M10 15h.01M14 15h.01M8 18h.01M12 18h.01M16 18h.01" stroke-width="2.4"/>',
  plate: '<path d="M8 3L4 6l2 5v10h12V11l2-5-4-3-2 2h-4z"/><path d="M12 5v16M7 12c3 2 7 2 10 0"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M12 3v18M4.5 10h15"/>',
  helm: '<path d="M5 16c0-7 3-11 7-11s7 4 7 11v3H5z"/><path d="M12 10v9M5 14h14"/>',
  hood: '<path d="M4 21c0-10 3-17 8-17s8 7 8 17"/><path d="M9 21v-6a3 3 0 016 0v6"/>',
  food: '<path d="M3 15c0-5 4-8 9-8s9 3 9 8v3H3z"/><path d="M8 10.5l1 3M12 9.5v3M16 10.5l-1 3"/>',
  drink: '<path d="M5 7h11v13H5z"/><path d="M16 10h2a2 2 0 012 2v3a2 2 0 01-2 2h-2"/><path d="M5 7c0-2 2-3 5.5-3S16 5 16 7"/>',
  care: '<path d="M4.5 15.5l11-11a3.5 3.5 0 015 5l-11 11a3.5 3.5 0 01-5-5z"/><path d="M10 10h.01M14 14h.01M12 12h.01" stroke-width="2.4"/>',
  potion: '<path d="M10 3h4M10.5 3v5L6 14a4 4 0 003.5 6h5A4 4 0 0018 14l-4.5-6V3"/><path d="M7 14h10"/>',
  ammo: '<path d="M4 20L18 6M14 5h5v5M4 15l5 5M7 15l2 2"/>',
  build: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  trap: '<path d="M3 17h18"/><path d="M5 17l2-6 2 6 2-6 2 6 2-6 2 6 2-6 1 6"/><circle cx="12" cy="20" r="1"/>',
  material: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>'
};
export const MAT_COLOR = { wood: '#b08a5a', bronze: '#c98a4a', iron: '#a8acb2', steel: '#d6dce4', silver: '#e8e8f0', starsteel: '#8ab4ff', flesh: '#d8c8a4' };

export function iconSvg(id, mat) { // chaîne SVG 24x24 (trait), couleur du matériau ou or
  const c = MAT_COLOR[mat] || '#d8b878';
  return `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[id] || P.material}</svg>`;
}
