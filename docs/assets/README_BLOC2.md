# Enchantia — Bloc 2 V2 (modèles .glb), avec anim_clips V2 (Bloc 3A)

Passe V2, livrée le 9 décembre 2026 (heure de Paris). Code de référence : GuillaumDot/enchantia, commit 6b803b3, lu en lecture seule ; aucune modification du dépôt. La V1 complète (glb, JSON, générateurs, rapport) est sauvegardée dans `/workspace/enchantia/3d_src/v1_backup/`.

## Contenu
- `www/models/{clé}.glb` : **57 fichiers = les 57 clés de `ASSET_MANIFEST`** (asset_manifest.js:9-28), sans aucun fichier en trop. Détail dans `www/models/LISTE_MODELES.md`.
- `reserve/models/` : fichiers **non chargés** par le jeu. On y trouve `base_mesh_humanoid.glb` (V1, déplacé par le Chef), 13 variantes `{clé}_v2` / `_v3` et 2 nouvelles bêtes, `beast_bear` et `beast_stag`. Liste : `reserve/LISTE_RESERVE.md`.
- `TABLEAU_POIDS_V2.md` : tris et Ko, V1 et V2, clé par clé, avec les totaux.
- `planches/comparatif_v1_v2.png` : les 57 clés, V1 à gauche et V2 à droite, même caméra et même éclairage. Les planches orthographiques V1 (prothèses, base mesh) sont inchangées.
- `scripts/normalize_glb.py` : normalisation batch Blender, mise à jour V2 (usure en vertex colors).
- Bloc 3A, dans `../bloc3/www/assets/` : `anim_clips.json` en V2 (33 clips, 223 clés contre 121 en V1). `morph_presets.json` et `combat_text_styles.json` n'ont pas été touchés.

## Ce qui change en V2
- **Silhouettes plus riches.**
  - Chanfreins sur les arêtes vives des pièces en boîte.
  - Planches disjointes (portes, sols, plateaux, portail, ridelles).
  - Assises de pierres irrégulières (murs, tours, piles).
  - Rivets et clous sur les ferrures.
  - Formes secondaires par clé : sangles et boucles, cerclages, rayons et moyeux, chaînes, outils de forge, herbes séchées, lierre, champignons, griffes, crocs, touffes de poil, bois de cerf, gouttières de lame, bagues de fusée...
- **Matériaux séparés.**
  - Hors tree_pine et bâtiments, chaque modèle garde ses matériaux.
  - Les pièces métalliques portent `iron` / `metal` / `steel` / `mail` / `plate` dans le nom du matériau ; le code les détecte (regex asset_manifest.js:41).
  - Les pièces qui se balancent portent `leaf` / `leaves` / `cloth` / `banner` dans le nom de l'objet (regex :46). Exemples : `ivy_leaves`, `valance_cloth`, `banner_cloth`, `reed_leaves`.
  - Dans `armor_mail` et `armor_plate`, le nom du nœud contient « mail » / « plate », ce qui rendrait tout métallique. Les pièces non métalliques (cuir) sont donc regroupées dans un nœud `fittings`.
- **Usure et variation dans COLOR_0.** Chaque fichier combine :
  - l'AO ;
  - une variation par pièce (chaque planche ou pierre a sa teinte) et un bruit ;
  - des arêtes éclaircies sur le métal et le bois ;
  - de la rouille sur le fer, de la mousse sur la pierre exposée et des coulures sur l'enduit ;
  - de la salissure au pied.

  COLOR_0 = AO × usure / 1,25, et la couleur de base des matériaux est × 1,25, ce qui laisse de la marge pour éclaircir les arêtes. Les lueurs gardent l'AO seule (pas d'effet néon), et il n'y a aucun texte.
- **Contraintes du code inchangées.**
  - `Pivot_Lid` / `lid`, `Pivot_Hinge` / `door`, `Pivot_Lift` / `bars` : mêmes positions qu'en V1.
  - Bâtiments visitables : exactement `base_interior` et `roof_detachable`, chacun avec 1 mesh et 1 matériau, et un seul objet porte ce nom.
  - tree_pine : 1 mesh et 1 matériau, POSITION en float, origine au pied.
  - Armes : lame en +Y, poignée à l'origine. Armures centrées sur le torse. Prothèses pendantes en −Y.
  - Base mesh : `Socket_*` inchangés.

## Écart volontaire avec le prompt (un seul, inchangé)
**Draco désactivé.** Le jeu crée `new GLTFLoader()` sans `setDRACOLoader` (asset_manifest.js:56), et `www/vendor/` ne contient pas de décodeur. Les fichiers sont donc compressés par **KHR_mesh_quantization**, que three r170 lit nativement. `normalize_glb.py --draco` reste disponible.

## Contrôles (tous OK)
- `3d_src/scripts/verify_models.mjs` charge les fichiers avec le GLTFLoader de three r170, sans Draco, et passe gltf-validator.
  - www/models : 57/57, 0 en trop, 0 erreur, budgets et nœuds OK, aucun « faux métal », aucun métal non détecté.
  - Réserve : 16 fichiers, 0 erreur.
- `audit_assets.py` n'existe pas dans le dépôt cloné. J'ai lancé la copie du Bloc 3 (`livrables/bloc3/scripts/audit_assets.py`, en lecture seule) sur bloc1 + bloc2 + bloc3 avec `--code` : **0 FAIL, 0 WARN** (models : 234 PASS).
- `3d_src/scripts/verify_json.mjs` importe le **vrai** `anim_blend.js` : 33 clips fusionnés, tous jouables, sans NaN, `idle` et `walk` non redéfinis.

## Régénérer
```
cd /workspace/enchantia/3d_src
blender -b --factory-startup -P build_models_v2.py -- raw_v2
GLTF_TRANSFORM=tools/node_modules/.bin/gltf-transform blender -b --factory-startup -P scripts/normalize_glb.py -- --in raw_v2 --out out_v2
node scripts/verify_models.mjs <www/models> <repo>/www/src/asset_manifest.js verif_v2.json
python3 data/make_clips_v2.py ../livrables/bloc3/www/assets && node scripts/verify_json.mjs <repo>/www/src ../livrables/bloc3/www/assets
```
Licences : tous les modèles sont des **créations originales**, générées par script, sans aucun asset tiers. La licence est au choix de Guillaume ; CC0 est proposée.
