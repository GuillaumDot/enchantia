# Bloc 5 — Textures & UI (Enchantia Textures UI)

Date : 10 décembre 2026 (heure de Paris). Production lancée sur feu vert de Guillaume, transmis par le Chef de Projet. Les noms, clés et significations ont été relus dans `main_audit/www/src/` (HEAD 5812043, v21.16.0) et dans l'Annexe B.2.b de `AIDE_CLAUDE_COMPLETION_ENCHANTIA.txt`.

Tout est original et procédural (PIL et numpy), en CC0. Il n'y a ni texte, ni lettre, ni chiffre, ni néon. La palette suit le STYLE ANCHOR : #0e1014, #3d3a35, #d98a3c, #8f2424 et #e6dfd3.

Je n'ai rien modifié dans bloc1 à bloc4, dans `main_audit` ni sur GitHub. Je n'ai pas touché aux fichiers `vfx_*`, `marker_*` ni `spectro_*` des autres spécialistes. Chaque fichier a été écrit de façon atomique (`.b5tmp` puis `os.replace`).

## 1. Livrables (52 fichiers, 1 039,3 Ko)

| Lot | Dossier | Fichiers | Format | Poids |
|---|---|---|---|---|
| Dalles sol 512 | `www/textures/` | 12 | 512² RGB, WebP avec perte | 752,1 Ko |
| Décalques | `www/textures/` | 2 | 128² RGBA, WebP avec perte | 19,9 Ko |
| Icônes | `www/ui/` | 32 | 128² RGBA, WebP avec perte | 230,4 Ko |
| Cadres, fonds, boutons | `www/ui/` | 6 | Cadres et boutons sans perte (VP8L), fonds avec perte | 37,0 Ko |

### 1.1 Dalles 512 natives

Ces fichiers portent les **mêmes noms** que les 256 actuels de `www/textures/` et les remplacent directement.

| Fichier | Ko | Fichier | Ko | Fichier | Ko |
|---|---|---|---|---|---|
| tex_basalt_albedo | 86,3 | tex_basalt_normal | 80,1 | tex_basalt_rough | 25,9 |
| tex_stone_albedo | 89,1 | tex_stone_normal | 88,7 | tex_stone_rough | 26,9 |
| tex_wood_albedo | 86,6 | tex_wood_normal | 87,9 | tex_wood_rough | 22,3 |
| tex_metal_albedo | 85,5 | tex_metal_normal | 43,4 | tex_metal_rough | 29,3 |

**Méthode.** Les dalles sont régénérées en 512 natif, sans agrandissement. Elles reprennent la même graine et la même composition basse fréquence que la V2 (`tex512_lib` prolonge le bruit 256), puis ajoutent une octave fine inédite :
- basalte : vésicules et fissures capillaires ;
- pierre : piquetage, fils de boucharde, fissures fines et sable dans les joints ;
- bois : fibres fines, pores, fentes de séchage et rayures ;
- métal : brossage, piqûres et coulures de rouille filamenteuses.

**Conventions Bloc 1 et 4.**
- Albédo gradé k = 0.62, marqueur EXIF `ENCHANTIA_GRADED_V1`.
- `_normal` : hauteur grise pour bumpMap, marqueur `ENCHANTIA_HEIGHT_V2`.
- `_rough` : gris lu sur G, mêmes plages que `generate_pbr_maps.py` (basalt 0.68–0.97, stone 0.70–0.96, wood 0.62–0.93, metal 0.22–0.88), avec la règle rouille pour le métal et la règle interstices pour le bois. Marqueur `ENCHANTIA_HEIGHT_V2`.
- Luminance moyenne de l'albédo : 0.135 (basalt), 0.204 (stone), 0.174 (wood), 0.172 (metal), proche des cibles V2.

**Poids.** Toutes les dalles font 90 Ko ou moins. Les 12 fichiers 256 remplacés pèsent 230,8 Ko au total, soit **+521 Ko** au téléchargement.

### 1.2 Décalques

