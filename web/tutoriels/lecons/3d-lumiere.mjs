import {drapeau, toujours, trois, forme, place, couleur, pivoter, glisser} from '../blocs.mjs';
import {essaye, regarde, ecrit, rvb} from '../regards.mjs';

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
            jouer: {pygame: true, but: 'Regarde la boule sans soleil', quand: regarde()},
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
            jouer: {pygame: true, but: 'Regarde la boule au soleil', quand: regarde()}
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
            devine: {question: 'Si tu montes la rugosité jusqu\'à 1, que devient le reflet ?', choix: ['Plus petit et net', 'Large et flou'], bon: 1,
                surprise: 'Une surface rugueuse éparpille la lumière dans toutes les directions.'},
            jouer: {pygame: true, but: 'Change la rugosité de la boule pendant le jeu', quand: p => essaye(p, 'réglage rugosité') ||
                (essaye(p, 'Inspecteur') ? 'Clique sur la boule, puis change sa rugosité.' : 'Le jeu roule. Ouvre « Comprendre », puis « Inspecteur ».')}
        },
        {
            titre: 'À toi : un coucher de soleil',
            texte: 'Change l\'ambiance de ta scène : un soleil *bas* et *orangé*, un *fond* chaud et un peu de *brouillard*. Les blocs sont dans « La scène et les lumières ».',
            jouer: {pygame: true, but: 'Éclaire ta scène comme au coucher du soleil', quand: p => {
                const chaud = c => { const v = rvb(c); return !v || v[0] > v[2] + 40; };
                const soleils = p.ecrits('marquis_3dSoleil').filter(s => ecrit(s.I, i => i > 0));
                if (!soleils.some(s => chaud(s.COULEUR))) return 'La lumière directionnelle n\'est pas encore orangée.';
                if (!soleils.some(s => ecrit(s.Y, y => y > 0 && y <= 0.6 * Math.hypot(Number(s.X), Number(s.Z))))) return 'Le soleil est encore trop haut dans le ciel.';
                if (!p.ecrits('marquis_3dFond').some(f => chaud(f.COULEUR))) return 'Le fond a encore les couleurs de la nuit.';
                if (!p.ecrits('marquis_3dBrouillard').length) return 'Il manque un peu de brouillard.';
                return p.jeu.temps >= 2 || 'Regarde bien…';
            }},
            atoi: {
                indices: [
                    'Tout se passe dans le script du sprite *Soleil*. Commence par changer les deux couleurs.',
                    'La lumière vient du point x, y, z. Le soir, le soleil est loin sur le côté et près de l\'horizon : un grand x, un *petit y*.',
                    'Le brouillard a besoin de deux distances : où il commence, et où il cache tout. Donne-lui la *même couleur que le fond*, sinon on voit la coupure.'
                ],
                solution: [{sprite: 'Soleil', scripts: {soleil: [drapeau(), trois('Fond', {COULEUR: '#f2a07b'}), trois('Ambiante', {COULEUR: '#8ea2ff', I: 0.4}), trois('Soleil', {COULEUR: '#ff8a4a', I: 2.5, X: 10, Y: 2.5, Z: 4}), trois('Brouillard', {COULEUR: '#f2a07b', D: 8, F: 40})]}}]
            }
        }
    ],
    defis: [
        'Fabrique cinq boules avec des rugosités de 0, 0.25, 0.5, 0.75 et 1. C\'est le tableau que les artistes gardent sous la main.',
        'Baisse l\'opacité à 0.3 : ta boule devient une bulle.'
    ]
};
