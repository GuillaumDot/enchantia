# VFX V2 — poids des fichiers

Budgets : flipbooks 256x256 ≤ 25 600 o ; traînées 128x32 ≤ 8 192 o. Tous les WebP sont RGBA avec perte (qualité/alpha_quality ajustées automatiquement).

## Fichiers livrés (www/textures/) : V1 → V2

| Fichier | Dim. | V1 (o) | V2 (o) | Δ | Budget | WebP q / alpha_q |
|---|---|---:|---:|---:|---:|---|
| vfx_spell_flipbook.webp | 256x256 | 23 938 | 24 488 | +550 | 25 600 | q74 / a75 |
| vfx_flip_fire.webp | 256x256 | 22 154 | 24 352 | +2 198 | 25 600 | q74 / a75 |
| vfx_flip_frost.webp | 256x256 | 25 276 | 23 258 | -2 018 | 25 600 | q68 / a72 |
| vfx_flip_shadow.webp | 256x256 | 20 256 | 25 232 | +4 976 | 25 600 | q74 / a75 |
| vfx_flip_grisou.webp | 256x256 | 14 042 | 25 054 | +11 012 | 25 600 | q68 / a100 |
| vfx_flip_blood.webp | 256x256 | 19 208 | 25 582 | +6 374 | 25 600 | q84 / a100 |
| vfx_trail_steel.webp | 128x32 | 1 128 | 2 414 | +1 286 | 8 192 | q84 / a100 |
| vfx_trail_fire.webp | 128x32 | 1 234 | 2 450 | +1 216 | 8 192 | q84 / a100 |
| vfx_trail_frost.webp | 128x32 | 1 164 | 2 548 | +1 384 | 8 192 | q84 / a100 |
| vfx_trail_shadow.webp | 128x32 | 1 302 | 2 222 | +920 | 8 192 | q84 / a100 |

## Variantes de réserve (reserve/textures/)

| Fichier | Dim. | Taille (o) | Budget | WebP q / alpha_q |
|---|---|---:|---:|---|
| vfx_spell_flipbook_v2.webp | 256x256 | 23 186 | 25 600 | q74 / a75 |
| vfx_spell_flipbook_v3.webp | 256x256 | 23 006 | 25 600 | q74 / a75 |
| vfx_flip_fire_v2.webp | 256x256 | 21 562 | 25 600 | q68 / a72 |
| vfx_flip_fire_v3.webp | 256x256 | 23 970 | 25 600 | q76 / a100 |
| vfx_flip_frost_v2.webp | 256x256 | 25 010 | 25 600 | q60 / a100 |
| vfx_flip_frost_v3.webp | 256x256 | 23 856 | 25 600 | q68 / a72 |
| vfx_flip_shadow_v2.webp | 256x256 | 23 148 | 25 600 | q68 / a72 |
| vfx_flip_shadow_v3.webp | 256x256 | 24 854 | 25 600 | q76 / a100 |
| vfx_flip_grisou_v2.webp | 256x256 | 16 722 | 25 600 | q84 / a100 |
| vfx_flip_grisou_v3.webp | 256x256 | 21 530 | 25 600 | q68 / a72 |
| vfx_flip_blood_v2.webp | 256x256 | 19 886 | 25 600 | q84 / a100 |
| vfx_flip_blood_v3.webp | 256x256 | 25 016 | 25 600 | q76 / a100 |
| vfx_trail_steel_v2.webp | 128x32 | 3 336 | 8 192 | q84 / a100 |
| vfx_trail_steel_v3.webp | 128x32 | 1 860 | 8 192 | q84 / a100 |
| vfx_trail_fire_v2.webp | 128x32 | 3 428 | 8 192 | q84 / a100 |
| vfx_trail_fire_v3.webp | 128x32 | 1 796 | 8 192 | q84 / a100 |
| vfx_trail_frost_v2.webp | 128x32 | 3 440 | 8 192 | q84 / a100 |
| vfx_trail_frost_v3.webp | 128x32 | 1 912 | 8 192 | q84 / a100 |
| vfx_trail_shadow_v2.webp | 128x32 | 3 028 | 8 192 | q84 / a100 |
| vfx_trail_shadow_v3.webp | 128x32 | 1 658 | 8 192 | q84 / a100 |

**Totaux** — V1 : 129 702 o ; V2 : 157 600 o ; réserves (20 fichiers) : 292 204 o ; V2 + réserves : 449 804 o.

Sauvegarde V1 : `/workspace/enchantia/vfx_src/v1_backup/` (textures + générateurs).
