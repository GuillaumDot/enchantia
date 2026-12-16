// www/sw.js — Offline-first : cache relatif (GitHub Pages /enchantia/www/ et Capacitor).
const CACHE = 'enchantia-v21.25.0';
const MODULES = ['combat_body', 'combat_react', 'combat_chem', 'combat_fx', 'ui_anatomy', 'combat_env', 'combat_ai', 'ui_tactics', 'main', 'sim_worker', 'state', 'biome', 'biome_feat', 'gfx_feat', 'settle_feat', 'settle_camps', 'settlement', 'settle_plan', 'settle_urban', 'settle_grid', 'settle_dress', 'settle_sites', 'town_life', 'town_solid', 'interiors', 'doors', 'room_use', 'gfx_interior', 'collide', 'crowd', 'road_marks', 'gfx_town', 'gfx_road_marks', 'grid', 'data_world', 'data_gear', 'progression', 'combat', 'crafting', 'building',
  'ecology', 'domain', 'explore', 'family', 'locations', 'life', 'lan', 'save', 'native_bridge', 'render3d', 'anim3d', 'ui_hud',
  'ui_menus', 'ui_views', 'bridge_pvp', 'gfx_textures', 'gfx_materials', 'gfx_lighting', 'gfx_postfx', 'gfx_camera', 'gfx_cam_follow', 'hero_start', 'ui_create', 'gfx_title', 'gfx_props', 'asset_manifest', 'vfx3d', 'vfx_physics', 'vfx_text', 'fx_router', 'anim_blend', 'beast_gait', 'life_anim', 'gfx_decor', 'audio', 'gfx_perf', 'input_move', 'gameplay', 'npc_look', 'gfx_human', 'gfx_flora', 'gfx_flora_bake', 'gfx_atmos', 'audio_amb', 'human_rig', 'human_anim', 'gfx_fire', 'combat_flow', 'ui_combat', 'combat_guard', 'interact', 'interact_fx', 'ui_dialog', 'loco', 'inventory', 'ui_inventory', 'ui_icons', 'craft_book', 'ui_craft', 'npc_routine', 'npc_barks', 'npc_life', 'map_data', 'ui_map', 'ui_compass', 'ui_inv_doll', 'ui_inv_drag', 'interact_env', 'camp', 'loot', 'ui_loot', 'interact_npc', 'interact_beast', 'tap_pick', 'human_pose', 'beast_quad', 'threat', 'threat_fx', 'ui_attack', 'squad', 'ui_squad', 'npc_path', 'wild_life', 'signpost', 'herd', 'beast_still', 'rig_child', 'gfx_build', 'vfx_weather', 'ui_status', 'quest_fx', 'audio_loc', 'audio_weather', 'audio_fx', 'quest_data', 'quests', 'ui_quests', 'ui_icons_gear', 'ui_icons_goods', 'ui_sheet', 'beast_mood', 'eco_hunt', 'needs', 'npc_bonds', 'npc_react', 'relations', 'fight_ai', 'life_fx', 'audio_synth', 'audio_synth_fx', 'audio_life', 'audio_events', 'gfx_grade', 'sim_core', 'gfx_passes', 'hero_traits', 'hints', 'intro', 'audio_macro', 'ui_system', 'body', 'rest', 'dynasty', 'ui_body', 'ui_dynasty', 'justice', 'repute', 'household', 'fief', 'ashes', 'society', 'interact_social', 'ui_society', 'ui_fief'];