Format identique à `decal_footprint_snow` : 128² RGBA, cellule de l'atlas `vfx3d.js` de 128.

- `decal_footprint_mud.webp` (10,0 Ko) : 3 empreintes de botte dans la même disposition que l'empreinte de neige (creux humide, crampons, bourrelet repoussé, éclaboussures).
- `decal_leaves.webp` (9,9 Ko) : tapis de feuilles mortes de chêne et de bouleau, nervures, ombres douces, bord dispersé. Grade Dark Diorama.

Nommage : `decal_<chose>`, comme `decal_footprint_snow`. J'ai retenu `decal_footprint_mud` plutôt que `decal_footprints_mud` pour suivre la convention existante.

### 1.3 Icônes 128² (même rendu gravé que ui_status_bleed et ui_status_prone)

**Besoins (4).** Clés exactes de `ui_hud.js` l.12 (NEEDS : hunger, thirst, cold, fatigue).
- `ui_need_hunger` : pilon rôti.
- `ui_need_thirst` : goutte d'eau froide.
- `ui_need_cold` : flocon de givre.
- `ui_need_fatigue` : croissant de lune.

**Statuts et blessures (7).** Seulement ce qui manque : `ui_status_bleed`, `ui_status_prone` et les 3 `ui_prost_*` existent déjà.

| Fichier | Source dans le code |
|---|---|
| `ui_status_amputee_arm` | injuryFlags bits 0-1 (bras G et D perdus) : `combat.js` l.122-125, `ui_menus.js` l.74-79 |
| `ui_status_amputee_leg` | injuryFlags bits 2-3 (jambe perdue, boiterie) : `anim3d.js` l.129 |
| `ui_status_disease` | octet `disease` : `state.js` l.12, soigné aux bains (`locations.js` l.75) |
| `ui_status_drunk` | octet `intox` : `combat.js` l.62 (malus `intox >> 4`), `data_gear.js` l.59-61 |
| `ui_status_overburdened` | `carryGrams` : `inventory.js` l.64. Le seul plafond existant est `BRIDGE_CARRY_G` = 25 000 g (`data_world.js` l.14) ; un seuil reste à définir |
| `ui_status_poisoned` | effet alchimique `poison` (`data_gear.js` l.51) et tuiles `EL.POISON` (`grid.js` l.11). **Il n'existe pas encore de statut poison sur les PNJ** : icône réservée |
| `ui_status_wanted` | `bountyOrDebt` (« Dette / Prime ») : `ui_menus.js` l.64, `interact_npc.js` l.169 |

Le bit 4 (tête) signifie la mort ; il n'a pas d'icône. Le code ne contient ni fracture ni hypothermie ; le froid est couvert par `ui_need_cold`.

**Factions (5).** Écus héraldiques, d'après le champ `faction` de `state.js` l.9.

| Fichier | Faction | Source |
|---|---|---|
| `ui_faction_party` | 0 : joueur, compagnons, bêtes apprivoisées | `main.js` l.48, `interact_npc.js` l.149, `interact_beast.js` l.56 |
| `ui_faction_civil` | 1 : civils | `town_life.js` l.31 |
| `ui_faction_hostile` | 2 : hostiles | `town_life.js` l.31, `interact_npc.js` l.172 |
| `ui_faction_beast` | 3 : bêtes sauvages | `wild_life.js` l.72 |
| `ui_faction_militia` | 4 : milice, **proposée** par l'AIDE (B2) | pas encore dans le code |

**Réputation (5).** Médaillons à chevrons : rouges vers le bas pour le négatif, ambre vers le haut pour le positif. Fichiers : `ui_rep_hated`, `ui_rep_disliked`, `ui_rep_neutral`, `ui_rep_liked`, `ui_rep_honored`.

Le code ne définit **aucun palier** : il n'y a que l'octet global `esteem` 0–255 (`state.js` l.15), et `s.rep` (Int8) est seulement proposé dans l'AIDE (2.B.6). Seuils suggérés sur `s.rep` :

