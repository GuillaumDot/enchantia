# Rapport 3D — Bloc 5 (Enchantia)

- **Date de livraison :** 10 décembre 2026
- **Dossier modèles :** `/workspace/enchantia/livrables/bloc5/www/models/` (42 fichiers `.glb`, 2919.0 Kio / 2.85 Mio)
- **Planches de contrôle :** `/workspace/enchantia/livrables/bloc5/captures/` (17 visuels PNG)
- **Validation glTF :** `gltf-validator` → **0 erreur** sur les 42 modèles (0 avertissement sur les 29 modèles architecture/construction/monde et sur 11/13 modèles faune/cadavres ; 6 avertissements structurels hérités du corps Bloc 4 sur `human_child` et `human_child_f`, identiques aux corps adultes).
- **Licence & règles :** 100 % original / CC0 (généré par scripts Python sous Blender headless), aucun Draco, aucun texte, aucun néon, aucun commit/push sur GitHub.

---

## Partie A — Architecture, Construction, Intérieur, Cultures, Filons & Props Monde (29 modèles)

# Bloc 5 — Partie Architecture / Construction-Intérieur / Cultures-Filons / Props Monde

Livré par l'agent « archi/env ». Périmètre strict : aucun fichier de l'agent Faune/Humains (`scripts/`, `_part_faune_humains.md`, ses .glb) n'a été touché. Aucun commit/push, `/workspace/enchantia_audit/` lu uniquement.

**Licence** : 100 % original, CC0. Toute la géométrie est générée par script Python dans Blender 4.2.5 en mode headless (`scripts_archi/`), sans asset, scan ni texture externe. Pas de Draco, pas de texture (couleurs de sommets uniquement), aucun texte ni néon sur les modèles.

## Tableau des livrables (`www/models/`)

Valeurs issues de `verif_archi.json` (gltf-validator + chargement three r170). L×P×H en mètres, repère glTF (X × Z × Y). Positions des pivots en glTF (x, y, z).

