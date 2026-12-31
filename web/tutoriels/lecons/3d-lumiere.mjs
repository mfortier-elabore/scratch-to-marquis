import {drapeau, toujours, trois, forme, place, couleur, pivoter, glisser} from '../blocs.mjs';

const ambiante = trois('Ambiante', {COULEUR: '#8ea2ff', I: 0.3});
const eteint = trois('Soleil', {COULEUR: '#ffffff', I: 0, X: 6, Y: 10, Z: 6});
const allume = trois('Soleil', {COULEUR: '#fff1d6', I: 2.5, X: 6, Y: 10, Z: 6});
const fond = trois('Fond', {COULEUR: '#141a2e'});
const lampe = (...fin) => [drapeau(), forme('boule', 0.4, 0.4, 0.4), place(0, 1, 2.2), trois('Emission', {COULEUR: '#ff9a3d', I: 1}), ...fin];

export default {
    etapes: [
        {
            titre: 'Presque dans le noir',
            texte: 'Une boule est déjà là. Règle d\'abord la lumière *ambiante*, égale partout, et éteins la lumière *directionnelle* en mettant son intensité à *0*.',
            sprite: 'Soleil',
            scripts: {soleil: [drapeau(), fond, ambiante, eteint]}
        },
        {
            titre: 'Une boule toute plate',
            texte: 'Lance le jeu. La boule ressemble à un simple *disque*.',
            jouer: {pygame: true, but: 'Regarde la boule sans soleil', quand: p => p.pygame},
            pourquoi: 'L\'œil devine le volume grâce aux différences de lumière. Une lumière pareille de tous les côtés n\'en crée presque aucune.'
        },
        {
            titre: 'Allume le soleil',
            texte: 'Mets l\'intensité de la lumière directionnelle à *2.5*. Ses rayons sont parallèles et viennent du point que tu donnes.',
            sprite: 'Soleil',
            scripts: {soleil: [drapeau(), fond, ambiante, allume]},
            pourquoi: 'Chaque point de la surface a une *normale*, une flèche perpendiculaire à la surface. Plus la normale pointe vers la lumière, plus le point est clair : intensité = cos(angle entre les deux). C\'est la loi de Lambert.'
        },
        {
            titre: 'Compare',
            texte: 'Relance. La boule a maintenant un côté clair, un côté sombre et une *ombre* au sol.',
            jouer: {pygame: true, but: 'Regarde la boule au soleil', quand: p => p.pygame}
        },
        {
            titre: 'Du métal poli',
            texte: 'Le *matériau* dit comment la surface renvoie la lumière. Mets la rugosité à *0.15* et le métal à *1*.',
            sprite: 'Boule',
            scripts: {matiere: [drapeau(), couleur('#ffd27a'), trois('Materiau', {R: 0.15, M: 1, O: 1})]},
            pourquoi: 'Ces deux nombres sont les mêmes dans Blender, Unity et Unreal. On appelle ça le PBR, un rendu basé sur la physique. Une surface rugueuse éparpille la lumière, une surface lisse la reflète comme un miroir.'
        },
        {
            titre: 'Une petite lampe',
            texte: 'L\'*émission* fait briller la lampe elle-même, mais n\'éclaire rien autour. Pour ça, il faut une lumière *ponctuelle*.',
            sprite: 'Lampe',
            scripts: {lampe: lampe(trois('Lampe', {COULEUR: '#ff9a3d', I: 25, P: 12}))},
            pourquoi: 'La lumière d\'une lampe s\'étale en s\'éloignant. À deux fois la distance, elle est quatre fois plus faible : intensité ÷ distance².'
        },
        {
            titre: 'Elle tourne autour',
            texte: 'Fais tourner la lampe autour de la boule : tourner et avancer un peu, à chaque image.',
            sprite: 'Lampe',
            scripts: {lampe: lampe(trois('Lampe', {COULEUR: '#ff9a3d', I: 25, P: 12}), pivoter('y', -90), toujours(glisser(0, 0, -0.08), pivoter('y', 2)))}
        },
        {
            titre: 'Suis les reflets',
            texte: 'Lance le jeu et regarde le reflet glisser sur le métal. Ouvre ensuite *Comprendre*, puis *Inspecteur*, clique sur la boule et change sa *rugosité* sans arrêter le jeu.',
            jouer: {pygame: true, but: 'Regarde la lampe tourner', quand: p => p.pygame}
        }
    ],
    defis: [
        'Fais un coucher de soleil : une lumière basse et orangée, un fond rose et un peu de brouillard.',
        'Fabrique cinq boules avec des rugosités de 0, 0.25, 0.5, 0.75 et 1. C\'est le tableau que les artistes gardent sous la main.',
        'Baisse l\'opacité à 0.3 : ta boule devient une bulle.'
    ]
};
