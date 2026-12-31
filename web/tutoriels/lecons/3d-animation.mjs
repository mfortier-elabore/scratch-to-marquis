import {drapeau, toujours, quandTouche, animer, place, repeter, mettre, variable, bloc} from '../blocs.mjs';
import {essaye, objet, parcouru, touche} from '../regards.mjs';

const saut = (monte, descend, ...choc) => [drapeau(), place(0, 0.5, 0), toujours(animer('position', 0, 3, 0, 0.45, monte), animer('position', 0, 0.5, 0, 0.45, descend), ...choc)];

const rebondit = (p, m) => parcouru(m, 'balle', objet(p, 'Balle').position) > 1.8 || 'Regarde la balle…';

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
            jouer: {pygame: true, but: 'Regarde la balle', quand: (p, m) => rebondit(p, m)}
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
            devine: {question: 'Où la balle semblera-t-elle rester le plus longtemps ?', choix: ['En haut', 'En bas', 'Pareil partout'], bon: 0,
                surprise: 'Elle freine en arrivant en haut et repart doucement. Les animateurs disent qu\'elle « flotte » à son sommet.'},
            jouer: {pygame: true, but: 'Regarde la différence', quand: (p, m) => rebondit(p, m)}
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
            jouer: {pygame: true, but: 'Fais tourner la balle, puis regarde au ralenti', quand: p => (touche(p, ' ') ? essaye(p, 'Ralenti') || 'Maintenant, ouvre « Comprendre », puis « Ralenti ».' : 'La balle saute. Appuie sur espace.')}
        },
        {
            titre: 'À toi : elle perd son élan',
            texte: 'Une vraie balle rebondit *de moins en moins haut*. Fais-lui faire au moins *4 bonds*, chacun plus petit que celui d\'avant.',
            jouer: {pygame: true, but: '4 bonds, de plus en plus petits', quand: (p, m) => {
                const y = objet(p, 'Balle').position[1];
                m.sommets = m.sommets || [];
                if (m.y !== undefined) {
                    if (y > m.y + 0.02) m.monte = true;
                    if (y < m.y - 0.02 && m.monte) { m.monte = false; m.sommets.push(m.y); }
                }
                m.y = y;
                let suite = 1;
                for (let i = 1; i < m.sommets.length; i++) suite = m.sommets[i] < m.sommets[i - 1] - 0.12 ? suite + 1 : 1;
                m.bonds = Math.max(m.bonds || 0, suite);
                if (m.bonds >= 4) return true;
                return m.sommets.length < 3 ? 'Regarde la balle…' : m.bonds > 1 ? 'Ça baisse ! Il faut 4 bonds de plus en plus petits.' : 'Tous les bonds ont la même hauteur.';
            }},
            atoi: {
                indices: [
                    'La hauteur du bond est le *3* de ta première image clé. Pour qu\'elle change, mets une *variable* à la place.',
                    'Après chaque bond, la hauteur diminue. Une vraie balle perd une *partie* de sa hauteur : multiplie-la par 0.7.',
                    'Remplace *répéter indéfiniment* par *répéter 5*, sinon elle finirait par passer sous le sol.'
                ],
                solution: [{sprite: 'Balle', creer: 'hauteur', scripts: {saut: [drapeau(), place(0, 0.5, 0), mettre('hauteur', 3.5), repeter(5, animer('position', 0, variable('hauteur'), 0, 0.45, 'freine'), animer('position', 0, 0.5, 0, 0.45, 'accélère'),
                    mettre('hauteur', bloc('operator_multiply', {NUM1: variable('hauteur'), NUM2: 0.7})))]}}]
            }
        }
    ],
    defis: [
        'L\'anticipation : avant un grand saut, la balle se penche et s\'écrase un peu. Ajoute une image clé.',
        'Fais une balle de quilles et un ballon de fête avec les mêmes clés, en changeant seulement les durées et les courbes.',
        'Ouvre une porte : place un pivot vide sur la penture, attache la porte et anime la rotation du pivot.'
    ]
};