| Fichier | Catégorie | Tris | Matériaux / draw calls | L×P×H (m) | Ko | Validator | Pivots |
|---|---|---|---|---|---|---|---|
| `bldg_temple.glb` | Bâtiment | 3116 | 2 / 2 | 5.7×7.22×13.9 | 175.4 | 0 E / 0 W | — |
| `bldg_barracks.glb` | Bâtiment | 2044 | 2 / 2 | 7.23×5.76×10.3 | 120.4 | 0 E / 0 W | — |
| `bldg_mill.glb` | Bâtiment | 1578 | 3 / 3 | 8.59×6.85×10.85 | 91.7 | 0 E / 0 W | Pivot_Sails (0, 6.55, 2.2) |
| `bldg_stable.glb` | Bâtiment | 1993 | 2 / 2 | 7.18×5.13×4.82 | 117.7 | 0 E / 0 W | — |
| `bldg_baths.glb` | Bâtiment | 2392 | 2 / 2 | 5.91×6.65×7.24 | 142.4 | 0 E / 0 W | — |
| `bldg_forge.glb` | Bâtiment | 1878 | 2 / 2 | 6.38×5.73×7.31 | 113.3 | 0 E / 0 W | — |
| `bldg_dock.glb` | Bâtiment | 2314 | 1 / 1 | 3.52×8.73×5.2 | 174.8 | 0 E / 0 W | — |
| `wall_wood.glb` | Construction | 664 | 1 / 1 | 2.04×0.33×3 | 48.5 | 0 E / 0 W | — |
| `wall_stone.glb` | Construction | 808 | 1 / 1 | 2.06×0.69×3.02 | 60.7 | 0 E / 0 W | — |
| `roof.glb` | Construction | 588 | 1 / 1 | 2×2.45×1.34 | 46.8 | 0 E / 0 W | — |
| `forge_master.glb` | Construction | 789 | 1 / 1 | 2.26×2.02×3.55 | 65.1 | 0 E / 0 W | — |
| `mill.glb` | Construction | 782 | 2 / 2 | 2.24×1.96×1.76 | 61 | 0 E / 0 W | Pivot_Stone (0, 0.62, 0) |
| `int_chair_wood.glb` | Intérieur | 472 | 1 / 1 | 0.5×0.5×1.26 | 35.9 | 0 E / 0 W | — |
| `int_bookshelf.glb` | Intérieur | 859 | 1 / 1 | 1.28×0.44×2.27 | 61.5 | 0 E / 0 W | — |
| `int_rug.glb` | Intérieur | 224 | 1 / 1 | 2.2×1.3×0.02 | 17.5 | 0 E / 0 W | — |
| `int_candelabra.glb` | Intérieur | 630 | 2 / 2 | 0.5×0.52×1.76 | 56.6 | 0 E / 0 W | — |
| `int_alchemy_table.glb` | Intérieur | 858 | 1 / 1 | 1.4×0.72×1.61 | 65.3 | 0 E / 0 W | — |
| `int_cupboard.glb` | Intérieur | 846 | 1 / 1 | 1.3×0.57×2.17 | 63.2 | 0 E / 0 W | — |
| `crop_stage1.glb` | Culture | 557 | 2 / 2 | 2×2.04×0.36 | 38.4 | 0 E / 0 W | — |
| `crop_stage2.glb` | Culture | 692 | 2 / 2 | 2×2.03×0.72 | 46.3 | 0 E / 0 W | — |
| `crop_stage3.glb` | Culture | 887 | 2 / 2 | 2.09×2.05×1.27 | 56 | 0 E / 0 W | — |
| `ore_copper.glb` | Filon | 580 | 2 / 2 | 2.4×2.22×1.11 | 56.1 | 0 E / 0 W | — |
| `ore_iron.glb` | Filon | 540 | 2 / 2 | 2.49×2.05×1.01 | 52.2 | 0 E / 0 W | — |
| `ore_silver.glb` | Filon | 436 | 2 / 2 | 2.39×1.99×1.11 | 42 | 0 E / 0 W | — |
| `ore_gold.glb` | Filon | 612 | 2 / 2 | 2.61×2.18×1.03 | 58.9 | 0 E / 0 W | — |
| `ore_coal.glb` | Filon | 636 | 1 / 1 | 2.54×2.15×1.07 | 58.9 | 0 E / 0 W | — |
| `ore_starsteel.glb` | Filon | 500 | 2 / 2 | 2.49×2.22×1.02 | 46.5 | 0 E / 0 W | — |
| `boat_barque.glb` | Monde | 854 | 3 / 3 | 1.82×3.55×1.67 | 81 | 0 E / 0 W | Pivot_OarL (-0.632, 0.503, 0.35); Pivot_OarR (0.632, 0.503, 0.35) |
| `cave_entrance.glb` | Monde | 1121 | 1 / 1 | 7.99×6.4×4.7 | 99.5 | 0 E / 0 W | — |

**Total** : 29 fichiers, 30250 tris, 2153.6 Ko. **gltf-validator : 0 erreur, 0 warning** sur les 29 fichiers. Tous les budgets sont respectés : bâtiments 1 200–3 500 tris et moins de 250 Ko ; modules, intérieur, cultures et filons 150–900 tris et moins de 100 Ko ; barque et caverne 600–2 200 tris.

## Planches et vues jeu (`captures/`)
- `planche_b5_batiments.png` : les 7 bâtiments.
- `planche_b5_construction_interieur.png` : les 5 modules et les 6 pièces d'intérieur.
- `planche_b5_cultures_filons_monde.png` : 3 stades de culture, 6 filons, barque et caverne.
- `vue_jeu_25m_b5_archi_a|b|c.png` : rendus perspective FOV 30° à 24 m, comme la caméra du jeu. La vue c montre le ponton et la barque sur l'eau à y = -0,25.

Rendu : Cycles, fond sombre, éclairage 3 points, iso 3/4, couleur ×0,55 comme au runtime. Les libellés sont ajoutés en post-traitement PIL uniquement.

## Conventions et notes d'intégration (pour Claude)

