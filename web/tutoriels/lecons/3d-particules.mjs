import {drapeau, toujours, quandTouche, trois, bloc, forme, place, couleur, pivoter, glisser, hasard} from '../blocs.mjs';
import {ecrit, objet, parcouru, regarde, rvb, touche} from '../regards.mjs';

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
            jouer: {pygame: true, but: 'Regarde les particules', quand: regarde()}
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
            devine: {question: 'Tu appuies 3 fois très vite. Combien d\'étincelles à la fois ?', choix: ['80', '240'], bon: 1,
                surprise: 'Chaque coup en lance 80 qui vivent 1.5 seconde. Les trois groupes se superposent.'},
            jouer: {pygame: true, but: 'Fais jaillir des étincelles', quand: p => touche(p, ' ') || 'Le feu brûle. Appuie sur espace.'}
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
            jouer: {pygame: true, but: 'Écoute la radio tourner', quand: (p, m) => parcouru(m, 'radio', objet(p, 'Radio').position) > 4 || 'Écoute de quel côté vient le son…'}
        },
        {
            titre: 'À toi : la neige',
            texte: 'Fais *neiger* sur ton feu de camp. Les flocons naissent *haut dans le ciel*, à 5 mètres ou plus, et *descendent* doucement. Tu peux partir d\'un émetteur qui existe déjà.',
            jouer: {pygame: true, but: 'Fais neiger', quand: p => {
                const de = (nom, s) => p.ecrits(`marquis_3d${nom}`).filter(b => b.sprite === s), blanc = c => { const v = rvb(c); return !v || Math.min(...v) > 190; };
                const neiges = [...new Set(p.ecrits('marquis_3dParticules').filter(b => blanc(b.COULEUR)).map(b => b.sprite))];
                if (!neiges.length) return 'Je ne vois pas de particules blanches.';
                if (!neiges.some(s => de('Position', s).some(b => ecrit(b.Y, y => y >= 5)))) return 'Les flocons partent de trop bas.';
                if (!neiges.some(s => de('Jet', s).some(b => ecrit(b.G, g => g < 0) || ecrit(b.Y, y => y < 0)))) return 'Les flocons doivent descendre.';
                if (!neiges.some(s => de('Jet', s).some(b => b.MELANGE === 'normal'))) return 'La neige ne fait pas de lumière : regarde son mélange.';
                return p.jeu.temps >= 3 || 'Regarde tomber la neige…';
            }},
            atoi: {
                indices: [
                    'La fumée est presque de la neige à l\'envers. *Duplique* le sprite Fumée et change ses réglages.',
                    'Place l\'émetteur à *y 6*, avec des particules blanches et petites, une gravité *négative* et assez de secondes pour atteindre le sol.',
                    'Toute la neige sort du même point ? Mets la position *dans la boucle*, avec un nombre aléatoire pour x et pour z.'
                ],
                solution: [{sprite: 'Fumée2', dupliquer: 'Fumée', scripts: {fumee: [drapeau(), forme('vide'), trois('Jet', {X: 0, Y: -1, Z: 0, A: 40, G: -0.3, MELANGE: 'normal'}),
                    toujours(place(hasard(-5, 5), 6, hasard(-5, 3)), lancer(2, '#ffffff', 0.12, 0.8, 5))]}}]
            }
        }
    ],
    defis: [
        'Ajoute une traînée à la balle de la leçon « Donner vie à une balle » : quelques particules à chaque image, sans vitesse.',
        'Un ennemi qui grogne, avec une portée de 8 mètres : on l\'entend avant de le voir.'
    ]
};
