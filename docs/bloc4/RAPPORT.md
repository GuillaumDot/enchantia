# Bloc 4 — Humains riggés modulaires (Enchantia v21) — RAPPORT

Création originale générée par script (Blender 4.2.5, sans aucun asset tiers), licence CC0. Le dépôt GuillaumDot/enchantia est lu en lecture seule, sans commit ni push.

## Décision de Guillaume (09/12 17:28) : idle et walk intégrés

- **Fait** : les clips `idle` et `walk`, exactement tels qu'ils étaient dans `staging_idle_walk/`, sont intégrés dans les **4 corps livrés** : `www/models/human_base_m.glb`, `human_base_f.glb`, `human_base_m_lod1.glb` et `human_base_f_lod1.glb`. Les 4 fichiers livrés sont identiques octet pour octet aux 4 fichiers de staging.
  - `idle` : copie exacte de `idle_breath` (couche bas, boucle de 3,2 s, 97 images, 9 pistes).
  - `walk` : corps entier, fusion de `walk_cycle` (bas) et `swing` (haut), boucle de 1,0 s, 31 images, 18 pistes, 17 os.
  - Les originaux `idle_breath`, `walk_cycle` et `swing` sont **conservés**. Les 33 clips précédents sont identiques (`cmp_clips.mjs`) : nœuds, maillages, skins, matériaux et sockets sont inchangés, et l'ancien chunk binaire est un préfixe exact du nouveau.
  - **LOD1** : même convention que `wake` et `parry`. Les corps LOD1 portent désormais 4 clips : `wake`, `parry`, `idle` et `walk`, identiques à ceux du LOD0. Les autres clips du LOD0 continuent de s'y jouer (écart 0).
  - `staging_idle_walk/` est conservé tel quel.
- **Nouvelles tailles** :

| Fichier | Avant | Après |
|---|---:|---:|
| `www/models/human_base_m.glb` | 513 008 o | **533 556 o** (35 clips) |
| `www/models/human_base_f.glb` | 513 712 o | **534 260 o** (35 clips) |
| `www/models/human_base_m_lod1.glb` | 200 244 o | **220 740 o** (4 clips) |
| `www/models/human_base_f_lod1.glb` | 200 372 o | **220 868 o** (4 clips) |

- **Index des clips** : `www/assets/human_clips.json` passe à **35 clips**, avec `idle` (lower, 3,2 s, boucle, `copie_de: idle_breath`) et `walk` (full, 1,0 s, boucle, `fusion_de: [walk_cycle, swing]`). `_meta.non_surcharges` est vidé. Aucun alias n'est ajouté.
- **Contrôles** : `test_b4`, `test_clips` (35 clips × 2 corps), `test_clips_game`, `test_lod1` et `test_lantern` : TOUT OK. Audit des noms de clips : **0 nom manquant** (LOD0 : 35 clips, LOD1 : 4 clips).
  - `test_clips.mjs` refusait tout clip nommé `idle` ou `walk`. Ce contrôle est remplacé par la vérification que les originaux `idle_breath`, `walk_cycle` et `swing` sont présents.
  - `test_clips_game.mjs` attend maintenant 35 clips et exige `idle` et `walk`.
  - `anim/clips_meta.json` passe à 35 clips.

> **Note pour Claude (timing).** Si un `AnimationMixer` squelettique cherche les clips par le nom passé à `playAction`, il trouvera désormais `idle` et `walk` dans les glb :
> - l'**idle** passe de **3 s** (idle procédural de `DEFAULT_CLIPS`) à **3,2 s** ;
> - la **marche** passe de **0,63 s** (`walk` procédural + `swing`, 0,63 s) à **1,0 s**.
>
> Les pas (`step`, `ANIM_HOOKS.footstep`) devront être resynchronisés sur la nouvelle durée de cycle. À 445e0f1, le jeu ne lit pas les animations des glb, donc rien ne change tant que ce mixer n'est pas branché.

## Décision finale du Chef (9 décembre 2026, 17 h 24, heure de Paris) : environnement

### `RAPPORT_ENV.md` : répartition végétation / décor

- On garde la répartition du tableau de `RAPPORT_ENV.md` : `log_fallen_01` dans la végétation, `dead_tree_swamp` dans le décor de marais.
- Les lignes de synthèse 145-146 sont revenues à **449,3 Kio** (végétation, 13 fichiers) et **509,3 Kio** (décor, 11 fichiers), conformément au disque.
- `RECAP_BLOC4.md` suit la même répartition : tableau des catégories et listes par fichier. Le sous-total environnement 3D est inchangé : 1 084 944 o.

## Dernière passe (9 décembre 2026, 17 h 30, heure de Paris)

Le Chef a demandé une courte dernière passe, en six points. Le dépôt est toujours à 445e0f1, lu en lecture seule (`git status` propre).

### 1. `wake` sur les 4 corps

- **Ce que le code attend** : `playWakeUp` (`anim3d.js:121`) fait `playAction(mesh, 'wake'); return 2.5;` et il est appelé au démarrage de la partie (`main.js:192`).
  - Le clip procédural `wake` de `DEFAULT_CLIPS` (`anim_blend.js`, et `assets/anim_clips.json`) est **full**, dure **2,5 s**, ne boucle pas et fait passer la pose couchée (brx −1,57) à la pose debout.
- **Livré** : un clip `wake` **full** (17 os), **non bouclé**, de **2,5 s** (76 images à 30 i/s), sur les 4 corps : `human_base_m.glb`, `human_base_f.glb` et leurs LOD1.
  - Déroulé : `sleep_curled` (0 s) → appui sur le coude (0,35 s) → assis de côté, mains au sol (0,8 s) → penché en avant (1,4 s) → accroupi (1,8 s) → à demi relevé (2,2 s) → debout au repos (2,5 s).
  - La première image de `wake` est identique à celle de `sleep_curled` (écart 0). La dernière image correspond à la pose de repos.
  - `test_clips.mjs` : `wake` OK, point bas −0,004 m, durée 2,500 s.
- **Méthode** : les corps livrés n'ont pas été remplacés par la reconstruction, car la source `_anim.blend` datait d'avant le déplacement de `Socket_Lantern` à gauche. Seules les animations `wake` et `parry` ont été fusionnées dans des copies des corps livrés (`scripts/last/merge_anims.mjs`).
  - Nœuds, maillages, skins, matériaux et sockets sont identiques ; `Socket_Lantern` reste à gauche.
  - L'ancien chunk binaire est un préfixe exact du nouveau, et les 31 clips existants sont identiques (`scripts/last/cmp_clips.mjs`).
- Tailles : M 482 108 → 513 008 o ; F 482 908 → 513 712 o.
- **Changement pour le LOD1** : les corps LOD1, qui n'avaient aucun clip, portent maintenant **`wake` et `parry`** (2 clips, LOD1 M 169 356 → 200 244 o, F 169 580 → 200 372 o). Les autres clips du LOD0 continuent de s'y jouer (écart 0).

### 2. `parry` sur le haut du corps

- **Tables du code** : `DEFAULT_CLIPS.parry` et `assets/anim_clips.json` → **upper**, **0,35 s**, non bouclé, `next: guard`. Le bras droit remonte de arx −1,0 à −1,95 à 0,12 s, puis revient à la garde. Aucun appel `playAction('parry')` n'existe dans `src/`.
- **Livré** : un clip `parry` **upper** (9 pistes : Chest, Neck, Head, bras, mains), **non bouclé**, `next: guard`, sur les 4 corps.
  - Le clip commence et finit exactement sur la pose `guard`.
  - Le pic à 0,12 s a été renforcé après relecture : l'avant-bras droit monte pour parer, avec un léger tour de buste. Le retour à la garde passe par 0,18 et 0,26 s.
- **Écart de durée** : le clip est exporté à **0,3333 s** (11 images) au lieu de 0,35 s. Sur la grille de 30 i/s, 0,35 × 30 = 10,5 intervalles, arrondis à 10, comme pour les trois `flinch_*`. Si Claude synchronise un minuteur sur 0,35 s, il y a un décalage de 16,7 ms.

### 3. Lanterne du marchand dans la planche des tenues

- `scripts/close/tenues_close.py` : la lanterne (`hm_tool_lantern`) est maintenant accrochée à **`Socket_HandL`** ; les autres outils restent sur `Socket_HandR`.
- Les specs `specs_tenues_gros_plan.json` et `specs_tenues_jeu.json` ont été régénérées, puis la planche a été rendue à nouveau et composée (`compose_tenues_close.py`).
- `captures/tenues.png` (1 920 × 2 010) et `tenues_web.jpg` (1 528 × 1 600) ont été remplacés. Contrôle visuel : sur le marchand, vu de dos dans le gros plan, la lanterne pend du côté de sa main gauche.

### 4. `RAPPORT_ENV.md` : lignes de synthèse

- Lignes 145-146, sur demande explicite du Chef (seules ces deux valeurs ont changé) :
  - végétation (13 fichiers) : 449 Ko → **475,5 Kio** ;
  - décor (11 fichiers) : 509 Ko → **483,1 Kio**.
