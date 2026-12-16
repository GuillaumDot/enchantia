// www/src/settle_marks.js — Points remarquables (pur, settle_grid seul) : ce que l'on repère de loin et vers quoi l'on marche, à la Zelda
// Breath of the Wild. Vieilles tours de guet sur les sommets (du haut, on découvre le pays : mark_view.js), Grand Chêne seul au
// milieu d'un pré, Arche des Géants sur la roche, Colosse de pierre d'un roi oublié, Pierre-Levée sur une butte, Saule des Noyés dans le
// marais. Personne n'y vit : ce sont des lieux (carte, poteaux indicateurs, clairière), pas des camps. Chaque partie les pose ailleurs
// (settle_sites.place : want = ce que le pays doit offrir, ok = ce que le nom promet, loin des routes) ; les pièces sont à grande
// échelle (gfx_town les pose entières et les montre de plus loin) et un grand décor bloque plus d'une case (town_solid.js).
import { TC, hf, disk } from './settle_grid.js';

// mk : forme ; names : un nom par partie ; want / ok : le pays (settle_pick.wants, pickCamp.ok)
export const MARKS = [
  { key: 'tourvents', kind: 'mark', mk: 'tower', names: ['Tour des Vents', 'Vieille Tour', 'Tour Brisée'], by: ['rochefer', 'sylve'], out: 50, r: 3, amb: 0, want: { hill: 3, rock: 0.5 }, ok: 'summit' },
  { key: 'tourguet', kind: 'mark', mk: 'tower', names: ['Tour du Guetteur', 'Tour des Corbeaux', 'Tour de la Veille'], by: ['saules', 'boisjoli', 'havre'], out: 40, r: 3, amb: 0, want: { hill: 3 }, ok: 'summit' },
  { key: 'grandchene', kind: 'mark', mk: 'tree', names: ['Grand Chêne', 'Arbre-Mère', 'Chêne des Pendus'], by: ['brumeval', 'moulin'], out: 26, r: 3, amb: 0, want: { meadow: 3 }, ok: 'meadow' },
  { key: 'arche', kind: 'mark', mk: 'arch', names: ['Arche des Géants', 'Porte du Ciel', 'Arche Brisée'], by: ['cendres', 'gardebrume'], out: 30, r: 3, amb: 0, want: { rock: 2, hill: 1 }, ok: 'rock' },
  { key: 'colosse', kind: 'mark', mk: 'colossus', names: ['Colosse de pierre', 'Roi de Pierre', 'Géant de la lande'], by: ['havre', 'tourbe'], out: 30, r: 4, amb: 0, want: { meadow: 1, hill: 1.5 } },
  { key: 'pierre', kind: 'mark', mk: 'spire', names: ['Pierre-Levée', 'Aiguille du Diable', 'Menhir des Fées'], by: ['ruchers', 'croix', 'carrefour'], out: 24, r: 3, amb: 0, want: { hill: 3 }, ok: 'summit' },
  { key: 'noyes', kind: 'mark', mk: 'drowned', names: ['Saule des Noyés', 'Arbre aux Âmes', 'Vieux Pendu'], by: ['tourbe', 'moulin'], out: 30, r: 3, amb: 0, want: { bog: 3 }, ok: 'bog' }
];
export const MARK_FR = Object.freeze({ tower: 'une tour de guet', tree: 'un arbre immense', arch: 'une arche de pierre', colossus: 'une statue colossale', spire: 'une pierre levée', drowned: 'un arbre mort' });

// h = outils de settle_sites (P décor) ; a : orientation tirée par la graine ; S : grande échelle (sx > 1.3 : pièce entière, gfx_town)
export const MARK_BUILD = {
  mark(t, roads, h) {
    t.name = t.names[Math.floor(hf(t.id, 0x3a1, 4) * t.names.length)]; delete t.names;
    const a = hf(t.id, 0x3a2) * 6.2832, c = Math.cos(a), s = Math.sin(a), P = (k, u, v, rot = a, sx = 1) => h.P(t, k, t.x + c * u - s * v, t.y + s * u + c * v, rot, sx);
    disk(t.x, t.y, 1.2, TC.PLAZA); SHAPE[t.mk](P, a, t);
  }
};
const SHAPE = {
  tower(P, a) { // tour de guet ruinée sur le sommet : brasier froid au pied, gravats, colonne tombée
    P('watchtower_z2', 0, 0, a, 1.7); P('brazier_ruin', 2.2, 0.6, a); P('rubble_pile', -1.8, 1.6, a + 1, 1.2); P('rubble_pile', 1.2, -2.2, a + 2); P('pillar_broken', -2.4, -1.2, a + 1.3, 1.4);
  },
  tree(P, a) { // un seul arbre, immense, au milieu du pré : racines, champignons, pierre d'offrandes
    P('tree_oak_02', 0, 0, a, 2.6); P('log_fallen_01', 2.6, 1.4, a + 0.8, 1.3); P('pillar_broken', -2.2, 1.8, a, 0.8);
    for (let i = 0; i < 3; i++) P('mushroom_cluster_01', -1.6 + i * 1.4, -2.2 + (i & 1) * 0.6, i, 1.4);
  },
  arch(P, a) { // arche de géants sur la roche, piliers rompus de part et d'autre, éboulis
    P('archway_stone', 0, 0, a, 2.4); P('pillar_broken', 0.4, 2.8, a, 2); P('pillar_broken', -0.3, -2.9, a + 0.6, 1.6); P('rubble_pile', 2.2, -1.4, a, 1.3); P('rock_large', -2.4, 1.2, a, 0.8);
  },
  colossus(P, a) { // statue colossale d'un roi oublié, sa lance brisée (pilier), éboulis du socle
    P('statue_broken', 0, 0, a + 1.57, 3.2); P('pillar_broken', 3, 0.8, a, 1.8); P('rubble_pile', -2.6, -1.4, a, 1.5); P('rubble_pile', 1.4, 2.6, a + 2, 1.1); P('tombstone_01', -1.8, 2.4, a);
  },
  spire(P, a) { // aiguille de pierre levée sur sa butte, autel au pied, deux braseros
    P('pillar_broken', 0, 0, a, 3.4); P('shrine_z1', 0, 1.8, a); P('brazier_ruin', -1.4, 2.2, a); P('brazier_ruin', 1.4, 2.2, a); P('rubble_pile', 1.8, -1.4, a, 0.9);
  },
  drowned(P, a) { // saule mort géant dans le marais, roseaux, stèles penchées
    P('dead_tree_swamp', 0, 0, a, 2.8); P('reeds_01', 1.8, 1.2, a); P('reeds_01', -1.6, -1.8, a + 1); P('tombstone_01', -1.8, 1.4, a + 0.3); P('tombstone_01', 2, -1.6, a - 0.4);
  }
};
