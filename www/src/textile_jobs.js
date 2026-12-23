// www/src/textile_jobs.js — Les métiers de l'étoffe (données seules, aucun import : lues par des modules qui se tiennent entre eux).
// Le tisserand (tisserande) fait l'étoffe avec la laine des prés et le lin des champs, le teinturier lui donne sa couleur, le tailleur
// (couturière) coupe et coud pour chacun (textile_day.js : l'ouvrage du jour ; textile_life.js : les clients ; textile_talk.js : le
// héros). Tout ce qu'un métier demande ailleurs est ici, un tableau par module qui le lit : gages, place chez le patron, tours de main,
// tâches, gestes, mots. Un métier de plus ici ne touche qu'une ligne là-bas, toujours en fin de liste (les rangs sont sauvegardés).
export const TX_JOBS = Object.freeze({ tailor: ['tailleur', 3, 3], weaver: ['tisserand', 4, 4], dyer: ['teinturier', 4, 4] }); // [nom, gage d'été, d'hiver] : le tailleur vit surtout de ses façons
// atelier du bourg (lot.craft, town_use.js) -> métier ; cuts : ce qu'on trouve sur l'étagère d'un tailleur
export const SHOPS = Object.freeze({ tailleur: 'tailor', tisserand: 'weaver', teinturier: 'dyer' });

export const TX = Object.freeze({
  fem: { tailleur: 'couturière', tisserand: 'tisserande', teinturier: 'teinturière' },
  // boss.POST : [bras, main (knack.FAM), rayon, rôle du commis]
  post: { tailor: [1, 'needle', 4, 'farmer'], weaver: [1, 'needle', 4, 'farmer'], dyer: [1, 'pot', 5, 'farmer'] },
  tech: {
    tailor: [['Le fil ciré', 'Passe ton fil sur la cire avant de l\'enfiler : il ne fait plus de nœuds, et la couture tient dix ans.', 30, ''],
      ['Couper dans le biais', 'Un habit coupé droit gêne le bras. Coupe la manche dans le biais, et ton client t\'oublie : c\'est le plus beau compliment.', 40, ''],
      ['Mesurer deux fois', 'On mesure deux fois, on coupe une. L\'étoffe, elle, ne repousse pas.', 50, '']],
    weaver: [['La chaîne tendue', 'Tout se joue avant de tisser : une chaîne bien tendue, et la toile se fait toute seule.', 30, ''],
      ['Le coup de peigne', 'Un coup sec du peigne, toujours le même. Trop mou, l\'étoffe bâille ; trop fort, elle gratte.', 40, ''],
      ['Fouler le drap', 'Le drap se foule à l\'eau chaude, longtemps. C\'est là qu\'il devient chaud et qu\'il boit la pluie.', 50, '']],
    dyer: [['Le bain de mordant', 'L\'alun d\'abord, la couleur ensuite. Sans mordant, ton rouge part à la première pluie.', 30, 'brew'],
      ['La guède qui verdit', 'Au sortir de la cuve, le bleu est vert. Attends : c\'est l\'air qui le fait bleu.', 40, ''],
      ['Deux bains pour un vert', 'Le vert n\'existe pas dans la cuve. Un bain de gaude, un bain de guède, et il vient tout seul.', 50, 'herbs']]
  },
  mis: {
    tailor: [['fetch', 'thread', 3, 'Trois bobines de fil : filées, achetées, peu m\'importe, mais avant ce soir.'], ['fetch', 'hide', 1, 'Une peau souple pour renforcer les coudes.']],
    weaver: [['fetch', 'wool', 2, 'Deux ballots de laine, et propres : le métier n\'attend pas.'], ['fetch', 'flax', 3, 'Trois bottes de lin. Sans fil, pas de toile.']],
    dyer: [['fetch', 'herb', 4, 'Quatre bottes de plantes pour la cuve : la garance et la gaude, si tu en trouves.'], ['fetch', 'berries', 3, 'Trois paniers de baies. Ça tache, et c\'est bien ce que je veux.'], ['fetch', 'branch', 4, 'Quatre branches : une cuve froide ne prend pas.']]
  },
  yes: { tailor: 'Les commandes s\'empilent. Si tu sais tenir une aiguille, je te prends.', weaver: 'Il faut deux bras de plus pour monter la chaîne. Viens.', dyer: 'Tu auras les mains bleues pendant un mois. Si ça ne te fait pas peur, je te prends.' },
  idle: { tailor: 'Plus un bout d\'étoffe au bourg : mes ciseaux dorment.', dyer: 'Plus une plante à mettre dans la cuve.' },
  where: { tailor: 'à l\'atelier de couture', weaver: 'au métier à tisser', dyer: 'à la teinturerie' },
  // talk_sense : [je …, il/elle …] ; but du moment [clé, phrase]
  say: { tailor: ['je coupe et je couds', 'coupe et coud les habits du bourg'], weaver: ['je tisse', 'tisse la laine et le lin'], dyer: ['je teins les étoffes', 'teint les étoffes'] },
  goal: { tailor: ['cloth', 'J\'ai des habits à finir : tout le bourg passe par mes mains, tôt ou tard.'], weaver: ['cloth', 'La navette ne s\'arrête pas : il faut de l\'étoffe pour l\'hiver.'], dyer: ['cloth', 'Je surveille la cuve. Un bain trop long, et le rouge tourne au brun.'] },
  why: { tailor: 'il n\'y a plus d\'étoffe au bourg', dyer: 'je n\'ai plus de plantes pour mes cuves' },
  // gestes (clips_trade.js) et outil du métier (abord.js)
  work: { tailor: ['sew', 'measure_cloth', 'sew', 'fold_cloth'], weaver: ['weave', 'spin_wool', 'fold_cloth', 'carry'], dyer: ['stir_vat', 'wash', 'hang_herbs', 'fold_cloth'] },
  tool: { tailor: /^(prop_tailor|int_table|int_bench|laundry_line|prop_crate)/, weaver: /^(prop_loom|laundry_line|int_bench|prop_crate)/, dyer: /^(prop_dye_vat|laundry_line|prop_barrel)/ },
  quota: { tailor: ['cloth'], weaver: ['cloth'], dyer: ['herb', 'wood'] }, rank: { tailor: 4, weaver: 3, dyer: 3 },
  att: { tailor: 8, weaver: 7, dyer: 7 }, hand: { tailor: 'needle', weaver: 'needle', dyer: 'pot' }, mine: { tailor: 'mes ciseaux', weaver: 'mon métier à tisser', dyer: 'mes cuves' },
  mats: { tailor: ['wool', 'hide', 'pelt'], weaver: ['wool'], dyer: ['herb', 'berries'] }, make: { weaver: [['wool', 1]] },
  // signs : richesse de base ; taches [couleur, poids par zone, poudre, force] ; ce qu'un regard lit
  rich: { tailor: 2.2, weaver: 1.6, dyer: 1.7 },
  stain: { dyer: { c: 0x2a3a6a, z: [0.35, 1, 0.3, 0.05], pw: 0, k: 0.75 }, weaver: { c: 0xc8bea8, z: [0.5, 0.4, 0.2, 0.2], pw: 1, k: 0.35 } },
  mark: { dyer: 'les mains bleues de la cuve', weaver: 'des brins de laine', tailor: 'des bouts de fil' }
});
