# Brief Grok — Humains riggés modulaires (Enchantia v21)

But : remplacer le corps procédural (`www/src/gfx_human.js`) par un vrai humain skinné, sans casser le repli procédural ni le déterminisme.
Inspiration : Kenshi (silhouettes de métier, usure), Gothic (cuir, fourrures, plaques rouillées), Baldur's Gate (lisibilité en plongée).

## 1. Corps de base — `www/models/human_base_m.glb` et `human_base_f.glb`
- Y-up, +Z avant, 1 u = 1 m, pivot aux pieds, hauteur 1,80 m (H) / 1,70 m (F). 2 500 à 4 000 tris.
- **SkinnedMesh** avec squelette nommé exactement : `Hips, Spine, Chest, Neck, Head, UpperArm_L/R, LowerArm_L/R, Hand_L/R, UpperLeg_L/R, LowerLeg_L/R, Foot_L/R`.
- Sockets (Object3D vides, enfants des os) : `Socket_HandR` (Hand_R), `Socket_HandL` (Hand_L), `Socket_Back` (Chest), `Socket_Head` (Head), `Socket_Lantern` (Hips, côté droit).
- Morph targets (shape keys) : `Thin, Stocky, Tall, Fat, Athletic` (= `RIG_SPEC.morphTargets`), plus `Belly` et `Shoulders`.
- Couleurs : **vertex colors** en niveaux de gris + 1 attribut `_REGION` (0 peau, 1 haut, 2 bas, 3 bottes, 4 cheveux) pour la teinte par PNJ. Pas de texture.

## 2. Pièces modulaires (même squelette, skinnées sur les mêmes os)
`www/models/hm_{pièce}.glb`, une par fichier, 150 à 900 tris :
- Coiffes : `hood, cowl, kettle, nasal, horned, skullcap, fur, cap, straw, circlet, bandana`
- Cheveux : `short, long, pony, bun, topknot, wild` ; barbes : `full, short, mustache, goatee`
- Surcouches : `vest, tabard, apron, robe, rags, tunic` ; armures : `gambeson, mail, plate` (+ `pauldrons_leather`, `pauldrons_plate`, `greaves`)
- Capes : `cloak, cloak_fur` (1 os `Cape` supplémentaire, ressort géré par le code)
- Dos : `quiver, pack, bigpack, basket, satchel, bedroll`
- Outils (rigides, pour `Socket_HandR`) : `tool_staff, tool_hammer, tool_hoe, tool_lantern, tool_dagger, tool_mace, tool_stick`

Ces noms correspondent 1:1 aux champs du look (`www/src/npc_look.js`) : le code n'aura qu'à charger `hm_{look.head}.glb`, etc.

## 3. Clips d'animation (dans `human_base_*.glb`)
`idle, idle_breath, walk, run, limp_injured, attack_sword, attack_axe, attack_spear, attack_bow, cast_spell, guard, parry, flinch_front, flinch_back, flinch_side, death_fall_1..3, wake, forge_hammer, work_homemaker, sit_tavern, drink_potion, sleep_curled, flee_cower, loot_chest, carry_wounded`.
30 fps, en place (pas de root motion), boucles propres pour idle/walk/run/forge_hammer/work_homemaker.

## 4. Contraintes
- gltf-validator : 0 erreur. 1 matériau par fichier (`MeshStandard`, rugosité ≥ 0,6 sauf métal).
- Démembrement : chaque membre (`UpperArm_L`…) doit pouvoir être masqué en mettant l'échelle de l'os à 0 sans trou visible (capuchon de moignon dans le mesh).
- Création originale, aucun asset tiers ; CC0.
- Livrer aussi 1 capture de chaque pièce sur le corps de base.

## 5. Intégration côté code (après livraison)
`anim3d.js` : si `human_base_*.glb` est présent, cloner le SkinnedMesh (SkeletonUtils), appliquer les morphs depuis `bodyFat/bodyFitness`, attacher les pièces du look et piloter les clips via `AnimationMixer` ; sinon garder `buildHumanModel` (repli actuel).
