# Points LINK entre modules

Généré par `node tools/links.mjs --open --write` le 2026-12-15 sur : main, PR 85, PR 86, PR 87, PR 88, PR 89, PR 90, PR 91, PR 92, PR 93, PR 94, PR 95, PR 96, PR 97, PR 98.
Un point LINK = un module qui lit une fonction d'un module d'un autre fil, sans dépendre de sa présence (il marche seul sur main).

## Convention

- Lecture isolée : un registre `<domaine>_links.js` (modèle : `talk_links.js`) avec `WANT = Object.freeze({ module: ['fonction'] })`, import dynamique une fois, `ask('fonction', …)` rend `null` si le module manque, si la fonction manque ou si elle lève.
- Branchement à la fusion : `export const LINK = { module: null }` rempli d'une ligne par la fusion, ou crochet `fonction.hook = null` posé par le fil fournisseur.
- Les noms dans WANT font foi : le fil fournisseur exporte ces noms-là, ou la fusion d'harmonisation accorde l'un à l'autre. À l'harmonisation, les imports dynamiques peuvent devenir statiques.
- Une ligne « ✗ fonction absente » = les deux fils n'ont pas le même nom : à accorder avant ou pendant la fusion (sinon `ask` rend `null` en silence).

## Demandes (55)

| demandeur | forme | module voisin | fonction | état | vu dans |
|---|---|---|---|---|---|
| haul | crochet (branché) | owner.js | keeperOf.hook ← ownerOf | ✓ PR 87 | PR 86 |
| cart_road | LINK (à brancher) | relief.js | slopeAt.rise | ✓ PR 89 | PR 88 |
| cart_road | LINK (à brancher) | heft.js | strain | ✓ PR 86 | PR 88 |
| cart_road | LINK (à brancher) | heft.js | forceOf | ✓ PR 86 | PR 88 |
| cart_road | LINK (à brancher) | heft.js | massOf | ✓ PR 86 | PR 88 |
| cart_road | LINK (à brancher) | heft.js | effort | ✓ PR 86 | PR 88 |
| cart_road | LINK (à brancher) | owner.js | ownerOf | ✓ PR 87 | PR 88 |
| cart_road | LINK (à brancher) | owner.js | keepersOf | ✓ PR 87 | PR 88 |
| talk_links | registre | causes.js | causeOf | ✓ PR 93 | PR 91 |
| talk_links | registre | causes.js | causesOf | ✓ PR 93 | PR 91 |
| talk_links | registre | causes.js | townPlight | ✓ PR 93 | PR 91 |
| talk_links | registre | causes.js | roadPeril | ✓ PR 93 | PR 91 |
| talk_links | registre | causes.js | whereIs | ✓ PR 93 | PR 91 |
| talk_links | registre | owner.js | ownerOf | ✓ PR 87 | PR 91 |
| talk_links | registre | heft.js | forceOf | ✓ PR 86 | PR 91 |
| talk_links | registre | realm.js | civicOf | ✓ PR 92 | PR 91 |
| talk_links | registre | livelihood.js | tradeLine | ✓ PR 92 | PR 91 |
| talk_links | registre | errand.js | whyHere | ✓ PR 92 | PR 91 |
| talk_links | registre | errand.js | drawsOf | ✓ PR 92 | PR 91 |
| talk_links | registre | realm_news.js | realmNews | ✓ PR 92 | PR 91 |
| talk_links | registre | realm_news.js | hearRealm | ✓ PR 92 | PR 91 |
| talk_links | registre | unrest.js | unrestOf | ✓ PR 92 | PR 91 |
| talk_links | registre | unrest.js | plotRole | ✓ PR 92 | PR 91 |
| talk_links | registre | army.js | unitOf | ✓ PR 92 | PR 91 |
| talk_links | registre | crown.js | kingOf | ✓ PR 92 | PR 91 |
| talk_links | registre | wound_seen.js | seenOn | ✓ PR 90 | PR 91 |
| talk_links | registre | wound_seen.js | seenText | ✓ PR 90 | PR 91 |
| talk_links | registre | ruins.js | ruinOf | ✗ module introuvable | PR 91 |
| talk_links | registre | ruins.js | ruinLine | ✗ module introuvable | PR 91 |
| talk_links | registre | ghosts.js | ghostOf | ✗ fonction absente (module dans PR 94) : nom à accorder | PR 91 |
| talk_links | registre | ghosts.js | ghostLine | ✗ fonction absente (module dans PR 94) : nom à accorder | PR 91 |
| talk_links | registre | writings.js | writingsBy | ✓ PR 95 | PR 91 |
| talk_links | registre | writings.js | literacy | ✗ fonction absente (module dans PR 95) : nom à accorder | PR 91 |
| wr_links | registre | npc_names.js | personOf | ✓ PR 91 | PR 95 |
| wr_links | registre | npc_names.js | shortName | ✓ PR 91 | PR 95 |
| wr_links | registre | npc_story.js | storyOf | ✓ PR 91 | PR 95 |
| wr_links | registre | crown.js | kingOf | ✓ PR 92 | PR 95 |
| wr_links | registre | crown.js | realmOf | ✓ PR 92 | PR 95 |
| wr_links | registre | crown.js | crownLine | ✓ PR 92 | PR 95 |
| wr_links | registre | realm.js | civicOf | ✓ PR 92 | PR 95 |
| wr_links | registre | livelihood.js | tradeOf | ✓ PR 92 | PR 95 |
| wr_links | registre | livelihood.js | tradeName | ✓ PR 92 | PR 95 |
| wr_links | registre | army.js | unitOf | ✓ PR 92 | PR 95 |
| wr_links | registre | army.js | unitName | ✓ PR 92 | PR 95 |
| wr_links | registre | unrest.js | unrestOf | ✓ PR 92 | PR 95 |
| wr_links | registre | causes.js | causesOf | ✓ PR 93 | PR 95 |
| wr_links | registre | causes.js | causeOf | ✓ PR 93 | PR 95 |
| wr_links | registre | owner.js | ownerOf | ✓ PR 87 | PR 95 |
| wr_links | registre | ruin_past.js | ruinsNear | ✓ PR 94 | PR 95 |
| wr_links | registre | ruin_past.js | pastLine | ✓ PR 94 | PR 95 |
| wr_links | registre | interact_npc.js | nameOf | ✓ sur main | PR 95 |
| judge_links | registre | wound_seen.js | seenOn | ✓ PR 90 | PR 97 |
| judge_links | registre | wounds.js | bloodScent | ✓ PR 90 | PR 97 |
| judge_links | registre | heft.js | forceOf | ✓ PR 86 | PR 97 |
| judge_links | registre | causes.js | causeOf | ✓ PR 93 | PR 97 |

## Notes « à brancher » dans le code (6)

- body.js:220 (main) : à brancher sur l'horloge, comme stepNeeds.clock
- climb_site.js:6 (PR 85) : chargé ; même sens que heft.loadedKg du fil « objets déplaçables », à brancher à la fusion).
- cart_jobs.js:9 (PR 88) : endormi : on peut jauger, pousser, fouiller (vol, si quelqu'un le voit). À qui est la cargaison : owner.js quand il est là (LINK.owner).
- cart_jobs.js:108 (PR 88) : la cargaison est-elle à quelqu'un, et qui s'en soucie ici ? (owner.js quand il est là)
- cart_road.js:8 (PR 88) : LINK : les modules des fils voisins, posés d'une ligne à la fusion (relief.js : pente réelle ; heft.js : poids et force ;
- carter.js:9 (PR 88) : charrette enlisée (heave) : seules lectures du poids et de la force, relayées par heft.js quand il est là (cart_road.LINK.heft).