MODULES.push('climate', 'tracks', 'economy', 'caravan', 'fire', 'entropy', 'money', 'world_tick', 'interact_world', 'world_fx', 'gfx_world'); // monde vivant
MODULES.push('ground', 'gfx_ground', 'gfx_ground_kit', 'gfx_ground_items'); // objets au sol
MODULES.push('livelihood', 'crown', 'army', 'unrest', 'world_quests', 'errand', 'realm_news', 'interact_realm', 'realm', 'ui_realm'); // royaume
MODULES.push('gfx_cloth', 'gfx_surface'); // habits et matières
MODULES.push('causes', 'habitat', 'cause_acts', 'food_chain', 'wild_fate', 'outlaws', 'outlaw_fate', 'retreats', 'cause_tick'); // raisons d'être des bêtes, monstres et brigands
MODULES.push('initiative', 'judge', 'judge_links', 'perceive', 'disposition', 'ui_greet', 'restraint', 'combat_talk', 'restraint_fx', 'ui_talk'); // avant-combat : sens, jugement, initiative, accueil, retenue
MODULES.push('mind_links', 'mind_will', 'npc_quests', 'mind_trade', 'mind_go', 'mind_verbs', 'mind_goals', 'mind'); // cerveau commun des habitants
MODULES.push('anim_lib', 'anim_graph', 'anim_flow', 'anim_touch', 'anim_live', 'gesture', 'cart_rig', 'clips_move', 'clips_life', 'clips_work', 'clips_act', 'clips_fight', 'clips_hurt'); // gestes et transitions
MODULES.push('knack', 'ui_knack', 'knack_jobs', 'knack_body', 'knack_style', 'knack_trial'); // rangs de maîtrise
MODULES.push('ui_flick', 'ui_seal', 'ui_book', 'bag_map', 'ui_grain'); // interface
MODULES.push('kin_know', 'nemesis_lines', 'nemesis_fight', 'nemesis', 'nemesis_hunt', 'ui_plate', 'nemesis_fx', 'gfx_portrait', 'ui_bonds', 'ui_ken', 'npc_humor'); // liens
MODULES.push('music_threat', 'music_score', 'audio_env', 'voice_mimic', 'music_inst', 'music_combat', 'audio_space', 'audio_voice', 'audio_nature', 'audio_mat', 'audio_mat_fx', 'audio_acts', 'audio_files', 'clip_foley', 'audio_clips'); // sons et musique
MODULES.push('climb_site', 'climb', 'flight', 'climb_ai', 'climb_use', 'clips_climb', 'climb_fx', 'ui_climb'); // grimpe, souffle, chute, vol
MODULES.push('wounds', 'wound_life', 'wound_seen', 'gfx_marks', 'gfx_wounds', 'ui_wounds'); // blessures visibles
MODULES.push('ghost_mind', 'ruin_plan', 'ruin_past', 'ghosts', 'ghost_hunt', 'ghost_talk', 'gfx_ghost', 'ghost_fx'); // ruines et fantômes
MODULES.push('wr_links', 'letters', 'wr_store', 'wr_tale', 'wr_text', 'wr_maps', 'wr_roads', 'scribes', 'explorers', 'writings', 'interact_write', 'ui_read', 'gfx_read'); // livres et écrits
MODULES.push('talk_links', 'npc_names', 'npc_story', 'npc_goals', 'npc_talk', 'npc_news', 'npc_meet'); // parole des PNJ
MODULES.push('cine_shots', 'gfx_shots', 'body_lang', 'body_fx'); // plans de caméra, langage du corps
MODULES.push('cart_road', 'cart_make', 'carter', 'cart_wear', 'cart_jobs', 'riders', 'cart_fx'); // rouliers, charrons, éleveurs, cavaliers
MODULES.push('ward', 'ward_posts', 'ward_gate', 'ward_wall', 'ward_watch', 'interact_ward', 'ward_fx'); // guet de nuit
MODULES.push('light', 'locks', 'burglary', 'night_fx'); // nuit et voleurs
MODULES.push('pack'); // sauvegarde compressée
MODULES.push('uprising'); // révolte
MODULES.push('wild', 'tool_hand', 'gfx_flora_wild', 'fodder', 'pasture', 'forest_life', 'fish_stock', 'small_life', 'gfx_flora_life', 'gfx_small'); // nature
MODULES.push('tidings', 'tid_carry', 'gazette', 'wanted', 'manhunt', 'tid_born', 'tid_say', 'news', 'boards', 'board_spot', 'interact_news', 'ui_board', 'ui_wanted', 'witness', 'witness_talk'); // nouvelles
MODULES.push('guard_up', 'squad_sense'); // parade
MODULES.push('clips_sim', 'clips_task', 'clips_flow', 'gest_more', 'env_probe', 'gest_events', 'anim_links', 'anim_inert', 'env_touch', 'anim_sim', 'npc_wait', 'wait_anim', 'gait', 'gait_feed', 'npc_camp', 'wake_view'); // gestes de la simulation et contact du décor
MODULES.push('afflict', 'combat_blow', 'clips_def', 'fight_style', 'fight_fx'); // combat ressenti : coups, poids, assommer, poisons
MODULES.push('ui_credits', 'credits_text'); // fusion 102-108
MODULES.push('gate_rule', 'patrol', 'ward_adapt', 'gfx_gate', 'gfx_bridge', 'found', 'gfx_found'); // portes et rondes
MODULES.push('arms', 'arsenal', 'garb', 'ui_icons_arms', 'arms_shape', 'gfx_arms', 'wear', 'groom', 'dress_fx'); // armes, armures et tenues
MODULES.push('carry_links', 'carry', 'wield', 'odd_place', 'rite_ready', 'unease', 'carry_sim', 'gfx_carry_kit', 'gfx_carry_gear', 'gfx_carry', 'carry_fx'); // équipement porté
MODULES.push('cart_town', 'cart_turn', 'gfx_cargo', 'cart_halt', 'steed', 'cart_heist', 'cart_clear', 'gfx_harness', 'cart_load'); // charrettes (voies, relais, manœuvres)
MODULES.push('body_focus'); // regard tenu
MODULES.push('npc_patience'); // patience des PNJ
MODULES.push('signs', 'gfx_signs', 'harmony', 'cloth_fit', 'layer_fit', 'gfx_layers', 'layer_cut', 'layer_job'); // signes des habits
MODULES.push('bumps', 'climb_path', 'foot_plant', 'walk_fx', 'wild_mv', 'climb_holds', 'climb_grip', 'climb_ik', 'decor_field', 'body_clear'); // relief et obstacles
MODULES.push('land', 'settle_land', 'settle_pick', 'settle_village', 'settle_road', 'settle_farm', 'settle_kits', 'boot'); // bourgs selon la graine
MODULES.push('tote', 'grip_act', 'haul_tote', 'clips_tote', 'gfx_tote', 'ui_grip', 'gfx_contact'); // porter à bras
MODULES.push('keys', 'theft_law', 'intrude', 'home_links', 'homes', 'home_fx', 'decor'); // maisons vivantes
MODULES.push('lock_mech', 'lockgame', 'pick_job', 'pick_halt', 'ui_pick_draw', 'ui_pick', 'pick_fx'); // crochetage
MODULES.push('combo', 'combo_ai', 'clips_combo', 'hit_mark'); // combat enchaîné
MODULES.push('bearing', 'gest_vary', 'clips_vary', 'clips_trade', 'gest_trade'); // gestes variés
MODULES.push('grip', 'gfx_grip', 'gfx_grip_tools', 'arm_parts', 'arm_heft', 'gfx_grip_heft', 'clips_draw', 'gfx_reach'); // prises en main
MODULES.push('mate_lines', 'mate_go', 'mate_care', 'mate_watch', 'mate_eye', 'camp_work', 'camp_set', 'mate_fx'); // compagnons
const ASSETS = ['./', './index.html', './ui.css', './manifest.json', './icon-192.png', './icon-512.png', './privacy.html', './credits.html', './vendor/three.module.min.js', './vendor/GLTFLoader.js', './vendor/SkeletonUtils.js', './ui_inv.css', './ui_win.css', './ui_fight.css',
  ...MODULES.map((m) => `./src/${m}.js`)];
