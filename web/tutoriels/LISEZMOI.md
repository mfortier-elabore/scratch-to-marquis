# Écrire une leçon

Une leçon n'est que des données. L'éditeur les charge à la demande : pas besoin de le reconstruire.

1. Une ligne dans `parcours.mjs` (un nouveau parcours est un objet de plus dans la même liste).
2. Un projet de départ, `departs/<id>.sb3`, et une vignette, `images/<id>.svg`. Ceux d'ici viennent de `outils/tutoriels/fabriquer_departs.py`, mais n'importe quel `.sb3` convient. Ceux de la vraie 3D viennent de `departs_3d.py`, et leurs vignettes sont des photos des jeux terminés.
3. Un fichier `lecons/<id>.mjs` qui exporte `{etapes, defis}`, et au besoin `extensions: ['pen']` pour des extensions absentes du départ.

Une étape a un `titre`, un `texte` (`*mot*` le met en évidence), et au choix `astuce` et `pourquoi`, repliés. Ensuite, selon son genre :

| Genre | Champs |
| --- | --- |
| Poser des blocs | `sprite`, et `scripts: {nom: [blocs]}`. Donner le script **complet** à cette étape; les blocs nouveaux sont trouvés en comparant avec l'étape où le même nom revient. |
| Jouer | `jouer: {but, quand(p, memoire)}`. `quand` rend `true` quand c'est réussi, sinon `false` ou une phrase qui dit ce qui manque encore. Il est appelé à chaque image du jeu. `sansDrapeau` ne lance pas le drapeau vert; `pygame` attend « Jouer en pygame ». `devine: {question, choix, bon, surprise}` pose une question avant de jouer. |
| À toi | La dernière étape de chaque leçon : une étape à jouer, avec `atoi: {indices, solution}`. Pas d'image ni de « Placer les blocs pour moi »; les indices s'ouvrent un à un, puis une solution. `quand` doit juger le résultat, pas les blocs, pour accepter d'autres façons de faire. `solution` est une liste de `{sprite, scripts}`, avec au besoin `creer` (une variable), `locale`, `dupliquer` (un sprite) et `montrerCode`. |
| Autre chose | `verifier(p, memoire)` rend `true`, ou la phrase qui dit ce qui manque. `categorie` ajoute un bouton vers la palette, `faire` nomme une aide de `panneau.mjs`. |
| Lire | Rien de plus. |

`p` lit le projet (`lire` dans `editeur.mjs`) : `p.sprite('Chat').x`, `p.variable('points')`, `p.liste('niveau')`, `p.clones('Laser')`, `p.drapeau`, `p.pygame`, `p.ecrits('marquis_3dSoleil')` (les valeurs écrites dans ces blocs). `memoire` repart à zéro à chaque partie, `p.garde` à chaque étape.

En pygame, `p.jeu` est ce que la page du jeu raconte dix fois par seconde : `objets` (`nom`, `clone`, `x`, `y`, `taille`, et en 3D `position`, `rotation`, `vitesse`, `ecran`), `distances` entre les objets 3D, `variables`, `temps` en secondes, `touches`, `vues` (les boutons de « Comprendre » essayés) et `image`, une copie de 48 par 36 points en 3D. Avant d'appeler `quand`, le panneau vérifie que les blocs des étapes d'avant sont là et que le jeu n'a pas d'erreur. `regards.mjs` contient les jugements qui reviennent souvent.

Les blocs s'écrivent avec les fonctions de `blocs.mjs`, `trois('Fond', {COULEUR: '#000000'})` pour un bloc de vraie 3D, ou `bloc('opcode', {ENTREE: valeur})` pour tout autre bloc, y compris ceux d'une extension.

La vérification (`comparer.mjs`) est indulgente. D'autres blocs peuvent s'intercaler, un nombre peut changer s'il garde son signe, un bloc rond peut remplacer un nombre, les couleurs sont libres, et les textes à dire sont libres. Pour un bloc Python ou un shader, `code` est l'expression régulière que le code doit respecter.

`node tests/test_tutoriels.mjs [leçon…]` suit les leçons du début à la fin et joue pour vrai : ajouter à `tests/jouer_lecons.mjs` ce qu'il faut faire dans une nouvelle étape à jouer. `PHOTOS=dossier` garde des images. `GARDER=dossier` garde les jeux terminés.
