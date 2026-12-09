# Banque audio « réserve » V2 — Enchantia (Bloc 3B)

**Statut : tous ces fichiers sont en réserve. Aucun n'est appelé pour l'instant par le code (`www/src/audio.js`).**
Ils s'ajoutent, sans rien remplacer, à la banque alignée sur le code (13 clés × 4 variantes + 2 stems) du même dossier `www/audio/`. V1 sauvegardée dans `/workspace/enchantia/audio_src/v1_backup/`.
Ils couvrent tout ce que demande la section 3B du prompt maître (`prompt_maitre_grok_post_sprint16.txt`, lignes 174-188).

- Synthèse 100 % originale numpy/scipy (aucun échantillon externe, aucune licence à vérifier) : `scripts/synth_audio_reserve.py` (moteur de couches de `synth_audio.py`).
- Encodage FFmpeg : `scripts/optimize_audio_reserve.sh` (sources WAV : `/workspace/enchantia/audio_src/wav_reserve/`).
- Contrôle : `/workspace/enchantia/audio_src/tools/verify_all.py` (noms, ffprobe, tailles, écrêtage, boucles) et `corr.py` (corrélation entre variantes). Poids V1/V2 : `AUDIO_V2_POIDS.md`.
- SFX : mono 64 kbps, < 25 Ko, −16 LUFS intégrés (limiteur, puis contrôle de crête sur le MP3 décodé < −0,5 dBFS), silence rogné, micro-fondus anti-clic. Hiérarchie conservée : `step_cobble` est 10 dB sous les coups (−26 LUFS). Ambiances : stéréo 96 kbps, < 350 Ko, −16 LUFS, crête ≤ −1 dBFS.
- Boucles (ambiances + `ui_heartbeat_low`) : construites en circulaire (bruit filtré par FFT, LFO à nombre entier de cycles, évènements aléatoires enroulés, réverbération par convolution circulaire) : raccord fin→début continu par construction, sans trim ni fondu. Le MP3 décodé redonne exactement le nombre d'échantillons de la source (en-tête LAME/Xing, lecture gapless).

## Correspondance avec les clés du code (non branchées)

| Fichier réserve | Clé du code la plus proche | Remarque |
|---|---|---|
| `step_cobble_1..4` | `step_stone` (audio.js:8, 65, 126) | le code n'a pas de clé `step_cobble` |
| `hit_blade_1..4`, `hit_armor_1..4`, `hit_crit_dismember_1..4` | `hit`, `clash`, `crit` (audio.js:124) | noms du prompt maître |
| `bow_release_1..4` | `bow_shot` (audio.js:125) | |
| `wood_shatter_1..4` | `wood_break` (audio.js:128) | |
| `amb_rain_loop.mp3`, `amb_rain.mp3` | — | le code synthétise lui-même la pluie (audio.js:106) ; `amb_rain.mp3` n'y est cité que dans un commentaire |
| `amb_z1..z5_*`, `door_creak`, `spell_*`, `grisou_detonate`, `ui_*` | aucune | aucun appel dans le code actuel |

Pour les brancher plus tard (travail réservé à Claude) : `voice()` charge `./audio/${key}_${v}.mp3` avec v de 1 à 4, donc les 6 clés à 4 variantes sont déjà au bon format de nom ; les fichiers uniques sont à charger par leur nom exact.

## SFX à 4 variantes (mono 64 kbps)

