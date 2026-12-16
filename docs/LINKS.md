# Points LINK entre modules

Généré par `node tools/links.mjs --write` le 2026-12-16 sur : arbre courant.
Un point LINK = un module qui lit une fonction d'un module d'un autre fil, sans dépendre de sa présence (il marche seul sur main).

## Convention

- Lecture isolée : un registre `<domaine>_links.js` (modèle : `talk_links.js`) avec `WANT = Object.freeze({ module: ['fonction'] })`, import dynamique une fois, `ask('fonction', …)` rend `null` si le module manque, si la fonction manque ou si elle lève.
- Branchement à la fusion : `export const LINK = { module: null }` rempli d'une ligne par la fusion, ou crochet `fonction.hook = null` posé par le fil fournisseur.
- Les noms dans WANT font foi : le fil fournisseur exporte ces noms-là, ou la fusion d'harmonisation accorde l'un à l'autre. À l'harmonisation, les imports dynamiques peuvent devenir statiques.
- Une ligne « ✗ fonction absente » = les deux fils n'ont pas le même nom : à accorder avant ou pendant la fusion (sinon `ask` rend `null` en silence).

## Demandes (56)

| demandeur | forme | module voisin | fonction | état | vu dans |
|---|---|---|---|---|---|
| anim_links | registre | knack.js | rankOf | ✓ arbre courant | arbre courant |
| anim_links | registre | knack.js | famOf | ✓ arbre courant | arbre courant |
| carry_links | registre | arms.js | armOf | ✓ arbre courant | arbre courant |
| cart_road | LINK (à brancher) | relief.js | slopeAt.rise | ✓ arbre courant | arbre courant |
| cart_road | LINK (à brancher) | heft.js | strain | ✓ arbre courant | arbre courant |
| cart_road | LINK (à brancher) | heft.js | forceOf | ✓ arbre courant | arbre courant |
| cart_road | LINK (à brancher) | heft.js | massOf | ✓ arbre courant | arbre courant |
| cart_road | LINK (à brancher) | heft.js | effort | ✓ arbre courant | arbre courant |
| cart_road | LINK (à brancher) | owner.js | ownerOf | ✓ arbre courant | arbre courant |
| cart_road | LINK (à brancher) | owner.js | keepersOf | ✓ arbre courant | arbre courant |
| judge_links | registre | wound_seen.js | seenOn | ✓ arbre courant | arbre courant |
| judge_links | registre | wounds.js | bloodScent | ✓ arbre courant | arbre courant |
| judge_links | registre | heft.js | forceOf | ✓ arbre courant | arbre courant |
| judge_links | registre | causes.js | causeOf | ✓ arbre courant | arbre courant |
| talk_links | registre | causes.js | causeOf | ✓ arbre courant | arbre courant |
| talk_links | registre | causes.js | causesOf | ✓ arbre courant | arbre courant |
| talk_links | registre | causes.js | townPlight | ✓ arbre courant | arbre courant |
| talk_links | registre | causes.js | roadPeril | ✓ arbre courant | arbre courant |
| talk_links | registre | causes.js | whereIs | ✓ arbre courant | arbre courant |
| talk_links | registre | owner.js | ownerOf | ✓ arbre courant | arbre courant |
| talk_links | registre | heft.js | forceOf | ✓ arbre courant | arbre courant |
| talk_links | registre | realm.js | civicOf | ✓ arbre courant | arbre courant |
| talk_links | registre | livelihood.js | tradeLine | ✓ arbre courant | arbre courant |
| talk_links | registre | errand.js | whyHere | ✓ arbre courant | arbre courant |
| talk_links | registre | errand.js | drawsOf | ✓ arbre courant | arbre courant |
| talk_links | registre | realm_news.js | realmNews | ✓ arbre courant | arbre courant |
| talk_links | registre | realm_news.js | hearRealm | ✓ arbre courant | arbre courant |
| talk_links | registre | unrest.js | unrestOf | ✓ arbre courant | arbre courant |
| talk_links | registre | unrest.js | plotRole | ✓ arbre courant | arbre courant |
| talk_links | registre | army.js | unitOf | ✓ arbre courant | arbre courant |
| talk_links | registre | crown.js | kingOf | ✓ arbre courant | arbre courant |
| talk_links | registre | wound_seen.js | seenOn | ✓ arbre courant | arbre courant |
| talk_links | registre | wound_seen.js | seenText | ✓ arbre courant | arbre courant |
| talk_links | registre | ruin_past.js | ruinLine | ✓ arbre courant | arbre courant |
| talk_links | registre | writings.js | writingsBy | ✓ arbre courant | arbre courant |
| talk_links | registre | writings.js | literacy | ✓ arbre courant | arbre courant |
| talk_links | registre | tid_say.js | heardHere | ✓ arbre courant | arbre courant |
| talk_links | registre | tid_say.js | hearTiding | ✓ arbre courant | arbre courant |
| wr_links | registre | npc_names.js | personOf | ✓ arbre courant | arbre courant |
| wr_links | registre | npc_names.js | shortName | ✓ arbre courant | arbre courant |
| wr_links | registre | npc_story.js | storyOf | ✓ arbre courant | arbre courant |
| wr_links | registre | crown.js | kingOf | ✓ arbre courant | arbre courant |
| wr_links | registre | crown.js | realmOf | ✓ arbre courant | arbre courant |
| wr_links | registre | crown.js | crownLine | ✓ arbre courant | arbre courant |
| wr_links | registre | realm.js | civicOf | ✓ arbre courant | arbre courant |
| wr_links | registre | livelihood.js | tradeOf | ✓ arbre courant | arbre courant |
| wr_links | registre | livelihood.js | tradeName | ✓ arbre courant | arbre courant |
| wr_links | registre | army.js | unitOf | ✓ arbre courant | arbre courant |
| wr_links | registre | army.js | unitName | ✓ arbre courant | arbre courant |
| wr_links | registre | unrest.js | unrestOf | ✓ arbre courant | arbre courant |
| wr_links | registre | causes.js | causesOf | ✓ arbre courant | arbre courant |
| wr_links | registre | causes.js | causeOf | ✓ arbre courant | arbre courant |
| wr_links | registre | owner.js | ownerOf | ✓ arbre courant | arbre courant |
| wr_links | registre | ruin_past.js | ruinsNear | ✓ arbre courant | arbre courant |
| wr_links | registre | ruin_past.js | pastLine | ✓ arbre courant | arbre courant |
| wr_links | registre | interact_npc.js | nameOf | ✓ arbre courant | arbre courant |

## Notes « à brancher » dans le code (6)

- body.js:220 (arbre courant) : à brancher sur l'horloge, comme stepNeeds.clock
- cart_jobs.js:9 (arbre courant) : endormi : on peut jauger, pousser, fouiller (vol, si quelqu'un le voit). À qui est la cargaison : owner.js quand il est là (LINK.owner).
- cart_jobs.js:108 (arbre courant) : la cargaison est-elle à quelqu'un, et qui s'en soucie ici ? (owner.js quand il est là)
- cart_road.js:8 (arbre courant) : LINK : les modules des fils voisins, posés d'une ligne à la fusion (relief.js : pente réelle ; heft.js : poids et force ;
- carter.js:9 (arbre courant) : charrette enlisée (heave) : seules lectures du poids et de la force, relayées par heft.js quand il est là (cart_road.LINK.heft).
- dress_fx.js:42 (arbre courant) : crochet posé par gfx_carry à la fusion (carryLook), appelé avant le rhabillage du modèle riggé
