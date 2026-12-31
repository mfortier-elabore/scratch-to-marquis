import {drapeau, toujours, quandTouche, trois, bloc, forme, place, couleur, pivoter, glisser} from '../blocs.mjs';

const lancer = (N, COULEUR, T, V, S) => trois('Particules', {N, COULEUR, T, V, S});
const jet = (A, G, MELANGE) => trois('Jet', {X: 0, Y: 1, Z: 0, A, G, MELANGE});
const feu = (...reglage) => [drapeau(), forme('vide'), place(0, 0.2, 0), ...reglage, toujours(lancer(2, '#ff5a14', 0.5, 2.8, 0.9))];
const musique = [drapeau(), forme('cube', 0.6, 0.4, 0.3), couleur('#e5484d'), place(0, 0.6, 3.7)];

export default {
    etapes: [
        {
            titre: 'Des points qui vivent un instant',
            texte: 'Le feu, la fumée et la magie n\'ont pas de forme solide. On les fait avec des centaines de *particules* : des petites taches floues qui naissent, bougent et disparaissent. Lances-en 2 par image.',
            sprite: 'Feu',
            scripts: {feu: feu()},
            pourquoi: 'À 60 images par seconde, ça fait 120 naissances par seconde. Chacune vit 0.9 seconde au plus, donc il y en a une centaine à la fois. Ce calcul, naissances × durée, dit combien la carte graphique doit en dessiner.'
        },
        {
            titre: 'Une boule de lumière',
            texte: 'Lance le jeu. Sans réglage, les particules partent de *tous les côtés*.',
            jouer: {pygame: true, but: 'Regarde les particules', quand: p => p.pygame}
        },
        {
            titre: 'Une vraie flamme',
            texte: 'Règle le *jet* avant la boucle : vers le haut, un cône de *35* degrés, et une gravité de *1*, parce que l\'air chaud monte.',
            sprite: 'Feu',
            scripts: {feu: feu(jet(35, 1, 'additif'))},
            pourquoi: 'En mélange *additif*, les couleurs s\'ajoutent comme de la lumière. Là où beaucoup de particules se superposent, l\'orange devient presque blanc : le cœur du feu se fait tout seul.'
        },
        {
            titre: 'De la fumée',
            texte: 'Au-dessus du feu, une particule grise à la fois, lente et qui dure *3* secondes. La fumée cache ce qui est derrière : son mélange est *normal*.',
            sprite: 'Fumée',
            scripts: {fumee: [drapeau(), forme('vide'), place(0, 1.5, 0), jet(25, 0.3, 'normal'), toujours(lancer(1, '#6b7080', 0.7, 1.2, 3))]}
        },
        {
            titre: 'Des étincelles',
            texte: 'Avec *espace*, 80 étincelles d\'un seul coup. Une gravité *négative* les fait retomber.',
            sprite: 'Étincelles',
            scripts: {etincelles: [quandTouche('space'), forme('vide'), place(0, 0.4, 0), jet(70, -6, 'additif'), lancer(80, '#ffd36b', 0.1, 6, 1.5)]},
            pourquoi: 'La carte graphique calcule chaque place avec la formule de la chute libre : départ + vitesse × t + gravité × t² ÷ 2. Le jeu, lui, ne s\'en occupe plus après le départ.'
        },
        {
            titre: 'Autour du feu',
            texte: 'Lance le jeu et appuie sur *espace*.',
            jouer: {pygame: true, but: 'Fais jaillir des étincelles', quand: p => p.pygame}
        },
        {
            titre: 'Un son qui vient de quelque part',
            texte: 'La radio joue en boucle. Le bloc *mes sons viennent d\'ici* place son haut-parleur dans la scène. Au-delà de *12* mètres, on n\'entend plus rien.',
            sprite: 'Radio',
            scripts: {son: [...musique, trois('Son', {P: 12}), toujours(bloc('sound_playuntildone', {SOUND_MENU: 'musique'}))]},
            pourquoi: 'La caméra sert d\'oreilles. Le moteur calcule deux choses à chaque image : l\'*atténuation*, qui baisse le volume avec la distance, et le *panoramique*, qui partage le son entre la gauche et la droite.'
        },
        {
            titre: 'Elle tourne autour de toi',
            texte: 'Dans un deuxième script, la radio fait le tour de la *caméra*.',
            sprite: 'Radio',
            scripts: {tour: [drapeau(), pivoter('y', 90), toujours(glisser(0, 0, -0.06), pivoter('y', 1.5))]}
        },
        {
            titre: 'Ferme les yeux',
            texte: 'Mets des *écouteurs*, lance le jeu et écoute la radio passer derrière toi.',
            jouer: {pygame: true, but: 'Écoute la radio tourner', quand: p => p.pygame}
        }
    ],
    defis: [
        'Fais de la neige : un émetteur haut dans le ciel, une gravité de -1, un mélange normal et du blanc.',
        'Ajoute une traînée à la balle de la leçon « Donner vie à une balle » : quelques particules à chaque image, sans vitesse.',
        'Un ennemi qui grogne, avec une portée de 8 mètres : on l\'entend avant de le voir.'
    ]
};
