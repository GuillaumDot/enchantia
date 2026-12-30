// www/src/sim_core.js — Cœur headless : l'ordre exact d'un pas de simulation, d'un nouveau jour et du peuplement d'un monde neuf.
// Frontière hexagonale : ce fichier et tout ce qu'il importe ignorent Three.js, le DOM et l'audio (test.html le vérifie sur la
// fermeture complète des imports). main.js, les tests et scripts/soak.mjs exécutent donc le même code : changer de moteur 3D ne
// touche à aucune règle. Entrée = état + intentions ; sortie = état + file d'événements (state.drainSimEvents).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { getCell } from './grid.js';
import { startLife } from './hero_start.js'; import { startScene } from './start_scene.js';
import { populateTowns } from './town_life.js';
import { populateWild } from './wild_life.js';
import { populateHerds } from './herd.js';
import { stepClockAndWeather, stepAmbientLife, stepDemography, stepEvents, stepCoinValve, stepCorpseCleanup } from './life.js';
import { stepNeeds } from './needs.js';
import { stepVitals, passTime } from './rest.js'; import { stepHearths } from './hearth.js'; import { stepHeroWork } from './work_hero.js'; import { stepSenseReact } from './sense_react.js';
import { installSociety, feedSociety, stepSociety, stepSocietyDay } from './society.js';
import { installProgress } from './practice.js';
import { installWorld, stepWorld } from './world_tick.js';
import { installHaul, stepHaul } from './haul.js'; import { stepTote } from './tote.js'; import { installUse, stepUse, seatedStill } from './obj_use.js'; import { cartSleeps } from './cart_camp.js'; import { postFor } from './work_fit.js';
import { featDay } from './feats.js';
import { stepEcoHunt } from './eco_hunt.js';
import { stepReactions } from './npc_react.js'; import { stepHails } from './hail_npc.js'; // les brigands hèlent avant d'attaquer
import { stepNpcRoutines } from './npc_routine.js';
import { stepCompanions } from './interact_beast.js';
import { stepDayEcology, stepSpoilage, stepAging } from './ecology.js';
import { stepDomains } from './domain.js';
import { stepLocations } from './locations.js';
import { stepChildrenGrowth } from './family.js';
import { stepBondsDay } from './npc_bonds.js';
import { useEnv } from './interact_env.js';
import { healBodies } from './combat_body.js';
import { chemStep } from './combat_chem.js';
import { stepGroundDay } from './ground.js';
import { feedNemesis } from './nemesis.js';
import { stepNemesis, stepNemesisDay } from './nemesis_hunt.js'; import { stepSquadSense } from './squad_sense.js';
import { installClimb, stepClimbWorld } from './climb_ai.js';
import { outfitWorld, stepOutfitDay } from './outfit.js';
import { installOrigin } from './origin.js';
import { installWounds, stepWounds, stepWoundsDay } from './wound_life.js';
import { installCauses, stepCauses } from './cause_tick.js';
import { installRealm, stepRealm } from './realm.js';
import { installZones, stepZones } from './zone_tick.js'; import { installKen, stepKen } from './zone_ken.js';
import { ghostTap, stepGhosts } from './ghosts.js';
import { stepProwl } from './ghost_hunt.js';
import { populateWritings, installWritings, stepWritings } from './writings.js';
import { namesOf } from './npc_names.js';
import { stepMeet } from './npc_meet.js'; // rencontres : qui vient parler au héros, inconnus qui s'abordent
import { installBars, stepBars } from './bar_act.js'; import { stepUnstick } from './unstick.js'; import { feedBalance, stepBalance } from './balance.js'; import { installTraces, stepTraces } from './traces.js'; import { installJostle, stepJostle } from './jostle.js'; import { installFright, stepFright } from './fright.js'; import { installThrong, stepThrong } from './throng.js'; import { stepBlend } from './blend.js'; import { stepLogs, stepLogsDay } from './road_log.js'; // ce qui barre la route, et ce que chacun en fait
import { installWild, stepWildDay } from './wild.js'; import { stepFodderDay } from './fodder.js'; // la nature reprend ce que les hommes n'entretiennent plus
import { installPasture, stepPastureDay } from './pasture.js'; import { stepForestDay } from './forest_life.js'; import { stepFishDay } from './fish_stock.js'; import { stepSmallDay } from './small_life.js'; // faune et flore liées
import { stepDeadwoodDay } from './deadwood.js'; import { stepNeedUseDay } from './need_use.js'; // bois mort, promesses tenues
import { installTrain, stepTrain, trainDay } from './train_life.js'; import { stepHeroTrain } from './train_hero.js';
import { installMind, stepMind } from './mind.js'; // cerveau commun : chaque PNJ choisit ses actes parmi les verbes du héros
import { installBoss, stepBoss } from './boss_tick.js'; // travailler pour un patron, faire route ensemble (boss_*.js, travel_with.js)
import { installTextile } from './textile_life.js'; import { stepTextileDay } from './textile_day.js'; import { installBarter, stepBarter } from './barter_life.js'; import { stepSlates } from './shop_slate.js'; import { installShops } from './shop_words.js'; // échanges, prêts, tuyaux et jours de marché entre habitants (barter_*.js)
import { installCarto, stepCarto } from './cartographers.js'; // cartographes, lieux inexplorés, cartes vendues et achetées (cartographers.js)
import { stepElemTime } from './elem_decay.js'; // éléments : feux qui meurent, corps trempés qui sèchent (elem_*.js)
import { stepWork } from './work_act.js'; // l'ouvrage du héros, coup par coup
import { stepJobWorld } from './job_world.js'; import { stepBuildSites } from './build_world.js'; import { mendOldSave } from './save_mend.js'; import { installWays, stepWays } from './way_life.js'; import { resetNet } from './way_net.js'; import { stepTownWays } from './way_town.js'; import { installWayMind } from './way_mind.js'; // métiers sur leur objet, chantiers des bourgs, blé des fermes
import { installWorks } from './works.js'; import { stepWorks } from './work_crew.js'; import { stepCollapse } from './collapse.js'; import { stepYards } from './town_yard.js'; import { stepCourts, stepCourtsDay } from './backyard.js'; import './work_wear.js'; import './plot_hero.js'; import { stepSites, stepSitesDay, feedSites } from './site_life.js'; import './lanes.js'; import { stepTownBuild, feedWorks, firstWorks } from './work_town.js'; // maisons bâties, abîmées, relevées, pièce par pièce
import './bed_life.js'; // le lit de chacun (pickSpot.own)
import { LINK as CART_LINK } from './cart_road.js'; import * as relief from './relief.js'; import * as heft from './heft.js'; import * as owner from './owner.js';
Object.assign(CART_LINK, { relief, heft, owner }); // rouliers : pente réelle, poids et force, propriétaire de la cargaison (une ligne, après tous les imports : pas de cycle)
import { installWard, stepWard, raiseAlarm } from './ward_watch.js';
import { stepLight } from './light.js';
import { stepLocks } from './locks.js';
import { stepBurglary } from './burglary.js';
import { stepWardDay } from './ward.js';
import { installNews, stepNews, stepNewsDay } from './news.js'; // nouvelles portées par de vrais gens, lettres, Gazette, signalements (news.js)
import { stepAfflict } from './afflict.js'; import { stepWaiting } from './npc_wait.js'; // ceux qui attendent le héros : s'asseoir, feu, torche, plaintes la nuit
import { stepErrands } from './mate_go.js'; import { stepMateCare } from './mate_care.js'; import { stepMateEye } from './mate_eye.js'; import { installWatch } from './mate_watch.js'; // compagnons : courses, soins, repas, regards, veille
import { stepCarrySim } from './carry_sim.js'; import { installImpress } from './impress_links.js'; import { stepRegards } from './regards.js'; import { stepBeastFear } from './beast_fear.js'; // premier regard, peur/fierté/courage, actes et progrès
import { installHomes, stepHomes, stepHomesDay } from './homes.js'; // clés, effraction, échelle du vol, décor des foyers (homes.js)
import { stepCross } from './npc_cross.js'; import { stepSpats } from './npc_spat.js'; import { stepListen } from './listen.js'; import { stepHalt } from './npc_halt.js'; import { waterGoal } from './wild_water.js'; // ce que les habitants se disent en se croisant (npc_cross.js)
import { stepMateAsk } from './mate_ask.js'; import { installMateAsk } from './mate_answer.js'; import { stepPetLife } from './pet_life.js'; import { installPetMenu } from './pet_menu.js'; // demandes des recrues et des bêtes domptées
import { installMemory, stepMemory, stepMemoryDay } from './memo_tick.js'; // souvenirs, questions, savoir, héros et prodiges, recrues (memo_tick.js)
import { installShadows, stepShadows, stepShadowsDay } from './sneak_tick.js'; // discrétion : habitudes, carnet, assassins (sneak_tick.js)
import { installChores, stepChores } from './chores.js'; // puits, cruche, marché, taverne, auberge (chores.js)
import { installSurvival, stepSurvival } from './survival.js'; // gourdes en peau, eau de route, fil et tendons (survival.js)
import { installReserve } from './reserve_talk.js'; import { installKnown } from './tid_known.js'; // réserve des habitants : noms tus, mensonges, langues déliées (reserve.js)
import { installFealty, stepFealty, stepFealtyDay } from './fealty_tick.js'; // fidélité de chacun envers qui il sert : rester, défendre, trahir, partir (fealty.js)
import { stepLevels } from './levels.js'; import { findStair } from './stairs.js'; import { toteOf } from './tote.js'; import { grabbed } from './movables.js';
import { ugOf } from './mine_map.js'; import { propsOf } from './mine_props.js'; import { peopleMine } from './mine_life.js'; import { useMine } from './mine_walk.js'; import { shift, manStations, stepMineCrew } from './mine_crew.js'; import { depthOf } from './under.js';
import { smells } from './reserve.js'; import { reactTo } from './hail.js'; import { stepDefeat } from './defeat.js'; import { stepCaptives } from './captives.js'; import './sf_catch.js'; import { stepFightCrowd } from './sf_crowd.js'; import { linkFightLine } from './sf_crowd_say.js'; import './sf_decor.js'; import './spell_cast.js'; import { stepSpells } from './spell_out.js'; import { markDay, mageFalls } from './mage_order.js'; // le héros resté à terre : dépouillé, pris, soigné (defeat.js)
import { installViews } from './views_talk.js'; import { stepViewsDay } from './views_feed.js'; // avis que chacun se forge, et qu'on se dit (views.js)
import { installBlood } from './blood_talk.js'; import { stepBlood } from './blood_seen.js'; // sang versé : qui l'a fait, ce qu'on en sait, ce qu'on en fait (blood_*.js)
import { installOst, stepOst } from './ost_tick.js'; import { installMercs, stepMercs } from './merc_tick.js'; // compagnies de mercenaires : au plus offrant, selon les besoins du pays (merc.js)
import { installLaws, stepLaws } from './law_tick.js'; import { installAmity, stepAmity } from './amity_tick.js'; import { installPowers, stepPowers } from './power_tick.js'; // entente des bourgs : commerce, pactes, rixes (amity.js) ; lois de chaque bourg selon son seigneur, bien et mal de chacun (laws.js, soul.js)

