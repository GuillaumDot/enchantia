# Enchantia v21 — repères pour travailler vite

RPG de simulation mobile (Three.js, PWA + Capacitor). Le jeu est dans `www/` : `www/src/*.js` (micro-modules ES), `www/test.html`
(suite de tests, aussi lancée sous Node par le CI), `www/sw.js` (cache hors ligne). `scripts/` = assets et soak, `tools/` = outils
de travail (hors du jeu, jamais servis). Spécification : la « bible v21 » dans les fichiers du projet. Réponses à l'user : en
français, courtes.

## Commandes (tout est dans `tools/`, l'en-tête de chaque fichier donne ses options)

| Besoin | Commande |
|---|---|
| Tout vérifier avant de rendre la main | `node tools/check.mjs` (`--fast` règles seules, `--browser`, `--soak 7 70`) |
| Tests : ceux que le travail en cours atteint (quelques secondes), une partie, ou toute la suite | `node tools/test.mjs --changed` · `--only 'Arbo|sol'` · sans option : la suite, 4 processus · `--times` · `--jobs 1` (en série, comme le CI) · `--list` · `--seed 4242` · `--verbose` |
| Lire sans tout lire : fiche d'un module, code d'une seule fonction, d'un test, usages d'un nom | `node tools/ctx.mjs loco` · `loco.groundSmooth` · `loco.groundSmooth --use` · `--test 'Royaume'` |
| Pousser, ouvrir ou mettre à jour la PR (attribution vérifiée, assignée) ; état de la CI | `node tools/pr.mjs --title "…" --body /tmp/corps.md` · `--body` seul · `--ci [N]` |
| Ajouter / synchroniser / retirer un module | `node tools/addmod.mjs foo --block "domaine" [--core] [--new "rôle"]` · `--sync` · `--rm foo` |
| Points LINK entre fils | `node tools/links.mjs --open` · `--open --write` met à jour `docs/LINKS.md` |
| Captures du jeu | `node tools/pw/shot.mjs out.png --at 40,52 --hour 18 --wait 20 [--dpr 2] [--win map]` |
| Imports réels + tests + partie dans Chromium | `node tools/pw/browser.mjs` |
| Monde complet N jours | `node scripts/soak.mjs 7 100` (CI : job `soak`) |
| Poids de la sauvegarde | `node tools/savesize.mjs 7 10` |
| Carte, plan ASCII d'un bourg, lieux | `node tools/map.mjs png carte.png --at 0,0` · `town brumeval` · `find port` (tous : `--seed N`) |
| Outils de domaine (fusion, perf, WebKit, sons, faune, fidélité, sang, dialogues, regards, corps, sol, touches, cinéma, caméra, planches…) | une ligne par outil dans `tools/README.md` : `grep -i 'mot' tools/README.md` |

Lieux graine 7, terrain 1 (monde de référence des tests ; en terrain 2, ceux de `map.mjs find`) : Brumeval 40,52 ; Gué-du-Moulin -3,103 ; Port-aux-Saules 144,96 ; colline -52,14 ; Fleuve commun
(source 414,37, au plus près de l'origine 18,-22, mer -478,-53), ses ponts 95,-30 et -67,-32 ; Les Étançons (mineurs, Z4) 78,309 ;
Fort Basalte (Z5) 96,439 ; Grand Pont colonne x 100, y 455 à 591 ; île PvP : parvis 100,597, citadelle 230,866. Bourgs, fleuve, routes et lieux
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
- **Annonce à l'écran** : jamais pour ce que le monde fait sans le héros (barge, charrette en panne, décret…), qui se découvre par la vue, le son, les paroles.
  Tout module qui écrit le bandeau pour un événement du monde demande d'abord `stake(s, e)` (stake.js) ; un type nouveau y prend sa règle.
- Un catalogue qui importe beaucoup se construit au premier usage, pas à l'import (cycle d'imports = TDZ).
- Héros : tourner par `mv.yaw` (loco.js annule `rotation.y`). CSS : `[hidden]` doit gagner sur `display` (règle globale de ui.css) ;
  pas d'animation `scale` sur un élément placé par `transform`.
- Graine du monde fixée AVANT le chargement des modules (`globalThis.ENCHANTIA_SEED` ; `boot.js` dans le jeu, `--seed` dans les
  outils) : `SETTLEMENTS`, `ROADS`, `SITES` sont ceux de cette graine (`townCell.seed`). Jamais de case de bourg écrite en dur dans
  un test ou un module : la tirer du tracé (`t.x`, `t.gates`, `t.spots`, `t.works`, `t.kits`).
