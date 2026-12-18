# Enchantia v21 — repères pour travailler vite

RPG de simulation mobile (Three.js, PWA + Capacitor). Le jeu est dans `www/` : `www/src/*.js` (micro-modules ES), `www/test.html`
(suite de tests, aussi lancée sous Node par le CI), `www/sw.js` (cache hors ligne). `scripts/` = assets et soak, `tools/` = outils
de travail (hors du jeu, jamais servis). Spécification : la « bible v21 » dans les fichiers du projet. Réponses à l'user : en
français, courtes.

## Commandes (tout est dans `tools/`, l'en-tête de chaque fichier donne ses options)

| Besoin | Commande |
|---|---|
| Tout vérifier avant de rendre la main | `node tools/check.mjs` (`--fast` règles seules, `--browser`, `--soak 7 70`) |
| Suite de tests sous Node, ou une partie | `node tools/test.mjs` (4 processus, ~30 s) · `--only 'Arbo|sol'` · `--times` (les plus lents) · `--jobs 1` (en série, comme le CI) · `--list` · `--seed 4242` |
| Pousser, ouvrir ou mettre à jour la PR (attribution vérifiée, assignée) ; état de la CI | `node tools/pr.mjs --title "…" --body /tmp/corps.md` · `--body` seul · `--ci [N]` |
| Ajouter / synchroniser / retirer un module | `node tools/addmod.mjs foo --block "domaine" [--core] [--new "rôle"]` · `--sync` · `--rm foo` |
| Prévoir une fusion de PR | `node tools/merge.mjs plan 85 86 89 … [--test]` |
| Fusionner un lot de PR | `node tools/merge.mjs run 85 86 … [--union]` puis `node tools/check.mjs` |
| Points LINK entre fils | `node tools/links.mjs --open` · `--open --write` met à jour `docs/LINKS.md` |
| Captures du jeu | `node tools/pw/shot.mjs out.png --at 40,52 --hour 18 --wait 20 [--dpr 2] [--win map]` |
| Perf avant/après | `node tools/pw/perf.mjs --base origin/main --at 40,52 --passes 2` |
| Imports réels + tests + partie dans Chromium | `node tools/pw/browser.mjs` |
| Passage d'une version à la suivante dans WebKit (moteur de l'iPhone), vrai service worker | `/usr/bin/python3.12 tools/wk/upgrade.py --sw --maxage 0 /tmp/ancien:title:45 .:title:60 .:title:40` (`--fail motif=N` : réseau instable) |
| Habits, sacs, outils qui se traversent, là où ça se voit | `node tools/pw/clip.mjs --where [--pose 'idle\|walk\|sit'] [--only robe] [--seams --root /tmp/base]` (`--all` : cachées aussi) |
| Niveau des sons : fichiers famille par famille (EAV-5 contre main, avant/après audio_soft) ; banc du vrai moteur (chaque variante à 3 m, énergie sur le bus SFX) | `node tools/audio_levels.mjs ['act_\|step_'] [--check]` · `node tools/pw/audio.mjs --mix [--keys a,b] [--root /tmp/base] [--scenes]` |
| Le son se lance-t-il sur iPhone : règle du geste de WebKit, vrais clics, niveau de sortie (`--fake` : départ sans geste) | `pulseaudio -D` puis `/usr/bin/python3.12 tools/wk/sound.py [--fake] [--tap resume] [--taps 2]` |
| Monde complet N jours | `node scripts/soak.mjs 7 100` (CI : job `soak`) |
| Poids de la sauvegarde | `node tools/savesize.mjs 7 10` |
| Faune : qui tient les places d'êtres (espèce, nouvelles places), fiches du registre des causes | `node tools/fauna.mjs 7 30 --every 10 [--only 'fox\|lynx' --lines]` |
| Fidélité : qui sert qui (héros, chef, maire, roi…), paliers franchis, départs, trahisons, phrases entendues | `node tools/fealty.mjs 7 20 --every 5 [--recruits 3 --hungry --lines --who 'chief\|hero']` |
| Sang versé : souvenirs (blessé sans raison, repoussé à bon droit, mordu), ce que font les témoins d'un blessé selon ce qu'ils savent, soins, phrases | `node tools/blood.mjs 7 5 [--brawl 3] [--lines]` (`--brawl N` : N rixes posées par jour près du voyageur) |
| Modèles des bêtes de fauna.js (renard, lynx, chamois, chevreuil, goule), squelette posé par beast_quad | `node scripts/make_fauna_glb.mjs [fox …]` |
| Balade en forêt : part du temps où une bête sauvage est en vue, petite faune des bois à l'écran (Node, sans navigateur) | `node tools/balade.mjs [graine] --days 3 --walks 6 --hours 1` |
| Carte, plan ASCII d'un bourg, lieux | `node tools/map.mjs png carte.png --at 0,0` · `town brumeval` · `find port` (tous : `--seed N`) |
| Relire les dialogues d'un bourg (réserve, cohérence) et ce que les passants se disent | `node tools/talk.mjs brumeval [--hours 9] [--q who,why,r_life] [--only guard] [--pairs 20]` |
| Premier regard : ce que chacun dégage, sa peur, sa fierté, son cran, ce qu'il pense du héros, réactions de la rue et des passants | `node tools/regard.mjs brumeval [--hero rags\|rich\|plates\|bloody] [--days-dirty N] [--pairs 20] [--only guard]` |
| Clôtures et murets tracés (en travers d'une route, dans l'eau, traversables) | `node tools/fences.mjs [--seed N] [--town brumeval]` |
| Corps physique (pas posés, bassin porté, gestes sans clip) : pellicule clips/physique, trace des pieds, coût | `node tools/pw/body.mjs out.png --scene plat\|pente\|arret\|pivot\|ramasser\|donner\|frapper\|caresser [--dpr 2] [--trace] [--mesure]` ; postures au sol sur pente et rocher, enfoncement par morceau : `--sol [--clips]` |
| Ce qui rentre dans le sol, sommet par sommet, dans une vraie partie (êtres vivants ou morts, objets posés, charrettes) | `node tools/pw/sink.mjs [--at x,y] [--tol 0.05] [--raw]` |
| Objets en l'air ou enterrés dans une vraie partie (bornes, charrettes, ruines, pièces des bourgs, êtres) | `node tools/pw/afloat.mjs [--at x,y] [--sites] [--root /tmp/base]` |
| Touches du pouce droit avant/après (exploration, combat, voix, viser, Tout) | `node tools/pw/hud.mjs /tmp/cap/x [--root /tmp/base] [--only combat] [--dpr 2]` |
| Cinéma du combat dans une vraie partie : zoom puis dézoom d'entrée, réplique, riposte (boutons pressés) | `node tools/pw/cine.mjs /tmp/cine [--dpr 2] [--only dezoom] [--trace]` |
| Fluidité de la caméra sous Node : à-coups (départ sec, arrêt net, saut de focale) du cadrage du combat, des plans, des dialogues, du zoom ; avant/après | `node tools/camfeel.mjs [--base /tmp/base] [--only 'cadrage\|coups'] [--trace dialogue --at 1.0]` |

