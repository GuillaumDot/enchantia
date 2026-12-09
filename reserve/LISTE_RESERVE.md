# LISTE DE LA RÉSERVE — `livrables/bloc2/reserve/models/`

Ces fichiers ne sont **pas chargés** par le jeu : il ne lit que `./models/{clé}.glb` pour les 57 clés du manifeste. Pour en utiliser un, renommez-le en `{clé}.glb` dans `www/models/`. Pour `beast_bear` et `beast_stag`, il faut aussi ajouter la clé dans `ASSET_MANIFEST` (côté code).

Familles : bâtiments 3, props 3, végétation 3, bêtes 3 (dont bear et stag), armes 3. La base mesh est à part.

| Fichier | Famille | Description | Remplace / complète | Tris | Ko |
|---|---|---|---|---:|---:|
| `base_mesh_humanoid.glb` | humanoïde | Base mesh RIG_SPEC V1, rigide, déplacé ici par le Chef ; inchangé | futur SkinnedMesh (anim3d.js:36-53) | 352 | 31.4 |
| `house_z1_01_v2.glb` | bâtiment | Maison étroite et haute (3,4 × 4,6 m), toit d'ardoise, cheminée coiffée, tas de bois, jardinières | house_z1_01 | 1332 | 76.9 |
| `house_z1_01_v3.glb` | bâtiment | Chaumière basse et large (4,6 × 3,6 m) avec appentis et bûcher latéral (l'appentis fait partie du toit escamotable) | house_z1_01 | 1376 | 78.9 |
| `tavern_z1_v2.glb` | bâtiment | Taverne plus longue (6,4 × 4,6 m), toit d'ardoise, enseigne à chaînes, banc extérieur | tavern_z1 | 1280 | 70.6 |
| `prop_barrel_v2.glb` | prop | Tonnelet couché sur chantier en bois, robinet en fer | prop_barrel | 808 | 54.5 |
| `prop_crate_v2.glb` | prop | Caisse ouverte remplie de paille et de pommes, couvercle posé contre elle | prop_crate | 1324 | 84.5 |
| `prop_cart_v2.glb` | prop | Charrette cassée : penchée sur un bloc, une roue tombée au sol | prop_cart | 1340 | 87.5 |
| `tree_pine_v2.glb` | végétation | Pin haut et élancé, 7 étages (1 mesh, 1 matériau, comme tree_pine) | tree_pine | 689 | 47.9 |
| `tree_pine_v3.glb` | végétation | Pin trapu, plus court (1 mesh, 1 matériau) | tree_pine | 431 | 31.1 |
| `tree_dead_01_v2.glb` | végétation | Arbre mort penché avec cavité, champignons, 5 racines | tree_dead_01 | 224 | 18.5 |
| `beast_bear.glb` | bête | Ours : masse, bosse d'épaules, longues griffes, crocs | nouvelle clé (main.js:58) | 832 | 54.3 |
| `beast_stag.glb` | bête | Cerf : bois ramifiés, sabots, miroir clair, collerette | nouvelle clé (main.js:58) | 1032 | 63.1 |
| `beast_wolf_v2.glb` | bête | Loup noir plus long et plus maigre, collerette, cicatrice | beast_wolf | 784 | 52.8 |
| `wpn_sword_v2.glb` | arme | Épée longue à deux mains : quillons inclinés, gouttière, fusée à 6 bagues | wpn_sword | 332 | 24.4 |
| `wpn_axe_v2.glb` | arme | Hache barbue à long manche, fil d'acier clair, rivets | wpn_axe | 168 | 12.8 |
| `wpn_spear_v2.glb` | arme | Épieu ailé (ailettes en fer), ligatures en cuir | wpn_spear | 164 | 12.7 |

Total : 16 fichiers, 801.9 Ko. Les règles de normalisation sont celles de la clé de base (toit escamotable, tree_pine en 1 mesh, etc.), contrôlées par le même script. Résultat : 0 erreur gltf-validator, tous les budgets respectés.

Source : création originale (`3d_src/build_models_v2.py`, dictionnaire `RESERVE`), sans aucun asset tiers ; CC0 proposée.
