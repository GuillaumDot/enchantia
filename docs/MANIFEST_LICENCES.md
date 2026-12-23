# MANIFEST DES LICENCES — EAV-5 « VFX & Audio surround complet »

> Voix des êtres : les fichiers `voices_beasts/` de ce pack (`beast_*`, `npc_*`) ne sont plus dans le jeu. Les voix des habitants et les cris des bêtes viennent de `tools/voice_plan.json` (vrais enregistrements, dont des CC-BY et CC-BY-SA : attribution obligatoire), crédités dans `docs/CREDITS_AUDIO.md` et sur l'écran Crédits. Ce manifeste décrit le pack tel qu'il a été livré.

Livrables : `/workspace/enchantia/refonte_v2/audio_vfx_complet/`. Aucun fichier de main, des blocs 1 à 5 ni de refonte_v2/vfx/ n'a été modifié.
Sources vérifiées le 17/12/2026 (licence lue via l'API Commons « LicenseShortName » ou dans le fichier LICENSE de l'archive). **Aucune source CC-BY / CC-BY-SA** : tout est CC0, domaine public ou création originale ; aucune attribution n'est obligatoire (crédits ci-dessous recommandés).

## 1. Banques libres téléchargées

### 1.1 Kenney (CC0 1.0)
| Pack | URL | Récupération | Licence vérifiée |
|---|---|---|---|
| Kenney Impact Sounds 1.0 (130 sons) | https://kenney.nl/assets/impact-sounds | git clone --depth 1 https://github.com/mge372585-png/kenney-audio-packs (commit 72299517), archive officielle kenney_impact-sounds.zip | License.txt de l'archive : « Creative Commons Zero, CC0 » |
| Kenney RPG Audio (50 sons) | https://kenney.nl/assets/rpg-audio | git clone --depth 1 https://github.com/Boyquotes/kenney-rpg-audio-for-godot (commit 22eb79bb) | LICENSE : CC0 1.0 Universal ; page Kenney : « CC0 License » |

Fichiers Kenney utilisés, toujours retravaillés (découpe, filtrage, transposition, superposition avec du procédural) : impactMetal_heavy/medium/light, impactWood_heavy/medium/light, impactMining, impactSoft_medium/heavy, impactPunch_medium/heavy, impactPlate_heavy, impactGlass_light, footstep_grass/concrete/snow/wood ; RPG Audio : knife_slice(_2), draw_knife_1..3, metal_pot_1..3, cloth_1..4, handle_coins(_2). Détail fichier par fichier : §3.

### 1.2 Wikimedia Commons (domaine public / CC0)
| Fichier Commons | Page | Auteur | Licence | Utilisé pour |
|---|---|---|---|---|
| Wolf howls.ogg | https://commons.wikimedia.org/wiki/File%3AWolf_howls.ogg | (non renseigné) | Public domain | voices_beasts/beast_wolf_idle_1..3 ; couche lointaine de weather_ambience/amb_sur_night |
| Yellowstone sound library - Grizzly Bears Roar - 001.mp3 | https://commons.wikimedia.org/wiki/File%3AYellowstone_sound_library_-_Grizzly_Bears_Roar_-_001.mp3 | NPS & MSU Acoustic Atlas / Jennifer Jerrett | Public domain | voices_beasts/beast_bear_alert/attack/hurt/death_1..3 ; couche transposée 0,55× de beast_wyrm_attack/hurt/death |
| Wiehern.ogg | https://commons.wikimedia.org/wiki/File%3AWiehern.ogg | Hü. | Public domain | voices_beasts/beast_horse_alert/attack/hurt_1..3 |
| Chickens demanding food.ogg | https://commons.wikimedia.org/wiki/File%3AChickens_demanding_food.ogg | alys | Public domain | voices_beasts/beast_chicken_idle_1..3 ; poules de weather_ambience/amb_sur_village |
| Hen announcing shes lain an egg.ogg | https://commons.wikimedia.org/wiki/File%3AHen_announcing_shes_lain_an_egg.ogg | alys | Public domain | voices_beasts/beast_chicken_alert_1..3 |
| Hens leaving coop.ogg | https://commons.wikimedia.org/wiki/File%3AHens_leaving_coop.ogg | alys | Public domain | voices_beasts/beast_chicken_attack/hurt/death_1..3 |
| Herd of goats bleating.ogg | https://commons.wikimedia.org/wiki/File%3AHerd_of_goats_bleating.ogg | stephan | Public domain | voices_beasts/beast_goat_idle/alert/attack/hurt/death_1..3 |
| Sheep bleating.ogg | https://commons.wikimedia.org/wiki/File%3ASheep_bleating.ogg | earthcalling | Public domain | voices_beasts/beast_sheep_idle/alert/hurt/death_1..3 |
| Sheep bleat.ogg | https://commons.wikimedia.org/wiki/File%3ASheep_bleat.ogg | Eviatar Bach | CC0 | voices_beasts/beast_sheep_attack_1..3 |
| Rain (1).ogg | https://commons.wikimedia.org/wiki/File%3ARain_%281%29.ogg | ezwa | Public domain | weather_ambience/amb_rain_drizzle |
| Rain against the window.ogg | https://commons.wikimedia.org/wiki/File%3ARain_against_the_window.ogg | cori | Public domain | weather_ambience/amb_rain_downpour, amb_storm |
| Rain and thunder.ogg | https://commons.wikimedia.org/wiki/File%3ARain_and_thunder.ogg | User:Caesar | Public domain | weather_ambience/amb_thunder_near_1..3 (couche grave) |
| Rain and thunder (1).ogg | https://commons.wikimedia.org/wiki/File%3ARain_and_thunder_%281%29.ogg | ezwa | Public domain | weather_ambience/amb_thunder_far_1..3 (couche grave) |
| Gentle breeze and birds singing.ogg | https://commons.wikimedia.org/wiki/File%3AGentle_breeze_and_birds_singing.ogg | ezwa | Public domain | weather_ambience/amb_sur_forest |
| Corner of a sheep field in summer.ogg | https://commons.wikimedia.org/wiki/File%3ACorner_of_a_sheep_field_in_summer.ogg | earthcalling | Public domain | weather_ambience/amb_sur_village |
| Yellowstone sound library - Common Raven - 001.mp3 | https://commons.wikimedia.org/wiki/File%3AYellowstone_sound_library_-_Common_Raven_-_001.mp3 | NPS/David Restivo | Public domain | weather_ambience/amb_sur_forest, amb_sur_ruins |
| Barred Owl, Yellowstone National Park.oga | https://commons.wikimedia.org/wiki/File%3ABarred_Owl%2C_Yellowstone_National_Park.oga | National Park Service | Public domain | weather_ambience/amb_sur_night |

