# Écrire une leçon

Une leçon n'est que des données. L'éditeur les charge à la demande : pas besoin de le reconstruire.

1. Une ligne dans `parcours.mjs` (un nouveau parcours est un objet de plus dans la même liste).
2. Un projet de départ, `departs/<id>.sb3`, et une vignette, `images/<id>.svg`. Ceux d'ici viennent de `outils/tutoriels/fabriquer_departs.py`, mais n'importe quel `.sb3` convient. Ceux de la vraie 3D viennent de `departs_3d.py`, et leurs vignettes sont des photos des jeux terminés.
3. Un fichier `lecons/<id>.mjs` qui exporte `{etapes, defis}`, et au besoin `extensions: ['pen']` pour des extensions absentes du départ.

Une étape a un `titre`, un `texte` (`*mot*` le met en évidence), et au choix `astuce` et `pourquoi`, repliés. Ensuite, selon son genre :

| Genre | Champs |
| --- | --- |
| Poser des blocs | `sprite`, et `scripts: {nom: [blocs]}`. Donner le script **complet** à cette étape; les blocs nouveaux sont trouvés en comparant avec l'étape où le même nom revient. |
| Jouer | `jouer: {but, quand(p, memoire)}`. `quand` est appelé quatre fois par seconde et rend vrai quand c'est réussi. `sansDrapeau` ne lance pas le drapeau vert; `pygame` attend « Jouer en pygame ». |
| Autre chose | `verifier(p, memoire)` rend `true`, ou la phrase qui dit ce qui manque. `categorie` ajoute un bouton vers la palette, `faire` nomme une aide de `panneau.mjs`. |
| Lire | Rien de plus. |

`p` lit le projet (`lire` dans `editeur.mjs`) : `p.sprite('Chat').x`, `p.variable('points')`, `p.liste('niveau')`, `p.clones('Laser')`, `p.drapeau`, `p.pygame`.

Les blocs s'écrivent avec les fonctions de `blocs.mjs`, `trois('Fond', {COULEUR: '#000000'})` pour un bloc de vraie 3D, ou `bloc('opcode', {ENTREE: valeur})` pour tout autre bloc, y compris ceux d'une extension.

La vérification (`comparer.mjs`) est indulgente. D'autres blocs peuvent s'intercaler, un nombre peut changer s'il garde son signe, un bloc rond peut remplacer un nombre, les couleurs sont libres, et les textes à dire sont libres. Pour un bloc Python ou un shader, `code` est l'expression régulière que le code doit respecter.

`node tests/test_tutoriels.mjs [leçon…]` suit les leçons du début à la fin. `GARDER=dossier` garde les jeux terminés.
