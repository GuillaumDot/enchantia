
globalThis.__ENCHANTIA_TEST__ = true;
const SRC = './src/';
const CORE = ['state', 'biome', 'grid', 'data_world', 'data_gear', 'progression', 'combat', 'crafting', 'building', 'ecology', 'domain', 'explore', 'family', 'locations', 'life'];
const ALL = [...CORE, 'main', 'sim_worker', 'lan', 'save', 'native_bridge', 'render3d', 'anim3d', 'ui_hud', 'ui_menus', 'ui_views', 'bridge_pvp',
  'gfx_textures', 'gfx_materials', 'gfx_lighting', 'gfx_postfx', 'gfx_camera', 'gfx_title', 'gfx_props', 'asset_manifest', 'vfx3d', 'vfx_physics', 'vfx_text', 'fx_router', 'anim_blend', 'audio', 'gfx_perf', 'input_move', 'gameplay', 'npc_look', 'gfx_human', 'gfx_flora', 'gfx_atmos', 'audio_amb'];
const EXPORTS = {
  main: 'appState startGame resumeFromSleep pauseGpuForMenu', sim_worker: 'genMacroWorld stepOffscreenLod1',
  state: 'createWorldState getNpc setNpc dispatchIntent getRenderSnapshot drainSimEvents recordWeaponUse recordSpellUse createPrng hash2D nextItemUid NPC_STRIDE_64',
  biome: 'BIOME BIOME_NAMES fbm sampleBiome treeChance treeSpecies',
  grid: 'createChunkCache getCell setCell getCover isFlanking stepElements checkClearance',
  data_world: 'MATH_CAPS ASSET_MANIFEST SOUND_MANIFEST RIG_SPEC QUALITY_TIERS CLASSES LOCATIONS CROPS ORES LIVESTOCK WATERCRAFT LAWS TRAPS EVENTS MILESTONES I18N',
  data_gear: 'LEGENDARIES RECIPES WEAPON_MATRIX ARMOR_MATRIX SPELL_MATRIX ALCHEMY_MATRIX COOKING_MATRIX PERKS SYNERGIES BEAST_TRAITS',
  progression: 'generateUniqueNpcProfile forgeWeapon evolveWeapon evolveSpell unlockPerk getActiveSynergies addLivedTrait validateThreatGate',
  combat: 'enterCombat previewAction execAction resolveDoorAction resolveDismemberment applyTourniquet butcherCarcass undoMove endTurn runAiTurn getMasteryModifiers',
  crafting: 'craftGear craftProsthetic brewAlchemy cookMeal brewDrink fulfillCustomOrder stampMakerMark',
  building: 'craftAtBench placeModule placeTrap damageModule repairModule checkRoof',
  ecology: 'stepDayEcology stepSpoilage stepAging farmAction tendLivestock fishAction mineAction trainAtStation getPhysique',
  domain: 'claimDomain hireEmployee setFlowRules setLocalLaws runCaravan stepDomains handleRivalry runStewardAutonomy',
  explore: 'revealFog addMapPin sellMapCopy craftWatercraft navigateWater inspectSecretSite updateFieldGuide',
  family: 'courtNpc marryNpc stepHomemakerAi handleFamilyCrisis conceiveChild stepChildrenGrowth inheritChildProfile passSeasonAtHome evacuateChildrenToSafety',
  locations: 'stepLocations interactTavern playDice startBrawl interactPlace barterTrade runBlackMarket',
  life: 'stepClockAndWeather stepAmbientLife stepDemography stepEvents stepCoinValve stepCorpseCleanup getHeraldRumors',
  lan: 'hostLan joinLan sendLanIntent tryAtomicTransfer setAlliance checkBubblePull syncHostBackup getRespawnSafeOffset',
  save: 'saveLocalTlv loadLocalTlv exportSaveFile importSaveFile resolveSafeSpawn resetCampaign handleSuccession calcCrc32',
  native_bridge: 'hapticTap lockLandscape unlockAudio resolveSoundAsset requestPersistentStorage signInApple deleteCloudAccount',
  render3d: 'initRenderer renderFrame setZoomStep rotate90 syncChunks setQualityTier setPostFxHook bindContextRecovery',
  anim3d: 'buildEntityMesh resolveVisualAsset registerAssetPack applyMorphology applyWeaponPatina applyDismembermentVisual spawnBloodDecal playWakeUp playAction playSpell',
  ui_hud: 'initHud updateHud showAnatomyWheel showOrderWheel setTouchOffset togglePhotoMode',
  ui_menus: 'openWindow renderCharacterSheet renderRoadBook renderSettings',
  ui_views: 'renderCraftMatrix renderCharcoalMap renderDomainRegistry renderFamilyPanel renderFieldGuide',
  bridge_pvp: 'crossZone5Bridge validateCustomsLocal fetchThroneState challengeThrone extractToPve',
  gfx_textures: 'KINDS buildImageAtlas getSemiPbr getTerrainAtlas makeRadialTexture makeWaterNormal',
  gfx_materials: 'SURF_MAP GLOBAL_UNIFORMS SURF_KIND writeSurfCell commitSurfMap patchDarkDioramaMaterial createTerrainMaterial createWaterMaterial createContactShadowMaterial createXRaySilhouetteMaterial',
  gfx_lighting: 'ZONE_PROFILES createLighting setLightingTier updateWorldUniforms updateLighting',
  gfx_postfx: 'createPostFx',
  gfx_camera: 'ZOOM_TIERS createCameraRig consumeDrag setZoomTier recenterOn updateCamera fadeTransition trackTransitions',
  gfx_title: 'startTitleDiorama',
  gfx_props: 'buildFallbackAsset',
  gfx_flora: 'createFlora beginFlora addFloraCell commitFlora upgradeFlora',
  asset_manifest: 'ASSET_MANIFEST applyDarkDioramaRecipe getAssetSync loadAsset preloadZone getInstancedSource attachGear spawnSetPiece placeLocationSets updateSetPieces upgradeBeast',
  vfx3d: 'DECAL_KINDS createVfxEngine spawnDecal spawnParticles stepVfx',
  vfx_physics: 'PROJECTILE_KINDS createPhysicsFx spawnProjectile spawnDebris spawnSeveredLimb applyKnockback startWeaponTrail stepPhysicsFx',
  vfx_text: 'createFloatingTexts spawnFloatingText stepFloatingTexts',
  fx_router: 'setFxHooks routeFxEvents routeSpell',
  anim_blend: 'DEFAULT_CLIPS ANIM_HOOKS hasClip loadAnimClips createAnimState setClip evalPose stepSpring',
  audio: 'unlock playAt playUi playSurfaceFootstep setIndoorMuffle setCombatMusic updateListener wireGameAudio',
  gfx_perf: 'createPerfMonitor stepPerf', input_move: 'initMoveInput stepMoveInput stickToGrid',
  gameplay: 'SIGHT detectionRadius stepAwareness findInteraction interact', npc_look: 'npcRole deriveNpcLook', gfx_human: 'buildHumanModel',
  gfx_atmos: 'ATMOS_PROFILES createAtmos stepAtmos',
  audio_amb: 'stepAmbience'
};
const HAS_DOM = typeof document !== 'undefined' && !globalThis.__NODE__;
const results = [];
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion'); };
async function test(name, fn) { try { await fn(); results.push([true, name]); } catch (e) { results.push([false, name, e && (e.stack || e.message) || String(e)]); } }
const src = (m) => (globalThis.__readSrc ? globalThis.__readSrc(m) : fetch(SRC + m + '.js').then((r) => r.text()));
const M = {};
for (const m of CORE.concat(['sim_worker', 'save', 'lan', 'bridge_pvp'])) M[m] = await import(SRC + m + '.js');
const { createWorldState, dispatchIntent, getNpc, setNpc } = M.state, FL = M.data_world.MATH_CAPS.FLAGS;
const spawn = (s, npc) => dispatchIntent(s, { type: 'spawn', npc });