ASSETS.push('./ui_prog.css', ...['disciplines', 'weapon_life', 'forge_parts', 'mastery', 'physique', 'feats', 'masters', 'taming', 'squad_bonds', 'practice', 'forge_work', 'alchemy', 'circle', 'ui_disc', 'ui_forge', 'ui_alchemy', 'progress_fx'].map((m) => `./src/${m}.js`)); // progression, forge, domptage, escouade
ASSETS.push('./ui_book.css', './fonts/im_fell_english_sc.woff2', './fonts/OFL.txt'); // interface : Grimoire et police d'imprimeur
ASSETS.push(...['relief', 'gfx_terrain'].map((m) => `./src/${m}.js`)); // relief continu : hauteur et pente d'un point, sol et eau en surfaces lisses
ASSETS.push(...['heft', 'movables', 'haul', 'interact_heft', 'gfx_heft'].map((m) => `./src/${m}.js`)); // objets déplaçables, poids et force
ASSETS.push(...['owner', 'origin', 'outfit'].map((m) => `./src/${m}.js`)); // origine et propriétaire des objets

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // le Pont Zone 5 n'est jamais mis en cache
  const net = req.mode === 'navigate' ? fetch(req) : fetch(req, { cache: 'no-cache' }); // revalide : jamais de modules de 2 versions mélangées
  e.respondWith(net.then((res) => { // réseau d'abord (déploiements GitHub Pages visibles tout de suite), cache hors-ligne
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