| Fichier | Taille | Durée | Contenu |
|---|---|---|---|
| `step_cobble_1.mp3` | 4.4 Ko | 0.522 s | pas sur pavé (1 talon dur + écho, 2 pavé mouillé, 3 botte lourde caverne, 4 semelle cloutée) — ≈ `step_stone` |
| `step_cobble_2.mp3` | 4.6 Ko | 0.549 s | pas sur pavé (1 talon dur + écho, 2 pavé mouillé, 3 botte lourde caverne, 4 semelle cloutée) — ≈ `step_stone` |
| `step_cobble_3.mp3` | 6.9 Ko | 0.836 s | pas sur pavé (1 talon dur + écho, 2 pavé mouillé, 3 botte lourde caverne, 4 semelle cloutée) — ≈ `step_stone` |
| `step_cobble_4.mp3` | 3.3 Ko | 0.392 s | pas sur pavé (1 talon dur + écho, 2 pavé mouillé, 3 botte lourde caverne, 4 semelle cloutée) — ≈ `step_stone` |
| `hit_blade_1.mp3` | 4.2 Ko | 0.496 s | coup de lame (1 taille dans le tissu, 2 estoc, 3 déchirure, 4 coup tranchant dans la chair) — ≈ `hit` |
| `hit_blade_2.mp3` | 3.1 Ko | 0.366 s | coup de lame (1 taille dans le tissu, 2 estoc, 3 déchirure, 4 coup tranchant dans la chair) — ≈ `hit` |
| `hit_blade_3.mp3` | 3.8 Ko | 0.444 s | coup de lame (1 taille dans le tissu, 2 estoc, 3 déchirure, 4 coup tranchant dans la chair) — ≈ `hit` |
| `hit_blade_4.mp3` | 5.2 Ko | 0.627 s | coup de lame (1 taille dans le tissu, 2 estoc, 3 déchirure, 4 coup tranchant dans la chair) — ≈ `hit` |
| `hit_armor_1.mp3` | 5.4 Ko | 0.653 s | coup sur armure (1 plastron, 2 mailles, 3 heaume, 4 bosse de bouclier) — ≈ `clash` |
| `hit_armor_2.mp3` | 4.0 Ko | 0.470 s | coup sur armure (1 plastron, 2 mailles, 3 heaume, 4 bosse de bouclier) — ≈ `clash` |
| `hit_armor_3.mp3` | 7.5 Ko | 0.914 s | coup sur armure (1 plastron, 2 mailles, 3 heaume, 4 bosse de bouclier) — ≈ `clash` |
| `hit_armor_4.mp3` | 4.8 Ko | 0.575 s | coup sur armure (1 plastron, 2 mailles, 3 heaume, 4 bosse de bouclier) — ≈ `clash` |
| `hit_crit_dismember_1.mp3` | 8.4 Ko | 1.019 s | critique / démembrement (4 recettes de craquement humide lourd (boum, os, gerbe, écrasement)) — ≈ `crit` |
| `hit_crit_dismember_2.mp3` | 7.9 Ko | 0.967 s | critique / démembrement (4 recettes de craquement humide lourd (boum, os, gerbe, écrasement)) — ≈ `crit` |
| `hit_crit_dismember_3.mp3` | 9.2 Ko | 1.123 s | critique / démembrement (4 recettes de craquement humide lourd (boum, os, gerbe, écrasement)) — ≈ `crit` |
| `hit_crit_dismember_4.mp3` | 8.4 Ko | 1.019 s | critique / démembrement (4 recettes de craquement humide lourd (boum, os, gerbe, écrasement)) — ≈ `crit` |
| `bow_release_1.mp3` | 7.3 Ko | 0.888 s | lâcher de corde (1 arc moyen, 2 recurve aigu, 3 grand arc + protège-bras, 4 claquement sec) — ≈ `bow_shot` |
| `bow_release_2.mp3` | 5.2 Ko | 0.627 s | lâcher de corde (1 arc moyen, 2 recurve aigu, 3 grand arc + protège-bras, 4 claquement sec) — ≈ `bow_shot` |
| `bow_release_3.mp3` | 7.7 Ko | 0.940 s | lâcher de corde (1 arc moyen, 2 recurve aigu, 3 grand arc + protège-bras, 4 claquement sec) — ≈ `bow_shot` |
| `bow_release_4.mp3` | 3.8 Ko | 0.444 s | lâcher de corde (1 arc moyen, 2 recurve aigu, 3 grand arc + protège-bras, 4 claquement sec) — ≈ `bow_shot` |
| `wood_shatter_1.mp3` | 9.4 Ko | 1.149 s | bois qui éclate (1 caisse, 2 grosse poutre, 3 mobilier, 4 branche et feuilles) — ≈ `wood_break` |
| `wood_shatter_2.mp3` | 11.7 Ko | 1.437 s | bois qui éclate (1 caisse, 2 grosse poutre, 3 mobilier, 4 branche et feuilles) — ≈ `wood_break` |
| `wood_shatter_3.mp3` | 10.0 Ko | 1.228 s | bois qui éclate (1 caisse, 2 grosse poutre, 3 mobilier, 4 branche et feuilles) — ≈ `wood_break` |
| `wood_shatter_4.mp3` | 6.9 Ko | 0.836 s | bois qui éclate (1 caisse, 2 grosse poutre, 3 mobilier, 4 branche et feuilles) — ≈ `wood_break` |