const FL = MATH_CAPS.FLAGS, N = {};
export const SIM = Object.freeze({ TICK_S: 0.1, TICKS_PER_MIN: 10, TICKS_PER_DAY: 14400, NPC_MAX: 2048, SAVE_MAX: 90000 }); // NPC_MAX = tampon de state.createWorldState (createWorldState.CAP ; un humain mort garde sa place, une place de bête se reprend)

// Monde neuf : le héros d'abord (son départ décide de l'écart des meutes), puis bourgs, nature, bétail. À appeler après installCollide.
export function populateWorld(s, hero) { installWorks.clear();
  resetNet(); getCell.sparse(s.grid, true); // les routes du premier jour (way_net.js) ; l'île se peuple sans générer un seul chunk entier (grid.js)
  const p = startLife(s, hero), sp = s.start; // vagabond : strict minimum, départ tiré par la graine en zone 1 (hero_start.js)
  populateTowns(s); // habitants des villes, villages et hameaux (settlement.js)
  populateWild(s, sp.x, sp.y); // meutes, hardes, ours, camps de brigands et de chasseurs (wild_life.js)
  populateHerds(s, sp.x, sp.y); // bétail des fermes + repaire du wyrm (herd.js)
  populateWritings(s); // éclaireurs cartographes (explorers.js), avant les tenues : eux aussi partent vêtus de leur état
  startScene(s); // ce que le départ du héros trouve autour de lui : miséreux, loup, abri (start_scene.js)
  stepTextileDay.first(s); outfitWorld(s); // tisserands et tailleurs à leur atelier (textile_day.js) ; tenue de métier, outils possédés ou loués : personne ne porte rien par hasard (outfit.js)
  getCell.sparse(s.grid, false);
  return p;
}