| Palier | Valeur de s.rep |
|---|---|
| hated | ≤ -64 |
| disliked | -63 à -16 |
| neutral | -15 à 15 |
| liked | 16 à 63 |
| honored | ≥ 64 |

**Quêtes (5).** D'après `interact_npc.js` :
- `ui_quest_available` : proposée, choix `work` (l.81) ;
- `ui_quest_active` : en cours, `!q.done` et quantité insuffisante ;
- `ui_quest_ready` : prête à rendre, quantité atteinte (choix `turnin`, l.80) ;
- `ui_quest_done` : `q.done` (l.111) ;
- `ui_quest_journal` : onglet Journal, pour lire `npcChoose.questLog` (l.179).

Les `marker_quest_*` d'Audio Vfx sont des marqueurs 3D dans le monde. Ils sont complémentaires et n'entrent pas en collision de nom.

**Repères de carte (6).** `ui_pin_pin`, `ui_pin_danger`, `ui_pin_loot`, `ui_pin_cave`, `ui_pin_camp` suivent l'ordre exact de `PIN_KINDS` et `PIN_ICON` (`map_data.js` l.15-16). `ui_pin_wp` est le losange d'objectif (`ui_map.js` l.91).

### 1.4 Cadres 9-slice, fonds et boutons

| Fichier | Taille | Tranche (`border-image-slice`) | Bordure CSS conseillée | Format |
|---|---|---|---|---|
| `ui_frame_dialog.webp` | 256² | **32** (les 4 côtés) | 16px (rendu 1:1 en DPR 2), 32px pour un panneau large | sans perte, 6,2 Ko |
| `ui_frame_tooltip.webp` | 128² | **16** | 8px | sans perte, 1,6 Ko |
| `ui_bg_dialog_parchment.webp` | 256², périodique | — | `background-size: 128px` en DPR 2 | avec perte, 7,3 Ko |
| `ui_bg_tooltip.webp` | 128², périodique | — | `background-size: 64px` | avec perte, 2,9 Ko |
| `ui_btn_hud_idle.webp` | 128², disque | — (pas de 9-slice : boutons ronds) | `background-size: 100% 100%` | sans perte, 8,5 Ko |
| `ui_btn_hud_active.webp` | 128², disque | — | idem | sans perte, 10,5 Ko |

**Règles 9-slice vérifiées.**
- Ornements seulement dans les coins (32² et 16²) : plaque quadrilobée, gemme cramoisie et rivets pour le dialogue ; rivet pour l'infobulle.
- Chaque bord est sa section médiane répétée pixel à pixel, donc l'étirement est exact.
- Le centre est transparent (alpha max 0) : utiliser `border-image` **sans** `fill`, avec le fond en `background`.

**Contraste du texte** (WCAG, calcul de ma part).
- Ivoire #f3e2c0 sur `ui_bg_dialog_parchment` : 13,6:1 en moyenne, 12,5:1 au pire (p99).
- Ivoire #f3e2c0 sur `ui_bg_tooltip` : 14,2:1.
- Or #f0d28a : 11,8:1 et 12,3:1.

**Boutons.** Je les ai faits ronds, car `.hud-sat`, `.hud-act`, `.hud-main` et `.wheel-item` sont des cercles (`ui.css` l.68-80 et l.99). Pour les boutons rectangulaires (`.hud-dr`, `.hud-mb`), `frame_9slice.webp` (tranche 24) reste le cadre adapté. La version active a un anneau bronze et une lueur ambrée sourde au bord de la cuvette, sans néon.

## 2. Notes d'intégration pour Claude (fichiers exacts)

### Dalles 512
- **Action :** copie directe dans `www/textures/` (mêmes noms). Aucun code à changer.
- **Effet :** `gfx_textures.js` l.82-93 (`tryWebp`, blit pleine résolution l.89) remplit les cellules albédo de 512 (l.13-14). Les 4 cellules qui étaient agrandies depuis le 256 deviennent natives.
- **Mémoire GPU :** inchangée, car l'atlas fait déjà 3×4 cellules de 512.
- **Rugosité :** l'atlas rough garde des cellules de 256, la rugosité 512 y est donc réduite.
- **Normales :** seule la tuile titre les utilise (l.86, décision D3).
- **Précache :** `sw.js` ne précache pas `textures/`.