## SFX uniques (mono 64 kbps)

| Fichier | Taille | Durée | Contenu |
|---|---|---|---|
| `door_creak.mp3` | 15.9 Ko | 1.959 s | grincement de porte lourde : 3 voix de grincement, loquet, butée, poussière |
| `spell_fire.mp3` | 11.7 Ko | 1.437 s | sort de feu : allumage, boum, souffle montant, rugissement, crépitements, étincelles |
| `spell_frost.mp3` | 12.5 Ko | 1.541 s | sort de givre : souffle glacé, carillons de cristal à 2 échelles, craquements de glace, choc grave |
| `spell_shadow.mp3` | 13.8 Ko | 1.698 s | sort d'ombre : descente grave désaccordée (triton), chuchotements, souffle inversé, choc sourd final |
| `grisou_detonate.mp3` | 19.0 Ko | 2.351 s | explosion de grisou : souffle d'allumage, claquement, boum très grave, grondement, éboulis, réplique |
| `ui_parchment.mp3` | 4.4 Ko | 0.522 s | parchemin déroulé : frottement de papier à deux bandes + craquements fins |
| `ui_iron_click.mp3` | 2.3 Ko | 0.261 s | double clic de loquet de fer (partiels métalliques + claquement) |
| `ui_heartbeat_low.mp3` | 19.6 Ko | 2.429 s | battement grave 50 bpm : 2 battements différents, clapet, souffle de sang, salle sourde — **boucle sans couture** |

## Ambiances bouclables (stéréo 96 kbps, 24 s)

| Fichier | Taille | Durée | Contenu |
|---|---|---|---|
| `amb_z1_village.mp3` | 288.7 Ko | 24.033 s | village au crépuscule : vent + sifflement d'avant-toit, feu, feuilles mortes, glas de cloche (3 coups), enseignes qui grincent, corbeaux, hibou, forge lointaine |
| `amb_z2_marches.mp3` | 288.7 Ko | 24.033 s | marches ouvertes : vent fort, herbe, grondement grave, bannière qui claque, corbeaux, loup lointain, orage lointain, rapace |
| `amb_z3_swamp.mp3` | 288.7 Ko | 24.033 s | marais : bourdon sourd, insectes, grillons, moustiques, roseaux, coassements (2 espèces), bulles, plops, hibou |
| `amb_z4_ruins.mp3` | 288.7 Ko | 24.033 s | ruines : hurlement de vent dans la pierre, gouttes (16), tassements, éboulis, chauves-souris, chaîne qui grince, cloche fêlée lointaine, grande réverbération |
| `amb_z5_peaks.mp3` | 288.7 Ko | 24.033 s | cimes : vent violent à 3 couches, sifflements, neige, avalanche lointaine, glace qui gémit, rapace, tonnerre lointain |
| `amb_rain_loop.mp3` | 288.7 Ko | 24.033 s | pluie dense : averse, gouttes, feuilles, gouttière, flaques, rafales, 2 tonnerres (lointain et plus proche) |
| `amb_rain.mp3` | 288.7 Ko | 24.033 s | même synthèse de pluie, graine différente (tonnerres à d'autres endroits), encodage indépendant (`amb_rain.mp3` demandé par le chef de projet) |

Total réserve : 2.27 Mo (39 fichiers). Total `www/audio/` (banque code + réserve) : 3.12 Mo sur 12 Mo de budget.

## Notes
- Durées ffprobe : environ +0,03 s par rapport au contenu (padding encodeur) ; les ambiances décodées font exactement 1 058 400 échantillons (24,000 s), `ui_heartbeat_low` 105 840 (2,400 s).
- `ui_heartbeat_low` : la crête limite son niveau à ≈ −19 LUFS (grave pur) ; les autres SFX sont proches de −16 LUFS (sauf `step_cobble`, volontairement −10 dB).
- Les ambiances ne contiennent aucune mélodie ; la cloche est un coup unique grave et lointain, sans motif musical.
- Regénérer : `python scripts/synth_audio_reserve.py && scripts/optimize_audio_reserve.sh` (venv : `/workspace/enchantia/audio_src/.venv`).
