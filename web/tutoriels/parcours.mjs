// Les parcours et leurs leçons. Pour ajouter une leçon : une ligne ici, un
// fichier dans lecons/, un départ dans departs/ et une vignette dans images/.
// Voir LISEZMOI.md.
export const parcours = [
    {
        id: 'debut',
        titre: 'Premiers jeux',
        pour: 'Pour débuter, vers 8 à 10 ans',
        lecons: [
            {id: 'chat', titre: 'Le chat se promène', texte: 'Fais marcher et miauler un chat avec le clavier.', minutes: 10},
            {id: 'pommes', titre: 'Attrape les pommes', texte: 'Les pommes tombent. Attrape-les et compte tes points.', minutes: 15},
            {id: 'fantome', titre: 'Le fantôme coquin', texte: 'Il apparaît, il disparaît. Clique vite !', minutes: 15},
            {id: 'danse', titre: 'La danse des robots', texte: 'Un bouton, de la musique et deux robots qui dansent ensemble.', minutes: 15},
            {id: 'crayon', titre: 'Le crayon magique', texte: 'Dessine avec la souris, puis laisse l\'ordinateur dessiner.', minutes: 15},
            {id: 'dino', titre: 'Saute, petit dino !', texte: 'Un vrai jeu de course avec des cactus à éviter.', minutes: 20}
        ]
    },
    {
        id: 'createur',
        titre: 'Créateur de jeux',
        pour: 'Pour aller plus loin, vers 11 à 13 ans',
        lecons: [
            {id: 'gravite', titre: 'Sauter pour vrai', texte: 'La vitesse et la gravité, comme dans les jeux de plateformes.', minutes: 20},
            {id: 'espace', titre: 'Vaisseau et lasers', texte: 'Des dizaines d\'astéroïdes et de lasers grâce aux clones.', minutes: 30},
            {id: 'niveau', titre: 'Ton propre niveau', texte: 'Un monde plus grand que l\'écran, que tu dessines toi-même.', minutes: 30},
            {id: 'dragon', titre: 'Le combat du dragon', texte: 'Un ennemi qui change de tactique, avec tes propres blocs.', minutes: 30},
            {id: 'quiz', titre: 'Le quiz du hibou', texte: 'Des listes de questions que tu peux allonger sans fin.', minutes: 25},
            {id: 'course', titre: 'Course à deux', texte: 'Deux joueurs, au clavier ou à la manette, puis sur le RetroPie.', minutes: 25},
            {id: 'python', titre: 'Tes premières lignes de Python', texte: 'Écris du vrai code dans un bloc.', minutes: 20}
        ]
    }
];
