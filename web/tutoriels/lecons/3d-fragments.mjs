import {drapeau, fragments} from '../blocs.mjs';
import {regarde as vu} from '../regards.mjs';

const etape = (titre, texte, code, regle, plus) => ({titre, texte, sprite: 'Planète', scripts: {shader: [drapeau(), fragments(code)]}, code: regle, montrerCode: true, ...plus});
const regarde = (titre, texte, plus) => ({titre, texte, jouer: {pygame: true, but: 'Regarde ton shader', quand: vu()}, ...plus});

export default {
    etapes: [
        {
            titre: 'Un programme par point',
            texte: 'Un *shader de fragments* choisit la couleur de chaque point de l\'objet. La carte graphique l\'exécute pour des centaines de milliers de points *en même temps*. Il s\'écrit en *GLSL*, le langage des jeux dans le navigateur.',
            pourquoi: 'Un processeur a quelques cœurs très rapides. Une carte graphique en a des milliers, plus simples. Chaque point est calculé seul, sans voir ses voisins : c\'est ce qui permet d\'aller si vite.'
        },
        etape('Des couleurs en nombres', '*vec3* contient trois nombres : rouge, vert et bleu, de *0.0 à 1.0*. *uv* dit où est le point sur la surface, aussi de 0 à 1. Écris le code dans le bloc.',
            'couleur = vec3(uv.x, uv.y, 0.0);', /couleur\s*=\s*vec3\(\s*uv\.[xy]\s*,\s*uv\.[xy]\s*,\s*[\d.]+\s*\)\s*;/, {astuce: 'Chaque instruction finit par un *point-virgule*. En GLSL, écris 1.0 au lieu de 1 pour un nombre à virgule.'}),
        regarde('Lis la carte', 'Lance le jeu. Le *rouge* augmente avec uv.x, le *vert* avec uv.y. Afficher des nombres en couleurs est la façon de déboguer un shader.', {
            devine: {question: 'Quelle couleur aura le coin où uv.x et uv.y valent 1 ?', choix: ['Noir', 'Jaune', 'Blanc'], bon: 1,
                surprise: 'En lumière, le rouge et le vert font du jaune. Pour du blanc, il faudrait aussi le bleu à 1.0.'}
        }),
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
        regarde('Ta planète', 'Lance le jeu. Tout ce que tu vois vient de trois lignes de calcul, sans aucune image.'),
        {
            titre: 'À toi : les pôles',
            texte: 'Ajoute de la *neige aux deux pôles* de ta planète, sans changer le reste. Garde ton code et ajoute une ligne à la fin. *position* est mesurée depuis le centre, et la planète a un rayon de 1.5.',
            jouer: {pygame: true, but: 'De la neige aux deux pôles', quand: (p, m) => {
                if (!p.jeu.image) return 'Regarde bien…';
                // Dans la colonne du centre : du blanc en haut et en bas, pas au milieu.
                const pixel = l => [...p.jeu.image.slice((l * 48 + 24) * 4, (l * 48 + 24) * 4 + 3)], clair = c => Math.min(...c) > 55 && Math.max(...c) < 1.6 * Math.min(...c);
                const lignes = Array.from({length: 36}, (_, l) => pixel(l)), planete = lignes.map((c, l) => (Math.max(...c) > 45 ? l : -1)).filter(l => l >= 0);
                const [haut, bas] = [planete[0], planete[planete.length - 1]], h = bas - haut;
                const blancs = (de, a) => lignes.slice(Math.round(haut + de * h), Math.round(haut + a * h) + 1).filter(clair).length;
                m.vu = {haut: blancs(0, 0.2), milieu: blancs(0.35, 0.65), bas: blancs(0.8, 1)};
                if (m.vu.milieu > 2) return 'La neige couvre aussi l\'équateur.';
                // La caméra regarde d'un peu haut : une petite calotte au sud se voit à peine.
                const pareils = p.ecrits('marquis_3dShaderFragments').some(b => /abs\(\s*position\.y/.test(b.CODE));
                return m.vu.haut >= 2 && (m.vu.bas >= 1 || pareils) || (m.vu.haut >= 2 ? 'Le pôle Nord est blanc. Et le pôle Sud ?' : 'Je ne vois pas encore de neige au pôle Nord.');
            }},
            atoi: {
                indices: [
                    'Près des pôles, *position.y* est grande : proche de 1.5 en haut, de -1.5 en bas. *abs(…)* enlève le signe, donc un seul calcul suffit pour les deux.',
                    '*step(1.1, abs(position.y))* vaut 1 dans la neige et 0 ailleurs.',
                    '*mix(couleur, blanc, …)* garde la couleur d\'avant là où le dernier nombre vaut 0.'
                ],
                solution: [{sprite: 'Planète', montrerCode: true, scripts: {shader: [drapeau(), fragments('float n = nuage(position.xy * 2.0 + position.z);\ncouleur = mix(vec3(0.1, 0.35, 0.75), vec3(0.35, 0.65, 0.3), step(0.5, n));\nlumiere = vec3(0.3, 0.6, 1.0) * pow(bord, 3.0);\ncouleur = mix(couleur, vec3(1.0), step(1.1, abs(position.y)));')]}}]
            }
        }
    ],
    defis: [
        'Ajoute des nuages qui bougent : un deuxième nuage(…) avec temps dedans.',
        'Choisis « lave » dans le bloc « shader tout fait », puis essaie de refaire un effet semblable toi-même.'
    ]
};
