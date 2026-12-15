# Enchantia — Bloc 5 Audio & VFX — Rapport de livraison (spécialiste Audio / VFX)

Contrôle automatique `scripts/verify_bloc5.py` : **TOUT OK** — 1233 contrôles, 0 FAIL audio, 0 FAIL VFX, jeux `_1.._4` complets (25 clés), aucun fichier parasite dans le lot. Détail : `verif_audio_vfx_b5.json`.

Règles tenues : 100 % synthèse originale (numpy/scipy pour le son, numpy/Pillow/scipy pour l’image), CC0, aucun échantillon ni image tiers ; aucun texte, aucun néon ; rien n’a été commité, poussé ou modifié sur GitHub ; `bloc1`, `bloc3`, `bloc4` et le clone `enchantia_audit` ne sont que **lus** (les briques DSP des blocs 3 et 4 sont importées en lecture pour garder exactement les mêmes timbres et la même grille musicale) ; rien de déjà livré n’est refait (aucun nom de ce lot n’existe dans bloc3, bloc4 ou `www/` du dépôt : contrôle `nom_nouveau`) ; écritures atomiques (`.tmp` puis `os.replace`) ; Python lancé avec `PYTHONDONTWRITEBYTECODE=1`.

## 1. Synthèse

| Catégorie | Fichiers | Poids |
|---|---:|---:|
| Ambiances de lieux (boucles) | 14 | 2965.7 Ko |
| Météo : lit de vent (boucle) | 1 | 281.9 Ko |
| Météo : tonnerres isolés | 4 | 310.4 Ko |
| Musique (stems boss + variante combat) | 2 | 563.9 Ko |
| Voix PNJ + cris de bêtes | 60 | 576.5 Ko |
| SFX de gameplay | 36 | 468.3 Ko |
| **Total audio (MP3)** | **117** | **5290690 o (5.05 Mo)** |
| **Total VFX (WebP)** | **6** | **60070 o (58.7 Ko)** |

Poids audio du jeu après intégration : 4,58 Mo (104 MP3 existants) + 5.05 Mo = 9.63 Mo, sous le plafond de 12 Mo. RAM PCM si **tout** le lot était décodé en même temps (Web Audio, float32) : 88.4 Mo — d’où le chargement paresseux recommandé en §8 (en pratique : 1 boucle de lieu ≈ 3,0 Mo, 1 stem stéréo ≈ 8,1 Mo, un one-shot < 0,6 Mo).

Planches de contrôle (ouvertes et vérifiées visuellement) dans `captures/` : `planche_vfx_b5.png` (chaque texture sur fond sombre en composition additive ou normale, sur damier, et son canal alpha, grille des cellules), `planche_marqueurs_situation_b5.png` (marqueurs au-dessus d’une silhouette de PNJ, 96 px et 48 px), `spectro_ambiances_meteo.png`, `spectro_musique.png`, `spectro_voix_betes.png`, `spectro_sfx.png` (spectrogrammes + formes d’onde des MP3 **décodés**).

## 2. Ambiances de lieux — 14 boucles circulaires (`www/audio/amb_loc_<clé>.mp3`)

Format : MP3 **mono 96 kbps**, 44,1 kHz, **18,000 s exactes (793 800 échantillons décodés)**, ≈ -16 LUFS (compression douce circulaire à la synthèse, puis gain linéaire plafonné par la crête à l’encodage : aucun limiteur, qui casserait le raccord), crête décodée ≤ 0,90. Rendu circulaire : lits de bruit périodiques (FFT), évènements enroulés en fin -> début, réverbération par convolution circulaire, filtres IIR établis sur deux périodes. Le raccord est vérifié sur le MP3 décodé (saut fin -> début inférieur au 99,9e centile des écarts entre échantillons voisins, écart RMS 50 ms fin/début ≤ 3 dB).

