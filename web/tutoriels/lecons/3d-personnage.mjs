import {drapeau, toujours, si, sinon, inf, appuie, trois, forme, place, couleur, corps, pivoter, touche3d, cloner, quandClone, montrer, repeter, hasard, attendreQue, ajouter, mettre, jouerSon, supprimerClone, jusqua, egal, variable} from '../blocs.mjs';
import {objet, parcouru} from '../regards.mjs';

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
            devine: {question: 'En plein saut, tu lâches la flèche. Que fait le joueur ?', choix: ['Il continue vers l\'avant', 'Il tombe tout droit'], bon: 1,
                surprise: 'Sans la touche, ton code remet sa vitesse vers l\'avant à 0, même dans les airs. Beaucoup de jeux choisissent ça : c\'est moins réaliste, mais plus facile à diriger.'},
            jouer: {pygame: true, but: 'Marche et saute', quand: (p, m) => {
                const [x, y, z] = objet(p, 'Joueur').position;
                if (m.sol && y > 1.7) m.saut = true;
                m.sol = m.sol || y < 1.1;
                const marche = parcouru(m, 'joueur', [x, z]) > 4;
                return marche && m.saut || (marche ? 'Belle promenade ! Maintenant, saute avec L.' : 'Avance avec la flèche haut.');
            }}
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
            jouer: {pygame: true, but: 'Ramasse les dix pièces', quand: p => Number(p.jeu.variables.points) >= 10 || 'Ramasse les dix pièces.'}
        },
        {
            titre: 'À toi : contre la montre',
            texte: 'Ajoute un *chronomètre* : une variable qui compte les *secondes* depuis le début, et qui *s\'arrête* quand les dix pièces sont ramassées. Ton record ?',
            jouer: {pygame: true, but: 'Finis avec un chronomètre qui s\'arrête', quand: (p, m) => {
                const {temps, variables} = p.jeu, fini = Number(variables.points) >= 10;
                m.suivi = m.suivi || {};
                let compte = false, arrete = false;
                for (const [nom, v] of Object.entries(variables)) {
                    if (nom === 'points' || typeof v !== 'number') continue;
                    const s = m.suivi[nom] = m.suivi[nom] || {v, temps};
                    if (!fini && temps - s.temps >= 3) {
                        s.bon = Math.abs((v - s.v) / (temps - s.temps) - 1) < 0.15;
                        s.bouge = v !== s.v;
                        Object.assign(s, {v, temps});
                    }
                    compte = compte || s.bon;
                    m.bouge = m.bouge || s.bouge;
                    if (fini && s.bon) {
                        if (v !== s.fin) Object.assign(s, {fin: v, depuis: temps});
                        arrete = arrete || temps - s.depuis >= 1.5;
                    }
                }
                if (arrete) return true;
                if (compte) return fini ? 'Dix pièces ! Est-ce que le chronomètre s\'arrête ?' : 'Le chronomètre marche. Ramasse les dix pièces.';
                return temps < 4 ? 'Je surveille tes variables…' : m.bouge ? 'Une variable change, mais pas de 1 par seconde.' : 'Je ne vois pas de variable qui compte les secondes.';
            }},
            atoi: {
                indices: [
                    'Crée une variable *chrono* et un nouveau script sur le Joueur. Elle commence à 0.',
                    'À chaque image, ajoute la *durée d\'une image en secondes*. Les vrais moteurs font la même chose, et l\'appellent *delta time*.',
                    'Au lieu de répéter indéfiniment, *répète jusqu\'à ce que* points soit égal à 10.'
                ],
                solution: [{sprite: 'Joueur', creer: 'chrono', scripts: {chrono: [drapeau(), mettre('chrono', 0), jusqua(egal(variable('points'), 10), ajouter('chrono', trois('Duree', {})))]}}]
            }
        }
    ],
    defis: [
        'Change la vue pour « yeux » : ton jeu devient à la première personne.',
        'Ajoute un ennemi avec « regarder Joueur » et « marcher vers l\'avant ».'
    ]
};
