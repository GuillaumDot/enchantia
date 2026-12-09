# Bloc 4 — Récapitulatif final (humains et environnement)

Dossier : `/workspace/enchantia/livrables/bloc4/`. Production du 9 décembre 2026 (heure de Paris).
Les poids sont en octets exacts ; 1 Kio = 1 024 octets. Les chiffres de l'environnement reprennent `RAPPORT_ENV.md`. Le détail des humains est dans `RAPPORT.md`.

## Tableau par catégorie

| Catégorie | Fichiers | Poids (octets) | Poids (Kio) |
|---|---:|---:|---:|
| Corps humains LOD0 (avec les 35 clips, dont `wake`, `parry`, `idle` et `walk`) | 2 | 1 067 816 | 1 042,8 |
| Corps humains LOD1 (avec `wake`, `parry`, `idle` et `walk`) | 2 | 441 608 | 431,3 |
| Pièces modulaires `hm_*` LOD0 (dont `_f` : gambeson_f, mail_f, robe_f) | 52 | 2 173 720 | 2 122,8 |
| Pièces modulaires `hm_*` LOD1 | 52 | 1 165 108 | 1 137,8 |
| Carte des clips | 1 | 5 378 | 5,3 |
| Environnement : végétation (13 .glb) | 13 | 460 120 | 449,3 |
| Environnement : décor (11 .glb, dont le décor de marais `dead_tree_swamp`) | 11 | 521 560 | 509,3 |
| Environnement : atlas des feuilles | 1 | 103 264 | 100,8 |
| Ambiances sonores (MP3) | 11 | 1 462 329 | 1 428,1 |
| Textures de sol `tex_*.webp` | 24 | 1 801 352 | 1 759,1 |
| Captures : racine de `captures/` | 49 | 44 922 689 | 43 869,8 |
| Captures : `captures/pieces/` | 52 | 55 649 735 | 54 345,4 |
| Captures : `captures/clips/` (GIF + MP4) | 12 | 3 108 293 | 3 035,4 |
| Versions légères `*_web.jpg` (racine) | 17 | 2 289 273 | 2 235,6 |
| Rapports et notes (racine) | 3 | 126 253 | 123,3 |
| Rapports machine `verif_*.json` (racine) | 7 | 185 188 | 180,8 |
| Réserve : racine de `reserve/` | 10 | 1 620 747 | 1 582,8 |
| Réserve : `reserve/models/` (environnement V1, 24 .glb + README) | 25 | 937 453 | 915,5 |
| Réserve : `reserve/models_v2/` (environnement V2, 12 .glb + README) | 13 | 595 809 | 581,8 |
| Réserve : `reserve/captures_v1/` | 27 | 9 585 503 | 9 360,8 |
| Réserve : `reserve/captures_v2/` | 15 | 7 572 953 | 7 395,5 |
| Réserve : `reserve/captures_v3/` | 14 | 6 818 536 | 6 658,7 |
| Scripts : racine de `scripts/` | 25 | 366 475 | 357,9 |
| Scripts : `scripts/anim/` | 9 | 22 395 | 21,9 |
| Scripts : `scripts/close/` | 8 | 152 002 | 148,4 |
| Scripts : `scripts/close/specs_hm/` | 52 | 53 958 | 52,7 |
| Scripts : `scripts/corr/` | 3 | 4 633 | 4,5 |
| Scripts : `scripts/lod/` | 3 | 5 027 | 4,9 |
| Scripts : `scripts/pieces/` | 10 | 142 026 | 138,7 |
| Scripts : `scripts/specs/` | 10 | 9 502 | 9,3 |
| Scripts : `scripts/last/` (dernière passe) | 5 | 8 999 | 8,8 |
| Préproduction idle/walk : `staging_idle_walk/` (intégrée dans les corps livrés, conservée) | 5 | 1 510 621 | 1 475,2 |
| **Sous-total humains** | 109 | 4 853 630 | 4 739,9 |
| **Sous-total environnement 3D** | 25 | 1 084 944 | 1 059,5 |
| **Sous-total réserves** | 104 | 27 131 001 | 26 495,1 |
| **Sous-total scripts** | 125 | 765 017 | 747,1 |
| **Sous-total captures** | 113 | 103 680 717 | 101 250,7 |
| **Total `livrables/bloc4/`** (sans `RECAP_BLOC4.md`) | 543 | 144 890 325 | 141 494,5 |
| `RECAP_BLOC4.md` (ce fichier) | 1 | 37 619 | 36,7 |
| **Total avec ce récap** | 544 | 144 927 944 | 141 531,2 |

## Humains (3D)