Lieux graine 7 : Brumeval 40,52 ; Gué-du-Moulin -3,103 ; Port-aux-Saules 144,96 ; colline -52,14 ; pont 99,48. Bourgs, routes et lieux
changent avec la graine (les outils prennent `--seed N`, 7 par défaut) : `node tools/map.mjs find --seed N` avant de viser une case.

## Règles du code (vérifiées par `tools/check.mjs` et `test.html`)

- 220 lignes au plus par module ; au-delà, un module voisin. Exports figés : `test.html` EXPORTS = exports réels
  (`tools/addmod.mjs --sync`). Une aide de plus = propriété de fonction (`hostLan.sentenceMs`, `slopeAt.rise`), pas un export.
- Nouveau module : `tools/addmod.mjs` l'inscrit dans `sw.js` ET `test.html` (ALL, CORE s'il est pur, EXPORTS) dans un bloc de
  domaine à part : deux fils ne se heurtent plus sur les lignes partagées.
- CORE = pur : 0 three, DOM, audio, fetch. Aucun `Math.random` dans tout `www/src`, même en commentaire : `createPrng` / `hash2D`
  (lire un hachage avec `>>>`, jamais `>>`, sinon valeurs négatives).
- Pas de simulation ailleurs que dans `sim_core.js` (`installSim`, `simTick`, `simDay`) : `main.js` délègue, un test l'impose.
- 1 minute de jeu = 1 s réelle, pas de simulation 100 ms (TPM = 10) : un code « par minute » teste le changement de minute.
- `getNpc(s, i, N)` réutilise l'objet passé : une aide qui rappelle `getNpc` avec le même objet écrase l'appelant → `getNpc(s, i, {})`.
- Sauvegarde < 90 Ko (`SIM.SAVE_MAX`). Toute mécanique qui écrit dans `grid.edits` ou `s.w` : `savesize` avant/après, et soak de
  70 jours au moins (la sécheresse arrive au 3e cycle). Jamais de clé d'`ext` d'une seule lettre majuscule (alias de `save.js`).