**Repère et pivot**
- 1 unité = 1 m, pivot au sol (minY = 0). Façade et porte vers +Z glTF.
- Pipeline : `normalize_glb.py` du repo, via le wrapper `normalize_archi.py`. L'albédo × AO × usure est cuit dans COLOR_0, avec 1 matériau blanc par nœud, comme le reste des assets.

**Bâtiments**
- Convention house_z1_* : nœuds `base_interior` + `roof_detachable`. Ils sont entièrement quantifiés (KHR_mesh_quantization), comme house_z1_*.
- Les autres modèles gardent POSITION/NORMAL en float (compatible avec `getInstancedSource`). Seul COLOR_0 est quantifié.
- Empreinte prévue pour un lot de 3×3 cases (6×6 m), porte 2 cases devant. Débords assumés :
  - caserne : tour et râtelier, 7,2 m de large ;
  - temple : 7,2 m de profondeur ;
  - moulin : les ailes dépassent.
- Aucun nœud de bâtiment ne correspond à la regex sway : la bannière de la caserne est cuite dans `base_interior`.

**`bldg_mill`**
- Les ailes sont le nœud `sails` sous l'empty `Pivot_Sails`. Rotation autour de l'axe Z glTF local, environ 0,6 rad/s conseillé.
- Le nom `Mill_Blades` n'a volontairement pas été utilisé : « blade » déclencherait la regex métal du manifest.
- `sails_mat` est en doubleSided.

**`bldg_dock`**
- Catégorie 'set' : pas de toit, 1 nœud.
- Le pont est à +0,25 et les pieux descendent jusqu'à -1,6. Le placer à la surface de l'eau du jeu, y = -0,25 (pont à ≈ 0, au niveau de la rive).
- Côté terre vers -Z glTF, côté eau vers +Z. Non ancré au sol par le normaliseur.

**`boat_barque`**
- Y = 0 correspond à la ligne de flottaison : placer à y = -0,25. Proue vers +Z.
- Rames `oarL` et `oarR` sous `Pivot_OarL` et `Pivot_OarR`.
- Clé correspondant à WATERCRAFT `barque`. C'est une barque originale, distincte de `boat_row` (kenney).

**Modules de construction (case 2 m, murs de 3 m)**
- `wall_wood` et `wall_stone` font 2 m × 3 m, centrés sur la case.
- `roof` a son égout à Y = 0 : le placer à sol + 3,0 m. Tuiles le long de X.
- `forge_master` occupe une case.
- `mill` est le moulin à bras ou à manège du joueur (MOD de building.js), distinct du bâtiment `bldg_mill`. La meule est le nœud `stone` sous `Pivot_Stone`, à faire tourner autour de Y.

**Intérieur**
- Style et échelle cohérents avec `int_bed` et `int_table_wood`.
- `int_hearth`, `int_bench` et `int_chest` existaient déjà et n'ont pas été refaits.
- `int_candelabra` a un nœud `metal_parts`, reconnu comme métal.

**Cultures**
- Tuile de 2×2 m. Nœud `crop_leaves`, reconnu par la regex sway (balancement voulu), avec `crop_leaves_mat` en doubleSided.
- Le sol est dans un nœud séparé.

**Filons**
- Un filon par minerai de `ORES` (data_world.js) : copper, iron, silver, gold, coal, starsteel.
- Le nœud `metal_vein` ou `crystal_starsteel` est rendu en métal. La roche ne l'est pas (matériau `rust_crust`).

**Lumières et lueurs**
- Les lueurs (braises, vitraux, flammes) sont cuites en couleur, sans néon.
- Suggestion : ajouter une PointLight `light:true` pour bldg_forge, forge_master, bldg_baths, int_candelabra et int_alchemy_table.