// Branche sur l'état les règles qui s'y accrochent (monde neuf ou rechargé) : geôle, écoutes des événements (pratique, renommée).
// Après installCollide et le peuplement ; sans effet la deuxième fois. simTick l'appelle de lui-même si on l'a oublié.
export function installSim(s) {
  if (s.simOn) return s;
  installWorks(s); stepLevels.load(s); findStair.busy = (st) => !!(toteOf(st, st.playerIdx) || grabbed(st, st.playerIdx)); // étages et caves : le niveau sauvegardé (levels.js), les bras pris (stairs.js)
  passTime.more = (st, m) => { stepHearths.pass(st, m); stepElemTime.pass(st, m); stepOst.pass(st, m); }; // sommeil, attente : le feu brûle, qui veille le nourrit (hearth.js)
  installSociety(s);
  installProgress(s); // la pratique écoute les événements du cœur (s.taps, practice.js)
  if (!s.taps.includes(feedSociety)) s.taps.push(feedSociety); // les actes du héros, vus ou non : même écoute (society.js), donc aussi sous Node
  if (!s.taps.includes(feedNemesis)) s.taps.push(feedNemesis); // ceux que le héros a marqués s'en souviennent, en bien ou en mal (nemesis.js)
  if (!s.taps.includes(mageFalls)) s.taps.unshift(mageFalls); // un mage qui tombe laisse une rune (mage_order.js)
  if (!s.taps.includes(feedWorks)) s.taps.push(feedWorks); if (!s.taps.includes(feedSites)) s.taps.push(feedSites); if (!s.taps.includes(ghostTap)) s.taps.push(ghostTap); // morts sans repos : qui reviendra hanter (ghosts.js)
  installWorld(s); // monde vivant : climat, stocks des bourgs, attelages (world_tick.js)
  installHaul(s); // les habitants rangent et réagissent quand on déplace leurs objets (haul.js)
  installUse(s); stepNpcRoutines.seated = seatedStill; stepNpcRoutines.cart = cartSleeps; stepNpcRoutines.post = postFor.plan; stepNpcRoutines.water = waterGoal; ugOf.shut = propsOf.shut; ugOf.reset(s); stepNpcRoutines.layer = shift; stepLight.mine = propsOf.lamps; useMine.before = peopleMine; useMine.after = (st, i, U, k) => manStations(st, U, depthOf(getNpc(st, i, N).gridX)); // mines (mine_map.js, mine_crew.js) ; bêtes assoiffées à la berge (wild_water.js) ; bancs, caisses, charrettes, lanternes : on s'en sert sans les déplacer (obj_use.js)
  installClimb(s); // grimpe et vol : qui grimpe ne marche pas, qui vole passe partout (climb_ai.js)
  installOrigin(s); // le héros retient d'où lui vient chaque ouvrage (origin.js)
  installWounds(s); // chaque coup laisse sa marque, là où il porte (wound_life.js)
  installCauses(s); // raisons d'être : chaque meute, harde, monstre, bande, ermite a sa fiche et sa cause (cause_tick.js)
  installRealm(s); // le royaume : roi, garde royale, garnisons, trésor (realm.js)
  installZones(s); // les cinq zones, leurs sous-zones, leurs foyers ; la zone de chacun (zone_tick.js)
  installWritings(s); // livres et écrits : registre, écoute des naufrages et des morts (writings.js)
  namesOf(s); // prénoms uniques par bourg, avant le premier dialogue (npc_names.js)
  installMind(s); // buts, plans et quêtes des habitants (mind.js)
  installWard(s); // le guet : quarts, chemin de ronde, herses closes la nuit (ward_watch.js)
  installWild(s); installPasture(s); // habitants de départ de chaque lieu, abandon lu par le rendu (wild.js)
  installNews(s); // ce qui arrive naît en un lieu et ne voyage qu'avec quelqu'un (news.js)
  installKen(s); // ce que le héros sait des pays : vu, entendu, lu (zone_ken.js)
  installWatch(s); installMateAsk(); installPetMenu(); // un compagnon veille quand le héros dort (mate_watch.js, lu par rest.sleepFor) ; recrues et bêtes demandent, on leur répond (mate_answer.js, pet_menu.js)
  installHomes(s, raiseAlarm); // maisons fermées en absence, clés du foyer, réactions à l'effraction, échelle du vol (homes.js)
  installMemory(s); installBlood(s); // l'île se souvient : souvenirs, questions, savoir, héros (memo_tick.js) ; chaque coup qui porte, et qui l'a porté (blood_talk.js)
  installImpress(s); // l'apparence, la peur, la fierté, les actes pèsent sur la vie de chacun (impress_links.js)
  installShadows(s); // verres à la taverne, routines apprises, vrais assassins (sneak_tick.js)
  installChores(s); // eau des puits, cruches, abreuvoirs, garde-manger rempli au marché, repas à la taverne, nuit à l'auberge (après installShadows)
  installReserve(s); installKnown(); // ce que chacun consent à dire, et à qui (reserve_talk.js) ; « je le savais déjà » entre passants (tid_known.js)
  installViews(s); // avis de chacun dans les causeries, voix, logis des commanditaires sur la carte (views_talk.js)
  installBoss(s); // places, commis, route à deux : crochets du cerveau et de la routine (après installMind et installShadows)
  installBarter(s); installShops(); installTextile(s); // tisserands, teinturiers, tailleurs et leurs clients (textile_life.js) ; troc, vente, dons, prêts et tuyaux entre voisins (après installViews et installBoss)
  installCarto(s); // ateliers de cartographe, curieux qui partent dans les blancs de la carte (après installMind, installMemory et installBarter)
  installFealty(s); // fidélité : écoutes, crochets du combat et du dialogue (fealty_tick.js)
  installSurvival(s); // gourde de route des habitants, eau au puits pour le héros, tendons du dépeçage (après installChores et installHomes)
  installLaws(s); installAmity(s); installPowers(s); linkFightLine(); installMercs(s); installOst(s); // l'entente entre bourgs, après la mémoire et le royaume (amity_tick.js) ; les lois des bourgs (maires, roi en place) et l'âme de chacun : après installRealm (law_tick.js)
  reactTo.smells = smells; // le brigand qui hèle flaire le « je n'ai rien » comme le héros flaire un mensonge (reserve.js -> hail.js)
  if (s.start) firstWorks(s); // premier jour : des maisons déjà en chantier (work_town.js)
  startScene.late(s); // monde neuf seulement : la charrette du convoi pillé rejoint celles des rouliers (start_scene.js)
  if (!s.taps.includes(feedBalance)) s.taps.push(feedBalance); // bousculé, poussé : il vacille, se rattrape ou tombe (balance.js)
  installBars(s); // devant un obstacle : contourner, dégager, demander de l'aide (après tous ceux qui mènent la routine : bar_act.js)
  installTraces(s); // chopes vides, restes, tessons : laissés là, puis rangés (traces.js)
  installJostle(s); installFright(s); installThrong(s); // la foule : gêne et égards, peur de proche en proche, attroupements et main tendue
  installTrain(s); installWays(s); installWayMind(s); // s'exercer au mannequin et à la cible (train_life.js) ; sentiers, routes, parvis construits : la couche du sol se refait, chacun peut battre son sentier (ways.js, way_mind.js)
  mendOldSave(s); // une partie v22.3 à v22.5 : parcelles, pans de mur, postes déplacés, héros resté allongé (save_mend.js)
  s.simOn = true;
  return s;
}

