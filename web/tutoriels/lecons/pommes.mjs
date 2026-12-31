import {drapeau, toujours, mettreX, sourisX, ajouterY, si, touche, allerXY, hasard, ajouter, mettre, jouerSon, inf, y} from '../blocs.mjs';

const enHaut = () => allerXY(hasard(-200, 200), 160);
const tombe = (...suite) => [drapeau(), toujours(ajouterY(-5), ...suite)];

export default {
    etapes: [
        {
            titre: 'Le panier suit la souris',
            texte: 'Le panier doit suivre ta souris de gauche à droite. Le bloc bleu *souris x* est rond : glisse-le dans le trou de *mettre x à*.',
            sprite: 'Panier',
            scripts: {panier: [drapeau(), toujours(mettreX(sourisX()))]},
            pourquoi: 'x dit où l\'on est de gauche à droite. « Répéter indéfiniment » recommence sans arrêt, alors le panier suit tout le temps.'
        },
        {
            titre: 'Essaie le panier',
            texte: 'Clique sur le *drapeau vert*, puis bouge ta souris au-dessus de la scène.',
            jouer: {but: 'Promène le panier', quand: (p, m) => {
                const {x} = p.sprite('Panier');
                m.min = Math.min(m.min ?? x, x);
                m.max = Math.max(m.max ?? x, x);
                return p.drapeau && m.max - m.min > 80;
            }}
        },
        {
            titre: 'La pomme tombe',
            texte: 'Clique maintenant sur le sprite *Pomme*, en bas à droite. Fais-la descendre sans arrêt. N\'oublie pas le moins devant le 5 !',
            sprite: 'Pomme',
            scripts: {pomme: tombe()},
            pourquoi: 'y dit où l\'on est de bas en haut (Scratch l\'appelle « ordonnée y »). Ajouter -5 à y, c\'est descendre un tout petit peu, encore et encore.'
        },
        {
            titre: 'Attrape-la !',
            texte: 'Quand la pomme touche le panier, elle retourne en haut, à un endroit au hasard. Le bloc *si* va *dans* la boucle.',
            sprite: 'Pomme',
            scripts: {pomme: tombe(si(touche('Panier'), enHaut()))},
            pourquoi: '« Nombre aléatoire entre » choisit un nombre au hasard, comme un dé. La pomme ne revient donc jamais à la même place.'
        },
        {
            titre: 'Compte tes points',
            texte: 'Chaque pomme attrapée donne *1 point* et fait un petit son.',
            sprite: 'Pomme',
            scripts: {pomme: tombe(si(touche('Panier'), enHaut(), ajouter('points', 1), jouerSon('ding')))},
            pourquoi: '« points » est une variable : une boîte où l\'ordinateur garde un nombre.'
        },
        {
            titre: 'Si tu la manques',
            texte: 'Une pomme manquée reste en bas ! Ajoute un deuxième *si* : quand *ordonnée y* est plus petit que *-160*, la pomme retourne en haut.',
            sprite: 'Pomme',
            scripts: {pomme: tombe(si(touche('Panier'), enHaut(), ajouter('points', 1), jouerSon('ding')), si(inf(y(), -160), enHaut()))},
            astuce: 'Pour faire vite : clique sur le bloc « aller à x y » avec le bouton droit de la souris, puis choisis « dupliquer ».'
        },
        {
            titre: 'Recommence à zéro',
            texte: 'Au début de chaque partie, il faut remettre les points à *0*. Place ce bloc juste sous le drapeau vert.',
            sprite: 'Pomme',
            scripts: {pomme: [drapeau(), mettre('points', 0), toujours(ajouterY(-5),
                si(touche('Panier'), enHaut(), ajouter('points', 1), jouerSon('ding')), si(inf(y(), -160), enHaut()))]}
        },
        {
            titre: 'Joue !',
            texte: 'Ton jeu est prêt. Attrape *5 pommes* !',
            jouer: {but: 'Attrape 5 pommes', quand: p => p.drapeau && p.variable('points') >= 5}
        }
    ],
    defis: [
        'Fais tomber la pomme plus vite : essaie -8, puis -12.',
        'Duplique le sprite Pomme pour en avoir deux en même temps.',
        'Ajoute un sprite « roche » qui enlève un point quand le panier le touche.'
    ]
};
