// www/sw.js — Offline-first : cache relatif (GitHub Pages /enchantia/www/ et Capacitor).
const CACHE = 'enchantia-v24.8.0';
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
MODULES.push('ui_flick', 'ui_seal', 'ui_book', 'ui_grain'); // interface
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
MODULES.push('deadwood', 'need_why', 'need_self', 'need_use'); // besoins réels
MODULES.push('foot', 'foot_data', 'foot_bumps', 'obj_use', 'gfx_use', 'use_fx'); // emprise des objets
MODULES.push('fence_line', 'gfx_fence'); // clôtures tracées
MODULES.push('settle_ford'); // ponts droits
MODULES.push('town_use'); // bâtiments habités
MODULES.push('settle_huts', 'settle_marks', 'mark_view'); // cabanes des bois et points remarquables
MODULES.push('memo', 'memo_feed', 'memo_say', 'memo_talk', 'asks', 'asks_do', 'lore', 'mate_past', 'renown', 'prodigy', 'interact_memo', 'memo_tick', 'scars', 'life_tick', 'expedition', 'toponym', 'tales', 'apprentice', 'apprentice_hero', 'ui_legends'); // mémoire du monde
MODULES.push('stealth', 'habits', 'stakeout', 'takedown', 'assassins', 'assassin_hunt', 'sneak_tick', 'stealth_fx'); // discrétion
MODULES.push('settle_coron', 'mine_jobs', 'mine', 'mine_trade', 'cart_camp', 'gfx_bivouac'); // mine et corons
MODULES.push('fight_read', 'strike_fx', 'clips_guard', 'hit_read', 'clips_fall', 'rig_add', 'stagger_fx', 'hit_body', 'fight_tire', 'climb_land', 'climb_cog', 'climb_drop', 'climb_side', 'clips_climb2', 'body_k', 'gait_mods', 'clips_pnj', 'idle_vary', 'react_fx', 'talk_body', 'work_fx', 'beast_phase', 'herd_run', 'herd_fx', 'beast_acts', 'beast_pounce', 'mob_pose', 'mob_pack', 'mob_fx', 'clips_p2', 'gait_env', 'idle_mood', 'work_more', 'talk_more', 'clips_fight2', 'fight_more', 'fight_ring', 'fight_end', 'climb_look', 'climb_look_fx', 'beast_lie', 'beast_rest', 'beast_groom', 'mob_life', 'mob_life_fx', 'heed', 'heed_fx', 'brag', 'brag_fx', 'climb_boost', 'climb_tired', 'boost_fx', 'cling', 'cling_fx'); // anim
MODULES.push('fauna', 'fauna_seed', 'fauna_ghoul', 'fauna_life', 'fauna_fate', 'fauna_need'); // faune
MODULES.push('wells', 'water_home', 'water_goals', 'market_trip', 'tavern_meal', 'inn_stay', 'chores'); // puits et marchés
MODULES.push('barracks', 'drill', 'royals', 'crown_rule', 'mayor', 'kingdom'); // casernes et royaume
MODULES.push('reserve', 'reserve_say', 'reserve_talk', 'talk_sense', 'npc_cross'); // réserve des PNJ
MODULES.push('act_rank'); // ciblage
MODULES.push('room_fit', 'room_plan', 'room_walk', 'knock'); // intérieurs repensés
MODULES.push('hail_lines', 'hail', 'hail_npc', 'hail_hero', 'hail_fx', 'hail_road'); // sommations des brigands
MODULES.push('cloth_caps', 'gfx_caps', 'arm_clear'); // capsules des habits
MODULES.push('act_pick', 'ui_thumb', 'cine_beats'); // touches épurées
MODULES.push('mate_ask_lines', 'mate_ask', 'mate_scout', 'mate_serve', 'mate_answer', 'pet_lines', 'pet_life', 'pet_menu'); // demandes des compagnons
MODULES.push('voice', 'views', 'views_say', 'views_people', 'views_feed', 'views_talk', 'quest_home'); // avis et parole
MODULES.push('gfx_small_wood'); // faune des bois
MODULES.push('boss', 'boss_lines', 'boss_day', 'boss_talk', 'boss_npc', 'travel_with', 'boss_tick'); // patrons et route
MODULES.push('grime', 'presence', 'impress', 'impress_deeds', 'impress_say', 'mettle', 'interact_look', 'regards', 'acclaim', 'impress_links', 'regards_fx', 'beast_heart'); // regards
MODULES.push('fealty', 'fealty_links', 'fealty_feed', 'fealty_lines', 'fealty_acts', 'fealty_talk', 'fealty_tick', 'fealty_fx'); // fidélité
MODULES.push('phys_gait', 'phys_body', 'phys_ik', 'phys_act', 'phys_rig', 'ground_guard', 'ground_pts'); // corps physique
MODULES.push('well_use'); // puits du héros
MODULES.push('surv_items', 'sewing', 'thirst_road', 'water_hero', 'survival'); // survie
MODULES.push('wild_return', 'band_rank', 'band_view', 'band_talk', 'ambition_king', 'ambition_mayor', 'npc_tame', 'talk_clock', 'spat_lines', 'npc_spat', 'spat_hero', 'spat_fx', 'wild_water', 'wild_home'); // êtres autonomes
MODULES.push('heard', 'vfx_heard', 'audio_ear'); // ondes sonores
MODULES.push('work_clock'); // heure et ouvrage
MODULES.push('gfx_cloth_tex', 'audio_eav5', 'audio_beds', 'audio_v22', 'audio_v22_life'); // refonte v22
MODULES.push('blood_who', 'blood_lines', 'blood_seen', 'blood_talk', 'blood_fx'); // sang versé
MODULES.push('soul', 'soul_feed', 'laws', 'law_npc', 'law_watch', 'law_talk', 'law_tick', 'ui_laws'); // lois et âme
MODULES.push('talk_show'); // dialogue en familles
MODULES.push('audio_soft'); // sons adoucis
MODULES.push('gate_frame'); // murs et portails
MODULES.push('elem_phys', 'elem_water', 'elem_decay'); // elements
MODULES.push('npc_sense'); // sense
MODULES.push('job_quota'); // boss
MODULES.push('ui_bars'); // hud besoins combat
MODULES.push('flora_hydro', 'elem_look', 'gfx_water22', 'vfx_elem', 'audio_elem'); // assets v22.2
MODULES.push('talk_vary', 'interact_more', 'bed_life'); // dialogues-mobs-lits
MODULES.push('job_world', 'gfx_plots'); // Métiers réels
MODULES.push('build_world'); // construction
MODULES.push('body_col'); // collisions corps
MODULES.push('room_profile'); // interiors
MODULES.push('talk_read', 'talk_css'); // dialogue lecture
MODULES.push('wild_adopt'); // faune : parties v22.3 à v22.5
MODULES.push('farm_crop'); // champs de blé
MODULES.push('hearth', 'sense_react', 'work_hero', 'hero_work_fx', 'work_act'); // moteur v22.2 branché
MODULES.push('save_mend'); // Reprise des vieilles parties
MODULES.push('shape_data', 'shape', 'tree_pose', 'wild_solid', 'thing_at', 'abord', 'gfx_decor_tex'); // décor
MODULES.push('biome_var'); // biomes variés
MODULES.push('bridge_plan', 'gfx_bridge_kit'); // ponts tracés
MODULES.push('settle_garden', 'gfx_garden', 'garden_fill'); // jardins clos
MODULES.push('settle_path', 'settle_grove'); // villages reliés
MODULES.push('flora_patch', 'gfx_flora_edge', 'flora_cap', 'flora_kind', 'gfx_flora_meadow'); // flore des lieux
MODULES.push('settle_trail'); // ponts et sentiers
MODULES.push('body_data', 'body_sep'); // corps au gabarit
MODULES.push('gear_data', 'gear_pack', 'gfx_gear_show'); // équipement modelé
MODULES.push('barter_need', 'barter', 'barter_tips', 'barter_lines', 'barter_day', 'barter_goals', 'barter_life', 'barter_talk'); // échanges entre habitants
MODULES.push('gate_slant'); // portail en biais
MODULES.push('door_leaf', 'gfx_doors'); // portes des maisons
MODULES.push('gfx_shadow', 'rig_fuse', 'gfx_send', 'voice_job', 'gfx_pace'); // fluidité
MODULES.push('mate_fight', 'formation', 'mate_gear', 'ui_mate_gear', 'fight_tale', 'ui_fight_end'); // combat et groupe
MODULES.push('settle_halls', 'settle_castle', 'hall_plan', 'hall_deco', 'gfx_hall', 'hall_life'); // grandes salles
MODULES.push('fold', 'level_plan', 'level_kind', 'stair_spot', 'levels', 'stairs', 'stairs_fx', 'level_deco', 'gfx_level'); // étages
MODULES.push('cam_feel', 'cine_move', 'cine_scenes', 'cine_talk', 'gfx_cam_feel', 'gfx_scene', 'gfx_talk_shots'); // caméra vivante
MODULES.push('listen'); // écoute
MODULES.push('rampart', 'rampart_fx', 'lookout'); // remparts et rondes
MODULES.push('settle_wall'); // guet et remparts
MODULES.push('body_turn'); // corps qui se tourne
MODULES.push('sit_down', 'sit_fx', 'knock_fx'); // sièges et lits
MODULES.push('npc_halt', 'said_fx'); // rencontres
MODULES.push('work_fit', 'clips_breath', 'tool_hold', 'work_live', 'hand_item'); // ouvrage
MODULES.push('duo', 'hand_give', 'duo_near', 'duo_fx'); // gestes à deux
MODULES.push('clips_talk', 'hands_free', 'greet_peer', 'greet_fx'); // gestes de parole
MODULES.push('zone_canon', 'isles', 'fleuve', 'strait', 'settle_strait', 'settle_royal', 'zone_poles', 'zone_net', 'zone_graph', 'zone_state', 'zone_tick', 'zone_loop', 'zone_arteries', 'pvp_isle', 'bridge_state', 'bridge_works', 'artery_river', 'river_barge', 'under_road', 'air_lanes', 'air_life', 'gfx_river', 'zone_goods', 'zone_res', 'zone_craft', 'zone_lairs', 'zone_night', 'zone_master', 'zone_folk', 'zone_threats', 'settle_master', 'landform', 'settle_quarry', 'zone_dress', 'settle_style'); // zones
MODULES.push('start_sites', 'start_scene', 'pocket', 'fight_keep', 'world_gen', 'world_worker', 'ui_rest', 'rest_open', 'beast_fear', 'gfx_carcass', 'prefs', 'gfx_rest'); // début de partie
MODULES.push('fauna_niche'); // bestiaire
MODULES.push('lgd_data', 'lgd_life', 'lgd_fight', 'lgd_trail', 'lgd_talk', 'lgd_hunt', 'gfx_lgd'); // légendes
MODULES.push('pack_flate'); // sauvegarde
MODULES.push('beast_step', 'beast_paws'); // pas des bêtes
MODULES.push('vault_site', 'vault', 'vault_path', 'clips_vault', 'vault_prof', 'vault_fx', 'vault_ik', 'vault_ui'); // franchir
MODULES.push('stance', 'cover', 'infiltrate', 'stoop_life', 'hide_seek', 'carry_light', 'pilfer', 'pilfer_run', 'pilfer_goals', 'sneak_life', 'sneak_lines', 'pilfer_talk', 'sneak_fx'); // infiltration et vol
MODULES.push('ways', 'way_route', 'way_life', 'way_town', 'way_mind', 'way_hero', 'way_fx', 'ui_ways', 'way_map', 'way_net'); // chemins construits
MODULES.push('under', 'mine_sites', 'mine_plan', 'mine_map', 'mine_walk', 'mine_crew', 'mine_fx', 'mine_props', 'gfx_mine', 'gfx_mine_kit', 'mine_dig', 'mine_found', 'mine_life', 'gfx_mine_mouth'); // mines du sous-sol
MODULES.push('textile', 'wardrobe', 'ui_icons_wear', 'textile_jobs', 'textile_day', 'textile_lines', 'textile_life', 'textile_talk'); // textile
MODULES.push('wild_spots', 'atlas', 'mapper', 'map_trade', 'survey', 'map_talk', 'cartographers', 'carto_links', 'map_ink', 'map_way'); // cartographes
MODULES.push('stall_site', 'stall_keep', 'stall_goods', 'stall_life', 'stall_hero', 'stall_show', 'gfx_stall'); // étals
MODULES.push('refuse', 'refuse_life'); // refus
MODULES.push('amity', 'amity_trade', 'amity_pact', 'amity_rule', 'amity_envoy', 'amity_fray', 'amity_lines', 'amity_talk', 'amity_tick', 'amity_cause'); // bourgs entre eux
MODULES.push('voice_tract', 'voice_id', 'voice_lines', 'voice_banks', 'beast_voice', 'voice_bank'); // voix des êtres
MODULES.push('sim_check'); // cœur headless
MODULES.push('road_width', 'cart_lane', 'cart_drive', 'cart_sway', 'road_bed', 'cart_link'); // routes larges et voies
MODULES.push('gfx_small_kit', 'gfx_small_water', 'gfx_small_open'); // petite faune
MODULES.push('surrender', 'pursuit'); // reddition
MODULES.push('audio_mem', 'body_reap', 'autosave'); // mémoire
MODULES.push('cart_body', 'cart_care', 'cart_rescue', 'cart_hands', 'gfx_cartwear', 'cart_care_fx'); // charrettes : casse et entretien
MODULES.push('ap_plan', 'ui_ap'); // points d'action
MODULES.push('mark_at', 'bark_spot', 'gfx_mark', 'mark_spot'); // marqueur et bulles
MODULES.push('zone_ledger', 'foyer_loot', 'foyer', 'farm_haul', 'zone_walk', 'zone_threat', 'zone_bounty', 'zone_raid'); // zones, boucle
MODULES.push('zone_law', 'zone_facts', 'zone_border', 'zone_move', 'zone_mood', 'zone_say'); // zones etats
MODULES.push('pvp_fauna', 'pvp_camps', 'pvp_near', 'pvp_apex'); // zones pvp
MODULES.push('fog_far', 'zone_words', 'zone_ken', 'map_scan', 'zone_sheet', 'map_tiles', 'zone_fx', 'ui_zones', 'map_zones'); // zones ui
MODULES.push('zone_tale', 'zone_call', 'artery_use', 'artery_fx', 'zone_air', 'gfx_foyer', 'gfx_kind'); // zones ecran
MODULES.push('clips_base'); // gestes de base
MODULES.push('sewer', 'sewer_fx'); // égouts
MODULES.push('trade_deal', 'trade_css', 'ui_trade'); // fenêtre de commerce
MODULES.push('cart_flag', 'cart_flag_do', 'cart_flag_lines', 'cart_lift', 'cart_rush', 'cart_flag_fx'); // charrettes : arrêts
MODULES.push('inn_night'); // nuit à l'auberge
MODULES.push('mate_bed', 'mate_fire', 'mate_heal', 'mate_order', 'mate_order_lines', 'mate_talk', 'mate_talk_lines', 'mate_town', 'mate_voice'); // vie du groupe
MODULES.push('tid_known'); // nouvelles déjà sues
MODULES.push('talk_thread', 'talk_reply'); // fil de la conversation
MODULES.push('bark_read'); // bulles
MODULES.push('shop_hours', 'shop_slate', 'shop_words', 'gfx_slate', 'ui_slate'); // heures des commerces
MODULES.push('guild_den', 'guild', 'guild_job', 'guild_night', 'guild_find', 'guild_hero', 'guild_talk', 'guild_fx', 'guild_drain', 'gfx_plank'); // faction de voleurs
MODULES.push('train', 'train_life', 'train_hero', 'train_fx'); // entraînement
MODULES.push('moot_spot', 'moot', 'moot_go', 'moot_subj', 'moot_say', 'trial', 'trial_end', 'trial_rope', 'moot_tick', 'moot_way', 'moot_news', 'moot_band', 'trial_src', 'trial_voice', 'trial_me', 'gest_moot', 'moot_fx'); // justice et place publique
MODULES.push('drain_plan', 'drain_map', 'drain_walk', 'drain_props', 'drain_crew', 'drain_fx', 'gfx_drain', 'gfx_drain_kit'); // égouts à pied
MODULES.push('merc', 'merc_need', 'merc_bid', 'merc_work', 'merc_life', 'merc_lines', 'merc_talk', 'merc_tick', 'gfx_mercs'); // mercenaires
MODULES.push('online_sock', 'online_room', 'online_play', 'online_host', 'online_mirror', 'ui_guests'); // en ligne
MODULES.push('mine_folk'); // gens du fond
MODULES.push('gfx_twin', 'stair_walk'); // mine sans coupure
MODULES.push('stair_ward', 'stair_folk'); // escaliers à pied
MODULES.push('law_settle', 'law_pay', 'law_rope', 'law_hunt', 'blood_toll', 'toll_lines'); // justice pour tous
MODULES.push('bar', 'bar_mind', 'bar_act', 'road_log', 'unstick', 'pass_keep', 'bar_say', 'bar_hero', 'bar_fx', 'balance', 'clips_crowd', 'affords', 'traces', 'trace_fx', 'hand_near'); // obstacles
MODULES.push('jostle', 'fright', 'throng', 'blend', 'crowd_say', 'crowd_fx'); // foule
MODULES.push('dream_core', 'gfx_dream', 'ui_dream', 'ui_dream_css', 'start_sites2', 'start_scene2', 'dream_mem', 'lessons', 'ui_lessons', 'dream_back', 'ui_dream_back'); // rêve
MODULES.push('frame_data', 'frame', 'works', 'plots', 'work_crew', 'work_town', 'frame_skin', 'frame_geo', 'gfx_works', 'work_use', 'raise_fx', 'work_wear', 'collapse', 'fall_fx', 'town_yard', 'yard_geo', 'gfx_yard', 'yard_use', 'plot_hero', 'lanes', 'ui_plots', 'backyard', 'court_geo', 'gfx_draft', 'site_life'); // bâtir et détruire
MODULES.push('power', 'power_flow', 'power_need', 'power_camp', 'power_lines', 'power_tick', 'power_say', 'chief', 'clans', 'decree', 'econ_war', 'treaty', 'war', 'war_day', 'war_peace', 'hostage', 'spy', 'power_hero', 'power_talk', 'power_voice'); // guerre économique et politique
MODULES.push('power_band'); // guerre politique
MODULES.push('bags', 'bag_grid', 'bag_fit', 'gear_sets', 'ui_inv_grid', 'ui_inv_card', 'ui_disc_one'); // inventaire
MODULES.push('sf_moves', 'sf_mods', 'sf_read', 'sf_mind', 'sf_core', 'sf_flow', 'sf_pick', 'sf_ui', 'sf_keys', 'sf_body', 'sf_stage', 'sf_band', 'sf_world', 'sf_ground', 'defeat', 'sf_height', 'sf_swap', 'sf_parley', 'sf_quit', 'sf_catch', 'captives', 'sf_crowd', 'sf_crowd_say', 'sf_decor', 'spells', 'spell_cast', 'spell_pick', 'spell_out', 'mage_order', 'spell_say', 'spell_fx'); // souffle
MODULES.push('ost', 'ost_march', 'battle', 'battle_near', 'siege', 'siege_cut', 'occupy', 'war_captives', 'ost_plan', 'ost_tick', 'ost_lines', 'ost_hero', 'ost_talk', 'ost_pose', 'gfx_ost', 'ost_fx'); // ost
MODULES.push('stake'); // annonces
MODULES.push('rivieres', 'soil'); // terrain
MODULES.push('relief_flats'); // replats du relief
MODULES.push('flame_light', 'win_light'); // lumières
MODULES.push('dlg_spot', 'ui_solo'); // dialogue ancré
MODULES.push('here'); // écran allégé
MODULES.push('hands_calm'); // mains calmes
MODULES.push('pass_by', 'pass_fx'); // croisements
MODULES.push('drain_water', 'drain_folk', 'gfx_drain_water'); // égouts vivants
MODULES.push('drain_biome', 'drain_finds', 'gfx_drain_deco', 'gfx_drain_life', 'gfx_veil', 'drain_hide'); // égouts vivants 2
MODULES.push('face_data', 'face_mood', 'gfx_face', 'face_fx'); // visages
MODULES.push('drain_band'); // brigands des égouts
MODULES.push('pack_rc', 'pack_cols'); // sauvegarde allégée
MODULES.push('item_pack'); // objets modelés
MODULES.push('face_bones', 'hand_bones'); // corps sculptés
MODULES.push('hero_view', 'view_fx'); // vue du héros
MODULES.push('hearing'); // ouïe du héros
MODULES.push('gfx_hair', 'face_id'); // visages expressifs
const ASSETS = ['./', './index.html', './ui.css', './manifest.json', './icon-192.png', './icon-512.png', './privacy.html', './credits.html', './vendor/three.module.min.js', './vendor/GLTFLoader.js', './vendor/SkeletonUtils.js', './ui_inv.css', './ui_win.css', './ui_fight.css',
  ...MODULES.map((m) => `./src/${m}.js`)];
