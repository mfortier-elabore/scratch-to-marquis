# Scratch vers pygame

Programmer un jeu en blocs dans TurboWarp, puis le jouer en pygame sur un PC ou un RetroPie.

État : **étape 3**. Tous les blocs de base de Scratch sont traduits : mouvement, apparence, sons, événements, clones, capteurs, opérateurs, variables, listes, blocs personnalisés, plus les extensions Stylo, Manette (Gamepad) et Marquis. Il manque le volume du micro. Ce bloc et ceux des autres extensions (musique, vidéo, synthèse vocale) arrêtent la traduction, qui donne leur nom.

## Essayer

En ligne, même sur un Chromebook : <https://mfortier-elabore.github.io/scratch-to-marquis/>. On y programme en blocs (dossier `editeur/`, l'éditeur de TurboWarp avec les blocs Marquis), on joue le résultat en pygame et on l'exporte pour le RetroPie. La page est `index.html`, servie par GitHub Pages depuis la racine de `main`. Python et pygame y tournent dans le navigateur (`web/`).

Sous Windows, il faut seulement [Python](https://www.python.org/downloads/) :

- Double-cliquer sur `tester.bat` joue le Pong d'exemple.
- Glisser un fichier `.sb3` sur `tester.bat` joue ce projet.

Au premier lancement, `tester.bat` crée un environnement Python privé dans `.venv` et y installe pygame-ce. Pour repartir à neuf, supprimer `.venv`. En cas d'erreur, la fenêtre reste ouverte avec le message.

Ailleurs : `python3 tester.py [projet.sb3]`.

Pour voir ou modifier les blocs, ouvrir `exemples/pong/pong.sb3`, `exemples/casse-briques/casse_briques.sb3` ou `exemples/canons/canons.sb3` dans [TurboWarp](https://desktop.turbowarp.org/).

Touches du Pong :

| | Joueur 1 | Joueur 2 |
| --- | --- | --- |
| Clavier | flèches haut et bas | W et S |
| Manette | croix ou stick gauche | croix ou stick gauche |

Casse-Briques : flèches gauche et droite, croix ou stick. Espace ou un bouton pour rejouer.

Dans tous les jeux :

- Quitter : Échap, ou Select + Start.
- Recommencer comme avec le drapeau vert : F5. Quand le jeu a exécuté « stop tout », Entrée ou Start aussi.

## Les blocs Marquis

Ils sont déjà là dans l'éditeur en ligne. Dans TurboWarp : bouton des extensions en bas à gauche, **Extension personnalisée**, onglet **Fichier**, choisir `extension/marquis.js` et cocher **Exécuter sans bac à sable**. Ajouter l'extension d'abord, puis ouvrir `canons.sb3`.

| Bloc | Python produit |
| --- | --- |
| mettre la vitesse à x: 3 y: 0 | `self.vx, self.vy = 3, 0` |
| ajouter à la vitesse x: 1 y: 0 | `self.vx += 1` |
| propulser à la vitesse 10 vers la direction 45 | `self.propulser(10, 45)` |
| subir la gravité 0.5 | `self.vy -= 0.5` |
| bouger selon la vitesse | `self.bouger()` |
| rebondir vers haut en gardant 90 % de la vitesse | `self.rebondir("haut", 90)` |
| animer marche à 10 costumes par seconde | `self.animer("marche", 10)` |
| animer marche une fois | `yield from self.animer_une_fois("marche", 10)` |
| joueur 1 appuie sur A ? | `jeu.joueur(1).appuie("A")` |

| agrandir le monde à 1600 par 360 | `jeu.camera.monde(1600, 360)` |
| la caméra suit ce sprite | `jeu.camera.suivre(self)` |
| placer la caméra à x: 0 y: 0 | `jeu.camera.placer(0, 0)` |
| attacher ce sprite à l'écran | `jeu.camera.fixer(self)` |
| x de la caméra | `jeu.camera.x` |

- La vitesse est en pas par image. Un clone part avec la vitesse de son original.
- L'animation « marche » prend les costumes nommés « marche 1 », « marche 2 », et ainsi de suite.
- Avec la caméra, les positions sont celles du monde, y compris la souris, et « toucher le bord » parle du bord du monde. L'arrière-plan et le stylo restent à l'écran, comme les sprites attachés à l'écran (score, vies). Le drapeau vert remet la caméra à zéro. Exemple : `exemples/grimpette/grimpette.sb3`.
- **Découper une planche en costumes** transforme une image quadrillée en costumes « marche 1 », « marche 2 »...
- Sans manette, le joueur 1 a les flèches et L (A), K (B), O (X), I (Y), U, P, Entrée (Start); le joueur 2 a W, A, S, D et F (A), G (B), R (X), T (Y), Q, E. Sur le RetroPie, les boutons suivent la configuration d'EmulationStation.

## Les tutoriels

Le bouton **Tutoriels** de l'éditeur ouvre vingt-trois leçons en trois parcours : « Premiers jeux », pour débuter vers 8 à 10 ans, « Créateur de jeux », pour aller plus loin vers 11 à 13 ans, et « La vraie 3D » : repères, lumières, hiérarchie, images clés, physique, personnage, shaders, modèles `.glb` et particules. Chaque leçon part d'un projet tout dessiné et finit par un jeu qui marche. À côté des blocs, un panneau montre l'image des blocs à poser, dit lequel manque ou lequel est mal placé, et peut le montrer dans la palette, poser les blocs ou lire la consigne à voix haute. Avant de jouer, une question demande de prédire ce qui va arriver. Les étapes à jouer regardent ce qui se passe vraiment dans la partie, en 2D comme en 3D, et la consigne reste visible à côté du jeu. Chaque leçon finit par « À toi », un petit problème sans image : des indices s'ouvrent un à un, et c'est le résultat qui est vérifié, pas les blocs. Le navigateur retient où chaque leçon est rendue, et ce qui a été réussi ou seulement vu.

Une adresse mène droit à une leçon : `editeur/editor.html?tutoriels=pommes`. Pour en écrire une, voir `web/tutoriels/LISEZMOI.md`.

## Dessiner un niveau en tuiles

Pour un jeu de plateformes, ou un jeu vu d'en haut avec des murs :

| Bloc | Python produit |
| --- | --- |
| poser le niveau niveau, cases de 40 pas | `jeu.decor.poser(jeu.niveau, 40)` |
| aller vers la droite de 4 pas sans traverser le solide | `jeu.decor.aller(self, 4, "droite")` |
| tomber avec la gravité 0.8 jusqu'au sol | `jeu.decor.tomber(self, 0.8)` |
| sauter à la vitesse 12 si je suis au sol | `jeu.decor.sauter(self, 12)` |
| au sol ?, tombé sous le niveau ? | `jeu.decor.au_sol(self)`, `jeu.decor.est_tombe(self)` |
| tuile à x: 0 y: 0 | `jeu.decor.tuile_a(0, 0)`, par exemple `"lave"` |
| enlever le niveau | `jeu.decor.enlever()` |

- **Dessiner un niveau**, dans les blocs Marquis, ouvre une grille à peindre au clic, avec des tuiles fournies ou des images à soi. La première fois, elle peut ajouter le ciel et les blocs pour courir et sauter. Un double-clic sur « poser le niveau » la rouvre, tout comme le lien « Dessiner le niveau » dans l'éditeur Python.
- Une tuile est solide, une plateforme (on y monte par-dessous) ou du décor (on passe devant).
- **Modifier** ouvre la tuile dans l'éditeur d'images de Scratch, et « Ajouter une tuile » permet d'en dessiner une, d'importer des images ou de découper une planche. **Exporter** donne l'image PNG d'une tuile; « Exporter tout en une planche » les met dans une image que « Découper une planche » sait relire. La carte des murs 3D a les mêmes boutons. L'éditeur Python les a aussi, sauf l'éditeur d'images.
- Un sprite glissé sur la grille change aussi son premier « aller à x y » du drapeau vert : il commence là où on l'a mis.
- L'écran de départ est le coin en bas à gauche du niveau, avec les x et y habituels de Scratch. Le niveau s'allonge vers la droite et vers le haut sans rien déplacer, et la caméra n'en sort pas.
- Le niveau est une liste ordinaire de rangées, et l'image de la tuile 1 est l'arrière-plan « tuile 1 solide herbe »; la grille s'occupe de ces noms.
- Le décor est dessiné une seule fois, d'avance : à chaque image, le Pi copie seulement la partie visible.

## Voir en 3D

Le jeu reste à plat, comme une carte vue d'en haut, et un sprite prête ses yeux :

| Bloc | Python produit |
| --- | --- |
| bâtir les murs de la liste labyrinthe, cases de 40 pas | `jeu.vue3d.murs(jeu.labyrinthe, 40)` |
| voir en 3D par les yeux de ce sprite | `jeu.vue3d.voir(self)` |
| revenir à la vue d'en haut | `jeu.vue3d.arreter()` |
| aller vers l'avant de 3 pas sans traverser les murs | `jeu.vue3d.marcher(self, 3)` |
| distance du mur devant | `jeu.vue3d.distance_du_mur(self)` |

- **Dessiner la carte des murs**, dans les blocs Marquis, ouvre une grille à peindre au clic, avec des matériaux en images : brique, pierre, bois, métal, haie, carreaux ou une image à soi. Un double-clic sur « bâtir les murs » ouvre la même grille, tout comme le lien « Dessiner la carte » au-dessus d'une carte dans l'éditeur Python. Les sprites s'y glissent d'une case à l'autre. La première fois, elle peut ajouter le ciel, le sol et les blocs pour se promener.
- La carte est une liste ordinaire. Chaque élément est une rangée de cases : un espace, un point ou un 0 est un passage, tout autre caractère est un mur. Le centre est à (0, 0).
- L'arrière-plan nommé « mur 1 » ou « mur 1 brique » habille les murs 1, « mur 2 » les murs 2, et ainsi de suite; la grille s'occupe de ces noms. L'arrière-plan courant sert de ciel et de plancher.
- Les autres sprites se voient de face, debout sur le sol, à leur x et leur y. Ceux attachés à l'écran (score, vies) restent en place.
- La vue 3D existe seulement en pygame : dès qu'un projet s'en sert, le drapeau vert de l'éditeur le joue en pygame. Exemple : `exemples/labyrinthe/labyrinthe.sb3`.

## La vraie 3D, pour l'ordinateur

Les blocs de la catégorie **Vraie 3D**, séparée de « Marquis », font des jeux avec une carte graphique, de la physique et des shaders. Ils se jouent dans le navigateur d'un ordinateur, pas sur le RetroPie. Le jeu reste un projet Marquis : un sprite devient un objet de la scène, et ses scripts, clones, messages, variables et sons marchent comme avant. Les sprites sans objet 3D et les variables restent à plat, devant. Les blocs portent les noms du métier, qu'on retrouve dans Unity, Unreal, Godot ou Blender :

| Notion | Blocs | Python produit |
| --- | --- | --- |
| Scène | fond, brouillard, lumières ambiante, directionnelle et ponctuelle, gravité | `jeu.scene3d.lumiere_directionnelle("#ffffff", 2.5, 18, 40, 22)` |
| Caméra | placer et viser, champ de vision, suivre un sprite | `jeu.scene3d.suivre(self, 10, 5, "derrière")` |
| Maillage | géométrie, modèle `.glb` | `self.objet3d.geometrie("cube", 1, 1, 1)` |
| Transformation | position, rotation, échelle, repère local ou monde, parent et enfant | `self.objet3d.deplacer(0, 0, -0.1, "local")` |
| Matériau | couleur, rugosité, métal, opacité, émission | `self.objet3d.materiau(rugosite=0.2, metal=1, opacite=1)` |
| Shaders | de fragments, de sommets, ou tout faits | `self.objet3d.shader("couleur = vec3(uv, 0.5);")` |
| Physique | corps rigide, collisionneur, surface, vitesse, impulsion, force, contact | `self.objet3d.impulsion(0, 2, -5, "local")` |
| Animation | images clés avec une courbe, animations d'un modèle | `yield from self.objet3d.animer("rotation", 0, 90, 0, 0.5, "douce")` |
| Particules | nombre, couleur, taille, vitesse, durée; direction, cône, gravité, mélange additif ou normal | `self.objet3d.particules(20, "#ffb347", taille=0.3, vitesse=4, duree=1)` |
| Son en 3D | portée : le volume baisse avec la distance, et le son vient du bon côté | `self.objet3d.portee_du_son = 20` |

- Les distances sont en mètres, les angles en degrés, les masses en kilogrammes. x va vers la droite, y vers le haut et z vers toi. L'avant d'un objet est du côté des z négatifs.
- **Modèles** : le bouton **Importer un modèle 3D (.glb)** accepte ce qu'exportent [Blender](https://www.blender.org) (Fichier, Exporter, glTF 2.0, format « glTF Binary ») et [Blockbench](https://www.blockbench.net). Ne pas cocher la compression. Le modèle voyage dans le `.sb3`.
- **Shaders** : un shader de fragments change `couleur`, `lumiere` et `opacite`; un shader de sommets change `position`. Ils lisent `temps`, `uv`, `position`, `monde`, `normale`, `bord` (1 sur le contour) et `choc` (1 après un coup). `bruit`, `nuage`, `hasard` et `arc_en_ciel` sont fournis. Une erreur donne sa ligne, en français.
- **Comprendre** : ce bouton, dans le coin du jeu, montre les axes, les collisionneurs, les vecteurs de vitesse et d'accélération, laisse tourner autour de la scène, et arrête ou ralentit le temps, image par image.
- **Inspecteur**, au même endroit : clique sur un objet pour voir et changer sa position, son matériau, sa masse et le reste pendant que le jeu roule. Chaque réglage montre le bloc et la ligne de Python à recopier.
- Une position ou une vitesse mise à chaque image avance d'une image à la fois : pour poser beaucoup d'objets d'un coup, utiliser un bloc personnalisé « sans rafraîchir l'écran ».

Exemple : `exemples/ile/ile.sb3`. Le dessin vient de [three.js](https://threejs.org) (MIT) et la physique de [Rapier](https://rapier.rs) (Apache-2.0).

## Musique et piano

Les blocs **Musique** de Scratch (extensions, en bas à gauche) marchent en pygame et sur le RetroPie, avec les mêmes 21 instruments et 18 tambours : `yield from self.note(60, 0.5)`, `yield from self.tambour(1, 0.25)`, `self.instrument = 12`, `jeu.tempo = 120`.

Un piano ou un clavier MIDI branché en USB se lit avec les blocs Marquis, sur le RetroPie, sous Windows et dans Chrome (qui demande la permission) :

| Bloc | Python produit |
| --- | --- |
| quand une note est jouée au piano | `@quand_piano` |
| note jouée au piano, force de la note | `jeu.piano.note`, `jeu.piano.force` |
| note 60 enfoncée au piano ? | `jeu.piano.enfoncee(60)` |
| faire entendre le piano avec mon instrument | `jeu.piano.jouer_avec(self)` |

60 est le do du milieu. Exemple : `exemples/piano/piano.sb3`. Les sons viennent de Scratch (MPL-2.0) et voyagent avec le jeu dans `musique.zip`, seulement s'il fait de la musique.

## Le menu « Mes jeux » du RetroPie

Chaque jeu exporté apporte aussi `mes_jeux.sh`, un menu qui montre tous les jeux en Python de `roms/ports` avec une image de la dernière partie. A ou Start lance un jeu, et le menu revient quand on le quitte. Le même menu sert à tous les jeux : décompresser un nouveau jeu le met à jour.

## Du Python dans les blocs

Trois blocs Marquis contiennent du Python : **Python** (à empiler), **valeur Python** (rond) et **Python ?** (à six côtés). Un double-clic sur le bloc, ou un clic sur son texte, ouvre la fenêtre de code : couleurs, auto-complétion, erreurs soulignées et liste de ce qui est disponible à cet endroit.

- `self` est le sprite, `jeu` contient les variables pour tous. Le code d'un script partage ses noms d'un bloc à l'autre.
- Dans « Mes blocs », les paramètres sont des noms ordinaires : un bloc personnalisé peut donc être tout en Python.
- `yield` laisse passer une image. Une boucle qui bouge quelque chose en a besoin.
- Un commentaire à la première ligne devient le titre du bloc.
- Le Python roule seulement en pygame. Dès qu'un projet en contient, le drapeau vert de l'éditeur le joue en pygame.

## Continuer tout en Python

Dans l'éditeur de blocs, **Passer en Python** traduit le jeu entier et l'ouvre dans [l'éditeur Python](https://mfortier-elabore.github.io/scratch-to-marquis/python/) : le code au centre, le jeu à côté, les sprites, les images et les sons à gauche. C'est à sens unique : une copie du projet en blocs est téléchargée avant.

- **Jouer** (F5) lance le jeu. Une erreur mène à sa ligne, et `print(...)` écrit sous le jeu.
- Le navigateur garde le projet au fur et à mesure. **Enregistrer** (Ctrl+S) le télécharge en `.zip`, qui se rouvre depuis la même page et contient aussi les blocs d'origine.
- **RetroPie** télécharge le jeu prêt pour `roms/ports`.

## Retrouver ses projets sur un autre ordinateur

Le bouton **En ligne** des deux éditeurs enregistre un projet dans une base Supabase et l'ouvre ailleurs, avec le même courriel et le même mot de passe. Seuls les fichiers qui ont changé sont envoyés. Si le projet a changé sur un autre appareil entre-temps, l'éditeur demande quoi garder. La corbeille permet de reprendre un projet jeté.

L'adresse et la clé publique de la base sont dans `web/enligne/config.js`. Pour en créer une :

1. Créer un projet gratuit sur [supabase.com](https://supabase.com/dashboard).
2. **SQL Editor** : coller tout `web/enligne/base.sql`, puis **Run**.
3. **Authentication**, réglages de connexion : décocher « Allow new users to sign up ».
4. **Authentication > Users > Add user** : créer un compte par personne ou par famille, avec « Auto Confirm User ».
5. Copier l'adresse du projet et la clé **publishable** (bouton **Connect**) dans `config.js`. Jamais une clé « secret » ou « service_role ».

Chaque compte voit seulement ses projets. Une base gratuite contient 1 Go de fichiers et s'endort après une semaine sans visite; on la réveille dans Supabase avec **Resume project**.

## Jouer à la manette un projet fait pour le clavier

Rien à changer : la traduction associe les touches du projet aux manettes. Les flèches vont aux directions, les autres touches aux boutons A, B, X, Y, Start et Select, de la plus utilisée à la moins utilisée. Si un sprite obéit aux flèches et un autre à W, A, S, D, chacun a sa manette. Sinon, toutes les manettes jouent pour le même joueur.

Pour choisir soi-même, ajouter dans les blocs un commentaire dont la première ligne est « Manettes » :

```
Manettes
joueur 1, A : espace
joueur 1, B : clic
joueur 2, haut : w
joueur 1, X : rien
```

`clic` est le bouton de la souris. La correspondance obtenue est écrite au début du jeu traduit, dans `jeu.touches_manettes`. Un projet qui a déjà des blocs de manette garde les siens.

## Ce qui diffère de Scratch

- Les variables « cloud » sont gardées d'une partie à l'autre dans `sauvegarde.json`, à côté du jeu, sans Internet. Un record peut donc survivre à l'arrêt du jeu.
- Une variable affichée en mode « curseur » montre sa valeur, sans curseur à glisser.
- Les textes à l'écran et les bulles utilisent la police de pygame.
- Le bord d'une forme tournée ou vectorielle peut différer d'un pixel. Un contact calculé au pixel près peut alors arriver une image plus tôt ou plus tard.
- Un costume vectoriel qui contient une photo illisible est refusé, avec son nom : le convertir en bitmap dans l'éditeur.
- Animer « tournoyer » ou « fisheye » sur une grande image demande beaucoup de calcul au Pi.

## Sur le RetroPie

Avec une clé USB RetroPie : brancher la clé dans le PC, double-cliquer sur `mettre_sur_la_cle.bat`, puis brancher la clé dans le Pi. Sinon, copier le contenu de `a-copier-sur-le-pi` (le fichier `.sh` et le dossier du jeu) dans `roms/ports`, puis redémarrer EmulationStation. Le lanceur cherche lui-même un Python qui a pygame 2, en commençant par celui des autres lanceurs du dossier `ports`. Si le jeu ne démarre pas, l'erreur reste à l'écran une minute.

Après une partie, le dossier du jeu contient `mesure.txt` (versions, manettes, temps par image) et `journal.txt` (erreurs). Le lanceur les copie aussi dans `/opt/retropie/configs` : une clé USB RetroPie branchée ensuite les reçoit dans `retropie/configs/from_retropie/configs`, sous `ports/rapports` ou `all/emulationstation/rapports`.

## Le code

- `tester.py` prépare `.venv`, traduit et joue. `tester.bat` le lance sous Windows.
- `traducteur/traduire.py` lit le `.sb3` et écrit le Python.
- `moteur/marquis.py` est copié avec chaque jeu. Il dépend seulement de pygame, pas de numpy.
- `web/` : la page du site. Un jeu roule dans un cadre isolé (`web/jeu.html`, attribut `sandbox`) : son code ne peut pas lire ce que le navigateur garde pour le site. `web/enligne` : la base des projets en ligne. `analyse.py` aide à écrire du Python; la fenêtre de code vient de `outils/editeur-python` (`npm install`, puis `npm run build`). `web/scene3d` : la vraie 3D, construite de la même façon depuis `outils/scene3d`.
- `exemples/*/fabriquer_*.py` recrée les projets d'exemple, avec le petit langage de blocs de `exemples/blocs.py`.

## Tests

Avec un Python qui a pygame, par exemple celui de `.venv` :

```bash
python -m unittest discover tests
node tests/test_cartes.mjs
node tests/test_tutoriels.mjs
```

Le dernier demande Playwright : il suit toutes les leçons dans l'éditeur, joue à chaque étape à jouer (`tests/jouer_lecons.mjs`), vérifie que « À toi » est refusée sans solution et acceptée avec, puis traduit chaque jeu terminé.

Les tests rejouent la même partie que le moteur de TurboWarp, avec les mêmes touches et le même hasard, et exigent des positions, des variables et des plans identiques à chaque image : 6000 images de Pong, 3000 de Casse-Briques, 1800 de Canons, 420 d'un projet témoin (`tests/temoins.sb3`) qui passe par les blocs de base, et 400 d'un autre (`tests/marquis.sb3`) pour les blocs Marquis.

Pour comparer un autre projet, il faut Node, Playwright et le moteur de TurboWarp (voir l'en-tête de `tests/jouer_turbowarp.mjs`) :

```bash
node tests/jouer_turbowarp.mjs projet.sb3 scenario.json resultat.json
python tests/comparer.py projet.sb3 scenario.json resultat.json
```