- Ne jamais retirer une entrée de `s.structures` (l'indice est dans la grille) : la marquer. `worldOf(s)` crée `s.w` à la demande :
  `if (s.w)` ne dit pas qu'un monde est installé.
- `s.blocked(x, y)` = décor seul ; `s.blocked(x, y, self)` = décor + êtres + coins diagonaux.
- Un catalogue qui importe beaucoup se construit au premier usage, pas à l'import (cycle d'imports = TDZ).
- Héros : tourner par `mv.yaw` (loco.js annule `rotation.y`). CSS : `[hidden]` doit gagner sur `display` (règle globale de ui.css) ;
  pas d'animation `scale` sur un élément placé par `transform`.
- Graine du monde fixée AVANT le chargement des modules (`globalThis.ENCHANTIA_SEED` ; `boot.js` dans le jeu, `--seed` dans les
  outils) : `SETTLEMENTS`, `ROADS`, `SITES` sont ceux de cette graine (`townCell.seed`). Jamais de case de bourg écrite en dur dans
  un test ou un module : la tirer du tracé (`t.x`, `t.gates`, `t.spots`, `t.works`, `t.kits`).
- Version (sw.js `CACHE` et index.html `#ver`, égales) : changée seulement à la fusion sur main.

## Pièges qui reviennent

