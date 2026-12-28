# Scratch vers pygame

Programmer un jeu en blocs dans TurboWarp, puis le jouer en pygame sur un PC ou un RetroPie.

État : **étape 1**. Un Pong complet en blocs est traduit en Python lisible et se joue comme l'original. Seuls les blocs dont il a besoin, plus quelques-uns, sont traduits. Un bloc inconnu arrête la traduction avec son nom.

## Essayer

Sous Windows, il faut seulement [Python](https://www.python.org/downloads/) :

- Double-cliquer sur `tester.bat` joue le Pong d'exemple.
- Glisser un fichier `.sb3` sur `tester.bat` joue ce projet.

Au premier lancement, `tester.bat` crée un environnement Python privé dans `.venv` et y installe pygame-ce. Pour repartir à neuf, supprimer `.venv`. En cas d'erreur, la fenêtre reste ouverte avec le message.

Ailleurs : `python3 tester.py [projet.sb3]`.

Pour voir ou modifier les blocs, ouvrir `exemples/pong/pong.sb3` dans [TurboWarp](https://desktop.turbowarp.org/).

| | Joueur 1 | Joueur 2 |
| --- | --- | --- |
| Clavier | flèches haut et bas | W et S |
| Manette | croix ou stick gauche | croix ou stick gauche |

Quitter : Échap, ou Select + Start.

## Sur le RetroPie

Copier le contenu de `a-copier-sur-le-pi` (le fichier `.sh` et le dossier du jeu) dans `roms/ports`, puis redémarrer EmulationStation. Après une partie, le dossier du jeu contient `mesure.txt` (versions, manettes, temps par image) et `journal.txt` (erreurs). Le lanceur les copie aussi dans `/opt/retropie/configs/ports` : une clé USB RetroPie branchée ensuite les reçoit dans `retropie/configs/from_retropie/configs/ports`.

## Le code

- `tester.py` prépare `.venv`, traduit et joue. `tester.bat` le lance sous Windows.
- `traducteur/traduire.py` lit le `.sb3` et écrit le Python.
- `moteur/marquis.py` est copié avec chaque jeu. Il dépend seulement de pygame, pas de numpy.
- `exemples/pong/fabriquer_pong.py` recrée `pong.sb3`.

## Tests

Avec un Python qui a pygame, par exemple celui de `.venv` :

```bash
python -m unittest discover tests
```

Le test principal rejoue 6000 images avec les mêmes touches que dans le moteur de TurboWarp et exige des positions et des scores identiques. `tests/reference_turbowarp.mjs` régénère cette référence.