ASSETS.push('./ui_prog.css', ...['disciplines', 'weapon_life', 'forge_parts', 'mastery', 'physique', 'feats', 'masters', 'taming', 'squad_bonds', 'practice', 'forge_work', 'alchemy', 'circle', 'ui_disc', 'ui_forge', 'ui_alchemy', 'progress_fx'].map((m) => `./src/${m}.js`)); // progression, forge, domptage, escouade
ASSETS.push('./ui_book.css', './fonts/im_fell_english_sc.woff2', './fonts/OFL.txt'); // interface : Grimoire et police d'imprimeur
ASSETS.push('./ui_thumb.css'); // interface : pouce droit épuré (un gros bouton, trois gestes, volet Tout)
ASSETS.push(...['relief', 'gfx_terrain'].map((m) => `./src/${m}.js`)); // relief continu : hauteur et pente d'un point, sol et eau en surfaces lisses
ASSETS.push(...['heft', 'movables', 'haul', 'interact_heft', 'gfx_heft'].map((m) => `./src/${m}.js`)); // objets déplaçables, poids et force
ASSETS.push(...['owner', 'origin', 'outfit'].map((m) => `./src/${m}.js`)); // origine et propriétaire des objets

// Une version entière ou rien. Le jeu (ASSETS : pages, styles, modules) est servi depuis le cache de SA version, jamais depuis le
// réseau d'une autre : après une mise en ligne, une page tenue par l'ancien service worker reste entièrement l'ancienne, puis la
// nouvelle version s'installe à côté, entière, s'active et le titre se recharge dessus (index.html, controllerchange). Avant, le
// réseau passait d'abord et le cache dépannait fichier par fichier : une seule requête ratée glissait un module de l'ancienne
// version dans la nouvelle page, l'édition de liens échouait, le titre restait muet (v21.25.0 sur iPhone).
const VER = CACHE.slice(CACHE.indexOf('-v') + 2), POOL = 8; // version du jeu ; requêtes de front à l'installation (iOS en perd au-delà)
let CODE = null; // chemins du jeu (calculés au premier usage : self.location n'existe pas pour les outils qui lisent les listes)
const isCode = (req) => (CODE || (CODE = new Set(ASSETS.map((u) => new URL(u, self.location.href).pathname)))).has(new URL(req.url).pathname);

