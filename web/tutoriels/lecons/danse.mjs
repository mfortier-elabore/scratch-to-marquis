import {quandClic, quandTouche, quandRecoit, envoyer, repeter, costumeSuivant, attendre, effet, sansEffets, jouerSon, tournerDroite, ajouterY} from '../blocs.mjs';

const pas = (...plus) => repeter(16, costumeSuivant(), ...plus, attendre(0.2));

export default {
    etapes: [
        {
            titre: 'Un pas de danse',
            texte: 'Le robot a quatre costumes. Quand tu appuies sur *espace*, il passe au suivant.',
            sprite: 'Robot',
            scripts: {danse: [quandTouche('space'), costumeSuivant()]}
        },
        {
            titre: 'Encore, encore !',
            texte: 'Appuyer 16 fois, c\'est long. Mets ton bloc dans *répéter* et écris *16*. Ajoute *attendre 0.2* pour qu\'on ait le temps de voir.',
            sprite: 'Robot',
            scripts: {danse: [quandTouche('space'), pas()]},
            pourquoi: 'Une boucle refait les mêmes blocs plusieurs fois. Tu écris une seule fois, l\'ordinateur travaille 16 fois.'
        },
        {
            titre: 'Regarde-le danser',
            texte: 'Clique sur la scène et appuie sur *espace*.',
            devine: {question: 'Il fait 16 pas et attend 0.2 seconde chaque fois. Combien de temps va-t-il danser ?', choix: ['Environ 1 seconde', 'Environ 3 secondes', '16 secondes'], bon: 1,
                surprise: '16 fois 0.2 font 3.2 secondes.'},
            jouer: {sansDrapeau: true, but: 'Fais danser le robot', quand: (p, m) => {
                const {costume} = p.sprite('Robot');
                m.vus = (m.vus || new Set()).add(costume);
                return m.vus.size >= 3;
            }}
        },
        {
            titre: 'Le bouton envoie un message',
            texte: 'Clique sur le sprite *Bouton*. Quand on clique dessus, il envoie le message *danse* à tout le monde et joue la musique.',
            sprite: 'Bouton',
            scripts: {bouton: [quandClic(), envoyer('danse'), jouerSon('musique')]},
            pourquoi: 'Un message, c\'est comme crier « on danse ! » dans la pièce. Tous les sprites qui écoutent l\'entendent.'
        },
        {
            titre: 'Le robot écoute',
            texte: 'Reviens au *Robot*. Remplace le bloc jaune du haut par *quand je reçois danse*.',
            sprite: 'Robot',
            scripts: {danse: [quandRecoit('danse'), pas()]},
            astuce: 'Attrape le bloc « répéter » et tire vers le bas pour le décoller, puis accroche-le sous le nouveau bloc jaune.'
        },
        {
            titre: 'Mini danse aussi',
            texte: 'Clique sur *Mini*. Il écoute le même message, mais il danse à sa façon : il tourne ! 24 fois 15 degrés, ça fait un tour complet.',
            sprite: 'Mini',
            scripts: {mini: [quandRecoit('danse'), repeter(24, tournerDroite(15), attendre(0.1))]},
            pourquoi: 'Un tour complet fait 360 degrés, et 24 fois 15 font justement 360.'
        },
        {
            titre: 'Des couleurs !',
            texte: 'Ajoute *ajouter 25 à l\'effet couleur* dans la boucle du robot. À la fin, *annuler les effets graphiques* lui rend sa vraie couleur.',
            sprite: 'Robot',
            scripts: {danse: [quandRecoit('danse'), pas(effet('COLOR', 25)), sansEffets()]}
        },
        {
            titre: 'Que la fête commence !',
            texte: 'Clique sur le *bouton rose* de la scène.',
            jouer: {sansDrapeau: true, but: 'Fais danser les deux robots', quand: (p, m) => {
                const robot = p.sprite('Robot').costume, mini = p.sprite('Mini').direction;
                m.robot = m.robot ?? robot;
                m.mini = m.mini ?? mini;
                m.r = m.r || robot !== m.robot;
                m.m = m.m || mini !== m.mini;
                return m.r && m.m;
            }}
        },
        {
            titre: 'À toi : Mini saute',
            texte: 'Pendant la danse, *Mini* fait aussi *3 petits sauts* ou plus. Invente ton script, puis clique sur le bouton rose.',
            jouer: {sansDrapeau: true, but: 'Mini saute 3 fois pendant la danse', quand: (p, m) => {
                const {y} = p.sprite('Mini'), {costume} = p.sprite('Robot');
                m.sol = m.sol ?? y;
                m.costume = m.costume ?? costume;
                m.danse = m.danse || costume !== m.costume;
                if (!m.haut && y > m.sol + 5) m.haut = true;
                if (m.haut && y <= m.sol + 1) { m.haut = false; m.sauts = (m.sauts || 0) + 1; }
                if (m.sauts >= 3 && !m.danse) return 'Il saute, mais la danse n\'est pas commencée. Quel message doit-il écouter ?';
                return m.sauts >= 3 || (m.sauts ? 'Ça saute ! Il en faut 3 de suite.' : false);
            }},
            atoi: {
                indices: [
                    'Un sprite peut avoir deux scripts qui commencent par le même message. Un pour tourner, un pour sauter !',
                    'Un saut, c\'est ajouter un nombre à y, attendre un peu, puis enlever le même nombre.',
                    'Tu ne veux pas le refaire 3 fois à la main : mets ton saut dans *répéter*. N\'oublie pas une petite attente en bas aussi.'
                ],
                solution: [{sprite: 'Mini', scripts: {sauts: [quandRecoit('danse'), repeter(4, ajouterY(30), attendre(0.2), ajouterY(-30), attendre(0.2))]}}]
            }
        }
    ],
    defis: [
        'Essaie d\'autres effets : tourbillon, pixeliser, fantôme.',
        'Change l\'arrière-plan quand la danse commence. La scène aussi peut recevoir le message !',
        'Ajoute un troisième danseur dessiné par toi.'
    ]
};