- **Hauteur du sol : jamais `ctx.hmap[((y & 63) << 6) | (x & 63)]`** : fenêtre repliée de 64 cases, juste à ~20 cases du héros seulement
  (bornes posées en l'air ou enterrées de 6 m). `loco.groundSmooth(h, wx, wz)`, `groundSmooth.cell(h, x, y)` ou `relief.heightAt` ; un test l'impose.
- **Un `//` collé en milieu de ligne avale le code qui suit** : arrivé 5 fois (loco, unrest, audio, gfx_atmos…). `node --check` ne
  le voit pas ; `tools/check.mjs` avertit sur les lignes modifiées. Commentaire = fin de ligne, après le dernier `;`.
- Pas de commentaire dans une chaîne de shader (casse le module dans le navigateur seulement) : `tools/pw/browser.mjs`.
- Deux fils peuvent émettre le même nom d'événement avec deux sens, ou ranger leur état sur le corps sous le même nom (`u.grip` : escalade
  et prise en main, le monde ne s'affichait plus) : `tools/merge.mjs plan` liste les deux. Un état du corps = un nom propre au module (`u.gripS`).
- Une fusion verte sous Node peut casser la vraie partie : `tools/pw/browser.mjs` avant toute fusion, et jouer la mécanique fusionnée dans une
  vraie partie (`tools/pw/shot.mjs --steps`, vrais boutons), pas seulement sur planche.
- Un `cmd | tail` masque le code de sortie : écrire dans un fichier puis lire.
- **Caméra** : tout mouvement passe par un ressort critique, en cascade quand il part d'un coup (`stepFollow.glide`) ; jamais `Math.max` entre deux
  réglages qui bougent (cassure de vitesse : `stepFollow.smax`), jamais de raideur ni de focale qui saute. `tools/camfeel.mjs` avant/après : 0 à-coup.
- **Niveau d'un son ajouté** (pack, import) : le mesurer contre le son de main qu'il remplace avant de le brancher (`tools/audio_levels.mjs`, puis
  `tools/pw/audio.mjs --mix`) ; les EAV-5 sortaient 5 à 12 dB trop fort (pas, coups, gestes). Réglage par famille : `audio_soft.js` (TRIM, CAP).
- **Son sur iPhone** : un AudioContext ne part, et ne repart après un appel ou une autre appli, que dans un geste (toucher relâché, clic,
  touche ; un doigt posé, pointerdown, ne compte pas). Hors geste, `resume()` ne rend jamais la main : ne jamais l'attendre
  (`unlockAudio.arm` / `unlockAudio.wake`, native_bridge.js). Le bouton silencieux coupe le son web (règle d'iOS).
- Un test n'utilise que ce qu'il importe : `M` ne tient que CORE (+ sim_worker, save, lan, bridge_pvp) ; un module chargé dans `M` par un
  autre test (`M.npc_look`) casse `--only` et la suite en parallèle → `M.x || await import(SRC + 'x.js')`.
- Bug signalé par l'user : rejouer SON geste exact en vraie partie, plusieurs fois et sur plusieurs cases (un tirage 1 fois sur 4 a survécu
  au premier correctif : PR 159 puis 166) ; chercher toutes les causes avant de rendre la main.
- Navigateur : servir par `page.route` (serveur http en arrière-plan bloqué) ; cliquer par `evaluate(el.click())` ; prédicats
  `waitForFunction` synchrones ; un seul navigateur à la fois ; test.html dans un contexte neuf (jamais après index.html).
- Perf swiftshader : ±10 % entre deux passes de la même version → 2 passes au moins, contre une base ; rien ne remplace l'iPhone.
- Mise en ligne : le jeu installé reste ENTIER sur sa version (sw.js sert le jeu depuis le cache de sa version, jamais un fichier du
  réseau mêlé aux siens) ; la nouvelle s'installe à côté, puis le titre se recharge seul dessus. Avant la v21.25.1, une requête ratée
  glissait un module de l'ancienne version dans la nouvelle page : titre affiché, muet, boutons morts (liens cassés, rien à l'écran).
- Un titre qui ne s'arme pas le dit (boot.js : étape, panne, « Réessayer », « Réparer »). Rien d'autre ne teste WebKit ni le service
  worker : avant une fusion, `tools/wk/upgrade.py` depuis un arbre de la version en ligne (`git worktree add /tmp/ancien origin/main`).

## Façon de travailler (règles de l'user)

- Un fil par mission, branche partie de main à jour, une PR ; un ajout sur un domaine déjà couvert va dans son fil.
- Fusion par lots dès 4-5 PR finies, dans un fil « Harmoniser et fusionner » : `merge.mjs plan`, puis `run`, `check`, soak ;
  commit de fusion (jamais squash, sinon GitHub ne marque pas les PR fusionnées) ; fusion sur main après la carte de décision
  validée par l'user. Juste avant : `git fetch` et `merge-base --is-ancestor` sur chaque tête de PR (commits arrivés entre-temps).
- Points LINK : un fil lit un voisin sans en dépendre (`docs/LINKS.md`) ; à la fusion, accorder les noms marqués ✗.
- Avant de commencer : lire les notes mémoire du domaine. En fin de fil : note mémoire du domaine + Graphify `remember` des
  règles durables. Captures pour l'user : `/mnt/project-files/rendu/`, DPR 2.
- CI : jobs test, soak (le plus long : 7 à 35 min), android sur chaque PR ; ios seulement sur main et à la demande (jamais bloquant).
  Un nouveau push annule le run en cours de la même PR. Suivre la CI par `subscribe_pr_activity`, ou `tools/pr.mjs --ci`, jamais en boucle.
- Rythme d'un fil : `test.mjs --only` pendant le travail, `check.mjs --fast` à chaque commit, `check.mjs --browser` une fois avant la PR.