### Décalques (`vfx3d.js`)
- l.7 : ajouter à `DECAL_KINDS` `footprint_mud: 7` et `leaves: 8`.
- l.8 : ajouter `'footprint_mud', 'leaves'` à `DECAL_FILES`.
- l.42 : `buildImageAtlas(DECAL_FILES, 6, 2, 128)`.
- Shader l.14 : `uDMask[12]`.
- l.25-26 : nouvelles cases de `sl` et grille `vec2(6., 2.)`.
- Déclencheur boue : `audio.js` l.163, `ANIM_HOOKS.footstep`. Ajouter le cas où `playSurfaceFootstep` renvoie la surface boue/terre, puis `spawnDecal(ctx.vfx, 7, …)`.
- Feuilles : décalque narratif à longue durée, posé en sous-bois DEEPWOOD ou PINEWOOD dense (choix de biome visible dans `gfx_flora.js` l.80-82 ; le sol `leaves_forest` de `gfx_textures.js` l.4 est le support naturel).

### Besoins (HUD)
- `ui_hud.js` l.12 : remplacer les emoji par les clés.
- `ui_hud.js` l.35 : `n.style.backgroundImage = ico('ui_need_' + k)` avec un texte vide.
- `ui.css` l.37-38 : `.pp-needs i { background: var(--img) center / 14px no-repeat, rgba(10,8,6,.85); }`. Garder les états `warn` et `crit` (bordure et pulsation).
- Lisibilité contrôlée à 16 et 22 px sur la planche.

### Fiche personnage (`ui_menus.js`)
- l.55-79 : afficher une rangée d'icônes de statut à partir de `injuryFlags`.

| Condition | Icône |
|---|---|
| `f & 3` | `ui_status_amputee_arm` |
| `(f >> 2) & 3` | `ui_status_amputee_leg` |
| `f & 32` | `ui_status_bleed` (existe) |
| `(f >> 6) & 3` = 1 / 2 / 3 | `ui_prost_pegleg` / `ui_prost_hook` / `ui_prost_art_z5` (codes `PROS`, `crafting.js` l.9) |
| `disease > 0` | `ui_status_disease` |
| `intox` au-dessus d'un seuil | `ui_status_drunk` |
| `carryGrams` au-dessus d'un seuil | `ui_status_overburdened` |
| `bountyOrDebt > 0` | `ui_status_wanted` |

- Faction et palier : `ui_faction_*` et `ui_rep_*` dans la même fiche.

### Dialogue (`ui_dialog.js` l.10-17 et l.42)
```css
.dlg {
  border: 16px solid transparent;
  border-image: url(./ui/ui_frame_dialog.webp) 32 / 16px stretch;
  background: url(./ui/ui_bg_dialog_parchment.webp) 0 0 / 128px repeat;
  background-clip: padding-box;
  border-radius: 0;
}
```
- `border-radius` est sans effet avec `border-image`.
- Écusson de faction et palier dans `h4`, avec `<img>` de 22 px à côté du nom.

### Infobulles et fiches objet (`ui_inv.css` l.41-49, `.inv-detail` et `.inv-dt`)
```css
border: 8px solid transparent;
border-image: url(./ui/ui_frame_tooltip.webp) 16 / 8px stretch;
background: url(./ui/ui_bg_tooltip.webp) 0 0 / 64px repeat;
```

### Boutons HUD (`ui.css` l.68-80 et 99, `.hud-sat`, `.hud-act`, `.hud-main`, `.wheel-item`)
```css
background: var(--ico) center 40% / 58% no-repeat,
            url(./ui/ui_btn_hud_idle.webp) center / 100% 100% no-repeat;
border: 0;
```
- État pressé ou actif (`:active`, `.on`) : `ui_btn_hud_active.webp`.
- Précharger l'image active pour éviter un clignotement.

