import {drapeau, toujours, allerA, montrer, cacher, attendre, quandClic, ajouter, mettre, jouerSon, direPendant, stopTout, hasard, costumeSuivant, bloc} from '../blocs.mjs';

export default {
    etapes: [
        {
            titre: 'Il se sauve partout',
            texte: 'Le fantôme change de place toutes les secondes, sans jamais s\'arrêter.',
            sprite: 'Fantôme',
            scripts: {fantome: [drapeau(), toujours(allerA('_random_'), attendre(1))]},
            pourquoi: 'Sans « attendre », il changerait de place si vite que tu ne pourrais jamais l\'attraper.'
        },
        {
            titre: 'Coucou, caché !',
            texte: 'Ajoute *montrer* et *cacher*. Le fantôme se montre une seconde, puis disparaît une seconde. Regarde bien l\'ordre des blocs.',
            sprite: 'Fantôme',
            scripts: {fantome: [drapeau(), toujours(allerA('_random_'), montrer(), attendre(1), cacher(), attendre(1))]}
        },
        {
            titre: 'Regarde-le faire',
            texte: 'Clique sur le *drapeau vert* et regarde ton fantôme pendant quelques secondes.',
            devine: {question: 'Combien de temps dure un tour complet de la boucle ?', choix: ['1 seconde', '2 secondes'], bon: 1,
                surprise: 'Une seconde visible et une seconde caché : 1 + 1 = 2.'},
            jouer: {but: 'Vois-le disparaître', quand: (p, m) => {
                if (!p.drapeau) return false;
                m[p.sprite('Fantôme').visible ? 'vu' : 'cache'] = true;
                return m.vu && m.cache;
            }}
        },
        {
            titre: 'Attrape-le',
            texte: 'Fais un deuxième script. Quand tu cliques sur le fantôme, tu gagnes *1 point*, il fait « hou » et il se cache.',
            sprite: 'Fantôme',
            scripts: {clic: [quandClic(), ajouter('points', 1), jouerSon('hou'), cacher()]},
            pourquoi: 'Un sprite caché ne peut pas être cliqué. On ne peut donc pas tricher en cliquant deux fois !'
        },
        {
            titre: 'Points à zéro',
            texte: 'Une nouvelle partie commence toujours à *0* point. Ajoute ce bloc juste sous le drapeau vert.',
            sprite: 'Fantôme',
            scripts: {fantome: [drapeau(), mettre('points', 0), toujours(allerA('_random_'), montrer(), attendre(1), cacher(), attendre(1))]}
        },
        {
            titre: 'La lune arrête le jeu',
            texte: 'Clique sur le sprite *Lune*. C\'est elle qui surveille le temps : après 20 secondes, elle dit que c\'est fini et arrête tout.',
            sprite: 'Lune',
            scripts: {fin: [drapeau(), attendre(20), direPendant('Fini !', 2), stopTout()]},
            pourquoi: 'Chaque sprite a ses propres scripts, et ils marchent tous en même temps.'
        },
        {
            titre: 'Joue !',
            texte: 'Combien de fois peux-tu l\'attraper en 20 secondes ?',
            jouer: {but: 'Attrape-le 3 fois', quand: p => p.drapeau && p.variable('points') >= 3}
        },
        {
            titre: 'Plus coquin encore',
            texte: 'Remplace le premier *1* par un *nombre aléatoire* : on ne saura jamais combien de temps il reste. Ajoute aussi *costume suivant* pour changer sa grimace.',
            sprite: 'Fantôme',
            scripts: {fantome: [drapeau(), mettre('points', 0), toujours(allerA('_random_'), costumeSuivant(), montrer(), attendre(hasard(0.5, 2)), cacher(), attendre(1))]},
            astuce: 'Avec 0.5 et 2, l\'ordinateur choisit aussi des nombres à virgule. Écris un point à la place de la virgule.'
        },
        {
            titre: 'À toi : il rapetisse',
            texte: 'Chaque fois que tu l\'attrapes, le fantôme devient *un peu plus petit*. Au début d\'une partie, il reprend sa taille normale.',
            jouer: {but: 'Attrape-le 3 fois, de plus en plus petit', quand: (p, m) => {
                if (!p.drapeau) return false;
                const {taille} = p.sprite('Fantôme'), points = Number(p.variable('points'));
                if (taille < m.taille) m.fois = (m.fois || 0) + 1;
                m.taille = taille;
                if (m.fois > points + 1) return 'Il rapetisse sans être attrapé. Seulement quand on clique dessus !';
                if (points >= 1 && !m.fois) return 'Tu l\'as attrapé, mais sa taille n\'a pas changé.';
                return points >= 3 && m.fois >= 3;
            }},
            atoi: {
                indices: [
                    'Cherche un bloc qui parle de *taille* dans la catégorie Apparence. Il y en a deux.',
                    '*Ajouter à la taille*, avec un moins, le rend plus petit. Quel script roule quand on clique sur lui ?',
                    'Pour lui redonner sa taille, place *mettre la taille à 100* sous le drapeau vert.'
                ],
                solution: [{sprite: 'Fantôme', scripts: {
                    clic: [quandClic(), ajouter('points', 1), jouerSon('hou'), cacher(), bloc('looks_changesizeby', {CHANGE: -15})],
                    fantome: [drapeau(), bloc('looks_setsizeto', {SIZE: 100}), mettre('points', 0), toujours(allerA('_random_'), costumeSuivant(), montrer(), attendre(hasard(0.5, 2)), cacher(), attendre(1))]
                }}]
            }
        }
    ],
    defis: [
        'Duplique le fantôme pour en avoir deux.',
        'Enlève 1 point quand on clique sur la lune par erreur.'
    ]
};
