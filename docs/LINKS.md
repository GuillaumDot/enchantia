# Points LINK entre modules

Généré par `node tools/links.mjs --open --write` le 2026-12-30 sur : main, PR 242, PR 243, PR 244, PR 245, PR 246, PR 247, PR 248, PR 249, PR 250, PR 251.
Un point LINK = un module qui lit une fonction d'un module d'un autre fil, sans dépendre de sa présence (il marche seul sur main).

## Convention

- Lecture isolée : un registre `<domaine>_links.js` (modèle : `talk_links.js`) avec `WANT = Object.freeze({ module: ['fonction'] })`, import dynamique une fois, `ask('fonction', …)` rend `null` si le module manque, si la fonction manque ou si elle lève.
- Branchement à la fusion : `export const LINK = { module: null }` rempli d'une ligne par la fusion, ou crochet `fonction.hook = null` posé par le fil fournisseur.
- Les noms dans WANT font foi : le fil fournisseur exporte ces noms-là, ou la fusion d'harmonisation accorde l'un à l'autre. À l'harmonisation, les imports dynamiques peuvent devenir statiques.
- Une ligne « ✗ fonction absente » = les deux fils n'ont pas le même nom : à accorder avant ou pendant la fusion (sinon `ask` rend `null` en silence).

## Demandes (79)

| demandeur | forme | module voisin | fonction | état | vu dans |
|---|---|---|---|---|---|
| anim_links | registre | knack.js | rankOf | ✓ sur main | main |
| anim_links | registre | knack.js | famOf | ✓ sur main | main |
| blood_who | crochet (branché) | ?.js | justOf.hook ← ? | ✗ module introuvable | main |
| carry_links | registre | arms.js | armOf | ✓ sur main | main |
| cart_road | LINK (à brancher) | relief.js | slopeAt.rise | ✓ sur main | main |
| cart_road | LINK (à brancher) | heft.js | strain | ✓ sur main | main |
| cart_road | LINK (à brancher) | heft.js | forceOf | ✓ sur main | main |
| cart_road | LINK (à brancher) | heft.js | massOf | ✓ sur main | main |
| cart_road | LINK (à brancher) | heft.js | loadedKg | ✓ sur main | main |
| cart_road | LINK (à brancher) | heft.js | effort | ✓ sur main | main |
| cart_road | LINK (à brancher) | owner.js | ownerOf | ✓ sur main | main |
| cart_road | LINK (à brancher) | owner.js | keepersOf | ✓ sur main | main |
| carto_links | registre | barter_need.js | wantsOf | ✓ sur main | main |
| carto_links | registre | barter_need.js | spareOf | ✓ sur main | main |
| carto_links | registre | barter_need.js | wordsOf | ✓ sur main | main |
| carto_links | registre | refuse.js | whyNot | ✓ sur main | main |
| fealty_links | registre | npc_tame.js | petOwner | ✓ sur main | main |
| fealty_links | registre | npc_tame.js | freePet | ✓ sur main | main |
| fealty_links | registre | band_rank.js | rankOf | ✓ sur main | main |
| fealty_links | registre | band_rank.js | bandOf | ✓ sur main | main |
| fealty_links | registre | boss.js | handOf | ✓ sur main | main |
| fealty_links | registre | mettle.js | mettleOf | ✓ sur main | main |
| guild_drain | LINK (branché) | drain_map.js | drainKind | ✓ sur main | main |
| guild_drain | LINK (branché) | drain_walk.js | findDrain | ✓ sur main | main |
| guild_drain | LINK (branché) | drain_walk.js | useDrain | ✓ sur main | main |
| home_links | registre | npc_patience.js | patienceOf | ✓ sur main | main |
| home_links | registre | npc_patience.js | patienceLeft | ✓ sur main | main |
| judge_links | registre | wound_seen.js | seenOn | ✓ sur main | main |
| judge_links | registre | wounds.js | bloodScent | ✓ sur main | main |
| judge_links | registre | heft.js | forceOf | ✓ sur main | main |
| judge_links | registre | causes.js | causeOf | ✓ sur main | main |
| talk_links | registre | causes.js | causeOf | ✓ sur main | main |
| talk_links | registre | causes.js | causesOf | ✓ sur main | main |
| talk_links | registre | causes.js | townPlight | ✓ sur main | main |
| talk_links | registre | causes.js | roadPeril | ✓ sur main | main |
| talk_links | registre | causes.js | whereIs | ✓ sur main | main |
| talk_links | registre | owner.js | ownerOf | ✓ sur main | main |
| talk_links | registre | heft.js | forceOf | ✓ sur main | main |
| talk_links | registre | realm.js | civicOf | ✓ sur main | main |
| talk_links | registre | livelihood.js | tradeLine | ✓ sur main | main |
| talk_links | registre | errand.js | whyHere | ✓ sur main | main |
| talk_links | registre | errand.js | drawsOf | ✓ sur main | main |
| talk_links | registre | realm_news.js | realmNews | ✓ sur main | main |
| talk_links | registre | realm_news.js | hearRealm | ✓ sur main | main |
| talk_links | registre | unrest.js | unrestOf | ✓ sur main | main |
| talk_links | registre | unrest.js | plotRole | ✓ sur main | main |
| talk_links | registre | army.js | unitOf | ✓ sur main | main |
| talk_links | registre | crown.js | kingOf | ✓ sur main | main |
| talk_links | registre | wound_seen.js | seenOn | ✓ sur main | main |
| talk_links | registre | wound_seen.js | seenText | ✓ sur main | main |
| talk_links | registre | ruin_past.js | ruinLine | ✓ sur main | main |
| talk_links | registre | writings.js | writingsBy | ✓ sur main | main |
| talk_links | registre | writings.js | literacy | ✓ sur main | main |
| talk_links | registre | zone_say.js | zoneLine | ✓ sur main | main |
| talk_links | registre | tid_say.js | heardHere | ✓ sur main | main |
| talk_links | registre | tid_say.js | hearTiding | ✓ sur main | main |
| wr_links | registre | npc_names.js | personOf | ✓ sur main | main |
| wr_links | registre | npc_names.js | shortName | ✓ sur main | main |
| wr_links | registre | npc_story.js | storyOf | ✓ sur main | main |
| wr_links | registre | crown.js | kingOf | ✓ sur main | main |
| wr_links | registre | crown.js | realmOf | ✓ sur main | main |
| wr_links | registre | crown.js | crownLine | ✓ sur main | main |
| wr_links | registre | realm.js | civicOf | ✓ sur main | main |
| wr_links | registre | livelihood.js | tradeOf | ✓ sur main | main |
| wr_links | registre | livelihood.js | tradeName | ✓ sur main | main |
| wr_links | registre | army.js | unitOf | ✓ sur main | main |
| wr_links | registre | army.js | unitName | ✓ sur main | main |
| wr_links | registre | unrest.js | unrestOf | ✓ sur main | main |
| wr_links | registre | causes.js | causesOf | ✓ sur main | main |
| wr_links | registre | causes.js | causeOf | ✓ sur main | main |
| wr_links | registre | owner.js | ownerOf | ✓ sur main | main |
| wr_links | registre | ruin_past.js | ruinsNear | ✓ sur main | main |
| wr_links | registre | ruin_past.js | pastLine | ✓ sur main | main |
| wr_links | registre | interact_npc.js | nameOf | ✓ sur main | main |
| sf_crowd | LINK (à brancher) | fright.js | fearOf | ✓ PR 245 | PR 251 |
| sf_crowd | LINK (à brancher) | fright.js | scare | ✓ PR 245 | PR 251 |
| sf_crowd | LINK (à brancher) | throng.js | gather | ✓ PR 245 | PR 251 |
| sf_swap | LINK (à brancher) | gear_sets.js | setsOf | ✓ PR 250 | PR 251 |
| sf_swap | LINK (à brancher) | gear_sets.js | drawSet | ✓ PR 250 | PR 251 |