| Fichier | Durée | Débit | Poids | LUFS | Crête | Raccord de boucle | Lieu du code · contenu |
|---|---|---|---|---:|---:|---|---|
| `amb_loc_tavern.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.670 | saut 0.0047 ≤ p99,9 0.1893 | Taverne — `LOCATIONS tavern` · brouhaha 14 voix non verbales filtrées (jamais intelligibles), rires, chopes, bancs, plancher, âtre |
| `amb_loc_market.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.558 | saut 0.0487 ≤ p99,9 0.0625 | Marché — `LOCATIONS market` · foule 18 voix, marchands lointains, pièces, pas sur pavés, charrettes ferrées, corbeaux, enclume lointaine |
| `amb_loc_smithy.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.5 | 0.786 | saut 0.0008 ≤ p99,9 0.3194 | Forge — `LOCATIONS smithy` · séries de frappes d’enclume (rebond du marteau), soufflet + cuir, braises, trempe |
| `amb_loc_temple.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.520 | saut 0.0049 ≤ p99,9 0.0223 | Temple — `LOCATIONS temple` · nef de pierre (réverb 4,5 s), cloche grave en ré, bourdon fredonné lointain, pas, étoffes, gouttes |
| `amb_loc_barracks.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.486 | saut 0.0143 ≤ p99,9 0.1190 | Caserne — `LOCATIONS barracks` · passes d’armes (lames), épées de bois, patrouille au pas, mailles, ordres lointains, pierre à aiguiser |
| `amb_loc_prison.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.533 | saut 0.0134 ≤ p99,9 0.0376 | Prison — `LOCATIONS prison` · cachot (réverb pierre 3 s), gouttes, chaînes, gémissements, porte de fer lointaine, rats, garde, courant d’air |
| `amb_loc_cemetery.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.556 | saut 0.0022 ≤ p99,9 0.1492 | Cimetière — `LOCATIONS cemetery` · vent bas + feuilles, corbeaux, glas lointain, grille rouillée, pelle du fossoyeur |
| `amb_loc_port.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.508 | saut 0.0181 ≤ p99,9 0.1241 | Port — `tavern_port / Port-aux-Saules` · clapotis contre le bois, coques et amarres qui grincent, cordages, goélands, cloche de bouée, barques |
| `amb_loc_mill.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.457 | saut 0.0352 ≤ p99,9 0.1448 | Moulin — `LOCATIONS mill` · roue à aubes (1 tour = 4,5 s, 4 tours exacts par boucle), engrenages en bois, axe, meule, bief |
| `amb_loc_stable.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.706 | saut 0.0478 ≤ p99,9 0.3776 | Étable / écurie — `LOCATIONS stable` · souffles et ébrouements de chevaux, sabots sur paille, mastication, paille, mouches, bois |
| `amb_loc_inn.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.797 | saut 0.0096 ≤ p99,9 0.2885 | Relais — `settle_sites kind inn (Relais de la Brume)` · cour : feu, enseigne qui grince, salle commune étouffée (800 Hz), chevaux, pas dans la boue |
| `amb_loc_lumber.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.5 | 0.731 | saut 0.0103 ≤ p99,9 0.2877 | Camp — `settle_sites kind lumber (Camp des Haches)` · haches, scie de long, arbre qui tombe au loin, feu, vent, feuillage |
| `amb_loc_shrine.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.4 | 0.673 | saut 0.0209 ≤ p99,9 0.1934 | Autel — `settle_sites kind shrine (Autel des Brumes)` · braseros, vent sifflant dans les colonnes, carillon de fer, bourdon grave, cloche |
| `amb_loc_bandit.mp3` | 18.000 s (793800 éch.) | 96 kbps | 216920 o (211.8 Ko) | -16.5 | 0.868 | saut 0.0135 ≤ p99,9 0.3453 | Repaire — `settle_sites kind bandit (Repaire des Écorcheurs)` · feu, rires et voix rauques, couteaux aiguisés, chopes, chien, palissade |

## 3. Musique — 2 stems (`www/audio/`)

Même grille que `music_explore_stem` / `music_combat_stem` du bloc 3 : **80 BPM, 4/4, ré mineur, Dm Dm B♭ Gm Dm B♭ Gm A, 8 mesures = 24,000 s = 1 058 400 échantillons**, même instrumentarium DSP (fonctions `bowed`, `pluck`, `drum`, `snare`, `riser`, `crash` du bloc 3) ; MP3 **stéréo 96 kbps** avec en-tête LAME/Xing (décodage gapless), rendu circulaire. La boucle redémarre sur un temps fort : l’écart RMS fin/début est musical, seul le saut d’échantillon est contrôlé.

| Fichier | Durée | Débit | Poids | LUFS | Crête | Raccord de boucle | Contenu |
|---|---|---|---|---:|---:|---|---|
| `music_boss_stem.mp3` | 24.000 s (1058400 éch.) | 96 kbps | 288705 o (281.9 Ko) | -16.6 | 0.826 | saut 0.0288 ≤ p99,9 0.0371 | tambours de guerre + grosse caisse, chœur sombre « a/o » sans paroles, cuivres graves + appel de cor, ostinato de cordes en doubles croches (ré-ré-mi♭-ré, seconde phrygienne), contrebasses, enclume/chaînes, trémolo aigu, cloche grave, montée vers la reprise |
| `music_combat_var_stem.mp3` | 24.000 s (1058400 éch.) | 96 kbps | 288705 o (281.9 Ko) | -16.4 | 0.760 | saut 0.0352 ≤ p99,9 0.0527 | groove 3+3+2 (tresillo) sur tambours sur cadre, luth grave en ostinato, col legno, vielle à bourdon, appels de cor, cluster de seconde mineure aiguë ; moins dense que le boss, casse la répétition des combats |

## 4. Météo séparée (`www/audio/`)

| Fichier | Durée | Débit | Poids | LUFS | Crête | Raccord | Contenu |
|---|---|---|---|---:|---:|---|---|
| `amb_wind_loop.mp3` | 24.000 s (1058400 éch.) | 96 kbps | 288705 o (281.9 Ko) | -16.4 | 0.560 | saut 0.0102 ≤ p99,9 0.0744 | lit de vent **seul** (aucune pluie, aucun tonnerre) : souffle large, rafales lentes, sifflement léger, grave ; boucle 24,000 s mono |
| `amb_thunder_1.mp3` | 5.851 s (258042 éch.) | 96 kbps | 70844 o (69.2 Ko) | -14.6 | 0.846 | — | claquement sec proche (arcs de retour) puis roulement ; aucune pluie en fond |
| `amb_thunder_2.mp3` | 6.642 s (292909 éch.) | 96 kbps | 80561 o (78.7 Ko) | -16.5 | 0.787 | — | coup moyen : claquement adouci, roulement ; aucune pluie en fond |
| `amb_thunder_3.mp3` | 7.188 s (316992 éch.) | 96 kbps | 87144 o (85.1 Ko) | -19.5 | 0.787 | — | lointain : grondement roulant sans attaque ; aucune pluie en fond |
| `amb_thunder_4.mp3` | 6.546 s (288690 éch.) | 96 kbps | 79307 o (77.4 Ko) | -22.5 | 0.448 | — | très lointain : grondement sourd ; aucune pluie en fond |

Tonnerre : géométrie d’un canal tortueux en 3D (marche aléatoire de ~4 km + ramifications), chaque segment émet une onde en N arrivant à (distance − distance mini) / 343 m/s, amplitude 1/d et absorption de l’air par tranches de distance, échos de collines. Les LUFS décroissent de v1 à v4 (-14,6 -> -22,5) **volontairement** : la variante code la distance.

## 5. Voix PNJ et cris de bêtes — 60 one-shots (MP3 mono 64 kbps, < 25 000 o)

Synthèse source-filtre : source glottale à impulsions (gigue, scintillement, sous-harmoniques = voix éraillée, aspiration), formants résonants fondus de voyelle en voyelle, contours de hauteur lissés, souffle ; aucun mot (seulement des interjections du type « ha », « hé », « oh »). Voix de femme : hauteur ×1,85 et formants ×1,16 (convention `npc_look.js` : `sex` 1 = femme).

| Clé (`_1.._4`) | Durées | Poids max | LUFS (min…max) | Crête max |
|---|---|---:|---|---:|
| `npc_m_effort` — homme, effort / attaque (hah, hngh, rrâh, hup) | 0.66 / 0.69 / 0.92 / 0.63 s | 7940 o | -19.4 … -19.4 | 0.668 |
| `npc_m_pain` — homme, douleur / coup reçu (ah, ugh, aargh, nngh-ha) | 0.81 / 0.65 / 1.12 / 0.95 s | 9403 o | -18.4 … -18.4 | 0.752 |
| `npc_m_alert` — homme, alerte / interpellation (hé, oh, ho-ho, hep) | 1.00 / 1.05 / 1.23 / 0.80 s | 10239 o | -18.5 … -18.4 | 0.715 |
| `npc_f_effort` — femme, effort | 0.67 / 0.75 / 0.91 / 0.65 s | 7731 o | -19.4 … -19.4 | 0.581 |
| `npc_f_pain` — femme, douleur | 0.85 / 0.67 / 1.10 / 0.94 s | 9403 o | -18.5 … -18.4 | 0.641 |
| `npc_f_alert` — femme, alerte | 0.98 / 1.11 / 1.24 / 0.80 s | 10448 o | -18.5 … -18.4 | 0.626 |
| `beast_wolf` — loup : grognements, aboiement grogné, claquement de mâchoire (hurlements = bloc 4 `amb_wolf_howl`) | 1.30 / 0.90 / 1.20 / 1.60 s | 13373 o | -18.5 … -18.4 | 0.857 |
| `beast_boar` — sanglier : grognements nasaux, cri de charge, souffle | 0.90 / 0.68 / 0.75 / 1.00 s | 8567 o | -18.6 … -18.4 | 0.836 |
| `beast_bear` — ours : rugissement, grondement, souffles de menace, rugissement long | 2.00 / 1.30 / 1.07 / 1.70 s | 16508 o | -17.6 … -17.4 | 0.852 |
| `beast_stag` — cerf : brame, brames saccadés, aboiement d’alarme, grondement | 2.20 / 1.67 / 0.69 / 1.60 s | 18180 o | -19.0 … -18.4 | 0.846 |
| `beast_hound` — chien : aboiements, grognement, gémissement | 0.44 / 0.87 / 1.00 / 0.90 s | 8567 o | -18.4 … -18.4 | 0.740 |
| `beast_horse` — cheval : hennissement, souffles, ébrouement, petit hennissement grave | 1.90 / 0.80 / 0.80 / 0.90 s | 15672 o | -18.4 … -18.4 | 0.827 |
| `beast_rat` — rat : couinements, griffes | 0.43 / 0.33 / 0.53 / 1.00 s | 8567 o | -22.6 … -22.4 | 0.370 |
| `beast_crow` — corbeau : 1 à 4 croassements (remplace la synthèse « crow » d’audio_amb) | 1.44 / 1.89 / 0.99 / 2.33 s | 19225 o | -19.4 … -19.4 | 0.801 |
| `beast_wyrm` — wyrm / grande bête des marais : râle très grave, gorge humide | 2.90 / 3.05 / 2.76 / 2.90 s | 24867 o | -16.6 … -16.4 | 0.859 |

Liste vérifiée dans le code : `explore.js` BEASTS = wolf, boar, bear, stag, wyrm, rat, crow, eel ; `asset_manifest.js` beast_hound, beast_horse, ambient_crow, ambient_rat. L’anguille (`eel`) reste muette (sous l’eau) ; le bétail `LIVESTOCK` (poule, chèvre, mouton, cochon, vache, abeille) n’a ni modèle ni placement : non produit (voir §8).

## 6. SFX de gameplay — 36 one-shots (MP3 mono 64 kbps, < 25 000 o)

| Clé (`_1.._4`) | Durées | Poids max | LUFS (min…max) | Crête max |
|---|---|---:|---|---:|
| `coin` — pièces qui tombent et rebondissent (1, 2, 3 pièces) ; 4 = bourse qui tombe | 0.65 / 0.71 / 0.82 / 0.72 s | 7104 o | -20.6 … -20.4 | 0.497 |
| `forge` — enclume : frappe, double frappe, métal rouge + étincelles, trempe (sifflement + bouillonnement) | 1.38 / 1.44 / 1.32 / 2.50 s | 20479 o | -17.5 … -17.1 | 0.872 |
| `loot_search` — fouille : étoffe, sac, bois/os déplacés, petits objets | 1.10 / 1.40 / 1.00 / 1.49 s | 12328 o | -21.1 … -21.0 | 0.476 |
| `chest_open` — coffre : loquet, charnière qui grince, couvercle qui bute ; 2 et 4 avec serrure/clé, 3 avec poussière | 1.58 / 1.70 / 1.87 / 1.60 s | 15463 o | -19.4 … -19.4 | 0.810 |
| `quest_done` — stinger 80 BPM ré mineur : 1 cloche + accord Dm, 2 luth ré-fa-la-ré, 3 chœur sombre + cloche, 4 récompense majeure (tierce picarde Ré majeur, timbale) | 2.93 / 3.02 / 2.83 / 2.77 s | 24658 o | -17.5 … -17.5 | 0.833 |
| `trap` — 1 collet (corde + branche), 2 piège à mâchoires (acier + ressort), 3 fosse / assommoir (bois qui cède, chute, terre), 4 fil à clochette | 0.66 / 1.07 / 1.09 / 1.73 s | 14418 o | -17.5 … -16.5 | 0.854 |
| `sleep` — repos : expiration + couverture, bâillement, harpe descendante + braises, nappe grave qui s’éteint | 2.80 / 2.78 / 2.61 / 3.00 s | 24449 o | -21.5 … -21.3 | 0.451 |
| `parry` — lame contre lame : sonnerie aiguë longue, 2 et 4 avec glissement « shhing », 3 double contact — distinct de `clash` | 1.21 / 1.20 / 1.27 / 1.26 s | 10656 o | -16.5 … -16.4 | 0.848 |
| `block_shield` — bouclier de bois cerclé de fer : coup sourd du bois + cerclage/umbo + rivets, 4 avec recul contre l’épaule — distinct de `clash` | 1.02 / 1.07 / 0.94 / 1.07 s | 8985 o | -17.8 … -16.1 | 0.892 |

Normalisation : trim du silence, micro-fondus, gain vers une cible LUFS par famille (pièces -20, fouille -21, repos -21, coffre -19, forge/quête -17, piège/parade -16, bouclier -15) + limiteur, crête décodée ≤ 0,90. Les impacts très transitoires (`block_shield`, `trap_1`) restent 1 à 3 LU sous leur cible quand le limiteur protège la crête : c’est voulu (aucun écrasement).

## 7. VFX (`www/textures/`)

| Fichier | Dimensions | Poids / budget | Bords alpha 0 | Détail |
|---|---|---|---|---|
| `vfx_flip_sparks.webp` | 256×256 RGBA | 20920 o / 25600 o | oui (16 cellule(s)) | flipbook 4×4 de 64 px (ordre ligne par ligne, frame 0 en haut à gauche, comme `vfx3d.js`) : éclair de contact puis gerbe de traits incandescents (blanc -> jaune -> orange -> rouge sombre) qui retombent et refroidissent ; pour blending additif ; alpha moyen par frame [7.7, 12.1, 10.8, 9.9, 9.8, 8.8, 7.4, 5.9, 4.5, 3.0, 2.1, 1.5, 1.0, 0.3, 0.1, 0.0] |
| `vfx_flip_lightning.webp` | 256×256 RGBA | 16410 o / 25600 o | oui (16 cellule(s)) | flipbook 4×4 : arc fractal (canal + ramifications) blanc livide / bleu-gris pâle, frappe, scintillement, re-frappe dans le même canal, rémanence ; saturation des pixels lumineux p95 = 0.217 (pas de néon) ; alpha moyen par frame [0.0, 18.8, 20.9, 11.4, 2.5, 18.5, 15.7, 7.1, 9.6, 5.2, 3.3, 2.2, 1.3, 0.7, 0.3, 0.0] |
| `vfx_fog_mist.webp` | 256×256 RGBA | 10308 o / 25600 o | oui (4 cellule(s)) | atlas 2×2 de 4 nappes de brume (cellules 128 px, UV = ((k%2)/2, ⌊k/2⌋/2)), gris-bleu froid, alpha ≤ 0,6, bords fondus ; blending normal, pour `weather === 1` |
| `marker_quest_available.webp` | 128×128 RGBA | 3332 o / 15360 o | oui (1 cellule(s)) | quête disponible : losange d’or vieilli sur émail noir, épée pointe en bas + grenat (lecture « ! » sans glyphe) |
| `marker_quest_turnin.webp` | 128×128 RGBA | 4922 o / 15360 o | oui (1 cellule(s)) | quête à rendre : sceau de cire sang-de-bœuf, anneau d’or, rune en chevron |
| `marker_interact.webp` | 128×128 RGBA | 4178 o / 15360 o | oui (1 cellule(s)) | interaction / parler : médaillon de fer sombre cerclé d’or, trois perles d’or |

WebP avec perte (qualité 90, alpha 100, qualité baissée automatiquement si le budget l’exige — inutile ici). Comme pour les flipbooks du bloc 1, un peu de couleur subsiste sous alpha 0 (compression) : sans effet en blending additif ou en alpha prémultiplié par le shader ; marqueurs : < 440 px concernés, invisibles.

## 8. Notes d’intégration pour Claude (rien n’est branché : c’est à coder)

**Chargement et RAM.** Ces fichiers vont dans `www/audio/` et `www/textures/` sous ces noms exacts. `audio.js` garde tout buffer décodé dans `A.buf` pour toujours : charger les boucles de lieu à l’approche (≈ 25 m), les libérer (`A.buf.delete(url)`) 30 s après la sortie, et ne charger `music_boss_stem` qu’au début d’un combat de boss. Précharger les one-shots d’une famille avant usage (comme `unlock()` le fait pour `amb_owl` / `amb_wolf_howl`), sinon le **premier** appel d’une clé inconnue de `SYN` joue le bip de repli `ui_tap` (audio.js l.55-58) : ajouter les nouvelles clés au préchargement ou une entrée `SYN` silencieuse.

**Variantes.** Tous les one-shots sont en `_1.._4` : `voice()` fonctionne tel quel (pas de 404, B13 ne les concerne pas). `voice()` tire la variante au hasard : c’est voulu pour voix, bêtes, pièces, forge, fouille, coffre, sommeil, parade, bouclier. Pour `trap` (1 collet, 2 mâchoires, 3 fosse/assommoir, 4 fil à clochette = `TRAPS` de data_world.js), `amb_thunder` (1 proche … 4 lointain) et `quest_done_4` (récompense majeure), ajouter une lecture de variante imposée (ex. `playVariant(key, v, x, y, z)`) ou accepter le hasard.

**Ambiances de lieux** (D2 : audio.js reste le moteur, audio_amb.js la logique). Détecteur de lieu (LOCATIONS, SITES) -> clé : `tavern`→`amb_loc_tavern`, `tavern_port`→`amb_loc_port` (+ `amb_loc_tavern` à -12 dB), `smithy`, `mill`, `market`, `temple`, `barracks`, `prison`, `stable`, `cemetery` -> même nom ; `settle_sites` `inn`→`amb_loc_inn`, `lumber`→`amb_loc_lumber`, `shrine`→`amb_loc_shrine`, `bandit`→`amb_loc_bandit`. Sans fichier dédié : `bathhouse`, `herbalist` (rien, ou `amb_loc_temple` à -10 dB), `black_market` (`amb_loc_bandit` à -8 dB). Fondu 2 s comme `setZoneAmbience`, gain ≈ 0,3 sur le bus Ambiance selon la distance à la porte (plein à < 8 m, nul à 25 m), zone `amb_z*` baissée de moitié pendant ce temps. Attention : `setIndoorMuffle` passe tout `A.amb` à 950 Hz en intérieur ; dans la taverne / le temple / la prison, la boucle du lieu doit passer **hors** de ce filtre (bus séparé) sinon elle sera étouffée.

**Météo (B15).** `amb_rain` seulement si `weather === 2 || weather === 3`. `amb_wind_loop` en boucle sur le même bus : gain 0,06 par temps clair en zones 4-5, 0,15 brouillard (`weather === 1`), 0,25 neige (4), 0,2 sous la pluie. Orage (`weather === 3`) : toutes les 8 à 25 s, flash (`vfx_flip_lightning` en grand billboard à 60-150 m + bouffée de lumière dans `gfx_lighting.js`), puis `amb_thunder_v` avec un retard = distance / 343 m/s (v1 < 0,3 s ; v2 ≈ 1 s ; v3 3-5 s ; v4 6-10 s, sans éclair visible si v4).

**Musique.** `music_boss_stem` et `music_combat_var_stem` partagent la grille des deux stems existants : les démarrer au même `t0` (ou à l’offset `(currentTime − t0) % 24`) et faire le fondu enchaîné 1,5 s comme `setCombatMusic`. Boss : explore -> 0, combat -> 0,4, boss -> 1. Variante : alterner `music_combat_stem` / `music_combat_var_stem` d’un combat à l’autre.

**Voix et bêtes.** `playAt('npc_' + (sex ? 'f' : 'm') + '_pain', …)` sur dégâts reçus (dmg > 0) ; `_effort` sur 1 attaque sur 3 ; `_alert` quand `threat_fx` passe en alerte / poursuite et sur `guards_called` (B31). Limiter à 1 voix par PNJ toutes les 2 s et 3 voix simultanées. Bêtes : `playAt('beast_' + kind, …)` à l’aggro, à l’attaque et à la blessure (clé = asset `beast_<kind>`) ; `audio_amb.js` : `SHOTS.crow = 'beast_crow'` (retire le croassement synthétisé).

**Combat (B16).** Quand `dmg === 0` ou évènement `{ t: 'block' }` (combat_guard.js l.39) : jouer `block_shield` si un bouclier est équipé, sinon `parry`, + `vfx_flip_sparks` au point de contact (petit billboard, 0,6-0,9 m, 0,4 s), **sans** sang ni son de coup ; garder `clash` pour les autres chocs. Coup réussi : `hit_blade` / `hit_armor` (bloc 3) selon l’arme et l’armure.

**Gameplay.** `coin` : achat, vente, butin d’or (et `SOUND_MANIFEST.coin` → `url: './audio/coin_1.mp3'` si on garde native_bridge) ; `forge` : action d’artisanat dans crafting.js / ui_craft.js (`forge_4` = trempe en fin de recette métal) ; `loot_search` : fouille d’un cadavre ou d’un conteneur (ui_loot.js) ; `chest_open` : émetteur `chest` d’interact.js ; `quest_done` : évènement `quest_done` (B31) avec un toast ; `trap` : déclenchement d’un TRAPS ; `sleep` : coucher / repos (avec le fondu au noir), `wake` reste la synthèse de native_bridge.

**VFX.** Ajouter à vfx3d.js : `FLIP_EL = { fire: 0, frost: 1, shadow: 2, grisou: 3, blood: 4, sparks: 5, lightning: 6 }`, `buildImageAtlas(FLIP_FILES, 7, 1, 256)` et, dans `PART_FS`, `uElMask[7]` et la division `/ 7.` au lieu de `/ 5.`. Brume : 6 à 12 plans ou billboards autour de la caméra quand `weather === 1`, `NormalBlending`, `depthWrite: false`, opacité 0,25-0,5, dérive lente, une cellule de l’atlas par plan. Marqueurs : `threat_fx.js` affiche aujourd’hui « ! » / « ? » en texte CSS (`.thr-m`) ; utiliser `background-image: url(./textures/marker_*.webp)` (32-40 px, `background-size: contain`), `marker_quest_available` pour une quête à prendre, `marker_quest_turnin` pour une quête à rendre, `marker_interact` pour un PNJ avec qui parler ; garder la couleur rouge actuelle des menaces pour les alertes.

**À tester sur iPhone (WKWebView).** Bouclage gapless des boucles MP3 (en-tête LAME/Xing présent, raccord vérifié en décodage FFmpeg ; pas encore sur appareil) ; nombre de voix simultanées (`A.voices > 18`).

## 9. Ce qui n’est PAS produit (à signaler, sous réserve de feu vert)

- Ambiances dédiées pour `bathhouse` (thermes), `herbalist` (herboriste) et `black_market` (marché noir) : non demandées dans la liste de Guillaume ; repli proposé en §8.
- Cris du bétail `LIVESTOCK` (poule, chèvre, mouton, cochon, vache, abeille) : aucun modèle ni placement dans le jeu aujourd’hui.
- Voix d’enfant, barks de mort, voix de boss : non demandés.

## 10. Fichiers et reproduction

- Scripts (`scripts/`) : `b5_common.py` (outils, encodage), `synth_amb_b5.py` (14 lieux, vent, tonnerre), `synth_music_b5.py`, `synth_voice_b5.py`, `synth_sfx_b5.py`, `gen_vfx_b5.py`, `verify_bloc5.py`, `make_planche_b5.py`, `make_spectro_b5.py`, `make_rapport_b5.py`. Déterministes (graine = crc32 du nom).
- WAV sources float32 : `/workspace/enchantia/audio_src/bloc5/` (hors livrables).
- Relancer : `cd livrables/bloc5/scripts && for s in synth_amb_b5 synth_music_b5 synth_voice_b5 synth_sfx_b5 gen_vfx_b5 make_planche_b5 make_spectro_b5 verify_bloc5 make_rapport_b5; do PYTHONDONTWRITEBYTECODE=1 /workspace/enchantia/audio_src/.venv/bin/python $s.py; done`