// Passage à un nouveau jour (minuit, ou nuit dormie au feu de camp) : écologie, péremption, âges, fiefs, lieux, démographie, crises.
export function simDay(s) {
  stepDayEcology(s); stepSpoilage(s); stepAging(s); stepDomains(s); stepLocations(s); stepDemography(s);
  stepEvents(s); stepCoinValve(s); stepCorpseCleanup(s); stepChildrenGrowth(s); useEnv.regrow(s); stepBondsDay(s); stepSocietyDay(s); stepNewsDay(s); populateHerds.breed(s);
  markDay(s); healBodies(s); stepWoundsDay(s); featDay(s); stepGroundDay(s); stepWardDay(s); stepHomesDay(s); stepNemesisDay(s); // os ressoudés (combat_body.js) ; exploits du jour (feats.js) ; ce qui traîne au sol se gâte ou s'efface (ground.js)
  stepOutfitDay(s); stepTextileDay(s); // l'ouvrage des ateliers de l'étoffe (textile_day.js) ; loyers des outils loués, outils et tenues rachetés au bourg (outfit.js, owner.js)
  stepWildDay(s); // lieux qui se vident : la nature reprend ses droits par stades (wild.js)
  stepFodderDay(s); // fenaison l'été, foin des granges l'hiver pour vaches, chevaux, chèvres, moutons (fodder.js)
  stepPastureDay(s); stepForestDay(s); stepFishDay(s); stepSmallDay(s); stepLogsDay(s); // prés broutés et fumés, chablis et semis, poissons et petit gibier qui se refont
  stepShadowsDay(s); // contrats, cibles étudiées de loin, méfiance qui retombe (assassins.js, stealth.js)
  stepDeadwoodDay(s); stepNeedUseDay(s); // le bois mort retombe au pied des arbres ; ce qu'on a rapporté sert vraiment (deadwood.js, need_use.js)
  trainDay(s); stepTownWays(s); stepTownBuild(s); stepCourtsDay(s); stepSitesDay(s); // l'exercice des brigands qu'on n'a pas vus (train_life.js) ; un bourg par jour regarde quel chemin lui manque (way_town.js)
  stepViewsDay(s); // ce qu'il a vu, vécu, entendu hier change son avis (views_feed.js)
  stepMemoryDay(s); // oubli, gloire qui s'use, dons révélés, regret des recrues (memo_tick.js)
  stepFealtyDay(s); // solde, faim, temps, colère du bourg : la fidélité de chacun bouge (fealty_feed.js)
  stepCarto.day(s); stepWritings.day(s); // ateliers des cartographes, relève des éclaireurs, papier des gens de plume, écrits perdus (cartographers.js, writings.js)
  return s.day;
}

