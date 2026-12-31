import {drapeau, toujours, si, sinon, inf, appuie, trois, forme, place, couleur, corps, pivoter, touche3d, cloner, quandClone, montrer, repeter, hasard, attendreQue, ajouter, mettre, jouerSon, supprimerClone} from '../blocs.mjs';

const avancer = V => trois('Avancer', {V});
const joueur = (...boucle) => [drapeau(), forme('capsule', 0.9, 1.8, 0.9), couleur('#ff8a3d'), place(0, 2, 8), corps('dynamique', 1, 'bloquée'),
    trois('Suivre', {MODE: 'derrière', D: 7, H: 3}), ...(boucle.length ? [toujours(...boucle)] : [])];
const marche = sinon(appuie(1, 'haut'), [avancer(6)], [avancer(0)]);
const tourne = [si(appuie(1, 'gauche'), pivoter('y', 3)), si(appuie(1, 'droite'), pivoter('y', -3))];
const saut = si(appuie(1, 'A'), trois('Sauter', {V: 7}));
const chute = si(inf(trois('Valeur', {QUOI: 'position y'}), -10), trois('Vitesse', {X: 0, Y: 0, Z: 0}), place(0, 3, 8));

export default {
    etapes: [
        {
            titre: 'Une capsule debout',
            texte: 'Le terrain est prêt. Le joueur est une *capsule* dynamique. Sa rotation est *bloquée*, sinon il tomberait sur le côté comme une quille.',
            sprite: 'Joueur',
            scripts: {joueur: joueur()},
            pourquoi: 'Avec son bout rond, une capsule glisse sur les petites bosses au lieu de s\'accrocher. C\'est la forme choisie dans presque tous les jeux 3D.'
        },
        {
            titre: 'Marcher',
            texte: 'La flèche *haut* donne une vitesse vers l\'avant. Sans la touche, la vitesse retombe à *0*.',
            sprite: 'Joueur',
            scripts: {joueur: joueur(marche)},
            pourquoi: 'On donne une vitesse au lieu de changer la position. Si on le téléportait un peu à chaque image, il pourrait traverser un mur mince.'
        },
        {
            titre: 'Tourner',
            texte: 'Gauche et droite pivotent autour de *y*. Un angle *positif* tourne vers la *gauche*.',
            sprite: 'Joueur',
            scripts: {joueur: joueur(marche, ...tourne)},
            pourquoi: 'La règle de la main droite : pointe ton pouce droit vers le haut, le long de l\'axe y. Tes doigts se replient dans le sens des angles positifs.'
        },
        {
            titre: 'Sauter',
            texte: 'Le bouton *A* fait sauter, seulement si le joueur est *au sol*.',
            sprite: 'Joueur',
            scripts: {joueur: joueur(marche, ...tourne, saut)},
            astuce: 'Au clavier, le bouton A est la touche *L*.'
        },
        {
            titre: 'Promène-toi',
            texte: 'Lance le jeu et monte sur les blocs mauves. Au clavier, on saute avec *L*.',
            jouer: {pygame: true, but: 'Explore ton terrain', quand: p => p.pygame}
        },
        {
            titre: 'Des pièces',
            texte: 'Dix pièces au hasard. Leur corps est un *capteur* : il sent les contacts sans bloquer le passage.',
            sprite: 'Pièce',
            scripts: {
                moule: [drapeau(), mettre('points', 0), forme('cylindre', 0.9, 0.12, 0.9), couleur('#ffc93c'), trois('Rotation', {X: 90, Y: 0, Z: 0}), corps('capteur'),
                    repeter(10, place(hasard(-13, 13), 1.6, hasard(-13, 5)), cloner())],
                ramasser: [quandClone(), montrer(), attendreQue(touche3d('Joueur')), jouerSon('ding'), ajouter('points', 1), supprimerClone()]
            },
            pourquoi: 'Les moteurs appellent ça un « trigger ». Les zones de fin de niveau, les pièges et les portes automatiques sont tous des capteurs invisibles.'
        },
        {
            titre: 'Elles brillent',
            texte: 'Chaque clone tourne sans arrêt autour de l\'axe *y* du *monde*.',
            sprite: 'Pièce',
            scripts: {tourner: [quandClone(), toujours(pivoter('y', 4, 'monde'))]},
            pourquoi: 'La pièce est debout, penchée de 90 degrés. Son axe y local est donc couché : autour de lui, elle roulerait comme une roue.'
        },
        {
            titre: 'Tombé du monde',
            texte: 'Si le joueur descend sous *-10*, il revient au départ, avec une vitesse de zéro.',
            sprite: 'Joueur',
            scripts: {joueur: joueur(marche, ...tourne, saut, chute)}
        },
        {
            titre: 'Ton premier jeu 3D',
            texte: 'Ramasse les dix pièces.',
            jouer: {pygame: true, but: 'Joue à ton jeu', quand: p => p.pygame}
        }
    ],
    defis: [
        'Ajoute un chronomètre et un message de victoire à 10 points.',
        'Change la vue pour « yeux » : ton jeu devient à la première personne.',
        'Ajoute un ennemi avec « regarder Joueur » et « marcher vers l\'avant ».'
    ]
};
