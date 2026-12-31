import {quandClic, quandTouche, quandRecoit, envoyer, repeter, costumeSuivant, attendre, effet, sansEffets, jouerSon, tournerDroite} from '../blocs.mjs';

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
        }
    ],
    defis: [
        'Essaie d\'autres effets : tourbillon, pixeliser, fantôme.',
        'Change l\'arrière-plan quand la danse commence. La scène aussi peut recevoir le message !',
        'Ajoute un troisième danseur dessiné par toi.'
    ]
};
