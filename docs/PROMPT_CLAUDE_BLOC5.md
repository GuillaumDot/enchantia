# Enchantia — Bloc 5 : intégration des assets (prompt pour Claude)

> À lire avec `AIDE_CLAUDE_COMPLETION_ENCHANTIA.txt` (Sprints 17 à 27). Ce document ne remplace pas le guide : il dit **quels assets du Bloc 5 brancher dans quel sprint**, et comment.
> Base de code : dépôt `GuillaumDot/enchantia`, `main` @ `5812043` (v21.16.0). Les numéros de ligne ci-dessous ont été relevés sur ce commit ; relis le fichier avant de modifier.

---

## 0. Ce que contient le Bloc 5 (audit Chef de Projet, fichiers vérifiés sur disque)

Archive : `enchantia_bloc5_push.tar.gz`. **217 fichiers d'assets**, 9 404 056 octets (8,97 Mio), plus 4 documents.

| Dossier de l'archive | Contenu | Fichiers | Poids (octets) |
|---|---|---:|---:|
| `www/models/` | 3D : bâtiments dédiés, construction joueur, intérieur, cultures, filons, monde, bétail, créatures, enfants, nourrisson, cadavres | 42 `.glb` | 2 989 064 |
| `www/textures/` | 12 dalles de sol 512 (remplacent les 256), 2 décalques, 3 flipbooks/brume VFX, 3 marqueurs | 20 `.webp` | 850 560 |
| `www/ui/` | 32 icônes (besoins, statuts, factions, réputation, quêtes, repères) + 6 cadres / fonds / boutons | 38 `.webp` | 273 742 |
| `www/audio/` | 14 ambiances de lieux, vent, 4 tonnerres, 2 stems musique, 60 voix PNJ/bêtes, 36 SFX gameplay | 117 `.mp3` | 5 290 690 |
| `docs/` | ce prompt + `docs/bloc5/RAPPORT_3D_B5.md`, `RAPPORT_UI_B5.md`, `RAPPORT_AUDIO_B5.md` | 4 | — |

Détail Textures & UI : 52 `.webp` (14 dans `textures/`, 38 dans `ui/`). Détail Audio & VFX : 117 `.mp3` + 6 `.webp` (dans `textures/`).

Contrôles faits : aucun fichier vide ; 42/42 en-têtes glTF binaires valides (longueur déclarée = taille du fichier) ; 117/117 MP3 décodés par ffprobe (44,1 kHz) ; 58/58 WebP lisibles. **Collisions de noms avec `www/` du dépôt : exactement 12**, les dalles `tex_{basalt,stone,wood,metal}_{albedo,normal,rough}.webp`. Ce remplacement est **volontaire** (256 → 512 natif). Aucune autre collision, y compris sans tenir compte de la casse. Aucune collision dans `docs/`.

Téléchargement net ajouté au jeu : 9 404 056 − 236 358 (anciennes dalles 256) = **9 167 698 octets**. Audio du jeu après intégration : 104 + 117 = 221 MP3, 9 874 733 octets (≈ 9,4 Mio), sous le plafond de 12 Mo.

---

## 1. Décompression à la racine du dépôt

Depuis la racine du dépôt (le dossier qui contient `www/`, `docs/`, `server/`) :

```bash
tar -tzf enchantia_bloc5_push.tar.gz          # lister d'abord : www/{models,textures,ui,audio}, docs/...
tar -xzvf enchantia_bloc5_push.tar.gz         # écrase volontairement les 12 dalles terrain 256 par les 512
```

- Les chemins de l'archive sont relatifs (`./www/...`, `./docs/...`) : pas de dossier racine en plus.
- **Remplacement volontaire** : `www/textures/tex_basalt_{albedo,normal,rough}.webp`, `tex_stone_*`, `tex_wood_*`, `tex_metal_*` passent de 256² à 512², mêmes noms. `gfx_textures.js` les place dans les cellules albédo 512 de l'atlas 3×4 (`CELL.albedo = 512`, `blit` l.71-75 reçoit l'image pleine résolution) : **aucun code à changer**. La mémoire GPU ne bouge pas. L'atlas de rugosité reste en cellules 256, donc la rugosité 512 y est réduite (sans effet visible).
- Vérifie ensuite : `git status --short` doit montrer 12 fichiers modifiés dans `www/textures/` et 205 nouveaux fichiers d'assets (+ 4 docs).
- **Ne committe et ne pousse rien sans le feu vert explicite de Guillaume.**

---

## 2. Règles communes (rappel du guide, Sprints 17 à 27)