// Un pas de 100 ms (1 minute de jeu = 10 pas). Retourne 0 (rien), 1 (nouvelle minute) ou 2 (nouveau jour, simDay déjà appliqué).
// L'ouvrage d'une minute ne tombe pas dans un seul pas (à l'heure pleine, 30 ms : une image figée) : `at(p)` donne à chaque étape lourde son pas
// dans la minute. Au nouveau jour, tout se fait d'un coup : la partie est sauvée juste après.
export function simTick(s) {
  if (s.net) return s.net.tick(s); // invité sur l'île d'un ami : c'est chez lui que le monde avance, ici on le reflète (online_mirror.js)
  if (!s.simOn) installSim(s);
  s.tick++; const e0 = s.events.length;
  const clk = stepClockAndWeather.tick(s); // 1 min de jeu = 1 s réelle
  stepLevels(s, !!clk); if (clk === 2) simDay(s); // étages et caves : la pièce qu'on ne visite plus revient au rez-de-chaussée (levels.js)
  if (clk) simTick.due.set(s, clk === 2 ? -1 : s.minute); const at = (p) => (clk === 2 ? 2 : s.sub === p && simTick.due.get(s) === s.minute ? 1 : 0);
  if (clk && s.minute % 10 === 0) stepAmbientLife(s, 10);
  stepNeeds.clock(s, clk); stepVitals(s, at(1)); // besoins des habitants (needs.js) ; loi du corps pour tous, héros compris (body.js, rest.js)
  stepSociety(s, at(2)); stepWorld(s, clk); stepZones(s, at(9)); stepRealm(s, at(2)); stepHaul(s, clk); stepTote(s); stepUse(s, clk); stepCauses(s, at(3)); stepCarto(s, at(3)); stepWritings(s, at(3)); if (s.host) s.host.tick(s); stepHails(s); stepReactions(s); stepFightCrowd(s); stepEcoHunt(s); stepMind(s, at(4)); stepBars(s, clk); stepNpcRoutines(s); stepUnstick(s); stepBalance(s, clk); stepTraces(s, clk); stepJostle(s, clk); stepFright(s, clk); stepThrong(s); stepBlend(s); stepMeet(s); stepCompanions(s); stepWaiting(s, clk); stepAfflict(s, clk); stepWard(s); stepLight(s); stepLocks(s); stepBurglary(s, raiseAlarm); stepHomes(s, raiseAlarm); stepNews(s, at(2)); // réactions au danger, chasse et fuite des bêtes, buts des habitants (mind.js), routines PNJ, rencontres (npc_meet.js), compagnons, guet (rondes, alertes), lumières de la nuit, serrures, cambriolages
  stepClimbWorld(s); // ceux qui grimpent, ceux qui volent, et les PNJ qui décident de le faire (climb_ai.js)
  stepWounds(s, clk); stepBlood(s, clk); // sang qui coule, regards sur le héros (wound_life.js, wound_seen.js) ; qui saigne, qui l'a blessé, ce qu'on en fait (blood_seen.js)
  stepShadows(s, clk); stepChores(s, clk); stepSurvival(s, clk); // ce que le héros ne voit pas, le carnet, l'assassin en chasse (sneak_tick.js)
  stepCarrySim(s, clk); stepRegards(s, at(5)); stepBeastFear(s, at(5)); // regards.js : on s'incline, on toise, on recule devant qui passe ; lames tirées ou rangées, cercles tracés d'avance, ce que les témoins en pensent (carry_sim.js)
  stepGhosts(s, clk); stepProwl(s, clk); // les morts sans sépulture apparaissent la nuit près du héros ; les meurtriers tuent loin de lui (ghosts.js, ghost_hunt.js)
  stepErrands(s); stepMateCare(s, clk); stepMateEye(s, clk); stepMateAsk(s, clk); stepPetLife(s, clk); // les compagnons vivent leur vie : petites courses, soins, repas, ce qu'ils voient (mate_*.js)
  stepBarter(s, clk); stepSlates(s, clk); // part de chaque métier à l'aube, denrées rangées le soir, prêts en retard (barter_life.js) ; qui quitte son commerce écrit son heure de retour (shop_slate.js)
  stepBoss(s, clk); // la journée chez le patron, les commis, la route à deux (boss_tick.js)
  stepNemesis(s, clk); stepSquadSense(s); stepMemory(s, at(6)); stepCross(s, at(7)); stepSpats(s, clk, 1); stepAmity(s, clk); stepPowers(s, clk); stepHalt(s, e0); stepListen(s); // ceux qui se parlent s'arrêtent (npc_halt.js cale leurs phrases, avant que listen.js les dise) ; l'ennemi juré revient te chercher, l'allié juré te salue (nemesis_hunt.js) ; l'escouade imite le chef qui se baisse (squad_sense.js) ; les passants se passent nouvelles, souvenirs, avis et savoir (npc_cross.js) ; le héros suit la conversation qu'il écoute (listen.js)
  stepFealty(s, clk); // à bout, on part ou on trahit (fealty_acts.js)
  stepMercs(s, clk); stepOst(s, clk); // l'aube des compagnies : solde, marché, contrats ; l'heure : route et repas (merc_tick.js) ; les osts : levée, marche, bataille, siège, occupation (ost_tick.js)
  stepLaws(s, clk); // couvre-feu, édits de l'aube, condamnés, aveux (law_tick.js), après le jour du royaume
  stepHearths(s, clk); stepElemTime(s, clk); stepLogs(s, clk); // feux de camp vivants (hearth.js), éléments (elem_decay.js)
  stepSenseReact(s, clk); // qui vient d'entendre un bruit s'en étonne (sense_react.js)
  stepKen(s, at(8)); // ce que le héros voit et apprend des pays qu'il traverse (zone_ken.js)
  stepMineCrew(s, clk); stepHeroWork(s); stepWork(s, s.playerIdx, SIM.TICK_S); // relèves des mineurs (mine_crew.js) ; couper, miner : l'ouvrage du héros, coup par coup (work_hero.js)
  stepJobWorld(s, clk); stepBuildSites(s, clk); stepWorks(s, clk); stepSites(s, clk); stepCollapse(s, clk); stepYards(s, clk); stepCourts(s, clk); stepWays(s, clk); stepTrain(s, clk); stepHeroTrain(s, clk); // métiers sous les yeux du héros (job_world.js), chantiers des bourgs (build_world.js), chemins qu'on construit (way_life.js)
  stepDefeat(s, clk); stepCaptives(s, clk); stepSpells(s); if (clk && !s.combat) chemStep(s); // huile, feu, vapeur, sang : le sol vit et s'efface (combat_chem.js ; en combat, un pas par tour de table)
  return clk;
}
simTick.due = new WeakMap(); // minute dont l'ouvrage court encore : dormir ou charger la change, le reste est abandonné

export { worldHash, worldCheck } from './sim_check.js'; // empreinte et invariants du monde (tests, soak)