Téléchargés puis **écartés** : « Sound Ideas, COW - SINGLE MOO » (marqué domaine public sur Commons mais issu d'une banque commerciale : licence douteuse, non utilisé), « Aesop-Jones-087 » et « En-uk-wild boar » (parole), « The wind is very strong today.wav » (phrase parlée), « Grizzly Bear vocalizations 001 » (trop faible), « Rain.ogg », « Rain thunder and birds », « Windy breath » (non retenus au mixage).
Freesound / OpenGameArt : non utilisés (téléchargement Freesound soumis à connexion ; les packs Kenney + Commons couvraient le besoin en enregistrements réels).

## 2. Créations procédurales originales (CC0)
Tout ce qui n'a pas de source web est un **design sonore procédural original** généré par scripts/gen_audio_eav5.py + scripts/dsp_eav5.py (numpy, graines déterministes) : synthèse glottale + formants pour les voix humaines (homme, femme, enfant, vieillard) et pour les cris introuvables en CC0 (boar, pig, stag, hound, cow, wyrm, eel, fox, lynx, chamois, ghoul, et états manquants de wolf/bear/horse), bruits filtrés, anneaux métalliques inharmoniques, craquements, gravillons, bulles, vent tournant, grillons, grenouilles, foules babillées placées en binaural, tonnerre (craquement + roulement). Ces fichiers sont versés au **domaine public (CC0 1.0)**.
Les 12 VFX vfx/actions_combat/*.webp sont 100 % procéduraux et originaux (CC0), générés par scripts/gen_vfx_actions_combat.py.

## 3. Fichier par fichier (audio)
| Fichier | Type | Durée (s) | Octets | Source |
|---|---|---|---|---|
| audio/actions/act_anvil_1.mp3 | sfx | 1.386 | 11745 | Kenney Impact Sounds impactMetal_heavy_000 (CC0) + anneau d'enclume procédural |
| audio/actions/act_anvil_2.mp3 | sfx | 1.349 | 11327 | Kenney Impact Sounds impactMetal_heavy_001 (CC0) + anneau d'enclume procédural |
| audio/actions/act_anvil_3.mp3 | sfx | 1.317 | 11118 | Kenney Impact Sounds impactMetal_heavy_002 (CC0) + anneau d'enclume procédural |
| audio/actions/act_anvil_4.mp3 | sfx | 1.312 | 11118 | Kenney Impact Sounds impactMetal_heavy_003 (CC0) + anneau d'enclume procédural |
| audio/actions/act_build_hammer_1.mp3 | sfx | 0.181 | 1923 | Kenney impactWood_medium (CC0) + tintement de clou procédural |
| audio/actions/act_build_hammer_2.mp3 | sfx | 0.183 | 1923 | Kenney impactWood_medium (CC0) + tintement de clou procédural |
| audio/actions/act_build_hammer_3.mp3 | sfx | 0.183 | 2132 | Kenney impactWood_medium (CC0) + tintement de clou procédural |
| audio/actions/act_build_hammer_4.mp3 | sfx | 0.183 | 2132 | Kenney impactWood_medium (CC0) + tintement de clou procédural |
| audio/actions/act_build_saw_1.mp3 | sfx | 1.693 | 14044 | procédural |
| audio/actions/act_build_saw_2.mp3 | sfx | 1.693 | 14044 | procédural |
| audio/actions/act_build_saw_3.mp3 | sfx | 1.693 | 14044 | procédural |
| audio/actions/act_cauldron_bubble_1.mp3 | sfx | 1.6 | 13417 | procédural |
| audio/actions/act_cauldron_bubble_2.mp3 | sfx | 1.6 | 13417 | procédural |
| audio/actions/act_cauldron_bubble_3.mp3 | sfx | 1.554 | 12999 | procédural |
| audio/actions/act_chop_1.mp3 | sfx | 0.25 | 2550 | Kenney impactWood_heavy_000 (CC0) + éclats procéduraux |
| audio/actions/act_chop_2.mp3 | sfx | 0.25 | 2550 | Kenney impactWood_heavy_001 (CC0) + éclats procéduraux |
| audio/actions/act_chop_3.mp3 | sfx | 0.25 | 2550 | Kenney impactWood_heavy_002 (CC0) + éclats procéduraux |
| audio/actions/act_chop_4.mp3 | sfx | 0.25 | 2550 | Kenney impactWood_heavy_003 (CC0) + éclats procéduraux |
| audio/actions/act_climb_grip_stone_1.mp3 | sfx | 0.277 | 2759 | procédural |
| audio/actions/act_climb_grip_stone_2.mp3 | sfx | 0.337 | 3177 | procédural |
| audio/actions/act_climb_grip_stone_3.mp3 | sfx | 0.306 | 2968 | procédural |
| audio/actions/act_climb_grip_stone_4.mp3 | sfx | 0.202 | 2132 | procédural |
| audio/actions/act_climb_grip_wood_1.mp3 | sfx | 0.309 | 2968 | Kenney impactWood_light (CC0) + grincement procédural |
| audio/actions/act_climb_grip_wood_2.mp3 | sfx | 0.307 | 2968 | Kenney impactWood_light (CC0) + grincement procédural |
| audio/actions/act_climb_grip_wood_3.mp3 | sfx | 0.309 | 2968 | Kenney impactWood_light (CC0) + grincement procédural |
| audio/actions/act_climb_grip_wood_4.mp3 | sfx | 0.309 | 2968 | Kenney impactWood_light (CC0) + grincement procédural |
| audio/actions/act_climb_land_1.mp3 | sfx | 0.499 | 4640 | Kenney impactPunch_medium (CC0) + vêtements Kenney RPG cloth (CC0) |
| audio/actions/act_climb_land_2.mp3 | sfx | 0.267 | 2759 | Kenney impactPunch_medium (CC0) + vêtements Kenney RPG cloth (CC0) |
| audio/actions/act_climb_land_3.mp3 | sfx | 0.362 | 3386 | Kenney impactPunch_medium (CC0) + vêtements Kenney RPG cloth (CC0) |
| audio/actions/act_climb_land_4.mp3 | sfx | 0.329 | 3177 | Kenney impactPunch_medium (CC0) + vêtements Kenney RPG cloth (CC0) |
| audio/actions/act_climb_scrape_stone_1.mp3 | sfx | 0.631 | 5685 | procédural |
| audio/actions/act_climb_scrape_stone_2.mp3 | sfx | 0.734 | 6521 | procédural |
| audio/actions/act_climb_scrape_stone_3.mp3 | sfx | 0.837 | 7357 | procédural |
| audio/actions/act_climb_scrape_wood_1.mp3 | sfx | 0.535 | 4849 | procédural |
| audio/actions/act_climb_scrape_wood_2.mp3 | sfx | 0.54 | 4849 | procédural |
| audio/actions/act_climb_scrape_wood_3.mp3 | sfx | 0.535 | 4849 | procédural |
| audio/actions/act_climb_slip_1.mp3 | sfx | 1.101 | 9447 | procédural |
| audio/actions/act_climb_slip_2.mp3 | sfx | 1.079 | 9238 | procédural |
| audio/actions/act_climb_slip_3.mp3 | sfx | 1.097 | 9238 | procédural |
| audio/actions/act_cook_chop_1.mp3 | sfx | 0.316 | 3177 | Kenney impactWood_light (CC0) + Kenney RPG knife_slice (CC0) |
| audio/actions/act_cook_chop_2.mp3 | sfx | 0.378 | 3595 | Kenney impactWood_light (CC0) + Kenney RPG knife_slice (CC0) |
| audio/actions/act_cook_chop_3.mp3 | sfx | 0.316 | 3177 | Kenney impactWood_light (CC0) + Kenney RPG knife_slice (CC0) |
| audio/actions/act_cook_stir_1.mp3 | sfx | 1.407 | 11745 | Kenney RPG metal_pot (CC0) + liquide procédural |
| audio/actions/act_cook_stir_2.mp3 | sfx | 1.01 | 8611 | Kenney RPG metal_pot (CC0) + liquide procédural |
| audio/actions/act_cook_stir_3.mp3 | sfx | 1.067 | 9029 | Kenney RPG metal_pot (CC0) + liquide procédural |
| audio/actions/act_forge_bellows_1.mp3 | sfx | 0.967 | 8402 | procédural |
| audio/actions/act_forge_bellows_2.mp3 | sfx | 1.071 | 9238 | procédural |
| audio/actions/act_forge_bellows_3.mp3 | sfx | 1.165 | 9865 | procédural |
| audio/actions/act_forge_quench_1.mp3 | sfx | 1.595 | 13417 | procédural |
| audio/actions/act_forge_quench_2.mp3 | sfx | 1.9 | 15716 | procédural |
| audio/actions/act_forge_quench_3.mp3 | sfx | 2.197 | 18224 | procédural |
| audio/actions/act_harvest_1.mp3 | sfx | 0.52 | 4640 | procédural |
| audio/actions/act_harvest_2.mp3 | sfx | 0.514 | 4640 | procédural |
| audio/actions/act_harvest_3.mp3 | sfx | 0.518 | 4640 | procédural |
| audio/actions/act_harvest_4.mp3 | sfx | 0.52 | 4640 | procédural |
| audio/actions/act_hoe_dig_1.mp3 | sfx | 0.353 | 3386 | Kenney impactSoft_medium_001 (CC0) + terre procédurale |
| audio/actions/act_hoe_dig_2.mp3 | sfx | 0.297 | 2968 | Kenney impactSoft_medium_002 (CC0) + terre procédurale |
| audio/actions/act_hoe_dig_3.mp3 | sfx | 0.318 | 3177 | Kenney impactSoft_medium_003 (CC0) + terre procédurale |
| audio/actions/act_hoe_dig_4.mp3 | sfx | 0.347 | 3386 | Kenney impactSoft_medium_004 (CC0) + terre procédurale |
| audio/actions/act_log_split_1.mp3 | sfx | 0.534 | 4849 | Kenney impactWood_medium (CC0) + craquement procédural |
| audio/actions/act_log_split_2.mp3 | sfx | 0.537 | 4849 | Kenney impactWood_medium (CC0) + craquement procédural |
| audio/actions/act_log_split_3.mp3 | sfx | 0.55 | 5058 | Kenney impactWood_medium (CC0) + craquement procédural |
| audio/actions/act_mine_1.mp3 | sfx | 0.574 | 5058 | Kenney impactMining_000 (CC0) + gravillons procéduraux |
| audio/actions/act_mine_2.mp3 | sfx | 0.571 | 5058 | Kenney impactMining_001 (CC0) + gravillons procéduraux |
| audio/actions/act_mine_3.mp3 | sfx | 0.535 | 4849 | Kenney impactMining_002 (CC0) + gravillons procéduraux |
| audio/actions/act_mine_4.mp3 | sfx | 0.554 | 5058 | Kenney impactMining_003 (CC0) + gravillons procéduraux |
| audio/actions/act_rock_crumble_1.mp3 | sfx | 0.975 | 8402 | procédural |
| audio/actions/act_rock_crumble_2.mp3 | sfx | 0.987 | 8402 | procédural |
| audio/actions/act_rock_crumble_3.mp3 | sfx | 0.961 | 8193 | procédural |
| audio/actions/act_tree_fall_1.mp3 | sfx | 2.911 | 23866 | procédural + Kenney impactSoft_heavy (CC0) |
| audio/actions/act_tree_fall_2.mp3 | sfx | 2.956 | 24284 | procédural + Kenney impactSoft_heavy (CC0) |
| audio/actions/step_grass_5.mp3 | sfx | 0.185 | 2132 | Kenney footstep_grass_000 (CC0) |
| audio/actions/step_grass_6.mp3 | sfx | 0.186 | 2132 | Kenney footstep_grass_001 (CC0) |
| audio/actions/step_grass_7.mp3 | sfx | 0.187 | 2132 | Kenney footstep_grass_002 (CC0) |
| audio/actions/step_grass_8.mp3 | sfx | 0.188 | 2132 | Kenney footstep_grass_003 (CC0) |
| audio/actions/step_mud_5.mp3 | sfx | 0.203 | 2132 | procédural |
| audio/actions/step_mud_6.mp3 | sfx | 0.189 | 2132 | procédural |
| audio/actions/step_mud_7.mp3 | sfx | 0.183 | 2132 | procédural |
| audio/actions/step_mud_8.mp3 | sfx | 0.188 | 2132 | procédural |
| audio/actions/step_snow_5.mp3 | sfx | 0.261 | 2550 | Kenney footstep_snow_004 (CC0) + crissement procédural |
| audio/actions/step_snow_6.mp3 | sfx | 0.258 | 2550 | Kenney footstep_snow_004 (CC0) + crissement procédural |
| audio/actions/step_snow_7.mp3 | sfx | 0.261 | 2759 | Kenney footstep_snow_004 (CC0) + crissement procédural |
| audio/actions/step_snow_8.mp3 | sfx | 0.258 | 2550 | Kenney footstep_snow_004 (CC0) + crissement procédural |
| audio/actions/step_stone_5.mp3 | sfx | 0.118 | 1505 | Kenney footstep_concrete_000 (CC0) + grain |
| audio/actions/step_stone_6.mp3 | sfx | 0.137 | 1714 | Kenney footstep_concrete_001 (CC0) + grain |
| audio/actions/step_stone_7.mp3 | sfx | 0.061 | 1087 | Kenney footstep_concrete_002 (CC0) + grain |
| audio/actions/step_stone_8.mp3 | sfx | 0.096 | 1296 | Kenney footstep_concrete_003 (CC0) + grain |
| audio/actions/step_water_5.mp3 | sfx | 0.307 | 2968 | procédural |
| audio/actions/step_water_6.mp3 | sfx | 0.298 | 2968 | procédural |
| audio/actions/step_water_7.mp3 | sfx | 0.334 | 3177 | procédural |
| audio/actions/step_water_8.mp3 | sfx | 0.324 | 3177 | procédural |
| audio/actions/step_wood_5.mp3 | sfx | 0.248 | 2550 | Kenney footstep_wood_000 (CC0) |
| audio/actions/step_wood_6.mp3 | sfx | 0.247 | 2550 | Kenney footstep_wood_001 (CC0) |
| audio/actions/step_wood_7.mp3 | sfx | 0.246 | 2550 | Kenney footstep_wood_002 (CC0) |
| audio/actions/step_wood_8.mp3 | sfx | 0.253 | 2550 | Kenney footstep_wood_003 (CC0) |
| audio/combat/arrow_whiz_1.mp3 | sfx | 0.277 | 2759 | procédural |
| audio/combat/arrow_whiz_2.mp3 | sfx | 0.274 | 2759 | procédural |
| audio/combat/arrow_whiz_3.mp3 | sfx | 0.277 | 2759 | procédural |
| audio/combat/beast_bite_1.mp3 | sfx | 0.212 | 2341 | procédural + Kenney impactPunch_medium (CC0) |
| audio/combat/beast_bite_2.mp3 | sfx | 0.22 | 2341 | procédural + Kenney impactPunch_medium (CC0) |
| audio/combat/beast_bite_3.mp3 | sfx | 0.21 | 2341 | procédural + Kenney impactPunch_medium (CC0) |
| audio/combat/beast_bite_4.mp3 | sfx | 0.219 | 2341 | procédural + Kenney impactPunch_medium (CC0) |
| audio/combat/beast_charge_1.mp3 | sfx | 1.798 | 14880 | procédural |
| audio/combat/beast_charge_2.mp3 | sfx | 1.798 | 14880 | procédural |
| audio/combat/beast_charge_3.mp3 | sfx | 1.798 | 14880 | procédural |
| audio/combat/beast_claw_1.mp3 | sfx | 0.197 | 2132 | procédural |
| audio/combat/beast_claw_2.mp3 | sfx | 0.195 | 2132 | procédural |
| audio/combat/beast_claw_3.mp3 | sfx | 0.197 | 2132 | procédural |
| audio/combat/beast_claw_4.mp3 | sfx | 0.199 | 2132 | procédural |
| audio/combat/bow_draw_1.mp3 | sfx | 0.7 | 6103 | procédural |
| audio/combat/bow_draw_2.mp3 | sfx | 0.7 | 6103 | procédural |
| audio/combat/bow_draw_3.mp3 | sfx | 0.7 | 6103 | procédural |
| audio/combat/crit_5.mp3 | sfx | 0.6 | 5267 | Kenney impactPunch_heavy (CC0) + infra et craquement procéduraux |
| audio/combat/crit_6.mp3 | sfx | 0.6 | 5267 | Kenney impactPunch_heavy (CC0) + infra et craquement procéduraux |
| audio/combat/crit_7.mp3 | sfx | 0.6 | 5267 | Kenney impactPunch_heavy (CC0) + infra et craquement procéduraux |
| audio/combat/crit_8.mp3 | sfx | 0.6 | 5267 | Kenney impactPunch_heavy (CC0) + infra et craquement procéduraux |
| audio/combat/dodge_roll_1.mp3 | sfx | 0.738 | 6521 | Kenney RPG cloth (CC0) + roulade procédurale |
| audio/combat/dodge_roll_2.mp3 | sfx | 0.74 | 6521 | Kenney RPG cloth (CC0) + roulade procédurale |
| audio/combat/dodge_roll_3.mp3 | sfx | 0.739 | 6521 | Kenney RPG cloth (CC0) + roulade procédurale |
| audio/combat/dodge_roll_4.mp3 | sfx | 0.738 | 6521 | Kenney RPG cloth (CC0) + roulade procédurale |
| audio/combat/guard_break_1.mp3 | sfx | 0.461 | 4222 | Kenney impactPlate_heavy + impactWood_heavy (CC0) + procédural |
| audio/combat/guard_break_2.mp3 | sfx | 0.458 | 4222 | Kenney impactPlate_heavy + impactWood_heavy (CC0) + procédural |
| audio/combat/guard_break_3.mp3 | sfx | 0.503 | 4640 | Kenney impactPlate_heavy + impactWood_heavy (CC0) + procédural |
| audio/combat/guard_break_4.mp3 | sfx | 0.461 | 4222 | Kenney impactPlate_heavy + impactWood_heavy (CC0) + procédural |
| audio/combat/hit_axe_1.mp3 | sfx | 0.532 | 4849 | Kenney impactPunch_heavy (CC0) + Kenney RPG knife_slice (CC0) + procédural |
| audio/combat/hit_axe_2.mp3 | sfx | 0.428 | 4013 | Kenney impactPunch_heavy (CC0) + Kenney RPG knife_slice (CC0) + procédural |
| audio/combat/hit_axe_3.mp3 | sfx | 0.535 | 4849 | Kenney impactPunch_heavy (CC0) + Kenney RPG knife_slice (CC0) + procédural |
| audio/combat/hit_axe_4.mp3 | sfx | 0.428 | 4013 | Kenney impactPunch_heavy (CC0) + Kenney RPG knife_slice (CC0) + procédural |
| audio/combat/hit_blade_5.mp3 | sfx | 0.225 | 2341 | Kenney impactPunch_medium (CC0) + Kenney RPG draw_knife (CC0) |
| audio/combat/hit_blade_6.mp3 | sfx | 0.271 | 2759 | Kenney impactPunch_medium (CC0) + Kenney RPG draw_knife (CC0) |
| audio/combat/hit_blade_7.mp3 | sfx | 0.241 | 2550 | Kenney impactPunch_medium (CC0) + Kenney RPG draw_knife (CC0) |
| audio/combat/hit_blade_8.mp3 | sfx | 0.226 | 2341 | Kenney impactPunch_medium (CC0) + Kenney RPG draw_knife (CC0) |
| audio/combat/hit_mace_1.mp3 | sfx | 0.42 | 4013 | Kenney impactPunch_heavy + impactPlate_heavy (CC0) + os procédural |
| audio/combat/hit_mace_2.mp3 | sfx | 0.353 | 3386 | Kenney impactPunch_heavy + impactPlate_heavy (CC0) + os procédural |
| audio/combat/hit_mace_3.mp3 | sfx | 0.682 | 6103 | Kenney impactPunch_heavy + impactPlate_heavy (CC0) + os procédural |
| audio/combat/hit_mace_4.mp3 | sfx | 0.358 | 3386 | Kenney impactPunch_heavy + impactPlate_heavy (CC0) + os procédural |
| audio/combat/parry_5.mp3 | sfx | 0.856 | 7357 | Kenney impactMetal_medium_000 (CC0) + résonance de lame procédurale |
| audio/combat/parry_6.mp3 | sfx | 0.852 | 7357 | Kenney impactMetal_medium_001 (CC0) + résonance de lame procédurale |
| audio/combat/parry_7.mp3 | sfx | 0.874 | 7566 | Kenney impactMetal_medium_002 (CC0) + résonance de lame procédurale |
| audio/combat/parry_8.mp3 | sfx | 0.812 | 7148 | Kenney impactMetal_medium_003 (CC0) + résonance de lame procédurale |
| audio/combat/parry_perfect_1.mp3 | sfx | 1.901 | 15716 | Kenney impactMetal_light (CC0) + anneau long et glissé procéduraux |
| audio/combat/parry_perfect_2.mp3 | sfx | 1.812 | 15089 | Kenney impactMetal_light (CC0) + anneau long et glissé procéduraux |
| audio/combat/parry_perfect_3.mp3 | sfx | 2.004 | 16552 | Kenney impactMetal_light (CC0) + anneau long et glissé procéduraux |
| audio/combat/parry_perfect_4.mp3 | sfx | 1.834 | 15298 | Kenney impactMetal_light (CC0) + anneau long et glissé procéduraux |
| audio/combat/swing_axe_1.mp3 | sfx | 0.372 | 3595 | procédural |
| audio/combat/swing_axe_2.mp3 | sfx | 0.374 | 3595 | procédural |
| audio/combat/swing_axe_3.mp3 | sfx | 0.375 | 3595 | procédural |
| audio/combat/swing_mace_1.mp3 | sfx | 0.416 | 3804 | procédural |
| audio/combat/swing_mace_2.mp3 | sfx | 0.42 | 4013 | procédural |
| audio/combat/swing_mace_3.mp3 | sfx | 0.423 | 4013 | procédural |
| audio/combat/swing_sword_1.mp3 | sfx | 0.279 | 2759 | procédural |
| audio/combat/swing_sword_2.mp3 | sfx | 0.275 | 2759 | procédural |
| audio/combat/swing_sword_3.mp3 | sfx | 0.276 | 2759 | procédural |
| audio/combat/swing_sword_4.mp3 | sfx | 0.276 | 2759 | procédural |
| audio/voices_beasts/beast_bear_alert_1.mp3 | voice | 1.419 | 14934 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_alert_2.mp3 | voice | 1.346 | 14150 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_alert_3.mp3 | voice | 1.265 | 13366 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_attack_1.mp3 | voice | 1.466 | 15456 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_attack_2.mp3 | voice | 1.39 | 14673 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_attack_3.mp3 | voice | 1.314 | 13889 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_death_1.mp3 | voice | 1.985 | 20420 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_death_2.mp3 | voice | 1.985 | 20420 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_death_3.mp3 | voice | 1.985 | 20420 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_hurt_1.mp3 | voice | 0.687 | 7620 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_hurt_2.mp3 | voice | 0.683 | 7620 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_hurt_3.mp3 | voice | 0.683 | 7620 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_idle_1.mp3 | voice | 1.373 | 14411 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_idle_2.mp3 | voice | 1.663 | 17285 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_bear_idle_3.mp3 | voice | 1.955 | 20158 | alert/attack/hurt/death : Wikimedia Commons Yellowstone sound library « Grizzly Bears Roar 001 » (NPS & MSU Acoustic Atlas, domaine public) ; idle procédural ; hurt/death mêlés de procédural |
| audio/voices_beasts/beast_boar_alert_1.mp3 | voice | 0.75 | 8142 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_alert_2.mp3 | voice | 0.791 | 8664 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_alert_3.mp3 | voice | 0.716 | 7881 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_attack_1.mp3 | voice | 0.648 | 7097 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_attack_2.mp3 | voice | 0.647 | 7097 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_attack_3.mp3 | voice | 0.644 | 7097 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_death_1.mp3 | voice | 1.707 | 17807 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_death_2.mp3 | voice | 1.65 | 17285 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_death_3.mp3 | voice | 1.824 | 18852 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_hurt_1.mp3 | voice | 0.579 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_hurt_2.mp3 | voice | 0.582 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_hurt_3.mp3 | voice | 0.584 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_idle_1.mp3 | voice | 0.668 | 7358 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_idle_2.mp3 | voice | 1.072 | 11538 | synthèse procédurale originale |
| audio/voices_beasts/beast_boar_idle_3.mp3 | voice | 1.29 | 13628 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_alert_1.mp3 | voice | 0.399 | 4746 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_alert_2.mp3 | voice | 0.399 | 4746 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_alert_3.mp3 | voice | 0.399 | 4746 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_attack_1.mp3 | voice | 0.65 | 7097 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_attack_2.mp3 | voice | 0.65 | 7097 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_attack_3.mp3 | voice | 0.65 | 7097 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_death_1.mp3 | voice | 1.174 | 12322 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_death_2.mp3 | voice | 1.171 | 12322 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_death_3.mp3 | voice | 1.17 | 12322 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_hurt_1.mp3 | voice | 0.485 | 5530 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_hurt_2.mp3 | voice | 0.485 | 5530 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_hurt_3.mp3 | voice | 0.479 | 5530 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_idle_1.mp3 | voice | 0.657 | 7358 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_idle_2.mp3 | voice | 0.664 | 7358 | synthèse procédurale originale |
| audio/voices_beasts/beast_chamois_idle_3.mp3 | voice | 0.663 | 7358 | synthèse procédurale originale |
| audio/voices_beasts/beast_chicken_alert_1.mp3 | voice | 1.362 | 14411 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_alert_2.mp3 | voice | 1.288 | 13628 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_alert_3.mp3 | voice | 1.212 | 12844 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_attack_1.mp3 | voice | 0.569 | 6313 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_attack_2.mp3 | voice | 0.538 | 6052 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_attack_3.mp3 | voice | 0.508 | 5791 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_death_1.mp3 | voice | 0.835 | 8926 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_death_2.mp3 | voice | 0.839 | 9187 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_death_3.mp3 | voice | 0.833 | 8926 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_hurt_1.mp3 | voice | 0.51 | 5791 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_hurt_2.mp3 | voice | 0.486 | 5530 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_hurt_3.mp3 | voice | 0.458 | 5269 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_idle_1.mp3 | voice | 1.251 | 13105 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_idle_2.mp3 | voice | 1.188 | 12583 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_chicken_idle_3.mp3 | voice | 1.117 | 11799 | Wikimedia Commons « Chickens demanding food », « Hen announcing she's lain an egg », « Hens leaving coop » (domaine public, alys) |
| audio/voices_beasts/beast_cow_alert_1.mp3 | voice | 1.477 | 15456 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_alert_2.mp3 | voice | 1.478 | 15456 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_alert_3.mp3 | voice | 1.48 | 15456 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_attack_1.mp3 | voice | 1.175 | 12322 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_attack_2.mp3 | voice | 1.174 | 12322 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_attack_3.mp3 | voice | 1.18 | 12583 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_death_1.mp3 | voice | 2.234 | 23032 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_death_2.mp3 | voice | 2.228 | 23032 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_death_3.mp3 | voice | 2.233 | 23032 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_hurt_1.mp3 | voice | 0.779 | 8403 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_hurt_2.mp3 | voice | 0.779 | 8403 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_hurt_3.mp3 | voice | 0.781 | 8403 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_idle_1.mp3 | voice | 1.08 | 11538 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_idle_2.mp3 | voice | 1.077 | 11538 | synthèse procédurale originale |
| audio/voices_beasts/beast_cow_idle_3.mp3 | voice | 1.078 | 11538 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_alert_1.mp3 | voice | 0.7 | 7620 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_alert_2.mp3 | voice | 0.7 | 7620 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_alert_3.mp3 | voice | 0.7 | 7620 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_attack_1.mp3 | voice | 0.49 | 5530 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_attack_2.mp3 | voice | 0.416 | 4746 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_attack_3.mp3 | voice | 0.459 | 5269 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_death_1.mp3 | voice | 1.736 | 18069 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_death_2.mp3 | voice | 1.725 | 18069 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_death_3.mp3 | voice | 1.729 | 18069 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_hurt_1.mp3 | voice | 0.522 | 5791 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_hurt_2.mp3 | voice | 0.541 | 6052 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_hurt_3.mp3 | voice | 0.526 | 6052 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_idle_1.mp3 | voice | 1.272 | 13366 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_idle_2.mp3 | voice | 1.288 | 13628 | synthèse procédurale originale |
| audio/voices_beasts/beast_eel_idle_3.mp3 | voice | 1.291 | 13628 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_alert_1.mp3 | voice | 0.752 | 8142 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_alert_2.mp3 | voice | 0.754 | 8142 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_alert_3.mp3 | voice | 0.758 | 8403 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_attack_1.mp3 | voice | 0.654 | 7358 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_attack_2.mp3 | voice | 0.654 | 7358 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_attack_3.mp3 | voice | 0.653 | 7358 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_death_1.mp3 | voice | 1.189 | 12583 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_death_2.mp3 | voice | 1.189 | 12583 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_death_3.mp3 | voice | 1.189 | 12583 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_hurt_1.mp3 | voice | 0.588 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_hurt_2.mp3 | voice | 0.592 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_hurt_3.mp3 | voice | 0.595 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_idle_1.mp3 | voice | 0.333 | 3962 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_idle_2.mp3 | voice | 0.336 | 3962 | synthèse procédurale originale |
| audio/voices_beasts/beast_fox_idle_3.mp3 | voice | 0.338 | 3962 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_alert_1.mp3 | voice | 1.067 | 11277 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_alert_2.mp3 | voice | 1.068 | 11277 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_alert_3.mp3 | voice | 1.067 | 11277 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_attack_1.mp3 | voice | 0.792 | 8664 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_attack_2.mp3 | voice | 0.793 | 8664 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_attack_3.mp3 | voice | 0.794 | 8664 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_death_1.mp3 | voice | 2.486 | 25644 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_death_2.mp3 | voice | 2.463 | 25383 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_death_3.mp3 | voice | 2.48 | 25383 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_hurt_1.mp3 | voice | 0.746 | 8142 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_hurt_2.mp3 | voice | 0.737 | 8142 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_hurt_3.mp3 | voice | 0.691 | 7620 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_idle_1.mp3 | voice | 1.978 | 20420 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_idle_2.mp3 | voice | 1.985 | 20420 | synthèse procédurale originale |
| audio/voices_beasts/beast_ghoul_idle_3.mp3 | voice | 1.98 | 20420 | synthèse procédurale originale |
| audio/voices_beasts/beast_goat_alert_1.mp3 | voice | 1.15 | 12322 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_alert_2.mp3 | voice | 1.089 | 11538 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_alert_3.mp3 | voice | 1.028 | 11015 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_attack_1.mp3 | voice | 0.95 | 10232 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_attack_2.mp3 | voice | 0.95 | 10232 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_attack_3.mp3 | voice | 0.95 | 10232 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_death_1.mp3 | voice | 1.377 | 14411 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_death_2.mp3 | voice | 1.317 | 13889 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_death_3.mp3 | voice | 1.247 | 13105 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_hurt_1.mp3 | voice | 0.952 | 10232 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_hurt_2.mp3 | voice | 0.905 | 9709 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_hurt_3.mp3 | voice | 0.852 | 9187 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_idle_1.mp3 | voice | 1.148 | 12060 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_idle_2.mp3 | voice | 1.089 | 11538 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_goat_idle_3.mp3 | voice | 1.03 | 11015 | Wikimedia Commons « Herd of goats bleating.ogg » (domaine public) + procédural |
| audio/voices_beasts/beast_horse_alert_1.mp3 | voice | 2.241 | 23032 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_alert_2.mp3 | voice | 2.129 | 21987 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_alert_3.mp3 | voice | 2.009 | 20681 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_attack_1.mp3 | voice | 0.797 | 8664 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_attack_2.mp3 | voice | 0.798 | 8664 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_attack_3.mp3 | voice | 0.799 | 8664 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_death_1.mp3 | voice | 1.713 | 17807 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_death_2.mp3 | voice | 1.724 | 17807 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_death_3.mp3 | voice | 1.715 | 17807 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_hurt_1.mp3 | voice | 1.01 | 10754 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_hurt_2.mp3 | voice | 0.959 | 10232 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_hurt_3.mp3 | voice | 0.905 | 9709 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_idle_1.mp3 | voice | 0.972 | 10493 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_idle_2.mp3 | voice | 0.982 | 10493 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_horse_idle_3.mp3 | voice | 0.978 | 10493 | alert/attack/hurt : Wikimedia Commons « Wiehern.ogg » (domaine public) ; idle/death procéduraux |
| audio/voices_beasts/beast_hound_alert_1.mp3 | voice | 0.845 | 9187 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_alert_2.mp3 | voice | 0.493 | 5530 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_alert_3.mp3 | voice | 0.843 | 9187 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_attack_1.mp3 | voice | 0.454 | 5269 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_attack_2.mp3 | voice | 0.454 | 5269 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_attack_3.mp3 | voice | 0.455 | 5269 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_death_1.mp3 | voice | 1.383 | 14411 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_death_2.mp3 | voice | 1.385 | 14673 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_death_3.mp3 | voice | 1.386 | 14673 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_hurt_1.mp3 | voice | 0.269 | 3440 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_hurt_2.mp3 | voice | 0.27 | 3440 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_hurt_3.mp3 | voice | 0.273 | 3440 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_idle_1.mp3 | voice | 1.098 | 11799 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_idle_2.mp3 | voice | 1.095 | 11538 | synthèse procédurale originale |
| audio/voices_beasts/beast_hound_idle_3.mp3 | voice | 1.099 | 11799 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_alert_1.mp3 | voice | 1.067 | 11277 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_alert_2.mp3 | voice | 1.056 | 11277 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_alert_3.mp3 | voice | 1.065 | 11277 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_attack_1.mp3 | voice | 0.841 | 9187 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_attack_2.mp3 | voice | 0.839 | 9187 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_attack_3.mp3 | voice | 0.837 | 9187 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_death_1.mp3 | voice | 1.479 | 15456 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_death_2.mp3 | voice | 1.472 | 15456 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_death_3.mp3 | voice | 1.47 | 15456 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_hurt_1.mp3 | voice | 0.392 | 4485 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_hurt_2.mp3 | voice | 0.393 | 4746 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_hurt_3.mp3 | voice | 0.393 | 4746 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_idle_1.mp3 | voice | 1.386 | 14673 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_idle_2.mp3 | voice | 1.384 | 14411 | synthèse procédurale originale |
| audio/voices_beasts/beast_lynx_idle_3.mp3 | voice | 1.383 | 14411 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_alert_1.mp3 | voice | 0.549 | 6313 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_alert_2.mp3 | voice | 0.647 | 7097 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_alert_3.mp3 | voice | 0.558 | 6313 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_attack_1.mp3 | voice | 0.508 | 5791 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_attack_2.mp3 | voice | 0.508 | 5791 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_attack_3.mp3 | voice | 0.512 | 5791 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_death_1.mp3 | voice | 1.576 | 16501 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_death_2.mp3 | voice | 1.53 | 15979 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_death_3.mp3 | voice | 1.594 | 16762 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_hurt_1.mp3 | voice | 0.69 | 7620 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_hurt_2.mp3 | voice | 0.691 | 7620 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_hurt_3.mp3 | voice | 0.692 | 7620 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_idle_1.mp3 | voice | 0.55 | 6313 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_idle_2.mp3 | voice | 0.987 | 10493 | synthèse procédurale originale |
| audio/voices_beasts/beast_pig_idle_3.mp3 | voice | 1.118 | 11799 | synthèse procédurale originale |
| audio/voices_beasts/beast_sheep_alert_1.mp3 | voice | 0.907 | 9709 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_alert_2.mp3 | voice | 0.86 | 9187 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_alert_3.mp3 | voice | 0.81 | 8926 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_attack_1.mp3 | voice | 0.85 | 9187 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_attack_2.mp3 | voice | 0.85 | 9187 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_attack_3.mp3 | voice | 0.85 | 9187 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_death_1.mp3 | voice | 1.165 | 12322 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_death_2.mp3 | voice | 1.107 | 11799 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_death_3.mp3 | voice | 1.047 | 11277 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_hurt_1.mp3 | voice | 0.763 | 8403 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_hurt_2.mp3 | voice | 0.735 | 8142 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_hurt_3.mp3 | voice | 0.691 | 7620 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_idle_1.mp3 | voice | 0.94 | 10232 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_idle_2.mp3 | voice | 0.893 | 9709 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_sheep_idle_3.mp3 | voice | 0.834 | 8926 | Wikimedia Commons « Sheep bleating.ogg » (domaine public) + « Sheep bleat.ogg » (CC0, Eviatar Bach) + procédural |
| audio/voices_beasts/beast_stag_alert_1.mp3 | voice | 0.23 | 2918 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_alert_2.mp3 | voice | 0.235 | 3179 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_alert_3.mp3 | voice | 0.234 | 2918 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_attack_1.mp3 | voice | 1.284 | 13628 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_attack_2.mp3 | voice | 1.28 | 13628 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_attack_3.mp3 | voice | 1.288 | 13628 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_death_1.mp3 | voice | 1.831 | 19113 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_death_2.mp3 | voice | 1.827 | 18852 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_death_3.mp3 | voice | 1.858 | 19375 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_hurt_1.mp3 | voice | 0.587 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_hurt_2.mp3 | voice | 0.586 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_hurt_3.mp3 | voice | 0.583 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_idle_1.mp3 | voice | 0.582 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_idle_2.mp3 | voice | 0.578 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_stag_idle_3.mp3 | voice | 0.582 | 6575 | synthèse procédurale originale |
| audio/voices_beasts/beast_wolf_alert_1.mp3 | voice | 0.98 | 10493 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_alert_2.mp3 | voice | 0.98 | 10493 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_alert_3.mp3 | voice | 0.982 | 10493 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_attack_1.mp3 | voice | 0.5 | 5791 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_attack_2.mp3 | voice | 0.503 | 5791 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_attack_3.mp3 | voice | 0.503 | 5791 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_death_1.mp3 | voice | 1.691 | 17546 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_death_2.mp3 | voice | 1.686 | 17546 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_death_3.mp3 | voice | 1.689 | 17546 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_hurt_1.mp3 | voice | 0.281 | 3440 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_hurt_2.mp3 | voice | 0.286 | 3440 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_hurt_3.mp3 | voice | 0.289 | 3701 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_idle_1.mp3 | voice | 2.704 | 27734 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_idle_2.mp3 | voice | 2.595 | 26689 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wolf_idle_3.mp3 | voice | 2.448 | 25122 | idle : Wikimedia Commons « Wolf howls.ogg » (domaine public) ; reste procédural |
| audio/voices_beasts/beast_wyrm_alert_1.mp3 | voice | 1.378 | 14411 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_alert_2.mp3 | voice | 1.371 | 14411 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_alert_3.mp3 | voice | 1.376 | 14411 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_attack_1.mp3 | voice | 1.7 | 17807 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_attack_2.mp3 | voice | 1.7 | 17807 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_attack_3.mp3 | voice | 1.7 | 17807 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_death_1.mp3 | voice | 2.541 | 26166 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_death_2.mp3 | voice | 2.54 | 26166 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_death_3.mp3 | voice | 2.533 | 25905 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_hurt_1.mp3 | voice | 0.9 | 9709 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_hurt_2.mp3 | voice | 0.9 | 9709 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_hurt_3.mp3 | voice | 0.9 | 9709 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_idle_1.mp3 | voice | 1.778 | 18591 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_idle_2.mp3 | voice | 1.777 | 18591 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_beasts/beast_wyrm_idle_3.mp3 | voice | 1.777 | 18591 | procédural + couche Grizzly Bears Roar (NPS, domaine public) transposée 0,55× |
| audio/voices_npc/amb_crowd_market.mp3 | loop | 20.6 | 330648 | synthèse vocale formantique originale + Kenney RPG handle_coins (CC0) |
| audio/voices_npc/amb_crowd_tavern.mp3 | loop | 20.6 | 330648 | synthèse vocale formantique originale |
| audio/voices_npc/amb_crowd_village.mp3 | loop | 20.6 | 330648 | synthèse vocale formantique originale |
| audio/voices_npc/npc_c_attack_1.mp3 | voice | 0.722 | 7881 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_attack_2.mp3 | voice | 0.658 | 7358 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_attack_3.mp3 | voice | 0.702 | 7620 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_attack_4.mp3 | voice | 0.66 | 7358 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_death_1.mp3 | voice | 1.145 | 12060 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_death_2.mp3 | voice | 1.456 | 15195 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_death_3.mp3 | voice | 1.256 | 13366 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_death_4.mp3 | voice | 1.436 | 14934 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_effort_1.mp3 | voice | 0.342 | 4224 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_effort_2.mp3 | voice | 0.352 | 4224 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_effort_3.mp3 | voice | 0.341 | 4224 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_effort_4.mp3 | voice | 0.438 | 5007 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_greet_1.mp3 | voice | 0.649 | 7097 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_greet_2.mp3 | voice | 0.645 | 7097 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_greet_3.mp3 | voice | 0.649 | 7097 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_greet_4.mp3 | voice | 0.642 | 7097 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_murmur_1.mp3 | voice | 1.013 | 10754 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_murmur_2.mp3 | voice | 1.357 | 14150 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_murmur_3.mp3 | voice | 0.66 | 7358 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_murmur_4.mp3 | voice | 1.079 | 11538 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_pain_1.mp3 | voice | 0.624 | 6836 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_pain_2.mp3 | voice | 0.466 | 5269 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_pain_3.mp3 | voice | 0.503 | 5791 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_pain_4.mp3 | voice | 0.535 | 6052 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_work_1.mp3 | voice | 0.315 | 3962 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_work_2.mp3 | voice | 0.366 | 4485 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_work_3.mp3 | voice | 0.415 | 4746 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_c_work_4.mp3 | voice | 0.462 | 5269 | synthèse vocale formantique originale (enfant) |
| audio/voices_npc/npc_f_attack_1.mp3 | voice | 0.567 | 6313 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_attack_2.mp3 | voice | 0.735 | 8142 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_attack_3.mp3 | voice | 0.676 | 7358 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_attack_4.mp3 | voice | 0.596 | 6575 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_death_1.mp3 | voice | 1.297 | 13628 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_death_2.mp3 | voice | 1.447 | 15195 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_death_3.mp3 | voice | 1.463 | 15456 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_death_4.mp3 | voice | 1.172 | 12322 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_murmur_1.mp3 | voice | 1.025 | 11015 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_murmur_2.mp3 | voice | 1.333 | 14150 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_murmur_3.mp3 | voice | 0.67 | 7358 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_murmur_4.mp3 | voice | 0.919 | 9971 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_work_1.mp3 | voice | 0.31 | 3701 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_work_2.mp3 | voice | 0.361 | 4224 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_work_3.mp3 | voice | 0.411 | 4746 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_f_work_4.mp3 | voice | 0.46 | 5269 | synthèse vocale formantique originale (femme) |
| audio/voices_npc/npc_m_attack_1.mp3 | voice | 0.781 | 8403 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_attack_2.mp3 | voice | 0.775 | 8403 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_attack_3.mp3 | voice | 0.572 | 6313 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_attack_4.mp3 | voice | 0.708 | 7881 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_death_1.mp3 | voice | 1.464 | 15456 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_death_2.mp3 | voice | 1.444 | 15195 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_death_3.mp3 | voice | 1.182 | 12583 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_death_4.mp3 | voice | 1.443 | 15195 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_murmur_1.mp3 | voice | 1.013 | 10754 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_murmur_2.mp3 | voice | 1.357 | 14150 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_murmur_3.mp3 | voice | 0.759 | 8403 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_murmur_4.mp3 | voice | 0.943 | 10232 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_work_1.mp3 | voice | 0.316 | 3962 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_work_2.mp3 | voice | 0.365 | 4224 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_work_3.mp3 | voice | 0.41 | 4746 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_m_work_4.mp3 | voice | 0.46 | 5269 | synthèse vocale formantique originale (homme) |
| audio/voices_npc/npc_o_attack_1.mp3 | voice | 0.774 | 8403 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_attack_2.mp3 | voice | 0.664 | 7358 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_attack_3.mp3 | voice | 0.606 | 6836 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_attack_4.mp3 | voice | 0.587 | 6575 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_death_1.mp3 | voice | 1.316 | 13889 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_death_2.mp3 | voice | 1.212 | 12844 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_death_3.mp3 | voice | 1.241 | 13105 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_death_4.mp3 | voice | 1.405 | 14673 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_effort_1.mp3 | voice | 0.39 | 4485 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_effort_2.mp3 | voice | 0.393 | 4746 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_effort_3.mp3 | voice | 0.404 | 4746 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_effort_4.mp3 | voice | 0.372 | 4485 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_greet_1.mp3 | voice | 0.648 | 7097 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_greet_2.mp3 | voice | 0.645 | 7097 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_greet_3.mp3 | voice | 0.646 | 7097 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_greet_4.mp3 | voice | 0.646 | 7097 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_murmur_1.mp3 | voice | 0.88 | 9448 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_murmur_2.mp3 | voice | 1.159 | 12322 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_murmur_3.mp3 | voice | 0.742 | 8142 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_murmur_4.mp3 | voice | 0.976 | 10493 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_pain_1.mp3 | voice | 0.512 | 5791 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_pain_2.mp3 | voice | 0.571 | 6313 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_pain_3.mp3 | voice | 0.661 | 7358 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_pain_4.mp3 | voice | 0.569 | 6313 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_work_1.mp3 | voice | 0.314 | 3962 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_work_2.mp3 | voice | 0.361 | 4224 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_work_3.mp3 | voice | 0.411 | 4746 | synthèse vocale formantique originale (vieillard) |
| audio/voices_npc/npc_o_work_4.mp3 | voice | 0.461 | 5269 | synthèse vocale formantique originale (vieillard) |
| audio/weather_ambience/amb_rain_downpour.mp3 | loop | 20.6 | 330648 | Wikimedia Commons « Rain against the window.ogg » (domaine public, cori) + lit de pluie procédural |
| audio/weather_ambience/amb_rain_drizzle.mp3 | loop | 20.6 | 330648 | Wikimedia Commons « Rain (1).ogg » (domaine public, ezwa) + gouttes procédurales |
| audio/weather_ambience/amb_storm.mp3 | loop | 20.6 | 330648 | Wikimedia Commons « Rain against the window.ogg » (domaine public) + tonnerre et vent procéduraux |
| audio/weather_ambience/amb_sur_forest.mp3 | loop | 20.6 | 330648 | Wikimedia Commons « Gentle breeze and birds singing.ogg » (domaine public, ezwa) + « Common Raven 001 » (NPS, domaine public) + procédural |
| audio/weather_ambience/amb_sur_forge.mp3 | loop | 20.6 | 330648 | procédural + Kenney impactMetal_heavy (CC0) |
| audio/weather_ambience/amb_sur_mountain.mp3 | loop | 20.6 | 330648 | procédural |
| audio/weather_ambience/amb_sur_night.mp3 | loop | 20.6 | 330648 | Wikimedia Commons « Barred Owl, Yellowstone National Park.oga » (NPS, domaine public) + « Wolf howls.ogg » (domaine public) + grillons procéduraux |
| audio/weather_ambience/amb_sur_ruins.mp3 | loop | 20.6 | 330648 | procédural + « Common Raven 001 » (NPS, domaine public) |
| audio/weather_ambience/amb_sur_swamp.mp3 | loop | 20.6 | 330648 | procédural (grenouilles formantiques, insectes, bulles) |
| audio/weather_ambience/amb_sur_tavern.mp3 | loop | 20.6 | 330648 | procédural (foule formantique, feu, chopes) + Kenney impactGlass_light / impactWood_light (CC0) |
| audio/weather_ambience/amb_sur_village.mp3 | loop | 20.6 | 330648 | Wikimedia Commons « Corner of a sheep field in summer.ogg », « Chickens demanding food.ogg » (domaine public) + procédural |
| audio/weather_ambience/amb_thunder_far_1.mp3 | stereo_shot | 6.803 | 109966 | procédural + couche Wikimedia Commons « Rain and thunder (1).ogg » (domaine public, ezwa) |
| audio/weather_ambience/amb_thunder_far_2.mp3 | stereo_shot | 6.834 | 110384 | procédural + couche Wikimedia Commons « Rain and thunder (1).ogg » (domaine public, ezwa) |
| audio/weather_ambience/amb_thunder_far_3.mp3 | stereo_shot | 6.791 | 109548 | procédural + couche Wikimedia Commons « Rain and thunder (1).ogg » (domaine public, ezwa) |
| audio/weather_ambience/amb_thunder_near_1.mp3 | stereo_shot | 4.0 | 65244 | procédural + couche Wikimedia Commons « Rain and thunder.ogg » (domaine public, User:Caesar) |
| audio/weather_ambience/amb_thunder_near_2.mp3 | stereo_shot | 4.009 | 65244 | procédural + couche Wikimedia Commons « Rain and thunder.ogg » (domaine public, User:Caesar) |
| audio/weather_ambience/amb_thunder_near_3.mp3 | stereo_shot | 4.007 | 65244 | procédural + couche Wikimedia Commons « Rain and thunder.ogg » (domaine public, User:Caesar) |
| audio/weather_ambience/amb_wind_blizzard.mp3 | loop | 20.6 | 330648 | procédural |
| audio/weather_ambience/amb_wind_breeze.mp3 | loop | 20.6 | 330648 | procédural |
| audio/weather_ambience/amb_wind_cliff.mp3 | loop | 20.6 | 330648 | procédural |
| audio/weather_ambience/amb_wind_gusts.mp3 | loop | 20.6 | 330648 | procédural |

**Bilan** : 521 fichiers audio — 212 construits à partir de sources web CC0 / domaine public (retravaillées), 309 100 % procéduraux originaux.

## 4. Pack EAV-6 « Éléments, perception et travail » (assets v22.2, CC0)
58 MP3 à plat dans `www/audio/` (6 boucles stéréo de 20 s + pad 0,3 s, 52 sons courts mono, 13 familles × 4), **100 % synthèse procédurale originale** (gen_audio_v22_1.py, numpy + LAME, graines déterministes), versés au **domaine public (CC0 1.0)**, aucune attribution requise. Textures, icônes et modèles du même lot (11 textures, 10 icônes UI, 10 modèles .glb) : créations procédurales originales, CC0. Branchement : `audio_files.js` (REAL, LOOP_LEN), `audio_elem.js` ; crédits du jeu : `docs/CREDITS_AUDIO.md` puis `node tools/credits.mjs`.

| Fichier | Type | Durée (s) | Octets | Source |
|---|---|---|---|---|
| audio/amb_fire_bright.mp3 | loop | 20.6367 | 330648 | procédural EAV-6 (CC0) — Feu vif qui crépite (boucle 20 s + pad 0.3 s) |
| audio/amb_fire_embers.mp3 | loop | 20.6367 | 330648 | procédural EAV-6 (CC0) — Braises faibles qui s'éteignent (boucle 20 s + pad 0.3 s) |
| audio/amb_water_lake.mp3 | loop | 20.6367 | 330648 | procédural EAV-6 (CC0) — Clapotis calme de lac / creux d'eau douce (boucle 20 s + pad 0.3 s) |
| audio/amb_wind_high.mp3 | loop | 20.6367 | 330648 | procédural EAV-6 (CC0) — Vent intensité forte / rafales, sans pluie ni tonnerre (boucle 20 s + pad 0.3 s) |
| audio/amb_wind_low.mp3 | loop | 20.6367 | 330648 | procédural EAV-6 (CC0) — Vent intensité basse, sans pluie ni tonnerre (boucle 20 s + pad 0.3 s) |
| audio/amb_wind_mid.mp3 | loop | 20.6367 | 330648 | procédural EAV-6 (CC0) — Vent intensité moyenne, sans pluie ni tonnerre (boucle 20 s + pad 0.3 s) |
| audio/el_fire_die_1.mp3 | sfx | 0.7837 | 6521 | procédural EAV-6 (CC0) — Extinction courte de braise mourante (mono sec) |
| audio/el_fire_die_2.mp3 | sfx | 0.7576 | 6312 | procédural EAV-6 (CC0) — Extinction courte de braise mourante (mono sec) |
| audio/el_fire_die_3.mp3 | sfx | 0.8098 | 6730 | procédural EAV-6 (CC0) — Extinction courte de braise mourante (mono sec) |
| audio/el_fire_die_4.mp3 | sfx | 0.862 | 7148 | procédural EAV-6 (CC0) — Extinction courte de braise mourante (mono sec) |
| audio/el_fire_quench_1.mp3 | sfx | 1.071 | 8820 | procédural EAV-6 (CC0) — Vapeur / grésillement extinction feu par l'eau (mono sec) |
| audio/el_fire_quench_2.mp3 | sfx | 1.071 | 8820 | procédural EAV-6 (CC0) — Vapeur / grésillement extinction feu par l'eau (mono sec) |
| audio/el_fire_quench_3.mp3 | sfx | 0.9665 | 7984 | procédural EAV-6 (CC0) — Vapeur / grésillement extinction feu par l'eau (mono sec) |
| audio/el_fire_quench_4.mp3 | sfx | 1.1494 | 9447 | procédural EAV-6 (CC0) — Vapeur / grésillement extinction feu par l'eau (mono sec) |
| audio/el_wind_gust_1.mp3 | sfx | 1.0188 | 8402 | procédural EAV-6 (CC0) — Rafale de vent courte spatialisable (mono sec) |
| audio/el_wind_gust_2.mp3 | sfx | 1.071 | 8820 | procédural EAV-6 (CC0) — Rafale de vent courte spatialisable (mono sec) |
| audio/el_wind_gust_3.mp3 | sfx | 0.9927 | 8193 | procédural EAV-6 (CC0) — Rafale de vent courte spatialisable (mono sec) |
| audio/el_wind_gust_4.mp3 | sfx | 0.9927 | 8193 | procédural EAV-6 (CC0) — Rafale de vent courte spatialisable (mono sec) |
| audio/sig_job_done_1.mp3 | sfx | 0.862 | 7148 | procédural EAV-6 (CC0) — Signal discret validation objectif de métier (Ré mineur boisé) |
| audio/sig_job_done_2.mp3 | sfx | 0.9404 | 7775 | procédural EAV-6 (CC0) — Signal discret validation objectif de métier (Ré mineur boisé) |
| audio/sig_job_done_3.mp3 | sfx | 0.9143 | 7566 | procédural EAV-6 (CC0) — Signal discret validation objectif de métier (Ré mineur boisé) |
| audio/sig_job_done_4.mp3 | sfx | 0.9404 | 7775 | procédural EAV-6 (CC0) — Signal discret validation objectif de métier (Ré mineur boisé) |
| audio/sig_job_tick_1.mp3 | sfx | 0.2612 | 2341 | procédural EAV-6 (CC0) — Signal discret tick / rendement de métier |
| audio/sig_job_tick_2.mp3 | sfx | 0.2873 | 2550 | procédural EAV-6 (CC0) — Signal discret tick / rendement de métier |
| audio/sig_job_tick_3.mp3 | sfx | 0.2612 | 2341 | procédural EAV-6 (CC0) — Signal discret tick / rendement de métier |
| audio/sig_job_tick_4.mp3 | sfx | 0.2612 | 2341 | procédural EAV-6 (CC0) — Signal discret tick / rendement de métier |
| audio/sig_perc_heard_1.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Signal discret perception PNJ : entendu (aligné vfx_heard.js) |
| audio/sig_perc_heard_2.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Signal discret perception PNJ : entendu (aligné vfx_heard.js) |
| audio/sig_perc_heard_3.mp3 | sfx | 0.3918 | 3386 | procédural EAV-6 (CC0) — Signal discret perception PNJ : entendu (aligné vfx_heard.js) |
| audio/sig_perc_heard_4.mp3 | sfx | 0.418 | 3595 | procédural EAV-6 (CC0) — Signal discret perception PNJ : entendu (aligné vfx_heard.js) |
| audio/sig_perc_seen_1.mp3 | sfx | 0.4702 | 4013 | procédural EAV-6 (CC0) — Signal discret perception PNJ : vu (Dark Gothic organique) |
| audio/sig_perc_seen_2.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Signal discret perception PNJ : vu (Dark Gothic organique) |
| audio/sig_perc_seen_3.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Signal discret perception PNJ : vu (Dark Gothic organique) |
| audio/sig_perc_seen_4.mp3 | sfx | 0.4963 | 4222 | procédural EAV-6 (CC0) — Signal discret perception PNJ : vu (Dark Gothic organique) |
| audio/step_wade_1.mp3 | sfx | 0.7314 | 6103 | procédural EAV-6 (CC0) — Pas lourd dans l'eau jusqu'à mi-corps (mono sec) |
| audio/step_wade_2.mp3 | sfx | 0.7314 | 6103 | procédural EAV-6 (CC0) — Pas lourd dans l'eau jusqu'à mi-corps (mono sec) |
| audio/step_wade_3.mp3 | sfx | 0.6792 | 5685 | procédural EAV-6 (CC0) — Pas lourd dans l'eau jusqu'à mi-corps (mono sec) |
| audio/step_wade_4.mp3 | sfx | 0.7314 | 6103 | procédural EAV-6 (CC0) — Pas lourd dans l'eau jusqu'à mi-corps (mono sec) |
| audio/work_axe_wood_1.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Travail hache / bois — impact court borné, 0 traîne |
| audio/work_axe_wood_2.mp3 | sfx | 0.418 | 3595 | procédural EAV-6 (CC0) — Travail hache / bois — impact court borné, 0 traîne |
| audio/work_axe_wood_3.mp3 | sfx | 0.3918 | 3386 | procédural EAV-6 (CC0) — Travail hache / bois — impact court borné, 0 traîne |
| audio/work_axe_wood_4.mp3 | sfx | 0.418 | 3595 | procédural EAV-6 (CC0) — Travail hache / bois — impact court borné, 0 traîne |
| audio/work_harvest_1.mp3 | sfx | 0.418 | 3595 | procédural EAV-6 (CC0) — Récolte — coupe/arrachage court borné, 0 traîne |
| audio/work_harvest_2.mp3 | sfx | 0.3918 | 3386 | procédural EAV-6 (CC0) — Récolte — coupe/arrachage court borné, 0 traîne |
| audio/work_harvest_3.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Récolte — coupe/arrachage court borné, 0 traîne |
| audio/work_harvest_4.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Récolte — coupe/arrachage court borné, 0 traîne |
| audio/work_hoe_1.mp3 | sfx | 0.3918 | 3386 | procédural EAV-6 (CC0) — Travail houe / champ — impact court borné, 0 traîne |
| audio/work_hoe_2.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Travail houe / champ — impact court borné, 0 traîne |
| audio/work_hoe_3.mp3 | sfx | 0.4441 | 3804 | procédural EAV-6 (CC0) — Travail houe / champ — impact court borné, 0 traîne |
| audio/work_hoe_4.mp3 | sfx | 0.3918 | 3386 | procédural EAV-6 (CC0) — Travail houe / champ — impact court borné, 0 traîne |
| audio/work_pick_ore_1.mp3 | sfx | 0.4702 | 4013 | procédural EAV-6 (CC0) — Travail pioche / minerai — impact court borné, 0 traîne |
| audio/work_pick_ore_2.mp3 | sfx | 0.4702 | 4013 | procédural EAV-6 (CC0) — Travail pioche / minerai — impact court borné, 0 traîne |
| audio/work_pick_ore_3.mp3 | sfx | 0.4963 | 4222 | procédural EAV-6 (CC0) — Travail pioche / minerai — impact court borné, 0 traîne |
| audio/work_pick_ore_4.mp3 | sfx | 0.4963 | 4222 | procédural EAV-6 (CC0) — Travail pioche / minerai — impact court borné, 0 traîne |
| audio/work_tree_fall_1.mp3 | sfx | 1.3584 | 11118 | procédural EAV-6 (CC0) — Chute d'arbre — séquence bornée, fin nette 0 traîne |
| audio/work_tree_fall_2.mp3 | sfx | 1.4629 | 11954 | procédural EAV-6 (CC0) — Chute d'arbre — séquence bornée, fin nette 0 traîne |
| audio/work_tree_fall_3.mp3 | sfx | 1.4629 | 11954 | procédural EAV-6 (CC0) — Chute d'arbre — séquence bornée, fin nette 0 traîne |
| audio/work_tree_fall_4.mp3 | sfx | 1.3322 | 10909 | procédural EAV-6 (CC0) — Chute d'arbre — séquence bornée, fin nette 0 traîne |
