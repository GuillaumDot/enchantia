# Points LINK entre modules

Généré par `node tools/links.mjs --write` le 2026-12-15 sur : arbre courant.
Un point LINK = un module qui lit une fonction d'un module d'un autre fil, sans dépendre de sa présence (il marche seul sur main).

## Convention

- Lecture isolée : un registre `<domaine>_links.js` (modèle : `talk_links.js`) avec `WANT = Object.freeze({ module: ['fonction'] })`, import dynamique une fois, `ask('fonction', …)` rend `null` si le module manque, si la fonction manque ou si elle lève.
- Branchement à la fusion : `export const LINK = { module: null }` rempli d'une ligne par la fusion, ou crochet `fonction.hook = null` posé par le fil fournisseur.
- Les noms dans WANT font foi : le fil fournisseur exporte ces noms-là, ou la fusion d'harmonisation accorde l'un à l'autre. À l'harmonisation, les imports dynamiques peuvent devenir statiques.
- Une ligne « ✗ fonction absente » = les deux fils n'ont pas le même nom : à accorder avant ou pendant la fusion (sinon `ask` rend `null` en silence).

## Demandes (40)

| demandeur | forme | module voisin | fonction | état | vu dans |
|---|---|---|---|---|---|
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

## Notes « à brancher » dans le code (1)

- body.js:220 (arbre courant) : à brancher sur l'horloge, comme stepNeeds.clock
