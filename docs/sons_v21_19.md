# Sons ajoutés en v21.19.0

Aucun fichier audio nouveau. Tout est produit dans le jeu par synthèse Web Audio (`www/src/audio_synth.js`, `audio_synth_fx.js`)
ou en variant la hauteur des fichiers du Bloc 5. Rien ne vient d'un tiers : pas de licence à suivre, pas de poids en plus,
pas de mémoire décodée en plus.

| Domaine | Ce qui s'entend maintenant | Source |
|---|---|---|
| Bétail | vache, mouton, chèvre, cochon, poule, poussin, coq à l'aube, anguille | synthèse |
| Petits des bêtes | cri de l'espèce monté de 40 % pendant 8 jours | fichier Bloc 5 varié |
| Enfants, nourrissons | voix de femme montée de 40 %, pleurs du nourrisson, rires quand ils jouent | fichier varié + synthèse |
| Pas | sabots (vache, cheval, cerf, sanglier, cochon, chèvre, mouton), pattes (loup, chien, ours), poule, rat, reptation du wyrm, pas légers des enfants | fichiers de pas variés + synthèse |
| Vie des bêtes | cri de repos par espèce, mastication (pâture, curée), souffle du sommeil, cri de fuite, grondement d'affût, battement d'ailes | fichiers + synthèse |
| Vie des PNJ | marteau du forgeron, houe et faux, balai, pièces du marchand, repas, murmure des veillées, ronflement, sanglots, voix à chaque bulle ou dialogue | synthèse |
| Gestes du joueur | hache, pioche, cueillette, boire, pêcher, cuisiner, dépecer, caresser, lire un panneau, équiper (métal, tissu, arc), manger, panser, ramasser, bâtir, allumer, changer de posture | synthèse |
| Monde | ruisseau proche, arbre qui tombe, effondrement, corps qui tombe, morsure, aube, saison, mariage, naissance | synthèse + fichiers |
| Jeu | nouvelle quête, jalon, crise, succession, objectif atteint, sauvegarde, ordres d'escouade, début de combat, tour du joueur | synthèse |
| Interface | fenêtre ouverte ou fermée, tiroir, dialogue, annonce, refus | synthèse |

Reste muet : loup et ours au repos (voulu), abeilles, corbeaux en vol, cheval monté, voix parlées des dialogues (un murmure
synthétique les remplace), musique de l'écran titre propre. Les sites de sons libres (Wikimedia, Freesound, OpenGameArt, Kenney)
ne sont pas joignables depuis l'environnement de travail : de vrais enregistrements d'animaux remplaceraient avantageusement la
synthèse du bétail (déposer `beast_cow_1..4.mp3`, etc., et retirer l'espèce de `SYN_CRY` dans `audio_fx.js`).
