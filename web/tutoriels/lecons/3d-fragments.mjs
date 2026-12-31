import {drapeau, fragments} from '../blocs.mjs';

const etape = (titre, texte, code, regle, plus) => ({titre, texte, sprite: 'Planète', scripts: {shader: [drapeau(), fragments(code)]}, code: regle, montrerCode: true, ...plus});
const regarde = (titre, texte, plus) => ({titre, texte, jouer: {pygame: true, but: 'Regarde ton shader', quand: p => p.pygame}, ...plus});

export default {
    etapes: [
        {
            titre: 'Un programme par point',
            texte: 'Un *shader de fragments* choisit la couleur de chaque point de l\'objet. La carte graphique l\'exécute pour des centaines de milliers de points *en même temps*. Il s\'écrit en *GLSL*, le langage des jeux dans le navigateur.',
            pourquoi: 'Un processeur a quelques cœurs très rapides. Une carte graphique en a des milliers, plus simples. Chaque point est calculé seul, sans voir ses voisins : c\'est ce qui permet d\'aller si vite.'
        },
        etape('Des couleurs en nombres', '*vec3* contient trois nombres : rouge, vert et bleu, de *0.0 à 1.0*. *uv* dit où est le point sur la surface, aussi de 0 à 1. Écris le code dans le bloc.',
            'couleur = vec3(uv.x, uv.y, 0.0);', /couleur\s*=\s*vec3\(\s*uv\.[xy]\s*,\s*uv\.[xy]\s*,\s*[\d.]+\s*\)\s*;/, {astuce: 'Chaque instruction finit par un *point-virgule*. En GLSL, écris 1.0 au lieu de 1 pour un nombre à virgule.'}),
        regarde('Lis la carte', 'Lance le jeu. Le *rouge* augmente avec uv.x, le *vert* avec uv.y. Afficher des nombres en couleurs est la façon de déboguer un shader.'),
        etape('Le temps', '*temps* compte les secondes. *sin* donne une vague entre -1 et 1, qu\'on ramène entre 0 et 1.',
            'couleur = vec3(uv.x, uv.y, 0.5 + 0.5 * sin(temps * 2.0));', /couleur\s*=[^;]*sin\(\s*[^;]*temps[^;]*;/),
        etape('Des rayures', '*fract* garde seulement la partie après la virgule, donc le motif se répète. *step* tranche : 0 ou 1. *mix* mélange deux couleurs.',
            'float raie = step(0.5, fract(uv.y * 8.0)); couleur = mix(vec3(0.1, 0.3, 0.8), vec3(1.0, 0.9, 0.7), raie);', /step\([^;]*fract\([^;]*;[\s\S]*couleur\s*=\s*mix\([^;]*;/,
            {pourquoi: 'Un « si » est possible aussi, mais step et mix sont la manière habituelle : la carte fait le même calcul pour tous les points.'}),
        regarde('Une planète rayée', 'Lance le jeu. Si ton code a une faute, un message te dit *quelle ligne* corriger.'),
        etape('Des continents', '*nuage* est un bruit doux, le même genre que dans Minecraft pour les montagnes. Au-dessus de *0.5* c\'est la terre, en dessous c\'est la mer.',
            'float n = nuage(position.xy * 2.0 + position.z); couleur = mix(vec3(0.1, 0.35, 0.75), vec3(0.35, 0.65, 0.3), step(0.5, n));', /nuage\([^;]*;[\s\S]*couleur\s*=\s*mix\([^;]*;/),
        etape('Une atmosphère', '*bord* vaut 0 au centre et 1 sur le contour. *lumiere* s\'ajoute par-dessus, même dans la nuit.',
            'float n = nuage(position.xy * 2.0 + position.z); couleur = mix(vec3(0.1, 0.35, 0.75), vec3(0.35, 0.65, 0.3), step(0.5, n)); lumiere = vec3(0.3, 0.6, 1.0) * pow(bord, 3.0);', /couleur\s*=[\s\S]*lumiere\s*=[^;]*pow\(\s*bord[^;]*;/,
            {pourquoi: 'C\'est l\'effet Fresnel : bord = 1 - cos(angle entre la normale et ton regard). Une vitre ou un lac reflètent plus quand on les regarde de côté.'}),
        regarde('Ta planète', 'Lance le jeu. Tout ce que tu vois vient de trois lignes de calcul, sans aucune image.')
    ],
    defis: [
        'Mets de la neige aux pôles : utilise abs(position.y).',
        'Ajoute des nuages qui bougent : un deuxième nuage(…) avec temps dedans.',
        'Choisis « lave » dans le bloc « shader tout fait », puis essaie de refaire un effet semblable toi-même.'
    ]
};
