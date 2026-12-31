import {drapeau, toujours, forme, place, couleur, pivoter, enfantDe} from '../blocs.mjs';

const pivot = (...fin) => [drapeau(), forme('vide'), ...fin];
const terre = (...fin) => [drapeau(), forme('boule', 1, 1, 1), couleur('#3f8fe0'), enfantDe('Pivot de la Terre'), place(5, 0, 0), ...fin];

export default {
    etapes: [
        {
            titre: 'Parent et enfant',
            texte: 'Le Soleil est déjà là. On veut que la Terre tourne *autour de lui*, et la Lune *autour de la Terre*. Le truc des vrais moteurs 3D : *attacher* les objets entre eux.',
            pourquoi: 'Un enfant suit son parent partout. Ta main est l\'enfant de ton avant-bras, qui est l\'enfant de ton bras. Tous les personnages de jeux sont faits comme ça.'
        },
        {
            titre: 'Un pivot invisible',
            texte: 'Une géométrie *vide* ne se voit pas : c\'est seulement un point avec une orientation. Celui-ci reste à l\'origine et tourne sur lui-même.',
            sprite: 'Pivot de la Terre',
            scripts: {pivot: pivot(place(0, 0, 0), toujours(pivoter('y', 0.5)))}
        },
        {
            titre: 'La Terre s\'attache',
            texte: 'La Terre devient l\'*enfant* du pivot, puis se place à *5 mètres* de lui. Mets les blocs dans cet ordre.',
            sprite: 'Terre',
            scripts: {terre: terre()},
            pourquoi: 'Après « devenir l\'enfant de », la position se compte à partir du parent. 5, 0, 0 veut dire « 5 mètres à droite de mon pivot », même quand il a tourné.'
        },
        {
            titre: 'Une année',
            texte: 'Lance le jeu. La Terre n\'a *aucun* bloc de mouvement, et pourtant elle fait le tour du Soleil.',
            jouer: {pygame: true, but: 'Regarde la Terre tourner', quand: p => p.pygame},
            pourquoi: 'Le moteur multiplie la matrice du parent par celle de l\'enfant. Sans pivot, il faudrait calculer x = 5 × cos(angle) et z = -5 × sin(angle) à chaque image.'
        },
        {
            titre: 'Un pivot pour la Lune',
            texte: 'Ce deuxième pivot est l\'enfant du *premier*, au même endroit que la Terre. Il tourne plus vite.',
            sprite: 'Pivot de la Lune',
            scripts: {pivotLune: pivot(enfantDe('Pivot de la Terre'), place(5, 0, 0), toujours(pivoter('y', 3)))},
            pourquoi: 'Pourquoi pas l\'enfant de la Terre ? Parce que la Terre va bientôt tourner sur elle-même, et la Lune tournerait avec elle. Un pivot séparé garde les deux mouvements indépendants.'
        },
        {
            titre: 'La Lune',
            texte: 'Elle s\'attache au *Pivot de la Lune*, à *1.2 mètre*. Elle est donc la petite-fille du premier pivot.',
            sprite: 'Lune',
            scripts: {lune: [drapeau(), forme('boule', 0.35, 0.35, 0.35), couleur('#d9dde6'), enfantDe('Pivot de la Lune'), place(1.2, 0, 0)]}
        },
        {
            titre: 'Le jour et la nuit',
            texte: 'Fais tourner la Terre sur elle-même.',
            sprite: 'Terre',
            scripts: {terre: terre(toujours(pivoter('y', 4)))}
        },
        {
            titre: 'Ton système solaire',
            texte: 'Lance-le. Avec *Comprendre*, active la *caméra libre* et va voir la Terre de près : un côté est au jour, l\'autre dans la nuit.',
            jouer: {pygame: true, but: 'Regarde tout tourner', quand: p => p.pygame}
        }
    ],
    defis: [
        'Ajoute Mars : plus loin, plus petite, rouge et plus lente.',
        'La Terre est penchée de 23.5 degrés. Où faut-il mettre cette rotation pour qu\'elle reste penchée du même côté toute l\'année ?',
        'Construis un bras de robot : épaule, coude, main. Trois pivots, et tu peux attraper des choses.'
    ]
};
