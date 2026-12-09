# Enchantia — Intégration des assets Grok (Blocs 1-3) : ce qui a été fait, ce qu'il te reste à faire

Contexte : repo GuillaumDot/enchantia (Three.js r170 + TypeScript/JS + Vite, code réel dans `www/src/`, état de référence main @ 6b803b3 après la PR #4).
L'équipe Grok a produit tous les assets du prompt maître « post sprint 16 ». Ils sont poussés dans `main` : les fichiers chargeables dans `www/`, les réserves hors bundle dans `reserve/` à la racine (variantes VFX, modèles `_v2`/`_v3`, beast_bear, beast_stag, base_mesh_humanoid), les scripts dans `scripts/` et la doc dans `docs/assets/`. Aucun fichier de code n'a été modifié. Toi, tu branches le code.

Règle suivie : **les fichiers que ton code charge déjà gardent exactement tes noms, chemins et formats**. Tout ce que le prompt demandait en plus est livré **en réserve**, sous les noms du prompt. Ça ne coûte rien tant que ce n'est pas chargé. Si un fichier manque, ton code retombe sur sa version procédurale, comme avant.

Audit final (`scripts/audit_assets.py --code www/src`) : **553 contrôles, 0 FAIL, 0 WARN**. RAM estimée : ~138 Mo sur 300, réserves comprises.

---

## 1. Ce qui a été livré

### Bloc 1 — Textures, eau, ciels, VFX, UI → `www/textures/` et `www/ui/`
**Chargé par ton code (noms inchangés) :**
- `tex_{cobble,mud,grass,moss,basalt,snow,wood,stone,metal}_{albedo,normal,rough}.webp`, en 256×256 et < 25 Ko. `normal` est une **height map en niveaux de gris**, parce que tu l'utilises en bumpMap. `rough` est lu sur le canal G.
- `tex_water_normal.webp` : une vraie normal map en espace tangent.
- `sky_{dawn,day,dusk,night}.webp` : 512×256 équirectangulaire, 3 couches de nuages, lune et étoiles la nuit.
- `vfx_spell_flipbook.webp` : 4×4, en additif avec alpha, teinté par sort. Il a maintenant de la fumée, des braises et une dissipation progressive.
- UI : `icon_{tourniquet,heal,wait,map,craft,book}.webp`, `float_{crit,heal,bleed,sever,block,alert}.webp`, `frame_9slice.webp` (bord de 24 px) et `portrait_01..04.webp`.

**Réserve (pas encore chargée) :**
- `tex_<kind>_{albedo,normal,rough}_v2..v4.webp` : 81 fichiers, soit 3 variantes par matériau.
- `tex_water_foam.webp` : 128×128 avec alpha.
- 10 decals, en 128×128 avec alpha : `decal_blood_1..4`, `decal_scorch`, `decal_crack`, `decal_footprint_snow` et `decal_rune_{fire,frost,shadow}`.
- `vfx_flip_{fire,frost,shadow,grisou,blood}.webp` (4×4, 256 px) et `vfx_trail_{steel,fire,frost,shadow}.webp` (128×32, tête opaque à gauche).
- Encore 20 variantes VFX `_v2` et `_v3` dans `reserve/textures/` (racine du repo), à copier dans `www/textures/` si tu veux les utiliser.
- Icônes du prompt : `ui_spell_*`, `ui_elem_grisou`, `ui_order_*`, `ui_undo_move`, `ui_anat_*`, `ui_prost_*` et `ui_status_*`.
- Cadres et fonds : `ui_frame_iron` (9-slice), `ui_bg_parchment`, `ui_map_charcoal_bg` et `ui_icon_photo`.
- `float_{parry,dodge,frost,grisou}.webp`, `portrait_05..12.webp`, et `icon_*_v2` et `_v3` (12 variantes).

### Bloc 2 — Modèles → `www/models/{key}.glb`
- Les **57 clés de `ASSET_MANIFEST`**, avec exactement tes noms. Ce sont des créations originales générées par scripts Blender, **sans Draco** puisque ton GLTFLoader n'a pas de décodeur.
- Elles font moins de 1 500 tris, et moins de 400 pour les armes, armures et prothèses. Le plus lourd est market_stall : 1 350 tris et 93 Ko. Au total, ça fait 38 631 tris et 2,5 Mo.
- Ce que ton code attend est respecté :
  - `roof_detachable` et `base_interior` sur house_z1_01, tavern_z1 et watchtower_z2 ;
  - `Pivot_Lid` (int_chest), `Pivot_Hinge` (prop_door_wood) et `Pivot_Lift` (prop_portcullis) ;
  - `Socket_HandR` et `Socket_HandL` ;
  - les noms metal, iron, mail ou plate pour le métal, et banner, cloth ou leaf pour l'oscillation.
- AO et usure sont cuits dans les vertex colors.
- Réserve dans `reserve/models/` : **beast_bear** et **beast_stag**, les variantes `_v2` et `_v3` (maisons, taverne, tonneau, caisse, charrette, pins, arbre mort, loup, épée, hache, lance), et `base_mesh_humanoid`.

### Bloc 3 — Données et audio → `www/assets/` et `www/audio/`
- `anim_clips.json` : 33 clips au format de ton code (`{"clips":{name:{layer,dur,loop,keys:[[t,{tracks}]]}}}`), pour 223 keyframes. Ce sont tes clips existants, affinés, plus tous les clips du prompt sauf walk : guard, attack_sword, attack_axe, attack_spear, attack_bow, cast_spell, flinch_front, flinch_side, flinch_back, death_fall_1, death_fall_2, death_fall_3, limp_injured, prone, sleep_curled, flee_cower, idle_breath, hold_lantern, drink_potion, interact_door, loot_chest, forge_hammer, sit_tavern, heal_ally, carry_wounded et work_homemaker. **idle et walk ne sont jamais redéfinis.**
- `morph_presets.json` : les 6 `scale` que tu lis, plus un bloc `extended` (BodyFat, BodyFitness, Stage, BeastVar, accent) que tu ne lis pas encore.
- `combat_text_styles.json` :
  - tes 9 styles (damage, crit, heal, miss, bleed, sever, block, xp, signal) ;
  - `xray_ally`, `xray_enemy` et `xray_interactive`, avec color et opacity ;
  - 8 styles du prompt en réserve : damage_normal, damage_crit, damage_bleed, status_parry, status_dodge, status_frost, status_grisou et bark_npc. `vfx_text.js` les fusionne sans effet.
- Audio, 93 MP3 et 3,1 Mo au total :
  - tes 13 clés de SFX en `{key}_{1..4}.mp3`, soit 4 variantes vraiment distinctes chacune : step_grass, step_mud, step_stone, step_water, step_snow, step_wood, hit, crit, miss, clash, bow_shot, arrow_impact et wood_break ;
  - `music_explore_stem.mp3` et `music_combat_stem.mp3`, de durée identique (24,000 s, 80 BPM), en boucle sans couture ;
  - `amb_rain.mp3`.
- Audio en réserve, sous les noms du prompt :
  - step_cobble, hit_blade, hit_armor, hit_crit_dismember, bow_release, wood_shatter, door_creak, spell_fire, spell_frost, spell_shadow et grisou_detonate, chacun en `_1.._4` ;
  - les ambiances `amb_z1_village`, `amb_z2_marches`, `amb_z3_swamp`, `amb_z4_ruins`, `amb_z5_peaks` et `amb_rain_loop` ;
  - `ui_parchment`, `ui_iron_click` et `ui_heartbeat_low`.

### Scripts (hors build) → `scripts/`
- `generate_pbr_maps.py`, `gen_vfx_flipbooks.py`, `normalize_glb.py` (`--enterable`, `--interactive`, AO, décimation ; `--draco` est désactivé par défaut et doit le rester), `synth_audio*.py`, `optimize_audio*.sh`.
- `audit_assets.py`. Usage : `python3 scripts/audit_assets.py www --code www/src [--strict]`.

---

## 2. Ce qu'il te reste à faire pour que tout marche

### A. Indispensable, sinon une partie des assets ne sert à rien
1. **Les bêtes.** `main.js:58` construit les bêtes en procédural avec `buildEntityMesh(n, { beast, kind: ['wolf','boar','bear','stag'][beastVar & 3] })`. Il faut :
   - charger `models/beast_{wolf,boar,bear,stag}.glb` à la place du mesh procédural, en gardant le procédural en repli ;
   - ajouter `beast_bear` et `beast_stag` à `ASSET_MANIFEST`, et copier leurs .glb depuis `reserve/models/` (racine du repo) vers `www/models/` ;
   - beast_hound et beast_horse existent aussi.
2. **Les modèles à plusieurs matériaux.** Ils se chargent comme un `Group`, dont les enfants s'appellent `{key}_1`, `{key}_2`, etc. Le nom attendu (lid, door, bars, banner_cloth, roof_detachable…) est porté par le groupe ou le nœud parent. Vérifie que tes recherches `getObjectByName` et tes regex métal et oscillation parcourent bien les enfants. Il y a un nœud `fittings` sur armor_mail et armor_plate, pour que le cuir ne soit pas classé comme métal.
3. **Les clips du prompt.** Ils sont chargés par `anim_blend.js`, mais rien ne les déclenche. Branche-les sur les évènements : attaque par type d'arme, cast, flinch selon la direction de l'impact, mort parmi 3 aléatoires, boiterie en cas de blessure à la jambe, ouverture de porte, pillage de coffre, forge, taverne, soin, porter un blessé.

### B. Pour exploiter les réserves (au choix de Guillaume)
4. **Variantes de textures** : choisis une variante par tuile ou par zone, par exemple avec un hash de position. L'atlas 3×3 actuel ne prend qu'une variante par matériau, donc il faut soit plusieurs atlas, soit un tirage par chunk. Compte environ +21 Mo de RAM si les 81 sont toutes décodées.
5. **VFX** : tu peux brancher `vfx_flip_<element>` selon l'élément du sort, au lieu de teinter un flipbook unique, et `vfx_trail_*` sur les coups d'arme. C'est le même shader additif (`vfx3d.js:26-31`).
6. **Decals** : sang au sol après un coup, brûlure ou fissure après un sort, empreintes dans la neige, runes au sol.
7. **UI** : roue anatomique (`ui_anat_*`), ordres d'escouade (`ui_order_*`, `ui_undo_move`), statuts, prothèses, `ui_frame_iron`, fond parchemin, carte au fusain, `portrait_05..12` pour une escouade de plus de 4.
8. **Audio** : SFX sous les noms du prompt (sorts, grisou, porte, démembrement), ambiances par zone `amb_z1..z5` en fondu enchaîné, et `ui_parchment`, `ui_iron_click` et `ui_heartbeat_low` à la place de la synthèse de `data_world` si Guillaume les préfère.
9. **Styles de texte** : `status_parry`, `status_dodge`, `status_frost`, `status_grisou` et `bark_npc` sont prêts, il suffit d'appeler `spawnFloatingText(ft, 'status_parry', …)`.
10. **morph_presets.extended** : BodyFat, BodyFitness, Stage, BeastVar, et un accent de silhouette de +10 à 15 % sur les épaulières, armes et coiffes.
11. **Variantes de modèles** : `{key}_v2` et `_v3`, à charger en plus via le manifeste ou à tirer au hasard par instance.

### C. Points à surveiller en jeu sur iPhone
- **FPS et appels de dessin** : les modèles ont maintenant plusieurs matériaux. Si ça rame dans la ville, Modèle 3D peut fusionner les matériaux en gardant les vertex colors, pour revenir à 2 ou 3 appels de dessin par modèle.
- **Luminosité** : la palette de repli, l'AO et le ×0,55 du jeu donnent un rendu sombre. La neige a été ramenée à une luminance de 0,50, à vérifier.
- **Oscillation au vent** : tree_pine oscille en entier, parce que son mesh unique s'appelle `tree_pine_leaves`. banner_z5 oscille aussi en entier, puisque le manifeste lui met `sway: true`. Le lierre, le lambrequin de l'étal et les pompons se décollent un peu de leur point d'attache. Il faudrait pondérer l'oscillation par la hauteur, en Y local.
- **Alpha des VFX** : il est encodé à 72–75 % pour tenir le budget, ce qui donne des bords un peu plus doux. Il reste des résidus de couleur sous l'alpha 0, invisibles en additif.
- **Audio** : à écouter avant la mise en ligne, et la boucle des stems est à tester sur appareil.
- **Taille de l'app** : les réserves sont copiées dans `www/`. Elles ne coûtent pas de RAM tant qu'elles ne sont pas chargées, mais elles alourdissent le bundle d'environ 5 Mo. Retire celles qui ne seront jamais branchées.

### D. Avant chaque mise en ligne
`python3 scripts/audit_assets.py www --code www/src --strict`, qui doit rendre 0 FAIL. Fais ensuite un test complet sur iPhone : exploration, combat, entrée dans un bâtiment, nuit et pluie.
