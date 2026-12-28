# Scratch vers pygame

Programmer un jeu en blocs dans TurboWarp, puis le jouer en pygame sur un PC ou un RetroPie.

État : **étape 2**. Tous les blocs de base de Scratch sont traduits : mouvement, apparence, sons, événements, clones, capteurs, opérateurs, variables, listes, blocs personnalisés, plus les extensions Stylo et Manette (Gamepad). Il manque le volume du micro. Ce bloc et ceux des autres extensions (musique, vidéo, synthèse vocale) arrêtent la traduction, qui donne leur nom.

## Essayer

Sous Windows, il faut seulement [Python](https://www.python.org/downloads/) :

- Double-cliquer sur `tester.bat` joue le Pong d'exemple.
- Glisser un fichier `.sb3` sur `tester.bat` joue ce projet.

Au premier lancement, `tester.bat` crée un environnement Python privé dans `.venv` et y installe pygame-ce. Pour repartir à neuf, supprimer `.venv`. En cas d'erreur, la fenêtre reste ouverte avec le message.

Ailleurs : `python3 tester.py [projet.sb3]`.

Pour voir ou modifier les blocs, ouvrir `exemples/pong/pong.sb3` ou `exemples/casse-briques/casse_briques.sb3` dans [TurboWarp](https://desktop.turbowarp.org/).

Touches du Pong :

| | Joueur 1 | Joueur 2 |
| --- | --- | --- |
| Clavier | flèches haut et bas | W et S |
| Manette | croix ou stick gauche | croix ou stick gauche |

Casse-Briques : flèches gauche et droite, croix ou stick. Espace ou un bouton pour rejouer.

Dans tous les jeux :

- Quitter : Échap, ou Select + Start.
- Recommencer comme avec le drapeau vert : F5. Quand le jeu a exécuté « stop tout », Entrée ou Start aussi.

## Ce qui diffère de Scratch

- Les variables « cloud » sont gardées d'une partie à l'autre dans `sauvegarde.json`, à côté du jeu, sans Internet. Un record peut donc survivre à l'arrêt du jeu.
- Une variable affichée en mode « curseur » montre sa valeur, sans curseur à glisser.
- Les textes à l'écran et les bulles utilisent la police de pygame.
- Le bord d'une forme tournée ou vectorielle peut différer d'un pixel. Un contact calculé au pixel près peut alors arriver une image plus tôt ou plus tard.
- Un costume vectoriel qui contient une photo illisible est refusé, avec son nom : le convertir en bitmap dans l'éditeur.
- Animer « tournoyer » ou « fisheye » sur une grande image demande beaucoup de calcul au Pi.

## Sur le RetroPie

Copier le contenu de `a-copier-sur-le-pi` (le fichier `.sh` et le dossier du jeu) dans `roms/ports`, puis redémarrer EmulationStation. Le lanceur cherche lui-même un Python qui a pygame 2, en commençant par celui des autres lanceurs du dossier `ports`. Si le jeu ne démarre pas, l'erreur reste à l'écran une minute.

Après une partie, le dossier du jeu contient `mesure.txt` (versions, manettes, temps par image) et `journal.txt` (erreurs). Le lanceur les copie aussi dans `/opt/retropie/configs` : une clé USB RetroPie branchée ensuite les reçoit dans `retropie/configs/from_retropie/configs`, sous `ports/rapports` ou `all/emulationstation/rapports`.

## Le code

- `tester.py` prépare `.venv`, traduit et joue. `tester.bat` le lance sous Windows.
- `traducteur/traduire.py` lit le `.sb3` et écrit le Python.
- `moteur/marquis.py` est copié avec chaque jeu. Il dépend seulement de pygame, pas de numpy.
- `exemples/*/fabriquer_*.py` recrée les projets d'exemple, avec le petit langage de blocs de `exemples/blocs.py`.

## Tests

Avec un Python qui a pygame, par exemple celui de `.venv` :

```bash
python -m unittest discover tests
```

Les tests rejouent la même partie que le moteur de TurboWarp, avec les mêmes touches et le même hasard, et exigent des positions, des variables et des plans identiques à chaque image : 6000 images de Pong, 3000 de Casse-Briques, et 420 d'un projet témoin (`tests/temoins.sb3`) qui passe par les blocs de base.

Pour comparer un autre projet, il faut Node, Playwright et le moteur de TurboWarp (voir l'en-tête de `tests/jouer_turbowarp.mjs`) :

```bash
node tests/jouer_turbowarp.mjs projet.sb3 scenario.json resultat.json
python tests/comparer.py projet.sb3 scenario.json resultat.json
```
