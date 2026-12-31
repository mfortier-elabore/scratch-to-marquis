import {drapeau, toujours, vitesse, gravite, bouger, si, inf, y, mettreY, appuie, ajouterX, orienter, costumeSuivant, jouerSon, rebondir} from '../blocs.mjs';

const renard = (sol, ...cotes) => [drapeau(), vitesse(0, 0), toujours(gravite(1), bouger(), ...sol, ...cotes)];
const auSol = (...plus) => si(inf(y(), -110), mettreY(-110), vitesse(0, 0), ...plus);
const saut = () => si(appuie(1, 'haut'), vitesse(0, 15), jouerSon('saut'));

export default {
    etapes: [
        {
            titre: 'Il tombe',
            texte: 'Dans la vraie vie, un objet qui tombe va de plus en plus vite. Les blocs *Marquis*, tout en bas de la liste, savent faire ça.',
            sprite: 'Renard',
            scripts: {renard: renard([])},
            pourquoi: 'À chaque image, la gravité enlève 1 à la vitesse verticale : 0, -1, -2, -3… Ensuite « bouger selon la vitesse » déplace le sprite d\'autant. Il parcourt donc 1, puis 2, puis 3 pas.'
        },
        {
            titre: 'Observe la chute',
            texte: 'Clique sur le *drapeau vert*. Surveille sa vitesse, et ce qui se passe en bas.',
            devine: {question: 'Que fera le renard en arrivant au sol ?', choix: ['Il s\'arrête', 'Il rebondit', 'Il passe à travers'], bon: 2,
                surprise: 'Le sol est seulement un dessin : personne ne lui a dit qu\'il est solide. As-tu vu aussi qu\'il accélère ?'},
            jouer: {but: 'Laisse-le tomber', quand: p => p.drapeau && p.sprite('Renard').y < -120}
        },
        {
            titre: 'Un sol solide',
            texte: 'Si le renard passe sous *-110*, on le remet à *-110* et on remet sa vitesse à zéro.',
            sprite: 'Renard',
            scripts: {renard: renard([auSol()])},
            pourquoi: 'Sans la vitesse à zéro, elle continuerait d\'augmenter en cachette pendant qu\'il est debout. Au premier trou, il partirait comme une fusée.'
        },
        {
            titre: 'Le saut',
            texte: 'Sauter, c\'est seulement se donner une vitesse *vers le haut*. La gravité s\'occupe du reste. Place ce « si » *à l\'intérieur* du « si » du sol.',
            sprite: 'Renard',
            scripts: {renard: renard([auSol(saut())])},
            pourquoi: 'La place du bloc compte. Dans le « si » du sol, on saute seulement quand on touche le sol. Ailleurs, on pourrait sauter dans les airs sans fin.'
        },
        {
            titre: 'Teste ton saut',
            texte: 'Drapeau vert, puis *flèche haut*. Garde aussi la touche enfoncée pour voir.',
            jouer: {but: 'Saute depuis le sol', quand: (p, m) => {
                const {y: haut} = p.sprite('Renard');
                if (p.drapeau && haut <= -109) m.sol = true;
                return m.sol && haut > -60;
            }}
        },
        {
            titre: 'Gauche et droite',
            texte: 'Ajoute les déplacements dans la boucle, *après* le « si » du sol, pour pouvoir bouger même dans les airs.',
            sprite: 'Renard',
            scripts: {renard: renard([auSol(saut())], si(appuie(1, 'droite'), orienter(90), ajouterX(5), costumeSuivant()), si(appuie(1, 'gauche'), orienter(-90), ajouterX(-5), costumeSuivant()))},
            astuce: 'Fais le script de droite, duplique-le, puis change la touche et les signes.'
        },
        {
            titre: 'Un ballon qui rebondit',
            texte: 'Clique sur *Ballon*. Même gravité, mais au sol il *rebondit* en gardant 80 % de sa vitesse.',
            sprite: 'Ballon',
            scripts: {ballon: [drapeau(), vitesse(-3, 0), toujours(gravite(1), bouger(), si(inf(y(), -120), mettreY(-120), rebondir('haut', 80)))]},
            pourquoi: 'Chaque rebond perd 20 % de la vitesse, comme un vrai ballon qui perd de l\'énergie. À 100 %, il rebondirait toujours.'
        },
        {
            titre: 'Tout ensemble',
            texte: 'Saute par-dessus le ballon, ou va le rejoindre.',
            jouer: {but: 'Déplace-toi et saute', quand: (p, m) => {
                if (!p.drapeau) return false;
                const r = p.sprite('Renard');
                m.x = m.x ?? r.x;
                m.saute = m.saute || r.y > -60 && m.sol;
                m.sol = m.sol || r.y <= -109;
                return m.saute && Math.abs(r.x - m.x) > 40;
            }}
        },
        {
            titre: 'À toi : sur la Lune',
            texte: 'Mets la gravité du renard à *0.3*. Il s\'envole beaucoup trop haut ! Trouve la vitesse de saut qui le ramène à la *même hauteur* qu\'avant, environ *110 pas*.',
            jouer: {but: 'Saute à 110 pas avec une gravité de 0.3', quand: (p, m) => {
                if (!p.drapeau) return false;
                const {y} = p.sprite('Renard'), sol = -110, ys = m.ys = m.ys || [];
                if (y > sol + 0.5) { if (m.pose) ys.push(y); return m.dit || false; }
                m.pose = true;
                if (ys.length > 6) {
                    // L'accélération : de combien la vitesse change à chaque image.
                    const n = ys.length, g = (ys[1] - ys[0] - ys[n - 1] + ys[n - 2]) / (n - 2), haut = Math.max(...ys) - sol;
                    m.dit = Math.abs(g - 0.3) > 0.05 ? `La gravité du saut est ${g.toFixed(1)}, pas 0.3.` : haut > 135 ? 'Trop haut ! Donne-lui moins de vitesse.' : haut < 90 ? 'Trop bas. Donne-lui plus de vitesse.' : true;
                }
                m.ys = [];
                return m.dit || false;
            }},
            atoi: {
                indices: [
                    'La vitesse de saut est le *15* dans ton « si » du sol. Essaie un nombre, regarde, corrige.',
                    'Avec une gravité plus faible, la vitesse baisse plus lentement, alors il monte plus longtemps. Il en faut donc moins au départ.',
                    'La hauteur vaut vitesse × vitesse ÷ (2 × gravité). Avant : 15 × 15 ÷ 2 = 112. Maintenant : quelle vitesse donne 112 quand on divise par 0.6 ?'
                ],
                solution: [{sprite: 'Renard', scripts: {renard: [drapeau(), vitesse(0, 0), toujours(gravite(0.3), bouger(), auSol(si(appuie(1, 'haut'), vitesse(0, 8), jouerSon('saut'))),
                    si(appuie(1, 'droite'), orienter(90), ajouterX(5), costumeSuivant()), si(appuie(1, 'gauche'), orienter(-90), ajouterX(-5), costumeSuivant()))]}}]
            }
        }
    ],
    defis: [
        'Fais un double saut : une variable compte les sauts et revient à 0 quand on touche le sol.',
        'Fais rebondir le ballon sur les murs de gauche et de droite aussi.'
    ]
};