## Notes « à brancher » dans le code (12)

- assassins.js:75 (main) : crochet à brancher à la fusion du fil « mémoire du monde » : (s) => [[client, cible, raison], …]
- body.js:220 (main) : à brancher sur l'horloge, comme stepNeeds.clock
- cart_jobs.js:9 (main) : endormi : on peut jauger, pousser, fouiller (vol, si quelqu'un le voit). À qui est la cargaison : owner.js quand il est là (LINK.owner).
- cart_jobs.js:114 (main) : la cargaison est-elle à quelqu'un, et qui s'en soucie ici ? (owner.js quand il est là)
- cart_road.js:8 (main) : LINK : les modules des fils voisins, posés d'une ligne à la fusion (relief.js : pente réelle ; heft.js : poids et force ;
- carter.js:9 (main) : charrette enlisée (heave) : seules lectures du poids et de la force, relayées par heft.js quand il est là (cart_road.LINK.heft).
- dress_fx.js:42 (main) : crochet posé par gfx_carry à la fusion (carryLook), appelé avant le rhabillage du modèle riggé
- memo.js:126 (main) : Torts graves entre habitants, pour qui voudrait commander un assassin (LINK fil « discrétion et assassins », PR 133 : à la fusion,
- npc_spat.js:52 (main) : LINK fil « patrons et route » (PR 153, à la fusion) : qui fait route ensemble (s.wt.road, s.wt.rp), le commis et son patron (s.w.jb)
- world_gen.js:2 (main) : le fil principal n'a plus qu'à la lire et à brancher les règles (20 à 40 ms). Sans Worker (vieux téléphone, panne, plus de 12 s) : même
- power_say.js:2 (PR 249) : ce que le maire cloue au panneau (powerBoard), ce qu'une annonce montre au héros quand il est là (POWER_TOAST, ui_society.js).
- sf_crowd.js:39 (PR 251) : à brancher à la fusion (fil corps-monde) : la peur de chacun, l'attroupement après
