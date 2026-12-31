import {quandTouche, quandClic, orienter, avancer, costumeSuivant, direPendant, jouerSon, ajouterY, attendre} from '../blocs.mjs';

const marche = (touche, direction, ...plus) => [quandTouche(touche), orienter(direction), avancer(10), ...plus];
const parle = [quandClic(), direPendant('Miaou !', 2)];

export default {
    etapes: [
        {
            titre: 'Bouge avec une flèche',
            texte: 'On commence ! Attrape les blocs à gauche et colle-les ensemble comme sur l\'image. Dans le bloc jaune, choisis *flèche droite*.',
            sprite: 'Chat',
            scripts: {droite: [quandTouche('right arrow'), avancer(10)]},
            pourquoi: 'Le bloc jaune attend que tu appuies sur une touche. Ensuite, le bloc collé dessous fait son travail.'
        },
        {
            titre: 'Essaie-le !',
            texte: 'Clique sur la scène, puis appuie plusieurs fois sur la *flèche droite* de ton clavier.',
            devine: {question: 'Si tu gardes la flèche enfoncée, que fera le chat ?', choix: ['Un seul pas', 'Plusieurs pas'], bon: 1,
                surprise: 'Le clavier répète la touche tant que tu la tiens, et le script repart chaque fois.'},
            jouer: {sansDrapeau: true, but: 'Fais avancer le chat', quand: (p, m) => {
                const chat = p.sprite('Chat');
                m.depart = m.depart === undefined ? chat.x : m.depart;
                return Math.abs(chat.x - m.depart) >= 30;
            }}
        },
        {
            titre: 'Et vers la gauche ?',
            texte: 'Pour aller à gauche, le chat doit d\'abord se tourner. Ajoute *s\'orienter* dans ton premier script, puis fais un deuxième script pour la *flèche gauche*. Attention, c\'est *-90*, avec un moins.',
            sprite: 'Chat',
            scripts: {droite: marche('right arrow', 90), gauche: marche('left arrow', -90)},
            pourquoi: '90 veut dire « regarde à droite » et -90 veut dire « regarde à gauche ». Avancer va toujours dans la direction où le chat regarde.'
        },
        {
            titre: 'Fais bouger ses pattes',
            texte: 'Le chat a deux costumes, avec les pattes placées autrement. Ajoute *costume suivant* à la fin de tes deux scripts.',
            sprite: 'Chat',
            scripts: {droite: marche('right arrow', 90, costumeSuivant()), gauche: marche('left arrow', -90, costumeSuivant())},
            pourquoi: 'En changeant d\'image à chaque pas, on croit que le chat marche. Les dessins animés font la même chose.'
        },
        {
            titre: 'Fais-le parler',
            texte: 'Fais un nouveau script. Quand on clique sur le chat, il dit quelque chose. Tu peux écrire ce que tu veux !',
            sprite: 'Chat',
            scripts: {parle}
        },
        {
            titre: 'Miaou !',
            texte: 'Ajoute le son *miaou* juste avant qu\'il parle.',
            sprite: 'Chat',
            scripts: {parle: [quandClic(), jouerSon('miaou'), direPendant('Miaou !', 2)]}
        },
        {
            titre: 'Promène ton chat',
            texte: 'Promène ton chat dans le jardin avec les deux flèches, et clique dessus pour l\'entendre.',
            jouer: {sansDrapeau: true, but: 'Va à droite, puis à gauche', quand: (p, m) => {
                const {direction} = p.sprite('Chat'), {x} = p.sprite('Chat');
                if (m.x !== undefined && x !== m.x) m[direction > 0 ? 'droite' : 'gauche'] = true;
                m.x = x;
                return m.droite && m.gauche;
            }}
        },
        {
            titre: 'À toi : le saut',
            texte: 'Cette fois, pas d\'image ! Avec la *flèche haut*, le chat saute, puis *retombe* à sa place. Essaie, regarde, corrige : c\'est comme ça qu\'on programme.',
            jouer: {sansDrapeau: true, but: 'Fais sauter le chat', quand: (p, m) => {
                const {y} = p.sprite('Chat');
                m.sol = m.sol ?? y;
                m.saut = m.saut || y > m.sol + 15;
                return m.saut && (Math.abs(y - m.sol) < 1 || 'Il est en l\'air ! Il doit maintenant revenir à sa place.');
            }},
            atoi: {
                indices: [
                    'Il te faut un nouveau script, avec un bloc jaune, comme pour les autres flèches.',
                    'Monter et descendre, c\'est *ajouter à y*. Un nombre avec un moins fait descendre.',
                    'S\'il monte et descend trop vite, on ne voit rien. Place *attendre 0.2* entre les deux.'
                ],
                solution: [{sprite: 'Chat', scripts: {saut: [quandTouche('up arrow'), ajouterY(50), attendre(0.2), ajouterY(-50)]}}]
            }
        }
    ],
    defis: [
        'Change le nombre de pas. Avec 30, il court !',
        'Dans l\'onglet Costumes, change la couleur du chat ou dessine-lui un chapeau.'
    ]
};
