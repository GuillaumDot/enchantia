# Bloc 4 « Ambiance » : végétation (priorité 2) et décor (priorité 3) — V3 cartes de feuilles

Le tableau, les captures et les contrôles ci-dessous sont ceux de la **V3** (9 décembre 2026, après les décisions du Chef sur la V2) :
- feuillage des chênes, du bouleau, du saule, des buissons, de la fougère et des 2 touffes d'herbe en **cartes de feuilles croisées** texturées par un atlas unique ;
- **boîte intérieure de `stilt_hut` réduite** à l'emprise de la cabane ;
- saturation : valeurs V2 conservées (acceptées par le Chef).

**V3.1 (9 décembre 2026, V3 validée par le Chef, dernières retouches) :**
- **Teinte de l'atlas** ramenée vers le verdigris et le roux V2, valeur un peu abaissée (voir « V3.1 : teinte de l'atlas »). Seul `www/textures/veg_leaf_atlas.webp` change : les 24 .glb sont identiques octet pour octet à la V3 (l'atlas est externe).
- Atlas **externe conservé**, comme livré.
- Notes précises pour Claude : adaptation de `bake()` (`gfx_flora.js`) et correction facultative de la boîte de `stilt_hut` (voir « Notes pour Claude »).
- Avant / après : `captures/atlas_avant_apres.png`. L'atlas V3 est gardé dans `reserve/veg_leaf_atlas_v3.webp`, les captures V3 dans `reserve/captures_v3/`.

Replis :
- V2 (amas polyédriques) : `reserve/models_v2/` (les 11 fichiers à cartes + `stilt_hut` V2), avec `reserve/captures_v2/`, `reserve/build_env_v2.py`, `reserve/verif_env_v2.json`, `reserve/run_all_v2.sh` et le rapport V2 `reserve/RAPPORT_ENV_v2.md` ;
- V1 : `reserve/models/` (inchangé).

Production du 9 décembre 2026. Œuvre originale générée par script (Blender 4.2.5 pour la géométrie, Python/PIL pour l'atlas), sans aucune ressource tierce, sans texte ni néon, proposée en CC0. Aucun commit, aucune PR et aucun push. Les fichiers `human_*` et `hm_*`, `RAPPORT.md` et `captures/pieces/` appartiennent à d'autres chantiers et n'ont pas été touchés.

## Livrables

- `www/models/{clé}.glb` : 24 fichiers à plat, chargés par le code via `./models/${key}.glb` (`asset_manifest.js:62`).
- `www/textures/veg_leaf_atlas.webp` : **l'atlas des feuilles** (512 × 512, WebP RGBA, 100,8 Ko), référencé par les 11 fichiers à cartes.
- `captures/planche_v2_v3_env.png` : planche comparative V2 (à gauche) et V3 (à droite) des 11 fichiers à cartes et de `stilt_hut`.
- `captures/vue_jeu_25m_veg.png` et `vue_jeu_25m_decor.png` : nouvelles vues caméra du jeu, soit FOV 30° (`render3d.js:50`), 24 m de distance et ~41° d'élévation (`gfx_camera.js:5`), couleurs × 0,55 (texture × COLOR_0 × 0,55 pour les cartes).
- `captures/controle_dessus_v3.png` (+ `.txt`) : contrôle « pas de trous vus de dessus » (vue zénithale, fond magenta).
- `captures/veg_leaf_atlas_apercu.png` : l'atlas sur fond gris.
- `captures/atlas_avant_apres.png` : avant / après de la teinte V3.1 (atlas, vues iso, vues jeu 25 m).
- `captures/{clé}.png` et `planche_vegetation_decor.png` : vues iso 3/4 V3 ; `planche_v1_v2_env.png` (V2) est conservée.
- `scripts/` :
  - `gen_leaf_atlas.py` : l'atlas procédural ;
  - `build_env.py` : le générateur (V3 par défaut, `ENV_V2=1` pour la V2) ;
  - `normalize_env.py` : lance le `normalize_glb.py` du dépôt ;
  - `inject_leaves.mjs` : ajoute le nœud `leaves` en cartes aux .glb normalisés ;
  - `verify_env.mjs` : gltf-validator, three r170 et les règles du brief ;
  - `test_game_code.mjs` : rejoue le vrai code du jeu ;
  - `top_coverage.py` et `top_holes.py` : contrôle des trous vus de dessus ;
  - `render_gameview.py`, `planche_v2_v3.py` ;
  - `run_all.sh` : régénère tout (≈ 3 min).
- `verif_env.json` : le résultat détaillé des contrôles.

## V3 : cartes de feuilles croisées

### Atlas et chargement (décision : image externe dans `www/textures/`)

- **Ce que fait le jeu.** Toutes les textures du jeu sont des `.webp` dans `www/textures/`, chargées par URL relative : `./textures/tex_${kind}_${layer}.webp` (`gfx_textures.js:82`), `./textures/decal_*` et `vfx_flip_*` (`vfx3d.js`), `./textures/sky_*` (`gfx_lighting.js`). Les modèles passent par GLTFLoader depuis `./models/`.
- **Choix : atlas externe** `www/textures/veg_leaf_atlas.webp`, référencé dans chaque .glb par l'URI relative `../textures/veg_leaf_atlas.webp` via l'extension `EXT_texture_webp` (déclarée requise).
  - GLTFLoader résout l'URI par rapport au .glb (`./models/` → `./textures/veg_leaf_atlas.webp`) : **aucune ligne de code à changer** pour le charger.
  - Un seul fichier de 100,8 Ko pour 11 modèles, téléchargé une fois (cache HTTP du navigateur), au lieu de 11 copies embarquées (≈ 1,15 Mo) ; les .glb restent petits (2,7 à 77 Ko).
  - Même convention que le reste du jeu (`www/textures/*.webp`), facile à retoucher ou remplacer sans réexporter les modèles.
  - `sw.js` est « réseau d'abord » et met en cache toute réponse GET réussie : l'atlas est donc mis en cache hors ligne dès le premier chargement, comme les .glb. L'ajouter à `ASSETS` est facultatif (seulement pour un précache à l'installation).
  - Inconvénient : un .glb sorti de `www/models/` sans `www/textures/` à côté perd son feuillage (texture introuvable). WebP requis : Safari iOS ≥ 14, sans souci pour Capacitor.
  - L'alternative embarquée (WebP dans chaque .glb) ne demanderait pas plus de code, mais dupliquerait l'image 11 fois au téléchargement.
- **Contenu de l'atlas** (procédural, PIL, CC0), cellules de 128 px, origine en haut à gauche :
  - ligne 1 : `oak_verd` (verdigris), `oak_russet` (roux), `birch` (petites feuilles dentées pâles), `bush_berry` (feuillage et baies cramoisies) ;
  - ligne 2 : `oak_dark` (dessous sombre), `bush_thorn` (feuilles étroites, épines, quelques baies), `oak_gold` (or fané), `bark` (écorce opaque, brindilles des buissons) ;
  - lignes 3-4 (128 × 256) : `willow` (3 rameaux pendants), `fern` (fronde pennée), `grass` et `grass_dry` (brins).
  - Palette V2 (verdigris `#245a44`/`#173f31`/`#347a5a`, roux `#7c4626`/`#6a3420`, or `#8e6a2a`), contour sombre par feuille pour la lecture en plongée. Saturation médiane des pixels opaques : 0,55 (0,44 à 0,67 selon la cellule ; V3 avant retouche : 0,57).
  - Couleurs diluées sous les zones transparentes (pas de liseré sombre aux mip-maps avec l'alphaTest).
- **Matériau `leaves_mat`** : `baseColorTexture` = atlas (sRGB, filtrage linéaire + mip-maps, bords en CLAMP), `alphaMode: MASK`, `alphaCutoff: 0.5`, `doubleSided: true`, métal 0, rugosité 0,9. GLTFLoader le traduit en `MeshStandardMaterial` avec `alphaTest = 0.5`, `side = DoubleSide`, `transparent = false` ; la recette du jeu le garde (couleur × 0,55, vent, tramage).

### V3.1 : teinte de l'atlas

- Correction dans `gen_leaf_atlas.py` (constante `TINT`, en tête de fichier) : par famille, un multiplicateur de valeur HSV, un multiplicateur de saturation et un décalage de teinte.
  - verdigris (chênes verts, saule, fougère, buissons) : valeur × 0,82, saturation × 0,97, teinte −14° ;
  - roux / or : valeur × 0,86, saturation × 0,97, teinte −10° ;
  - bouleau, herbes : valeur × 0,88, saturation × 0,97, teinte −6°.
  - L'écorce de la cellule `bark` n'est pas modifiée.
- Résultat sur l'atlas (pixels opaques, médianes) :
  - cellule `oak_verd` : teinte 155° → 142°, valeur 0,33 → 0,27 ;
  - cellule `oak_russet` : teinte 23° → 13°, valeur 0,42 → 0,36.
- Résultat sur les rendus iso (feuillage de `tree_oak_01`) :
  - teinte : V3 153° → V3.1 140°, contre V2 139° ;
  - valeur : 0,27 → 0,25 (V2 0,23).
- **Lisibilité à 25 m** sur le sol sombre (vue jeu, quintile le plus clair de chaque houppier, luminance linéaire, sol ≈ 0,061) : `tree_oak_01` 0,079 → 0,075, `tree_oak_02` 0,081 → 0,074, saule 0,076 (inchangé). Les silhouettes restent lisibles (`captures/atlas_avant_apres.png`).
- Fichier : 100,8 Ko (V3 : 104,7 Ko).

### Géométrie des cartes

- Nœud et mesh **`leaves` séparé du tronc**, toutes les cartes d'un arbre fusionnées en **1 mesh**, transform identité, POSITION/NORMAL/TEXCOORD_0 en float, COLOR_0 en ushort normalisé.
- **Troncs V2 conservés à l'identique** (chênes, bouleau, saule : même géométrie, mêmes tris).
- Chaque amas V2 devient une coquille de cartes (≈ 38 cartes/m² de section pour les chênes) orientées vers l'extérieur, plus des paires de cartes croisées verticales au cœur. Les cartes du dessous prennent la cellule sombre et l'accent (roux, or, baies) forme une calotte d'un seul tenant, comme en V2.
- **Normales sphériques** depuis le centre du houppier (moyenne des amas pondérée par leur volume) ; pour la fougère et l'herbe, depuis un point sous le pied, donc vers le haut et l'extérieur.
- COLOR_0 = occlusion douce (cœur et dessous plus sombres, 0,38 à 1) × légère teinte par carte.
- Le recto de chaque carte est tourné vers l'extérieur : en `DoubleSide`, three inverse la normale des faces vues de dos ; ce sont donc surtout les cartes internes, vues par les trous, qui s'assombrissent (effet d'occlusion voulu).
- Saule : calotte en cartes + 74 rideaux pliés (2 segments, cellule `willow`) jusqu'à 20–60 cm du sol. Bouleau : 11 amas étagés + 8 brins pendants. Buissons : 7 à 9 amas, brindilles moitié moins nombreuses et plus fines qu'en V2 (dans le même mesh, cellule écorce opaque), baies dans l'atlas. Fougère : 9 frondes arquées (3 segments). Herbe : 6 cartes en étoile inclinées vers l'extérieur (12 tris, sous les 60).
- **Trous vus de dessus** (vue zénithale, % de pixels transparents à l'intérieur de la silhouette fermée) : chênes 3,1 à 4,1 %, bouleau 4,9 %, buissons 3,9 à 10,3 %. Le saule (12,3 %) mesure surtout les jours entre rideaux autour de la calotte, qui elle est pleine ; la fougère (33 %) et l'herbe (22 à 29 %) sont ajourées par nature.

### `stilt_hut` : boîte intérieure

- **Comment le jeu calcule la boîte** (`asset_manifest.js:154-155`, `updateSetPieces`) : `u.box = new THREE.Box3().setFromObject(a)` sur **tout l'asset** (tous les meshes, toit compris, y compris pilotis et échelle), calculée une seule fois, en **AABB monde après rotation** de l'instance. Le test est `containsPoint(px, box.min.y + 0.5, pz)` : en pratique **un test X/Z seul**, la hauteur ne compte pas. Ni le nom ni la visibilité d'un nœud n'y changent rien.
- Donc la seule chose que l'asset peut faire sans toucher au code, c'est réduire son **emprise au sol**. Ce que j'ai fait en V3 (`base_interior` et `roof_detachable` inchangés en convention, 994 + 152 tris) :
  - l'échelle, qui débordait de 1 m devant la cabane, monte maintenant **sous la cabane, par la trappe** (la planche manquante du plancher) ; l'échelon tombé est sous la cabane ;
  - avant-toit ramené de 40 à 22 cm, faîtière et frange raccourcies ;
  - nasse et mousses ramenées sur le plancher.
- Résultat : boîte de **3,34 × 3,09 m** (10,3 m²) au lieu de 3,70 × 3,87 m (14,3 m²) en V2. Les murs de la cabane font 2,8 × 2,4 m et le plancher 3,0 × 2,9 m, donc la boîte n'excède le plancher que de l'avant-toit. Avec une rotation de 45°, l'AABB passe à 4,42 × 4,42 m (V2 : 5,26 × 5,14 m).
- Ce qui reste hors de portée de l'asset : passer **sous** la cabane, entre les pilotis, compte toujours comme « intérieur », car le test ignore la hauteur. Correction facultative proposée à Claude, détaillée avec les lignes exactes dans « Notes pour Claude » (V3.1) : calculer la boîte en repère local sur `base_interior` et tester la position du joueur ramenée dans ce repère, avec sa vraie hauteur, par exemple :
  ```js
  // base_interior est à l'identité : sa boîte de géométrie est déjà en repère local de l'asset
  if (!u.box) { a.updateMatrixWorld(true); u.inv = a.matrixWorld.clone().invert(); const bi = a.getObjectByName('base_interior');
    bi.geometry.computeBoundingBox(); u.box = bi.geometry.boundingBox.clone(); u.box.min.y = u.floorY || 0; }
  const inBox = u.box.containsPoint(_v.set(px, py + 0.5, pz).applyMatrix4(u.inv));
  ```
  (`u.floorY` = 1,5 pour `stilt_hut`, hauteur du plancher, par exemple via une option du manifeste ; 0 pour les maisons au sol. `py` = hauteur réelle du joueur, à ajouter aux paramètres de `updateSetPieces`.) Le toit reste détecté : test de la recette rejoué, 1 `roof_detachable` trouvé, matériau cloné et transparent.

### Contrôles V3

- gltf-validator : **0 erreur, 0 avertissement** sur les 24 fichiers ; 1 info `URI_GLB` sur les 11 fichiers à cartes (« URI utilisée dans un conteneur GLB »), attendue puisque l'atlas est externe. Le validateur lit l'atlas : 512 × 512, RGBA, sRGB.
- Chargement three r170 (GLTFLoader de `tools/` puis celui de `www/vendor/`) avec le même chemin que le navigateur (détection WebP, `ImageBitmapLoader`) : l'atlas est trouvé en `../textures/veg_leaf_atlas.webp` pour les 11 fichiers.
- `test_game_code.mjs` sur e190074 et sur 445e0f1 : `applyDarkDioramaRecipe` réelle, puis shader simulé. Sur les 11 fichiers à cartes : `alphaTest = 0.5`, `DoubleSide`, atlas chargé, UV présentes, `alphatest_fragment` et `map_fragment` conservés, **vent actif sur `leaves`**, troncs fixes. 0 échec.
- Règles du brief : pied à Y = 0, nœuds à l'identité, COLOR_0 partout, positions float, pas de matériau partagé vent/fixe, budgets et 500 Ko respectés, pas de Draco ni de quantification de position.
- **V3.1 (teinte de l'atlas)** : contrôles rejoués sur les 24 fichiers, avec le nouvel atlas dans `www/textures/` à côté de `models/`. gltf-validator : 0 erreur, 0 avertissement. Chargement three r170 : atlas lu en `../textures/veg_leaf_atlas.webp` (11 chargements). `test_game_code.mjs` : 0 échec sur e190074 et sur 445e0f1.

## Tableau

V3 ; V2 entre parenthèses quand la valeur a changé. Les 13 autres fichiers sont identiques à la V2.

| Clé | Tris (dont cartes) | Ko | gltf-validator | Matériaux | Nœuds | Taille X × Y × Z (m) | Trous vus de dessus |
|---|---|---|---|---|---|---|---|
| `tree_oak_01` | 770 (368) (V2 822) | 73.5 (V2 83.7) | 0 E, 0 A, 1 info | 2 | `tree_oak_01`, `leaves` | 3.95 × 6.25 × 4.76 | 4,1 % |
| `tree_oak_02` | 724 (358) (V2 666) | 69.1 (V2 68.1) | 0 E, 0 A, 1 info | 2 | `tree_oak_02`, `leaves` | 4.54 × 6.63 × 5.06 | 3,5 % |
| `tree_oak_03` | 809 (378) (V2 831) | 77.2 (V2 84.5) | 0 E, 0 A, 1 info | 2 | `tree_oak_03`, `leaves` | 4.34 × 6.31 × 4.57 | 3,1 % |
| `tree_birch_01` | 631 (358) (V2 721) | 59.2 (V2 72.7) | 0 E, 0 A, 1 info | 2 | `tree_birch_01`, `leaves` | 2.17 × 6.67 × 1.93 | 4,9 % |
| `tree_willow_01` | 700 (504) (V2 840) | 58.6 (V2 76.2) | 0 E, 0 A, 1 info | 2 | `tree_willow_01`, `leaves` | 4.67 × 5.49 × 4.63 | 12,3 % (rideaux) |
| `bush_01` | 234 (V2 252) | 20.1 (V2 26.2) | 0 E, 0 A, 1 info | 1 | `leaves` | 1.61 × 1.19 × 1.80 | 5,4 % |
| `bush_02` | 212 (V2 279) | 18.2 (V2 28.7) | 0 E, 0 A, 1 info | 1 | `leaves` | 1.33 × 1.10 × 1.71 | 3,9 % |
| `bush_03` | 199 (V2 254) | 16.8 (V2 26.3) | 0 E, 0 A, 1 info | 1 | `leaves` | 1.69 × 1.06 × 1.60 | 10,3 % |
| `fern_01` | 54 (V2 126) | 4.8 (V2 11.0) | 0 E, 0 A, 1 info | 1 | `leaves` | 1.65 × 0.45 × 1.66 | (ajourée) |
| `grass_clump_01` | 12 (V2 54) | 2.7 (V2 5.3) | 0 E, 0 A, 1 info | 1 | `leaves` | 0.67 × 0.52 × 0.72 | (ajourée) |
| `grass_clump_02` | 12 (V2 54) | 2.7 (V2 5.3) | 0 E, 0 A, 1 info | 1 | `leaves` | 0.70 × 0.68 × 0.76 | (ajourée) |
| `mushroom_cluster_01` | 256 | 20.2 | 0 E, 0 A | 2 | `mushroom_cluster_01`, `leaves` | 0.67 × 0.31 × 0.50 | |
| `log_fallen_01` | 259 | 26.3 | 0 E, 0 A | 2 | `log_fallen_01`, `leaves` | 3.13 × 0.83 × 1.58 | |
| `campfire_01` | 480 | 46.1 | 0 E, 0 A | 1 | `campfire_01` | 1.97 × 0.58 × 1.59 | |
| `torch_wall` | 170 | 15.2 | 0 E, 0 A | 1 | `torch_wall` | 0.14 × 0.69 × 0.45 | |
| `haystack` | 432 | 32.7 | 0 E, 0 A | 1 | `haystack` | 3.50 × 2.75 × 3.06 | |
| `woodpile` | 585 | 47.5 | 0 E, 0 A | 1 | `woodpile` | 2.89 × 1.19 × 1.71 | |
| `laundry_line` | 430 | 30.7 | 0 E, 0 A | 2 | `laundry_line`, `cloth` | 3.75 × 2.05 × 1.22 | |
| `signpost` | 406 | 36.3 | 0 E, 0 A | 1 | `signpost` | 1.63 × 2.58 × 1.41 | |
| `shrine_z1` | 613 | 53.6 | 0 E, 0 A | 2 | `shrine_z1`, `cloth` | 1.49 × 2.63 × 1.34 | |
| `statue_broken` | 500 | 49.1 | 0 E, 0 A | 1 | `statue_broken` | 2.18 × 2.36 × 2.48 | |
| `brazier_ruin` | 556 | 51.7 | 0 E, 0 A | 1 | `brazier_ruin` | 1.67 × 1.51 × 1.74 | |
| `stilt_hut` | 1146 | 93.9 (V2 93.3) | 0 E, 0 A | 2 | `base_interior`, `roof_detachable` | 3.34 × 4.92 × 3.09 (V2 3.70 × 4.92 × 3.87) | |
| `dead_tree_swamp` | 523 | 52.4 | 0 E, 0 A | 2 | `dead_tree_swamp`, `leaves` | 2.75 × 4.75 × 2.49 | |

- **Végétation (13 fichiers) :** 4 872 tris pour 449,3 Kio de .glb (V2 : 5 414 tris, 535 Ko), + l'atlas partagé 100,8 Ko (V3 : 104,7 Ko).
- **Décor (11 fichiers) :** 5 841 tris pour 509,3 Kio (inchangé, sauf `stilt_hut`).
- **Total :** 10 713 tris pour 959 Ko de .glb + 101 Ko d'atlas = 1 060 Ko (V2 : 11 255 tris, 1 043 Ko).
- Les 11 fichiers à cartes : 4 357 tris, 403 Ko. Les chênes restent dans 500–900 tris, les buissons dans 150–300, l'herbe sous 60.
- La saturation (HSV sRGB, S > 0,3) des troncs et du décor est celle de la V2 (acceptée). Pour les cartes, la teinte vient de l'atlas (médiane 0,55 après V3.1) ; leur COLOR_0 n'est qu'une occlusion presque neutre.

## Rappel : passe esthétique V2 (retours du Chef)

| Demande | Ce qui a changé |
|---|---|
| **Chênes** : houppiers trop génériques | Tronc noueux en spirale, avec loupes et une cavité sombre. 2 ou 3 charpentières visibles, qui se divisent. Racines arquées qui sortent du sol (5 par arbre, de 1 à 1,5 m). Houppier en amas irréguliers plus hauts que larges, touffus et effilochés par-dessous, plus lourds côté « lean » (asymétrique). `tree_oak_03` garde une charpentière morte qui perce le feuillage. |
| **Palette gothique** | Verdigris sombre (`#245a44`, `#173f31`, `#347a5a`) avec des calottes de roux d'automne (`#7c4626`, `#6a3420`, `#8e6a2a`). `tree_oak_02` est surtout roux. Plus de vert pomme. |
| **Bouleau** | Écorce blanche à cernes noirs horizontaux (22 anneaux, bandes de 4 faces sur 6) et pied noirci. Fût plus fin (rayon de 0,125 m à la base, 1,97 m de large). Houppier étroit en amas allongés, avec des brins pendants. Feuillage plus pâle. |
| **Saule** | 74 rideaux fins, jusqu'à 20–60 cm du sol, sous une calotte et une jupe de masses effilochées. Tronc tordu à cavité. |
| **Buissons** | Plus de « cailloux verts » : 7 à 9 petits amas touffus et effilochés. Brindilles qui dépassent et cassent la silhouette (7 à 10 par buisson). Baies cramoisies sur `bush_02` et `bush_03`. 250 à 280 tris. |
| **`haystack`** | Paille gris-doré délavée (`#948c60`, grise `#808068`), en bandes verticales. Mousse en pied et au sommet, perche en bois sombre, fourche rouillée. |
| **Usure du décor** | Mousse au pied (`shrine_z1`, `stilt_hut`, `signpost`, `woodpile`, `brazier_ruin`, `statue_broken`, `campfire_01`, `laundry_line`, `haystack`). Rouille : bandes et charnières de fer rouillé, hache du billot, torche, griffes du brasero. Planches brisées : voir le détail ci-dessous. |

Planches brisées et rouille, par modèle :
- `stilt_hut` : planche de plancher manquante et une affaissée, trou dans le mur du fond avec planche pendante, murs latéraux ruinés, échelon manquant et un échelon tombé, lisse affaissée, sangles et charnières rouillées, chaume effiloché avec mousse.
- `signpost` : panneau brisé tombé au sol, sangles et clous rouillés.
- `woodpile` : piquet cassé et bûche fendue.
- `shrine_z1` : planche arrachée de la niche, bloc éclaté, bandes de fer rouillées.

Les fichiers V2 passent les mêmes contrôles que la V1 :
- gltf-validator : 0 erreur et 0 avertissement sur les 24 fichiers.
- Chargement three r170, avec le GLTFLoader de `tools/` puis celui de `www/vendor/`.
- `test_game_code.mjs` (applyDarkDioramaRecipe, shader de vent, `bake()` de `gfx_flora`) sur e190074 et sur 445e0f1.
- Le vent reste porté par les nœuds `leaves` et `cloth` uniquement. La charpente et le tronc ne bougent pas.
- 2 matériaux pour tronc et feuillage, positions non quantifiées, nœuds à l'identité.

### `stilt_hut` : toit escamotable (décision du Chef)

- Même convention que `house_z1_01` :
  - exactement 2 meshes, `base_interior` (994 tris) et `roof_detachable` (152 tris : chaume, faîtière, mousse, frange) ;
  - 1 matériau par mesh ;
  - le nom `roof_detachable` n'est porté par aucun autre nœud ;
  - la recette du jeu le trouve (testé : 1 toit détecté, matériau cloné et rendu transparent).
- Obtenu en ajoutant `stilt_hut` à `BUILDINGS` par substitution, dans `normalize_env.py`. Le `normalize_glb.py` du dépôt n'est pas modifié sur disque.
- La boîte « intérieur » a été réduite en V3 : voir « `stilt_hut` : boîte intérieure » plus haut.


## Fabrication

1. `build_env.py` modélise chaque pièce avec des matériaux nommés par matière (bark, leaf, stone, iron, hay…). Ces noms pilotent les classes d'usure de `normalize_glb.py`.
2. On exécute `scripts/normalize_glb.py` du dépôt (e190074, identique à notre copie du Bloc 2), sans le modifier sur disque, via `normalize_env.py`. Celui-ci applique 3 substitutions vérifiées :
   - **Albédo cuit pour tous les fichiers :** albédo × AO × usure, dans COLOR_0, avec 1 matériau blanc par nœud. Le script d'origine ne le fait que pour `tree_pine` et les bâtiments.
   - **Pas de boost des matériaux.**
   - **POSITION et NORMAL en float, nœuds à l'identité, seul COLOR_0 quantifié,** comme pour `tree_pine`.
3. Pour les éléments fins sans texture (mousse, linge, rubans, et en V2 herbe, frondes, rideaux), je génère une vraie face arrière décalée de 4 mm, car `gfx_flora.js:74` rend les calques glb en FrontSide.
4. **V3 :** `gen_leaf_atlas.py` dessine l'atlas. `build_env.py` exporte troncs et décor en .glb bruts, et écrit les cartes de chaque clé dans `<clé>.leaves.json` (positions, normales sphériques, UV d'atlas, COLOR_0, indices, en repère glTF). Après `normalize_glb.py`, `inject_leaves.mjs` ajoute le mesh `leaves` et le matériau `leaves_mat`. Les cartes ne passent pas par `normalize_glb.py`, qui supprime UV et normales personnalisées et fusionnerait les matériaux.
5. `run_all.sh` enchaîne : atlas, génération, normalisation, injection, contrôles, copie dans `www/models/`, captures, contrôle de dessus et vues 25 m.

## Écarts avec le code (main e190074, et main actuel 445e0f1)

1. **« Le code charge déjà tout seul ces fichiers » est faux, sur e190074 comme sur 445e0f1.**
   - Aucune des 24 clés n'est dans `ASSET_MANIFEST` (`asset_manifest.js:9-28`).
   - `getAssetSync` et `loadAsset` renvoient `null` pour une clé absente (l. 75 et 85), et `preloadZone` ne parcourt que le manifeste.
   - `gfx_props.buildFallbackAsset` n'a pas de repli procédural pour ces clés.
   - Sur 445e0f1, `gfx_flora.js` n'utilise des glb que pour `tree_pine`, `tree_twisted_01`, `tree_dead_01`, `stump_01`, `reeds_01` et `rock_large`. Les calques grass, fern et bush ont la clé `null` et restent procéduraux.
   - Il faut donc que Claude les branche.
2. **Nombre de fichiers.** Le brief liste 24 fichiers (13 de végétation et 11 de décor), et non 26.
3. **Nœud `leaves`.** Le code ne lit aucun nœud par son nom exact.
   - `applyDarkDioramaRecipe` active le vent quand le chemin du mesh correspond à `/leaf|leaves|banner|cloth|cape/i` (l. 49). `leaves` passe, tout comme `cloth` pour le linge et les rubans.
   - Sur 445e0f1, `gfx_flora` décide du vent par calque et cuit toute l'instance (`bake()`). Le nom est alors ignoré, et l'arbre entier ondule, pondéré par la hauteur.
   - V3 : le vent sur `leaves` est vérifié avec le matériau alphaTest (shader simulé : `transformed.xz += uWindVec` présent, `alphatest_fragment` et `map_fragment` conservés).
4. **« 1 matériau si possible »** : c'est tenu pour 13 fichiers (en V3, buissons, fougère et herbes n'ont que `leaves_mat`). Les 11 autres en ont 2 : 10 ont un nœud vent plus une partie fixe, et `stilt_hut` a `base_interior` et `roof_detachable`, 1 matériau chacun.
   - La recette ne patche chaque matériau qu'une fois (`userData.darkDiorama`), et GLTFLoader partage l'instance de matériau.
   - Un matériau commun au tronc et aux feuilles recevrait donc le vent pour les deux, ou pour aucun, selon l'ordre de parcours.
   - Ces 2 matériaux sont vérifiés par `verify_env.mjs`.
5. **Rugosité et métal.** La recette force couleur × 0,55, rugosité 0,88 et métal 0,12 (l. 47), donc les valeurs du fichier sont écrasées. Le fer rouillé (torche, brasero) est cuit en couleur et n'est pas détecté comme métal, ce qui est voulu.
6. **`getInstancedSource` ne prend que le premier mesh** (l. 94). Pour un arbre à 2 nœuds, ce chemin perdrait le tronc ou le feuillage.
   - Pour l'instanciation massive, `bake()` de `gfx_flora` fusionne bien tous les nœuds (testé sur les 24 fichiers, pied à 0), **mais en V3 il jette les UV et le matériau** : les cartes deviendraient des quads opaques. Voir les notes pour Claude.
7. **Quantification.** Les positions restent en float, même pour le décor. Une position quantifiée met une translation et une échelle sur le nœud, ce qui casserait `getInstancedSource` (géométrie lue sans transform) et la pondération du vent (`position.y` objet). Le surcoût est d'environ 57 Ko sur les 8 décors concernés.
8. **Pivot de `torch_wall`.** Une torche murale ne peut pas avoir son « pivot au sol ». L'origine est en bas de la platine, plan du mur à Z = 0, avec la torche vers +Z. Il faut la placer à ~1,7 m sur un mur.
9. **Points d'émission des flammes.** `normalize_glb.py` supprime les empties qui ne sont pas des `Pivot_*`, donc il n'y a pas de nœud d'ancrage. Coordonnées glTF à utiliser pour les particules :
   - `campfire_01` : ≈ (0, 0,30, 0) ;
   - `torch_wall` : ≈ (0, 0,64, 0,40) ;
   - `brazier_ruin` : ≈ (0,02, 1,35, 0).
10. **`stilt_hut` est maintenant entrable (V2).** Il a un `roof_detachable`, voir plus haut. Il faut donc l'enregistrer avec `{ roof: true }` dans `ASSET_MANIFEST`, comme `house_z1_01`.
11. **`dead_tree_swamp`, `mushroom_cluster_01` et `log_fallen_01`** ont aussi un nœud `leaves` (mousse pendante, touffes, mousse et fougère) pour respecter « tous avec un nœud leaves ».
12. **Linge et rubans.** Le nœud `cloth` ondule en entier, bord supérieur compris, alors que la corde reste fixe. C'est le même comportement que `banner_z5`, avec un léger décollement par grand vent.
13. **Version du dépôt.** La consigne cite « main e190074 », mais origin/main est maintenant à 445e0f1 (PR #10 et #12 : `gfx_flora`, `biome`, `npc_look`, `gfx_human`). `npc_look.js` et `gfx_human.js` n'existent pas sur e190074. J'ai vérifié les deux, et la recette comme les chemins de chargement sont identiques.

14. **Textures (V3).** Le brief V1 disait « couleurs de sommets, textures ≤ 512² ». Les 11 fichiers à cartes ont désormais une texture : l'atlas externe partagé `veg_leaf_atlas.webp` (512², RGBA). Les 13 autres fichiers restent sans texture.
15. **`gfx_flora` rend les calques glb en FrontSide (`gfx_flora.js:74`).** Les cartes sont prévues double face (matériau glTF `doubleSided`). Si elles passent par `gfx_flora`, il faut garder `side: DoubleSide` en plus des UV, de la `map` et de `alphaTest`.

## Notes pour Claude (intégration)

- **Manifeste.** Ajouter les entrées dans `ASSET_MANIFEST`, par exemple :
  - `campfire_01: E('custom', 'set', 1, { light: true })` ;
  - `torch_wall: E('custom', 'set', 0, { light: true })` ;
  - `stilt_hut` et `dead_tree_swamp` en zone 3 ;
  - `statue_broken` et `brazier_ruin` en zone 4.
  Les buissons, l'herbe et la fougère se branchent plutôt dans `gfx_flora.LAYERS`.
- **Atlas V3 à charger : `www/textures/veg_leaf_atlas.webp`**, déjà référencé par les .glb (`../textures/veg_leaf_atlas.webp`, `EXT_texture_webp`) : rien à faire pour les set pieces, il suffit de copier le fichier dans `www/textures/` du dépôt avec les modèles. Matériau : **`alphaTest ≈ 0.5`**, `side: DoubleSide`, `transparent: false` (c'est ce que GLTFLoader produit à partir de `MASK` / `alphaCutoff 0.5` / `doubleSided`).
  - Un seul `THREE.Texture` partagé économiserait la mémoire GPU : GLTFLoader crée une texture par .glb (11 envois de 512² si tout est chargé, ≈ 1,4 Mo chacun avec mip-maps). Par exemple dans la recette : `if (m.map && m.map.name === 'veg_leaf_atlas') m.map = (SHARED.leaf ??= m.map);`.
  - Le rendu n'a pas d'antialiasing (`render3d.js:47`), donc pas d'alpha-to-coverage : si les houppiers « maigrissent » au loin (alpha moyenné par les mip-maps), descendre `alphaTest` vers 0,4 plutôt que de passer en transparent.
  - Facultatif : dans `patchDarkDioramaMaterial`, pour les feuilles, supprimer l'inversion de normale des faces arrière (`normal *= faceDirection;`) pour un éclairage uniforme des deux faces.
- **Végétation instanciée (`gfx_flora`).** Mettre la clé dans `LAYERS`, par exemple `['grass', 'grass_clump_01', …]`, `['fern', 'fern_01', …]`, `['bush', 'bush_01', …]`, ainsi que des calques chêne, bouleau et saule par biome.
  - **Note V3.1 — `bake()` de `gfx_flora.js` (main 445e0f1), adaptation confiée à Claude.** Lignes exactes à modifier pour garder les UV, la `map`, `alphaTest` et `DoubleSide` :
    - `gfx_flora.js:26` — `const P = [], N = [], C = [], I = [];` : ajouter un tableau `UV = []`.
    - `gfx_flora.js:29` — `const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color;` : lire aussi `g.attributes.uv`.
    - `gfx_flora.js:30` — `const mc = (Array.isArray(o.material) ? o.material[0] : o.material).color || _w;` : ici, la couleur de base du matériau est multipliée à COLOR_0. Pour une carte, cette couleur est blanche, mais c'est aussi là qu'on sait si le mesh porte l'atlas (`o.material.map`).
    - boucle des sommets `gfx_flora.js:32-36`, en particulier la l. 35 (`if (col) C.push(mc.r * col.getX(i), …)`) : pousser l'UV du sommet (`uv ? [uv.getX(i), uv.getY(i)] : [0, 0]`) ; les indices (l. 37-38) et `base` (l. 39) restent valables.
    - `gfx_flora.js:42-43` — création de la géométrie de sortie : `out.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));` à côté des attributs position, normal et color.
    - appelants : `createFlora` `gfx_flora.js:73` (`const geo = bake(glb || proc(name), …)`) et `upgradeFlora` `gfx_flora.js:156` (`l.im.geometry = bake(a, false);`). Ils n'ont rien à changer si `bake()` renvoie la géométrie avec ses UV.
    - matériau du calque : `gfx_flora.js:74` — `new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, side: key ? THREE.FrontSide : THREE.DoubleSide })`. Pour un calque à cartes, il faut `map:` l'atlas `veg_leaf_atlas.webp` (dans `www/textures/`, même convention que `gfx_textures.js`), `alphaTest: 0.5`, `transparent: false` et **`side: THREE.DoubleSide`**. Aujourd'hui, un calque à clé glb est en `FrontSide` : la moitié des cartes disparaîtrait selon l'angle.
    - Un seul matériau par `InstancedMesh` (1 calque = 1 draw call) : pour les arbres, tronc (sans texture) et cartes (atlas) sont 2 matériaux.
      - Soit 2 `InstancedMesh` par espèce (tronc / feuilles), chacun avec son matériau. Les feuilles gardent le vent du calque, et le tronc peut rester sans vent.
      - Soit cuire tout dans une géométrie, avec l'atlas et une cellule écorce opaque pour le tronc (cellule `bark` de l'atlas, UV des sommets du tronc pointant dedans). Alors un seul matériau MASK double face.
    - Normales : les cartes ont des normales sphériques dans le fichier. Ne pas passer `upNormals = true` pour elles : pour `fern`, l. 73 le fait (`name === 'grass' || name === 'flower' || name === 'fern'`).
  - `reserve/models_v2/` (V2, sans texture) reste seulement un **repli documenté**, si Claude préfère ne pas adapter `bake()` tout de suite.
- **Note V3.1 — `stilt_hut`, correction facultative de la boîte intérieure (base_interior + hauteur du joueur).** Emplacement exact :
  - `asset_manifest.js:154` — `if (!u.box) { u.box = new THREE.Box3().setFromObject(a); }` : boîte de tout l'asset, en AABB monde.
  - `asset_manifest.js:155` — `const inBox = u.box.containsPoint(_v.set(px, u.box.min.y + 0.5, pz));` : la hauteur testée est `box.min.y + 0.5`, donc le test est X/Z seul.
  - `asset_manifest.js:145` — signature `updateSetPieces(ctx, px, pz, dt, onIndoor)`, appelée par `render3d.js:207` avec `p.gridX * 2, p.gridY * 2` : aucune hauteur de joueur n'est transmise.
  - `asset_manifest.js:80` — `inst.userData = { …, roofs: [], roofK: 1 }` : on peut y ranger `floorY` (1,5 pour `stilt_hut`, 0 pour les maisons), par exemple depuis une option du manifeste.
  - Proposition : remplacer les l. 154-155 par une boîte **locale** calculée sur `base_interior` (nœud à l'identité), avec `min.y` relevé au plancher, et tester la position du joueur ramenée dans le repère de l'asset :
    ```js
    if (!u.box) { a.updateMatrixWorld(true); u.inv = a.matrixWorld.clone().invert(); const bi = a.getObjectByName('base_interior');
      bi.geometry.computeBoundingBox(); u.box = bi.geometry.boundingBox.clone(); u.box.min.y = u.floorY || 0; }
    const inBox = u.box.containsPoint(_v.set(px, py, pz).applyMatrix4(u.inv)); // py = hauteur des pieds du joueur (repère monde)
    ```
  - `py` doit être la hauteur des pieds du joueur. Elle n'existe pas dans l'appel actuel : il faut l'ajouter à `updateSetPieces` (`render3d.js:207`). Si le joueur suit toujours le sol (`ctx.hmap`, `render3d.js:137` `groundAt`), `py` = hauteur du sol sous le joueur, et passer sous la cabane reste « intérieur ». Il faut alors une notion de « joueur monté dans la cabane ». Sans hauteur de joueur, la seule amélioration possible sans code reste l'emprise réduite déjà livrée (3,34 × 3,09 m).
  - `roof_detachable` n'est pas touché : il reste détecté à `asset_manifest.js:81`.
- **Vent.**
  - Sur set piece, le vent est automatique sur `leaves` et `cloth`, cartes alphaTest comprises (vérifié).
  - Le tramage du feuillage (`dither = sway`, 445e0f1) s'appliquera aussi au linge et aux rubans. Passer `dither: false` si ce n'est pas voulu.
- **Ne jamais écraser la transformation des nœuds glTF.** Positionner le clone racine, comme `spawnSetPiece`. Tous les nœuds sont à l'identité, donc c'est sans risque.
- **Flammes.** Particules aux coordonnées du point 9. La lumière se règle avec `light: true`.

## Points à décider

1. **Teinte V3.1.** La teinte de l'atlas est corrigée (voir « V3.1 : teinte de l'atlas »). Reste la densité, réglable par espèce (`OAK_DENS`, `BIRCH_DENS`, `WILLOW_DENS`, `BUSH_DENS` dans `build_env.py`) dans les budgets.
2. **Atlas externe** : conservé, comme décidé par le Chef.
3. **`bake()` (`gfx_flora`)** : Claude l'adapte (lignes exactes dans les notes pour Claude). `reserve/models_v2/` n'est qu'un repli documenté.
4. **Boîte de `stilt_hut`** : correction facultative décrite dans les notes pour Claude (`asset_manifest.js:145`, `:154-155`, `render3d.js:207`). Elle demande une hauteur de joueur, qui n'est pas transmise aujourd'hui.
5. **Saturation du bouleau et de la paille** : valeurs V2 conservées, comme acceptées par le Chef.