**Entrées manifest suggérées** (à adapter à la syntaxe exacte de `asset_manifest.js`) :
- `bldg_temple`, `bldg_barracks`, `bldg_mill`, `bldg_stable`, `bldg_baths`, `bldg_forge` : `E('custom','building',…,{roof:true})`, avec `pivot:'Pivot_Sails'` en plus pour bldg_mill.
- `bldg_dock`, `cave_entrance`, `ore_*`, `crop_stage1..3` : set / common.
- `wall_wood`, `wall_stone`, `roof`, `forge_master` : modules de construction.
- `mill` : construction, `{pivot:'Pivot_Stone'}`.
- `int_*` : interactive.
- `boat_barque` : watercraft barque.

## Régénération
```
cd livrables/bloc5/scripts_archi
./run_archi.sh [clés…]   # build Blender → normalize → copy www/models → glb_patch
node verify_archi.mjs ../www/models /workspace/enchantia/3d_src/tools/node_modules ../verif_archi.json
```
Rendus : `render_archi.py`, `render_gameview_archi.py`, `montage_archi.py`. Le répertoire de travail est `/workspace/enchantia/3d_src/b5archi/`.

---

## Partie B — Bétail, Créatures Spéciales, Compléments Humains & Cadavres (13 modèles)

# Bloc 5 (3D) : Bétail, créatures spéciales, compléments humains et cadavres

Ma part : faune et humains. L'autre agent traite l'architecture, les cultures et les filons. Je n'ai modifié aucun de ses fichiers.

- **Licence** : 100 % original, CC0.
- **Génération** : tout est produit par des scripts Python dans Blender 4.2.5 en mode headless, puis passé dans gltf-transform 4.5.1.
- **Sources** : `/workspace/enchantia/3d_src/bloc5_faune/`, scripts `build_*.py`, `make_child.mjs`, `post.mjs`, `render_one.py`, `planche.py`.
- **Contraintes respectées** :
  - pas de Draco, pas de texte, pas de néon ;
  - pivot au sol (minY = 0) ;
  - orientation : tête vers +Z, gauche vers +X, comme les bêtes et humains existants ;
  - aucun commit ni push : `enchantia_audit/` n'a été que lu.

## Livrables (`www/models/`)

| Fichier | Catégorie | Tris | Matériaux / draw calls | L×P×H (m) | Ko | gltf-validator |
|---|---|---|---|---|---|---|
| beast_chicken.glb | bétail (statique) | 623 | 4 / 4 | 0.28×0.56×0.55 | 17.0 | 0 erreur, 0 avert. |
| beast_goat.glb | bétail (beast_quad) | 1507 | 5 / 5 | 0.43×1.56×1.42 | 30.9 | 0 / 0 |
| beast_sheep.glb | bétail (beast_quad) | 1378 | 4 / 4 | 0.77×1.56×1.21 | 26.8 | 0 / 0 |
| beast_pig.glb | bétail (beast_quad) | 1506 | 4 / 4 | 0.62×1.80×0.94 | 29.3 | 0 / 0 |
| beast_cow.glb | bétail (beast_quad) | 1604 | 5 / 5 | 0.96×2.90×1.76 | 32.0 | 0 / 0 |
| beast_wyrm.glb | créature (statique, `_SEG`) | 2538 | 4 / 4 | 2.60×3.47×2.57 | 64.3 | 0 / 0 |
| beast_eel.glb | créature (statique, `_SEG`) | 1396 | 5 / 5 | 0.60×3.46×0.31 | 39.4 | 0 / 0 |
| human_child.glb | humain enfant M (skinné, 17 os, 8 morphs) | 1428 | 1 / 6 | H 1.06 | 209.6 | 0 erreur, 6 avert.* |
| human_child_f.glb | humain enfant F (idem) | 1428 | 1 / 6 | H 1.00 | 209.7 | 0 erreur, 6 avert.* |
| human_infant.glb | nourrisson emmailloté (statique, `_REGION`) | 740 | 1 / 1 | 0.25×0.65×0.25 | 16.0 | 0 / 0 (1 info) |
| corpse_stage1.glb | cadavre frais | 978 | 4 / 4 | 1.24×1.94×0.25 | 20.2 | 0 / 0 |
| corpse_stage2.glb | cadavre en décomposition | 1209 | 4 / 4 | 1.45×2.32×0.20 | 34.8 | 0 / 0 |
| corpse_stage3.glb | ossements | 1172 | 3 / 3 | 1.17×1.98×0.18 | 35.4 | 0 / 0 |