- Ces valeurs correspondent à la répartition végétation / décor de `RECAP_BLOC4.md` : `dead_tree_swamp` (53 704 o) compte dans la végétation et `log_fallen_01` (26 900 o) dans le décor. Le disque donne 486 924 o = 475,5 Kio et 494 756 o = 483,2 Kio (483,1 si l'on tronque).
- Avec l'autre répartition, celle des lignes du tableau de `RAPPORT_ENV.md` (`log_fallen_01` côté végétation, `dead_tree_swamp` côté décor), on obtient 449,3 et 509,3 Kio, c'est-à-dire les anciennes valeurs.
- L'écart entre les deux répartitions vient uniquement de ces deux fichiers. Les 24 .glb totalisent 981 680 o dans les deux cas.

### 5. `idle` et `walk` : étude d'impact (rien n'est ajouté aux glb livrés)

**Ce qui a été préparé** : `staging_idle_walk/` contient les 4 corps, avec en plus deux clips :
- `idle` : copie exacte de `idle_breath` (couche bas, boucle de 3,2 s, 9 pistes) ;
- `walk` : corps entier, fusion de `walk_cycle` (bas) et `swing` (haut), boucle de 1,0 s, 18 pistes, 17 os. Aucun os n'est animé par les deux couches.

Contrôle (`scripts/last/check_stage.mjs`) : `idle` == `idle_breath` et `walk` == `walk_cycle` ∪ `swing`, avec des données identiques. Les 4 fichiers de staging sont identiques clip par clip à une reconstruction depuis les corps livrés (`cmp_clips.mjs` : 35/35 et 4/4).

**Ce que ferait le jeu à 445e0f1 si les glb livrés contenaient des clips `idle` et `walk`** :
1. **Rien.** Le jeu n'utilise pas les animations embarquées dans les glb.
   - `asset_manifest.js:67` range `g.animations` dans `cache.clips`, mais aucun code de `src/` ne relit `cache.clips`.
   - `loadAnimClips` (`anim_blend.js:34-40`) ne fusionne que `assets/anim_clips.json`, et seulement les entrées qui ont un tableau `keys`.
   - `asset_manifest.js:52` commente que l'`AnimationMixer` est « futur ».
2. **L'idle et la marche procéduraux resteraient en place.** `tickAnim` (`anim3d.js`) calcule la pose avec `evalPose`, qui lit `CLIPS` (`DEFAULT_CLIPS` + `anim_clips.json`), puis l'applique à `body.rotation`, à `body.position.y` et aux `Pivot_*` / `Mesh_Head`. Ce sont des poses à 10 canaux, pas des pistes squelettiques.
   - `ALIAS` (`anim_blend.js:30`) : `idle: ['idle', null]`, `walk: ['walk', 'swing']`. `setClip` garde ces couches quand elles sont déjà en cours.
   - `evalPose` retombe sur `CLIPS.idle` si la couche basse est absente.
   - Ces noms désignent donc des clips procéduraux du code, pas des clips du glb.
3. **Les autres modèles ne seraient pas touchés** : bêtes, accessoires, décor et assets des blocs 1 à 3.
   - Sur 320 .glb analysés (dépôt et `livrables/`), seuls les 8 corps humains du bloc 4 (4 livrés, 4 en staging) contiennent des animations.
   - Aucun .glb du dépôt, aucune bête (`beast_*.glb`) et aucun asset du bloc 2 n'en contient. Ajouter des clips aux corps humains ne peut donc rien changer ailleurs.
4. **Le risque est futur.** Si Claude branche un `AnimationMixer` qui cherche un clip glb par le nom passé à `playAction` :
   - un clip glb `idle` serait joué à la place de l'idle procédural (`dur` 3 s) pour les humains riggés. Le nôtre dure 3,2 s (`idle_breath`).
   - un clip glb `walk` remplacerait la combinaison procédurale `walk` (0,63 s, bas) + `swing` (0,63 s, haut). Le nôtre dure 1,0 s, donc la cadence des pas et le son des pas (`step`) changeraient.
   - Les humains procéduraux, les bêtes et les autres modèles garderaient le procédural, ce qui créerait deux comportements différents.
   - C'est exactement ce qu'interdit la règle « ne jamais écraser idle ni walk ».
5. **Recommandation (retenue par le Chef, voir « Décision finale »)** : garder `idle` et `walk` hors des glb livrés. Si le Chef veut ces noms, mieux vaut que le code fasse la correspondance `idle` → `idle_breath` et `walk` → `walk_cycle` + `swing` (par exemple dans `ALIAS` ou une table de correspondance squelettique). Cela évite d'introduire des clips homonymes dans les glb.

### 6. Re-validation

| Contrôle | Résultat |
|---|---|
| `test_b4.mjs` (corps M/F, côté de `Socket_Lantern`) | TOUT OK ; validateur 0 erreur |
| `test_pieces.mjs` LOD0 / LOD1 | TOUT OK (52 + 52) |
| `test_lod1.mjs` (54 LOD1) | TOUT OK ; clips LOD0 sur corps LOD1 : écart 0 ; 45,4 % des triangles |
| `test_clips.mjs` | TOUT OK (33 clips × 2 corps, 38 liaisons pièce/hôte) ; `wake` et `parry` OK |
| `test_clips_game.mjs` (chemin du jeu) | TOUT OK ; 33 clips dans le cache, manquants [] |
| `test_lantern.mjs` | TOUT OK. Le test a été ajusté : les corps LOD1 n'ont que `wake` et `parry`, donc `hold_lantern` est pris sur le LOD0 |
| `audit_clip_names.mjs` | **`parry` et `wake` trouvés** ; noms sans clip ni alias : **`idle`, `walk`** seulement ; clips par glb : LOD0 33, LOD1 2 |
| `test_game_code.mjs` (environnement) | 0 échec |

- `www/assets/human_clips.json` : 33 clips (ajout de `wake` et `parry`). Toujours aucun alias `idle` ni `walk`.
- Scripts mis à jour dans `scripts/` : `anim_clips_b4.py`, `test_clips_game.mjs`, `anim/render_clips.py`, `anim/clips_meta.json`, `close/tenues_close.py`, `close/test_lantern.mjs` ; nouveaux dans `scripts/last/` : `merge_anims.mjs`, `cmp_clips.mjs`, `stage_idle_walk.mjs`, `check_stage.mjs`, `clip_detail.mjs`.

## Clôture du Bloc 4, côté 3D (9 décembre 2026, 17 h, heure de Paris)

*Mise à jour : la « Dernière passe » ci-dessus ajoute `wake` et `parry` (33 clips), met la lanterne du marchand dans sa main gauche et corrige `RAPPORT_ENV.md`.*

Le Chef a validé le jalon C, les corrections et le LOD1. Récapitulatif chiffré de tout le bloc (humains et environnement) : `RECAP_BLOC4.md`.

### 1. Noms de clips : audit du code à 445e0f1

- **Méthode** : `scripts/close/audit_clip_names.mjs` relève tous les noms de clips appelés ou référencés par le code, puis les compare à `www/assets/human_clips.json` et aux clips embarqués dans `human_base_m.glb` et `human_base_f.glb`. Rapport machine : `verif_clip_names.json`.
  - `anim_blend.js` : `DEFAULT_CLIPS`, `ALIAS`, `next` et le repli `CLIPS.idle` ;
  - `assets/anim_clips.json` du dépôt : 33 clips procéduraux et leurs `next` ;
  - tous les appels `playAction(...)` de `src/` : `anim3d.js`, `fx_router.js` (`INTENT_CLIP`), `render3d.js` (postures), `input_move.js`, `main.js` (`playWakeUp`) ;
  - les clips de remplacement de `playAction` (`anim3d.js:127-129`) : `limp_injured`, `attack_{arme}`, `cast_spell` ;
  - `attack_{arme}` : l'arme vient de `entityMesh.userData.weapon = key.slice(4)` (`asset_manifest.js:118`), soit sword, axe, spear, bow ;
  - les `idle` de métier de `npc_look.js` : `idle_breath`, `guard`, `forge_hammer`, `work_homemaker`.
- **Aucun alias idle ni walk** : les alias `idle` et `walk` ont été retirés de `human_clips.json` (et de `ALIASES` dans `scripts/anim_clips_b4.py`).
  - Les autres alias restent : hit, die, cast, sit, crouch, prone, talk, limp, drink, attack.
- **Résultat** : 38 noms relevés.
  - 28 existent comme clips dans `human_clips.json` et dans les deux glb.
  - 6 sont des noms du code résolus par un alias de `human_clips.json`.
  - **4 n'ont ni clip ni alias : `idle`, `walk`, `parry`, `wake`.** *(À la dernière passe, `parry` et `wake` ont été ajoutés : il ne reste que `idle` et `walk`, voir « Dernière passe ».)*

| Nom du code | Où le code l'appelle ou le référence | Dans `human_clips.json` / glb |
|---|---|---|
| `idle` | `playAction` (`anim3d.js`, `input_move.js`, `main.js`, `render3d.js`), `ALIAS.idle`, repli de `evalPose` | **absent** (pas d'alias, sur consigne) |
| `walk` | `playAction` (`anim3d.js`, `input_move.js`, `main.js`), `ALIAS.walk` = [`walk`, `swing`] | **absent** (pas d'alias, sur consigne) |
| `parry` | `DEFAULT_CLIPS` et `anim_clips.json` (upper, 0,35 s, `next: guard`) ; aucun `playAction('parry')` trouvé | **absent** |
| `wake` | `playWakeUp` (`anim3d.js:121`), appelé par `main.js:192` | **absent** |
| `attack` | `playAction` (`fx_router.js`), `DEFAULT_CLIPS` | alias → `attack_sword`, `attack_axe`, `attack_spear`, `attack_bow` |
| `cast` | `playAction` (`anim3d.js`, `playSpell`) | alias → `cast_spell` |
| `die` | `playAction` (`fx_router.js`), `ALIAS.die` | alias → `death_fall_1`, `death_fall_2`, `death_fall_3` |
| `drink` | `DEFAULT_CLIPS`, `anim_clips.json` | alias → `drink_potion` |
| `hit` | `playAction` (`fx_router.js`), `ALIAS.hit` | alias → `flinch_front`, `flinch_side`, `flinch_back` |
| `limp` | `anim3d.js:127` (blessure), `ALIAS.limp` | alias → `limp_injured` (+ `swing`) |
| 28 autres | `attack_sword`, `attack_axe`, `attack_spear`, `attack_bow`, `cast_spell`, `guard`, `flinch_front`, `flinch_side`, `flinch_back`, `death_fall_1`, `death_fall_2`, `death_fall_3`, `swing`, `limp_injured`, `prone`, `sleep_curled`, `flee_cower`, `idle_breath`, `hold_lantern`, `drink_potion`, `interact_door`, `loot_chest`, `forge_hammer`, `sit_tavern`, `heal_ally`, `carry_wounded`, `work_homemaker`, `crouch` | clips livrés (json + 2 glb) |

- **À savoir sur idle et walk** : à 445e0f1, le code ne fait pas encore la correspondance `idle` → `idle_breath` ni `walk` → `walk_cycle`.
  - `anim_blend.js:30` : `ALIAS = { idle: ['idle', null], walk: ['walk', 'swing'], … }`.
  - `idle_breath` n'apparaît que comme `idle` de rôle dans `npc_look.js`, joué après 1,2 s d'arrêt (`anim3d.js:177`).
  - `walk_cycle` n'apparaît nulle part dans le dépôt.
  - Pour la branche squelettique, Claude devra donc faire correspondre `idle` à `idle_breath` et `walk` à `walk_cycle` + `swing`.
- Clips livrés que le code ne référence pas : `walk_cycle`, `sit_ground` (variante de l'alias `sit`), `talk`.

### 2. `Socket_Lantern` déplacé sur la hanche gauche

- **Fait** sur les 4 corps : `human_base_m.glb`, `human_base_f.glb`, `human_base_m_lod1.glb`, `human_base_f_lod1.glb`. Outil : `scripts/close/move_socket_lantern.mjs`.
  - `Socket_Lantern` (enfant de `Hips`) passe de (−0,215 ; −0,02 ; 0,03) à **(+0,215 ; −0,02 ; 0,03)** en local. Dans three, +X est le côté gauche, comme `gfx_human.js:165` (x = +0,35).
  - Position monde : M (0,215 ; 0,930 ; 0,030) ; F (0,203 ; 0,878 ; 0,028), à cause de l'échelle 0,944.
  - Le chunk binaire des glb est identique octet pour octet : géométrie, poids, morphs et données des 31 clips sont inchangés. Seul le JSON change.
  - Tailles : M 482 108 o (inchangé) ; F 482 912 → 482 908 o (le signe « − » disparaît, donc le remplissage du JSON aussi) ; LOD1 M 169 356 o et F 169 580 o (inchangés).
  - Le générateur `scripts/build_human.py` est mis à jour (hanche gauche).
- **Test de liaison de la lanterne** : `scripts/close/test_lantern.mjs`, avec le three r170, le GLTFLoader et SkeletonUtils du dépôt. Rapport : `verif_lantern.json`. **TOUT OK**.
  - Les 4 corps sont testés, et `hm_tool_lantern` (LOD0 et LOD1) est accrochée à `Socket_Lantern` puis à `Socket_HandL` : 16 liaisons.
  - Écart entre la lanterne et le socket : 0 m, au repos comme pendant `hold_lantern`.
  - Dans la main gauche, la lanterne suit le bras de `hold_lantern` : 0,68 m de déplacement sur M, 0,64 m sur F.
  - À la ceinture, elle reste immobile, car `hold_lantern` est un clip `upper` qui n'anime pas `Hips`.
  - La lanterne est toujours du côté gauche ; validateur : 0 erreur.
- `test_b4.mjs` vérifie désormais que `Socket_Lantern` est à gauche (+X).

### 3. Notes pour Claude confirmées

1. **`SkeletonUtils.clone`** : `SkeletonUtils.js` n'est pas vendorisé dans `www/vendor`, et `getAssetSync` clone avec `clone(true)`, qui ne reconstruit pas les squelettes. Il faut vendoriser `examples/jsm/utils/SkeletonUtils.js` (three r170) et instancier les humains riggés par `SkeletonUtils.clone`.
2. **Cape en position assise** : les clips n'ont aucune piste `Cape`, et la cape raide traverse un peu l'assise dans `sit_tavern` et `sit_ground`. La correction se fait en code par l'os `Cape`, avec `a` ≈ +0,35 (procédure au point 5 de « (c) Notes et règles pour Claude »).

### 4. Captures régénérées

- `captures/pieces/` : 52 images, une par pièce LOD0 livrée, H face / H dos / F face / F dos, avec les 3 variantes `_f` et les 6 pièces mixtes à 2 matériaux. Les images sont écrasées, rien n'est supprimé.
- `captures/planche_pieces.png` : 52 pièces (5 colonnes × 11 rangées, les `_f` à côté de leur version homme) ; version légère `planche_pieces_web.jpg`.
- `captures/tenues.png` : 14 tenues de rôles. Les femmes portent `hm_gambeson_f` (scout, wanderer) et `hm_robe_f` (scholar, cultist) ; version légère `tenues_web.jpg`.
- Scripts : `scripts/close/` (`tenues_close.py`, `compose_tenues_close.py`, `compose_pieces_close.py`, specs).

### 5. Re-validation (fichiers livrés)

| Contrôle | Résultat |
|---|---|
| `test_b4.mjs` (corps M/F, nouveau contrôle du côté de `Socket_Lantern`) | TOUT OK |
| `test_pieces.mjs` LOD0 / LOD1 | TOUT OK (52 + 52) |
| `test_lod1.mjs` (54 LOD1) | TOUT OK ; 32 392 → 14 699 triangles (45,4 %) ; clips LOD0 sur corps LOD1 : écart 0 |
| `test_clips.mjs` | TOUT OK (31 clips × 2 corps, 38 liaisons pièce/hôte) |
| `test_clips_game.mjs` (chemin du jeu) | TOUT OK |
| `test_lantern.mjs` | TOUT OK |
| `audit_clip_names.mjs` | 4 noms sans clip ni alias : `idle`, `walk`, `parry`, `wake` |
| `test_game_code.mjs` (environnement) | 0 échec |

## Re-validation finale (après a, b, c)

Toutes les commandes ont été relancées sur `www/models/` livré :

| Contrôle | Portée | Résultat |
|---|---|---|
| `test_b4.mjs` | corps LOD0 M et F (avec clips) | TOUT OK ; validateur 0 erreur ; géométrie identique à A3 |
| `test_pieces.mjs` | 52 pièces LOD0 | TOUT OK ; validateur 0 erreur ; 2 matériaux sur les 6 pièces mixtes ; rebind M/F ≤ 6,7e-7 m |
| `test_pieces.mjs … lod1` | 52 pièces LOD1 | TOUT OK |
| `test_lod1.mjs` | 54 LOD1 contre LOD0 | TOUT OK ; 45,4 % des triangles ; mêmes squelette, morphs, `_REGION`, nœuds, matériaux ; clips LOD0 sur corps LOD1 : écart 0 |
| `test_clips.mjs` | 31 clips × 2 corps + 19 pièces × 2 hôtes | TOUT OK ; boucles fermées ; sol ; sur place ; suivi ≤ 1,1e-5 m |
| `test_clips_game.mjs` | chemin réel du jeu à 445e0f1 | TOUT OK |
| `test_game_code.mjs` (environnement, inchangé) | tout `www/models/` | 0 échec |

- Rapports machine : `verif_clips.json`, `verif_pieces.json`, `verif_pieces_lod1.json` et `verif_lod1.json`.
- `captures/pieces/` (52 images), `captures/planche_pieces.png`, `captures/tenues.png` et leurs versions légères `planche_pieces_web.jpg` et `tenues_web.jpg` ont été régénérés à la clôture avec les pièces livrées : 3 variantes `_f` et 2 matériaux sur les 6 pièces mixtes (voir « Clôture du Bloc 4 »).

## Après le jalon C — étapes (a) corrections, (b) LOD1, (c) notes pour Claude (9 décembre 2026, heure de Paris)

### (a) Corrections 2, 7 et 10

Planche rapide : `captures/planche_corrections_a.png` (version légère `planche_corrections_a_web.jpg`).

**2. Deux matériaux sur les pièces mixtes, un seul partout ailleurs**
- Pièces passées à 2 matériaux : `hm_horned`, `hm_tool_hammer`, `hm_tool_mace`, `hm_tool_lantern`, ainsi que `hm_tool_hoe` et `hm_tool_dagger`.
  - Détection automatique : toute pièce dont certaines parties sont en `_REGION` 6 (métal) et d'autres non.
  - Les 46 autres pièces restent à 1 matériau. `hm_circlet` reste à 1 matériau métal (or et pierre, sans partie non métallique).
- Convention, compatible avec `applyDarkDioramaRecipe` :
  - Le nœud est neutre (`hm_horned`, `hm_tool_hammer`…), sans mot métal ni mot « soft ».
  - Le métal est porté par le nom du matériau : `hm_X_iron` (`hm_tool_dagger_blade` pour la dague), rugosité 0,45 et métal 0,8.
  - L'autre matériau s'appelle `hm_horned_horn`, `hm_tool_lantern_glass`, `hm_tool_dagger_grip` ou `hm_X_wood`, rugosité 0,82 et métal 0.
  - GLTFLoader en fait un groupe de 2 maillages : la recette rend donc un maillage métal et un non métal. C'est vérifié par `test_pieces.mjs`, qui rejoue les regex du jeu sur chaque maillage.
- Coût : 1 appel de dessin de plus par pièce mixte.

**7. Gambeson, maille et robe sur le corps femme**
- Trois variantes livrées : `hm_gambeson_f`, `hm_mail_f` et `hm_robe_f`, avec les mêmes triangles (760, 752, 880), la même recette et les mêmes `_REGION`.
- Ce qui change dans ces variantes :
  - Elles sont projetées sur le seul corps femme, au lieu de l'enveloppe homme + femme qui les rendait carrées.
  - Des rangs de sommets sont calés sur la poitrine (1,31), la sous-poitrine (1,19), la taille (1,06) et les hanches (0,94).
  - La coupe est plus près du corps (décalage × 0,6) et la taille est resserrée de 7 mm.
  - Poids et morphs sont transférés depuis le corps femme.
- Les pièces `hm_gambeson`, `hm_mail` et `hm_robe` restent celles des hommes.
- **Règle pour Claude** : si sexe = f et pièce ∈ {gambeson, mail, robe}, charger `hm_<pièce>_f`.

**10. Ourlets des jupes et robes**
- Concerne toutes les surcouches longues : robe, tunique, haillons, maille, gambeson et leurs variantes `_f`.
- Sous la taille (z 0,93), la part des jambes croît en douceur jusqu'à l'ourlet : 0,55 par défaut, 0,6 pour la maille, 0,42 pour la robe (la robe longue suit moins les cuisses, sinon l'ourlet se relève trop en position assise).
- Le partage gauche/droite est légèrement latéralisé en haut et passe à **50/50 exact** entre `UpperLeg_L` et `UpperLeg_R` à l'ourlet. Le reste du poids va à `Hips`.
- L'ourlet suit donc la moyenne des deux cuisses et ne se fend plus en deux tubes. Assise, la robe couvre les genoux ; en marche, elle reste tombante.

**Contrôles** : `test_pieces.mjs` donne TOUT OK sur 52 pièces (49 + 3 variantes `_f`).
- Validateur : 0 erreur.
- Rebind sur M et F : écart maximal 6,7e-7 m.
- Les pièces suivent les 31 clips : `test_clips.mjs`, voir la re-validation finale.

### (b) LOD1 des corps et de toutes les pièces

- **54 fichiers** `*_lod1.glb` dans `www/models/` : 2 corps et 52 pièces. Usage au-delà d'environ 15 m.
- **Triangles** : 32 392 → 14 699, soit 45,4 % au total.
  - Pièces : 25 152 → 11 251 (44,7 %), 1 165 Ko au total.
  - Corps : 3 620 → 1 724, soit 47,6 % ; visibles hors prothèses et moignons : 3 220 → 1 428, soit 44,3 %.
  - Écarts à la cible : `hm_tool_mace` reste à 63,8 % (boîtes à arêtes vives) et `hm_bedroll` descend à 35,2 %.
- **Méthode** : `scripts/lod/make_lod1.mjs` (meshoptimizer via glTF-Transform 4.5), sans quantification ni Draco.
  - La simplification se fait région par région : aucune petite partie ne disparaît et les frontières de couleur restent nettes.
  - Le simplificateur ne garde que des sommets existants, donc poids, morphs, `_REGION` et `COLOR_0` sont repris à l'identique.
- **Contrôles** : `test_lod1.mjs` donne TOUT OK sur 54 fichiers, comparés un à un au LOD0.
  - Validateur : 0 erreur.
  - Identiques au LOD0 : même squelette (noms, ordre, inverse bind matrices), mêmes morphs, mêmes valeurs `_REGION`, mêmes nœuds et sockets, mêmes matériaux.
  - `test_pieces.mjs` en mode `lod1` donne aussi TOUT OK (rebind, regex du jeu, 2 matériaux sur les pièces mixtes).
- **Clips** : les corps LOD1 ne portent pas de clips (165 Ko au lieu de 471).
  - Les 31 clips du LOD0 se jouent tels quels sur une instance LOD1 : 0 piste non résolue et écart des os 0 m.
  - Les pièces LOD1 liées au corps LOD1 suivent `sit_tavern` (écart 8,6e-6 m, cape comprise).
  - Pour Claude : prendre `clips` dans le cache de `human_base_<s>` et l'`AnimationMixer` sur l'instance LOD1.
  - Au changement de LOD : `mixer.setTime` identique, ou garder le même mixer en reliant les actions par `clipAction(clip, nouvelleRacine)`.
- **Planche** : `captures/planche_lod1.png` (version légère `planche_lod1_web.jpg`).
  - Paires LOD0 | LOD1 pour garde, éclaireuse, prêtre et seigneur de guerre, de près puis en vue de jeu à 15 m. Elles sont indiscernables à 15 m.

### (c) Notes et règles pour Claude

1. **Balancement (sway)** : exclure `hm_*` du shader de balancement des arbres.
   - La regex de `applyDarkDioramaRecipe` (`/leaf|leaves|banner|cloth|cape/`) attrape les nœuds `hm_*_cloth` et `hm_*_cape`.
   - `V_SWAY` est un balancement d'arbre fondé sur `position.y`, faux sur un vêtement skinné.
   - Proposition : `sway: !/^hm_/.test(key) && (!!opts.sway || /leaf|…/.test(path))`.
   - Le balancement des capes est piloté **en code par l'os `Cape`** (procédure au point 5).
2. **Coiffes et cheveux** : quand la coiffe est `cap` ou `bandana`, afficher `hm_hair_short` au lieu de `hm_hair_topknot`. Sinon la pointe du chignon dépasse.
3. **`_REGION` 5 à 10** : validées par le Chef ; le mapping vers les couleurs de `npc_look` est fait par Claude.
   - 5 surcouche (`overCol`), 6 métal, 7 cape, 8 coiffe (`headCol`), 9 garniture, 10 naturel (COLOR_0 déjà en couleur, teinte blanche).
4. **`hm_gloves`** : validé tel quel.
5. **Procédure exacte d'ajout de l'os `Cape` sous `Chest`** (three r170, par instance de PNJ) :
   - a. Instancier le corps : `const body = SkeletonUtils.clone(cache['human_base_<s>'].scene)`, puis `const rig = body.getObjectByName('Hips').parent`.
   - b. Pour la pièce à cape (`hm_cloak` ou `hm_cloak_fur`, une seule par PNJ), lire `src = piece.getObjectByName('Cape')`. C'est l'os de la pièce, enfant de `Chest`.
   - c. Créer `const cape = new THREE.Bone(); cape.name = 'Cape'; cape.position.copy(src.position); cape.quaternion.copy(src.quaternion); cape.scale.copy(src.scale); body.getObjectByName('Chest').add(cape)`.
     - Valeurs actuelles : position (0 ; 0,200 ; −0,165), quaternion (−0,998 ; 0 ; 0 ; 0,058).
     - Il faut créer cet os **une seule fois** par instance.
   - d. Pour chaque maillage skinné de la pièce : `const m = mesh.clone(); rig.add(m)`.
     - Puis `const bones = mesh.skeleton.bones.map(b => b.name === 'Cape' ? cape : body.getObjectByName(b.name))`.
     - Puis `m.bind(new THREE.Skeleton(bones, mesh.skeleton.boneInverses.map(x => x.clone())), new THREE.Matrix4())`.
   - e. Les autres pièces (sans `Cape`) se lient de la même façon, sans l'étape c.
     - Ne pas lier les pièces directement à `body.skeleton` du corps femme : ses inverse bind matrices contiennent l'échelle 0,944.
   - f. Balancement : `cape.rotation.x = rest.x + a`, où `rest` est la rotation lue à l'étape c.
     - `a > 0` écarte le bas de la cape vers l'arrière ; mesuré : +0,4 rad recule le bas de 0,33 m.
     - Repères : environ 0,05 rad au repos (souffle), 0,25 en marche, 0,5 à 0,6 en course.
     - `cape.rotation.z` pour un léger battement latéral.
     - Assis (`sit_tavern`, `sit_ground`), mettre `a` à environ +0,35 pour dégager l'assise.
   - g. Les clips ne contiennent **aucune** piste `Cape` : le mixer ne l'écrase jamais.
   - h. Contrôle : c'est exactement ce que font `test_pieces.mjs`, `test_clips.mjs` et `test_lod1.mjs`.
     - Écart de liaison 4e-8 à 9e-6 m.
     - Rotation de −0,5 rad : le bas de la cape bouge de plus de 0,1 m, le haut de moins de 0,02 m.
6. **Budgets par PNJ** (corps homme ; prothèses et moignons cachés ; un appel de dessin par primitive) :

| PNJ | Pièces | LOD0 triangles | LOD0 sommets | LOD1 triangles | LOD1 sommets | Appels de dessin |
|---|---|---|---|---|---|---|
| corps seul | — | 3,220 | 1,676 | 1,428 | 784 | 6 |
| garde (`guard`) | kettle:584, tabard:508, mail:752, pauldrons_leather:680, gloves:512, beard_mustache:160 | 6,416 | 3,324 | 2,862 | 1,551 | 12 |
| seigneur de guerre (`warlord`) | horned:584, tabard:508, plate:840, pauldrons_plate:776, greaves:664, gloves:512, cloak_fur:668, beard_full:444 | 8,216 | 4,276 | 3,666 | 1,995 | 15 (dont 1 pour le casque à 2 matériaux) |

- Les triangles des pièces de la colonne « Pièces » sont ceux du LOD0 ; au LOD1, le garde passe à 2 862 triangles (44,6 %) et le seigneur de guerre à 3 666 (44,6 %).
- Fichiers chargés une fois puis partagés par le cache :
  - corps LOD0 avec clips : 471 Ko ;
  - corps LOD1 : 165 Ko ;
  - pièces du garde : 283 Ko en LOD0, 152 Ko en LOD1 ;
  - pièces du seigneur de guerre : 437 Ko en LOD0, 231 Ko en LOD1.
- Exemple : 20 gardes à moins de 15 m et 40 au-delà ≈ 20 × 6 416 + 40 × 2 862 ≈ 243 000 triangles skinnés.
7. **Section A1** : la ligne périmée sur `KHR_mesh_quantization` est corrigée. Décision : **aucune quantification** (corps, pièces, LOD1, clips en float).

## Jalon C — clips d'animation squelettiques (9 décembre 2026, heure de Paris)

### Résultat

- **31 clips** : les 26 de la liste (dont `walk`, livré sous le nom `walk_cycle`), `swing` (bras de la marche, comme dans le code) et 3 ajouts : `crouch`, `talk`, `sit_ground`.
  - Durée totale 43.33 s, 1331 images à 30 i/s par corps.
  - Tous sur place, sur le squelette A3 à 17 os, identiques sur les corps M et F.
- **Stockage** : clips embarqués dans `www/models/human_base_m.glb` (482,108 octets) et `www/models/human_base_f.glb` (482,912 octets).
  - Avant : 290 664 et 290 980 octets.
  - Les clips ajoutent environ 190 Ko par corps (float, sans quantification ni Draco ; aucune extension).
  - Géométrie, morphs, `_REGION`, sockets et inverse bind matrices : comparés aux corps A3 livrés, **écart 0** (bit à bit).
- **Validateur** : 0 erreur sur M et F.
  - 14 avertissements `NODE_SKINNED_MESH_NON_ROOT` et 5 infos `NODE_EMPTY` (les sockets), identiques à A3.
- **Contrôles three r170** (`test_clips.mjs`) : TOUT OK.
  - 31 clips × 2 corps, lus par `AnimationMixer` après `SkeletonUtils.clone`.
  - Toutes les pistes se résolvent par nom ; aucune piste hors couche, aucune échelle, translation sur `Hips` seulement ; clés toutes sur la grille 30 i/s.
- **Chemin réel du jeu** (`test_clips_game.mjs`) : TOUT OK.
  - Vendored three r170 et GLTFLoader du dépôt, recette `applyDarkDioramaRecipe`, cache `{ scene, clips: g.animations }`.
  - Puis `SkeletonUtils.clone`, `walk_cycle` + `swing` mêlés, et fondu 120 ms vers `death_fall_1` : la tête finit à y = 0,11 m.
- **Les pièces suivent** : 19 pièces liées aux corps M et F, comparées à la même pièce animée seule sur son propre squelette, sur 8 clips (marche, attaque, mort, assis, peur, à plat ventre, sort, porter).
  - Pièces testées : `hm_apron`, `hm_beard_full`, `hm_cloak`, `hm_cloak_fur`, `hm_gambeson_f`, `hm_gloves`, `hm_greaves`, `hm_hair_long`, `hm_hood`, `hm_horned`, `hm_kettle`, `hm_mail`, `hm_mail_f`, `hm_pauldrons_plate`, `hm_rags`, `hm_robe`, `hm_robe_f`, `hm_tabard`, `hm_tunic`.
  - Ce sont les pièces après les corrections de l'étape (a).
  - Écart maximal 8.6e-06 m, y compris les deux capes (os `Cape` greffé sous `Chest`).
- **Planches** : `captures/clips_poses.png` (M, 4 poses clés par clip) et `captures/clips_poses_f.png` (F) ; version légère `clips_poses_web.jpg`.
- **Aperçus animés** : `captures/clips/clip_{walk,attack_sword,death_fall_1,cast_spell,sit_tavern,flee_cower}.gif` et `.mp4`.
  - 4 tenues habillées : garde, éclaireuse avec cape, prêtre en robe avec bâton, seigneur de guerre avec cape de fourrure.
  - Rendu Cycles à 15 i/s (7,5 i/s pour `sit_tavern`).
- **Carte des clips et des alias** : `www/assets/human_clips.json` (couche, durée, images, boucle, tenue, alias).
- **Rapport machine** : `verif_clips.json`.

### Pourquoi dans les glb des corps plutôt qu'un fichier séparé

- Le chargeur du jeu (`asset_manifest.js:67`, `loadGlb`) met déjà en cache `clips: g.animations` pour chaque glb chargé.
  - Les clips embarqués arrivent donc sans aucun code de chargement nouveau.
  - Le commentaire `asset_manifest.js:52` prévoit déjà « AnimationMixer branché par anim3d ».
- Un fichier séparé demanderait une entrée de manifeste et un chargement de plus, puis un appariement des pistes par nom d'os.
- Les deux corps partagent le squelette et la pose de repos, donc les clips sont identiques (F est mis à l'échelle par son nœud racine).
  - Les deux glb portent la même copie.
- Coût : environ 190 Ko par corps, chargé une fois et partagé par tous les PNJ via le cache.
- Les LOD1 réutilisent les clips du LOD0 par nom d'os (voir le jalon LOD1).

### Comment le code doit les lire (pour Claude)

- `anim3d` : instance par `SkeletonUtils.clone(cache.scene)`, puis `new THREE.AnimationMixer(instance)` et `mixer.clipAction(THREE.AnimationClip.findByName(cache.clips, nom))`.
  - `SkeletonUtils.js` n'est pas encore dans `www/vendor` : à vendoriser depuis three r170 (`examples/jsm/utils/SkeletonUtils.js`).
  - `getAssetSync` fait aujourd'hui `src.clone(true)`, qui ne reconstruit pas les squelettes : pour les humains riggés, utiliser `SkeletonUtils.clone`.
- **Couches**, comme `anim_blend.js` :
  - `upper` anime seulement Chest, Neck, Head, bras et mains ;
  - `lower` anime Hips (rotation + hauteur), Spine et jambes ;
  - `full` anime les 17 os.
  - Une action `lower` et une action `upper` jouées ensemble se combinent donc sans masque.
- **Fondu** : 120 ms (`BLEND_S`) par `crossFadeTo`.
- **Morts et postures tenues** (`hold`) : `LoopOnce` + `clampWhenFinished = true`.
- **Sur place** :
  - aucune avance horizontale ;
  - le bassin ne bouge que verticalement, plus un léger recul quand les pieds restent plantés (accroupi, ramasser : au plus 0,14 m) ;
  - aucun déplacement cumulé sur les boucles.
  - Le sol est garanti à chaque image : point le plus bas du corps entre −0,004 et 0 m, aucun flottement en fin de clip.
- **`idle` et `walk` ne sont jamais surchargés** :
  - aucun clip ne s'appelle `idle` ni `walk` ;
  - la marche est livrée en `walk_cycle` (bas) + `swing` (haut, 1,0 s, synchronisé) ;
  - si le Chef veut brancher la marche squelettique, il suffit de faire pointer `ALIAS.walk` vers `['walk_cycle','swing']`.

### Alias et variantes demandés

| Demande | Clips livrés | Lecture conseillée |
|---|---|---|
| hit | `flinch_front`, `flinch_side`, `flinch_back` | comme `ALIAS.hit` du code (direction du coup) |
| die | `death_fall_1` (en arrière), `death_fall_2` (face contre terre), `death_fall_3` (sur le côté) | comme `ALIAS.die` |
| crouch | `crouch` (full, boucle 1,6 s) | nouveau |
| prone | `prone` (full, boucle 3,0 s) | même nom que le code |
| cast | `cast_spell` | comme `playAction` (`cast` → `cast_spell`) |
| sit | `sit_tavern` (banc, bassin à 0,5 m) ; variante `sit_ground` (par terre, genoux relevés) | nouveau alias |
| talk | `talk` (upper, boucle 2,0 s) | nouveau ; se combine avec `idle_breath` |
| attack | `attack_sword`, `attack_axe`, `attack_spear`, `attack_bow` | `attack_{u.weapon}` comme `playAction` |
| limp | `limp_injured` (+ `swing`) | comme `ALIAS.limp` |
| drink | `drink_potion` | comme la table d'équivalences du code |

### Table des clips (corps M ; F identique)

Pour lire la table :
- « boucle » donne l'écart entre la première et la dernière image (0 = boucle fermée exactement).
- « sol » est le point le plus bas du corps sur tout le clip, en mètres, par rapport au repos.
- « bassin » est le décalage horizontal maximal du bassin, en mètres.

| Groupe | Clip | Couche | Durée (s) | Images | Type | Boucle | Sol | Bassin | Test |
|---|---|---|---|---|---|---|---|---|---|
| Combat | `attack_sword` | upper | 0.600 | 19 | une fois | — | +0.000 | 0.000 | OK |
| Combat | `attack_axe` | upper | 0.733 | 23 | une fois | — | +0.000 | 0.000 | OK |
| Combat | `attack_spear` | upper | 0.600 | 19 | une fois | — | +0.000 | 0.000 | OK |
| Combat | `attack_bow` | upper | 1.000 | 31 | une fois | — | +0.000 | 0.000 | OK |
| Combat | `cast_spell` | upper | 0.800 | 25 | une fois | — | +0.000 | 0.000 | OK |
| Combat | `guard` | upper | 1.200 | 37 | boucle | 0 | +0.000 | 0.000 | OK |
| Combat | `flinch_front` | full | 0.333 | 11 | une fois | — | +0.000 | 0.002 | OK |
| Combat | `flinch_side` | full | 0.333 | 11 | une fois | — | +0.000 | 0.001 | OK |
| Combat | `flinch_back` | full | 0.333 | 11 | une fois | — | +0.000 | 0.017 | OK |
| Combat | `death_fall_1` | full | 1.000 | 31 | tenue (dernière pose) | — | -0.002 | 0.024 | OK |
| Combat | `death_fall_2` | full | 1.000 | 31 | tenue (dernière pose) | — | -0.002 | 0.032 | OK |
| Combat | `death_fall_3` | full | 1.100 | 34 | tenue (dernière pose) | — | -0.004 | 0.002 | OK |
| Déplacements et postures | `walk_cycle` | lower | 1.000 | 31 | boucle | 0 | -0.003 | 0.000 | OK |
| Déplacements et postures | `swing` | upper | 1.000 | 31 | boucle | 0 | +0.000 | 0.000 | OK |
| Déplacements et postures | `limp_injured` | lower | 1.200 | 37 | boucle | 0 | -0.002 | 0.000 | OK |
| Déplacements et postures | `prone` | full | 3.000 | 91 | boucle | 0 | +0.000 | 0.000 | OK |
| Déplacements et postures | `sleep_curled` | full | 4.000 | 121 | boucle | 0 | +0.000 | 0.000 | OK |
| Déplacements et postures | `flee_cower` | full | 0.800 | 25 | boucle | 0 | +0.000 | 0.068 | OK |
| Déplacements et postures | `idle_breath` | lower | 3.200 | 97 | boucle | 0 | +0.000 | 0.000 | OK |
| Vie quotidienne | `hold_lantern` | upper | 1.200 | 37 | boucle | 0 | +0.000 | 0.000 | OK |
| Vie quotidienne | `drink_potion` | upper | 1.400 | 43 | une fois | — | +0.000 | 0.000 | OK |
| Vie quotidienne | `interact_door` | upper | 0.900 | 28 | une fois | — | +0.000 | 0.000 | OK |
| Vie quotidienne | `loot_chest` | full | 1.600 | 49 | une fois | — | -0.001 | 0.137 | OK |
| Vie quotidienne | `forge_hammer` | upper | 1.000 | 31 | boucle | 0 | +0.000 | 0.000 | OK |
| Vie quotidienne | `sit_tavern` | full | 3.000 | 91 | boucle | 0 | +0.000 | 0.020 | OK |
| Vie quotidienne | `heal_ally` | full | 1.800 | 55 | une fois | — | +0.000 | 0.018 | OK |
| Vie quotidienne | `carry_wounded` | upper | 1.000 | 31 | boucle | 0 | +0.000 | 0.000 | OK |
| Vie quotidienne | `work_homemaker` | upper | 1.600 | 49 | boucle | 0 | +0.000 | 0.000 | OK |
| Ajouts (alias et variantes) | `crouch` | full | 1.600 | 49 | boucle | 0 | +0.000 | 0.107 | OK |
| Ajouts (alias et variantes) | `talk` | upper | 2.000 | 61 | boucle | 0 | +0.000 | 0.000 | OK |
| Ajouts (alias et variantes) | `sit_ground` | full | 3.000 | 91 | boucle | 0 | +0.000 | 0.000 | OK |

- Total : 31 clips, 1331 images, 43.33 s par corps.
- Toutes les boucles sont exactement fermées : la dernière image recopie la première, et l'interpolation est faite sur la grille 30 i/s.

### Méthode

- **Création** : `scripts/anim_clips_b4.py`, exécuté dans Blender 4.2.5 sur `raw/human_base_{m,f}.blend` de A3.
  - Poses clés décrites en degrés anatomiques (flexion, abduction, inclinaison, torsion), converties en quaternions locaux.
  - Pied à plat automatique, bassin recalé au sol à chaque clé puis à chaque image si nécessaire.
  - Export glTF « ACTIONS », échantillonné à 30 i/s.
- **Post-traitement** : `scripts/anim/postanim.mjs` (glTF-Transform 4.5).
  - Garde par clip les seules pistes de sa couche (et la translation de `Hips`).
  - Resample sans perte (tolérance 1e-5), fermeture exacte des boucles, puis dedup et prune (feuilles conservées, donc les sockets restent).
- **Valeurs du code** : les intentions des clips procéduraux de `anim_clips.json` sont reprises.
  - Exemple : `hold_lantern` lève le bras **gauche** comme `alx` du code.
- **Commandes** :
  - `scripts/anim/build.sh` ;
  - `node scripts/test_clips.mjs <corps> <pièces> scripts/anim/clips_meta.json [json]` ;
  - `node scripts/test_clips_game.mjs <www du dépôt> <models>`.
- **Rendus** : `scripts/anim/render_clips.py` (planche) et `scripts/anim/render_anim.py` + `run_gifs.sh` (GIF et MP4).

### Écarts et points à trancher

1. **`walk` est livré sous le nom `walk_cycle`** (+ `swing`), pour respecter « ne jamais surcharger idle ni walk ».
   - Aucun clip `idle` non plus ; `idle_breath` existe sous ce nom.
   - À la clôture, les alias `idle` et `walk` ont été retirés de `human_clips.json`. Audit complet : « Clôture du Bloc 4 », point 1.
2. **Durées alignées sur la grille 30 i/s** :
   - `attack_axe` dure 0,733 s au lieu de 0,75 ;
   - les trois `flinch_*` durent 0,333 s au lieu de 0,35.
3. **Les morts sont des « tenues »**, comme `hold` dans le code : jouer en `LoopOnce` + `clampWhenFinished`.
4. **`hold_lantern` utilise le bras gauche**, comme le code (`alx`), donc la lanterne va dans `Socket_HandL`.
   - **Résolu à la clôture** : `Socket_Lantern` est passé sur la hanche **gauche** (+0,215) sur les 4 corps, comme le code (voir « Clôture du Bloc 4 », point 2).
5. **`SkeletonUtils.js` n'est pas vendorisé** dans le dépôt (note pour Claude, confirmée).
   - `getAssetSync` clone par `clone(true)`, qui ne suffit pas pour des maillages skinnés (voir « Comment le code doit les lire »).
6. **La cape ne fait que suivre `Chest`** dans les clips : son balancement est piloté par l'os `Cape` en code.
   - Assis, la cape raide traverse un peu l'assise ; à corriger par l'os `Cape` en code (pas de piste `Cape` dans les clips). Note pour Claude, confirmée.
7. **Robe en position assise** : avec la pondération B, l'ourlet se séparait en deux tubes. C'est corrigé par la correction 10 de l'étape (a) (ourlet 50/50), et les aperçus ont été re-rendus avec les pièces corrigées.

## Jalon B — pièces modulaires sur les corps A3 (9 décembre 2026, heure de Paris)

49 pièces `hm_*.glb` dans `www/models/`, à côté de `human_base_m/f.glb`. Création originale générée par script, CC0, sans texture, sans Draco.

### Résumé
- **49 fichiers, 22 760 tris au total, 1 908 Ko.** Chaque pièce est entre 160 et 880 tris (budget 150–900 respecté), un seul matériau.
- **Contrôles** (`scripts/test_pieces.mjs`, détail dans `verif_pieces.json`) : **TOUT OK sur 49**.
  - gltf-validator : 0 erreur partout. Les 42 pièces skinnées ont 1 avertissement `NODE_SKINNED_MESH_NON_ROOT`, sans conséquence (comme les corps).
  - Pièces skinnées : 17 os aux noms et dans l'ordre du corps (+ `Cape` sur les deux capes), les 8 morphs dans l'ordre du corps, `_REGION` et COLOR_0 présents.
  - **Test de reliaison three r170** sur les corps homme et femme, pose de test et morphs Fat 0,6, Old 0,5, Tall 1, Stocky 0,3 : écart ≤ 6,7e−7 m avec la pièce posée sur son propre squelette (femme : à l'échelle 0,944 près).
  - Os `Cape` greffé sur `Chest` de l'hôte puis tourné de 0,5 rad : le bas de la cape bouge d'environ 2 m, le haut (au-dessus de 1,47 m) ne bouge pas.
  - Outils : rigides, sans morph, origine (= prise) dans le volume de l'outil.
  - Cohérence des noms avec les regex du jeu (`asset_manifest.js`, l. 40-49) : un matériau métal ⇔ un nom reconnu métal ; rugosité ≥ 0,6 hors métal.
- **Captures** :
  - `captures/pieces/hm_*.png` : une par pièce, vue en 3/4 de face et de dos sur l'homme puis sur la femme. Les coiffes, cheveux et barbes sont cadrés serré.
  - `captures/planche_pieces.png` : les 49, avec leur nom.
  - `captures/tenues.png` : 14 tenues de rôles de `npc_look.js` (guard, scout, scholar, priest, smith, farmer, hunter, merchant, beggar, bandit, cultist, warlord, wanderer, raider_bow ; 8 hommes, 6 femmes), avec les teintes des palettes du code.
    - En haut : la vue de jeu (PerspectiveCamera 30°, 25 m, plongée 50°).
    - Au milieu : la même image recadrée.
    - En bas : un gros plan qui alterne face et dos.

### Tableau des pièces
| Fichier (`www/models/`) | Catégorie | Tris | Ko | Nœud mesh (nom lu par le code) | Matériau | Code : métal / sway | `_REGION` | Os | Note |
|---|---|---:|---:|---|---|---|---|---|---|
| `hm_hood.glb` | Coiffes | 668 | 54,2 | `hm_hood_cloth` | métal 0,00 / rug, 0,82 | non / sway | 8 | 17 | cache les cheveux (code) |
| `hm_cowl.glb` | Coiffes | 668 | 54,3 | `hm_cowl_cloth` | métal 0,00 / rug, 0,82 | non / sway | 8 | 17 | cache les cheveux (code) |
| `hm_kettle.glb` | Coiffes | 584 | 46,4 | `hm_kettle_iron` | métal 0,80 / rug, 0,45 | métal / non | 6 | 17 | cache les cheveux (code) |
| `hm_nasal.glb` | Coiffes | 440 | 36 | `hm_nasal_iron` | métal 0,80 / rug, 0,45 | métal / non | 6 | 17 | cache les cheveux (code) |
| `hm_horned.glb` | Coiffes | 584 | 44,9 | `hm_horned_iron` | métal 0,80 / rug, 0,45 | métal / non | 6,10 | 17 | cache les cheveux (code) |
| `hm_skullcap.glb` | Coiffes | 256 | 23,7 | `hm_skullcap_leather` | métal 0,00 / rug, 0,82 | non / non | 3 | 17 | cache les cheveux (code) |
| `hm_fur.glb` | Coiffes | 448 | 34,9 | `hm_fur` | métal 0,00 / rug, 0,82 | non / non | 10 | 17 | cache les cheveux (code) |
| `hm_cap.glb` | Coiffes | 348 | 29,4 | `hm_cap_cloth` | métal 0,00 / rug, 0,82 | non / sway | 5 | 17 |  |
| `hm_straw.glb` | Coiffes | 512 | 39 | `hm_straw` | métal 0,00 / rug, 0,82 | non / non | 3,10 | 17 |  |
| `hm_circlet.glb` | Coiffes | 200 | 21,7 | `hm_circlet_metal` | métal 0,80 / rug, 0,45 | métal / non | 9,10 | 17 |  |
| `hm_bandana.glb` | Coiffes | 280 | 27 | `hm_bandana_cloth` | métal 0,00 / rug, 0,82 | non / sway | 8 | 17 |  |
| `hm_hair_short.glb` | Cheveux | 320 | 27,6 | `hm_hair_short` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_hair_long.glb` | Cheveux | 532 | 44,1 | `hm_hair_long` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_hair_pony.glb` | Cheveux | 416 | 34,9 | `hm_hair_pony` | métal 0,00 / rug, 0,82 | non / non | 3,4 | 17 |  |
| `hm_hair_bun.glb` | Cheveux | 384 | 31,6 | `hm_hair_bun` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_hair_topknot.glb` | Cheveux | 274 | 25,2 | `hm_hair_topknot` | métal 0,00 / rug, 0,82 | non / non | 3,4 | 17 |  |
| `hm_hair_wild.glb` | Cheveux | 360 | 30,1 | `hm_hair_wild` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_beard_full.glb` | Barbes | 444 | 37,3 | `hm_beard_full` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_beard_short.glb` | Barbes | 444 | 37,3 | `hm_beard_short` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_beard_mustache.glb` | Barbes | 160 | 18,7 | `hm_beard_mustache` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_beard_goatee.glb` | Barbes | 252 | 24,9 | `hm_beard_goatee` | métal 0,00 / rug, 0,82 | non / non | 4 | 17 |  |
| `hm_tunic.glb` | Surcouches | 872 | 74,1 | `hm_tunic_cloth` | métal 0,00 / rug, 0,82 | non / sway | 3,5 | 17 |  |
| `hm_vest.glb` | Surcouches | 432 | 43 | `hm_vest_cloth` | métal 0,00 / rug, 0,82 | non / sway | 5,10 | 17 |  |
| `hm_tabard.glb` | Surcouches | 508 | 46,1 | `hm_tabard_cloth` | métal 0,00 / rug, 0,82 | non / sway | 3,5,9 | 17 |  |
| `hm_apron.glb` | Surcouches | 408 | 39,2 | `hm_apron` | métal 0,00 / rug, 0,82 | non / non | 3 | 17 |  |
| `hm_robe.glb` | Surcouches | 880 | 73,9 | `hm_robe_cloth` | métal 0,00 / rug, 0,82 | non / sway | 5,9 | 17 |  |
| `hm_rags.glb` | Surcouches | 648 | 57,3 | `hm_rags_cloth` | métal 0,00 / rug, 0,82 | non / sway | 5,10 | 17 |  |
| `hm_gambeson.glb` | Armures | 760 | 66,3 | `hm_gambeson` | métal 0,00 / rug, 0,82 | non / non | 10 | 17 |  |
| `hm_mail.glb` | Armures | 752 | 65,2 | `hm_mail_mail` | métal 0,80 / rug, 0,45 | métal / non | 6 | 17 |  |
| `hm_pauldrons_leather.glb` | Armures | 680 | 62 | `hm_pauldrons_leather` | métal 0,00 / rug, 0,82 | non / non | 3 | 17 |  |
| `hm_plate.glb` | Armures | 840 | 74,4 | `hm_plate_plate` | métal 0,80 / rug, 0,45 | métal / non | 6 | 17 |  |
| `hm_pauldrons_plate.glb` | Armures | 776 | 71,5 | `hm_pauldrons_plate_plate` | métal 0,80 / rug, 0,45 | métal / non | 6 | 17 |  |
| `hm_greaves.glb` | Armures | 664 | 56,2 | `hm_greaves_iron` | métal 0,80 / rug, 0,45 | métal / non | 6 | 17 |  |
| `hm_gloves.glb` | Armures | 512 | 44,7 | `hm_gloves_leather` | métal 0,00 / rug, 0,82 | non / non | 3 | 17 |  |
| `hm_cloak.glb` | Capes | 560 | 49 | `hm_cloak_cape` | métal 0,00 / rug, 0,82 | non / sway | 3,7,9 | 17 + Cape |  |
| `hm_cloak_fur.glb` | Capes | 668 | 58,5 | `hm_cloak_fur_cape` | métal 0,00 / rug, 0,82 | non / sway | 3,7,9,10 | 17 + Cape |  |
| `hm_quiver.glb` | Dos | 328 | 36,6 | `hm_quiver_leather` | métal 0,00 / rug, 0,82 | non / non | 3,10 | 17 |  |
| `hm_pack.glb` | Dos | 296 | 32,6 | `hm_pack` | métal 0,00 / rug, 0,82 | non / non | 3,10 | 17 |  |
| `hm_bigpack.glb` | Dos | 708 | 65,2 | `hm_bigpack` | métal 0,00 / rug, 0,82 | non / non | 3,10 | 17 |  |
| `hm_basket.glb` | Dos | 544 | 51 | `hm_basket` | métal 0,00 / rug, 0,82 | non / non | 3,10 | 17 |  |
| `hm_satchel.glb` | Dos | 200 | 24 | `hm_satchel_leather` | métal 0,00 / rug, 0,82 | non / non | 3 | 17 |  |
| `hm_bedroll.glb` | Dos | 364 | 37 | `hm_bedroll` | métal 0,00 / rug, 0,82 | non / non | 3,10 | 17 |  |
| `hm_tool_staff.glb` | Outils | 282 | 8,8 | `hm_tool_staff` | métal 0,00 / rug, 0,82 | non / non | 3,10 | rigide |  |
| `hm_tool_hammer.glb` | Outils | 248 | 7,9 | `hm_tool_hammer_iron` | métal 0,80 / rug, 0,45 | métal / non | 3,6,10 | rigide |  |
| `hm_tool_hoe.glb` | Outils | 196 | 6,5 | `hm_tool_hoe` | métal 0,00 / rug, 0,82 | non / non | 3,6,10 | rigide |  |
| `hm_tool_lantern.glb` | Outils | 408 | 12,3 | `hm_tool_lantern_iron` | métal 0,80 / rug, 0,45 | métal / non | 6,10 | rigide |  |
| `hm_tool_dagger.glb` | Outils | 168 | 5,9 | `hm_tool_dagger_blade` | métal 0,80 / rug, 0,45 | métal / non | 3,6 | rigide |  |
| `hm_tool_mace.glb` | Outils | 304 | 9,7 | `hm_tool_mace_iron` | métal 0,80 / rug, 0,45 | métal / non | 3,6,10 | rigide |  |
| `hm_tool_stick.glb` | Outils | 180 | 6,1 | `hm_tool_stick` | métal 0,00 / rug, 0,82 | non / non | 3,10 | rigide |  |

### Comment c'est fait (`scripts/pieces_lib.py`, `scripts/pieces.py`)
- **Projection sur le corps.**
  - Chaque vêtement est une surface paramétrée (cylindre autour du torse, éventail sur les épaules, sphère autour de la tête, tube le long d'un membre) projetée sur la surface la plus extérieure du corps, plus une marge, puis épaissie en coque fermée.
  - La projection se fait sur l'**enveloppe max(homme, femme)** dans le repère commun du rig : les pièces sont modelées sur l'homme et suffisamment amples pour la poitrine et les hanches de la femme.
  - Une passe anti-traversée contrôle 15 points par cellule et repousse le tissu si le corps dépasse.
- **Poids et morphs.** Ils sont transférés depuis les sommets du corps homme les plus proches, en ne retenant que les os autorisés pour chaque partie : une manche ne prend jamais de poids du torse, un casque prend Head. Les 8 morphs suivent donc le corps (Fat gonfle le gilet, Old voûte la cape, Tall allonge la robe).
- **Poids imposés à la main** pour quelques parties :
  - jupes de tunique et de robe : Hips plus au plus 45 % de la cuisse du côté du sommet ;
  - tabard et tablier : Hips sous la taille ;
  - capes : Chest au-dessus de 1,40 m, puis fondu vers `Cape` jusqu'à 0,9 m ;
  - spalières : 65 % UpperArm et 35 % Chest ;
  - cheveux longs : de Head vers Neck et Chest.
- **AO de sommets.** Cuite par Cycles avec le corps comme occultant : sous les capuches, sous les bords, entre les couches.
- **Usure (Kenshi / Gothic).** Bruit de teinte, ourlets effrangés (capes, robe, haillons, manches), pièces rapiécées et brûlures sur le tablier, rivets, sangles et boucles, rouille sur la maille, les plaques et le chapeau de fer, matelassage du gambison, mèches de fourrure, tressage de la hotte.
- **Sexe.** Les deux corps partagent le même squelette et la même pose de repos. Une pièce s'utilise donc telle quelle sur la femme, sous le nœud racine du corps à l'échelle 0,944.

### `_REGION` étendu pour les pièces (à brancher dans le code)
- Le corps garde ses valeurs 0–4. Les pièces utilisent 0–10, et COLOR_0 est multiplié par la teinte :

| Valeur | Teinte | Champ de `look` |
|---|---|---|
| 0 | peau | `skin` |
| 1 | chemise | `shirt` |
| 2 | pantalon | `pants` |
| 3 | cuir | `belt` ou `boots` |
| 4 | cheveux et barbe | `hair.color` |
| 5 | surcouche | `overCol` |
| 6 | métal | `metal` |
| 7 | cape | `cloak` |
| 8 | coiffe en tissu | `headCol` |
| 9 | garniture | `trim`, ou or `0x9a7a3a` si 0 |
| 10 | naturel | teinte blanche ; COLOR_0 porte déjà la couleur (bois, paille, fourrure, os, toile, osier, flèches, verre de lanterne, gemme), saturation 0,5–0,65 |

- La tunique, la robe et les haillons ont la teinte `overCol`.
- Le gambison et la fourrure sont en couleur naturelle, comme dans `gfx_human.js` (`0x6a5438` matelassé, `0x4a3a2c` fourrure).

### Coiffes et cheveux
- **Le code masque déjà les cheveux** sous `hood|cowl|kettle|nasal|horned|skullcap|fur` (`gfx_human.js:94`). Ces 7 coiffes sont donc modelées sans laisser de place aux cheveux.
- **`cap`, `straw`, `circlet` et `bandana` laissent les cheveux.** Elles sont assez amples pour couvrir les 6 coiffures, vérifié en rendu :
  - `wild` sous `cap` : couvert ;
  - `long` et `pony` dépassent dans le dos, ce qui est voulu ;
  - `bun` dépasse au-dessus du serre-tête.
  - **Une exception** : le nœud de `topknot` dépasse un peu de `cap` et de `bandana`. Je propose que le code remplace topknot par `short` sous ces deux coiffes (point Chef 6).
- **Les barbes restent visibles avec toutes les coiffes.** La capuche et le capuchon ont une ouverture de visage.

### Intégration (pour Claude)
- **Liaison.** Lier chaque pièce par nom d'os, avec ses propres `boneInverses`. Cela marche sur l'homme et sur la femme :
  `piece.bind(new THREE.Skeleton(piece.skeleton.bones.map(b => host.getObjectByName(b.name)), piece.skeleton.boneInverses), new THREE.Matrix4())`
  - Ajouter le SkinnedMesh sous le nœud racine du corps cloné.
  - Lier directement au squelette du corps (`body.skeleton`) ne marche que sur l'homme : les matrices inverses de la femme contiennent son échelle 0,944.
- **Capes.** Avant la liaison, créer un `Bone` `Cape` sous `Chest` de l'hôte, en copiant la position et la rotation locales du `Cape` de la pièce.
  - Dans le fichier, l'os `Cape` est rangé après `Hand_R` (enfants de `Chest`), d'où la liaison par nom.
  - Son ressort (rotation X) se règle dans le code.
- **Outils.** Mettre l'objet racine du fichier en enfant de `Socket_HandR`, à l'identité. L'origine est la prise (paume).
  - Les orientations suivent celles du code : bâton, houe et canne à la verticale ; marteau, masse, dague et lanterne pendants.
  - Le décalage du code `(0, 0,045, −0,09)` n'est pas nécessaire : les sockets A sont déjà dans la paume.
- **Morphs.** Mettre la même influence sur le corps et sur toutes les pièces. Le décalage morph / os déjà noté pour Old, Tall et Shoulders (note pour Claude ci-dessous) touche les pièces de la même manière.

### Écarts et décisions pour le Chef
1. **Les noms `cloth` et `cape` déclenchent la regex sway du jeu** (`/leaf|leaves|banner|cloth|cape/`), comme demandé, pour 11 pièces : tunic, vest, tabard, robe, rags, hood, cowl, cap, bandana, cloak, cloak_fur.
   - Or `V_SWAY` (`gfx_materials.js:40`) pousse les sommets en XZ proportionnellement à `position.y + 0,5`, comme pour un arbre. Sur un vêtement skinné, le haut du corps balancerait plus que l'ourlet, jusqu'à environ 0,36 m × vent à hauteur d'épaule.
   - Je recommande d'exclure `hm_*` du sway, ou d'ajouter un sway propre aux capes piloté par l'os `Cape`. **Décision Chef.**
2. **Un seul matériau par fichier**, donc le métal s'applique à toute la pièce :
   - cornes métallisées sur `horned` ;
   - manches en bois métallisés sur `tool_hammer`, `tool_mace` et `tool_lantern` ;
   - sangle métallisée sur `pauldrons_plate` et jugulaire sur `kettle` ;
   - à l'inverse, `tool_hoe` est non métal avec une lame grise.
   Les couleurs restent juste. L'alternative serait 2 matériaux par fichier. **Décision Chef.**
3. **`hm_gloves` est une pièce en plus**, absente de la liste du brief : elle sert `look.gloves`, mis par le code dès armure ≥ 2 ou pour le hunter.
4. **Les armes `wpn_*` ne sont pas dans ce jalon** (Bloc 2, rigides, accrochées ailleurs que `Socket_HandR` dans le code). Elles n'apparaissent donc pas dans `tenues.png`. `paint` et `scar` sont des teintes de peau, pas des pièces. Le coif de maille que le code ajoute avec armure 2 + casque n'est pas modélisé à part.
5. **Ampleur côté femme.** Comme on projette sur l'enveloppe des deux corps, le gambison, la maille et la robe sont un peu « boîte » sur la femme. Les manches ont environ 2,4 cm de jeu sur elle (épaules plus étroites dans le mesh, même os).
6. **topknot sous `cap` / `bandana`** : voir plus haut. Proposition : afficher `short` à la place.
7. **Budget par PNJ.** Corps 3 220 tris + pièces : guard environ 6 400, hunter environ 6 800, warlord environ 8 200 (le plus lourd). À arbitrer pour l'iPhone, par exemple sans gants ni jambières au-delà d'une certaine distance.
8. **Pas de quantification**, comme les corps A3, qui sont en float (l'ancienne mention KHR_mesh_quantization de la section A1 est périmée).
   - Avec gltf-transform quantize, on ne gagne qu'environ 15 % : 1,7 Mo au lieu de 2,0 Mo.
   - Surtout, la quantification met une échelle et un décalage sur le nœud du mesh, ce qui casse la liaison directe sur le squelette du corps.
9. **Collisions sans simulation.** Les jupes de robe et de tunique sont pondérées vers les cuisses, mais une grande enjambée fera traverser les jambes. La cape suit Chest et `Cape`, pas les bras : un bras levé loin passera au travers.
10. **Teinte des plaies** : laissée au code, rien dans les pièces.

### Scripts
- `scripts/pieces_lib.py` : projection, transfert des poids et des morphs, AO, export.
- `scripts/pieces.py` : les 49 pièces. `blender -b --factory-startup -P pieces.py -- <dossier> [noms]`
- `scripts/test_pieces.mjs` : gltf-validator, three r170 et test de reliaison. `node test_pieces.mjs <pièces> <corps> [json]`
- `scripts/render_b5.py` : captures, avec `_REGION` 0–10, matériau métal par nom et outils accrochés aux sockets.
- `scripts/pieces/` : spécifications et montages des captures (`capspecs.py`, `runcaps.sh`, `tenues.py`, `compose.py`, `compose_tenues.py`, `specs_tenues_*.json`).

## Jalon A3 — deuxième passe sur les corps de base (9 décembre 2026, heure de Paris)

Les fichiers A3 remplacent ceux de A2. Tous les contrôles de A sont conservés. Les versions A1 et A2 restent dans `3d_src/bloc4/a1/` et `a2/`, hors livraison.

| Fichier | Tris visibles | Tris total (+ moignons et prothèses cachés) | Ko | Hauteur | gltf-validator |
|---|---:|---:|---:|---:|---|
| `www/models/human_base_m.glb` | 3 220 | 3 620 | 283,9 | 1,799 m | 0 erreur, 14 avertissements `NODE_SKINNED_MESH_NON_ROOT` |
| `www/models/human_base_f.glb` | 3 220 | 3 620 | 284,2 | 1,699 m | 0 erreur, 14 avertissements (idem) |

- Les tris visibles sont dans la fourchette 3 000 – 3 500 et le total reste sous 4 000.
- Répartition par sous-mesh : Torso 752, Head 468, chaque bras 524, chaque jambe 476 ; moignons 4 × 60, prothèses 4 × 40.
- `scripts/test_b4.mjs` donne **TOUT OK** : 17 os, 5 sockets, 8 morphs, `_region`, `SkeletonUtils.clone`, échelle 0 sur 4 membres et la tête, coques fermées, liaison au squelette (écart ≤ 2,3e−16).

### Changements A2 → A3
- **Bras et jambes.**
  - 10 segments au lieu de 8, section ovale (plus profonde d'avant en arrière que large).
  - Bras : biceps devant, triceps derrière, olécrane (pointe du coude) saillante.
  - Avant-bras plus large au coude qu'au poignet, aplati au poignet ; revers de manche.
  - Cuisse : quadriceps, ischio-jambiers, rotule.
  - Mollet galbé (plus marqué côté intérieur) et **tibia plat** devant.
- **Mains plus fines.** La paume est orientée vers la cuisse, sa largeur d'avant en arrière. Trois doigts sont joints, **l'index est séparé** et le pouce aussi.
- **Épaules sans rotule de poupée.**
  - Le deltoïde fait désormais partie du torse (os Chest) et se prolonge en continu jusqu'au trapèze. Le haut du bras est rentré sous ce deltoïde.
  - Le pli de l'aisselle vient d'un rétrécissement du torse sous le deltoïde, plus une AO plus sombre.
  - Les moignons d'épaule et le godet de prothèse ont été descendus pour rester cachés (voir `vue_dessus.png`).
- **Torse.**
  - Coque à 16 segments, avec un sommet au milieu devant et au milieu derrière.
  - Pectoraux plus volumineux (+75 %), omoplates plus marquées (+70 %).
  - **Sillon de la colonne visible de dos**, de la taille à la nuque, avec une ombre.
- **Tête**, pensée d'abord pour la lecture de dessus :
  - sommet aplati, crâne plus carré, donc moins ovoïde ;
  - arcade sourcilière forte ;
  - nez plus grand (30 × 46 × 58 mm) ;
  - oreilles plus petites et plaquées contre la tête ;
  - crâne en 16 × 12 segments.

### Note pour Claude : décalage entre morphs et os
- **Le problème.** Les morphs `Old`, `Tall` et `Shoulders` déplacent le mesh, mais pas les os. Pour Old à 1, l'épaule visible est environ 6 cm en avant de l'articulation `UpperArm_*`. Pour Tall, le mesh au-dessus des chevilles est allongé de 6 %. Pour Shoulders, les bras sont écartés de 6 cm.
- **Ce qui est accepté.** Ce décalage est jugé acceptable jusqu'à 1.
- **Pour le corriger**, Claude peut décaler les os d'épaule au chargement, en proportion des poids. Pour chaque côté S (L/R, signe s = +1 / −1) :
  - `UpperArm_S.position` += `(s × 0,06 × wShoulders, 0,06 × wTall, 0)` ;
  - pour Old, `UpperArm_S.position` += `(0, −0,02 × wOld, 0,06 × wOld)` (repère local du parent, Y haut / +Z avant). Ne pas tourner `Chest` : la voûte est déjà dans le mesh, elle serait appliquée deux fois.
  - Ces valeurs sont à vérifier sur les axes locaux exportés.
- **Sockets.** Ils ne suivent pas les morphs : `Socket_Head` (+6 cm avec Tall, en avant avec Old) peut recevoir la même correction.

### Captures A3 (`captures/`)
Seuls mes fichiers ont été écrasés ; les autres fichiers de ce dossier (décor et végétation) n'ont pas été touchés.
- `human_base_m.png`, `human_base_f.png` : face, 3/4, profil, dos.
- `comparatif_A1_A2_A3.png`, sans texte. De gauche à droite, quatre groupes de trois, chacun dans l'ordre A1 | A2 | A3 :
  1. homme de face ;
  2. homme en 3/4 ;
  3. femme de face ;
  4. femme de profil.
- `vue_dessus.png` : plongée à 70°, homme et femme ; c'est la lecture prioritaire.
- `morphs_m.png`, `morphs_f.png`, `morphs_25m.png` : base, puis Thin, Stocky, Tall, Fat, Athletic, Belly, Shoulders, Old.
- `demembrement_m.png` et `regions.png`.
- `lisibilite_25m.png` : caméra du jeu de 30° à 25 m, avec un agrandissement × 3.

## Jalon A2 — passe esthétique des corps de base (historique, remplacé par A3)

Ce jalon remplace les fichiers du jalon A. Tout ce qui avait été validé est conservé : noms des fichiers, des os et des sockets, `Mesh_*` et moignons, `_REGION`, ainsi que le validateur et les tests three.

| Fichier | Tris (total / visible) | Ko | Hauteur | gltf-validator |
|---|---:|---:|---:|---|
| `www/models/human_base_m.glb` | 2 882 / 2 482 | 232,4 | 1,801 m | 0 erreur, 14 avertissements (`NODE_SKINNED_MESH_NON_ROOT`) |
| `www/models/human_base_f.glb` | 2 882 / 2 482 | 232,6 | 1,701 m | 0 erreur, 14 avertissements (idem) |

- Le total reste sous 3 000 tris. La colonne « visible » exclut les moignons et prothèses (4 × 60 + 4 × 40 tris).
- La version A1 est conservée dans `3d_src/bloc4/a1/`, hors livraison.
- `scripts/test_b4.mjs` donne **TOUT OK** sur les deux fichiers : 17 os, 5 sockets, 8 morphs, `_region`, clone, échelle 0 sur 4 membres et la tête, coques fermées, liaison au squelette (écart ≤ 2,3e−16).

### Anatomie
- **Épaules arrondies.** Le haut du bras forme un deltoïde bombé vers l'extérieur ; trapèzes en pente vers le cou, avec un morph `Shoulders` qui les relève.
- **Torse.** Cage thoracique évasée sous les pectoraux, taille marquée, pectoraux et sillon sternal (homme), omoplates et creux des reins dans le dos.
- **Bras.** Biceps, coude saillant à l'arrière, avant-bras galbé, revers de manche au poignet.
- **Mains.** Moufle en trois parties : paume, doigts repliés vers l'intérieur, pouce séparé en avant.
- **Cou.** Vrai cou, légèrement penché vers l'avant, avec un col de chemise plus sombre.
- **Tête moins ovoïde.**
  - Crâne plus carré, nuque marquée, arcade sourcilière en saillie, orbites creusées et pommettes.
  - Mâchoire large jusqu'à son angle, puis menton.
  - Nez en coin, plus grand, lisible de dessus.
- **Jambes.** Quadriceps, rotule, genou usé plus sombre, mollet, fessiers.
- **Bottes et ceinture.** Les bottes ont un revers, la ceinture une boucle, et une bourse pend à la hanche droite.

### Différences homme / femme
Elles sont dans le mesh, en plus de l'échelle 0,944 :
- bassin et cuisses plus larges, d'où une silhouette en poire ;
- taille plus fine, poitrine discrète intégrée à la coque de la chemise ;
- épaules plus étroites : bras rapprochés de 2,4 cm, deltoïdes à 78 % ;
- trapèzes plus bas, cou plus fin ;
- mâchoire et arcade adoucies, nez plus petit, mains plus fines.

**Pose de repos conservée identique pour H et F.** Je n'ai pas donné à la femme des positions d'os différentes, pour deux raisons :
- les pièces modélisées sur l'homme se lient alors telles quelles au corps féminin (`bind(host.skeleton, host.bindMatrix)`, testé) ;
- les clips du jalon C serviront aux deux corps sans reciblage.

Si l'on voulait des os différents, il faudrait que le code lie chaque pièce avec **ses propres** matrices de liaison :
- c'est-à-dire `new THREE.Skeleton(os_du_corps, piece.skeleton.boneInverses)` ;
- les pièces rigides par os suivraient alors la nouvelle articulation, mais pas les zones pondérées entre deux os ;
- les clips devraient rester de pure rotation.

La différence obtenue par le seul mesh (2,4 cm aux épaules) suffit à 25 m.

### Morphs (déplacements renforcés)
- **Stocky** : plus large et plus épais, trapèzes et cou forts, mâchoire large.
- **Athletic** : buste en V, taille fine, bras et cuisses plus gros, deltoïdes plus marqués.
- **Shoulders** : épaules plus larges, trapèzes hauts.
- **Old** : dos voûté de 19° à partir de la taille, poitrine creusée, ventre légèrement sorti, épaules tombantes, membres amaigris, tête projetée.
- **Fat**, **Thin**, **Belly** et **Tall** : déplacements nettement plus forts qu'en A1.
- **Limite des morphs** : les os ne bougent pas avec eux. Avec `Old`, les bras et les moignons d'épaule suivent la voûte par une translation. Une animation sur un corps `Old` pivote donc les bras environ 6 cm en arrière de l'épaule visible ; c'est acceptable jusqu'à 1.
- Captures : `morphs_m.png`, `morphs_f.png` (Old vu de profil) et `morphs_25m.png` (à 25 m, voir plus bas).

### Couleurs et usure
- **COLOR_0** reste en gris (même approche qu'en A), mais il est désormais :
  - **cuit en AO de sommets avec Cycles** (distance 0,22 m), moyenné par sommet pour ne pas découper les sommets à l'export, ce qui assombrit aisselles, entrejambe, cou, dessous de la mâchoire et ceinture ;
  - modulé par une usure de type Kenshi / Gothic : bruit par sommet, genoux et coudes plus sombres, coutures, laçage d'encolure, revers et col, semelle sombre, bout de botte plus clair.
- Les moignons et prothèses sont cuits membres masqués, pour qu'ils ne soient pas noircis par le membre qui les recouvre.
- **Teintes de démonstration Dark Diorama** dans les captures, saturation 0,55 à 0,70, tons terre et cuir usé :
  - peau (0,62 ; 0,42 ; 0,28) ;
  - haut garance éteint (0,40 ; 0,22 ; 0,14) ;
  - bas olive (0,25 ; 0,22 ; 0,10) ;
  - cuir (0,30 ; 0,19 ; 0,11) ;
  - cheveux (0,17 ; 0,11 ; 0,06).
- `lisibilite_25m.png` montre 4 palettes de cette famille.

### Captures A2 (`captures/`)
- `human_base_m.png`, `human_base_f.png` : face, 3/4, profil, dos.
- `comparatif_A1_A2.png` (remplacé par `comparatif_A1_A2_A3.png`).
- `morphs_m.png`, `morphs_f.png` : base puis Thin, Stocky, Tall, Fat, Athletic, Belly, Shoulders, Old.
- `demembrement_m.png` : os à l'échelle 0 (bras, avant-bras + cuisse, tête), puis la voie du code gore (moignon d'épaule, jambe de bois, bras prothétique).
- `regions.png` : `_REGION` en fausses couleurs.
- `lisibilite_25m.png` et `morphs_25m.png` : caméra du jeu (`PerspectiveCamera` de 30°, `render3d.js:50`) à 25 m en plongée de 50°. Image à l'échelle réelle à gauche, zone agrandie × 3 au pixel près à droite.

## Jalon A — corps de base (historique : chiffres et captures remplacés par A2)

### Code lu
- **Clone local** : `/workspace/enchantia_audit/enchantia`, mis à jour par `git fetch`.
- **Commit utilisé : `445e0f1`**, la tête actuelle de `origin/main`, fusionnée le 9 décembre 2026 à 15:21 (heure de Paris).
  - Le commit `e190074` demandé **ne contient ni `npc_look.js` ni `gfx_human.js`**.
  - Ces deux fichiers arrivent avec les PR #10 et #12, fusionnées après lui.
  - Le clone est en HEAD détachée sur `445e0f1`.
- **Fichiers lus** : `www/src/npc_look.js`, `gfx_human.js`, `anim3d.js`, `anim_blend.js`, `asset_manifest.js`, `data_world.js` (où `RIG_SPEC` est défini, l. 18-24) et `state.js`.
- **Ce que définit `RIG_SPEC`** : `sockets` et `morphTargets` (identiques au brief), `limbs` = ArmL/ArmR/LegL/LegR et `meshes(l)`.
  - Il ne définit **aucun nom d'os** ; le Chef avait raison.
  - Aucun fichier du dépôt ne contient UpperArm/Forearm/Thigh/human_male : seuls les noms du brief sont utilisés.

### Livrables
| Fichier | Tris | Ko | Hauteur |
|---|---:|---:|---:|
| `www/models/human_base_m.glb` | 2 496 | 194,8 | 1,801 m |
| `www/models/human_base_f.glb` | 2 496 | 194,9 | 1,701 m |

- **Budget** : 2 496 tris au total, sous le plafond iPhone de 2 500. Ce total inclut les moignons et prothèses, cachés en temps normal.
  - Moignons : 4 × 60 tris. Prothèses : 4 × 40 tris.
  - Corps visible sans démembrement : 2 096 tris.
- **Poids** : sans clips pour l'instant ; le poids avec clips sera donné au jalon C.
- **Compression** : aucune. Décision du Chef : pas de quantification (ni KHR_mesh_quantization ni Draco) ; corps, pièces, LOD1 et clips restent en float. Une ancienne version de cette ligne annonçait KHR_mesh_quantization : c'est périmé.
- **Repère** : Y haut, +Z avant, 1 u = 1 m, pivot aux pieds. Gauche du personnage = +X, comme dans `gfx_human.js`.
- **Matériau** : un seul par fichier, `human_body`, MeshStandard, rugosité 0,82, métal 0, couleur blanche, sans texture. COLOR_0 est en niveaux de gris.
- **Captures** dans `captures/` :
  - `human_base_m.png` et `human_base_f.png` : face, 3/4, profil, dos ;
  - `morphs_m.png` et `morphs_f.png` : base puis les 8 morphs à 1 ;
  - `demembrement_m.png` : os à l'échelle 0 (bras, avant-bras + cuisse, tête), puis la voie du code gore (moignon d'épaule, jambe de bois, bras prothétique) ;
  - `regions.png` : `_REGION` en fausses couleurs ;
  - `lisibilite_25m.png` : vue de jeu à 25 m en plongée de 50°.
- **Scripts** dans `scripts/` :
  - `build_human.py` : génération ;
  - `render_b4.py` : captures, teinte par `_REGION` × COLOR_0 ;
  - `test_b4.mjs` : test three r170 et gltf-validator ;
  - `specs/` : cadrages des captures.

### Squelette, sockets, morphs, régions
- **Os** (17, noms exacts du brief) :
  - `Hips` > `Spine` > `Chest` > `Neck` > `Head` ;
  - `Chest` > `UpperArm_L/R` > `LowerArm_L/R` > `Hand_L/R` ;
  - `Hips` > `UpperLeg_L/R` > `LowerLeg_L/R` > `Foot_L/R`.
  - Il n'y a pas d'os racine supplémentaire : le nœud racine `human_base_m` / `_f` est l'objet armature.
- **Pose de repos** : bras le long du corps, écartés de 10°.
- **Même squelette pour H et F.** Les os et la pose de repos sont strictement identiques. La femme porte seulement une échelle de 0,944 sur son nœud racine, ce qui donne 1,70 m.
  - Ainsi, une même pièce `hm_*.glb` se lie aux deux corps : la liaison au squelette du corps de base a été testée, avec un écart de 0.
  - Les différences de silhouette de la femme (bassin, poitrine, épaules, taille, mains) sont dans le mesh, pas dans les os.
- **Sockets** : Object3D vides, enfants des os, orientation monde identité au repos (Y haut / +Z avant, comme `gfx_human.js`). Positions chez l'homme :
  - `Socket_HandR` (Hand_R) : (−0,294 ; 0,81 ; 0,005) ;
  - `Socket_HandL` (Hand_L) : (0,294 ; 0,81 ; 0,005) ;
  - `Socket_Back` (Chest) : (0 ; 1,33 ; −0,15) ;
  - `Socket_Head` (Head) : sommet du crâne, (0 ; 1,80 ; 0) ;
  - `Socket_Lantern` (Hips) : hanche **gauche**, (+0,215 ; 0,93 ; 0,03). Il était à droite en A ; il a été déplacé à la clôture pour correspondre au code (voir « Clôture du Bloc 4 »).
- **Morph targets**, dans cet ordre sur chaque sous-mesh : `Thin, Stocky, Tall, Fat, Athletic, Belly, Shoulders, Old`.
  - Les 5 premiers correspondent à `RIG_SPEC.morphTargets`.
  - Déplacement maximal à 1 chez l'homme : 3,5 / 4,5 / 8,2 / 9,3 / 3,9 / 5,6 / 4,8 / 10,7 cm.
  - Les normales des morphs ne sont pas exportées, pour réduire le poids.
- **`_REGION`** : attribut float par sommet, valeurs 0 peau, 1 haut, 2 bas, 3 bottes, cuir et ceinture, 4 cheveux (sourcils).
  - Chaque région est une coque séparée, donc aucune interpolation entre deux régions.
  - Cet attribut est exclu de la quantification et reste en float.
- **Démembrement** : toutes les coques sont fermées (0 arête ouverte, vérifié dans three). Chaque segment est une capsule rigide sur son os, dont les bouts arrondis se chevauchent aux articulations.
  - Mettre `UpperArm_L`, `LowerArm_*`, `UpperLeg_*` ou `Head` à l'échelle 0 replie le membre en un point, sans trou.
  - Le moignon `Mesh_Stump_*` est lié à Chest ou Hips. C'est un manchon de tissu avec une plaie sombre ; il reste caché dans l'épaule ou la hanche tant que le membre est présent.
  - Quand la tête est perdue, le cou reste en place, dans `Mesh_Torso`.

### Noms RIG_SPEC pour le code gore existant
- **Sous-mesh** : chaque fichier contient 14 SkinnedMesh qui partagent **le même squelette et le même matériau** : `Mesh_Torso`, `Mesh_Head`, et pour chaque membre l (ArmL, ArmR, LegL, LegR) `Mesh_{l}`, `Mesh_Stump_{l}` et `Mesh_Prosthetic_{l}`.
- **Ce que fait le code** (`anim3d.js:90-108`) :
  - il bascule `.visible` sur `Mesh_{l}`, `Mesh_Stump_{l}` (si perdu sans prothèse), `Mesh_Prosthetic_{l}` (si perdu avec prothèse) et `Mesh_Head` (bit 4) ;
  - cela fonctionne tel quel avec ces noms.
- **Prothèses** : godet + tige pour le bras, godet de hanche + pilon jusqu'au sol pour la jambe. Elles sont liées aux os du membre et contenues dans son volume, donc invisibles même si le code oublie de les masquer.
- **Conflits avec « 1 SkinnedMesh / 1 matériau » :**
  1. **SkinnedMesh multiples.** Le brief implique un seul SkinnedMesh, alors que le code gore exige des meshes nommés séparément. J'ai donc fait 14 SkinnedMesh, avec un seul matériau et un seul squelette.
     - Au chargement, le code doit masquer `Mesh_Stump_*` et `Mesh_Prosthetic_*` (glTF n'a pas de visibilité lisible par three r170), comme le fait `gfx_human.js:160-161`.
     - On a alors 6 draw calls visibles, autant que le procédural actuel (Torso, Head, 4 membres). Sans ce masquage, on en a 14, mais rien de visible ne change.
  2. **Morphs.** Ils doivent être appliqués à **chaque** sous-mesh (même dictionnaire, même ordre), pas à un seul mesh.
  3. **Animation procédurale.** `tickAnim` (`anim3d.js:154-159`) anime `Pivot_ArmL…`, `Mesh_Head.rotation` et `Socket_Lantern`, qui n'existent pas sous cette forme dans le corps skinné. La branche skinnée devra passer par l'AnimationMixer et ne pas appeler ce code.
  4. **Couleur des plaies.** Avec 5 régions en gris, une plaie ne peut pas être rouge : elle est en gris sombre, région 0.
     - Option A : le code teinte `Mesh_Stump_*` à part.
     - Option B : ajouter une région 5 « plaie ».

### Écarts entre le brief et le code (à trancher par le Chef)
1. **Chargement.** Aucun code ne charge `human_base_*.glb` ni `hm_*.glb`.
   - `data_world.js:34` déclare `human: P('human')`, procédural avec `glb: null`.
   - `asset_manifest.js` ne charge que `./models/{clé}.glb` pour ses propres clés, et n'a pas de clé `human_base_*`.
   - L'intégration du §5 du brief reste donc entièrement à écrire.
2. **Traitement du matériau au chargement.** Le loader de `asset_manifest.js:44-47` remplace le matériau : couleur × 0,55, rugosité 0,88 / métal 0,12, vertexColors si COLOR_0.
   - Il ne lit pas `_REGION`.
   - Attention : le GLTFLoader de three r170 **met en minuscules** les attributs non standard. Le code doit donc lire `geometry.attributes._region`, pas `_REGION`. C'est vérifié.
3. **Taille.** Le procédural mesure environ 2,0 m : tête centrée à 1,84, `Socket_Head` à 2,05, puis multiplié par `look.height` de 0,96 à 1,04.
   - Les corps livrés font 1,80 / 1,70 m comme le demande le brief, soit environ 10 % de moins.
   - Les positions des sockets diffèrent aussi de `gfx_human.js:163-165`.
4. **Côté de `Socket_Lantern`.** Le code le place en x = +0,35, c'est-à-dire du côté **gauche** du personnage (+X = gauche). J'ai suivi le brief : hanche droite, x < 0. **Résolu à la clôture** : déplacé à gauche (+0,215).
5. **Champs du look** (`npc_look.js`) par rapport aux noms de pièces du brief :
   - `head` : none, hood, cowl, kettle, nasal, horned, skullcap, fur, cap, straw, circlet, bandana. Les 11 du brief correspondent ; `none` n'a pas de fichier.
   - `hair.style` (champ imbriqué, pas `look.hair`) : short, long, pony, bun, topknot, wild et **`bald`**, qui n'est pas dans le brief et n'a pas de fichier.
   - `beard` : full, short, mustache, goatee, none.
   - `over` : none, vest, tabard, apron, robe, rags.
     - **`tunic` n'est jamais produit par le code** : il n'existe que comme clé de `ARMOR_TIER` pour l'équipement.
     - Avec `none`, le code dessine le haut de base.
   - `armor` est un **entier de 0 à 3** (0 tissu, 1 matelassé/cuir, 2 maille, 3 plaques), pas un nom de pièce.
     - Correspondance proposée : 1 → `gambeson`, 2 → `mail` + `pauldrons_leather`, 3 → `plate` + `pauldrons_plate` + `greaves`. Elle suit `gfx_human.js:73-76` et `:130`.
     - Le code n'a aucun champ pour les épaulières ou les jambières.
   - `cloak` est une **couleur** (0 = aucune cape) et `fur` vaut 0 ou 1. Correspondance proposée : `cloak && fur` → `cloak_fur`, sinon `cloak`.
   - `back` : none, pack, bigpack, basket, satchel, bedroll, quiver. Les 6 du brief correspondent.
   - `tool` : staff, hammer, hoe, lantern, dagger, mace, stick, sans préfixe. Le fichier serait donc `hm_tool_{look.tool}`, et non `hm_{look.tool}`.
   - `weapon` / `off` désignent les .glb du Bloc 2 (`wpn_*`), pas des pièces `hm_`.
   - Les drapeaux `bare` et `rolled` existent :
     - `bare` (forgeron torse nu) : le code peut teindre la région 1 avec la couleur de peau ;
     - `rolled` (manches retroussées) n'est **pas représentable** : l'avant-bras est en région 1. Il faudrait une région ou une pièce de plus.
   - Les autres champs (`paint`, `scar`, `gloves`, `trim`, `metal`, `poor`) ne sont pas dans le brief.
6. **Collision `short`.** `npc_look.js` produit `'short'` à la fois pour `hair.style` et pour `beard`, dans deux champs distincts. Comme le code ne charge aucun fichier, il n'impose aucun schéma de nommage.
   - **Proposition** (à valider avant le jalon B) : `hm_hair_{hair.style}` et `hm_beard_{beard}` pour tous les cheveux et toutes les barbes (`hm_hair_short`, `hm_beard_short`, `hm_hair_long`, `hm_beard_full`…).
   - Les autres pièces gardent les noms du brief (`hm_hood`, `hm_vest`, `hm_quiver`…), et les outils deviennent `hm_tool_*`.
7. **Morphs ↔ données de simulation.** Rien dans le code ne relie encore `bodyFat` / `bodyFitness` (octets, valeur par défaut 100, `state.js:15,83`) aux morphs. Correspondance proposée :
   - `Fat` = clamp((bodyFat − 110) / 120), comme `look.build.belly` ;
   - `Thin` = clamp((90 − bodyFat) / 60) ;
   - `Athletic` = clamp((bodyFitness − 120) / 80) ;
   - `Old` = 1 si `ext.age > 46`, comme le choix des cheveux gris dans `npc_look.js:52`.
   - La hauteur doit rester gérée par l'échelle racine (`look.height`, `applyMorphology`). Le morph `Tall` (+5 %) et le morph `Shoulders` déplacent le mesh par rapport aux os, qui eux ne bougent pas avec les morphs ; je recommande de ne pas les pousser au-delà d'environ 0,5. Les sockets ne suivent pas non plus les morphs.
8. **Clips** (pour le jalon C). `anim_blend.js:30` contient déjà les alias `hit` → `flinch_front` et `die` → `death_fall_1`, ce qui correspond à la demande de Guillaume. Le moteur actuel est le blend procédural (`CLIPS`), pas l'AnimationMixer.
9. **Saturation 0,55 à 0,70.** Les corps sont en gris (brief), donc la saturation vient des teintes du code.
   - Saturations HSV moyennes des palettes de `npc_look.js` :
     - SKIN : 0,48 ;
     - EARTH (haut et bas) : 0,33, maximum 0,45 ;
     - DYE : 0,53 ;
     - LEATHER : 0,55 ;
     - HAIR : 0,53.
   - EARTH et SKIN sont donc sous la cible. Les captures utilisent des teintes de saturation 0,51 à 0,70 (peau 0,51).
   - Ajuster les palettes est une décision côté code.
10. **gltf-validator** : 0 erreur, 14 avertissements `NODE_SKINNED_MESH_NON_ROOT`. Ce sont les meshes skinnés enfants du nœud armature, une sortie standard de l'exporteur Blender que three ignore.

### Test three r170 (`scripts/test_b4.mjs`) : TOUT OK sur les deux fichiers
- GLTFLoader sans Draco ; 17 os nommés et parentés comme la spec ; os partagés par les 14 SkinnedMesh.
- Les 5 sockets sont présents, avec le bon os parent et une orientation identité.
- 8 morphs dans le même ordre sur tous les sous-meshes, chacun actif (déplacement > 5 mm).
- `_region` présent, valeurs {0, 1, 2, 3, 4} ; COLOR_0 présent.
- `SkeletonUtils.clone` : os clonés dans le clone.
- Os à l'échelle 0 (4 membres + tête) : le membre se replie en un point (écart 0), le moignon reste intact et le torse reste fermé.
- Liaison au squelette du corps : un SkinnedMesh venu d'un autre chargement, lié par `piece.bind(host.skeleton, host.bindMatrix)` et posé (bras, avant-bras, torse et bassin pliés), donne un écart de 0 à 2,4e−16 m.
- Les clips seront testés au jalon C.

### Décisions du Chef après A (appliquées)
- Valeurs par défaut validées : `hm_hair_*`, `hm_beard_*` et `hm_tool_{tool}` ; correspondance `armor` / `cloak` ; pièces modelées sur l'homme, avec les 8 morphs et une coupe plus ample à la poitrine et aux hanches.
- Couleur des plaies : teinte posée par le code sur `Mesh_Stump_*`, sans région 5.
- `Socket_Lantern` restait à droite ; l'écart avec le code était noté pour Claude. **Résolu à la clôture** : il est maintenant à gauche.

### (Historique) À décider avant le jalon B
- **Nommage** : `hm_hair_*` / `hm_beard_*` / `hm_tool_*` (point 6).
- **Correspondance `armor` / `cloak`** (point 5).
- **Pièces sur le corps féminin.** Les pièces seront modelées sur le corps masculin, qui partage le même squelette. Pour éviter que poitrine et hanches traversent les pièces de torse sur la femme, je propose de leur donner les mêmes 8 morphs plus une forme « F » ; ou bien de faire des pièces un peu plus amples.
- **Plaie** : région 5 ou teinte du code (conflit 4).
