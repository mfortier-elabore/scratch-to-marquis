# L'éditeur de blocs

C'est l'éditeur de [TurboWarp](https://github.com/TurboWarp/scratch-gui), lui-même basé sur Scratch, avec de petites modifications : les blocs Marquis toujours présents, la fenêtre de code des blocs Python, et les boutons « Jouer en pygame », « RetroPie », « Passer en Python », « En ligne » et « Tutoriels ». Il est distribué sous la licence GPL-3.0 (voir `LICENSE`). Ce projet n'est affilié ni à TurboWarp, ni à Scratch, ni à la Scratch Foundation.

Pour le reconstruire :

```
git clone https://github.com/TurboWarp/scratch-gui
cd scratch-gui
git checkout 1d25ab092bee6aed1cd0288610c451b7ca7d6dc3
git apply ../scratch-to-marquis/editeur/marquis.patch
npm ci
NODE_ENV=production npx webpack --bail
```

Puis copier le contenu de `build` ici.