Notes sur le tableau :

- L = X (largeur), P = Z (longueur, tête vers +Z), H = Y.
- \* `NODE_SKINNED_MESH_NON_ROOT` est l'avertissement habituel de la structure des corps du Bloc 4. `human_base_m_lod1` en a 14.
- **Compression** : les bêtes, le nourrisson et les cadavres sont en KHR_mesh_quantization (POSITION 14 bits, NORMAL 10 bits, COLOR_0 8 bits), comme les bêtes existantes. Les enfants ne sont pas quantifiés, comme les corps humains du Bloc 4.
- **Poids des enfants** : environ 210 Ko, un peu au-dessus de la cible de 200 Ko. Les 8 morphs constituent l'essentiel du poids. Le corps adulte LOD1 pèse 220 Ko.
- **Couleurs** : les couleurs de base sont sombres, et le jeu applique en plus ×0.55 (applyDarkDioramaRecipe). L'occlusion ambiante est cuite dans COLOR_0.

Planches de contrôle (rendu Cycles, vue iso 3/4, éclairage 3 points, fond sombre) :

- `captures/planche_b5_betail_creatures.png`
- `captures/planche_b5_humains_cadavres.png`

## Notes d'intégration pour Claude

### 1. Bétail : chèvre, mouton, cochon, vache (beast_quad.js)

- Ces quatre modèles respectent le contrat de `beast_quad.js` : pièces séparées, sabots au sol dans les quatre quadrants, cuisses distinctes, tête au-delà de +0.14 en Z, queue en arrière.
- J'ai testé avec le vrai code (copie dans `3d_src/bloc5_faune/bq/`). Chaque modèle donne spine, 4 hips, 4 knees, la tête et la queue, et un galop simulé sans erreur.
- Clés du manifeste : `beast_goat`, `beast_sheep`, `beast_pig`, `beast_cow` (catégorie `'beast'`), chargées par `upgradeBeast(mesh, kind)`, qui charge `./models/beast_<kind>.glb`.
- **À faire dans main.js:62** : le mapping de `kind` se limite aujourd'hui à `['wolf','boar','bear','stag'][beastVar&3]`.
  - Pour le bétail, il faut résoudre `kind` depuis la clé `LIVESTOCK` de data_world.js:70, c'est-à-dire chicken, goat, sheep, pig ou cow.
  - Le cheval existe déjà. Je ne l'ai pas refait.

### 2. Poule

- Les pattes forment une seule pièce par côté, donc beast_quad renvoie `null` et la poule reste statique. C'est voulu : un bipède ne doit pas recevoir un gréement de quadrupède.
- Pour l'animer, un léger rebond ou picorement procédural sur `mesh.position.y` et `rotation.x` suffit.

### 3. Wyrm et anguille (explore.js:8, BEASTS)

- Les deux modèles sont statiques et faits d'un seul corps connexe, donc beast_quad renvoie `null`.
- Clés : `beast_wyrm` et `beast_eel`.
- Ils portent un attribut sommet float `_SEG`, qui va de 0 à la tête à 1 au bout de la queue. Le GLTFLoader de three le renomme en `_seg`, en minuscules.
- Ondulation conseillée dans `onBeforeCompile`, à placer après `#include <begin_vertex>` :

  ```glsl
  attribute float _seg; uniform float uTime;
  // ...
  float w = _seg * _seg;  // tête quasi fixe
  transformed.x += sin(uTime * 2.2 - _seg * 7.0) * 0.18 * w;   // anguille : 0.12, phase 9.0
  transformed.y += sin(uTime * 1.3 - _seg * 4.0) * 0.04 * w;   // wyrm uniquement (respiration du corps dressé)
  ```

