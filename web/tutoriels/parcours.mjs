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
    },
    {
        id: 'scene3d',
        titre: 'La vraie 3D',
        pour: 'Pour qui connaît déjà les clones et les variables. Sur un ordinateur, pas sur le RetroPie.',
        lecons: [
            {id: '3d-espace', titre: 'L\'espace', texte: 'Trois axes, une caméra, un objet qui tourne. La base de tout le reste.', minutes: 20},
            {id: '3d-lumiere', titre: 'Lumières et matériaux', texte: 'Pourquoi une boule a l\'air ronde, et ce qui fait briller le métal.', minutes: 20},
            {id: '3d-hierarchie', titre: 'Un système solaire', texte: 'Des parents, des enfants et des pivots, comme dans un vrai moteur.', minutes: 25},
            {id: '3d-animation', titre: 'Donner vie à une balle', texte: 'Images clés, courbes et écrasement : les secrets des animateurs.', minutes: 20},
            {id: '3d-physique', titre: 'Démolition', texte: 'Corps rigides, collisionneurs et impulsions. Fais tomber la tour.', minutes: 30},
            {id: '3d-personnage', titre: 'Ton personnage', texte: 'Marcher, sauter et ramasser des pièces, avec une caméra qui suit.', minutes: 30},
            {id: '3d-fragments', titre: 'Ton premier shader', texte: 'Un petit programme qui choisit la couleur de chaque point.', minutes: 30},
            {id: '3d-sommets', titre: 'Faire des vagues', texte: 'Le shader de sommets déforme la mer, avec un sinus.', minutes: 25},
            {id: '3d-modele', titre: 'Un modèle animé', texte: 'Fais marcher un robot .glb, puis amène le tien de Blender.', minutes: 25},
            {id: '3d-particules', titre: 'Feu de camp', texte: 'Des flammes, de la fumée, des étincelles, et un son qui tourne autour de toi.', minutes: 25}
        ]
    }
];
