import {drapeau, toujours, forme, place, couleur, fragments, sommets, mettre, ajouter, trois, bloc, variable} from '../blocs.mjs';
import {hauteurAuCentre, objet, parcouru, regarde} from '../regards.mjs';

const mer = (...fin) => [drapeau(), forme('plan', 24, 1, 24), couleur('#2f86c9'), place(0, 0, 0), ...fin];
const vague = 'position.y += 0.4 * sin(position.x + temps * 2.0);';
const houle = 'position.y += 0.4 * sin(position.x + temps * 2.0) + 0.2 * cos(position.z * 1.5 + temps);';
const deVague = /position\.y\s*\+=[^;]*sin\([^;]*position\.x[^;]*temps[^;]*;/, deHoule = /position\.y\s*\+=(?=[^;]*position\.x)(?=[^;]*position\.z)(?=[^;]*temps)[^;]*;/;
const ecume = 'couleur = mix(vec3(0.05, 0.3, 0.55), vec3(0.8, 0.95, 1.0), position.y + 0.4);';

export default {
    etapes: [
        {
            titre: 'Des milliers de coins',
            texte: 'Tout objet 3D est fait de triangles, et chaque coin est un *sommet*. Le *shader de sommets* déplace ces coins juste avant de dessiner. Place d\'abord une mer toute plate.',
            sprite: 'Mer',
            scripts: {mer: mer()}
        },
        {
            titre: 'Une vague',
            texte: 'La hauteur suit un *sinus* de la position x. Ajouter *temps* fait avancer la vague.',
            sprite: 'Mer',
            scripts: {mer: mer(sommets(vague))},
            code: deVague,
            montrerCode: true,
            pourquoi: 'y = A × sin(k × x + v × temps). A est l\'amplitude, k serre les vagues et v les fait avancer. Un plan plat se découpe ici en 96 × 96 carreaux, sinon il n\'aurait que quatre coins à bouger.'
        },
        {
            titre: 'Hisse les voiles',
            texte: 'Lance le jeu et regarde la vague passer.',
            devine: {question: 'La formule est sin(x + temps). De quel côté ira la vague ?', choix: ['Vers la droite, x positif', 'Vers la gauche, x négatif'], bon: 1,
                surprise: 'Quand temps augmente, il faut un x plus petit pour garder la même somme. Avec x - temps, elle irait à droite.'},
            jouer: {pygame: true, but: 'Regarde la mer', quand: regarde(3)}
        },
        {
            titre: 'Une vraie houle',
            texte: 'Additionne une deuxième vague, plus petite, dans l\'autre direction : un *cosinus* de z.',
            sprite: 'Mer',
            scripts: {mer: mer(sommets(houle))},
            code: deHoule,
            montrerCode: true,
            pourquoi: 'Additionner des sinus simples pour faire une forme compliquée, c\'est l\'idée de Fourier. Les océans des films en additionnent des milliers.'
        },
        {
            titre: 'L\'écume',
            texte: 'Dans un deuxième script, un shader de *fragments* se sert de la hauteur : bleu foncé dans les creux, presque blanc sur les crêtes.',
            sprite: 'Mer',
            scripts: {ecume: [drapeau(), fragments(ecume)]},
            code: /couleur\s*=\s*mix\([^;]*position\.y[^;]*;/,
            montrerCode: true
        },
        {
            titre: 'Une bouée',
            texte: 'La bouée est à l\'origine : x et z valent 0. Elle doit suivre la *même formule* que la mer, mais calculée avec des blocs.',
            sprite: 'Bouée',
            scripts: {bouee: [drapeau(), forme('boule', 1, 1, 1), couleur('#ff5a3c'), toujours(ajouter('temps', trois('Duree', {})), place(0, HAUTEUR(0.4), 0))]},
            astuce: 'La formule : 0.4 × sin(114.6 × temps) + 0.2 × cos(57.3 × temps). Le bloc sin compte en *degrés* et le shader en *radians* : on multiplie par 57.3.',
            pourquoi: 'Le processeur ne sait pas que la carte graphique a bougé les sommets. La mer est encore plate pour la physique, et une bouée dynamique coulerait. Les vrais jeux refont le calcul des deux côtés, comme toi.'
        },
        {
            titre: 'Elle flotte',
            texte: 'Lance le jeu. La bouée monte et descend *avec* la mer.',
            jouer: {pygame: true, but: 'Regarde flotter la bouée', quand: (p, m) => parcouru(m, 'bouee', objet(p, 'Bouée').position) > 0.4 || 'Regarde la bouée…'}
        },
        {
            titre: 'À toi : la tempête',
            texte: 'La mer se déchaîne : ses vagues montent à *1 mètre ou plus*. La *bouée* doit encore suivre exactement la surface.',
            jouer: {pygame: true, but: 'Une grosse mer, et une bouée qui la suit', quand: (p, m) => {
                const code = p.ecrits('marquis_3dShaderSommets').map(b => b.CODE).find(c => typeof c === 'string' && /position\.y/.test(c)), mer = code && hauteurAuCentre(code);
                if (!mer) return 'Garde une formule de la forme position.y += …; dans la mer.';
                if (Math.max(...Array.from({length: 400}, (_, i) => mer(i / 20))) < 1) return 'La mer est encore trop calme.';
                const releves = m.releves = m.releves || [];
                releves.push([p.jeu.temps, objet(p, 'Bouée').position[1]]);
                if (p.jeu.temps < 4 || releves.length < 15) return 'Regarde la bouée…';
                // Les deux horloges n'ont pas démarré à la même image : on cherche le décalage.
                const recents = releves.slice(-30), ecart = d => Math.max(...recents.map(([t, y]) => Math.abs(mer(t + d) - y)));
                return Math.min(...Array.from({length: 61}, (_, i) => ecart((i - 30) / 60))) < 0.3 || 'La bouée ne suit pas la surface de la mer.';
            }},
            atoi: {
                indices: [
                    'L\'*amplitude* est le nombre qui multiplie le sinus. Dans la mer, c\'est le 0.4 du shader de sommets.',
                    'La mer et la bouée font le même calcul à deux endroits, l\'une sur la carte graphique, l\'autre avec des blocs. Si tu changes l\'un, change l\'autre.',
                    'Change *0.4* pour *1.2* dans les deux formules, et rien d\'autre.'
                ],
                solution: [
                    {sprite: 'Mer', montrerCode: true, scripts: {mer: mer(sommets('position.y += 1.2 * sin(position.x + temps * 2.0) + 0.2 * cos(position.z * 1.5 + temps);'))}},
                    {sprite: 'Bouée', scripts: {bouee: [drapeau(), forme('boule', 1, 1, 1), couleur('#ff5a3c'), toujours(ajouter('temps', trois('Duree', {})), place(0, HAUTEUR(1.2), 0))]}}
                ]
            }
        }
    ],
    defis: [
        'Fais une gelée : sur une boule, position += normale * 0.1 * sin(position.y * 8.0 + temps * 5.0);',
        'Fais un drapeau : un cube mince et une vague plus forte loin du mât. Multiplie par position.x.'
    ]
};

function HAUTEUR (amplitude) {
    const fois = (a, z) => bloc('operator_multiply', {NUM1: a, NUM2: z}), math = (OPERATOR, NUM) => bloc('operator_mathop', {OPERATOR, NUM});
    return bloc('operator_add', {NUM1: fois(amplitude, math('sin', fois(114.6, variable('temps')))), NUM2: fois(0.2, math('cos', fois(57.3, variable('temps'))))});
}
