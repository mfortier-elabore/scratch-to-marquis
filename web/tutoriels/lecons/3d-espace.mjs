import {drapeau, toujours, trois, forme, place, couleur, camera, pivoter, glisser} from '../blocs.mjs';
import {essaye, objet, parcouru} from '../regards.mjs';

const cube = (...fin) => [drapeau(), forme('cube', 1, 1, 1), couleur('#ff8a3d'), place(0, 0.5, 0), ...fin];
const vue = [drapeau(), camera(4, 3, 6, 0, 0.5, 0)];

export default {
    etapes: [
        {
            titre: 'Trois axes',
            texte: 'En 2D, deux nombres suffisent pour dire où est un sprite. En 3D, il en faut trois : *x* vers la droite, *y* vers le haut, et *z* vers toi. Un pas vaut *1 mètre*. Le point 0, 0, 0 s\'appelle l\'*origine*.',
            pourquoi: 'Ce repère, avec y vers le haut, est aussi celui de Godot, de three.js et des fichiers .glb. Blender et Unreal mettent z vers le haut : quand un modèle arrive couché, c\'est souvent pour ça.'
        },
        {
            titre: 'Un sol',
            texte: 'Une *géométrie* est la forme d\'un objet, faite de triangles. Le *plan* est la plus simple : une feuille à plat. Les blocs sont dans *Vraie 3D*.',
            sprite: 'Sol',
            scripts: {sol: [drapeau(), forme('plan', 12, 1, 12), couleur('#6fbf73'), place(0, 0, 0)]},
            pourquoi: 'Dès qu\'un sprite reçoit un bloc d\'objet 3D, son costume disparaît du jeu : c\'est le maillage qu\'on voit. La couleur est à toi, choisis celle que tu veux.'
        },
        {
            titre: 'Un cube posé dessus',
            texte: 'Le cube mesure 1 mètre. Sa position est celle de son *centre*, donc il faut le monter de *0.5* pour que son dessous touche le sol.',
            sprite: 'Cube',
            scripts: {cube: cube()},
            astuce: 'Essaie y à 0 après la leçon : la moitié du cube passe sous le sol.'
        },
        {
            titre: 'Une caméra',
            texte: 'Ce que tu vois dépend de deux points : *où est* la caméra, et *ce qu\'elle vise*. Place-la à droite, en hauteur et en avant du cube.',
            sprite: 'Caméra',
            scripts: {camera: vue}
        },
        {
            titre: 'Regarde ta scène',
            texte: 'Clique sur le *drapeau vert*. Dans la fenêtre du jeu, clique sur *Comprendre* et montre les *axes* : rouge pour x, vert pour y, bleu pour z. Essaie aussi la *caméra libre*.',
            jouer: {pygame: true, but: 'Lance ta scène et montre les axes', quand: p => essaye(p, 'Axes') || 'La scène roule. Ouvre « Comprendre », puis « Axes ».'}
        },
        {
            titre: 'Une rotation',
            texte: 'Tourner se fait toujours *autour d\'un axe*. L\'axe *y* est vertical, donc le cube pivote comme une toupie.',
            sprite: 'Cube',
            scripts: {cube: cube(toujours(pivoter('y', 2)))},
            pourquoi: 'La boucle passe une fois par image, 60 fois par seconde. 2 degrés par image font 120 degrés par seconde : un tour complet en 3 secondes.'
        },
        {
            titre: 'Local ou monde ?',
            texte: 'Ajoute un déplacement de *-0.05* en z, dans le repère *local*. L\'avant d\'un objet est du côté des z négatifs.',
            sprite: 'Cube',
            scripts: {cube: cube(toujours(pivoter('y', 2), glisser(0, 0, -0.05)))}
        },
        {
            titre: 'Vérifie ta prédiction',
            texte: 'Lance le jeu. Remplace ensuite *local* par *monde* dans le déplacement et relance pour comparer.',
            devine: {question: 'Il tourne et il avance, en local. Où ira le cube ?', choix: ['Tout droit', 'En cercle', 'Nulle part'], bon: 1,
                surprise: 'Le repère local tourne avec lui : « devant » change à chaque image.'},
            jouer: {pygame: true, but: 'Lance la scène', quand: (p, m) => parcouru(m, 'cube', objet(p, 'Cube').position) > 1.5 || 'Suis le cube des yeux…'},
            pourquoi: 'Le repère local tourne avec l\'objet : « devant » change à chaque image, donc le cube fait un cercle. Le repère du monde ne bouge jamais : le cube file tout droit, même en tournant. Une auto conduit en local, un ascenseur bouge dans le monde.'
        },
        {
            titre: 'L\'angle de vue',
            texte: 'Le *champ de vision* est l\'angle que la caméra voit. Il vaut 60 au départ. À *40* degrés, c\'est un zoom.',
            sprite: 'Caméra',
            scripts: {camera: [...vue, trois('Champ', {D: 40})]},
            pourquoi: 'Un petit angle aplatit la scène, comme un téléobjectif. Un grand angle, 90 degrés et plus, étire les bords et donne une impression de vitesse. Les jeux de course l\'agrandissent quand on accélère.'
        },
        {
            titre: 'À toi : en orbite',
            texte: 'Fais tourner le cube *autour de l\'origine*, à *3 mètres* de distance. Il doit faire tout le tour. Il y a au moins trois façons d\'y arriver, et aucune n\'est montrée ici.',
            jouer: {pygame: true, but: 'Un cercle de 3 mètres autour de l\'origine', quand: (p, m) => {
                const [x, , z] = objet(p, 'Cube').position, rayon = Math.hypot(x, z);
                if (Math.abs(rayon - 3) > 0.35) {
                    m.tour = null;
                    return p.jeu.temps > 1 ? `Il est à ${rayon.toFixed(0)} m de l\'origine. Il doit rester à 3 m.` : 'Suis le cube des yeux…';
                }
                m.tour = (m.tour || new Set()).add(Math.floor((Math.atan2(z, x) + Math.PI) / Math.PI * 6));
                return m.tour.size >= 11 || 'Bonne distance ! Il doit faire tout le tour.';
            }},
            atoi: {
                indices: [
                    'Ton cube fait déjà un cercle, mais petit, et pas autour de l\'origine. Commence par le placer à *3 mètres* d\'elle, sur l\'axe x.',
                    'À chaque image, il tourne de 2 degrés : un tour prend 180 images. Le tour d\'un cercle mesure 2 × 3.14 × 3 = 18.85 m. De combien doit-il avancer par image ?',
                    'Autre chemin, avec la trigonométrie : une variable *angle* qui augmente, x = 3 × cos(angle) et z = 3 × sin(angle).'
                ],
                solution: [{sprite: 'Cube', scripts: {cube: [drapeau(), forme('cube', 1, 1, 1), couleur('#ff8a3d'), place(3, 0.5, 0), toujours(pivoter('y', 2), glisser(0, 0, -0.105))]}}]
            }
        }
    ],
    defis: [
        'Place la caméra juste au-dessus du cube, à y 10. Ton jeu 3D devient un jeu vu d\'en haut.',
        'Construis une table avec un sprite et quatre clones pour les pattes. Fais d\'abord un croquis avec les trois nombres de chaque pièce.'
    ]
};