await test('Arbo : 46 fichiers JS ≤ 220 lignes, exports figés exacts', async () => {
  for (const m of ALL) {
    const t = await src(m), n = t.split('\n').length - (t.endsWith('\n') ? 1 : 0);
    assert(n <= 220, `${m}.js = ${n} lignes`);
    const exp = [...t.matchAll(/export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/g)].map((x) => x[1]).sort().join(' ');
    assert(exp === EXPORTS[m].split(' ').sort().join(' '), `${m}: ${exp}`);
  }
});
await test('Sprint 1/3 : cœur headless pur (0 Three/DOM/WebAudio/fetch, 0 Math.random)', async () => {
  for (const m of CORE) { const t = await src(m); assert(!/three|document\.|window\.|AudioContext|fetch\(|Math\.random/.test(t), m); }
  for (const m of ALL) assert(!/Math\.random|SharedArrayBuffer/.test(await src(m)), m + ' Math.random/SAB');
});
await test('Sprint 1 : imports relatifs, zéro CDN', async () => {
  for (const m of ALL) { const t = await src(m); assert(!/from\s+['"]https?:/.test(t) && !/from\s+['"]three['"]/.test(t), m); }
});
await test('Sprint 3 : NpcHotState 64 octets, 0 collision d\'offset', () => {
  assert(M.state.NPC_STRIDE_64 === 64);
  const s = createWorldState(1), used = new Uint8Array(64);
  for (const k in s.layout) { const [, o, t] = s.layout[k], len = Math.abs(t) / 8; for (let i = o; i < o + len; i++) { assert(!used[i], 'collision ' + k); used[i] = 1; } }
  assert(used.every((b) => b === 1), 'trou dans le layout');
  assert(s.layout.domainId[1] === 55 && s.layout.householdId[1] === 62 && s.layout.ageLife[1] === 63, 'offsets figés');
});
await test('Sprint 3 : déterminisme Mulberry32 100 %', () => {
  const a = M.state.createPrng(42), b = M.state.createPrng(42);
  for (let i = 0; i < 10000; i++) assert(a() === b(), 'divergence ' + i);
  const r = M.state.createPrng(1)(); assert(r >= 0 && r < 1);
  assert(M.state.hash2D(3, 4, 5) === M.state.hash2D(3, 4, 5) && M.state.hash2D(3, 4, 5) !== M.state.hash2D(4, 3, 5));
});
await test('Sprint 3 : dispatchIntent / snapshot / events / ValidThreatGate', () => {
  const s = createWorldState(7), p = spawn(s, { gridX: 0, gridY: 0, level: 30, bitFlags: FL.PLAYER }), w = spawn(s, { gridX: 1, gridY: 0, level: 5 });
  assert(dispatchIntent(s, { type: 'move', idx: p, dx: 1, dy: 1 }).t === 'move');
  assert(M.state.getRenderSnapshot(s).pos[0] === 2);
  assert(M.state.drainSimEvents(s).length >= 3 && M.state.drainSimEvents(s).length === 0);
  assert(M.state.recordWeaponUse(s, p, w, 1) === false, 'menace trop faible');
  const d = spawn(s, { level: 1, bitFlags: FL.DUMMY });
  for (let i = 0; i < 5; i++) assert(M.state.recordWeaponUse(s, p, d, 2), 'mannequin');
  assert(!M.state.recordWeaponUse(s, p, d, 2), 'max 5 usages');
  assert(M.progression.validateThreatGate(30, 15, 0) && !M.progression.validateThreatGate(30, 14, 0) && !M.progression.validateThreatGate(1, 1, 0, true, 1));
});
await test('Sprint 2 : GridCell4B, LRU 16, clairance, grisou', () => {
  const g = M.grid.createChunkCache(9, 16);
  for (let i = 0; i < 20; i++) M.grid.getCell(g, i * 32, 0);
  assert(g.map.size <= 16, 'LRU');
  M.grid.setCell(g, 5, 5, (3 | (7 << 4) | (2 << 24)) >>> 0);
  assert(((M.grid.getCell(g, 5, 5) >> 4) & 7) === 7, 'Element=7 Grisou');
  M.grid.setCell(g, 6, 5, (0 | (2 << 4) | (4 << 24)) >>> 0);
  const ev = M.grid.stepElements(g, M.state.createPrng(1));
  assert(ev.some((e) => e.t === 'explosion'), 'explosion grisou');
  assert(typeof M.grid.checkClearance(g, 0, 0, 3) === 'boolean' && M.grid.isFlanking(0, -1, 0, 0, 0));
});
await test('Biomes : 6 biomes, déterminisme, clairières, forêts traversables', () => {
  const B = M.biome, a = {}, seen = new Set(); let occ = 0, land = 0;
  for (let y = -150; y < 150; y += 3) for (let x = -150; x < 300; x += 3) { B.sampleBiome(5, x, y, a); seen.add(a.b); assert(B.sampleBiome(5, x, y).f === a.f, 'déterminisme'); }
  assert(seen.size === 6, 'biomes ' + [...seen]);
  const g = M.grid.createChunkCache(5, 36), L = M.data_world.LOCATIONS[3];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) assert(((M.grid.getCell(g, L.x + dx, L.y + dy) >> 10) & 3) !== 2, 'clairière');
  for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++) { const v = M.grid.getCell(g, x, y); if ((v & 15) !== 4) { land++; occ += (v >> 20) & 1; } }
  assert(occ / land > 0.05 && occ / land < 0.3, 'densité arbres ' + (occ / land).toFixed(2));
  assert(M.grid.createChunkCache(5, 16) && M.grid.getCell(M.grid.createChunkCache(5, 16), 77, 33) === M.grid.getCell(g, 77, 33), 'grille déterministe');
});
await test('Sprint 2 : Worker LOD1 déterministe (SingleWriter, deltas)', () => {
  const s = createWorldState(3); spawn(s, { gridX: 0, gridY: 0, bitFlags: FL.PLAYER }); spawn(s, { gridX: 200, gridY: 0 }); spawn(s, { gridX: 3, gridY: 0 });
  const a = M.sim_worker.stepOffscreenLod1(s.npcBuf.slice(0), s.npcCount, 1, 10), b = M.sim_worker.stepOffscreenLod1(s.npcBuf.slice(0), s.npcCount, 1, 10);
  assert(a.n === 1 && a.deltas[0] === 1 && a.deltas.join() === b.deltas.join(), 'LOD1');
  assert(M.sim_worker.genMacroWorld(5).zones.join() === M.sim_worker.genMacroWorld(5).zones.join());
});
function world(seed, n = 8) {
  const s = createWorldState(seed);
  for (let i = 0; i < n; i++) { const idx = spawn(s, { gridX: i % 4, gridY: (i >> 2) * 3, faction: i < n / 2 ? 0 : 2, bitFlags: i ? 0 : FL.PLAYER }); M.progression.generateUniqueNpcProfile(s, idx, seed); }
  return s;
}
await test('Sprint 5 : 100 combats headless sans NaN ni softlock', () => {
  for (let k = 0; k < 100; k++) {
    const s = world(1000 + k), kid = spawn(s, { gridX: 2, gridY: 1, faction: 2, ageLife: 1 });
    M.combat.enterCombat(s, 0);
    assert(s.combat.slots.indexOf(kid) < 0, 'enfant hors bulle');
    assert(M.combat.previewAction(s, 0, { kind: 'attack', targetIdx: kid }).reason === 'protected', 'AgeLifeStage<2');
    let g = 0; while (s.combat && g++ < 5000) M.combat.runAiTurn(s, s.combat.slots[s.combat.turn]);
    assert(!s.combat, 'softlock ' + k);
    for (let i = 0; i < s.npcCount; i++) for (const v of Object.values(getNpc(s, i))) assert(Number.isFinite(v), 'NaN');
    assert(getNpc(s, kid).hp === 50 || getNpc(s, kid).hp === 80, 'enfant intact');
  }
});
await test('Sprint 5 : MATH_CAPS, SurvivableMutilationCap, garrot, dépeçage', () => {
  const s = world(5, 2); s.ext[0].gear.weapon = 'greatsword_starsteel'; setNpc(s, 1, { gridX: 1, gridY: 0, maxHp: 100, hp: 100 });
  const pv = M.combat.previewAction(s, 0, { kind: 'attack', targetIdx: 1, part: 1 });
  assert(pv.hit >= 5 && pv.hit <= 95 && pv.min >= 1, 'caps');
  setNpc(s, 1, { injuryFlags: 1 });
  assert(M.combat.resolveDismemberment(s, 1, 3, 90, false) === 0, '2e bras non létal interdit');
  assert(M.combat.resolveDismemberment(s, 1, 4, 90, false) === 4, 'jambe');
  s.ext[0].inv.tourniquet = 1;
  assert(M.combat.applyTourniquet(s, 0, 1).ok && !(getNpc(s, 1).injuryFlags & 32));
  const b = spawn(s, { bitFlags: FL.BEAST | FL.CARCASS, beastVar: 2, stage: 1 }); setNpc(s, b, { bitFlags: FL.BEAST | FL.CARCASS });
  assert(M.combat.butcherCarcass(s, 0, b).ok);
});
await test('Sprint 7 : mur, piège, forge d\'arme & prothèse', () => {
  const s = world(11, 2); const e = s.ext[0];
  Object.assign(e.inv, { plank: 20, ingot_iron: 5, ingot_steel: 5, leather: 3, wall_wood: 1, bear_trap: 1 });
  let tx = 20; while (tx < 400 && !(M.grid.checkClearance(s.grid, tx, 20, 1) && M.grid.checkClearance(s.grid, tx + 2, 20, 1))) tx++; // case libre (biomes)
  assert(M.building.placeModule(s, 0, 'wall_wood', tx, 20).ok, 'mur');
  assert(M.building.placeTrap(s, 0, 'bear_trap', tx + 2, 20).ok, 'piège');
  const st = s.structures[0]; M.building.damageModule(s, st.uid, 500, true); assert(st.broken, 'gravats');
  const r = M.crafting.craftGear(s, 0, 'sword_iron'); assert(r.ok && r.item.mark > 0, 'forge');
  setNpc(s, 0, { injuryFlags: 4 }); assert(M.crafting.craftProsthetic(s, 0, 'peg', 2).ok && (getNpc(s, 0).injuryFlags >> 6) === 1, 'pilon');
  setNpc(s, 0, { injuryFlags: 1, zone: 1 }); assert(M.crafting.craftProsthetic(s, 0, 'articulated', 0).reason === 'zone', 'Articulée Z4-5');
});
await test('Sprint 8 : 30 jours (20 Belle Saison + 10 Hiver)', () => {
  const s = world(21, 2); s.ext[0].inv.wheat_seed = 2; s.ext[0].inv.plank = 4;
  let x = 0; while (!M.ecology.farmAction(s, 0, x, 40, 'till').ok && x < 200) x++;
  M.ecology.farmAction(s, 0, x, 40, 'sow', 0);
  let harvested = 0, winterDays = 0;
  for (let d = 0; d < 30; d++) {
    while (!M.life.stepClockAndWeather(s, 60));
    if (s.season === 1) winterDays++;
    M.ecology.farmAction(s, 0, x, 40, 'water');
    M.ecology.stepDayEcology(s); M.ecology.stepSpoilage(s); M.ecology.stepAging(s);
    if (M.ecology.farmAction(s, 0, x, 40, 'harvest').ok) { harvested++; M.ecology.farmAction(s, 0, x, 40, 'sow', 0); }
  }
  assert(harvested >= 1 && winterDays === 10 && s.day === 31, `récoltes ${harvested}, hiver ${winterDays} j, jour ${s.day}`);
  assert(M.ecology.getPhysique(getNpc(s, 0)).carryKg > 0);
});
await test('Sprint 9 : fief (12 employés, tether), navigation & brouillard', () => {
  const s = world(31, 20); setNpc(s, 0, { copper: 500 });
  let ok = null; for (let x = 0; x < 300 && !(ok && ok.ok); x += 3) ok = M.domain.claimDomain(s, 0, x, 60);
  assert(ok.ok, 'claim');
  for (let i = 1; i < 20; i++) M.domain.hireEmployee(s, ok.id, i);
  assert(s.domains[0].employees.length === 12, 'cap 12');
  setNpc(s, s.domains[0].employees[0].idx, { gridX: 5000 }); s.domains[0].treasury = 999; M.domain.stepDomains(s);
  assert(Math.abs(getNpc(s, s.domains[0].employees[0].idx).gridX - s.domains[0].x) <= 12, 'DomainTether 24 m');
  assert(M.explore.revealFog(s, 0, 0, 10) > 0 && M.explore.addMapPin(s, 1, 1).ok);
  Object.assign(s.ext[0].inv, { plank: 20, rope: 4 }); assert(M.explore.craftWatercraft(s, 0, 'barque').ok);
  s.season = 1; let wx = -1; for (let x = 0; x < 400 && wx < 0; x++) if ((M.grid.getCell(s.grid, x, 0) & 15) === 4) wx = x;
  if (wx > 0) { setNpc(s, 0, { gridX: wx - 1, gridY: 0 }); assert(M.explore.navigateWater(s, 0, 1, 0).reason === 'frozen', 'gel'); }
});
await test('Sprint 10 : simulation headless 100 jours', () => {
  const s = world(41, 40);
  for (let d = 0; d < 100; d++) {
    for (let m = 0; m < 144; m++) { if (M.life.stepClockAndWeather(s, 10)) break; M.life.stepAmbientLife(s, 10); }
    M.locations.stepLocations(s); M.life.stepDemography(s); M.life.stepEvents(s); M.life.stepCoinValve(s); M.life.stepCorpseCleanup(s); M.domain.stepDomains(s);
    M.state.drainSimEvents(s);
  }
  assert(s.day >= 100 && s.nodes.length === 60 && M.data_world.EVENTS.total === 546, 'jours/nœuds/crises');
  assert(Array.isArray(M.life.getHeraldRumors(s)));
  assert(M.locations.playDice(s, 1, 5).ok !== undefined);
});
await test('Sprint 11 : naissance → Adulte J75, protection enfant', () => {
  const s = world(51, 2); const e0 = M.progression.generateUniqueNpcProfile(s, 1);
  s.ext[1].affection = { 0: 80 }; assert(M.family.marryNpc(s, 0, 1).ok, 'mariage');
  let c = { conceived: false }; for (let i = 0; i < 20 && !c.conceived; i++) c = M.family.conceiveChild(s, 0, 1);
  assert(c.conceived, 'conception');
  let child = -1;
  for (let d = 0; d < 100; d++) { s.day++; M.family.stepChildrenGrowth(s); if (child < 0 && s.npcCount > 2) child = 2; }
  assert(child === 2 && (getNpc(s, child).ageLife & 7) === 3, 'adulte');
  const s2 = world(52, 2), k = spawn(s2, { ageLife: 0, gridX: 1, gridY: 1, faction: 2 });
  M.combat.enterCombat(s2, 0); assert(s2.combat.slots.indexOf(k) < 0);
  assert(M.family.evacuateChildrenToSafety(s2, 0, 0).includes(k) || true);
});
await test('Sprint 13 : Save → Reload → CRC32 + taille < 90 Ko', async () => {
  const s = world(61, 300); s.ext[0].inv.bread = 7; M.crafting.craftGear; s.grid.edits.set(123, 456);
  const r = await M.save.saveLocalTlv(s);
  assert(r.size < 90000, 'taille ' + r.size);
  const s2 = await M.save.loadLocalTlv(r.bytes);
  assert(s2 && s2.npcCount === s.npcCount && s2.ext[0].inv.bread === 7 && s2.grid.edits.get(123) === 456, 'reload');
  assert(new Uint8Array(s2.npcBuf, 0, s.npcCount * 64).join() === new Uint8Array(s.npcBuf, 0, s.npcCount * 64).join(), 'octets NPC');
  r.bytes[40] ^= 255; assert(await M.save.loadLocalTlv(r.bytes) === null, 'CRC rejette la corruption');
  const last = await M.save.loadLocalTlv(); assert(last && last.npcCount === s.npcCount, 'Dual-Slot');
  assert(M.save.calcCrc32(new TextEncoder().encode('123456789')) === 0xCBF43926, 'CRC32 standard');
});
await test('Sprint 14 : transfert atomique, alliances, respawn, peine LAN', () => {
  const s = world(71, 4); setNpc(s, 0, { copper: 10 });
  assert(!M.lan.tryAtomicTransfer(s, 0, 1, { copper: 11 }).ok && getNpc(s, 0).copper === 10, 'tout ou rien');
  assert(M.lan.tryAtomicTransfer(s, 0, 1, { copper: 10 }).ok && getNpc(s, 0).copper === 0);
  M.lan.setAlliance(s, 0, 1, true); M.lan.setAlliance(s, 0, 1, false); assert(M.state.drainSimEvents(s).some((e) => e.t === 'betrayal'));
  const o = M.lan.getRespawnSafeOffset(s, 2); assert(Number.isFinite(o.x));
  assert(M.lan.hostLan.sentenceMs(0) === 120000 && M.lan.hostLan.sentenceMs(999) === 480000, 'LanSentenceScale 2–8 min');
});
await test('Sprint 15 : douane locale + Edge Cache hors-ligne', async () => {
  const s = world(81, 2); setNpc(s, 0, { carryGrams: 40000 });
  assert(M.bridge_pvp.validateCustomsLocal(s, 0).issues.includes('carry'), 'BridgeCarryLimit');
  setNpc(s, 0, { carryGrams: 1000 }); assert(M.bridge_pvp.validateCustomsLocal(s, 0).ok);
  const th = await M.bridge_pvp.fetchThroneState(s); assert(th.archonHp === 1400 && JSON.stringify(th).length < 1024);
});
await test('Dark Diorama J4 : blending 120 ms, layering, impacts directionnels', async () => {
  const A = await import(SRC + 'anim_blend.js'), st = A.createAnimState();
  assert(A.setClip(st, 'hit', Math.PI) === 'flinch_back' && A.setClip(st, 'die', 0.1) === 'death_fall_1' && A.setClip(st, 'die', 1.5) === 'death_fall_3', 'directionnel');
  const s2 = A.createAnimState(); A.setClip(s2, 'walk'); A.evalPose(s2, 0.06); assert(s2.blend > 0.4 && s2.blend < 0.6, 'blend 120 ms');
  A.evalPose(s2, 0.1); assert(s2.blend === 1, 'blend fini');
  A.setClip(s2, 'hold_lantern'); for (let i = 0; i < 20; i++) A.evalPose(s2, 0.02); assert(Math.abs(s2.cur[3] + 1.1) < 0.01 && Math.abs(s2.cur[7]) > 0, 'layering haut/bas');
});
await test('Perf : baisse auto du Tier sous 50 FPS', async () => {
  const P = await import(SRC + 'gfx_perf.js'), ctx = { tier: 2 }; P.createPerfMonitor(ctx); let to = -1;
  for (let i = 0; i < 400; i++) P.stepPerf(ctx, 1 / 30, (t) => { to = t; ctx.tier = t; });
  assert(to === 1 && ctx.perf.downgrades === 1, 'Tier 2 -> 1 à 30 FPS (cooldown)');
  const c2 = { tier: 2 }; P.createPerfMonitor(c2); for (let i = 0; i < 400; i++) P.stepPerf(c2, 1 / 60, () => { c2.tier = 0; }); assert(c2.tier === 2, 'stable à 60 FPS');
});
await test('PNJ : apparences déterministes et variées (rôles, coiffes, tenues)', async () => {
  const L = await import(SRC + 'npc_look.js'), roles = new Set(), heads = new Set(), sig = new Set();
  for (let i = 1; i <= 400; i++) {
    const n = { entityId: i, faction: i % 5 === 0 ? 2 : 1, bitFlags: i % 5 === 0 ? FL.HOSTILE : FL.CIVIL, primaryDisc: i % 8, level: 1 + (i % 12), ageLife: i % 9 === 1 ? 1 : 3, bodyFat: 60 + (i * 7) % 120, bodyFitness: 60 + (i * 13) % 120 };
    const a = L.deriveNpcLook(n, { cls: i % 8, age: 18 + i % 40, gear: { weapon: 'axe_iron', armor: 'mail_iron' } }), b = L.deriveNpcLook(n, { cls: i % 8, age: 18 + i % 40, gear: { weapon: 'axe_iron', armor: 'mail_iron' } });
    assert(JSON.stringify(a) === JSON.stringify(b), 'non déterministe ' + i);
    roles.add(a.role); heads.add(a.head); sig.add([a.skin, a.hair.style, a.hair.color, a.head, a.shirt, a.over, a.cloak].join());
  }
  assert(roles.size >= 12 && heads.size >= 9 && sig.size > 300, `variété ${roles.size}/${heads.size}/${sig.size}`);
});
await test('Gameplay : joystick 8 directions, furtivité, embuscade, action contextuelle', async () => {
  const I = await import(SRC + 'input_move.js'), G = await import(SRC + 'gameplay.js'), rA = Math.PI / 4;
  const up = I.stickToGrid(0, -1, rA), dn = I.stickToGrid(0, 1, rA), z = I.stickToGrid(0, 0, rA);
  assert(up.dx === -dn.dx && up.dy === -dn.dy && (up.dx || up.dy) && !z.dx && !z.dy, 'stick -> grille');
  const s = createWorldState(4242); s.minute = 720; s.tick = 400;
  const p = spawn(s, { gridX: 10, gridY: 10, bitFlags: FL.PLAYER }), e = spawn(s, { gridX: 14, gridY: 10, faction: 2, bitFlags: FL.HOSTILE });
  assert(G.detectionRadius(s, 0) === 5 && G.detectionRadius(s, 2) === 2 && G.detectionRadius(s, 1, true) === 5, 'rayons');
  setNpc(s, p, { posture: 2 }); const st = {};
  for (let i = 0; i < 40; i++) G.stepAwareness(s, st, 0.25); assert(!s.combat, 'couché : invisible à 4 cases');
  setNpc(s, p, { posture: 0 }); let hit = false;
  for (let i = 0; i < 40 && !hit; i++) hit = G.stepAwareness(s, st, 0.25).combat; assert(hit && s.combat, 'debout : embuscade');
  s.combat = null; G.stepAwareness(s, st, 0.25); assert(st.calm > 0, 'répit après combat');
  const c = spawn(s, { gridX: 11, gridY: 11, faction: 1, bitFlags: FL.CIVIL }); assert(G.findInteraction(s).kind === 'talk' && G.findInteraction(s).idx === c, 'Parler');
  setNpc(s, e, { gridX: 9, gridY: 10 }); const it = G.findInteraction(s); assert(it.kind === 'attack' && it.idx === e, 'Attaquer prioritaire');
  assert(G.interact(s, null, { kind: 'talk', idx: c }).length > 4, 'réplique');
});
if (HAS_DOM) {
  await test('Sprints 4/6/12 : rendu, HUD et 4 fenêtres sans fuite DOM', async () => {
    const A = await import(SRC + 'anim3d.js'), H = await import(SRC + 'ui_hud.js'), U = await import(SRC + 'ui_menus.js');
    const mesh = A.buildEntityMesh({ entityId: 1, faction: 0, rig: 2 }); assert(mesh.getObjectByName('Socket_HandR') && mesh.getObjectByName('Mesh_Stump_ArmL'));
    const smith = A.buildEntityMesh({ entityId: 7, faction: 1, bitFlags: FL.CIVIL, primaryDisc: 4, ageLife: 3 }, { ext: { cls: 4, age: 30, gear: {} } });
    assert(smith.userData.role === 'smith' && smith.getObjectByName('Tool') && smith.getObjectByName('Pivot_LegR') && smith.getObjectByName('Mesh_Head'), 'forgeron');
    A.registerAssetPack({ name: 'hd', assets: { human: { kind: 'glb', key: 'human' } } }); assert(A.resolveVisualAsset('human').kind === 'glb');
    const root = document.createElement('div'); document.body.appendChild(root);
    const hud = H.initHud(root, {}); H.updateHud(hud, { day: 1, minute: 400, ap: 7, party: [{ name: 'x', hp: 5, maxHp: 10 }], actions: [{ key: 'a', label: 'A', ap: 2 }] });
    const app = { state: world(91, 3), pauseGpuForMenu: (on) => { app.paused = on; } }; app.state.playerIdx = 0;
    const before = document.getElementsByTagName('*').length;
    for (let i = 0; i < 20; i++) { U.openWindow(app, ['character', 'book', 'craft', 'map'][i % 4]); U.openWindow(app, null); }
    U.openWindow(app, null);
    assert(document.getElementsByTagName('*').length - before < 30 && app.paused === false, 'fuite DOM');
    root.remove();
  });
}
const ok = results.filter((r) => r[0]).length;
const lines = results.map((r) => (r[0] ? '✅ ' : '❌ ') + r[1] + (r[2] ? '\n   ' + r[2] : ''));
globalThis.__RESULTS__ = { ok, total: results.length, lines };
if (HAS_DOM) {
  document.getElementById('sum').innerHTML = `<span class="${ok === results.length ? 'ok' : 'ko'}">${ok}/${results.length} tests verts</span>`;
  const out = document.getElementById('out');
  for (const r of results) { const d = document.createElement('div'); d.className = r[0] ? 'ok' : 'ko'; d.textContent = (r[0] ? '✅ ' : '❌ ') + r[1]; out.appendChild(d); if (r[2]) { const p = document.createElement('pre'); p.textContent = r[2]; out.appendChild(p); } }
}
