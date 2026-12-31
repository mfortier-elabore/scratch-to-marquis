import {drapeau, toujours, allerA, sinon, sourisPressee, styloBas, styloHaut, quandTouche, effacerTout, couleurStylo, grosseurStylo, repeter, avancer, tournerDroite} from '../blocs.mjs';

const dessine = (...plus) => [drapeau(), toujours(allerA('_mouse_'), sinon(sourisPressee(), [styloBas(), ...plus], [styloHaut()]))];

export default {
    extensions: ['pen'],
    etapes: [
        {
            titre: 'Le crayon suit la souris',
            texte: 'Le crayon va *toujours* là où est ta souris.',
            sprite: 'Crayon',
            scripts: {crayon: [drapeau(), toujours(allerA('_mouse_'))]},
            astuce: 'Dans le bloc « aller à », clique sur la petite flèche et choisis « pointeur de souris ».'
        },
        {
            titre: 'Appuie pour dessiner',
            texte: 'Si le bouton de la souris est pressé, le stylo touche le papier. *Sinon*, il se lève. Les blocs vert foncé sont dans la catégorie *Stylo*, tout en bas.',
            sprite: 'Crayon',
            scripts: {crayon: dessine()},
            pourquoi: '« Si… sinon » choisit entre deux chemins. Un seul des deux est suivi à chaque fois.'
        },
        {
            titre: 'Ton premier dessin',
            texte: 'Clique sur le *drapeau vert*, garde le bouton de la souris enfoncé et dessine sur la scène.',
            jouer: {but: 'Dessine un trait', quand: (p, m) => {
                const s = p.sprite('Crayon');
                if (p.drapeau && p.souris && m.x !== undefined) m.long = (m.long || 0) + Math.hypot(s.x - m.x, s.y - m.y);
                m.x = s.x;
                m.y = s.y;
                return m.long > 60;
            }}
        },
        {
            titre: 'Une gomme géante',
            texte: 'Quand tu appuies sur *espace*, la feuille redevient toute propre.',
            sprite: 'Crayon',
            scripts: {gomme: [quandTouche('space'), effacerTout()]}
        },
        {
            titre: 'Un crayon arc-en-ciel',
            texte: 'Ajoute *ajouter 1 à la couleur du stylo* sous « stylo en position d\'écriture ». La couleur change pendant que tu dessines !',
            sprite: 'Crayon',
            scripts: {crayon: dessine(couleurStylo(1))}
        },
        {
            titre: 'Plus gros, plus petit',
            texte: 'La *flèche haut* grossit le trait, la *flèche bas* le rend plus mince.',
            sprite: 'Crayon',
            scripts: {gros: [quandTouche('up arrow'), grosseurStylo(2)], mince: [quandTouche('down arrow'), grosseurStylo(-2)]}
        },
        {
            titre: 'L\'étoile dessine un carré',
            texte: 'Clique sur le sprite *Étoile*. Quand tu appuies sur *c*, elle dessine un carré toute seule : avancer, tourner, *4 fois*.',
            sprite: 'Étoile',
            scripts: {fleur: [quandTouche('c'), styloBas(), repeter(4, avancer(60), tournerDroite(90)), styloHaut()]},
            pourquoi: 'Un carré a 4 côtés pareils et 4 coins de 90 degrés. Tu viens de l\'expliquer à l\'ordinateur !'
        },
        {
            titre: 'Une fleur de carrés',
            texte: 'Mets ta boucle dans une *autre boucle* de 36 tours, et ajoute *tourner de 10 degrés* après chaque carré. Prédis ce qui va arriver !',
            sprite: 'Étoile',
            scripts: {fleur: [quandTouche('c'), styloBas(), repeter(36, repeter(4, avancer(60), tournerDroite(90)), tournerDroite(10)), styloHaut()]},
            pourquoi: '36 carrés, tournés de 10 degrés chaque fois : 36 fois 10 font 360, un tour complet.'
        },
        {
            titre: 'Regarde la fleur',
            texte: 'Clique sur la scène et appuie sur *c*. Pour recommencer, efface avec espace.',
            jouer: {sansDrapeau: true, but: 'Fais dessiner l\'étoile', quand: (p, m) => {
                const {direction} = p.sprite('Étoile');
                m.vus = (m.vus || new Set()).add(Math.round(direction / 10));
                return m.vus.size >= 12;
            }}
        }
    ],
    defis: [
        'Change 4 et 90 pour 3 et 120, puis pour 5 et 72. Quelles formes obtiens-tu ?',
        'Ajoute la couleur arc-en-ciel à la fleur.',
        'Fais un tampon : le bloc « estampiller » colle une image du sprite sur la feuille.'
    ]
};