- Pose du wyrm : lové au sol, avant du corps dressé en posture de menace.
- Pose de l'anguille : à plat, H 0.31 m. On peut la poser sur l'eau ou au fond, avec un Y négatif.

### 4. Enfants (human_rig.js, main.js:63)

- `human_child.glb` et `human_child_f.glb` sont dérivés de `human_base_m_lod1` et `human_base_f_lod1` (Bloc 4) par `make_child.mjs`. Ils gardent le même squelette de 17 os, les 5 sockets, les 8 morphs et `_REGION`.
- **Proportions** : elles sont portées par des échelles de repos sur les os, pas par une échelle à la racine. Une échelle racine doublerait l'échelle des pièces, car `bindPiece` lie par nom d'os avec bindMatrix identité.
  - Échelles : Hips 0.6, Chest 0.95, Neck 0.85, Head 1.75, UpperLeg 0.9, UpperArm 0.97, Hand 1.05.
  - Résultat : les pièces `hm_*` (tunique, robe, cheveux, etc.) suivent automatiquement. Je l'ai vérifié dans three : pieds à y = 0.002, et la planche est un rendu de la pose skinnée three.
- **Clips** : seuls `idle` et `walk` sont inclus, avec Hips mis à l'échelle. Si tu réutilises les clips adultes (`humanClips`), multiplie les valeurs des pistes `Hips.position` par `hipsTrackScale = 0.5413`. Cette valeur est aussi dans `extras.enchantia` du nœud racine. Sinon le bassin flotte.
- **Meshes retirés** : `Mesh_Stump_*` et `Mesh_Prosthetic_*`. Un enfant n'est jamais démembré (`combat.js isChild`).
- **main.js:63** : ne pas appliquer l'échelle `0.55 + stage*0.15` à ces modèles, qui sont déjà à taille d'enfant (environ 1.0 à 1.06 m).
  - Proposition : stade Enfant = `human_child(_f)` à l'échelle 1.0.
  - Ado = corps adulte à environ 0.9 (ou enfant à 1.15).
  - Nourrisson = `human_infant.glb`.

### 5. Nourrisson (human_infant.glb)

- Statique. Il est teinté comme un humain par `_REGION` : 0 peau, 1 lange (shirt), 5 bord de capuche (overCol), 9 liens (trim). Le même `dress` ou les mêmes teintes que le parent s'appliquent.
- Orientation : origine au sol, tête vers +Z, visage vers +Y.
- Un nœud vide `Grip` sert de point de prise, à brancher sur le socket main ou buste d'un adulte comme un outil (mountTool). Le modèle peut aussi être posé seul dans un berceau ou au sol.

### 6. Cadavres (cycle life.js stepCorpseCleanup, CORPSE_DAYS = 4)

- Statiques, au sol, tête vers +Z, couleurs naturelles (pas de `_REGION`).
- Correspondance suggérée avec `stateTimer` (la pluie compte double) :

  | stateTimer | Modèle |
  |---|---|
  | 0–1 | `corpse_stage1` (frais) |
  | 2 | `corpse_stage2` (décomposition, terre retournée) |
  | 3 | `corpse_stage3` (ossements) |
  | 4 et plus | enterré (déjà géré) |

- Clés de manifeste proposées : `corpse_stage1`, `corpse_stage2`, `corpse_stage3` (catégorie au choix, par exemple `'prop'`). **Ne pas** les passer à `upgradeBeast` : beast_quad y détecterait des « pattes ».
- **Recommandé** : une orientation (Y) aléatoire par PNJ.

## Vérifications effectuées

- **gltf-validator 2.x** : 0 erreur sur les 13 fichiers.
- **beast_quad réel** : chèvre, mouton, cochon et vache obtiennent les parties attendues. Poule, wyrm et anguille renvoient `null`, c'est-à-dire statiques.
- **Enfants** : test three (SkeletonUtils.clone, bindPiece des pièces `hm_*`, lecture des clips). Les pieds restent au sol et rien ne se dédouble.
- **Contrôle visuel** des deux planches et de rendus individuels (dossier `3d_src/bloc5_faune/rnd/`).
