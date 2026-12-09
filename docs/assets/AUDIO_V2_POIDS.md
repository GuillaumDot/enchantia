# Poids audio V1 → V2 (www/audio/, 93 fichiers, noms inchangés)

Tailles en Ko (1 Ko = 1000 octets) ; pour les clés à 4 variantes : plage min–max des 4 fichiers ; « Σ » = somme des fichiers de la clé.
Budgets : SFX mono 64 kbps < 25 Ko ; stems/ambiances stéréo 96 kbps < 350 Ko ; dossier < 12 Mo. **Aucun dépassement.**

## Banque alignée sur le code (13 clés × 4 variantes)

| Clé | V1 (Ko) | V2 (Ko) | Σ V1 | Σ V2 | corr. max V1 | corr. max V2 |
|---|---|---|---|---|---|---|
| `step_grass` | 2.9–3.1 | 3.3–4.2 | 11.9 | 15.7 | 0.23 | 0.24 |
| `step_mud` | 3.3–4.0 | 3.8–6.1 | 14.4 | 19.8 | 0.67 | 0.15 |
| `step_stone` | 2.3–2.5 | 3.1–5.6 | 9.4 | 16.5 | 0.58 | 0.20 |
| `step_water` | 3.6–4.2 | 4.4–6.5 | 15.9 | 21.5 | 0.55 | 0.14 |
| `step_snow` | 2.7–3.3 | 3.3–4.6 | 11.7 | 16.1 | 0.13 | 0.22 |
| `step_wood` | 4.2–4.6 | 2.3–6.1 | 17.8 | 18.8 | 0.59 | 0.09 |
| `hit` | 3.1–4.8 | 3.1–6.7 | 16.3 | 18.4 | 0.50 | 0.11 |
| `crit` | 6.5–7.5 | 7.5–8.4 | 29.0 | 32.2 | 0.65 | 0.08 |
| `miss` | 3.6–4.0 | 3.1–5.0 | 15.2 | 15.9 | 0.13 | 0.07 |
| `clash` | 7.9 | 5.0–8.4 | 31.8 | 28.0 | 0.19 | 0.10 |
| `bow_shot` | 4.0–4.4 | 2.9–5.2 | 17.1 | 16.3 | 0.38 | 0.17 |
| `arrow_impact` | 3.8–4.4 | 3.6–5.2 | 16.7 | 16.5 | 0.61 | 0.21 |
| `wood_break` | 7.9–9.8 | 6.7–10.9 | 35.5 | 35.3 | 0.58 | 0.09 |
| **Total** | | | **242.8** | **271.0** | | |

## Banque réserve — clés à 4 variantes

| Clé | V1 (Ko) | V2 (Ko) | Σ V1 | Σ V2 | corr. max V1 | corr. max V2 |
|---|---|---|---|---|---|---|
| `step_cobble` | 4.0–4.6 | 3.3–6.9 | 16.9 | 19.2 | 0.10 | 0.12 |
| `hit_blade` | 3.6–4.4 | 3.1–5.2 | 16.3 | 16.3 | 0.69 | 0.10 |
| `hit_armor` | 4.6–5.2 | 4.0–7.5 | 19.8 | 21.7 | 0.33 | 0.09 |
| `hit_crit_dismember` | 7.3–7.7 | 7.9–9.2 | 30.3 | 33.9 | 0.15 | 0.16 |
| `bow_release` | 7.1 | 3.8–7.7 | 28.4 | 24.0 | 0.05 | 0.03 |
| `wood_shatter` | 9.2 | 6.9–11.7 | 36.8 | 38.0 | 0.21 | 0.04 |
| **Total** | | | **148.6** | **153.1** | | |

## Banque réserve — SFX uniques

| Clé | V1 (Ko) | V2 (Ko) | Σ V1 | Σ V2 |
|---|---|---|---|---|
| `door_creak` | 15.9 | 15.9 | 15.9 | 15.9 |
| `spell_fire` | 12.1 | 11.7 | 12.1 | 11.7 |
| `spell_frost` | 12.3 | 12.5 | 12.3 | 12.5 |
| `spell_shadow` | 13.8 | 13.8 | 13.8 | 13.8 |
| `grisou_detonate` | 19.6 | 19.0 | 19.6 | 19.0 |
| `ui_parchment` | 4.4 | 4.4 | 4.4 | 4.4 |
| `ui_iron_click` | 2.3 | 2.3 | 2.3 | 2.3 |
| `ui_heartbeat_low` | 13.4 | 19.6 | 13.4 | 19.6 |
| **Total** | | | **93.8** | **99.3** |

## Stems musicaux (stéréo 96 kbps, 24,000 s, 80 BPM)

| Clé | V1 (Ko) | V2 (Ko) | Σ V1 | Σ V2 |
|---|---|---|---|---|
| `music_explore_stem` | 288.7 | 288.7 | 288.7 | 288.7 |
| `music_combat_stem` | 288.7 | 288.7 | 288.7 | 288.7 |
| **Total** | | | **577.4** | **577.4** |

## Ambiances bouclables (stéréo 96 kbps, 24,000 s)

| Clé | V1 (Ko) | V2 (Ko) | Σ V1 | Σ V2 |
|---|---|---|---|---|
| `amb_z1_village` | 288.7 | 288.7 | 288.7 | 288.7 |
| `amb_z2_marches` | 288.7 | 288.7 | 288.7 | 288.7 |
| `amb_z3_swamp` | 288.7 | 288.7 | 288.7 | 288.7 |
| `amb_z4_ruins` | 288.7 | 288.7 | 288.7 | 288.7 |
| `amb_z5_peaks` | 288.7 | 288.7 | 288.7 | 288.7 |
| `amb_rain_loop` | 288.7 | 288.7 | 288.7 | 288.7 |
| `amb_rain` | 288.7 | 288.7 | 288.7 | 288.7 |
| **Total** | | | **2020.9** | **2020.9** |

## Totaux

| | V1 | V2 |
|---|---|---|
| Fichiers | 93 | 93 |
| Total `www/audio/` | 3.083 Mo | 3.122 Mo |
| Budget | 12 Mo | 12 Mo |
| Marge restante | 8.92 Mo | 8.88 Mo |

Les débits sont constants (CBR 64 / 96 kbps) : le poids dépend donc surtout de la durée. Les SFX V2 sont un peu plus longs (queues de réverbération plus riches, couches de débris), d'où la hausse de quelques Ko par fichier ; les stems et ambiances (durée fixe 24,000 s) restent à 288,7 Ko.

*Corrélation max = plus grande corrélation croisée normalisée (décalage ±10 ms, MP3 décodés) entre deux des 4 variantes d'une clé ; plus c'est bas, plus les variantes sont distinctes. Outil : `audio_src/tools/corr.py`.*
