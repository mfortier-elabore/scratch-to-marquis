# Scratch vers pygame

Programmer un jeu en blocs dans TurboWarp, puis le jouer en pygame sur un PC ou un RetroPie.

État : **étape 1**. Un Pong complet en blocs est traduit en Python lisible et se joue comme l'original. Seuls les blocs dont il a besoin, plus quelques-uns, sont traduits. Un bloc inconnu arrête la traduction avec son nom.

## Essayer

Il faut Python et pygame 2 (ou pygame-ce).

1. Ouvrir `exemples/pong/pong.sb3` dans [TurboWarp](https://desktop.turbowarp.org/) et cliquer le drapeau vert.
2. Sous Windows, glisser `pong.sb3` sur `tester.bat`. Ailleurs :

   ```bash
   python traducteur/traduire.py exemples/pong/pong.sb3 a-copier-sur-le-pi --jouer
   ```

| | Joueur 1 | Joueur 2 |
| --- | --- | --- |
| Clavier | flèches haut et bas | W et S |
| Manette | croix ou stick gauche | croix ou stick gauche |

Quitter : Échap, ou Select + Start.

## Sur le RetroPie

Copier le contenu de `a-copier-sur-le-pi` (le fichier `.sh` et le dossier du jeu) dans `roms/ports`, puis redémarrer EmulationStation. Après une partie, le dossier du jeu contient `mesure.txt` (versions, manettes, temps par image) et `journal.txt` (erreurs).

## Le code

- `traducteur/traduire.py` lit le `.sb3` et écrit le Python.
- `moteur/marquis.py` est copié avec chaque jeu. Il dépend seulement de pygame, pas de numpy.
- `exemples/pong/fabriquer_pong.py` recrée `pong.sb3`.

## Tests

```bash
python -m unittest discover tests
```

Le test principal rejoue 6000 images avec les mêmes touches que dans le moteur de TurboWarp et exige des positions et des scores identiques. `tests/reference_turbowarp.mjs` régénère cette référence.
