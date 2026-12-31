import {drapeau, repeter, trois, forme, place, couleur, corps, cacher, montrer, cloner, quandClone, quandTouche, mettre, ajouter, variable, jouerSon} from '../blocs.mjs';

const caisse = [forme('cube', 1, 1, 1), couleur('#c98b4a')];
const boulet = (...fin) => [quandTouche('space'), forme('boule', 1, 1, 1), couleur('#4a4f5c'), corps('dynamique', 8), place(0, 2, 9), trois('Vitesse', {X: 0, Y: 0, Z: 0}), montrer(), ...fin];
const lancer = trois('Impulsion', {X: 0, Y: 32, Z: -120, REPERE: 'monde'});

export default {
    etapes: [
        {
            titre: 'Un sol qui résiste',
            texte: 'Un *corps rigide* obéit à la physique. *Statique* veut dire qu\'il ne bouge jamais, mais que les autres se cognent dessus.',
            sprite: 'Sol',
            scripts: {sol: [drapeau(), forme('plan', 40, 1, 40), couleur('#7a9b76'), place(0, 0, 0), corps('statique')]}
        },
        {
            titre: 'Une caisse qui tombe',
            texte: 'Celle-ci est *dynamique* : la gravité la tire, les chocs la poussent. Tu ne la déplaces plus toi-même, le moteur s\'en occupe.',
            sprite: 'Caisse',
            scripts: {caisse: [drapeau(), ...caisse, place(0, 4, 0), corps('dynamique', 1)]},
            pourquoi: 'À chaque pas de calcul, le moteur ajoute l\'accélération à la vitesse, puis la vitesse à la position. La gravité vaut -9.81 m/s² : après une seconde de chute, la caisse file à presque 10 m/s.'
        },
        {
            titre: 'Vois ce que voit le moteur',
            texte: 'Lance le jeu, clique sur *Comprendre*, puis montre les *collisionneurs* et les *vecteurs*.',
            jouer: {pygame: true, but: 'Fais tomber la caisse', quand: p => p.pygame},
            pourquoi: 'Le moteur ne regarde pas tous les triangles d\'un objet, ce serait trop lent. Il se sert d\'une forme simple, le collisionneur. Dans les jeux du commerce aussi, un personnage est souvent une capsule.'
        },
        {
            titre: 'Une tour',
            texte: 'Le sprite se cache et sert de *moule*. Il crée 8 clones, un mètre plus haut chaque fois. Le deuxième script montre chaque clone.',
            sprite: 'Caisse',
            scripts: {
                caisse: [drapeau(), cacher(), ...caisse, corps('dynamique', 1), mettre('étage', 0.5), repeter(8, place(0, variable('étage'), 0), cloner(), ajouter('étage', 1))],
                clone: [quandClone(), montrer()]
            },
            pourquoi: 'Un clone copie la forme, le matériau et le corps rigide. Un objet caché n\'a plus de collisions, donc le moule ne dérange pas la tour.'
        },
        {
            titre: 'Le boulet',
            texte: 'La touche *espace* prépare un boulet de *8 kg* devant la tour, puis le *montre*. On remet sa vitesse à zéro, sinon il garderait celle du dernier tir.',
            sprite: 'Boulet',
            scripts: {boulet: boulet()}
        },
        {
            titre: 'L\'impulsion',
            texte: 'Une *impulsion* est un coup d\'un instant. Envoie-le vers les z négatifs, un peu vers le haut.',
            sprite: 'Boulet',
            scripts: {boulet: boulet(lancer, jouerSon('pop'))},
            pourquoi: 'Changement de vitesse = impulsion ÷ masse. Ici, 120 ÷ 8 = 15 m/s vers la tour et 32 ÷ 8 = 4 m/s vers le haut. Une *force*, elle, pousse pendant toute une durée, comme un moteur de fusée.'
        },
        {
            titre: 'Démolition !',
            texte: 'Lance le jeu, attends que la tour soit montée, puis *espace*. Au *ralenti*, avec les *vecteurs*, on voit la vitesse passer du boulet aux caisses.',
            jouer: {pygame: true, but: 'Démolis la tour', quand: p => p.pygame}
        },
        {
            titre: 'Du rebond',
            texte: 'Le bloc *surface* règle deux choses : le *rebond* et la *friction*. Donne un rebond de *0.8* aux caisses.',
            sprite: 'Caisse',
            scripts: {caisse: [drapeau(), cacher(), ...caisse, corps('dynamique', 1), trois('Surface', {R: 0.8, F: 0.6}), mettre('étage', 0.5), repeter(8, place(0, variable('étage'), 0), cloner(), ajouter('étage', 1))]},
            pourquoi: 'Le rebond s\'appelle aussi la restitution : la part de vitesse gardée après un choc. La friction empêche de glisser : à 0, tout est sur la glace.'
        },
        {
            titre: 'Compare',
            texte: 'Relance et démolis encore. Change la *masse* du boulet, sans toucher à l\'impulsion, et devine ce qui va arriver.',
            jouer: {pygame: true, but: 'Démolis la tour qui rebondit', quand: p => p.pygame}
        }
    ],
    defis: [
        'Remplace la tour par un mur : deux boucles, une pour les rangées et une pour les colonnes.',
        'Va sur la Lune : mets la gravité à -1.62 dans le script du sol. Le même tir passe-t-il encore au bon endroit ?',
        'Calcule la hauteur du tir : y = 2 + 4 × t - 4.9 × t². Le boulet met 9 ÷ 15 seconde pour arriver. À quelle hauteur frappe-t-il ?',
        'Remplace l\'impulsion par « explosion de force ».'
    ]
};
