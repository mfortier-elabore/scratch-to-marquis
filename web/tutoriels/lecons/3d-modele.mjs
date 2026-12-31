import {drapeau, toujours, sinon, si, appuie, trois, place, corps, pivoter} from '../blocs.mjs';
import {deuxAllures, essaye, objet, parcouru} from '../regards.mjs';

const jouerAnim = NOM => trois('Animation', {NOM, COMMENT: 'en boucle', F: 0.2}), avancer = V => trois('Avancer', {V});
const robot = (...fin) => [drapeau(), trois('Modele', {NOM: 'robot'}), place(0, 1, 0), ...fin];
const vue = trois('Suivre', {MODE: 'derrière', D: 6, H: 2.5});
const physique = [trois('Collisionneur', {FORME: 'capsule'}), corps('dynamique', 1, 'bloquée')];
const tourne = [si(appuie(1, 'gauche'), pivoter('y', 3)), si(appuie(1, 'droite'), pivoter('y', -3))];

export default {
    etapes: [
        {
            titre: 'Un fichier .glb',
            texte: 'Les personnages des jeux se fabriquent dans un logiciel de modélisation. Un fichier *.glb* contient tout : le *maillage*, les *matériaux* et les *animations*. Un robot est déjà importé dans ce projet.',
            pourquoi: 'Le .glb, ou glTF, est un format ouvert. Blender, Blockbench, Godot, Unreal et les navigateurs savent le lire.'
        },
        {
            titre: 'Le robot entre en scène',
            texte: 'Prends le modèle *robot* au lieu d\'une géométrie, et demande à la caméra de le suivre.',
            sprite: 'Robot',
            scripts: {robot: robot(vue)}
        },
        {
            titre: 'Il respire',
            texte: 'Le fichier contient une animation nommée *repos*. Joue-la en boucle.',
            sprite: 'Robot',
            scripts: {robot: robot(vue, jouerAnim('repos'))},
            pourquoi: 'Le nom doit être exactement celui donné dans le logiciel. Si tu te trompes, l\'erreur te montre la liste des animations du modèle.'
        },
        {
            titre: 'Rencontre le robot',
            texte: 'Lance le jeu. Avec la *caméra libre*, va le voir de face.',
            jouer: {pygame: true, but: 'Va voir le robot de face', quand: p => essaye(p, 'Caméra libre') || 'Le robot est là. Ouvre « Comprendre », puis « Caméra libre ».'}
        },
        {
            titre: 'Deux états',
            texte: 'Quand *haut* est enfoncé, il avance et joue *marche*. Sinon, il s\'arrête et joue *repos*. Ajoute-lui aussi un corps et un collisionneur en *capsule*.',
            sprite: 'Robot',
            scripts: {robot: robot(...physique, vue, toujours(sinon(appuie(1, 'haut'), [avancer(2.5), jouerAnim('marche')], [avancer(0), jouerAnim('repos')])))},
            pourquoi: 'C\'est une machine à états : un seul état à la fois, avec une condition pour passer à l\'autre. Le *fondu* de 0.2 seconde mélange les deux animations pour éviter un saut.'
        },
        {
            titre: 'Il tourne',
            texte: 'Ajoute la gauche et la droite dans la boucle.',
            sprite: 'Robot',
            scripts: {robot: robot(...physique, vue, toujours(sinon(appuie(1, 'haut'), [avancer(2.5), jouerAnim('marche')], [avancer(0), jouerAnim('repos')]), ...tourne))}
        },
        {
            titre: 'Promène ton robot',
            texte: 'Lance le jeu et fais-le marcher. Change ensuite la vitesse 2.5 pour 6, relance et regarde bien ses *pieds*.',
            devine: {question: 'À 6 m/s avec la même animation, que feront ses pieds ?', choix: ['Ils iront plus vite', 'Ils glisseront sur le sol'], bon: 1,
                surprise: 'L\'animation ne sait pas à quelle vitesse le corps avance. C\'est à toi de les accorder.'},
            jouer: {pygame: true, but: 'Fais marcher le robot', quand: (p, m) => parcouru(m, 'robot', objet(p, 'Robot').position) > 3 || 'Avance avec la flèche haut.'},
            pourquoi: 'La vitesse du corps doit aller avec la longueur des pas de l\'animation. Les animateurs appellent ce défaut le « foot sliding ».'
        },
        {
            titre: 'À ton tour de modéliser',
            texte: '*Blockbench* est gratuit et simple, parfait pour un style en blocs. *Blender* est gratuit et fait tout. Dans Blender : *Fichier, Exporter, glTF 2.0*, avec le format *.glb*. Ensuite, dans *Vraie 3D*, clique sur *Importer un modèle 3D (.glb)*.',
            astuce: 'Dans Blender, garde les pieds du personnage à l\'origine et applique l\'échelle avec Ctrl + A avant d\'exporter. S\'il marche à reculons, tourne-le de 180 degrés autour de l\'axe vertical.',
            pourquoi: 'Vérifie la *licence* des modèles trouvés en ligne. CC0 veut dire libre pour tout, CC-BY demande de nommer l\'auteur.'
        },
        {
            titre: 'À toi : il court',
            texte: 'Quand on garde le *bouton B* enfoncé avec la flèche haut, le robot *court* : au moins une fois et demie plus vite. Sans B, il marche comme avant.',
            jouer: {pygame: true, but: 'Marche, puis cours avec B', quand: (p, m) => {
                const [x, , z] = objet(p, 'Robot').vitesse;
                return deuxAllures(m, Math.hypot(x, z), 1.5, 0.5) || 'Avance avec la flèche haut.';
            }},
            atoi: {
                indices: [
                    'Au clavier, le bouton B est la touche *K*.',
                    'C\'est un *troisième état* : repos, marche, course. Le premier « si… sinon » choisit déjà entre deux. Où peux-tu en mettre un autre ?',
                    'Remplace *marcher vers l\'avant à 2.5* par un « si… sinon » : avec B, 5 m/s, sinon 2.5 m/s.'
                ],
                solution: [{sprite: 'Robot', scripts: {robot: robot(...physique, vue, toujours(sinon(appuie(1, 'haut'), [sinon(appuie(1, 'B'), [avancer(5)], [avancer(2.5)]), jouerAnim('marche')], [avancer(0), jouerAnim('repos')]), ...tourne))}}]
            }
        }
    ],
    defis: [
        'Modélise une petite maison dans Blockbench et pose-la près du robot.',
        'Ajoute des pièces à ramasser, comme dans la leçon « Ton personnage ».'
    ]
};
