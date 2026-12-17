# Enchantia · Inventaire des modèles 3D

**Lot 1 · 17 décembre 2026 · [v21.27.0, révision 8983694](https://github.com/GuillaumDot/enchantia/tree/8983694804c1fb25888d79379b00a6b5d9a2aeab)**

**Commencer par la lanterne et la caisse fermée.** Sur trois mondes, on compte au moins 182 lanternes et 141 caisses par monde. Leurs formes simples permettent de déplacer des détails vers la peinture, sans mécanisme à reconstruire. La porte arrive ensuite pour sa présence dans chaque pièce visitable.

[Voir les dix comparaisons avant/après](planches/glb_lot1_avant_apres.webp) · [Ouvrir les 259 relevés techniques](INVENTAIRE_GLB.csv) · [Feuilleter les planches](#catalogue)

## Mesures avant et après

| Périmètre | GLB | Triangles avant → après | Ko avant → après | Textures avant → après |
|---|---:|---:|---:|---|
| Jeu · `www/models/` | 243 | 155 862 → 155 862 | 11 918,8 → 11 918,8 | 1 atlas 512 × 512 → même atlas |
| Hors jeu · `reserve/models/` | 16 | 12 468 → 12 468 | 801,9 → 801,9 | Aucune → aucune |
| Dépôt entier | **259** | **168 330 → 168 330** | **12 720,6 → 12 720,6** | **1 ressource distincte → 1** |

Variation des GLB **0 %**. Les totaux utilisent les octets avant arrondi, avec 1 Ko = 1 024 octets. L’atlas externe [veg_leaf_atlas.webp](../../www/textures/veg_leaf_atlas.webp) pèse 103 264 octets, comptés séparément. Les 11 modèles de feuillage qui le référencent partagent la même image. Les 232 autres GLB du jeu et les 16 en réserve utilisent des couleurs de sommets sans image. Le moteur ajoute notamment le grain du bois, le fer brossé et la laine par shader.

Le plafond global du jeu à +20 % est de **14 645 788 octets** de GLB pour une base de 12 204 824 octets. Interrompre les remplacements au-delà de cette limite. Surveiller en parallèle le poids des images externes, comptées une seule fois par ressource. Les planches restent dans `docs/`, hors du jeu.

## Dix remplacements proposés

Le classement privilégie la fréquence, le gain de lisibilité en petit format et les triangles économisables. Les mécanismes, la retouche d’animation et les marges de poids serrées augmentent le coût. Les rangs 1 à 9 relèvent du lot 2. Au lot 3, le loup passe en tête car son profil se distingue encore mal de celui du chien. **Aucun remplacement engagé.**

| Rang | Modèle | Présence | Triangles actuels → cible | Plafond Ko | Coût | Intervention proposée |
|---:|---|---:|---:|---:|---|---|
| 1 | `prop_lantern.glb` | 189 / 182 / 194 | 654 → 380 | 54,0 | Faible | Détacher le verre ambré du fer noirci. Alléger l’anneau et le toit sans changer les deux matériaux. |
| 2 | `prop_crate.glb` | 141 / 147 / 141 | 1 236 → 600 | 101,2 | Faible | Peindre joints, clous et entailles. Garder la traverse diagonale et la poignée en volume. |
| 3 | `prop_door_wood.glb` | 210 / 220 / 227 | 604 → 460 | 51,7 | Modéré | Éclaircir le chêne aux points de contact et mater les pentures. Verrouiller le battant sur `Pivot_Hinge`. |
| 4 | `prop_barrel.glb` | 115 / 132 / 147 | 512 → 500 | 43,4 | Faible | Séparer les douelles par la teinte, patiner le fer et salir le pied. Garder les quatre cercles. |
| 5 | `int_bench.glb` | 178 / 177 / 182 | 220 → 300 | 19,0 | Modéré | Marquer l’assise polie et le bois de bout. Adoucir deux arêtes sans déplacer la surface d’assise. |
| 6 | `woodpile.glb` | 120 / 119 / 116 | 585 → 500 | 61,7 | Faible | Distinguer les coupes d’aubier et les écorces, casser le bord du toit. Garder une seule primitive. |
| 7 | `int_chest.glb` | 126 / 129 / 129 | 960 → 700 | 79,7 | Modéré | Éclaircir l’entrée de serrure et le bord du couvercle. Séparer le fer du bois sans déplacer `Pivot_Lid`. |
| 8 | `market_stall.glb` | 20 / 20 / 20 | 1 350 → 1 050 | 121,6 | Modéré | Raccorder visuellement le bandeau à la toile, varier les ocres des fruits. Préserver le mouvement de `valance_cloth`. |
| 9 | `prop_cart.glb` | 20 / 21 / 27 | 1 344 → 1 050 | 99,3 | Élevé | Assouplir les sacs et salir les jantes. Conserver les îlots des roues, du moyeu et des brancards reconnus par `cart_rig.js`. |
| 10 | `beast_wolf.glb` | 16 / 17 / 17 | 772 → 3 000 | 66,9 | Élevé | Redessiner garrot, ventre, museau et queue. Distinguer le loup du chien. Refaire le test des quatre hanches après export. |

Les cibles sont des propositions. Pour les neuf objets, passer de **7 465 à 5 540 triangles** au total représenterait **−25,8 %** pour un exemplaire de chaque modèle. La caisse fermée compterait à elle seule 636 triangles de moins. Le banc remonterait de 220 à 300 pour adoucir les chants. Sa marge de seulement 4 500 octets impose de chiffrer UV et compression avant de peindre. Le loup doit tenir dans 68 536 octets, texture comprise, sans perdre ses composantes indexées.

**Textures envisagées** · Une image WebP 512 × 512 par modèle proposé, avec couleur peinte, rugosité pilotée par les matériaux et sans carte normale par défaut. Garder le contraste en mode de détail minimal. La colonne « Plafond Ko » correspond à +30 % par fichier, arrondi au dixième inférieur. Pour une image livrée séparément, inclure son coût dans le contrôle du remplacement.

**Risque à tester au lot 3** · La poule actuelle pèse 17 440 octets, pour un plafond de 22 672. À 3 000 triangles en liste et avec ses indices 16 bits actuels, les 9 000 indices prendraient déjà 18 000 octets. Il ne resterait que 4 672 octets pour les sommets, les matériaux, l’image et la structure GLB. Tester la faisabilité avant de refaire ce modèle. Le chargeur actuel lit le WebP et ne configure aucun décodeur KTX2.

### Comment lire les fréquences

Les nombres de la colonne « Présence » correspondent aux graines **7 / 42 / 4242**, dans cet ordre. Chaque monde est généré sous Node après fixation de `ENCHANTIA_SEED`, selon [le démarrage du test de simulation](../../scripts/soak.mjs). Les trois contiennent 13 bourgs et 30 autres sites. Leurs plans donnent 210, 220 et 227 pièces accessibles.

- Extérieurs du [bourg](../../www/src/gfx_town.js) et des [sites](../../www/src/settle_sites.js) · Compter les entrées de `props`, les accessoires de façade et les [jalons routiers](../../www/src/road_marks.js). Pour la graine 7, les 189 lanternes comprennent 75 décors et 114 jalons.
- [Intérieurs](../../www/src/interiors.js) · Compter les meubles des plans, plus un battant par [pièce ouverte](../../www/src/gfx_interior.js). Les 178 bancs comprennent 45 extérieurs et 133 intérieurs. Les 141 caisses comprennent 35 extérieures et 106 intérieures.
- Faune · Compter les loups vivants au démarrage avec `beastKind`. Les ajouts en cours de partie, le mobilier personnalisé et les véhicules mobiles supplémentaires sont exclus.

Ce relevé mesure le potentiel de réutilisation. La caméra, le chargement de proximité et les éléments instanciés déterminent le nombre effectivement visible. Aucun gain de FPS n’a été mesuré sur iPhone.

## Repères pour les lots suivants

- **Géométrie** · Les 700 primitives des deux répertoires sont indexées et portent `COLOR_0`. Aucun GLB ne contient de lumière ou de caméra. Garder le nom du fichier, les nœuds, le pivot local, l’avant +Z et l’échelle de 1 m par unité. Pour les dix cibles, le bas mesuré coïncide avec Y = 0 à 1 mm près. Les origines des poignées, pièces portées et éléments immergés sont spécifiques. Le quai descend à −1,602 m et la barque à −0,295 m.
- **Objets** · Respecter 300 à 1 500 triangles par remplacement. Garder les noms des matériaux, jusque dans les variantes `_02`. [gfx_surface.js](../../www/src/gfx_surface.js) s’en sert pour choisir le traitement. Les roues de la [charrette](../../www/src/cart_rig.js) sont reconnues par leurs composantes connexes et leurs dimensions. Conserver aussi les emprises de [foot_data.js](../../www/src/foot_data.js).
- **Bêtes** · Les 13 `beast_*` du jeu sont en dessous de la cible de 3 000 à 5 000 triangles. Les dix quadrupèdes passent [rigBeastGlb](../../www/src/beast_quad.js) avec des sommets affectés à chacune des quatre hanches. Un seul nom de maillage peut recouvrir plusieurs pièces. Garder leurs séparations et les index, y compris après soudure des positions à quatre décimales. La poule, le wyrm et l’anguille suivent [un autre pilote](../../www/src/beast_still.js). Préserver `_SEG` sur les deux créatures ondulantes.
- **Bâti** · Les sept `bldg_*` dépassent 1 500 triangles, de 1 578 à 3 116. Ces bâtiments sont à examiner au regard du budget décor. Préserver les toits séparés, les parties immergées et les pivots. Réserver le 1 024 × 1 024 aux bâtiments qui en ont besoin.
- **Humains** · Les deux bases adultes ont chacune 3 620 triangles avec leurs variantes internes. La vue lointaine en a 1 724. Les habits s’ajoutent au corps et doivent être évalués sur le personnage assemblé. Les 111 fichiers `hm_*` et `human_*` portent `_REGION`. Conserver les régions brutes, les noms de matériaux, les attaches et [la teinture](../../www/src/gfx_cloth.js). Les os, poids, morphologies et clips restent intacts. Les 240 clés du [manifeste](../../www/src/asset_manifest.js) sont présentes. Les deux enfants et le nourrisson passent par [le chargement humain](../../www/src/human_rig.js) et [les stades d’âge](../../www/src/rig_child.js).
- **Scripts** · [make_notice_board.mjs](../../scripts/make_notice_board.mjs) génère le panneau, [normalize_glb.py](../../scripts/normalize_glb.py) prépare les exports Blender et [audit_assets.py](../../scripts/audit_assets.py) vérifie les ressources. Adapter les anciens budgets avant un nouvel export. Le générateur `scripts/make_fauna_glb.mjs`, le renard, le lynx, le chamois et la goule appartiennent à la [PR #136](https://github.com/GuillaumDot/enchantia/pull/136), absente de la révision inventoriée.

## Catalogue

Les onze premières planches couvrent `www/models/`. La dernière couvre `reserve/models/`. Onze des seize fichiers de réserve sont identiques, octet pour octet, à des fichiers du jeu. Le tableau les conserve sous leurs chemins respectifs.

**Lecture** · Triangles = somme des nombres d’indices divisée par trois, vérifiée après chargement avec le GLTFLoader r170 du dépôt. « Prim. » compte les primitives du fichier. Le nombre d’appels de rendu dépend du moteur. « Aucune » indique l’absence d’image référencée. Le CSV fournit aussi les limites de poids exactes, dimensions, bornes, régions, matériaux, nœuds et identifiants Git.

**Rendus** · Vues de contrôle Blender, en pose de repos, avec éclairage commun, cadrage adapté à chaque fichier et teintes humaines d’exemple. Les primitives sont représentées avec leurs couleurs et l’atlas éventuel. Les shaders dynamiques, effets et animations du jeu ne sont pas reproduits. Pour les dix comparaisons, deux rendus indépendants à cadrage fixe ont donné les mêmes pixels RGBA avant compression.

**Avis visuel** · « Abouti » signale une forme expressive et cohérente. « Lisible » indique une fonction claire en petit format. « À affiner » relève un point visuel précis. « À alléger » signale un coût élevé au regard des détails visibles. Les versions `_lod1` sont jugées à distance, en complément du modèle principal.

| Planche | GLB | Triangles | Ko |
|---|---:|---:|---:|
| [01 · Places, rues et ateliers](planches/glb_bourg.webp) | 22 | 17 489 | 1243,4 |
| [02 · Mobilier et intérieurs](planches/glb_mobilier.webp) | 11 | 7 525 | 539,3 |
| [03 · Armes, protections et outils](planches/glb_armes.webp) | 27 | 6 552 | 372,6 |
| [04 · Faune, créatures et dépouilles](planches/glb_faune.webp) | 18 | 20 165 | 732,8 |
| [05 · Bâtiments et constructions](planches/glb_architecture.webp) | 24 | 33 206 | 2087,9 |
| [06 · Lieux, ruines et embarcations](planches/glb_lieux.webp) | 12 | 8 344 | 641,5 |
| [07 · Végétation et ressources](planches/glb_nature.webp) | 32 | 14 534 | 1230,1 |
| [08 · Corps, barbes et coiffures](planches/glb_corps.webp) | 27 | 19 478 | 2395,1 |
| [09 · Coiffes et casques](planches/glb_coiffes.webp) | 22 | 7 225 | 643,6 |
| [10 · Vêtements et armures modulaires](planches/glb_habits.webp) | 32 | 16 116 | 1488,1 |
| [11 · Capes et bagages](planches/glb_portage.webp) | 16 | 5 228 | 544,4 |
| [12 · Modèles de réserve](planches/glb_reserve.webp) | 16 | 12 468 | 801,9 |

## 01 · Places, rues et ateliers

![Places, rues et ateliers](planches/glb_bourg.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `brazier_ruin.glb` | 556 | 51,7 | Aucune | 1 | **Lisible** · La vasque ébréchée se détache du fût clair. Bon contraste au sommet. |
| `campfire_01.glb` | 480 | 46,1 | Aucune | 1 | **Abouti** · La couronne de pierres irrégulière encadre bien le foyer. Bûches de réserve visibles. |
| `forge_anvil.glb` | 1 328 | 87,9 | Aucune | 8 | **Lisible** · Cheminée haute et outils identifiables. Huit primitives pour un petit atelier. |
| `haystack.glb` | 432 | 32,7 | Aucune | 1 | **À affiner** · Le profil en dôme est clair. Les flancs lisses évoquent peu la paille. |
| `laundry_line.glb` | 430 | 30,7 | Aucune | 2 | **Abouti** · Le linge dépareillé casse la ligne tendue. Toile isolée pour le vent. |
| `market_stall.glb` | 1 350 | 93,5 | Aucune | 13 | **À affiner** · Le bandeau paraît suspendu sous la toile. Les denrées se confondent à distance. |
| `notice_board.glb` | 1 002 | 100,9 | Aucune | 1 | **Abouti** · Feuillets décalés et sceau rouge lisibles. Une seule primitive pour un fichier assez lourd. |
| `prop_barrel.glb` | 512 | 33,4 | Aucune | 4 | **À affiner** · Les quatre cerclages ressortent bien. Les douelles se fondent en un fût uni. |
| `prop_barrel_02.glb` | 808 | 54,5 | Aucune | 6 | **Abouti** · Le fût couché, le robinet et le berceau donnent une fonction distincte. |
| `prop_barricade.glb` | 434 | 30,5 | Aucune | 5 | **Lisible** · Traverses inclinées et débris convaincants. Garder les trois planches destructibles. |
| `prop_brazier.glb` | 670 | 50,4 | Aucune | 3 | **À affiner** · La coupe sombre et les trois pieds fins se lisent séparément. Vérifier leurs attaches. |
| `prop_cart.glb` | 1 344 | 76,5 | Aucune | 5 | **À affiner** · Brancards et rayons lisibles. Les sacs restent cubiques, les ridelles très planes. |
| `prop_cart_02.glb` | 1 340 | 87,5 | Aucune | 6 | **Lisible** · Roue tombée et caisse en biais signalent la panne même de loin. |
| `prop_crate.glb` | 1 236 | 77,8 | Aucune | 5 | **À alléger** · La diagonale suffit à identifier la caisse. Beaucoup de géométrie pour six faces presque planes. |
| `prop_crate_02.glb` | 1 324 | 84,5 | Aucune | 4 | **À alléger** · Le couvercle déposé distingue bien la variante. Les petits fruits coûtent cher au loin. |
| `prop_door_wood.glb` | 604 | 39,8 | Aucune | 2 | **À affiner** · Planches et pentures très proches en valeur. La poignée se perd sur le bois. |
| `prop_lantern.glb` | 654 | 41,6 | Aucune | 2 | **À alléger** · Anneau et toit très découpés pour 50 cm de haut. Le verre se lit peu sans éclairage. |
| `prop_portcullis.glb` | 996 | 65,6 | Aucune | 1 | **Lisible** · Les pointes et les vides restent nets. Coulissement vertical à préserver. |
| `prop_well.glb` | 828 | 58,8 | Aucune | 9 | **Lisible** · Le toit et la margelle donnent une bonne silhouette. Le seau se détache peu. |
| `signpost.glb` | 406 | 36,3 | Aucune | 1 | **Abouti** · Deux directions inégales, attaches et pied en pierre se lisent avec une primitive. |
| `torch_wall.glb` | 170 | 15,2 | Aucune | 1 | **Lisible** · Support simple et tête noircie. L’ancrage de flamme porte le détail en jeu. |
| `woodpile.glb` | 585 | 47,5 | Aucune | 1 | **À affiner** · Les bouts de bûches sont distincts. L’abri est dominé par une grande plaque unie. |

[Retour au catalogue](#catalogue)

## 02 · Mobilier et intérieurs

![Mobilier et intérieurs](planches/glb_mobilier.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `int_alchemy_table.glb` | 858 | 65,3 | Aucune | 1 | **Abouti** · Fioles colorées, alambic et livre ouvert différencient bien le métier. |
| `int_bed.glb` | 660 | 42,7 | Aucune | 6 | **Lisible** · La couverture rouge et le coussin suffisent à identifier le lit. Dessus très plat. |
| `int_bench.glb` | 220 | 14,6 | Aucune | 3 | **À affiner** · Le plateau nu domine. Une cheville haute attire plus le regard que les assemblages. |
| `int_bookshelf.glb` | 859 | 61,5 | Aucune | 1 | **Abouti** · Livres inclinés et rayons irréguliers. Bon relief pour une primitive. |
| `int_candelabra.glb` | 630 | 56,6 | Aucune | 2 | **Lisible** · Trois branches et pied évasé nets. Les tiges sont fines à distance. |
| `int_chair_wood.glb` | 472 | 35,9 | Aucune | 1 | **Abouti** · Dossier ajouré et siège rouge distinguent la chaise du banc. |
| `int_chest.glb` | 960 | 61,4 | Aucune | 5 | **À affiner** · La forme bombée est lisible. Serrure et sangles se perdent dans la masse sombre. |
| `int_cupboard.glb` | 846 | 63,2 | Aucune | 1 | **Abouti** · Portes cintrées, niches et vaisselle hiérarchisent bien la façade. |
| `int_hearth.glb` | 1 140 | 75,9 | Aucune | 7 | **Lisible** · Hotte et manteau donnent l’échelle. Le chaudron disparaît dans l’âtre sombre. |
| `int_rug.glb` | 224 | 17,5 | Aucune | 1 | **Abouti** · Liseré et damier lisibles en plongée. Peu de géométrie suffit à cette surface. |
| `int_table_wood.glb` | 656 | 44,6 | Aucune | 8 | **Lisible** · Pichets et pain racontent le repas. Huit primitives pour une table récurrente. |

[Retour au catalogue](#catalogue)

## 03 · Armes, protections et outils

![Armes, protections et outils](planches/glb_armes.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `armor_gambeson.glb` | 360 | 26,0 | Aucune | 5 | **À affiner** · Coutures et ceinture visibles. Le buste rectangulaire donne peu de volume au rembourrage. |
| `armor_mail.glb` | 354 | 22,4 | Aucune | 3 | **À affiner** · Ourlet denté et ceinture lisibles. Le torse en bloc distingue mal les mailles. |
| `armor_plate.glb` | 358 | 24,4 | Aucune | 4 | **Lisible** · Épaulières et arête centrale détachées. Bas de cuirasse très rectiligne. |
| `armor_robe.glb` | 204 | 16,1 | Aucune | 5 | **Lisible** · Étole et cordon contrastent avec la robe. Bas très rigide. |
| `armor_tunic.glb` | 276 | 19,0 | Aucune | 4 | **À affiner** · Pièces rapportées visibles. Les manches carrées se confondent avec les épaules. |
| `hm_tool_dagger.glb` | 168 | 6,9 | Aucune | 2 | **Lisible** · La garde courte contraste avec la poignée de cuir. |
| `hm_tool_dagger_lod1.glb` | 74 | 4,2 | Aucune | 2 | **Lisible** · La pointe reste visible, garde simplifiée. |
| `hm_tool_hammer.glb` | 248 | 8,8 | Aucune | 2 | **Lisible** · Fer court et manche droit. Le volume de tête reste net. |
| `hm_tool_hammer_lod1.glb` | 110 | 5,1 | Aucune | 2 | **Lisible** · Le fer garde sa largeur malgré des angles plus secs. |
| `hm_tool_hoe.glb` | 196 | 7,5 | Aucune | 2 | **Lisible** · La lame transversale distingue la houe du bâton. |
| `hm_tool_hoe_lod1.glb` | 86 | 4,4 | Aucune | 2 | **Lisible** · L’extrémité devient très fine. Vérifier de profil. |
| `hm_tool_lantern.glb` | 408 | 13,3 | Aucune | 2 | **Abouti** · Panneaux chauds et cadre sombre. L’anse est fine au-dessus du toit. |
| `hm_tool_lantern_lod1.glb` | 188 | 7,4 | Aucune | 2 | **Lisible** · Le contour de l’anse subsiste, vitrage plus anguleux. |
| `hm_tool_mace.glb` | 304 | 10,7 | Aucune | 2 | **Lisible** · Les ailettes distinguent la masse du marteau. |
| `hm_tool_mace_lod1.glb` | 194 | 7,7 | Aucune | 2 | **Lisible** · Les ailettes dominantes restent séparées. |
| `hm_tool_staff.glb` | 282 | 8,8 | Aucune | 1 | **Lisible** · Hampe droite et pommeau discret. Faible contraste entre les deux. |
| `hm_tool_staff_lod1.glb` | 124 | 4,6 | Aucune | 1 | **Lisible** · Le pommeau reste perceptible en vue rapprochée. |
| `hm_tool_stick.glb` | 180 | 6,1 | Aucune | 1 | **Lisible** · Les coudes du bois cassent la ligne du manche. |
| `hm_tool_stick_lod1.glb` | 78 | 3,4 | Aucune | 1 | **Lisible** · La courbure principale suffit à différencier le bâton. |
| `prost_art_z5.glb` | 336 | 22,3 | Aucune | 3 | **Abouti** · Laiton, axes noirs et articulation contrastent bien dans une petite pièce. |
| `prost_hook.glb` | 356 | 23,4 | Aucune | 3 | **Lisible** · Le crochet se détache du manchon. La courbe reste anguleuse de près. |
| `prost_pegleg.glb` | 308 | 19,6 | Aucune | 4 | **Lisible** · Les bagues métalliques séparent la tige de l’emboîture. |
| `wpn_axe.glb` | 216 | 15,6 | Aucune | 4 | **Lisible** · Bonne séparation du fer et du manche. Le tranchant est très droit. |
| `wpn_bow.glb` | 248 | 18,4 | Aucune | 5 | **À affiner** · Arc et corde convergent presque sur toute la hauteur. Courbure peu lisible de biais. |
| `wpn_shield.glb` | 388 | 27,6 | Aucune | 6 | **Abouti** · Le champ rouge, le bord et l’umbo donnent trois niveaux de lecture. |
| `wpn_spear.glb` | 246 | 17,8 | Aucune | 4 | **Lisible** · La pointe est distincte de la hampe mais très petite en vue de jeu. |
| `wpn_sword.glb` | 262 | 21,2 | Aucune | 5 | **Lisible** · La garde et la poignée ressortent. La lame paraît étroite de trois quarts. |

[Retour au catalogue](#catalogue)

## 04 · Faune, créatures et dépouilles

![Faune, créatures et dépouilles](planches/glb_faune.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `ambient_crow.glb` | 244 | 16,8 | Aucune | 3 | **Lisible** · Ailes découpées et bec net. Le corps noir absorbe les détails. |
| `ambient_rat.glb` | 262 | 20,4 | Aucune | 4 | **À affiner** · La queue donne la silhouette. Museau et moustaches paraissent détachés de profil. |
| `beast_bear.glb` | 832 | 54,3 | Aucune | 6 | **À affiner** · Les épaules et la croupe forment deux blocs. Le petit museau manque de volume. |
| `beast_boar.glb` | 860 | 56,9 | Aucune | 7 | **À affiner** · Défenses lisibles, ligne de soies en dents de scie et dos trop rectiligne. |
| `beast_chicken.glb` | 623 | 17,0 | Aucune | 4 | **Abouti** · Poitrine arrondie, queue et crête différenciées avec peu de faces. |
| `beast_cow.glb` | 1 604 | 32,0 | Aucune | 5 | **Abouti** · Robe pie, bassin et mufle bien différenciés. Cornes lisibles. |
| `beast_eel.glb` | 1 396 | 39,4 | Aucune | 5 | **Lisible** · Le corps courbe se détache bien de profil. La tête reste très discrète. |
| `beast_goat.glb` | 1 507 | 30,9 | Aucune | 5 | **Abouti** · Les cornes recourbées, la barbe et les jambes fines signent l’espèce. |
| `beast_horse.glb` | 1 304 | 78,1 | Aucune | 10 | **À affiner** · La selle sert de repère. Le poitrail, la croupe et les jambes restent cubiques. |
| `beast_hound.glb` | 948 | 61,7 | Aucune | 7 | **À affiner** · Collier utile de près. Profil en blocs trop proche du loup à distance. |
| `beast_pig.glb` | 1 506 | 29,3 | Aucune | 4 | **Abouti** · Museau, petites oreilles et queue courbe lisibles sur un volume continu. |
| `beast_sheep.glb` | 1 378 | 26,8 | Aucune | 4 | **Abouti** · La toison claire et les extrémités sombres séparent bien tête et corps. |
| `beast_stag.glb` | 1 032 | 63,1 | Aucune | 7 | **À affiner** · Bois reconnaissables. Torse anguleux et jambes droites donnent une pose raide. |
| `beast_wolf.glb` | 772 | 51,5 | Aucune | 7 | **À affiner** · Dos horizontal, flancs en parallélépipèdes et crête régulière brouillent la silhouette canine. |
| `beast_wyrm.glb` | 2 538 | 64,3 | Aucune | 4 | **Abouti** · La courbe du cou, les cornes et la crête restent reconnaissables de loin. |
| `corpse_stage1.glb` | 978 | 20,2 | Aucune | 4 | **Lisible** · La pose et le tissu clair ressortent sur le sol ovale. |
| `corpse_stage2.glb` | 1 209 | 34,8 | Aucune | 4 | **À affiner** · Le contour dentelé du sol attire plus l’œil que les indices de décomposition. |
| `corpse_stage3.glb` | 1 172 | 35,4 | Aucune | 3 | **Lisible** · Bassin et cage thoracique distincts. Les fragments isolés se perdent au sol. |

[Retour au catalogue](#catalogue)

## 05 · Bâtiments et constructions

![Bâtiments et constructions](planches/glb_architecture.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `bldg_barracks.glb` | 2 044 | 120,4 | Aucune | 2 | **Abouti** · La tour et la bannière identifient la caserne. Simplifier les créneaux les moins visibles. |
| `bldg_baths.glb` | 2 392 | 142,4 | Aucune | 2 | **Abouti** · Coupole verte et portique clair donnent un repère urbain fort. |
| `bldg_dock.glb` | 2 314 | 174,8 | Aucune | 1 | **À alléger** · Les pieux, tonneaux et planches forment un quai crédible. Préserver la partie immergée. |
| `bldg_forge.glb` | 1 878 | 113,3 | Aucune | 2 | **Lisible** · La cheminée domine bien. Les deux pans du toit sont assez uniformes. |
| `bldg_mill.glb` | 1 578 | 91,7 | Aucune | 3 | **Abouti** · Bonne diagonale des ailes et socle marqué. Conserver l’axe des pales. |
| `bldg_stable.glb` | 1 993 | 117,7 | Aucune | 2 | **Lisible** · Le large auvent et les bottes de foin indiquent l’usage. Toiture peu nuancée. |
| `bldg_temple.glb` | 3 116 | 175,4 | Aucune | 2 | **À alléger** · Rosace, flèche et contreforts distincts. Simplifier les répétitions sous toiture. |
| `bridge_wood.glb` | 1 340 | 76,7 | Aucune | 4 | **À affiner** · Les cordages guident le regard. L’ouverture du tablier est très marquée en plongée. |
| `castle_gate_z5.glb` | 1 342 | 85,8 | Aucune | 9 | **Lisible** · Tours et porte massive donnent l’échelle. Neuf primitives pour cet ensemble. |
| `castle_wall_z5.glb` | 1 324 | 84,1 | Aucune | 7 | **Lisible** · Les assises irrégulières fonctionnent bien. Sept primitives sur un élément répété. |
| `fence_wood.glb` | 684 | 41,8 | Aucune | 4 | **Lisible** · Piquets de hauteurs variées et latte tombée donnent un aspect usé. |
| `forge_master.glb` | 789 | 65,1 | Aucune | 1 | **Abouti** · Hotte et braises séparées par un contraste net. Une primitive suffit. |
| `house_z1_01.glb` | 1 342 | 78,3 | Aucune | 2 | **À affiner** · Le toit ocre occupe presque toute la vue haute. Peu de variation de chaume. |
| `house_z1_02.glb` | 1 332 | 76,9 | Aucune | 2 | **Lisible** · L’ardoise grise sépare cette variante des toits ocre. Façade proche de la première. |
| `house_z1_03.glb` | 1 376 | 78,9 | Aucune | 2 | **Lisible** · Le petit appentis différencie le flanc. Toit encore proche de la première maison. |
| `mill.glb` | 782 | 61,0 | Aucune | 2 | **Abouti** · Pierre, manivelle et trémie bien séparées. La meule a son propre axe. |
| `palisade_burnt.glb` | 472 | 33,9 | Aucune | 4 | **Abouti** · Pointes rompues, pieux inclinés et cendres lisibles en silhouette. |
| `roof.glb` | 588 | 46,8 | Aucune | 1 | **Lisible** · Tuiles bien séparées. Le quadrillage très régulier évoque peu l’usure. |
| `stilt_hut.glb` | 1 146 | 93,9 | Aucune | 2 | **Abouti** · Pilotis obliques et galerie donnent une silhouette reconnaissable dans le marais. |
| `tavern_z1.glb` | 1 280 | 70,5 | Aucune | 2 | **À affiner** · L’enseigne rouge est discrète. Le grand toit rappelle trop celui des maisons. |
| `tavern_z1_02.glb` | 1 280 | 70,6 | Aucune | 2 | **À affiner** · Version ardoise reconnaissable au toit. L’entrée reste difficile à lire de loin. |
| `wall_stone.glb` | 808 | 60,7 | Aucune | 1 | **Lisible** · Les joints et les teintes des pierres ressortent bien. Arêtes très nettes. |
| `wall_wood.glb` | 664 | 48,5 | Aucune | 1 | **Abouti** · La diagonale sombre et les fixations distinguent le panneau des murs de pierre. |
| `watchtower_z2.glb` | 1 342 | 78,7 | Aucune | 2 | **Lisible** · Le couronnement en bois marque la hauteur. Le bas de tour reste uniforme. |

[Retour au catalogue](#catalogue)

## 06 · Lieux, ruines et embarcations

![Lieux, ruines et embarcations](planches/glb_lieux.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `archway_stone.glb` | 1 348 | 87,3 | Aucune | 6 | **Abouti** · Voussoirs marqués et feuilles localisées. Le vide central reste net. |
| `banner_z5.glb` | 532 | 33,6 | Aucune | 5 | **Abouti** · Découpe en queue et motif clair lisibles. Garder la toile mobile. |
| `boat_barque.glb` | 854 | 81,0 | Aucune | 3 | **Abouti** · Bancs, coque et deux avirons bien distincts. Respecter les pivots et la flottaison. |
| `boat_row.glb` | 580 | 40,4 | Aucune | 6 | **Lisible** · Les bancs et le filet définissent l’intérieur. La poupe est très anguleuse. |
| `cave_entrance.glb` | 1 121 | 99,5 | Aucune | 1 | **Abouti** · Parement irrégulier et entrée sombre guident le joueur vers le passage. |
| `pillar_broken.glb` | 404 | 29,3 | Aucune | 4 | **Lisible** · La colonne fendue et le bloc au sol forment un jalon clair. |
| `rubble_pile.glb` | 442 | 34,1 | Aucune | 4 | **Lisible** · Les poutres tranchent avec les moellons. Le petit tas se lit en plongée. |
| `ruin_wall_01.glb` | 1 000 | 65,0 | Aucune | 6 | **Lisible** · Le sommet en escalier reste net de loin. Les angles des blocs sont répétitifs. |
| `shrine_z1.glb` | 613 | 53,6 | Aucune | 2 | **Abouti** · Toituron incliné, rubans rouges et socle moussu identifient l’oratoire. |
| `statue_broken.glb` | 500 | 49,1 | Aucune | 1 | **À affiner** · Le socle est convaincant. Le fragment clair évoque peu une sculpture. |
| `throne_z5.glb` | 538 | 37,9 | Aucune | 7 | **Lisible** · Dossier haut et assise rouge lisibles. Petites garnitures peu visibles à distance. |
| `tombstone_01.glb` | 412 | 30,7 | Aucune | 6 | **Lisible** · La dalle inclinée suggère la tombe. Stèle uniforme, six primitives en série. |

[Retour au catalogue](#catalogue)

## 07 · Végétation et ressources

![Végétation et ressources](planches/glb_nature.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `bush_01.glb` | 234 | 20,1 | 512 × 512 WebP | 1 | **Abouti** · Feuilles vertes et rousses séparées. Masse compacte pour une seule primitive. |
| `bush_02.glb` | 212 | 18,2 | 512 × 512 WebP | 1 | **Abouti** · Feuillage roux et baies visibles. Bon contraste avec le premier buisson. |
| `bush_03.glb` | 199 | 16,8 | 512 × 512 WebP | 1 | **Lisible** · La forme ajourée allège la touffe. Les vides dominent de profil. |
| `crop_stage1.glb` | 557 | 38,4 | Aucune | 2 | **Lisible** · Sillons et jeunes pousses distincts en plongée. Faible hauteur intentionnelle. |
| `crop_stage2.glb` | 692 | 46,3 | Aucune | 2 | **Abouti** · Les tiges vertes se détachent du sol. Stade intermédiaire reconnaissable. |
| `crop_stage3.glb` | 887 | 56,0 | Aucune | 2 | **Abouti** · La hauteur et les épis dorés signalent la récolte à distance. |
| `dead_tree_swamp.glb` | 523 | 52,4 | Aucune | 2 | **Abouti** · Racines écartées et végétation pendante donnent une silhouette de marais. |
| `fern_01.glb` | 54 | 4,8 | 512 × 512 WebP | 1 | **Abouti** · Frondes rayonnantes bien découpées avec très peu de triangles. |
| `grass_clump_01.glb` | 12 | 2,7 | 512 × 512 WebP | 1 | **Lisible** · La touffe verte reste dense grâce à l’atlas. Surveiller la superposition des cartes. |
| `grass_clump_02.glb` | 12 | 2,7 | 512 × 512 WebP | 1 | **Lisible** · Les brins secs se distinguent de la touffe verte pour le même coût. |
| `log_fallen_01.glb` | 259 | 26,3 | Aucune | 2 | **Lisible** · Extrémité claire et mousse en relief. Tronc très cylindrique. |
| `mushroom_cluster_01.glb` | 256 | 20,2 | Aucune | 2 | **Abouti** · Tailles et couleurs variées. Les chapeaux se détachent du sous-bois. |
| `ore_coal.glb` | 636 | 58,9 | Aucune | 1 | **Lisible** · Inclusions noires lisibles en lumière claire. Peu de contraste dans l’ombre. |
| `ore_copper.glb` | 580 | 56,1 | Aucune | 2 | **Abouti** · Le vert-de-gris autour des éclats cuivrés distingue rapidement le filon. |
| `ore_gold.glb` | 612 | 58,9 | Aucune | 2 | **Abouti** · Les éclats jaunes ressortent de la roche sombre sans surcharger le bloc. |
| `ore_iron.glb` | 540 | 52,2 | Aucune | 2 | **Lisible** · La teinte rouille sépare le fer de la gangue. Le relief reste discret. |
| `ore_silver.glb` | 436 | 42,0 | Aucune | 2 | **À affiner** · Les inclusions grises se confondent avec la roche sous une lumière neutre. |
| `ore_starsteel.glb` | 500 | 46,5 | Aucune | 2 | **Abouti** · Cristaux violets saillants et arêtes obliques distinguent le métal rare. |
| `reeds_01.glb` | 320 | 19,6 | Aucune | 3 | **À affiner** · Les extrémités brunes semblent flotter au-dessus des tiges fines. |
| `rock_large.glb` | 340 | 26,8 | Aucune | 3 | **Lisible** · Mousse et éclats cassent le volume principal. Quelques arêtes très régulières. |
| `stump_01.glb` | 464 | 34,9 | Aucune | 6 | **Abouti** · La hache plantée et les racines donnent une silhouette expressive. |
| `tree_birch_01.glb` | 631 | 59,2 | 512 × 512 WebP | 2 | **Abouti** · Le tronc blanc et la couronne élancée identifient le bouleau de loin. |
| `tree_dead_01.glb` | 360 | 28,1 | Aucune | 2 | **Lisible** · Branches brisées et bois au sol lisibles. Tronc très rectiligne. |
| `tree_dead_02.glb` | 224 | 18,5 | Aucune | 3 | **Lisible** · La cavité et l’inclinaison distinguent la variante avec moins de géométrie. |
| `tree_oak_01.glb` | 770 | 73,5 | 512 × 512 WebP | 2 | **Abouti** · Tronc fourchu et feuillage compact. Bonne séparation des masses. |
| `tree_oak_02.glb` | 724 | 69,1 | 512 × 512 WebP | 2 | **Abouti** · La couronne rousse inclinée apporte une variation chromatique nette. |
| `tree_oak_03.glb` | 809 | 77,2 | 512 × 512 WebP | 2 | **Abouti** · Le large houppier et les racines saillantes différencient le grand arbre. |
| `tree_pine.glb` | 599 | 43,4 | Aucune | 1 | **À affiner** · Étages bien lisibles mais contours très géométriques face aux feuillus. |
| `tree_pine_02.glb` | 689 | 47,9 | Aucune | 1 | **À alléger** · Silhouette fuselée claire. Davantage de triangles pour des étages très proches. |
| `tree_pine_03.glb` | 431 | 31,1 | Aucune | 1 | **Lisible** · Étages larges et irréguliers. Bon rapport volume et géométrie. |
| `tree_twisted_01.glb` | 272 | 22,6 | Aucune | 4 | **À affiner** · Tronc coudé convaincant. La couronne compacte évoque des blocs. |
| `tree_willow_01.glb` | 700 | 58,6 | 512 × 512 WebP | 2 | **Abouti** · Frondes tombantes très reconnaissables. Surveiller leur recouvrement en gros plan. |

[Retour au catalogue](#catalogue)

## 08 · Corps, barbes et coiffures

![Corps, barbes et coiffures](planches/glb_corps.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `hm_beard_full.glb` | 444 | 37,3 | Aucune | 1 | **Lisible** · Barbe large, pointe longue et moustache saillante. |
| `hm_beard_full_lod1.glb` | 198 | 20,0 | Aucune | 1 | **Lisible** · La pointe et les pattes latérales restent distinctes. |
| `hm_beard_goatee.glb` | 252 | 24,9 | Aucune | 1 | **Lisible** · Bouc allongé et moustache bien séparés. |
| `hm_beard_goatee_lod1.glb` | 112 | 14,4 | Aucune | 1 | **Lisible** · Le bouc reste identifiable sous la lèvre. |
| `hm_beard_mustache.glb` | 160 | 18,7 | Aucune | 1 | **À affiner** · La moustache forme un bandeau presque droit. |
| `hm_beard_mustache_lod1.glb` | 72 | 11,6 | Aucune | 1 | **À affiner** · Le bandeau s’aplatit encore à distance. |
| `hm_beard_short.glb` | 444 | 37,3 | Aucune | 1 | **Lisible** · Le menton court distingue la coupe de la barbe pleine. |
| `hm_beard_short_lod1.glb` | 198 | 20,0 | Aucune | 1 | **Lisible** · Le contour court tient avec moins de faces. |
| `hm_hair_bun.glb` | 384 | 31,6 | Aucune | 1 | **Lisible** · Chignon rond bien détaché de la calotte. |
| `hm_hair_bun_lod1.glb` | 172 | 17,5 | Aucune | 1 | **Lisible** · La boule arrière reste visible avec une section simplifiée. |
| `hm_hair_long.glb` | 532 | 44,1 | Aucune | 1 | **Lisible** · Masse couvrante et pointes basses découpées. |
| `hm_hair_long_lod1.glb` | 238 | 23,8 | Aucune | 1 | **Lisible** · L’ourlet des mèches demeure irrégulier. |
| `hm_hair_pony.glb` | 416 | 34,9 | Aucune | 1 | **Lisible** · La queue étroite se détache du crâne. Attache visible. |
| `hm_hair_pony_lod1.glb` | 188 | 19,6 | Aucune | 1 | **Lisible** · Queue maintenue, profil plus droit au loin. |
| `hm_hair_short.glb` | 320 | 27,6 | Aucune | 1 | **À affiner** · Calotte bombée et frange assez uniforme. |
| `hm_hair_short_lod1.glb` | 144 | 15,7 | Aucune | 1 | **À affiner** · Les quelques mèches frontales se fondent en un bloc. |
| `hm_hair_topknot.glb` | 274 | 25,2 | Aucune | 1 | **Abouti** · Nœud haut distinct du chignon porté derrière la tête. |
| `hm_hair_topknot_lod1.glb` | 124 | 14,7 | Aucune | 1 | **Lisible** · Le nœud reste bien séparé de la calotte. |
| `hm_hair_wild.glb` | 360 | 30,1 | Aucune | 1 | **Abouti** · Mèches obliques et contour asymétrique bien lisibles. |
| `hm_hair_wild_lod1.glb` | 162 | 16,7 | Aucune | 1 | **Lisible** · Les grandes mèches pointues survivent à la réduction. |
| `human_base_f.glb` | 3 620 | 521,7 | Aucune | 14 | **Lisible** · Silhouette adulte claire et articulée. Les 35 clips contribuent au poids. |
| `human_base_f_lod1.glb` | 1 724 | 215,7 | Aucune | 14 | **Lisible** · Proportions conservées à distance, contours simplifiés et quatre clips. |
| `human_base_m.glb` | 3 620 | 521,1 | Aucune | 14 | **Lisible** · Volumes du torse et des membres distincts. Les 35 clips contribuent au poids. |
| `human_base_m_lod1.glb` | 1 724 | 215,6 | Aucune | 14 | **Lisible** · Silhouette masculine stable en vue réduite. Quatre clips intégrés. |
| `human_child.glb` | 1 428 | 209,6 | Aucune | 6 | **Lisible** · Proportions enfantines et tête bien lisibles. Deux clips intégrés. |
| `human_child_f.glb` | 1 428 | 209,7 | Aucune | 6 | **Lisible** · Gabarit enfant distinct à taille réelle. Deux clips intégrés. |
| `human_infant.glb` | 740 | 16,0 | Aucune | 1 | **Lisible** · L’emmaillotage et les liens ocres restent lisibles. Modèle statique. |

[Retour au catalogue](#catalogue)

## 09 · Coiffes et casques

![Coiffes et casques](planches/glb_coiffes.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `hm_bandana.glb` | 280 | 27,0 | Aucune | 1 | **Lisible** · Le nœud et les pans arrière sont distincts du bonnet. |
| `hm_bandana_lod1.glb` | 126 | 15,9 | Aucune | 1 | **Lisible** · Le nœud reste visible, la calotte devient plus facettée. |
| `hm_cap.glb` | 348 | 29,4 | Aucune | 1 | **Lisible** · Le revers épais donne une bonne assise au bonnet. |
| `hm_cap_lod1.glb` | 156 | 16,3 | Aucune | 1 | **Lisible** · Le revers est conservé. Sommet plus anguleux. |
| `hm_circlet.glb` | 200 | 21,7 | Aucune | 1 | **Lisible** · Le cabochon rouge marque l’avant du cercle doré. |
| `hm_circlet_lod1.glb` | 90 | 13,5 | Aucune | 1 | **Lisible** · L’anneau devient très fin mais la pierre reste visible. |
| `hm_cowl.glb` | 668 | 54,3 | Aucune | 1 | **Lisible** · Pointe arrière et col ample. Contrôler leur raccord une fois portés. |
| `hm_cowl_lod1.glb` | 300 | 28,4 | Aucune | 1 | **Lisible** · Le col conserve son ouverture, pointe très marquée. |
| `hm_fur.glb` | 448 | 34,9 | Aucune | 1 | **À affiner** · Rebord épais mais peu de rupture entre poil et calotte. |
| `hm_fur_lod1.glb` | 200 | 18,9 | Aucune | 1 | **Lisible** · L’épaisseur du bord reste visible sur le profil réduit. |
| `hm_hood.glb` | 668 | 54,2 | Aucune | 1 | **Lisible** · Retour du front et large col. La jonction se juge sur le corps. |
| `hm_hood_lod1.glb` | 299 | 28,5 | Aucune | 1 | **Lisible** · Ouverture du visage conservée. Bord du col anguleux. |
| `hm_horned.glb` | 584 | 48,2 | Aucune | 2 | **Abouti** · Les deux cornes claires se détachent de la calotte sombre. |
| `hm_horned_lod1.glb` | 262 | 26,9 | Aucune | 2 | **Lisible** · Cornes et nasal restent identifiables à distance. |
| `hm_kettle.glb` | 584 | 46,4 | Aucune | 1 | **Abouti** · Large bord et couronne de rivets bien lisibles. |
| `hm_kettle_lod1.glb` | 262 | 25,4 | Aucune | 1 | **Lisible** · La largeur du bord différencie encore le casque. |
| `hm_nasal.glb` | 440 | 36,0 | Aucune | 1 | **Lisible** · La barre frontale donne une direction au casque. |
| `hm_nasal_lod1.glb` | 198 | 20,2 | Aucune | 1 | **Lisible** · La barre centrale garde sa longueur. |
| `hm_skullcap.glb` | 256 | 23,7 | Aucune | 1 | **À affiner** · Calotte très simple. L’ourlet se distingue peu du sommet. |
| `hm_skullcap_lod1.glb` | 114 | 13,8 | Aucune | 1 | **Lisible** · La forme arrondie reste lisible à distance. |
| `hm_straw.glb` | 512 | 39,0 | Aucune | 1 | **Abouti** · Large aile et ruban sombre signent le chapeau de paille. |
| `hm_straw_lod1.glb` | 230 | 20,8 | Aucune | 1 | **Lisible** · La largeur et le ruban restent lisibles de haut. |

[Retour au catalogue](#catalogue)

## 10 · Vêtements et armures modulaires

![Vêtements et armures modulaires](planches/glb_habits.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `hm_apron.glb` | 408 | 39,2 | Aucune | 1 | **Lisible** · Tablier étroit et liens fins. La bavette reste très plane. |
| `hm_apron_lod1.glb` | 182 | 22,2 | Aucune | 1 | **Lisible** · La bavette garde son aplomb. Sangles anguleuses. |
| `hm_gambeson.glb` | 760 | 66,3 | Aucune | 1 | **Lisible** · La coupe épaisse couvre bien le torse. Le matelassage vient du shader. |
| `hm_gambeson_lod1.glb` | 342 | 33,7 | Aucune | 1 | **Lisible** · Les manches gardent leur volume malgré des pans plus droits. |
| `hm_gambeson_f.glb` | 760 | 66,7 | Aucune | 1 | **Lisible** · Buste ajusté et manches rembourrées différenciées. |
| `hm_gambeson_f_lod1.glb` | 342 | 33,8 | Aucune | 1 | **Lisible** · Le cintrage reste perceptible, arêtes plus franches. |
| `hm_gloves.glb` | 512 | 44,7 | Aucune | 1 | **Lisible** · Manchettes épaisses et doigts groupés. Paire identifiable de loin. |
| `hm_gloves_lod1.glb` | 230 | 23,6 | Aucune | 1 | **Lisible** · Les manchettes subsistent, doigts peu différenciés. |
| `hm_greaves.glb` | 664 | 56,2 | Aucune | 1 | **Abouti** · Genouillères et bords supérieurs en relief sur les deux pièces. |
| `hm_greaves_lod1.glb` | 298 | 29,2 | Aucune | 1 | **Lisible** · Le genou reste séparé du tibia en silhouette. |
| `hm_mail.glb` | 752 | 65,2 | Aucune | 1 | **Lisible** · Tunique longue et capuchon distincts. Les anneaux viennent du shader. |
| `hm_mail_lod1.glb` | 338 | 33,1 | Aucune | 1 | **Lisible** · L’ourlet reste lisible. Manches plus rigides. |
| `hm_mail_f.glb` | 752 | 65,5 | Aucune | 1 | **Lisible** · Taille ajustée et pan inférieur bien séparés du col. |
| `hm_mail_f_lod1.glb` | 338 | 33,3 | Aucune | 1 | **Lisible** · Le galbe reste clair malgré les facettes du torse. |
| `hm_pauldrons_leather.glb` | 680 | 62,0 | Aucune | 1 | **Lisible** · Écailles de cuir et sangles détachées du bras au repos. |
| `hm_pauldrons_leather_lod1.glb` | 306 | 32,5 | Aucune | 1 | **Lisible** · Les couches se distinguent toujours sur l’épaule. |
| `hm_pauldrons_plate.glb` | 776 | 71,5 | Aucune | 1 | **Abouti** · Épaulette segmentée avec rebord et attaches métalliques. |
| `hm_pauldrons_plate_lod1.glb` | 348 | 37,9 | Aucune | 1 | **Lisible** · Les bandes métalliques conservent leur étagement. |
| `hm_plate.glb` | 840 | 74,4 | Aucune | 1 | **Lisible** · Le plastron et les lames du bassin se détachent. Torse anguleux. |
| `hm_plate_lod1.glb` | 378 | 37,3 | Aucune | 1 | **Lisible** · Les plaques basses restent lisibles. Vérifier le pli de taille. |
| `hm_rags.glb` | 648 | 57,3 | Aucune | 1 | **À affiner** · La déchirure de taille reste discrète sur une silhouette très régulière. |
| `hm_rags_lod1.glb` | 290 | 29,5 | Aucune | 1 | **À affiner** · La petite déchirure est difficile à distinguer de loin. |
| `hm_robe.glb` | 880 | 73,9 | Aucune | 1 | **Lisible** · Coupe longue et manches larges. Le galon est peu visible. |
| `hm_robe_lod1.glb` | 394 | 37,2 | Aucune | 1 | **Lisible** · Le bas évasé reste net. Les plis se simplifient. |
| `hm_robe_f.glb` | 880 | 74,4 | Aucune | 1 | **Lisible** · La ceinture souligne la taille sur un tissu assez uni. |
| `hm_robe_f_lod1.glb` | 394 | 37,5 | Aucune | 1 | **Lisible** · La taille demeure distincte du bas de robe. |
| `hm_tabard.glb` | 508 | 46,1 | Aucune | 1 | **Lisible** · Les panneaux droits laissent les flancs ouverts. Motif discret. |
| `hm_tabard_lod1.glb` | 226 | 25,5 | Aucune | 1 | **Lisible** · Les ouvertures latérales conservent la coupe. |
| `hm_tunic.glb` | 872 | 74,1 | Aucune | 1 | **Lisible** · Manches courtes et jupe cintrée. Peu de détails sans teinte. |
| `hm_tunic_lod1.glb` | 392 | 37,0 | Aucune | 1 | **Lisible** · La taille et les manches restent reconnaissables. |
| `hm_vest.glb` | 432 | 43,0 | Aucune | 1 | **Abouti** · Ouverture centrale et boutons contrastés identifient le gilet. |
| `hm_vest_lod1.glb` | 194 | 24,3 | Aucune | 1 | **Lisible** · Ouverture préservée, les boutons se lisent moins. |

[Retour au catalogue](#catalogue)

## 11 · Capes et bagages

![Capes et bagages](planches/glb_portage.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `hm_basket.glb` | 544 | 51,0 | Aucune | 1 | **Lisible** · Le rebord du panier et les bretelles se distinguent bien. |
| `hm_basket_lod1.glb` | 240 | 27,6 | Aucune | 1 | **Lisible** · Le rebord reste ouvert, les attaches se simplifient. |
| `hm_bedroll.glb` | 364 | 37,0 | Aucune | 1 | **Lisible** · Rouleau arrondi et deux liens bien séparés. |
| `hm_bedroll_lod1.glb` | 128 | 18,3 | Aucune | 1 | **Lisible** · Section nettement polygonale, attaches conservées. |
| `hm_bigpack.glb` | 708 | 65,2 | Aucune | 1 | **Abouti** · Armature, paquetage et accessoires racontent le voyage. |
| `hm_bigpack_lod1.glb` | 280 | 32,0 | Aucune | 1 | **Lisible** · Le cadre reste net. Le petit récipient perd en rondeur. |
| `hm_cloak.glb` | 560 | 49,0 | Aucune | 1 | **Lisible** · Attache haute et pans droits, peu de plis visibles au repos. |
| `hm_cloak_lod1.glb` | 250 | 26,5 | Aucune | 1 | **Lisible** · Les deux pans restent distincts sur les côtés. |
| `hm_cloak_fur.glb` | 668 | 58,5 | Aucune | 1 | **Abouti** · Le large col clair détache le manteau de laine. |
| `hm_cloak_fur_lod1.glb` | 298 | 30,4 | Aucune | 1 | **Lisible** · Le col garde une bonne largeur, bord plus géométrique. |
| `hm_pack.glb` | 296 | 32,6 | Aucune | 1 | **Lisible** · Un rouleau surmonte le sac. Les attaches sont très fines. |
| `hm_pack_lod1.glb` | 130 | 19,6 | Aucune | 1 | **Lisible** · Le rouleau devient prismatique, silhouette globale conservée. |
| `hm_quiver.glb` | 328 | 36,6 | Aucune | 1 | **Abouti** · Fûts et empennages dépassent clairement du tube. |
| `hm_quiver_lod1.glb` | 144 | 21,7 | Aucune | 1 | **Lisible** · La sangle et le faisceau de flèches restent lisibles. |
| `hm_satchel.glb` | 200 | 24,0 | Aucune | 1 | **Lisible** · Sac court et bandoulière oblique lisibles. |
| `hm_satchel_lod1.glb` | 90 | 14,5 | Aucune | 1 | **Lisible** · Bandoulière conservée, poche plus anguleuse. |

[Retour au catalogue](#catalogue)

## 12 · Modèles de réserve

![Modèles de réserve](planches/glb_reserve.webp)

| Fichier | Triangles | Ko | Texture | Prim. | Qualité actuelle |
|---|---:|---:|---|---:|---|
| `base_mesh_humanoid.glb` | 352 | 31,4 | Aucune | 12 | **À affiner** · Ancien mannequin en blocs, sans squelette ni régions de teinte. |
| `beast_bear.glb` | 832 | 54,3 | Aucune | 6 | **À affiner** · Identique à beast_bear.glb du jeu. Les épaules et la croupe forment deux blocs. Le petit museau manque de volume. |
| `beast_stag.glb` | 1 032 | 63,1 | Aucune | 7 | **À affiner** · Identique à beast_stag.glb du jeu. Bois reconnaissables. Torse anguleux et jambes droites donnent une pose raide. |
| `beast_wolf_v2.glb` | 784 | 52,8 | Aucune | 8 | **À affiner** · Une primitive de plus que le loup actif. Même dos rigide et garrot en pointes. |
| `house_z1_01_v2.glb` | 1 332 | 76,9 | Aucune | 2 | **Lisible** · Identique à house_z1_02.glb du jeu. L’ardoise grise sépare cette variante des toits ocre. Façade proche de la première. |
| `house_z1_01_v3.glb` | 1 376 | 78,9 | Aucune | 2 | **Lisible** · Identique à house_z1_03.glb du jeu. Le petit appentis différencie le flanc. Toit encore proche de la première maison. |
| `prop_barrel_v2.glb` | 808 | 54,5 | Aucune | 6 | **Abouti** · Identique à prop_barrel_02.glb du jeu. Le fût couché, le robinet et le berceau donnent une fonction distincte. |
| `prop_cart_v2.glb` | 1 340 | 87,5 | Aucune | 6 | **Lisible** · Identique à prop_cart_02.glb du jeu. Roue tombée et caisse en biais signalent la panne même de loin. |
| `prop_crate_v2.glb` | 1 324 | 84,5 | Aucune | 4 | **À alléger** · Identique à prop_crate_02.glb du jeu. Le couvercle déposé distingue bien la variante. Les petits fruits coûtent cher au loin. |
| `tavern_z1_v2.glb` | 1 280 | 70,6 | Aucune | 2 | **À affiner** · Identique à tavern_z1_02.glb du jeu. Version ardoise reconnaissable au toit. L’entrée reste difficile à lire de loin. |
| `tree_dead_01_v2.glb` | 224 | 18,5 | Aucune | 3 | **Lisible** · Identique à tree_dead_02.glb du jeu. La cavité et l’inclinaison distinguent la variante avec moins de géométrie. |
| `tree_pine_v2.glb` | 689 | 47,9 | Aucune | 1 | **À alléger** · Identique à tree_pine_02.glb du jeu. Silhouette fuselée claire. Davantage de triangles pour des étages très proches. |
| `tree_pine_v3.glb` | 431 | 31,1 | Aucune | 1 | **Lisible** · Identique à tree_pine_03.glb du jeu. Étages larges et irréguliers. Bon rapport volume et géométrie. |
| `wpn_axe_v2.glb` | 168 | 12,8 | Aucune | 4 | **Lisible** · Fer plus large et manche simple. Variante légère avec 48 triangles de moins. |
| `wpn_spear_v2.glb` | 164 | 12,7 | Aucune | 4 | **Lisible** · La pointe plus large se détache bien, pour 82 triangles de moins. |
| `wpn_sword_v2.glb` | 332 | 24,4 | Aucune | 5 | **Lisible** · Garde inclinée plus expressive. Le surcoût reste modeste en octets. |

[Retour au catalogue](#catalogue)
