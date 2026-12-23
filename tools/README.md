# Outils de domaine d'Enchantia

Une ligne par outil : chercher par mot (`grep -i 'faune' tools/README.md`), puis lire l'en-tête du fichier pour ses options.
Les outils qui servent à tout fil (check, test, ctx, pr, addmod, links, shot, browser, soak, savesize, map) sont dans `CLAUDE.md`.
Un nouvel outil s'inscrit ici, pas dans `CLAUDE.md`.

| Besoin | Commande |
|---|---|
| Où part le temps d'un test ou d'un script (profil CPU : fonctions les plus chères, cumulé et propre) | `node tools/prof.mjs --only '^Cerveau commun'` · `node tools/prof.mjs scripts/soak.mjs 7 5` · `--top 20` |
| Prévoir une fusion de PR | `node tools/merge.mjs plan 85 86 89 … [--test]` |
| Fusionner un lot de PR | `node tools/merge.mjs run 85 86 … [--union]` puis `node tools/check.mjs` |
| Fluidité d'une vraie partie : images longues et leur cause, dessins, triangles, programmes compilés | `node tools/pw/fluid.mjs --at 40,52 --secs 24 [--root /tmp/base] [--who] [--still]` |
| Temps de chargement par étape (titre, création, début de partie) : processeur, écrans figés, programmes | `node tools/pw/load.mjs [--root /tmp/base] [--top 12]` |
| À-coups de la simulation (pas de 100 ms trop longs, et la fonction en cause ; empreinte du monde avant/après) | `node tools/tick.mjs --at 40,52 --mins 240 [--from 8] [--phase] [--root /tmp/base]` |
| Perf avant/après | `node tools/pw/perf.mjs --base origin/main --at 40,52 --passes 2` |
| Passage d'une version à la suivante dans WebKit (moteur de l'iPhone), vrai service worker | `/usr/bin/python3.12 tools/wk/upgrade.py --sw --maxage 0 /tmp/ancien:title:45 .:title:60 .:title:40` (`--fail motif=N` : réseau instable) |
| Habits, sacs, outils qui se traversent, là où ça se voit | `node tools/pw/clip.mjs --where [--pose 'idle\|walk\|sit'] [--only robe] [--seams --root /tmp/base]` (`--all` : cachées aussi) |
| Niveau des sons : fichiers famille par famille (EAV-5 contre main, avant/après audio_soft) ; banc du vrai moteur (chaque variante à 3 m, énergie sur le bus SFX) | `node tools/audio_levels.mjs ['act_\|step_'] [--check]` · `node tools/pw/audio.mjs --mix [--keys a,b] [--root /tmp/base] [--scenes]` |
| Le son se lance-t-il sur iPhone : règle du geste de WebKit, vrais clics, niveau de sortie (`--fake` : départ sans geste) | `pulseaudio -D` puis `/usr/bin/python3.12 tools/wk/sound.py [--fake] [--tap resume] [--taps 2]` |
| Faune : qui tient les places d'êtres (espèce, nouvelles places), fiches du registre des causes | `node tools/fauna.mjs 7 30 --every 10 [--only 'fox\|lynx' --lines]` |
| Fidélité : qui sert qui (héros, chef, maire, roi…), paliers franchis, départs, trahisons, phrases entendues | `node tools/fealty.mjs 7 20 --every 5 [--recruits 3 --hungry --lines --who 'chief\|hero']` |
| Sang versé : souvenirs (blessé sans raison, repoussé à bon droit, mordu), ce que font les témoins d'un blessé selon ce qu'ils savent, soins, phrases | `node tools/blood.mjs 7 5 [--brawl 3] [--lines]` (`--brawl N` : N rixes posées par jour près du voyageur) |
| Modèles des bêtes de fauna.js (renard, lynx, chamois, chevreuil, goule), squelette posé par beast_quad | `node scripts/make_fauna_glb.mjs [fox …]` |
| Balade en forêt : part du temps où une bête sauvage est en vue, petite faune des bois à l'écran (Node, sans navigateur) | `node tools/balade.mjs [graine] --days 3 --walks 6 --hours 1` |
| Ce que le héros saisit des conversations d'un bourg (listen.js) : dites, à l'ancienne portée, saisies, bribes, nouvelles apprises | `node tools/listen.mjs 7 5 [--from 17] [--town brumeval] [--curieux] [--verbose]` (~8 s) ; scène à trois couples : `tools/pw/steps/ecoute.json` |
| Textile en vraie partie : rue des ateliers, tisserand et teinturier au poste, achat d'un habit chez le tailleur par les vrais boutons, habit enfilé | `node tools/pw/shot.mjs --steps tools/pw/steps/textile.json --dpr 2` (~7 min, captures `textile_*.png` dans le rendu) ; tenues de vrais habitants avant/après : `node tools/pw/rig.mjs out.png --world 'farmer,farmer,smith,guard,trade:tailor' --days 1 [--root /tmp/main]` |
| Relire les dialogues d'un bourg (réserve, cohérence) et ce que les passants se disent | `node tools/talk.mjs brumeval [--hours 9] [--q who,why,r_life] [--only guard] [--pairs 20]` |
| Premier regard : ce que chacun dégage, sa peur, sa fierté, son cran, ce qu'il pense du héros, réactions de la rue et des passants | `node tools/regard.mjs brumeval [--hero rags\|rich\|plates\|bloody] [--days-dirty N] [--pairs 20] [--only guard]` |
| Génération du monde (tracé, ponts, biomes, jardins, villages, flore) sur 4 graines : compteurs, défauts « ! », empreintes « = » qui ne doivent pas bouger (parties en cours) ; avant/après | `node tools/gen.mjs [--seeds 7,99] [--only 'ponts\|jardins'] [--base /tmp/base]` ; une section par fichier de `tools/gen/` |
| Clôtures et murets tracés (en travers d'une route, dans l'eau, traversables) | `node tools/fences.mjs [--seed N] [--town brumeval]` |
| Corps physique (pas posés, bassin porté, gestes sans clip) : pellicule clips/physique, trace des pieds, coût | `node tools/pw/body.mjs out.png --scene plat\|pente\|arret\|pivot\|ramasser\|donner\|frapper\|caresser [--dpr 2] [--trace] [--mesure]` ; postures au sol sur pente et rocher, enfoncement par morceau : `--sol [--clips]` |
| Ce qui rentre dans le sol, sommet par sommet, dans une vraie partie (êtres vivants ou morts, objets posés, charrettes) | `node tools/pw/sink.mjs [--at x,y] [--tol 0.05] [--raw]` |
| Objets en l'air ou enterrés dans une vraie partie (bornes, charrettes, ruines, pièces des bourgs, êtres) | `node tools/pw/afloat.mjs [--at x,y] [--sites] [--root /tmp/base]` |
| Touches du pouce droit avant/après (exploration, combat, voix, viser, Tout) | `node tools/pw/hud.mjs /tmp/cap/x [--root /tmp/base] [--only combat] [--dpr 2]` |
| Cinéma du combat dans une vraie partie : zoom puis dézoom d'entrée, réplique, riposte (boutons pressés) | `node tools/pw/cine.mjs /tmp/cine [--dpr 2] [--only dezoom] [--trace]` |
| Scènes de la caméra dans une vraie partie : arrivée dans un lieu, panorama, contre-champ, téléphone posé, vainqueur, mort | `node tools/pw/scenes.mjs /tmp/sc [--only 'arrivee\|calme'] [--dpr 2]` |
| Fluidité de la caméra sous Node : à-coups (départ sec, arrêt net, saut de focale) du cadrage du combat, des plans, des dialogues, du zoom, des scènes (arrivée, victoire, mort, calme) ; avant/après | `node tools/camfeel.mjs [--base /tmp/base] [--only 'cadrage\|coups'] [--trace dialogue --at 1.0]` |
| Voix des êtres : la voix de chacun dans un bourg, une phrase dite par huit habitants, toutes les humeurs, cris et bêtes, en MP3, par le vrai chemin du jeu mais sans navigateur ; sosies de voix | `node tools/voices.mjs list --town brumeval` · `say out.mp3 --n 8 --emo joy` · `moods` · `cries` · `beasts out.mp3 --kind cow` · `spread` · vraie partie (comédiens chargés, phrases dites, cris joués, mémoire) : `node tools/pw/audio.mjs --voices [--secs 40] [--town brumeval]` |
| Table des comédiens et des cris (www/src/voice_banks.js) relue des fichiers vp_, vo_, beast_ ; sources et crédits de chaque prise dans `tools/voice_plan.mjs` | `node tools/voice_scan.mjs [--check]` · import : `node tools/audio_import.mjs --only '^(vp|vo|beast)_' --banks --credits` |
| Vrais enregistrements libres -> www/audio/*.mp3 : coupe, hauteur, niveau, boucles sans couture, crédits… | `node tools/audio_import.mjs` (options : en-tête du fichier) |
| Quel vrai enregistrement devient quelle clé du jeu (lu par tools/audio_import.mjs), et ses crédits… | `node tools/audio_plan.mjs` (options : en-tête du fichier) |
| Chronique d'une partie sous Node : ce dont l'île se souvient après N jours (memo.js), héros et noirs… | `node tools/chronicle.mjs` (options : en-tête du fichier) |
| Écrit www/credits.html (page Crédits du jeu, servie hors ligne par sw.js)… | `node tools/credits.mjs` (options : en-tête du fichier) |
| Combien d'êtres l'île tient-elle ? Monde complet sous Node (sim_core), population multipliée… | `node tools/crowd.mjs` (options : en-tête du fichier) |
| Fabriquer les modèles du décor (arbres, maisons, murs, meubles, objets) : une recette par famille dans `scripts/decor/`, contrat vérifié (emprise, hauteur, triangles, points d'abord) ; ensuite `foot.mjs` | `node scripts/make_decor.mjs ['barrel\|oak'] [--only trees] [--list]` |
| Grandes salles (taverne, église, château, relais) : plans ASCII d'une graine, présents et absents à leur service, suivi d'un habitant | `node tools/halls.mjs [--seed 7]` · `--life` · `--who 212:692 --at 10.3` · étages et caves de tout bâtiment : `--levels 'tavern\|castle' [--all]` |
| Emprise, prises et points d'abord de chaque modèle, mesurés sur ses vrais triangles (`foot_data.js`, `shape_data.js`) ; `--check` à jour ? ; `--perch` chaque perchoir porte-t-il un corps ? | `node tools/foot.mjs [--check] [--perch] [--show prop_well --climb]` |
| Planche des modèles du décor avec corps témoin | `node tools/pw/decor.mjs` (options : en-tête) |
| Ce qui bloque le pas contre ce qui se voit, case par case, en vraie partie (mur invisible, corps au travers) | `node tools/pw/solid.mjs --at 40,52 [--r 16] [--root arbre]` |
| Portails de ville : franchir chacun au stick et au tap, dans les deux sens (cause si ça coince : porte, décor, gens, chemin) | `node tools/gates.mjs [--seeds 1,2,3] [--days 2] [--hour 10] [--town brumeval] [--list]` |
| Le même passage dans une vraie partie : le corps que l'on voit, au clavier (le cœur seul ne voit pas une pile qui retient le corps) | `node tools/pw/gates.mjs --town brumeval [--secs 12] [--shot dossier]` |
| Portes des maisons en vraie partie (entrer, sortir, stick de biais, battant vu de la rue) | `node tools/pw/doors.mjs [--side 1] [--type inn] [--max 5] [--root /tmp/base]` |
| Escalades en vraie partie : écart à la paroi, pieds posés en haut | `node tools/pw/scale.mjs --at 40,52 [--only 'tree\|well'] [--shots dossier]` |
| Franchir en vraie partie (barrière, étal, tas de bois, muret) : passe-t-il, en combien de temps, vitesse gardée, main sur l'appui, pieds au-dessus, à-coup du bassin ; planche de vignettes ; atelier qui garde le jeu ouvert | `node tools/pw/vault.mjs --what fence_wood [--n 4] [--walk] [--diag] [--npc] [--film planche.png --near] [--ext '{"age":70}'] [--live dossier]` |
| Abord : habitants à leurs meubles, héros et ouvriers dehors (distance au bon point, cap) | `node tools/pw/abord.mjs [--type 'inn\|smithy'] [--out] [--work] [--shots dossier]` |
| Corps des habitants dans une vraie partie : arrêts et départs secs, demi-tours d'un coup, sauts, glissades, dos tourné, debout sur un siège, chaises musicales ; comparer deux arbres (`--root`) | `node tools/pw/vie.mjs --at '44,62;41,57' --hour '9;19' [--qui] [--raw prefixe]` |
| Le mouvement des êtres en vraie partie, os par os : pied ou patte d'appui qui glisse (par état : clip, physique, charge), dans le sol, en l'air, corps qui avance jambes figées, os qui sautent, pivots, départs et arrêts secs | `node tools/pw/allure.mjs --at '40,52;64,31' --hour 9 [--hero] [--qui] [--kind 'sheep\|héros'] [--root /tmp/base] [--json f]` (comparer deux arbres, jamais un chiffre seul) |
| Pellicule d'une foulée de profil (huit images d'un cycle) d'un être qui marche ou court pour de bon | `node tools/pw/foulee.mjs out.png --kind 'habitant\|héros\|sheep' [--at 64,31] [--v 2.6,5] [--root a,b] [--dpr 2]` |
| Déplacements du héros au milieu des gens, dans une vraie partie : arrêts par cause, corps qui se traversent (avant/après) | `node tools/pw/walk.mjs --at 40,52 [--secs 9] [--root /tmp/base]` |
| Gabarit des êtres (rayon, longueur, hauteur, yeux) mesuré sur leurs modèles → `body_data.js` | `node tools/bodies.mjs` (`--check` : vérifie seulement) |
| Modeler les bêtes, les armes et sacs, les humains et leurs habits (sans navigateur) → `www/models` | `node scripts/make_beings.mjs [espèces] [--dry]` · `node scripts/make_gear.mjs [pièces]` · `node scripts/make_humans.mjs [habits\|pièces] --jobs 4 --from /tmp/base/www/models` (arbre du commit 831b07b : corps et habits d’origine) |
| Planche des bêtes, des humains et des armes dans la vraie chaîne de rendu | `node tools/pw/beings.mjs out.png [--only 'wolf\|fox'] [--humans] [--root /tmp/base]` · `node tools/pw/rig.mjs out.png --looks looks.json --clip walk` |
| Gros plan d’êtres dans une vraie partie (charrette, cavalier, héros, loup, habitant, garde) ; `--hit [n]` : le héros lui porte d’abord n vrais coups (bouton Frapper) et l’outil signale ce qui se voit en trop sur le corps (boîte du corps de repli rallumée sur une bête : tête-cube ; pièces dessinées en double sur un humain) | `node tools/pw/near.mjs dossier/ cart mount hero wolf human guard@12` · `node tools/pw/near.mjs dossier/ stag boar wolf human --hit 2 [--root /tmp/base]` |
| Attelages et routes : circulation minute par minute (attentes, croisements, dépassements, chevauchements, sauts), plan des voies d'une route | `node tools/carts.mjs [--seed N] [--days 5] [--where] [--why]` · `--plan r,k` |
| Conduite d'un attelage à l'écran (secousses, virages, écart à sa case, décor frôlé), sans navigateur, 60 images par seconde | `node tools/cartfeel.mjs [--seed N] [--worst] [--trace n] [--root <arbre>]` |
| Deux attelages qui se croisent dans une vraie partie : mesures et vues d'une caméra à part | `node tools/pw/ride.mjs dossier/ [--road r,k] [--views 6] [--dpr 2] [--high 8] [--side 0]` (~4 min ; `--side 0` : une vue de chaque côté de la route) |
| L'argent total de l'île, jour par jour : il ne doit ni fondre ni gonfler sans raison… | `node tools/money.mjs` (options : en-tête du fichier) |
| Vols à la tire, cambriolages, cache-cache, postures, flammes portées la nuit, jour par jour ; qui est tenté | `node tools/pilfer.mjs 7 2 --town 0 --purse 90 [--who] [--say 30]` |
| Entente entre bourgs jour par jour (brouilles, pactes, portes fermées, émissaires, rixes), causes par paire, poids sauvé de `s.w.dpl` : pour doser tensions et apaisements | `node tools/amity.mjs 7 30 --every 5 [--near]` ; en vraie partie : `tools/pw/steps/entente_rixe.json` (rixe, bouton) et `entente_bourgs.json` (maire, panneau, onglet Royaume) |
| Échanges entre habitants, jour par jour : ventes, trocs, dons, prêts rendus, refus, tuyaux, qui vend à qui, répliques en clair | `node tools/barter.mjs 7 3 [--say 14] [--only swap,gift]` |
| Cartographes, jour par jour : éditions, découvertes, voyages des éclaireurs, ventes de cartes, prix, répliques en clair, poids dans la sauvegarde | `node tools/maps.mjs 7 5 [--say 14] [--spots] [--json f]` ; en vraie partie : `tools/pw/shot.mjs --steps tools/pw/steps/cartes.json` (environ 6 min) |
| Une mécanique tue-t-elle des habitants ? Recensement des morts sur N jours : par cause, par état (bête, hostile, roulier, éclaireur, métier), par but en cours, loin de chez soi ; à comparer avec main | `node tools/deaths.mjs 7 40 [--goal 'survey\|map'] [--list 30] [--root /tmp/base]` |
| Étals : heures tenues, par qui, ce qu'ils montrent, affaires conclues au comptoir (marché, stand de vente) | `node tools/stall.mjs 7 3 [--at 30,52] [--log 40]` ; en vraie partie, trois captures : `node tools/pw/shot.mjs --steps tools/pw/steps/etals.json --dpr 2` (8 min) |
| Comment circulent les nouvelles (s.w.nv, news.js) : monde complet sous Node… | `node tools/news.mjs` (options : en-tête du fichier) |
| Poids des pièces portées (www/models/hm_*.glb, LOD0 et LOD1) après cloth_fit.fitSkirt… | `node tools/skin.mjs` (options : en-tête du fichier) |
| Planche 3D des armes et boucliers tels que gfx_arms.armMesh les rend… | `node tools/pw/arms.mjs` (options : en-tête du fichier) |
| Combats joués dans la vraie partie (Chromium) pour attraper les erreurs du rendu… | `node tools/pw/fight.mjs` (options : en-tête du fichier) |
| Planche des habitants d'un vrai monde : tenue, coiffe, armure, arme en main… | `node tools/pw/garb.mjs` (options : en-tête du fichier) |
| Planche des prises en main des humains riggés… | `node tools/pw/grip.mjs` (options : en-tête du fichier) |
| Planche des icônes peintes (ui_icons.js) avec leur nom français… | `node tools/pw/icons.mjs` (options : en-tête du fichier) |
| Planche des humains riggés (human_rig.buildRiggedHuman) posés par un clip… | `node tools/pw/rig.mjs` (options : en-tête du fichier) |
| Remparts : le tour des chemins de ronde marché tous les 10 cm contre les triangles des modèles (Node) | `node tools/ramparts.mjs --seeds 7,11 [--town nom] [--list]` |
| Guet heure par heure d'un lieu : qui est en haut, combien de places parcourues, dangers vus (Node) | `node tools/guard.mjs brumeval` · `all --hours 6` · `--who` |
| Remparts dans une vraie partie : pieds des guetteurs, sauts, montée du héros, vues | `node tools/pw/rampart.mjs --at 40,52 --hour 10 --follow 40` · `--hero` · `--out dossier` |
| Murs traversés et murs invisibles, dans une vraie partie (Chromium)… | `node tools/pw/walls.mjs` (options : en-tête du fichier) |
| Le combat de tools/pw/fight.mjs rejoué dans WebKitGTK (moteur de l'iPhone)… | `/usr/bin/python3.12 tools/wk/fight.py` (options : en-tête du fichier) |