- Terrain daté : `globalThis.ENCHANTIA_GEN`, posé avec la graine (`land.landAt.gen()`, octet 34 de META). 2 = parties neuves (jeu et outils), 1 = parties
  d'avant, au bit près (tests : `test.mjs --gen 2` pour l'autre). Un changement d'eau, d'altitude ou de biome d'une génération déjà en ligne =
  une génération de plus (`boot.js` GEN) : les maisons, routes et êtres d'une partie en cours en dépendent. Hauteurs du sol (`relief.js`) et décor semé : libres dans les deux.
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
- **Coût par pas de simulation** : une boucle ajoutée à `simTick` teste la portée ou la distance AVANT relief, vent ou ligne de vue (l'ouïe de la
  v22.2 parcourait la carte pour chaque bruit, même à 400 cases : `simTick` 8 fois plus lent, suite de 30 à 73 s). `test.mjs` signale un test de plus
  de 25 s ; `node tools/prof.mjs --only 'Nom'` dit où part le temps.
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
- **Nombre invalide (NaN) dans un .glb ou un uniforme** : Chromium le lit 0, la puce de l'iPhone autre chose (peau blanche pour tous, PR 183 à 212).
  `check.mjs` refuse tout .glb qui en porte ; `tools/pw/teint.mjs --puce` rejoue la lecture de l'iPhone.
- Navigateur : servir par `page.route` (serveur http en arrière-plan bloqué) ; cliquer par `evaluate(el.click())` ; prédicats
  `waitForFunction` synchrones ; un seul navigateur à la fois ; test.html dans un contexte neuf (jamais après index.html).
- Perf swiftshader : ±10 % entre deux passes de la même version → 2 passes au moins, contre une base ; rien ne remplace l'iPhone.
- Mise en ligne : le jeu installé reste ENTIER sur sa version (sw.js sert le jeu depuis le cache de sa version, jamais un fichier du
  réseau mêlé aux siens) ; la nouvelle s'installe à côté, puis le titre se recharge seul dessus. Avant la v21.25.1, une requête ratée
  glissait un module de l'ancienne version dans la nouvelle page : titre affiché, muet, boutons morts (liens cassés, rien à l'écran).
- Un titre qui ne s'arme pas le dit (boot.js : étape, panne, « Réessayer », « Réparer »). Rien d'autre ne teste WebKit ni le service
  worker : avant une fusion, `tools/wk/upgrade.py` depuis un arbre de la version en ligne (`git worktree add /tmp/ancien origin/main`).

## Lire et produire peu (tout ce qui est lu reste dans le contexte jusqu'à la fin du fil)

- Code : jamais un module entier ni `test.html` (1,6 Mo) pour une fonction : `tools/ctx.mjs mod`, `mod.fn`, `--test 'Nom'` ; sur main,
  Graphify `graphify_node` (code, appelants et appelés en un appel), `graphify_impact` / `graphify_tests_for` avant un symbole partagé.
- Recherche : `grep -n … | cut -c1-200 | head -30` (lignes de 300 caractères et plus) ; `git diff --stat` avant un diff.
- Sorties longues dans un fichier, lire la fin ou les `✗` ; ne pas relancer une vérification verte si rien n'a changé depuis.
- Images : mesurer plutôt que regarder (sink, afloat, clip, camfeel, audio_levels) ; une capture se regarde à DPR 1, une fois.
- Appels groupés : commandes indépendantes ensemble, un seul `ToolSearch select:a,b,c` pour les schémas dont on a besoin.
- Mémoire : `enchantia-regles.md` et la note de son domaine ; le reste par Graphify `recall` (`profile: agent`, `render: compact`,
  `token_budget: 600`, `paths` des fichiers visés).
- Skills : `enchantia-fil`, `enchantia-bug`, `enchantia-fusion` donnent le déroulé. En plus, seulement `superpowers:systematic-debugging`
  (bug qui résiste) et `code-review low` avant la PR si le diff touche un module partagé. Ni brainstorming, ni plan écrit, ni sous-agent
  (réglages de jeu délégués par l'user).

## Façon de travailler (règles de l'user)

- Un fil par mission, branche partie de main à jour, une PR ; un ajout sur un domaine déjà couvert va dans son fil.
- Fusion par lots dès 4-5 PR finies, dans un fil « Harmoniser et fusionner » : `merge.mjs plan`, puis `run`, `check`, soak ;
  commit de fusion (jamais squash, sinon GitHub ne marque pas les PR fusionnées) ; fusion sur main après la carte de décision
  validée par l'user. Juste avant : `git fetch` et `merge-base --is-ancestor` sur chaque tête de PR (commits arrivés entre-temps).
- Points LINK : un fil lit un voisin sans en dépendre (`docs/LINKS.md`) ; à la fusion, accorder les noms marqués ✗.
- Avant de commencer : lire les notes mémoire du domaine. En fin de fil : note mémoire du domaine + Graphify `remember` des
  règles durables. Captures pour l'user : `/mnt/project-files/rendu/`, DPR 2.
- Nouvel outil de domaine : sa ligne va dans `tools/README.md` (ici, seulement ce qui sert à tout fil).
- CI : jobs test, soak (le plus long : 7 à 35 min), android sur chaque PR ; ios seulement sur main et à la demande (jamais bloquant).
  Un nouveau push annule le run en cours de la même PR. Suivre la CI par `subscribe_pr_activity`, ou `tools/pr.mjs --ci`, jamais en boucle.
- Rythme d'un fil : `test.mjs --changed` (ou `--only`) pendant le travail, `check.mjs --fast` à chaque commit, `check.mjs --browser` une fois avant la PR.
