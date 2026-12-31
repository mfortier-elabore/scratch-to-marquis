import {drapeau, toujours, repeter, ajouterX, definir, appeler, cloner, attendre, quandClone, allerA, montrer, cacher, orienterVers, jusqua, touche, avancer, si, ajouter, supprimerClone, mettre, attendreQue, inf, variable, jouerSon, stopTout, costume, direPendant, effet} from '../blocs.mjs';

export default {
    etapes: [
        {
            titre: 'Regarde d\'abord',
            texte: 'Clique sur le drapeau vert. Le chevalier suit ta souris et tire tout seul : ses scripts sont déjà faits. Mais le dragon dort… À toi de lui donner vie !',
            jouer: {but: 'Lance le jeu', quand: (p, m) => p.drapeau && Date.now() - (m.debut = m.debut || Date.now()) > 1500}
        },
        {
            titre: 'Fabrique ton propre bloc',
            texte: 'Dans *Mes Blocs*, clique sur *Créer un bloc* et appelle-le *voler*. Sous le bloc « définir », décris ce que veut dire voler : aller à droite, puis revenir.',
            sprite: 'Dragon',
            scripts: {voler: [definir('voler'), repeter(30, ajouterX(5)), repeter(60, ajouterX(-5)), repeter(30, ajouterX(5))]},
            pourquoi: 'Un bloc à toi donne un nom à plusieurs blocs. On lit « voler » au lieu de douze blocs, et on peut s\'en servir partout. En Python, on appelle ça une fonction.'
        },
        {
            titre: 'Le dragon vole',
            texte: 'Utilise ton nouveau bloc dans une boucle.',
            sprite: 'Dragon',
            scripts: {combat: [drapeau(), toujours(appeler('voler'))]}
        },
        {
            titre: 'Cracher du feu',
            texte: 'Crée un deuxième bloc, *cracher*. Il ouvre la gueule, lance 5 boules de feu, puis la referme. Pour lancer le *Feu*, choisis « Feu » dans « créer un clone de ».',
            sprite: 'Dragon',
            scripts: {cracher: [definir('cracher'), costume('fâché'), repeter(5, ['control_create_clone_of', {CLONE_OPTION: 'Feu'}], attendre(0.2)), costume('calme')]}
        },
        {
            titre: 'La boule de feu',
            texte: 'Clique sur le sprite *Feu*. Chaque clone part du dragon, vise le chevalier et avance jusqu\'au bord.',
            sprite: 'Feu',
            scripts: {feu: [quandClone(), allerA('Dragon'), montrer(), orienterVers('Chevalier'),
                jusqua(touche('_edge_'), avancer(7), si(touche('Chevalier'), ajouter('vies', -1), supprimerClone())), supprimerClone()]},
            pourquoi: 'Le feu vise une seule fois, au départ. Si « s\'orienter vers » était dans la boucle, il te suivrait et serait presque impossible à éviter.'
        },
        {
            titre: 'Deux tactiques',
            texte: 'Retourne au *Dragon*. Après chaque vol, s\'il lui reste *moins de 8 vies*, il crache aussi du feu.',
            sprite: 'Dragon',
            scripts: {combat: [drapeau(), toujours(appeler('voler'), si(inf(variable('vies du dragon'), 8), appeler('cracher')))]},
            pourquoi: 'C\'est ce qu\'on appelle les phases d\'un « boss ». Le jeu devient plus dur au moment où tu penses gagner.'
        },
        {
            titre: 'Gagner ou perdre',
            texte: 'Un script sur le dragon prépare la partie et surveille la victoire.',
            sprite: 'Dragon',
            scripts: {victoire: [drapeau(), montrer(), mettre('vies du dragon', 20), mettre('vies', 5), attendreQue(inf(variable('vies du dragon'), 1)),
                jouerSon('bravo'), direPendant('Tu m\'as eu…', 2), cacher(), stopTout()]}
        },
        {
            titre: 'Le chevalier peut perdre',
            texte: 'Clique sur *Chevalier* et ajoute un deuxième script pour la défaite.',
            sprite: 'Chevalier',
            scripts: {defaite: [drapeau(), attendre(1), attendreQue(inf(variable('vies'), 1)), jouerSon('aïe'), direPendant('Oh non !', 2), stopTout()]},
            pourquoi: 'Pourquoi attendre 1 seconde ? Au départ, « vies » contient encore le 0 de la partie d\'avant. On laisse au dragon le temps de la remettre à 5.'
        },
        {
            titre: 'Bats le dragon !',
            texte: 'Bouge avec la souris. Évite le feu !',
            devine: {question: 'Une boule de feu part vers toi et tu te déplaces. Que fait-elle ?', choix: ['Elle te suit', 'Elle va où tu étais'], bon: 1,
                surprise: 'Elle vise une seule fois, au départ. Bouger au bon moment, c\'est toute la tactique.'},
            jouer: {but: 'Enlève 15 vies au dragon', quand: (p, m) => {
                const vies = Number(p.variable('vies du dragon'));
                if (p.drapeau && vies >= 15) m.debut = true;
                return m.debut && vies <= 5;
            }}
        },
        {
            titre: 'À toi : le dragon enragé',
            texte: 'Quand il lui reste *moins de 5 vies*, le dragon se fâche pour de vrai et *change de couleur*. Pas avant, sinon ce n\'est plus une surprise !',
            jouer: {but: 'Rends le dragon enragé sous 5 vies', quand: (p, m) => {
                if (!p.drapeau) return false;
                const vies = Number(p.variable('vies du dragon')), {couleur} = p.sprite('Dragon');
                if (vies >= 5 && !couleur) m.calme = true;
                if (vies >= 5 && couleur) return 'Il change de couleur trop tôt.';
                return Boolean(m.calme && vies > 0 && couleur);
            }},
            atoi: {
                indices: [
                    'Un nouveau script sur le *Dragon*, comme celui qui surveille la victoire : drapeau vert, puis *attendre jusqu\'à ce que*.',
                    'La couleur se change avec *ajouter à l\'effet couleur*, dans Apparence.',
                    'S\'il change tout de suite, il a vu les vies de la partie d\'avant. Tu as déjà réglé ce problème pour le chevalier.'
                ],
                solution: [{sprite: 'Dragon', scripts: {rage: [drapeau(), attendre(1), attendreQue(inf(variable('vies du dragon'), 5)), effet('COLOR', 100)]}}]
            }
        }
    ],
    defis: [
        'Ajoute une troisième phase : quand il est enragé, le dragon crache deux fois de suite.',
        'Donne une entrée à ton bloc : « voler de (distance) ». Le dragon peut alors faire de petits et de grands vols.',
        'Affiche les vies avec une barre qui rétrécit au lieu d\'un nombre.'
    ]
};