- **220 lignes max par fichier** `www/src/*.js` (CI `build.yml`, étape « Syntaxe + limite 220 lignes »). Marges actuelles : `combat.js` 220 (plein), `render3d.js` 213, `beast_quad.js` 200, `ui_hud.js` 196, `main.js` 195, `anim3d.js` 189, `asset_manifest.js` 187, `save.js` 181, `audio.js` 169, `vfx3d.js` 128. Si un fichier est plein : **nouveau module** (ex. `audio_loc.js`, `audio_weather.js`, `rig_child.js`, `vfx_weather.js`) plutôt qu'un ajout forcé.
- Nouveau module = ajout à `sw.js` (`MODULES`) et à `test.html` (`EXPORTS` et `ALL`).
- **Zéro `Math.random`** (test.html le vérifie) : utilise `s.rng` ou une fonction déterministe.
- Mode patch pour les fichiers existants ; chemin exact en tête de chaque bloc.
- **Sauvegarde v21** (TLV, < 90 Ko) : les assets ne doivent rien ajouter au format de sauvegarde. Pas de migration v22 pour le Bloc 5.
- Version : monte `CACHE` de `sw.js` et `#ver` de `index.html` dans la PR du sprint concerné, comme d'habitude.
- `sw.js` ne précache aujourd'hui aucun `.glb`, `.mp3` ni texture de sol (liste `ASSETS` = shell + modules). Si le Sprint 27 ajoute un précache, commence par les 4 corps humains, les pièces fréquentes, les icônes de besoins, `ui_btn_hud_*`, `ui_frame_dialog` / `ui_bg_dialog_parchment` et les SFX de base. **Ne précache pas** les 14 `amb_loc_*` ni `music_boss_stem` (poids + RAM).

### Où brancher le Bloc 5 dans les Sprints 17 à 27

