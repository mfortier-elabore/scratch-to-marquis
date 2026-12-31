import {drapeau, toujours, poserNiveau, allerXY, cameraSuit, si, appuie, orienter, allerVers, tomber, sauter, jouerSon, egal, tuile, x, y, estTombe, vitesse, costumeSuivant, direPendant, ou} from '../blocs.mjs';
import {deuxAllures} from '../regards.mjs';

const debut = () => [drapeau(), poserNiveau('niveau', 40), allerXY(-180, -79), cameraSuit()];
const marche = () => [
    si(appuie(1, 'droite'), orienter(90), allerVers('la droite', 5), costumeSuivant()),
    si(appuie(1, 'gauche'), orienter(-90), allerVers('la gauche', 5), costumeSuivant())];
const saut = () => si(appuie(1, 'haut'), sauter(12));
const ici = nom => egal(tuile(x(), y()), nom);
const retour = c => si(c, jouerSon('aïe'), allerXY(-180, -79), vitesse(0, 0));

export default {
    etapes: [
        {
            titre: 'Pose le niveau',
            texte: 'Un niveau fait de *tuiles* est déjà dans le projet. Ce script le pose, place le renard et demande à la caméra de le suivre. Tous ces blocs sont dans *Marquis*.',
            sprite: 'Renard',
            scripts: {renard: debut()},
            pourquoi: 'Le niveau est une simple liste de textes : chaque caractère est une case de 40 pas. Presque tous les jeux de plateformes sont faits ainsi.'
        },
        {
            titre: 'Marche et tombe',
            texte: 'Ces blocs connaissent les tuiles solides : le renard ne traverse ni les murs ni le sol.',
            sprite: 'Renard',
            scripts: {renard: [...debut(), toujours(...marche(), tomber(0.8))]}
        },
        {
            titre: 'Saute',
            texte: 'Le bloc *sauter* vérifie tout seul que tu es au sol. Place-le avant « tomber ».',
            sprite: 'Renard',
            scripts: {renard: [...debut(), toujours(...marche(), saut(), tomber(0.8))]}
        },
        {
            titre: 'Explore',
            texte: 'Avance vers la droite et saute par-dessus le trou. La caméra te suit : le monde est plus large que l\'écran.',
            devine: {question: 'Dans les airs, peux-tu sauter une deuxième fois ?', choix: ['Oui', 'Non'], bon: 1,
                surprise: 'Le bloc « sauter » vérifie que tu es au sol. Dans la leçon sur la gravité, c\'est ton « si » qui faisait ce travail.'},
            jouer: {but: 'Va loin à droite', quand: p => p.drapeau && p.sprite('Renard').x > 320}
        },
        {
            titre: 'Dessine ton monde',
            texte: 'Fais un *double-clic* sur le bloc « poser le niveau ». Ajoute de la terre, des planches, de la *lave* dans le trou et un *drapeau* à la fin. Ferme ensuite la grille en gardant tes changements.',
            verifier: (p, m) => {
                const niveau = JSON.stringify(p.liste('niveau'));
                m.avant = m.avant || niveau;
                if (niveau === m.avant && !/[34]/.test(niveau)) return 'Le niveau n\'a pas encore changé.';
                if (!niveau.includes('3')) return 'Il manque de la lave quelque part.';
                return niveau.includes('4') || 'Il manque un drapeau d\'arrivée.';
            },
            faire: 'niveau',
            astuce: 'Laisse une rangée de terre sous la lave : ainsi, le renard s\'enfonce dedans au lieu de passer au travers.'
        },
        {
            titre: 'La lave brûle',
            texte: 'Demande quelle tuile est à l\'endroit du renard. Si c\'est de la *lave*, ou s\'il est *tombé sous le niveau*, il retourne au départ.',
            sprite: 'Renard',
            scripts: {renard: [...debut(), toujours(...marche(), saut(), tomber(0.8), retour(ou(ici('lave'), estTombe())))]},
            pourquoi: 'La lave est une tuile de « décor » : on passe au travers. C\'est ton code qui décide qu\'elle brûle.'
        },
        {
            titre: 'La victoire',
            texte: 'Même idée avec le *drapeau* : le renard crie victoire.',
            sprite: 'Renard',
            scripts: {renard: [...debut(), toujours(...marche(), saut(), tomber(0.8), retour(ou(ici('lave'), estTombe())),
                si(ici('drapeau'), jouerSon('bravo'), direPendant('Gagné !', 2)))]}
        },
        {
            titre: 'Finis ton niveau',
            texte: 'Peux-tu te rendre au drapeau ? Si c\'est impossible, change ton niveau.',
            jouer: {but: 'Touche le drapeau', quand: p => p.drapeau && Boolean(p.sprite('Renard').bulle)}
        },
        {
            titre: 'À toi : la course',
            texte: 'Quand on garde le *bouton B* enfoncé, le renard *court* : il avance plus vite. Quand on le lâche, il marche comme avant.',
            jouer: {but: 'Marche, puis cours avec B', quand: (p, m) => {
                if (!p.drapeau) return false;
                const {x} = p.sprite('Renard'), pas = Math.abs(x - (m.x ?? x));
                m.x = x;
                return pas < 40 && deuxAllures(m, pas, 1.3, 0.5);
            }},
            atoi: {
                indices: [
                    'Au clavier, le bouton B est la touche *K*. Garde-la enfoncée en même temps qu\'une flèche.',
                    'Le bloc *joueur 1 appuie sur B* peut aller dans un « si », à l\'intérieur du « si » de la flèche droite.',
                    'Dans ce nouveau « si », ajoute simplement un deuxième *aller vers la droite*. Les pas s\'additionnent.'
                ],
                solution: [{sprite: 'Renard', scripts: {renard: [...debut(), toujours(
                    si(appuie(1, 'droite'), orienter(90), allerVers('la droite', 5), si(appuie(1, 'B'), allerVers('la droite', 4)), costumeSuivant()),
                    si(appuie(1, 'gauche'), orienter(-90), allerVers('la gauche', 5), si(appuie(1, 'B'), allerVers('la gauche', 4)), costumeSuivant()),
                    saut(), tomber(0.8), retour(ou(ici('lave'), estTombe())), si(ici('drapeau'), jouerSon('bravo'), direPendant('Gagné !', 2)))]}}]
            }
        }
    ],
    defis: [
        'Dessine ta propre tuile dans la grille, par exemple de la glace ou des pièces.',
        'Fais un trampoline : sur cette tuile, donne une vitesse de 18 vers le haut.',
        'Ajoute un ennemi qui marche de gauche à droite avec les mêmes blocs.'
    ]
};
