# Enchantia — Bloc 4 : ambiances sonores (synthèse originale, CC0)

Tout est généré par `scripts/synth_ambiance.py` (numpy/scipy, graines fixes → résultat identique à chaque exécution), encodé en MP3 mono 96 kbps 44,1 kHz via ffmpeg/libmp3lame. Aucun échantillon tiers.

Régénérer : `cd livrables/bloc4 && PYTHONDONTWRITEBYTECODE=1 ../../audio_src/.venv/bin/python scripts/synth_ambiance.py` (options `--only birds|crickets|frogs|wolf|owl`, `--loop-dur 29` (durée des boucles, défaut 29 s), `--wav`, `--no-encode`).

La version livrée est la **V2** (passe « plus naturel » demandée par Guillaume). La V1 (boucles 29 s) est sauvegardée dans `audio_src/bloc4/v1_backup/` (11 MP3 + script + planche).

## Fichiers (V2 livrée) et comparaison V1 → V2

| Fichier | Type | Durée V1 | Poids V1 (o) | Durée V2 | Poids V2 (o) |
|---|---|---|---|---|---|
| amb_birds_day.mp3 | boucle sans couture | 29,000 s | 348 891 | 29,000 s | 348 891 |
| amb_crickets_night.mp3 | boucle sans couture | 29,000 s | 348 891 | 29,000 s | 348 891 |
| amb_frogs.mp3 | boucle sans couture | 29,000 s | 348 891 | 29,000 s | 348 891 |
| amb_wolf_howl_1.mp3 | one-shot | 5,16 s | 62 693 | 5,30 s | 64 574 |
| amb_wolf_howl_2.mp3 | one-shot | 4,67 s | 56 738 | 4,54 s | 55 170 |
| amb_wolf_howl_3.mp3 | one-shot | 5,64 s | 68 336 | 5,48 s | 66 455 |
| amb_wolf_howl_4.mp3 | one-shot | 5,61 s | 68 022 | 5,92 s | 71 784 |
| amb_owl_1.mp3 | one-shot | 3,19 s | 39 183 | 3,66 s | 44 512 |
| amb_owl_2.mp3 | one-shot | 2,18 s | 26 958 | 3,09 s | 37 929 |
| amb_owl_3.mp3 | one-shot | 2,79 s | 34 168 | 3,02 s | 36 989 |
| amb_owl_4.mp3 | one-shot | 3,10 s | 37 929 | 3,13 s | 38 243 |
| **Total** | | | **1 440 700** | | **1 462 329** |

Chaque boucle : 1 278 900 échantillons décodés = source, 348 891 o < 358 400 o (350 Ko). Niveaux V2 : −16,3 à −16,5 LUFS ; crête décodée ≤ 0,85.

## Ce qui change en V2
- **Commun** : réponse impulsionnelle forêt/marais avec réflexions précoces discrètes irrégulières + queue diffuse qui s'assombrit (absorption de l'air) ; absorption des aigus selon la distance (deux passes-bas en cascade) ; lits continus (vent dans les feuilles, bruissements, eau).
- **Oiseaux** : chaque note passe par une résonance de syrinx (formant) + souffle léger + scintillement ; mésange, pigeon et coucou : hauteur, durée, attaque et intervalles tirés au hasard à chaque occurrence ; placement des évènements stratifié (irrégulier mais sans grands trous) ; lit de vent/feuilles + bruissements isolés.
- **Grillons** : impulsions = dents de la râpe excitant la résonance étroite de l'élytre (porteuse 4,2-5 kHz nette) ; chaque individu alterne séries et arrêts, tempo qui dérive, densité globale lentement variable.
- **Grenouilles** : impulsions glottales asymétriques avec alternance pair/impair ; séries d'appels réparties sur la boucle (stratifié), individus qui se taisent selon une densité lente ; lit d'eau ; limiteur doux pour tenir −16 LUFS.
- **Loups** : source glottale à impulsions cycle par cycle (fermeture nette → harmoniques riches), gigue/scintillement, sous-harmonique/rauquement, contour moins lisse, cassures de voix, souffle ; réverbération de vallée (réflexions précoces + queue sombre). Variante 3 = chœur de 3 loups, variante 4 = vieux loup grave très rauque.
- **Chouettes** : hulotte « houuu … hou, hou-houuuu » (v1, v2), long hululement tremblé (v3), « ke-wick » + réponse lointaine (v4) ; timbre creux (formant grave fort, harmonique 2 ≈ −33 à −42 dB contre ≈ −14 dB en V1), amplitude et hauteur légèrement vacillantes.

## Chargement
Les `*_1..4` correspondent au chargeur `voice()` de `audio.js` (`./audio/${clé}_${v}.mp3`, v = 1..4) → `playAt('amb_wolf_howl', …)` / `playAt('amb_owl', …)`. Les trois boucles demandent un bloc `load()` + `loop = true` comme `setZoneAmbience`.

## Limites
- Boucles ramenées de 30 s à 29,000 s (décision du chef de projet) pour passer sous le budget ambiance de 350 Ko.
- Loups : 4,5 à 5,9 s (queue de réverbération comprise) ; loup 4 = 5,92 s, un peu au-dessus des ~5 s visés. Chouettes : 3,0 à 3,7 s (cible 1-2,5 s) à cause de la phrase complète + réverbération.
- Sons mesurés (spectrogrammes, LUFS, couture, corrélations) mais non écoutés par moi : la naturalité reste à valider à l'oreille.