| Sprint (AIDE) | Assets Bloc 5 concernés |
|---|---|
| 17 — Fondations, bugs bloquants | Blocage `dmg === 0` : `parry` / `block_shield` + `vfx_flip_sparks`, sans sang (B16) |
| 18 — PNJ vivants | Enfants `human_child(_f)`, `human_infant` (si les stades d'âge sont traités ici), bétail et bêtes (B32) |
| 19 — Vie sociale, réputation | Icônes `ui_faction_*`, `ui_rep_*`, `ui_status_wanted` ; voix `npc_*_alert` sur `guards_called` ; `quest_done_*` |
| 20 / 21 — SimLOD, monde généré, silhouettes | Bâtiments `bldg_*` pour les 13 types de lieux, `cave_entrance`, décalque `decal_leaves`, ambiances `amb_loc_*` (détecteur de lieu) |
| 22 — Quêtes, journal | Onglet Quêtes (`ui_quest_*`), marqueurs `marker_quest_*` / `marker_interact`, repères carte `ui_pin_*`, son `quest_done` |
| 23 / 24 — Progression, combat, boss | `music_boss_stem`, `music_combat_var_stem`, `beast_wyrm` (`_SEG`), voix/cris en combat |
| 25 — Météo, nuit, décor | `amb_wind_loop`, `amb_thunder_1..4`, `vfx_flip_lightning`, `vfx_fog_mist`, `decal_footprint_mud` |
| 26 — Bâtir, cultiver, élever, miner | `wall_wood`, `wall_stone`, `roof`, `forge_master`, `mill`, `int_*`, `crop_stage1..3`, `ore_*`, bétail, `boat_barque`, `bldg_dock` |
| 27 — Fin de partie, UI, options | Cadres 9-slice dialogue / infobulle, boutons HUD, fiche personnage (statuts), précache `sw.js` |

Si un sprint est déjà passé quand tu lis ceci, traite l'asset dans le sprint suivant qui touche le même fichier.

---

## 3. 3D — 42 `.glb` → `www/models/`

Conventions communes (vérifiées dans les fichiers) : 1 unité = 1 m, pivot au sol (`minY = 0`), façade/porte ou tête vers **+Z** glTF, gauche vers +X. Couleurs de sommets uniquement (pas de texture), `KHR_mesh_quantization` sur une partie des fichiers, pas de Draco. Recette Dark Diorama appliquée par `asset_manifest.js` (`applyDarkDioramaRecipe`, ×0,55).

### 3.1 Enregistrement dans `asset_manifest.js`

Le manifeste charge `./models/{clé}.glb` (l.78). Ajoute les 42 clés avec la source `'custom'` (100 % original / CC0). Syntaxe existante : `E(source, catégorie, zone, options)`.

```js
// Bâtiments dédiés (même découpage que house_z1_* : base_interior + roof_detachable)
bldg_temple: E('custom', 'building', 0, { roof: true }), bldg_barracks: E('custom', 'building', 0, { roof: true }),
bldg_mill: E('custom', 'building', 0, { roof: true, pivot: 'Pivot_Sails' }), bldg_stable: E('custom', 'building', 0, { roof: true }),
bldg_baths: E('custom', 'building', 0, { roof: true }), bldg_forge: E('custom', 'building', 0, { roof: true }),
bldg_dock: E('custom', 'set'), cave_entrance: E('custom', 'set'), boat_barque: E('custom', 'set'),
// Construction joueur + intérieur
wall_wood: E('custom', 'interactive'), wall_stone: E('custom', 'interactive'), roof: E('custom', 'interactive'),
forge_master: E('custom', 'interactive', 0, { light: true }), mill: E('custom', 'interactive', 0, { pivot: 'Pivot_Stone' }),
int_chair_wood: E('custom', 'interactive'), int_bookshelf: E('custom', 'interactive'), int_rug: E('custom', 'interactive'),
int_candelabra: E('custom', 'interactive', 0, { light: true }), int_alchemy_table: E('custom', 'interactive', 0, { light: true }),
int_cupboard: E('custom', 'interactive'),
// Cultures, filons
crop_stage1: E('custom', 'set'), crop_stage2: E('custom', 'set'), crop_stage3: E('custom', 'set'),
ore_copper: E('custom', 'set'), ore_iron: E('custom', 'set'), ore_silver: E('custom', 'set'),
ore_gold: E('custom', 'set'), ore_coal: E('custom', 'set'), ore_starsteel: E('custom', 'set'),
// Bétail et créatures
beast_chicken: E('custom', 'beast'), beast_goat: E('custom', 'beast'), beast_sheep: E('custom', 'beast'),
beast_pig: E('custom', 'beast'), beast_cow: E('custom', 'beast'), beast_wyrm: E('custom', 'beast'), beast_eel: E('custom', 'beast'),
// Cadavres (props statiques)
corpse_stage1: E('custom', 'set'), corpse_stage2: E('custom', 'set'), corpse_stage3: E('custom', 'set'),
```

`human_child`, `human_child_f` et `human_infant` passent par `human_rig.js` (`loadHumanGlb`), pas par `loadGlb` : enregistre-les seulement si tu veux un cache commun (voir 3.7).

### 3.2 Bâtiments dédiés `bldg_*` (7)

| Fichier | Tris | L×P×H (m) | Remarque |
|---|---:|---|---|
| `bldg_temple` | 3116 | 5,7 × 7,22 × 13,9 | |
| `bldg_barracks` | 2044 | 7,23 × 5,76 × 10,3 | tour + râtelier : 7,2 m de large |
| `bldg_mill` | 1578 | 8,59 × 6,85 × 10,85 | ailes = nœud `sails` sous `Pivot_Sails` (0 ; 6,55 ; 2,2) |
| `bldg_stable` | 1993 | 7,18 × 5,13 × 4,82 | |
| `bldg_baths` | 2392 | 5,91 × 6,65 × 7,24 | thermes |
| `bldg_forge` | 1878 | 6,38 × 5,73 × 7,31 | |
| `bldg_dock` | 2314 | 3,52 × 8,73 × 5,2 | ponton, pas de toit |

- Les 6 bâtiments clos ont les nœuds **`base_interior` + `roof_detachable`** : le toit escamotable existant (`asset_manifest.js` l.62, l.97, l.176-187) fonctionne sans changement.
- Empreinte prévue : lot de 3×3 cases (6×6 m), porte à 2 cases devant. Les décors et bâtiments rigides doivent être **instanciés** (Sprint 20/21, `InstancedMesh`), pas posés un par un.
- **`bldg_mill`** : fais tourner `Pivot_Sails` autour de son axe **Z local**, ≈ 0,6 rad/s. Le nom `Mill_Blades` a été évité exprès (« blade » déclenche la regex métal de `asset_manifest.js` l.58). `sails_mat` est double face.
- **`bldg_dock`** : le pont est à +0,25 et les pieux descendent à −1,6. Pose-le à **`y = −0,25`** (surface de l'eau), pont ≈ 0 au niveau de la rive. Côté terre vers −Z, côté eau vers +Z.
- Usage : donner une silhouette propre à chaque type de lieu (Sprint 20/21 : 13 types de lieux rendus aujourd'hui avec `house_z1_01/02/03`). Correspondance proposée : `temple`→`bldg_temple`, `barracks`→`bldg_barracks`, `mill`→`bldg_mill`, `stable`→`bldg_stable`, `bathhouse`→`bldg_baths`, `smithy`→`bldg_forge`, port→`bldg_dock`.
- Lumières : suggestion d'une `PointLight` (`light: true`) pour `bldg_forge`, `bldg_baths`.

### 3.3 Construction joueur (5) et kit intérieur (6)

- `wall_wood` (664 tris), `wall_stone` (808), `roof` (588), `forge_master` (789), `mill` (782) : ce sont les clés de `MOD` dans `building.js` l.7-13. Grille 2 m, murs de 3 m centrés sur la case.
- `roof` : l'égout est à Y = 0 → place-le à **sol + 3,0 m** ; tuiles le long de X.
- `mill` = moulin **à bras / à manège du joueur**, distinct du bâtiment `bldg_mill`. Meule = nœud `stone` sous **`Pivot_Stone`** (0 ; 0,62 ; 0), rotation autour de **Y**.
- Remplace les **cubes** de structures (`render3d.js` l.127-131, `ctx.structs`, plafond 256 conservé) par ces modèles quand la structure est proche ; garde le cube instancié au loin si besoin.
- Kit intérieur : `int_chair_wood`, `int_bookshelf`, `int_rug`, `int_candelabra` (nœud `metal_parts`, reconnu métal), `int_alchemy_table`, `int_cupboard`. Même style et échelle que `int_bed` / `int_table_wood` existants. `int_hearth`, `int_bench`, `int_chest` existaient déjà.

### 3.4 Cultures (3) et filons (6)

- `crop_stage1/2/3` : tuile 2×2 m, 3 stades de croissance. Nœud **`crop_leaves`** reconnu par la regex de vent (`asset_manifest.js` l.65 : `/leaf|leaves|.../`), balancement voulu ; matériau double face. Relie le stade à la progression de la parcelle (`ecology.js`, `CROPS` de `data_world.js`).
- `ore_copper`, `ore_iron`, `ore_silver`, `ore_gold`, `ore_coal`, `ore_starsteel` : un filon par entrée de `ORES` (`data_world.js` l.65-67). La clé `'ore_' + ore.key` est déjà construite dans `ecology.js` l.139. Métal seulement sur le nœud `metal_vein` (ou `crystal_starsteel`) ; `ore_coal` n'a pas de veine métallique. `ore_iron` et `ore_starsteel` ont un nœud racine nommé `fittings` (roche, exclue du métal par la regex `soft`) : normal, rien à corriger.

### 3.5 Monde (2)

- **`boat_barque`** (854 tris) : correspond à `WATERCRAFT` clé `barque` (`data_world.js` l.76-78, utilisé par `explore.js` l.49-50). **Y = 0 = ligne de flottaison → pose à `y = −0,25`** comme `bldg_dock`. Proue vers +Z. Rames `oarL` / `oarR` sous **`Pivot_OarL`** / **`Pivot_OarR`** ((∓0,632 ; 0,503 ; 0,35)) : anime-les pour la nage. Original, distinct de `boat_row` (kenney).
- **`cave_entrance`** (1121 tris) : entrée de grotte pour les POI (Sprint 21).

### 3.6 Bétail (5) et créatures (2)

- `beast_goat`, `beast_sheep`, `beast_pig`, `beast_cow` respectent le contrat de **`beast_quad.js`** (testé avec le vrai code : colonne, 4 hanches, 4 genoux, tête, queue, galop). Chargement par `upgradeBeast(mesh, kind)` (`asset_manifest.js` l.140) qui cherche `beast_<kind>`.
- **`beast_chicken`** (623 tris) : **statique voulu** (bipède : `beast_quad` renvoie `null`). Anime au plus un petit rebond / picorement procédural sur `position.y` et `rotation.x`.
- **`beast_wyrm`** (2538 tris) et **`beast_eel`** (1396 tris) (`explore.js` l.8, `BEASTS`) : statiques, un seul corps. Attribut sommet **`_SEG`** (0 = tête → 1 = bout de queue), renommé **`_seg`** par GLTFLoader. Ondulation conseillée dans `onBeforeCompile`, après `#include <begin_vertex>` :

  ```glsl
  attribute float _seg; uniform float uTime;
  float w = _seg * _seg;                                       // tête quasi fixe
  transformed.x += sin(uTime * 2.2 - _seg * 7.0) * 0.18 * w;    // anguille : 0.12, phase 9.0
  transformed.y += sin(uTime * 1.3 - _seg * 4.0) * 0.04 * w;    // wyrm seulement
  ```

  Wyrm : lové au sol, avant dressé. Anguille : à plat (H 0,31 m), peut être posée sur l'eau ou au fond.
- **`main.js` l.62** : `kind: ['wolf','boar','bear','stag'][n.beastVar & 3]` limite les espèces. Pour le bétail, résous `kind` depuis `LIVESTOCK` (`data_world.js` l.70-74 : chicken, goat, sheep, pig, cow ; horse et bee aussi listés : horse existe déjà, bee non produite) via l'enclos (`s.pens`, `ecology.js` l.98-116). Ne change pas la signification de `beastVar` pour la faune sauvage (`wild_life.js` l.15).

### 3.7 Enfants, nourrisson, cadavres (6)

- **`human_child`** (H 1,06 m) et **`human_child_f`** (H 1,00 m) : dérivés des corps LOD1 du Bloc 4 ; même squelette 17 os, 5 sockets (`Socket_Head`, `Socket_HandL/R`, `Socket_Back`, `Socket_Lantern`), **8 morphs**, `_REGION`. Clips inclus : `idle`, `walk` seulement. Pas de `Mesh_Stump_*` / `Mesh_Prosthetic_*` (un enfant n'est jamais démembré). Pas de version LOD1 dédiée : utilise-les tels quels à toute distance où un rig est affiché.
- Les proportions sont portées par des **échelles de repos sur les os**, pas par la racine : les pièces `hm_*` se lient par nom d'os et suivent automatiquement.
- Pour rejouer les clips adultes sur un enfant : multiplie les valeurs des pistes **`Hips.position` par `0.5413`** (`hipsTrackScale`, aussi dans `extras.enchantia` du nœud racine). Sinon le bassin flotte.
- **`main.js` l.64** (le rapport 3D écrit « l.63 ») : `if ((n.ageLife & 7) < 3) m.scale.multiplyScalar(0.55 + (n.ageLife & 7) * 0.15);` — **n'applique pas** cette échelle aux modèles `human_child(_f)` ni `human_infant`, déjà à leur taille.
- Stades d'âge (`ageLife & 7` ; `family.js` l.9 `stageOf`, l.105 naissance avec `ageLife: 0`, l.119-120 seuils 15 / 45 / 75 j). Lecture du code : la naissance crée un PNJ au stade 0, puis passage à 1 à 15 j, à 2 à 45 j, à 3 à 75 j. Le commentaire de `family.js` l.7 (« gestation 15 j, nourrisson 15 j, enfant 30 j, ado 30 j ») ne colle pas tout à fait à cette lecture : **à confirmer avant de coder**.

| Stade `ageLife & 7` | Âge depuis la naissance (lecture du code) | Modèle proposé |
|---|---|---|
| 0 | 0–15 j | `human_infant` |
| 1 | 15–45 j | `human_child` / `human_child_f` (échelle 1) |
| 2 | 45–75 j | corps adulte × ≈ 0,9 (ou enfant × 1,15) |
| 3 | ≥ 75 j | corps adulte |

- **`human_infant`** (740 tris, statique) : teinté comme un humain par `_REGION` (0 peau, 1 lange, 5 bord de capuche, 9 liens). Nœud **`Grip`** = point de prise : attache-le au socket main ou buste d'un adulte comme un outil (`mountTool`, `human_rig.js` l.106), ou pose-le dans un berceau.
- **`corpse_stage1/2/3`** (statiques, couleurs naturelles, pas de `_REGION`) : cycle `life.js` `stepCorpseCleanup` (l.121-128), `CORPSE_DAYS = 4`.

| `stateTimer` (la pluie compte double) | Modèle |
|---|---|
| 0–1 | `corpse_stage1` (frais) |
| 2 | `corpse_stage2` (décomposition) |
| 3 | `corpse_stage3` (ossements) |
| ≥ 4 | enterré (déjà géré) |

  **Ne les passe pas à `upgradeBeast`** : `beast_quad` y détecterait des « pattes ». Orientation Y aléatoire par PNJ recommandée (déterministe, dérivée de l'id).

---

## 4. Textures & UI — 52 `.webp`

### 4.1 Dalles de sol 512 (12) — remplacement volontaire

`tex_{basalt,stone,wood,metal}_{albedo,normal,rough}.webp`, 512² RGB, ≤ 90 Ko chacune, 770 106 o au total (anciennes 256 : 236 358 o, soit +533 748 o). Régénérées en 512 natif (pas d'agrandissement), seamless, albédo gradé k = 0,62. `_normal` = **carte de hauteur en gris** (bumpMap), `_rough` lu sur G. Aucun code à changer (voir §1).

### 4.2 Décalques (2) — `vfx3d.js`

`decal_footprint_mud.webp` et `decal_leaves.webp` (128² RGBA, même format que `decal_footprint_snow`).

État actuel de `vfx3d.js` : `DECAL_FILES` (l.8) = 10 images dans un atlas **5×2** (l.42), `uDMask[10]` (l.14), et la conversion case → UV divise par 5 (l.26). Ajouter 2 images = 12 cases = **6×2**.

1. l.7 `DECAL_KINDS` : ajoute `footprint_mud: 7, leaves: 8` (en fin : indices existants inchangés).
2. l.8 `DECAL_FILES` : ajoute `'footprint_mud', 'leaves'` **en fin** (cases d'atlas 10 et 11).
3. l.42 : `buildImageAtlas(DECAL_FILES, 6, 2, 128)`.
4. l.14 : `uDMask[12]`.
5. l.26 : `mod(float(sl), 5.)` → `6.`, `/ vec2(5., 2.)` → `/ vec2(6., 2.)`. Le terme `1. - floor(float(sl) / 5.)` devient `1. - floor(float(sl) / 6.)` (toujours 2 rangées).
6. l.25 (`int sl = ...`) : la dernière branche `: 7` attrape **tout** `k ≥ 5,5`, donc les nouveaux types 7 et 8 tomberaient sur la case 7 (rune_fire). Ajoute avant elle les tests `k < 7.5 ? 10` (boue) et `k < 8.5 ? 11` (feuilles). Le dessin procédural de repli (l.20-24, quand la texture manque) range aussi `k > 3,5` dans les runes : ajoute un repli neutre pour 7 et 8. **Change toutes les occurrences de 5 dans cette ligne d'UV, et vérifie visuellement les 7 décalques existants** (un oubli décale sang, brûlure, fissure, neige, runes).
7. Déclencheur boue : `audio.js` l.163 (`ANIM_HOOKS.footstep`) pose déjà l'empreinte de neige quand `playSurfaceFootstep` renvoie `'snow'`. Ajoute le cas `'mud'` → `spawnDecal(ctx.vfx, 7, …)`.
8. Feuilles : décalque narratif longue durée, en sous-bois (DEEPWOOD / PINEWOOD dense), sur sol `leaves_forest`.

### 4.3 Icônes UI (32) — `www/ui/`, 128² RGBA

| Famille | Fichiers | Où les brancher |
|---|---|---|
| Besoins (4) | `ui_need_hunger`, `ui_need_thirst`, `ui_need_cold`, `ui_need_fatigue` | `ui_hud.js` l.12 (`NEEDS`, clés exactes) et l.35 : remplace les emoji par `n.style.backgroundImage = ico('ui_need_' + k)`, texte vide. `ui.css` l.37-38 : `.pp-needs i { background: var(--img) center / 14px no-repeat, rgba(10,8,6,.85); }`, garde `warn` / `crit`. |
| Statuts (7) | `ui_status_amputee_arm`, `ui_status_amputee_leg`, `ui_status_disease`, `ui_status_drunk`, `ui_status_overburdened`, `ui_status_poisoned`, `ui_status_wanted` | Fiche personnage `ui_menus.js` l.55-79 : rangée d'icônes. `injuryFlags` : `f & 3` → bras amputé ; `(f >> 2) & 3` → jambe amputée ; `f & 32` → `ui_status_bleed` (existe) ; `(f >> 6) & 3` = 1/2/3 → `ui_prost_pegleg` / `ui_prost_hook` / `ui_prost_art_z5` (existent). `disease > 0` → disease ; `intox` au-dessus d'un seuil → drunk ; `carryGrams` au-dessus d'un seuil → overburdened (seuil à définir) ; `bountyOrDebt > 0` → wanted. `ui_status_poisoned` : **réserve**, aucun statut poison sur les PNJ aujourd'hui. |
| Factions (5) | `ui_faction_party` (0), `ui_faction_civil` (1), `ui_faction_hostile` (2), `ui_faction_beast` (3), `ui_faction_militia` (4, proposée par l'AIDE, pas encore dans le code) | Fiche et en-tête de dialogue (`h4`, `<img>` 22 px à côté du nom). |
| Réputation (5) | `ui_rep_hated`, `ui_rep_disliked`, `ui_rep_neutral`, `ui_rep_liked`, `ui_rep_honored` | Seuils suggérés sur `s.rep` (Sprint 19) : ≤ −64 / −63 à −16 / −15 à 15 / 16 à 63 / ≥ 64. Aujourd'hui seul l'octet global `esteem` existe. |
| Quêtes (5) | `ui_quest_available`, `ui_quest_active`, `ui_quest_ready`, `ui_quest_done`, `ui_quest_journal` | Onglet « Quêtes » : `ui_menus.js` l.8 (`TABS`), lecture de `npcChoose.questLog` (`interact_npc.js` l.179). `ui_quest_journal` = icône de l'onglet. |
| Repères carte (6) | `ui_pin_pin`, `ui_pin_danger`, `ui_pin_loot`, `ui_pin_cave`, `ui_pin_camp`, `ui_pin_wp` | `ui_map.js` l.86 : remplace `fillText(q.icon)` par `drawImage` d'images préchargées (24 px lieux, 18 px lieux mineurs). Ordre = `PIN_KINDS` (`map_data.js` l.15). `ui_pin_wp` = objectif (l.91). Mini-carte (4 px) : garde le point. |

Lisibilité des icônes validée à 22 et 16 px.

### 4.4 Cadres 9-slice, fonds, boutons (6)

| Fichier | Taille | `border-image-slice` | Bordure CSS | Format |
|---|---|---|---|---|
| `ui_frame_dialog.webp` | 256² | **32** | **16 px** | sans perte (VP8L) |
| `ui_frame_tooltip.webp` | 128² | **16** | **8 px** | sans perte (VP8L) |
| `ui_bg_dialog_parchment.webp` | 256² périodique | — | `background-size: 128px` | avec perte |
| `ui_bg_tooltip.webp` | 128² périodique | — | `background-size: 64px` | avec perte |
| `ui_btn_hud_idle.webp` / `ui_btn_hud_active.webp` | 128² disque | pas de 9-slice | `100% 100%` | sans perte (VP8L) |

Centre des cadres transparent : `border-image` **sans** `fill`, fond séparé en `background`.

Dialogue (`ui_dialog.js`) :
```css
.dlg {
  border: 16px solid transparent;
  border-image: url(./ui/ui_frame_dialog.webp) 32 / 16px stretch;
  background: url(./ui/ui_bg_dialog_parchment.webp) 0 0 / 128px repeat;
  background-clip: padding-box;
  border-radius: 0;
}
```
Infobulles / fiches objet (`ui_inv.css` l.41-49, `.inv-detail`, `.inv-dt`) :
```css
border: 8px solid transparent;
border-image: url(./ui/ui_frame_tooltip.webp) 16 / 8px stretch;
background: url(./ui/ui_bg_tooltip.webp) 0 0 / 64px repeat;
```
Boutons ronds du HUD (`ui.css`, `.hud-sat`, `.hud-act`, `.hud-main`, `.wheel-item`) :
```css
background: var(--ico) center 40% / 58% no-repeat,
            url(./ui/ui_btn_hud_idle.webp) center / 100% 100% no-repeat;
border: 0;
```
État pressé / actif (`:active`, `.on`) : `ui_btn_hud_active.webp` (précharge-le pour éviter un clignotement). Boutons rectangulaires (`.hud-dr`, `.hud-mb`) : garde `frame_9slice.webp` (tranche 24).

---

## 5. Audio & VFX — 117 `.mp3` + 6 `.webp`

Tous les one-shots sont en `_1.._4` : `voice()` (`audio.js` l.44) les lit sans 404. Mais `voice()` lit `A.buf.get('./audio/${key}_${v}.mp3')` (l.55) : si le buffer n'est pas encore chargé, **le premier appel joue le repli `ui_tap`**. Précharge chaque nouvelle famille avant usage (comme `unlock()` pour `amb_owl`), ou ajoute une entrée `SYN` silencieuse.

### 5.1 Ambiances de lieux (14) — `amb_loc_<clé>.mp3`

Mono 96 kbps, 18,000 s exactes (793 800 échantillons décodés), boucles circulaires, ≈ −16,4 LUFS. 3 036 880 o au total.

| Clé du code | Fichier |
|---|---|
| `LOCATIONS` `tavern` | `amb_loc_tavern` |
| `LOCATIONS` `tavern_port` (Port-aux-Saules) | `amb_loc_port` (+ `amb_loc_tavern` à −12 dB) |
| `smithy`, `mill`, `market`, `temple`, `barracks`, `prison`, `stable`, `cemetery` | `amb_loc_<même nom>` |
| `SITES` (`settle_sites.js`) `inn`, `lumber`, `shrine`, `bandit` | `amb_loc_inn`, `amb_loc_lumber`, `amb_loc_shrine`, `amb_loc_bandit` |
| Sans fichier : `bathhouse`, `herbalist` | rien, ou `amb_loc_temple` à −10 dB |
| Sans fichier : `black_market` | `amb_loc_bandit` à −8 dB |

**Budget RAM (important)** : `audio.js` garde tout buffer décodé dans `A.buf` pour toujours (l.39-41). Tout le lot Bloc 5 décodé en même temps = **88,4 Mo** en float32. Une boucle de lieu ≈ 3,0 Mo décodée. Donc :
- charge une `amb_loc_*` **à l'approche** (≈ 25 m du lieu), libère-la (`A.buf.delete(url)` + arrêt de la source) **30 s après la sortie** ;
- garde au plus 2 boucles de lieu décodées en même temps ;
- fondu 2 s comme `setZoneAmbience`, gain ≈ 0,3 sur le bus Ambiance selon la distance à la porte (plein < 8 m, nul à 25 m) ; baisse la zone `amb_z*` de moitié pendant ce temps ;
- détecteur de lieu : `LOCATIONS` (`data_world.js` l.54), `SITES` (`settle_sites.js`), `setPiece.userData.key` — `audio.js` reste le moteur, `audio_amb.js` la logique (décision D2). Si `audio.js` (169 lignes) ou `audio_amb.js` (107) dépasse 220 : nouveau module `audio_loc.js`.

**Intérieurs** : `setIndoorMuffle` (`audio.js` l.78-80) passe tout le bus `A.amb` par `A.ambLp` à **950 Hz** en intérieur. Les boucles d'intérieur (`tavern`, `temple`, `prison`) doivent passer **hors de ce filtre** (connexion directe au master, ou bus « lieu » séparé), sinon elles seront étouffées. L'ambiance extérieure, elle, reste filtrée.

### 5.2 Météo séparée — `amb_wind_loop.mp3` + `amb_thunder_1..4.mp3`

- `amb_wind_loop` : mono 96 kbps, 24,000 s, vent seul (ni pluie ni tonnerre). Gain 0,06 par temps clair en zones 4-5, 0,15 brouillard (`weather === 1`), 0,25 neige (`weather === 4`), 0,2 sous la pluie.
- `amb_rain` : seulement si `weather === 2 || weather === 3` (B15, Sprint 17).
- Tonnerre : la variante code la distance (LUFS −14,6 → −22,5 de v1 à v4). **Sélection ciblée**, pas `voice()` au hasard. Orage (`weather === 3`) : toutes les 8 à 25 s, éclair (`vfx_flip_lightning` en grand billboard à 60-150 m + bouffée de lumière dans `gfx_lighting.js`), puis `amb_thunder_v` avec retard = distance / 343 m/s : v1 < 0,3 s ; v2 ≈ 1 s ; v3 3-5 s ; v4 6-10 s (pas d'éclair visible pour v4).
- Pour imposer une variante, ajoute une fonction `playVariant(key, v, x, y, z)` (ou équivalent) plutôt que de modifier la logique aléatoire de `voice()`.

### 5.3 Musique — `music_boss_stem.mp3`, `music_combat_var_stem.mp3`

Stéréo 96 kbps, 24,000 s, 80 BPM, 4/4, ré mineur, même grille et même `t0` que `music_explore_stem` / `music_combat_stem`.
- Démarre-les au même `t0` (ou offset `(currentTime − t0) % 24`), fondu 1,5 s comme `setCombatMusic` (`audio.js` l.110).
- Boss : explore 0 / combat 0,4 / boss 1. **Charge `music_boss_stem` à la demande**, au début du combat de boss (≈ 8,5 Mo décodé en stéréo), et libère-le après.
- Variante : alterne `music_combat_stem` et `music_combat_var_stem` d'un combat à l'autre.
- `setCombatMusic` ne gère que 2 stems (`explore`, `combat`) : étends-le dans un module dédié si `audio.js` manque de marge.

### 5.4 Voix PNJ et cris de bêtes (60)

Mono 64 kbps, < 25 000 o par fichier.
- PNJ : `npc_m_effort`, `npc_m_pain`, `npc_m_alert`, `npc_f_effort`, `npc_f_pain`, `npc_f_alert` (`_1.._4`). `sex` 1 = femme (`npc_look.js`).
  - `_pain` sur dégâts reçus (`dmg > 0`) ; `_effort` sur 1 attaque sur 3 ; `_alert` quand `threat_fx` passe en alerte / poursuite et sur `guards_called` (`locations.js` l.65).
  - Limite : 1 voix par PNJ toutes les 2 s, 3 voix simultanées.
- Bêtes : `beast_wolf` (grognements ; les hurlements restent `amb_wolf_howl`), `beast_boar`, `beast_bear`, `beast_stag`, `beast_hound`, `beast_horse`, `beast_rat`, `beast_crow`, `beast_wyrm` (`_1.._4`). `playAt('beast_' + kind, …)` à l'aggro, à l'attaque, à la blessure. `audio_amb.js` l.14 : `SHOTS.crow = 'beast_crow'` (retire le croassement synthétisé).
- Non produits : anguille (muette, sous l'eau), bétail, voix d'enfant, mort, boss.

### 5.5 SFX gameplay (36)

| Clé (`_1.._4`) | Déclencheur |
|---|---|
| `coin` | achat, vente, butin d'or (`SOUND_MANIFEST.coin` de `data_world.js` peut pointer sur `./audio/coin_1.mp3`) |
| `forge` | artisanat (`crafting.js` / `ui_craft.js`) ; `forge_4` = trempe en fin de recette métal |
| `loot_search` | fouille d'un cadavre ou conteneur (`ui_loot.js`) |
| `chest_open` | coffre (`interact.js` l.30, handler `chest`) |
| `quest_done` | événement `quest_done` (`interact_npc.js` l.113) + toast ; **`quest_done_4` = récompense majeure → sélection ciblée** |
| `trap` | déclenchement d'un piège ; **sélection ciblée selon `TRAPS`** (`data_world.js` l.82-86) : 1 `snare` (collet), 2 `bear_trap` (mâchoires), 3 `spike_pit` / `deadfall` (fosse / assommoir), 4 `tripwire_bell` (fil à clochette) ; `oil_slick` : au choix |
| `sleep` | coucher / repos (avec fondu au noir) ; `wake` reste la synthèse existante |
| `parry` | parade lame contre lame (distinct de `clash`) |
| `block_shield` | blocage au bouclier (distinct de `clash`) |

Combat (B16, Sprint 17) : quand `dmg === 0` ou événement `{ t: 'block' }` (`combat_guard.js` l.39) → `block_shield` si bouclier équipé, sinon `parry`, + `vfx_flip_sparks` au point de contact (billboard 0,6-0,9 m, 0,4 s), **sans sang ni son de coup**. Garde `clash` pour les autres chocs.

### 5.6 VFX et marqueurs (6 `.webp` dans `www/textures/`)

- **Flipbooks** `vfx_flip_sparks.webp` et `vfx_flip_lightning.webp` : 256², 4×4 cellules de 64 px, blending additif. `vfx3d.js` l.9 : `FLIP_EL` = 5 éléments, atlas **5×1** (l.42), `uElMask[5]` (l.32), division `/ 5.` (l.36).
  - `FLIP_EL = { fire: 0, frost: 1, shadow: 2, grisou: 3, blood: 4, sparks: 5, lightning: 6 }`
  - `buildImageAtlas(FLIP_FILES, 7, 1, 256)`, `uElMask[7]`, `/ 7.` au lieu de `/ 5.`.
- **Brume** `vfx_fog_mist.webp` : atlas 2×2 de 4 nappes (cellules 128 px). Pour `weather === 1` : 6 à 12 plans ou billboards autour de la caméra, `NormalBlending`, `depthWrite: false`, opacité 0,25-0,5, dérive lente, une cellule par plan.
- **Marqueurs** `marker_quest_available.webp`, `marker_quest_turnin.webp`, `marker_interact.webp` (128²) : `threat_fx.js` affiche aujourd'hui « ! » / « ? » en texte CSS (`.thr-m`, l.10). Remplace par `background-image: url(./textures/marker_*.webp)`, 32-40 px, `background-size: contain` : `marker_quest_available` = quête à prendre, `marker_quest_turnin` = quête à rendre, `marker_interact` = PNJ à qui parler. Garde le rouge actuel pour les alertes de menace.

---

## 6. Validation

1. `node --check` sur chaque `www/src/*.js` et **≤ 220 lignes** (CI).
2. `test.html` sous Node : modules et exports à jour, zéro `Math.random`.
3. Console réseau : **zéro 404** sur `models/`, `textures/`, `ui/`, `audio/`.
4. `sw.js` : `MODULES` contient tout nouveau module ; `CACHE` monté ; pas de précache des 14 `amb_loc_*` ni de `music_boss_stem`.
5. **Budget RAM mobile** : RAM audio décodée ≤ 60 Mo après 10 min de jeu (cible AIDE Sprint 25) ; au plus 2 boucles de lieu décodées ; ≤ 18 voix actives.
6. Visuel : les 7 décalques existants toujours corrects après le passage 5×2 → 6×2 ; les 5 flipbooks existants corrects après 5 → 7 colonnes ; toits `bldg_*` escamotables ; `bldg_dock` et `boat_barque` à la bonne hauteur d'eau ; enfants à taille réelle sans double échelle ; bétail animé par `beast_quad`.
7. Sauvegarde : format v21 inchangé, < 90 Ko.
8. iPhone (WKWebView) : bouclage sans coupure des boucles MP3 (en-tête Lavc avec délai 576 échantillons : à vérifier sur appareil) ; stems synchronisés.
9. **Aucun commit ni push sans le feu vert explicite de Guillaume.**

## 7. Non produit dans le Bloc 5 (pour mémoire)

- Ambiances dédiées thermes, herboriste, marché noir (replis proposés en 5.1).
- Cris du bétail, voix d'enfant, cris de mort, voix de boss.
- Abeille (`LIVESTOCK` `bee`).
Aucune nouvelle production d'asset sans le feu vert de Guillaume.
