import {drapeau, toujours, si, appuie, tournerGauche, tournerDroite, avancer, allerXY, orienter, attendreQue, ou, touche, sinon, direPendant, stopTout, jouerSon, bloc} from '../blocs.mjs';

const conduire = joueur => toujours(
    si(appuie(joueur, 'gauche'), tournerGauche(5)),
    si(appuie(joueur, 'droite'), tournerDroite(5)),
    si(appuie(joueur, 'haut'), avancer(4)));
const voiture = (joueur, y) => [drapeau(), allerXY(30, y), orienter(90), conduire(joueur)];

export default {
    etapes: [
        {
            titre: 'Conduis la rouge',
            texte: 'Une voiture tourne, puis avance dans la direction où elle regarde. Les blocs *joueur 1 appuie sur* sont dans *Marquis*.',
            sprite: 'Voiture rouge',
            scripts: {rouge: [drapeau(), conduire(1)]},
            pourquoi: 'Le joueur 1 a les flèches du clavier ou la première manette. Tu écris le code une fois, et les deux marchent.'
        },
        {
            titre: 'La ligne de départ',
            texte: 'Au drapeau vert, la voiture se place après la ligne et regarde vers la droite.',
            sprite: 'Voiture rouge',
            scripts: {rouge: voiture(1, -122)}
        },
        {
            titre: 'Un tour d\'essai',
            texte: 'Fais un bout de piste avec les *flèches*.',
            jouer: {but: 'Va de l\'autre côté de la piste', quand: p => p.drapeau && p.sprite('Voiture rouge').y > 60}
        },
        {
            titre: 'La voiture bleue',
            texte: 'Pas besoin de tout refaire : attrape ton script et *dépose-le sur la Voiture bleue*, en bas à droite. Va ensuite sur la bleue, change les *joueur 1* pour *joueur 2* et le départ pour *y : -160*.',
            sprite: 'Voiture bleue',
            scripts: {bleue: voiture(2, -160)},
            pourquoi: 'Au clavier, le joueur 2 a les touches W, A, S et D. S\'il y a deux manettes, chacun a la sienne.'
        },
        {
            titre: 'Qui gagne ?',
            texte: 'Le sprite *Arrivée* attend qu\'une des deux voitures le touche. Le « si… sinon » trouve ensuite laquelle.',
            sprite: 'Arrivée',
            scripts: {arrivee: [drapeau(), bloc('control_wait', {DURATION: 1}), attendreQue(ou(touche('Voiture rouge'), touche('Voiture bleue'))), jouerSon('bravo'),
                sinon(touche('Voiture rouge'), [direPendant('La rouge gagne !', 3)], [direPendant('La bleue gagne !', 3)]), stopTout()]}
        },
        {
            titre: 'La grande course',
            texte: 'Invite quelqu\'un ! Rouge : les flèches. Bleue : W, A et D. Un tour complet, sans tricher.',
            jouer: {but: 'Franchis l\'arrivée', quand: p => p.drapeau && Boolean(p.sprite('Arrivée').bulle)}
        },
        {
            titre: 'Joue en pygame',
            texte: 'Clique sur *Jouer en pygame*, en haut. Ton jeu est traduit en Python. *Voir le Python* te montre le code : retrouve ta voiture !',
            jouer: {pygame: true, but: 'Ouvre ton jeu en pygame', quand: p => p.pygame}
        },
        {
            titre: 'Sur le RetroPie',
            texte: 'Le bouton *RetroPie*, en haut, prépare un fichier à copier sur une clé USB. Ton jeu apparaît ensuite dans le menu *Ports*, et les manettes marchent.'
        }
    ],
    defis: [
        'Ralentis les voitures dans le gazon avec « couleur touchée ».',
        'Compte trois tours. Attention, il faut empêcher de tricher : ajoute un point de contrôle de l\'autre côté.',
        'Ajoute une flaque d\'huile qui fait tourner la voiture.'
    ]
};
