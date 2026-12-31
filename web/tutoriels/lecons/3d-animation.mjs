import {drapeau, toujours, quandTouche, animer, place} from '../blocs.mjs';

const saut = (monte, descend, ...choc) => [drapeau(), place(0, 0.5, 0), toujours(animer('position', 0, 3, 0, 0.45, monte), animer('position', 0, 0.5, 0, 0.45, descend), ...choc)];

export default {
    etapes: [
        {
            titre: 'Des images clés',
            texte: 'Un animateur ne dessine pas chaque image. Il fixe les poses importantes, les *images clés*, et l\'ordinateur calcule les autres. Ici : en haut, puis en bas, avec la courbe *linéaire*.',
            sprite: 'Balle',
            scripts: {saut: saut('linéaire', 'linéaire')},
            pourquoi: 'Calculer les images entre deux clés s\'appelle interpoler. En linéaire, au quart du temps, la balle a fait le quart du chemin.'
        },
        {
            titre: 'Une balle robot',
            texte: 'Lance le jeu. Elle bouge, mais quelque chose cloche : elle va toujours à la *même vitesse*.',
            jouer: {pygame: true, but: 'Regarde la balle', quand: p => p.pygame}
        },
        {
            titre: 'Change les courbes',
            texte: 'Une vraie balle *freine* en montant et *accélère* en tombant. Change seulement les deux courbes.',
            sprite: 'Balle',
            scripts: {saut: saut('freine', 'accélère')},
            pourquoi: 'La gravité enlève la même vitesse à chaque instant, donc la hauteur suit une parabole. « Accélère » vaut t² : à la moitié du temps, la balle a fait seulement le quart du chemin.'
        },
        {
            titre: 'Déjà mieux',
            texte: 'Relance. Les poses clés sont les mêmes, seul le *rythme* a changé.',
            jouer: {pygame: true, but: 'Regarde la différence', quand: p => p.pygame}
        },
        {
            titre: 'Elle s\'écrase',
            texte: 'Au contact du sol, une balle molle s\'aplatit. Anime son *échelle* : large et basse, puis normale.',
            sprite: 'Balle',
            scripts: {saut: saut('freine', 'accélère', animer('échelle', 1.25, 0.65, 1.25, 0.06, 'freine'), animer('échelle', 1, 1, 1, 0.08, 'accélère'))},
            pourquoi: '« Squash and stretch » est le premier des douze principes de l\'animation de Disney. Le volume doit rester le même : 1.25 × 0.65 × 1.25 donne environ 1.'
        },
        {
            titre: 'Une deuxième piste',
            texte: 'La touche *espace* fait tourner la balle, avec une courbe *élastique*. Ce script roule en même temps que l\'autre, car il anime la rotation et pas la position.',
            sprite: 'Balle',
            scripts: {tour: [quandTouche('space'), animer('rotation', 0, 0, 0, 0, 'linéaire'), animer('rotation', 0, 360, 0, 1, 'élastique')]},
            pourquoi: 'Dans Blender ou Unity, chaque propriété a sa propre piste sur la ligne de temps. Ici, chaque script est une piste.'
        },
        {
            titre: 'Vivante !',
            texte: 'Lance le jeu et appuie sur *espace*. Avec *Comprendre*, passe au *ralenti* pour voir l\'écrasement.',
            jouer: {pygame: true, but: 'Joue avec la balle', quand: p => p.pygame}
        }
    ],
    defis: [
        'L\'anticipation : avant un grand saut, la balle se penche et s\'écrase un peu. Ajoute une image clé.',
        'Fais une balle de quilles et un ballon de fête avec les mêmes clés, en changeant seulement les durées et les courbes.',
        'Ouvre une porte : place un pivot vide sur la penture, attache la porte et anime la rotation du pivot.'
    ]
};