async function fill() { // toute la version dans son cache ; reprend où une installation coupée s'était arrêtée
  const c = await caches.open(CACHE), todo = ASSETS.slice();
  const one = async () => {
    for (let u = todo.pop(); u; u = todo.pop()) {
      if (await c.match(u)) continue;
      const res = await fetch(u + '?v=' + VER, { cache: 'no-store' }); // adresse propre à la version : ni le navigateur ni le site ne peuvent rendre une vieille copie
      if (!res.ok) throw new Error(u + ' : ' + res.status);
      await c.put(u, res);
    }
  };
  await Promise.all(Array.from({ length: POOL }, one));
}

self.addEventListener('install', (e) => {
  e.waitUntil(fill().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function serve(req) {
  const c = await caches.open(CACHE), code = isCode(req);
  if (code) { const hit = await c.match(req, { ignoreSearch: true }); if (hit) return hit; } // le jeu : la version installée, sans réseau
  try { // le reste (modèles, sons, textures) : réseau d'abord, copie gardée pour le hors-ligne
    const res = await fetch(req, req.mode === 'navigate' ? undefined : { cache: 'no-cache' });
    if (res.ok && !code) c.put(req, res.clone()); // un fichier du jeu perdu par le navigateur est dépanné par le réseau sans entrer dans le cache de la version
    return res;
  } catch (err) { const hit = await c.match(req, { ignoreSearch: true }); if (hit) return hit; throw err; }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // le Pont Zone 5 n'est jamais mis en cache
  e.respondWith(serve(req));
});
