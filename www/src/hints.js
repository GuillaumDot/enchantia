// www/src/hints.js — Micro-indices gravés (pur, headless). Zéro pop-up bloquant : une ligne, une seule fois, à la première rencontre
// d'un système (se déplacer, combattre, saigner, avoir faim, la nuit, parler, ouvrir une fenêtre). Ce qui a été vu tient sur un
// entier (s.settings.seen, un bit par indice) : quelques octets dans la sauvegarde. Réglages > « Revoir les indices » le remet à zéro.
export const HINTS = Object.freeze({
  begin: [0, 'Pouce gauche pour marcher. Touchez ce que vous voulez atteindre.'],
  fight: [1, 'Un toucher montre le coup et sa chance. Un second le porte.'],
  wound: [2, 'Vous saignez. Un bandage arrête le sang : il est dans votre sac.'],
  window: [3, 'Un livre à quatre signets. Glissez le doigt pour tourner la page.'],
  talk: [4, 'Les gens se souviennent de ce que vous leur faites.'],
  thirst: [5, 'La gorge brûle. Un puits, une rivière, la gourde : buvez, et remplissez-la.'],
  hunger: [6, 'Le ventre crie. Mangez avant que les forces vous quittent.'],
  cold: [7, 'Vous grelottez. Rapprochez-vous d\'une flamme.'],
  tired: [8, 'Les jambes lourdes. Dormir répare ce que le pain ne répare pas.'],
  night: [9, 'La nuit tombe. Un feu ou un toit, sinon le froid décide.']
});
const WHEN = [ // du plus pressant au moins pressant ; p = état chaud du héros, f = { talk, win }
  ['fight', (s) => !!s.combat], ['wound', (s, p) => p.hp > 0 && p.hp < p.maxHp * 0.6], ['window', (s, p, f) => !!f.win], ['talk', (s, p, f) => !!f.talk],
  ['thirst', (s, p) => p.thirst > 170], ['hunger', (s, p) => p.hunger > 170], ['cold', (s, p) => p.cold > 150], ['tired', (s, p) => p.fatigue > 190],
  ['night', (s) => s.minute >= 1170 && s.minute < 1290], ['begin', () => true]
];

export function hintSeen(s, key) { const h = HINTS[key]; return !h || !!((s.settings.seen | 0) & (1 << h[0])); }

// Texte de l'indice s'il n'a jamais été montré (et le marque vu), sinon ''.
export function hintOnce(s, key) {
  if (hintSeen(s, key)) return '';
  s.settings.seen = (s.settings.seen | 0) | (1 << HINTS[key][0]);
  return HINTS[key][1];
}

// Premier indice dû et jamais vu pour la situation présente, '' sinon. À appeler quelques fois par seconde, pas par image.
export function hintDue(s, p, f = {}) {
  if (s.settings.hints === false) return '';
  for (const [k, when] of WHEN) if (!hintSeen(s, k) && when(s, p, f)) return hintOnce(s, k);
  return '';
}