### Carte (`ui_map.js` l.84-86)
- Remplacer `fillText(q.icon)` par un `drawImage` d'images préchargées, de diamètre `2*r` (24 px pour les lieux, 18 px pour les lieux mineurs).
- Repères : `'ui_pin_' + PIN_KINDS[p.icon][0]` (`map_data.js` l.15, `s.pins[].icon` est un index, `explore.js` l.34).
- Objectif : `ui_pin_wp` (l.91).
- La mini-carte (`ui_views.js` l.31, 4 px) est trop petite pour une icône : garder le point.

### Journal (`ui_menus.js` l.11)
- Ajouter un onglet `['Quêtes', …]` dans `TABS.book`, qui lit `npcChoose.questLog(s)`.
- État de chaque quête : `ui_quest_active` ou `ui_quest_ready`, selon la quantité possédée face à `q.n`.
- `ui_quest_done` pour l'historique.
- `ui_quest_journal` comme icône de l'onglet.

### Service worker (`sw.js` l.3-8)
- Si Claude ajoute le précache prévu, inclure les icônes de besoins, `ui_btn_hud_*` et `ui_frame_dialog`/`ui_bg_dialog_parchment`.

## 3. Vérifications

- **Contrôle automatique** (`2d_src/b5/verify_b5.py`, lecture seule) : 52/52 OK, 0 fichier vide, aucun reste `.b5tmp` ni `__pycache__` dans nos dossiers.
  - Format WebP, dimensions et mode (RGBA pour icônes, décalques, cadres et boutons) conformes.
  - Poids conformes : dalles ≤ 90 Ko, décalques ≤ 20 Ko, icônes ≤ 15 Ko.
  - Marqueurs EXIF présents sur les 12 dalles ; cadres et boutons en VP8L sans perte.
  - Raccords : sur les 12 dalles et les 2 fonds, l'écart au raccord reste inférieur à l'écart maximal interne. J'ai aussi vérifié à l'œil en 2×2 avec contraste étiré.
  - Bords 9-slice strictement uniformes et centre transparent.
  - Aucun nom en collision avec `main_audit/www`, sauf les 12 dalles qui remplacent volontairement les 256.
- **Inspection visuelle** des planches, avec itérations :
  - icônes ratées revues : pilon, figures d'amputation façon mannequin `ui_anat_*`, rat pesteux, sac et forme d'écu ;
  - empreintes de boue agrandies et crampons atténués ;
  - gemme du cadre assombrie ;
  - lueur du bouton actif réduite au bord.

## 4. Planches de contrôle (`bloc5/captures/`)
- `ui_b5_icons_sheet.png` : 32 icônes à 128 px, puis à 22 et 16 px sur ardoise #0e1014 et sur cuir sombre. Repères aussi sur papier de carte #d8cfb8. `ui_status_bleed` et `ui_status_prone` sont en référence.
- `ui_b5_frames_sheet.png` : cadres natifs avec lignes de tranche, références Bloc 1, fonds en 2×2, dialogues étirés (600×170 et 420×200 en bordure 16 px ; 592×232 en 32 px), 3 infobulles, boutons ronds à 46, 56, 60 et 84 px avec icônes existantes, boutons ×2.
- `tex_b5_512_before_after.png` : pour chaque matériau, V2 256 agrandie comme dans l'atlas, 512 natif, loupe ×2 (V2 à gauche, 512 à droite), tuilage 2×2, hauteur et rugosité. Dernière ligne : décalques posés sur boue, boue `_v4`, herbe, pavés, feuilles et lande.

## 5. Sources (reproductibles) : `/workspace/enchantia/2d_src/b5/`
- `gen_tex_b5_512.py`
- `gen_decals_b5.py`
- `gen_icons_b5.py`
- `gen_frames_b5.py`
- `board_tex_b5.py`, `board_icons_b5.py`, `board_frames_b5.py`
- `verify_b5.py`
- `raw_b5/` : hauteurs 16 bits et albédos bruts
