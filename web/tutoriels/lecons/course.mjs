import {drapeau, toujours, si, appuie, tournerGauche, tournerDroite, avancer, allerXY, orienter, attendreQue, ou, touche, sinon, direPendant, stopTout, jouerSon, bloc} from '../blocs.mjs';
import {objet, parcouru} from '../regards.mjs';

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
            devine: {question: 'Si tu tiens seulement la flèche gauche, sans avancer ?', choix: ['Elle tourne sur place', 'Elle fait un cercle'], bon: 0,
                surprise: 'Tourner et avancer sont deux blocs séparés. Le cercle vient des deux ensemble.'},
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
            texte: 'Clique sur *Jouer en pygame*, en haut. Ton jeu est traduit en Python. Conduis un peu avec les *flèches*. *Voir le Python* te montre le code : retrouve ta voiture !',
            jouer: {pygame: true, but: 'Conduis la rouge en pygame', quand: (p, m) => {
                const {x, y} = objet(p, 'Voiture rouge');
                return parcouru(m, 'rouge', [x, y]) > 30 || 'Le jeu roule. Conduis la rouge avec les flèches.';
            }}
        },
        {
            titre: 'Sur le RetroPie',
            texte: 'Le bouton *RetroPie*, en haut, prépare un fichier à copier sur une clé USB. Ton jeu apparaît ensuite dans le menu *Ports*, et les manettes marchent.'
        },
        {
            titre: 'À toi : le gazon ralentit',
            texte: 'Dans le *gazon*, la voiture rouge roule *beaucoup moins vite*. Couper les virages ne vaut plus la peine ! Reviens dans l\'éditeur et joue avec le drapeau vert.',
            jouer: {but: 'Roule sur la piste, puis dans le gazon', quand: (p, m) => {
                if (!p.drapeau) return false;
                const {x, y} = p.sprite('Voiture rouge'), pas = Math.hypot(x - (m.x ?? x), y - (m.y ?? y)), gazon = p.cible('Voiture rouge').isTouchingColor([111, 191, 106]);
                m.suite = gazon === m.gazon ? (m.suite || 0) + 1 : 0;
                Object.assign(m, {x, y, gazon});
                m.vitesses = m.vitesses || {gazon: [], piste: []};
                if (pas > 0.2 && pas < 40 && m.suite >= 3) m.vitesses[gazon ? 'gazon' : 'piste'].push(pas);
                const [lent, vite] = ['gazon', 'piste'].map(c => (m.vitesses[c].length >= 8 ? m.vitesses[c].slice(-8).reduce((a, v) => a + v) / 8 : null));
                if (lent === null || vite === null) return vite === null ? false : 'Va maintenant dans le gazon.';
                return lent < 0.8 * vite || 'Elle roule aussi vite dans le gazon.';
            }},
            atoi: {
                indices: [
                    'Dans Capteurs, le bloc *couleur touchée ?* sait si le sprite touche une couleur. Clique sur sa case, puis sur la pipette pour prendre le vert du gazon.',
                    'Où est le bloc qui fait avancer ? C\'est là qu\'il faut choisir entre deux vitesses.',
                    'Dans le « si » de la flèche haut, mets un *si… sinon* : gazon touché, avancer de 1.5, sinon avancer de 4.'
                ],
                solution: [{sprite: 'Voiture rouge', scripts: {rouge: [drapeau(), allerXY(30, -122), orienter(90), toujours(
                    si(appuie(1, 'gauche'), tournerGauche(5)),
                    si(appuie(1, 'droite'), tournerDroite(5)),
                    si(appuie(1, 'haut'), sinon(bloc('sensing_touchingcolor', {COLOR: '#6fbf6a'}), [avancer(1.5)], [avancer(4)])))]}}]
            }
        }
    ],
    defis: [
        'Compte trois tours. Attention, il faut empêcher de tricher : ajoute un point de contrôle de l\'autre côté.',
        'Ajoute une flaque d\'huile qui fait tourner la voiture.'
    ]
};