- **Corps** : `human_base_m.glb` et `human_base_f.glb` (17 os, 8 morphs, 5 sockets, **35 clips** embarqués, 30 i/s, sur place) ; leurs LOD1 `human_base_m_lod1.glb` et `human_base_f_lod1.glb` (4 clips embarqués : `wake`, `parry`, `idle` et `walk` ; les autres clips du LOD0 s'y jouent, écart 0).
  - `Socket_Lantern` est sur la hanche **gauche** (+0,215 en local, enfant de `Hips`) sur les 4 corps.
- **Pièces** : 52 pièces LOD0 et 52 LOD1 (≈ 45 % des triangles ; total 32 392 → 14 699 triangles, 45,4 %).
  - 2 matériaux sur les 6 pièces mixtes : horned, tool_hammer, tool_mace, tool_lantern, tool_hoe, tool_dagger.
  - 3 variantes féminines : `hm_gambeson_f`, `hm_mail_f`, `hm_robe_f`.
- **Clips** : 35 clips (les 31 précédents + `wake` + `parry`, ajoutés à la dernière passe, + `idle` + `walk`, intégrés sur décision de Guillaume du 09/12 17:28), décrits dans `www/assets/human_clips.json` (couche, durée, images, boucle, alias).
  - `wake` : full, 2,5 s, non bouclé, de `sleep_curled` à debout ; 2,5 s = valeur renvoyée par `playWakeUp` (`anim3d.js:121`).
  - `parry` : upper, non bouclé, `next: guard` ; exporté à 0,3333 s (grille de 30 i/s) au lieu des 0,35 s du code.
  - `idle` : lower, boucle de 3,2 s, copie exacte de `idle_breath`.
  - `walk` : full, boucle de 1,0 s, `walk_cycle` (bas) + `swing` (haut).
  - Les originaux `idle_breath`, `walk_cycle` et `swing` sont conservés. Pas d'alias `idle` ni `walk` dans `human_clips.json` : les clips existent désormais sous ces noms.
  - Audit des noms du code à 445e0f1, relancé après l'intégration : **0 nom manquant** (détail dans `RAPPORT.md`, « Décision de Guillaume (09/12 17:28) »).
- **Préproduction idle/walk** : `staging_idle_walk/` contient les 4 corps avec `idle` (copie de `idle_breath`) et `walk` (corps entier = `walk_cycle` + `swing`), plus un `LISEZMOI.md`. Ces fichiers sont désormais **intégrés tels quels** dans `www/models/` (identiques octet pour octet) ; le dossier est conservé tel quel.
  - **Décision de Guillaume (09/12 17:28) : idle et walk intégrés** dans les 4 corps livrés. **Note pour Claude (timing)** : si un `AnimationMixer` squelettique cherche les clips par nom, l'idle passe de 3 s à 3,2 s et la marche de 0,63 s à 1,0 s ; les pas devront être resynchronisés.
  - À 445e0f1, des clips glb `idle`/`walk` ne changeraient rien en jeu : aucun code ne lit `cache.clips`, et l'idle et la marche sont procéduraux (`DEFAULT_CLIPS`, `ALIAS`). Seul un futur `AnimationMixer` qui chercherait les clips par nom pourrait les prendre à la place des procéduraux.
  - Aucun autre .glb (bêtes, blocs 1 à 3, dépôt) ne contient d'animation.
- **Notes pour Claude (confirmées)** :
  1. Vendoriser `SkeletonUtils.js` et instancier les humains par `SkeletonUtils.clone`, car `getAssetSync` utilise `clone(true)`.
  2. En position assise, la cape traverse un peu l'assise : correction en code par l'os `Cape`.

## Environnement (d'après `RAPPORT_ENV.md`, V3 / V3.1)

- `www/models/{clé}.glb` : **24 fichiers** à plat, soit 13 de végétation et 11 de décor, chargés par `./models/${key}.glb` (`asset_manifest.js:62`).
- `www/textures/veg_leaf_atlas.webp` : atlas des feuilles, 512 × 512, WebP RGBA, 100,8 Ko, référencé par les 11 fichiers à cartes.
- Triangles et poids selon `RAPPORT_ENV.md` :
  - végétation (13) : 4 872 triangles, 449,3 Kio de .glb ;
  - décor (11) : 5 841 triangles, 509,3 Kio ;
  - total : 10 713 triangles, 959 Ko de .glb + 101 Ko d'atlas = 1 060 Ko.
- Poids mesurés sur le disque : les 24 .glb font 981 680 o, soit 958,7 Kio, et avec l'atlas 1 084 944 o, soit 1 059,5 Kio. Cela correspond au total de `RAPPORT_ENV.md` (959 Ko + 101 Ko = 1 060 Ko).
  - La colonne Ko du tableau de `RAPPORT_ENV.md` correspond fichier par fichier au disque.
  - Décision finale du Chef : on garde la répartition du tableau de `RAPPORT_ENV.md`, avec `log_fallen_01` dans la végétation et `dead_tree_swamp` dans le décor de marais. Ses lignes de synthèse sont revenues à végétation **449,3 Kio** et décor **509,3 Kio**, et ce récapitulatif suit la même répartition.
  - Ce récapitulatif classait auparavant `dead_tree_swamp` dans la végétation et `log_fallen_01` dans le décor (475,5 et 483,1 Kio).
  - Le total des 24 .glb est le même dans les deux cas : 981 680 o.
- Contrôles V3.1 (`RAPPORT_ENV.md`) : gltf-validator 0 erreur, 0 avertissement ; `test_game_code.mjs` 0 échec sur 445e0f1.
- Ambiances sonores : 11 MP3 (V2), 1 462 329 o (`AMBIANCE_AUDIO.md`).

## Autres fichiers présents dans le dossier

- `www/textures/tex_*.webp` : 24 textures de sol (cobble, grass, grass_dry, leaves_forest, moss, mud, snow, dont 3 variantes `_v4` de mud). Aucun rapport du bloc ne les décrit. Elles ne sont pas identiques aux fichiers de même nom de `livrables/bloc1/www/textures/`.

## Liste complète des livrables (chemin exact et poids)

### Corps humains LOD0 (avec les 35 clips, dont `wake`, `parry`, `idle` et `walk`) — 2 fichiers, 1 067 816 o

  - `www/models/human_base_f.glb` — 534 260 o
  - `www/models/human_base_m.glb` — 533 556 o

### Corps humains LOD1 (avec `wake`, `parry`, `idle` et `walk`) — 2 fichiers, 441 608 o

  - `www/models/human_base_f_lod1.glb` — 220 868 o
  - `www/models/human_base_m_lod1.glb` — 220 740 o

### Pièces modulaires `hm_*` LOD0 (dont `_f` : gambeson_f, mail_f, robe_f) — 52 fichiers, 2 173 720 o

  - `www/models/hm_apron.glb` — 40 152 o
  - `www/models/hm_bandana.glb` — 27 612 o
  - `www/models/hm_basket.glb` — 52 216 o
  - `www/models/hm_beard_full.glb` — 38 196 o
  - `www/models/hm_beard_goatee.glb` — 25 536 o
  - `www/models/hm_beard_mustache.glb` — 19 196 o
  - `www/models/hm_beard_short.glb` — 38 200 o
  - `www/models/hm_bedroll.glb` — 37 860 o
  - `www/models/hm_bigpack.glb` — 66 720 o
  - `www/models/hm_cap.glb` — 30 152 o
  - `www/models/hm_circlet.glb` — 22 256 o
  - `www/models/hm_cloak.glb` — 50 216 o
  - `www/models/hm_cloak_fur.glb` — 59 932 o
  - `www/models/hm_cowl.glb` — 55 560 o
  - `www/models/hm_fur.glb` — 35 772 o
  - `www/models/hm_gambeson.glb` — 67 844 o
  - `www/models/hm_gambeson_f.glb` — 68 272 o
  - `www/models/hm_gloves.glb` — 45 756 o
  - `www/models/hm_greaves.glb` — 57 532 o
  - `www/models/hm_hair_bun.glb` — 32 332 o
  - `www/models/hm_hair_long.glb` — 45 156 o
  - `www/models/hm_hair_pony.glb` — 35 716 o
  - `www/models/hm_hair_short.glb` — 28 244 o
  - `www/models/hm_hair_topknot.glb` — 25 788 o
  - `www/models/hm_hair_wild.glb` — 30 772 o
  - `www/models/hm_hood.glb` — 55 496 o
  - `www/models/hm_horned.glb` — 49 400 o
  - `www/models/hm_kettle.glb` — 47 472 o
  - `www/models/hm_mail.glb` — 66 792 o
  - `www/models/hm_mail_f.glb` — 67 084 o
  - `www/models/hm_nasal.glb` — 36 868 o
  - `www/models/hm_pack.glb` — 33 424 o
  - `www/models/hm_pauldrons_leather.glb` — 63 440 o
  - `www/models/hm_pauldrons_plate.glb` — 73 256 o
  - `www/models/hm_plate.glb` — 76 156 o
  - `www/models/hm_quiver.glb` — 37 484 o
  - `www/models/hm_rags.glb` — 58 720 o
  - `www/models/hm_robe.glb` — 75 656 o
  - `www/models/hm_robe_f.glb` — 76 140 o
  - `www/models/hm_satchel.glb` — 24 548 o
  - `www/models/hm_skullcap.glb` — 24 288 o
  - `www/models/hm_straw.glb` — 39 984 o
  - `www/models/hm_tabard.glb` — 47 212 o
  - `www/models/hm_tool_dagger.glb` — 7 020 o
  - `www/models/hm_tool_hammer.glb` — 9 020 o
  - `www/models/hm_tool_hoe.glb` — 7 648 o
  - `www/models/hm_tool_lantern.glb` — 13 596 o
  - `www/models/hm_tool_mace.glb` — 10 952 o
  - `www/models/hm_tool_staff.glb` — 8 968 o
  - `www/models/hm_tool_stick.glb` — 6 232 o
  - `www/models/hm_tunic.glb` — 75 832 o
  - `www/models/hm_vest.glb` — 44 044 o

### Pièces modulaires `hm_*` LOD1 — 52 fichiers, 1 165 108 o

  - `www/models/hm_apron_lod1.glb` — 22 768 o
  - `www/models/hm_bandana_lod1.glb` — 16 328 o
  - `www/models/hm_basket_lod1.glb` — 28 212 o
  - `www/models/hm_beard_full_lod1.glb` — 20 468 o
  - `www/models/hm_beard_goatee_lod1.glb` — 14 776 o
  - `www/models/hm_beard_mustache_lod1.glb` — 11 908 o
  - `www/models/hm_beard_short_lod1.glb` — 20 468 o
  - `www/models/hm_bedroll_lod1.glb` — 18 744 o
  - `www/models/hm_bigpack_lod1.glb` — 32 776 o
  - `www/models/hm_cap_lod1.glb` — 16 676 o
  - `www/models/hm_circlet_lod1.glb` — 13 824 o
  - `www/models/hm_cloak_fur_lod1.glb` — 31 084 o
  - `www/models/hm_cloak_lod1.glb` — 27 152 o
  - `www/models/hm_cowl_lod1.glb` — 29 128 o
  - `www/models/hm_fur_lod1.glb` — 19 308 o
  - `www/models/hm_gambeson_f_lod1.glb` — 34 616 o
  - `www/models/hm_gambeson_lod1.glb` — 34 496 o
  - `www/models/hm_gloves_lod1.glb` — 24 164 o
  - `www/models/hm_greaves_lod1.glb` — 29 920 o
  - `www/models/hm_hair_bun_lod1.glb` — 17 928 o
  - `www/models/hm_hair_long_lod1.glb` — 24 396 o
  - `www/models/hm_hair_pony_lod1.glb` — 20 064 o
  - `www/models/hm_hair_short_lod1.glb` — 16 080 o
  - `www/models/hm_hair_topknot_lod1.glb` — 15 040 o
  - `www/models/hm_hair_wild_lod1.glb` — 17 092 o
  - `www/models/hm_hood_lod1.glb` — 29 168 o
  - `www/models/hm_horned_lod1.glb` — 27 500 o
  - `www/models/hm_kettle_lod1.glb` — 26 032 o
  - `www/models/hm_mail_f_lod1.glb` — 34 120 o
  - `www/models/hm_mail_lod1.glb` — 33 912 o
  - `www/models/hm_nasal_lod1.glb` — 20 736 o
  - `www/models/hm_pack_lod1.glb` — 20 028 o
  - `www/models/hm_pauldrons_leather_lod1.glb` — 33 244 o
  - `www/models/hm_pauldrons_plate_lod1.glb` — 38 848 o
  - `www/models/hm_plate_lod1.glb` — 38 148 o
  - `www/models/hm_quiver_lod1.glb` — 22 204 o
  - `www/models/hm_rags_lod1.glb` — 30 244 o
  - `www/models/hm_robe_f_lod1.glb` — 38 436 o
  - `www/models/hm_robe_lod1.glb` — 38 112 o
  - `www/models/hm_satchel_lod1.glb` — 14 852 o
  - `www/models/hm_skullcap_lod1.glb` — 14 136 o
  - `www/models/hm_straw_lod1.glb` — 21 312 o
  - `www/models/hm_tabard_lod1.glb` — 26 076 o
  - `www/models/hm_tool_dagger_lod1.glb` — 4 336 o
  - `www/models/hm_tool_hammer_lod1.glb` — 5 188 o
  - `www/models/hm_tool_hoe_lod1.glb` — 4 544 o
  - `www/models/hm_tool_lantern_lod1.glb` — 7 620 o
  - `www/models/hm_tool_mace_lod1.glb` — 7 848 o
  - `www/models/hm_tool_staff_lod1.glb` — 4 756 o
  - `www/models/hm_tool_stick_lod1.glb` — 3 480 o
  - `www/models/hm_tunic_lod1.glb` — 37 924 o
  - `www/models/hm_vest_lod1.glb` — 24 888 o

### Carte des clips — 1 fichier, 5 378 o

  - `www/assets/human_clips.json` — 5 378 o

### Environnement : végétation (13 .glb) — 13 fichiers, 460 120 o

  - `www/models/bush_01.glb` — 20 564 o
  - `www/models/bush_02.glb` — 18 668 o
  - `www/models/bush_03.glb` — 17 232 o
  - `www/models/fern_01.glb` — 4 912 o
  - `www/models/grass_clump_01.glb` — 2 732 o
  - `www/models/grass_clump_02.glb` — 2 736 o
  - `www/models/log_fallen_01.glb` — 26 900 o
  - `www/models/mushroom_cluster_01.glb` — 20 720 o
  - `www/models/tree_birch_01.glb` — 60 652 o
  - `www/models/tree_oak_01.glb` — 75 236 o
  - `www/models/tree_oak_02.glb` — 70 736 o
  - `www/models/tree_oak_03.glb` — 79 024 o
  - `www/models/tree_willow_01.glb` — 60 008 o

### Environnement : décor (11 .glb, dont le décor de marais `dead_tree_swamp`) — 11 fichiers, 521 560 o

  - `www/models/brazier_ruin.glb` — 52 944 o
  - `www/models/campfire_01.glb` — 47 172 o
  - `www/models/dead_tree_swamp.glb` — 53 704 o
  - `www/models/haystack.glb` — 33 464 o
  - `www/models/laundry_line.glb` — 31 484 o
  - `www/models/shrine_z1.glb` — 54 928 o
  - `www/models/signpost.glb` — 37 184 o
  - `www/models/statue_broken.glb` — 50 308 o
  - `www/models/stilt_hut.glb` — 96 152 o
  - `www/models/torch_wall.glb` — 15 592 o
  - `www/models/woodpile.glb` — 48 628 o

### Environnement : atlas des feuilles — 1 fichier, 103 264 o

  - `www/textures/veg_leaf_atlas.webp` — 103 264 o

### Ambiances sonores (MP3) — 11 fichiers, 1 462 329 o

  - `www/audio/amb_birds_day.mp3` — 348 891 o
  - `www/audio/amb_crickets_night.mp3` — 348 891 o
  - `www/audio/amb_frogs.mp3` — 348 891 o
  - `www/audio/amb_owl_1.mp3` — 44 512 o
  - `www/audio/amb_owl_2.mp3` — 37 929 o
  - `www/audio/amb_owl_3.mp3` — 36 989 o
  - `www/audio/amb_owl_4.mp3` — 38 243 o
  - `www/audio/amb_wolf_howl_1.mp3` — 64 574 o
  - `www/audio/amb_wolf_howl_2.mp3` — 55 170 o
  - `www/audio/amb_wolf_howl_3.mp3` — 66 455 o
  - `www/audio/amb_wolf_howl_4.mp3` — 71 784 o

### Textures de sol `tex_*.webp` — 24 fichiers, 1 801 352 o

  - `www/textures/tex_cobble_albedo.webp` — 90 534 o
  - `www/textures/tex_cobble_normal.webp` — 91 750 o
  - `www/textures/tex_cobble_rough.webp` — 61 014 o
  - `www/textures/tex_grass_albedo.webp` — 90 806 o
  - `www/textures/tex_grass_dry_albedo.webp` — 87 798 o
  - `www/textures/tex_grass_dry_normal.webp` — 91 584 o
  - `www/textures/tex_grass_dry_rough.webp` — 38 756 o
  - `www/textures/tex_grass_normal.webp` — 91 752 o
  - `www/textures/tex_grass_rough.webp` — 44 532 o
  - `www/textures/tex_leaves_forest_albedo.webp` — 89 658 o
  - `www/textures/tex_leaves_forest_normal.webp` — 88 108 o
  - `www/textures/tex_leaves_forest_rough.webp` — 65 140 o
  - `www/textures/tex_moss_albedo.webp` — 88 698 o
  - `www/textures/tex_moss_normal.webp` — 90 396 o
  - `www/textures/tex_moss_rough.webp` — 66 582 o
  - `www/textures/tex_mud_albedo.webp` — 89 342 o
  - `www/textures/tex_mud_albedo_v4.webp` — 87 872 o
  - `www/textures/tex_mud_normal.webp` — 85 824 o
  - `www/textures/tex_mud_normal_v4.webp` — 85 186 o
  - `www/textures/tex_mud_rough.webp` — 56 022 o
  - `www/textures/tex_mud_rough_v4.webp` — 54 732 o
  - `www/textures/tex_snow_albedo.webp` — 80 518 o
  - `www/textures/tex_snow_normal.webp` — 45 866 o
  - `www/textures/tex_snow_rough.webp` — 38 882 o

### Captures : racine de `captures/` — 49 fichiers, 44 922 689 o

  - `captures/atlas_avant_apres.png` — 2 790 800 o
  - `captures/brazier_ruin.png` — 179 169 o
  - `captures/bush_01.png` — 201 042 o
  - `captures/bush_02.png` — 206 456 o
  - `captures/bush_03.png` — 191 564 o
  - `captures/campfire_01.png` — 172 571 o
  - `captures/clips_poses.png` — 1 095 860 o
  - `captures/clips_poses_f.png` — 1 019 200 o
  - `captures/comparatif_A1_A2_A3.png` — 2 059 411 o
  - `captures/controle_dessus_v3.png` — 511 001 o
  - `captures/controle_dessus_v3.txt` — 627 o
  - `captures/dead_tree_swamp.png` — 171 635 o
  - `captures/demembrement_m.png` — 1 692 608 o
  - `captures/fern_01.png` — 181 755 o
  - `captures/grass_clump_01.png` — 184 306 o
  - `captures/grass_clump_02.png` — 184 397 o
  - `captures/haystack.png` — 174 467 o
  - `captures/human_base_f.png` — 1 355 672 o
  - `captures/human_base_m.png` — 1 380 730 o
  - `captures/laundry_line.png` — 174 373 o
  - `captures/lisibilite_25m.png` — 550 035 o
  - `captures/log_fallen_01.png` — 171 222 o
  - `captures/morphs_25m.png` — 570 476 o
  - `captures/morphs_f.png` — 1 600 050 o
  - `captures/morphs_m.png` — 1 657 671 o
  - `captures/mushroom_cluster_01.png` — 185 644 o
  - `captures/planche_corrections_a.png` — 4 249 339 o
  - `captures/planche_lod1.png` — 1 279 247 o
  - `captures/planche_pieces.png` — 2 643 075 o
  - `captures/planche_v1_v2_env.png` — 3 440 858 o
  - `captures/planche_v2_v3_env.png` — 2 075 686 o
  - `captures/planche_vegetation_decor.png` — 3 104 351 o
  - `captures/regions.png` — 919 559 o
  - `captures/shrine_z1.png` — 180 754 o
  - `captures/signpost.png` — 171 628 o
  - `captures/statue_broken.png` — 175 066 o
  - `captures/stilt_hut.png` — 187 967 o
  - `captures/tenues.png` — 3 140 537 o
  - `captures/torch_wall.png` — 171 631 o
  - `captures/tree_birch_01.png` — 187 539 o
  - `captures/tree_oak_01.png` — 189 474 o
  - `captures/tree_oak_02.png` — 192 840 o
  - `captures/tree_oak_03.png` — 190 657 o
  - `captures/tree_willow_01.png` — 204 286 o
  - `captures/veg_leaf_atlas_apercu.png` — 204 742 o
  - `captures/vue_dessus.png` — 639 799 o
  - `captures/vue_jeu_25m_decor.png` — 1 184 249 o
  - `captures/vue_jeu_25m_veg.png` — 1 341 012 o
  - `captures/woodpile.png` — 185 651 o

### Captures : `captures/pieces/` — 52 fichiers, 55 649 735 o

  - `captures/pieces/hm_apron.png` — 1 068 254 o
  - `captures/pieces/hm_bandana.png` — 1 065 426 o
  - `captures/pieces/hm_basket.png` — 1 085 532 o
  - `captures/pieces/hm_beard_full.png` — 1 052 980 o
  - `captures/pieces/hm_beard_goatee.png` — 1 053 193 o
  - `captures/pieces/hm_beard_mustache.png` — 1 051 962 o
  - `captures/pieces/hm_beard_short.png` — 1 052 772 o
  - `captures/pieces/hm_bedroll.png` — 1 077 589 o
  - `captures/pieces/hm_bigpack.png` — 1 106 490 o
  - `captures/pieces/hm_cap.png` — 1 066 859 o
  - `captures/pieces/hm_circlet.png` — 1 059 100 o
  - `captures/pieces/hm_cloak.png` — 1 062 056 o
  - `captures/pieces/hm_cloak_fur.png` — 1 063 697 o
  - `captures/pieces/hm_cowl.png` — 1 076 007 o
  - `captures/pieces/hm_fur.png` — 1 067 082 o
  - `captures/pieces/hm_gambeson.png` — 1 077 171 o
  - `captures/pieces/hm_gambeson_f.png` — 1 071 862 o
  - `captures/pieces/hm_gloves.png` — 1 060 183 o
  - `captures/pieces/hm_greaves.png` — 1 071 037 o
  - `captures/pieces/hm_hair_bun.png` — 1 053 257 o
  - `captures/pieces/hm_hair_long.png` — 1 054 535 o
  - `captures/pieces/hm_hair_pony.png` — 1 056 352 o
  - `captures/pieces/hm_hair_short.png` — 1 051 694 o
  - `captures/pieces/hm_hair_topknot.png` — 1 056 232 o
  - `captures/pieces/hm_hair_wild.png` — 1 054 591 o
  - `captures/pieces/hm_hood.png` — 1 071 023 o
  - `captures/pieces/hm_horned.png` — 1 075 891 o
  - `captures/pieces/hm_kettle.png` — 1 073 872 o
  - `captures/pieces/hm_mail.png` — 1 067 591 o
  - `captures/pieces/hm_mail_f.png` — 1 069 534 o
  - `captures/pieces/hm_nasal.png` — 1 064 908 o
  - `captures/pieces/hm_pack.png` — 1 077 571 o
  - `captures/pieces/hm_pauldrons_leather.png` — 1 074 735 o
  - `captures/pieces/hm_pauldrons_plate.png` — 1 079 642 o
  - `captures/pieces/hm_plate.png` — 1 076 511 o
  - `captures/pieces/hm_quiver.png` — 1 069 875 o
  - `captures/pieces/hm_rags.png` — 1 079 032 o
  - `captures/pieces/hm_robe.png` — 1 082 424 o
  - `captures/pieces/hm_robe_f.png` — 1 086 145 o
  - `captures/pieces/hm_satchel.png` — 1 069 842 o
  - `captures/pieces/hm_skullcap.png` — 1 053 353 o
  - `captures/pieces/hm_straw.png` — 1 103 085 o
  - `captures/pieces/hm_tabard.png` — 1 082 323 o
  - `captures/pieces/hm_tool_dagger.png` — 1 063 372 o
  - `captures/pieces/hm_tool_hammer.png` — 1 067 691 o
  - `captures/pieces/hm_tool_hoe.png` — 1 081 907 o
  - `captures/pieces/hm_tool_lantern.png` — 1 073 832 o
  - `captures/pieces/hm_tool_mace.png` — 1 068 656 o
  - `captures/pieces/hm_tool_staff.png` — 1 083 557 o
  - `captures/pieces/hm_tool_stick.png` — 1 077 586 o
  - `captures/pieces/hm_tunic.png` — 1 079 533 o
  - `captures/pieces/hm_vest.png` — 1 080 331 o

### Captures : `captures/clips/` (GIF + MP4) — 12 fichiers, 3 108 293 o

  - `captures/clips/clip_attack_sword.gif` — 425 102 o
  - `captures/clips/clip_attack_sword.mp4` — 73 276 o
  - `captures/clips/clip_cast_spell.gif` — 476 467 o
  - `captures/clips/clip_cast_spell.mp4` — 83 617 o
  - `captures/clips/clip_death_fall_1.gif` — 557 753 o
  - `captures/clips/clip_death_fall_1.mp4` — 139 834 o
  - `captures/clips/clip_flee_cower.gif` — 281 943 o
  - `captures/clips/clip_flee_cower.mp4` — 27 052 o
  - `captures/clips/clip_sit_tavern.gif` — 255 281 o
  - `captures/clips/clip_sit_tavern.mp4` — 73 047 o
  - `captures/clips/clip_walk.gif` — 614 477 o
  - `captures/clips/clip_walk.mp4` — 100 444 o

### Versions légères `*_web.jpg` (racine) — 17 fichiers, 2 289 273 o

  - `atlas_avant_apres_web.jpg` — 144 919 o
  - `clips_poses_web.jpg` — 131 592 o
  - `comparatif_A1_A2_A3_web.jpg` — 96 766 o
  - `comparatif_A1_A2_web.jpg` — 144 262 o
  - `human_base_f_web.jpg` — 88 837 o
  - `human_base_m_web.jpg` — 91 810 o
  - `morphs_m_web.jpg` — 95 925 o
  - `planche_corrections_a_web.jpg` — 187 072 o
  - `planche_lod1_web.jpg` — 189 295 o
  - `planche_pieces_web.jpg` — 322 190 o
  - `planche_v1_v2_env_web.jpg` — 188 743 o
  - `planche_v2_v3_env_v3_web.jpg` — 144 016 o
  - `planche_vegetation_decor_web.jpg` — 133 845 o
  - `tenues_web.jpg` — 160 859 o
  - `vue_jeu_25m_decor_web.jpg` — 41 454 o
  - `vue_jeu_25m_veg_v3_web.jpg` — 72 671 o
  - `vue_jeu_25m_veg_web.jpg` — 55 017 o

### Rapports et notes (racine) — 3 fichiers, 126 253 o

  - `AMBIANCE_AUDIO.md` — 4 369 o
  - `RAPPORT.md` — 86 525 o
  - `RAPPORT_ENV.md` — 35 359 o

### Rapports machine `verif_*.json` (racine) — 7 fichiers, 185 188 o

  - `verif_clip_names.json` — 10 602 o
  - `verif_clips.json` — 24 045 o
  - `verif_env.json` — 11 294 o
  - `verif_lantern.json` — 5 349 o
  - `verif_lod1.json` — 10 021 o
  - `verif_pieces.json` — 61 890 o
  - `verif_pieces_lod1.json` — 61 987 o

### Réserve : racine de `reserve/` — 10 fichiers, 1 620 747 o

  - `reserve/RAPPORT_ENV_v2.md` — 17 419 o
  - `reserve/README.md` — 598 o
  - `reserve/build_env_v1.py` — 48 097 o
  - `reserve/build_env_v2.py` — 58 311 o
  - `reserve/captures_v3_vue_jeu_25m_veg.png` — 1 360 735 o
  - `reserve/gen_leaf_atlas_v3.py` — 7 551 o
  - `reserve/run_all_v2.sh` — 1 602 o
  - `reserve/veg_leaf_atlas_v3.webp` — 107 164 o
  - `reserve/verif_env_v1.json` — 9 598 o
  - `reserve/verif_env_v2.json` — 9 672 o

### Réserve : `reserve/models/` (environnement V1, 24 .glb + README) — 25 fichiers, 937 453 o

  - `reserve/models/README.md` — 317 o
  - `reserve/models/brazier_ruin.glb` — 35 192 o
  - `reserve/models/bush_01.glb` — 25 488 o
  - `reserve/models/bush_02.glb` — 25 360 o
  - `reserve/models/bush_03.glb` — 20 688 o
  - `reserve/models/campfire_01.glb` — 41 148 o
  - `reserve/models/dead_tree_swamp.glb` — 53 704 o
  - `reserve/models/fern_01.glb` — 11 296 o
  - `reserve/models/grass_clump_01.glb` — 5 460 o
  - `reserve/models/grass_clump_02.glb` — 5 456 o
  - `reserve/models/haystack.glb` — 23 504 o
  - `reserve/models/laundry_line.glb` — 27 404 o
  - `reserve/models/log_fallen_01.glb` — 26 900 o
  - `reserve/models/mushroom_cluster_01.glb` — 20 720 o
  - `reserve/models/shrine_z1.glb` — 35 544 o
  - `reserve/models/signpost.glb` — 23 940 o
  - `reserve/models/statue_broken.glb` — 38 260 o
  - `reserve/models/stilt_hut.glb` — 57 088 o
  - `reserve/models/torch_wall.glb` — 15 560 o
  - `reserve/models/tree_birch_01.glb` — 75 572 o
  - `reserve/models/tree_oak_01.glb` — 80 712 o
  - `reserve/models/tree_oak_02.glb` — 84 972 o
  - `reserve/models/tree_oak_03.glb` — 92 832 o
  - `reserve/models/tree_willow_01.glb` — 76 648 o
  - `reserve/models/woodpile.glb` — 33 688 o

### Réserve : `reserve/models_v2/` (environnement V2, 12 .glb + README) — 13 fichiers, 595 809 o

  - `reserve/models_v2/README.md` — 481 o
  - `reserve/models_v2/bush_01.glb` — 26 808 o
  - `reserve/models_v2/bush_02.glb` — 29 436 o
  - `reserve/models_v2/bush_03.glb` — 26 916 o
  - `reserve/models_v2/fern_01.glb` — 11 296 o
  - `reserve/models_v2/grass_clump_01.glb` — 5 460 o
  - `reserve/models_v2/grass_clump_02.glb` — 5 456 o
  - `reserve/models_v2/stilt_hut.glb` — 95 572 o
  - `reserve/models_v2/tree_birch_01.glb` — 74 412 o
  - `reserve/models_v2/tree_oak_01.glb` — 85 664 o
  - `reserve/models_v2/tree_oak_02.glb` — 69 780 o
  - `reserve/models_v2/tree_oak_03.glb` — 86 524 o
  - `reserve/models_v2/tree_willow_01.glb` — 78 004 o

### Réserve : `reserve/captures_v1/` — 27 fichiers, 9 585 503 o

  - `reserve/captures_v1/brazier_ruin.png` — 177 274 o
  - `reserve/captures_v1/bush_01.png` — 178 361 o
  - `reserve/captures_v1/bush_02.png` — 177 330 o
  - `reserve/captures_v1/bush_03.png` — 171 100 o
  - `reserve/captures_v1/campfire_01.png` — 171 827 o
  - `reserve/captures_v1/dead_tree_swamp.png` — 172 168 o
  - `reserve/captures_v1/fern_01.png` — 174 237 o
  - `reserve/captures_v1/grass_clump_01.png` — 175 900 o
  - `reserve/captures_v1/grass_clump_02.png` — 171 035 o
  - `reserve/captures_v1/haystack.png` — 179 541 o
  - `reserve/captures_v1/laundry_line.png` — 174 901 o
  - `reserve/captures_v1/log_fallen_01.png` — 171 879 o
  - `reserve/captures_v1/mushroom_cluster_01.png` — 185 765 o
  - `reserve/captures_v1/planche_v1.png` — 2 911 596 o
  - `reserve/captures_v1/shrine_z1.png` — 177 953 o
  - `reserve/captures_v1/signpost.png` — 168 741 o
  - `reserve/captures_v1/statue_broken.png` — 174 763 o
  - `reserve/captures_v1/stilt_hut.png` — 184 849 o
  - `reserve/captures_v1/torch_wall.png` — 167 021 o
  - `reserve/captures_v1/tree_birch_01.png` — 177 322 o
  - `reserve/captures_v1/tree_oak_01.png` — 176 401 o
  - `reserve/captures_v1/tree_oak_02.png` — 176 148 o
  - `reserve/captures_v1/tree_oak_03.png` — 179 051 o
  - `reserve/captures_v1/tree_willow_01.png` — 185 180 o
  - `reserve/captures_v1/vue_jeu_25m_decor.png` — 1 193 666 o
  - `reserve/captures_v1/vue_jeu_25m_veg.png` — 1 244 476 o
  - `reserve/captures_v1/woodpile.png` — 187 018 o

### Réserve : `reserve/captures_v2/` — 15 fichiers, 7 572 953 o

  - `reserve/captures_v2/bush_01.png` — 182 611 o
  - `reserve/captures_v2/bush_02.png` — 181 120 o
  - `reserve/captures_v2/bush_03.png` — 175 955 o
  - `reserve/captures_v2/fern_01.png` — 173 546 o
  - `reserve/captures_v2/grass_clump_01.png` — 175 900 o
  - `reserve/captures_v2/grass_clump_02.png` — 171 035 o
  - `reserve/captures_v2/planche_vegetation_decor.png` — 2 944 827 o
  - `reserve/captures_v2/stilt_hut.png` — 189 230 o
  - `reserve/captures_v2/tree_birch_01.png` — 179 613 o
  - `reserve/captures_v2/tree_oak_01.png` — 177 195 o
  - `reserve/captures_v2/tree_oak_02.png` — 180 449 o
  - `reserve/captures_v2/tree_oak_03.png` — 176 206 o
  - `reserve/captures_v2/tree_willow_01.png` — 190 824 o
  - `reserve/captures_v2/vue_jeu_25m_decor.png` — 1 205 219 o
  - `reserve/captures_v2/vue_jeu_25m_veg.png` — 1 269 223 o

### Réserve : `reserve/captures_v3/` — 14 fichiers, 6 818 536 o

  - `reserve/captures_v3/bush_01.png` — 204 950 o
  - `reserve/captures_v3/bush_02.png` — 210 426 o
  - `reserve/captures_v3/bush_03.png` — 194 706 o
  - `reserve/captures_v3/fern_01.png` — 184 037 o
  - `reserve/captures_v3/grass_clump_01.png` — 186 954 o
  - `reserve/captures_v3/grass_clump_02.png` — 185 193 o
  - `reserve/captures_v3/planche_vegetation_decor.png` — 3 121 215 o
  - `reserve/captures_v3/tree_birch_01.png` — 189 101 o
  - `reserve/captures_v3/tree_oak_01.png` — 191 128 o
  - `reserve/captures_v3/tree_oak_02.png` — 195 411 o
  - `reserve/captures_v3/tree_oak_03.png` — 192 528 o
  - `reserve/captures_v3/tree_willow_01.png` — 208 790 o
  - `reserve/captures_v3/veg_leaf_atlas_apercu.png` — 213 085 o
  - `reserve/captures_v3/vue_jeu_25m_veg.png` — 1 341 012 o

### Scripts : racine de `scripts/` — 25 fichiers, 366 475 o

  - `scripts/anim_clips_b4.py` — 29 601 o
  - `scripts/audit_assets.py` — 27 482 o
  - `scripts/build_env.py` — 70 047 o
  - `scripts/build_human.py` — 32 591 o
  - `scripts/gen_leaf_atlas.py` — 8 393 o
  - `scripts/inject_leaves.mjs` — 6 234 o
  - `scripts/normalize_env.py` — 2 726 o
  - `scripts/pieces.py` — 48 767 o
  - `scripts/pieces_lib.py` — 19 629 o
  - `scripts/planche_v1_v2.py` — 835 o
  - `scripts/planche_v2_v3.py` — 835 o
  - `scripts/render_b4.py` — 4 767 o
  - `scripts/render_b5.py` — 6 406 o
  - `scripts/render_gameview.py` — 4 870 o
  - `scripts/run_all.sh` — 2 460 o
  - `scripts/synth_ambiance.py` — 42 673 o
  - `scripts/test_b4.mjs` — 9 620 o
  - `scripts/test_clips.mjs` — 10 519 o
  - `scripts/test_clips_game.mjs` — 2 946 o
  - `scripts/test_game_code.mjs` — 4 251 o
  - `scripts/test_lod1.mjs` — 8 070 o
  - `scripts/test_pieces.mjs` — 10 130 o
  - `scripts/top_coverage.py` — 1 616 o
  - `scripts/top_holes.py` — 683 o
  - `scripts/verify_env.mjs` — 10 324 o

### Scripts : `scripts/anim/` — 9 fichiers, 22 395 o

  - `scripts/anim/build.sh` — 529 o
  - `scripts/anim/clips_meta.json` — 5 260 o
  - `scripts/anim/dump_layers.py` — 490 o
  - `scripts/anim/gifspecs.py` — 2 035 o
  - `scripts/anim/postanim.mjs` — 1 908 o
  - `scripts/anim/render_anim.py` — 7 487 o
  - `scripts/anim/render_clips.py` — 2 534 o
  - `scripts/anim/run_gifs.sh` — 915 o
  - `scripts/anim/sheet.py` — 1 237 o

### Scripts : `scripts/close/` — 8 fichiers, 152 002 o

  - `scripts/close/audit_clip_names.mjs` — 5 301 o
  - `scripts/close/compose_pieces_close.py` — 1 263 o
  - `scripts/close/compose_tenues_close.py` — 1 345 o
  - `scripts/close/move_socket_lantern.mjs` — 1 342 o
  - `scripts/close/specs_tenues_gros_plan.json` — 66 572 o
  - `scripts/close/specs_tenues_jeu.json` — 66 579 o
  - `scripts/close/tenues_close.py` — 4 178 o
  - `scripts/close/test_lantern.mjs` — 5 422 o

### Scripts : `scripts/close/specs_hm/` — 52 fichiers, 53 958 o

  - `scripts/close/specs_hm/hm_apron.json` — 1 042 o
  - `scripts/close/specs_hm/hm_bandana.json` — 1 050 o
  - `scripts/close/specs_hm/hm_basket.json` — 1 046 o
  - `scripts/close/specs_hm/hm_beard_full.json` — 1 062 o
  - `scripts/close/specs_hm/hm_beard_goatee.json` — 1 070 o
  - `scripts/close/specs_hm/hm_beard_mustache.json` — 1 078 o
  - `scripts/close/specs_hm/hm_beard_short.json` — 1 066 o
  - `scripts/close/specs_hm/hm_bedroll.json` — 1 050 o
  - `scripts/close/specs_hm/hm_bigpack.json` — 1 050 o
  - `scripts/close/specs_hm/hm_cap.json` — 1 034 o
  - `scripts/close/specs_hm/hm_circlet.json` — 1 050 o
  - `scripts/close/specs_hm/hm_cloak.json` — 1 042 o
  - `scripts/close/specs_hm/hm_cloak_fur.json` — 1 058 o
  - `scripts/close/specs_hm/hm_cowl.json` — 1 038 o
  - `scripts/close/specs_hm/hm_fur.json` — 1 034 o
  - `scripts/close/specs_hm/hm_gambeson.json` — 1 054 o
  - `scripts/close/specs_hm/hm_gambeson_f.json` — 1 062 o
  - `scripts/close/specs_hm/hm_gloves.json` — 1 046 o
  - `scripts/close/specs_hm/hm_greaves.json` — 1 050 o
  - `scripts/close/specs_hm/hm_hair_bun.json` — 1 054 o
  - `scripts/close/specs_hm/hm_hair_long.json` — 1 058 o
  - `scripts/close/specs_hm/hm_hair_pony.json` — 1 058 o
  - `scripts/close/specs_hm/hm_hair_short.json` — 1 062 o
  - `scripts/close/specs_hm/hm_hair_topknot.json` — 1 070 o
  - `scripts/close/specs_hm/hm_hair_wild.json` — 1 058 o
  - `scripts/close/specs_hm/hm_hood.json` — 1 038 o
  - `scripts/close/specs_hm/hm_horned.json` — 1 046 o
  - `scripts/close/specs_hm/hm_kettle.json` — 1 046 o
  - `scripts/close/specs_hm/hm_mail.json` — 1 038 o
  - `scripts/close/specs_hm/hm_mail_f.json` — 1 046 o
  - `scripts/close/specs_hm/hm_nasal.json` — 1 042 o
  - `scripts/close/specs_hm/hm_pack.json` — 1 038 o
  - `scripts/close/specs_hm/hm_pauldrons_leather.json` — 1 090 o
  - `scripts/close/specs_hm/hm_pauldrons_plate.json` — 1 082 o
  - `scripts/close/specs_hm/hm_plate.json` — 1 042 o
  - `scripts/close/specs_hm/hm_quiver.json` — 1 046 o
  - `scripts/close/specs_hm/hm_rags.json` — 1 038 o
  - `scripts/close/specs_hm/hm_robe.json` — 1 038 o
  - `scripts/close/specs_hm/hm_robe_f.json` — 1 046 o
  - `scripts/close/specs_hm/hm_satchel.json` — 1 050 o
  - `scripts/close/specs_hm/hm_skullcap.json` — 1 054 o
  - `scripts/close/specs_hm/hm_straw.json` — 1 042 o
  - `scripts/close/specs_hm/hm_tabard.json` — 1 046 o
  - `scripts/close/specs_hm/hm_tool_dagger.json` — 956 o
  - `scripts/close/specs_hm/hm_tool_hammer.json` — 956 o
  - `scripts/close/specs_hm/hm_tool_hoe.json` — 944 o
  - `scripts/close/specs_hm/hm_tool_lantern.json` — 960 o
  - `scripts/close/specs_hm/hm_tool_mace.json` — 948 o
  - `scripts/close/specs_hm/hm_tool_staff.json` — 952 o
  - `scripts/close/specs_hm/hm_tool_stick.json` — 952 o
  - `scripts/close/specs_hm/hm_tunic.json` — 1 042 o
  - `scripts/close/specs_hm/hm_vest.json` — 1 038 o

### Scripts : `scripts/corr/` — 3 fichiers, 4 633 o

  - `scripts/corr/planche_a.py` — 1 089 o
  - `scripts/corr/spec_a.py` — 2 130 o
  - `scripts/corr/spec_fem.py` — 1 414 o

### Scripts : `scripts/lod/` — 3 fichiers, 5 027 o

  - `scripts/lod/build_lod1.sh` — 379 o
  - `scripts/lod/make_lod1.mjs` — 3 184 o
  - `scripts/lod/spec_lod.py` — 1 464 o

### Scripts : `scripts/pieces/` — 10 fichiers, 142 026 o

  - `scripts/pieces/capspecs.py` — 934 o
  - `scripts/pieces/compose.py` — 1 229 o
  - `scripts/pieces/compose_tenues.py` — 1 213 o
  - `scripts/pieces/mkspec.py` — 548 o
  - `scripts/pieces/montage.py` — 632 o
  - `scripts/pieces/review.py` — 895 o
  - `scripts/pieces/runcaps.sh` — 381 o
  - `scripts/pieces/specs_tenues_gros_plan.json` — 66 180 o
  - `scripts/pieces/specs_tenues_jeu.json` — 66 187 o
  - `scripts/pieces/tenues.py` — 3 827 o

### Scripts : `scripts/specs/` — 10 fichiers, 9 502 o

  - `scripts/specs/comparatif_A1_A2_A3.json` — 1 169 o
  - `scripts/specs/demembrement_m.json` — 848 o
  - `scripts/specs/human_base_f.json` — 463 o
  - `scripts/specs/human_base_m.json` — 463 o
  - `scripts/specs/lisibilite_25m.json` — 1 479 o
  - `scripts/specs/morphs_25m.json` — 2 130 o
  - `scripts/specs/morphs_f.json` — 1 160 o
  - `scripts/specs/morphs_m.json` — 1 160 o
  - `scripts/specs/regions.json` — 365 o
  - `scripts/specs/vue_dessus.json` — 265 o

### Scripts : `scripts/last/` (dernière passe) — 5 fichiers, 8 999 o

  - `scripts/last/check_stage.mjs` — 1 357 o
  - `scripts/last/clip_detail.mjs` — 1 932 o
  - `scripts/last/cmp_clips.mjs` — 1 323 o
  - `scripts/last/merge_anims.mjs` — 2 019 o
  - `scripts/last/stage_idle_walk.mjs` — 2 368 o

### Préproduction idle/walk : `staging_idle_walk/` (intégrée dans les corps livrés, conservée) — 5 fichiers, 1 510 621 o

  - `staging_idle_walk/LISEZMOI.md` — 1 197 o
  - `staging_idle_walk/human_base_f.glb` — 534 260 o
  - `staging_idle_walk/human_base_f_lod1.glb` — 220 868 o
  - `staging_idle_walk/human_base_m.glb` — 533 556 o
  - `staging_idle_walk/human_base_m_lod1.glb` — 220 740 o
