import {drapeau, toujours, quandTouche, repeter, ajouterY, ajouterX, allerXY, si, inf, x, touche, jouerSon, stopTout, ajouter, mettre, variable, costumeSuivant, attendre, bloc, hasard} from '../blocs.mjs';

const saut = [quandTouche('space'), repeter(10, ajouterY(14)), repeter(10, ajouterY(-14))];
const auHasard = () => bloc('looks_setsizeto', {SIZE: hasard(50, 100)});

export default {
    etapes: [
        {
            titre: 'Saute !',
            texte: 'Quand tu appuies sur *espace*, le dino monte 10 fois, puis redescend 10 fois. N\'oublie pas le *moins* pour redescendre.',
            sprite: 'Dino',
            scripts: {saut},
            pourquoi: 'Il monte de 14 pas dix fois, puis descend de 14 pas dix fois. Il revient donc exactement au sol.'
        },
        {
            titre: 'Essaie ton saut',
            texte: 'Clique sur la scène et appuie sur *espace*.',
            devine: {question: 'Où sera le dino après son saut ?', choix: ['Un peu plus haut', 'Au même endroit', 'Un peu plus bas'], bon: 1,
                surprise: '10 fois 14 vers le haut, 10 fois 14 vers le bas : tout s\'annule.'},
            jouer: {sansDrapeau: true, but: 'Fais un saut', quand: p => p.sprite('Dino').y > 0}
        },
        {
            titre: 'Le cactus arrive',
            texte: 'Clique sur le sprite *Cactus*. Il commence à droite et avance vers la gauche, sans arrêt.',
            sprite: 'Cactus',
            scripts: {cactus: [drapeau(), allerXY(240, -102), toujours(ajouterX(-8))]},
            pourquoi: 'Le dino ne court pas vraiment : ce sont les cactus qui viennent vers lui. Beaucoup de jeux font ce truc.'
        },
        {
            titre: 'Encore un cactus',
            texte: 'Quand le cactus arrive tout à gauche (*abscisse x* plus petite que *-230*), il retourne à droite et tu gagnes *1 point*.',
            sprite: 'Cactus',
            scripts: {cactus: [drapeau(), allerXY(240, -102), toujours(ajouterX(-8), si(inf(x(), -230), allerXY(240, -102), ajouter('points', 1)))]}
        },
        {
            titre: 'Aïe !',
            texte: 'Reviens au *Dino*. Il court en changeant de costume, et si un cactus le touche, la partie s\'arrête.',
            sprite: 'Dino',
            scripts: {course: [drapeau(), toujours(costumeSuivant(), attendre(0.1), si(touche('Cactus'), jouerSon('aïe'), stopTout()))]}
        },
        {
            titre: 'Points à zéro',
            texte: 'Dans le script du *Cactus*, remets les points à *0* au début de la partie.',
            sprite: 'Cactus',
            scripts: {cactus: [drapeau(), mettre('points', 0), allerXY(240, -102), toujours(ajouterX(-8), si(inf(x(), -230), allerXY(240, -102), ajouter('points', 1)))]}
        },
        {
            titre: 'Joue !',
            texte: 'Clique sur le *drapeau vert* et saute par-dessus les cactus.',
            jouer: {but: 'Évite 3 cactus', quand: p => p.drapeau && p.variable('points') >= 3}
        },
        {
            titre: 'De plus en plus vite',
            texte: 'La variable *vitesse* commence à *-8*. Mets-la dans le trou de « ajouter à x », et enlève 1 à la vitesse après chaque cactus.',
            sprite: 'Cactus',
            scripts: {cactus: [drapeau(), mettre('points', 0), mettre('vitesse', -8), allerXY(240, -102), toujours(ajouterX(variable('vitesse')),
                si(inf(x(), -230), allerXY(240, -102), ajouter('points', 1), ajouter('vitesse', -1)))]},
            pourquoi: 'Une variable peut remplacer un nombre. Quand elle change, tout ce qui s\'en sert change aussi.'
        },
        {
            titre: 'Bats ton record',
            texte: 'Maintenant, ça accélère ! Jusqu\'où peux-tu aller ?',
            jouer: {but: 'Évite 5 cactus', quand: p => p.drapeau && p.variable('points') >= 5}
        },
        {
            titre: 'À toi : des cactus surprises',
            texte: 'Chaque nouveau cactus a une *taille au hasard* : parfois petit, parfois grand. Attention, il faut quand même pouvoir sauter par-dessus !',
            jouer: {but: 'Vois passer 3 tailles de cactus', quand: p => {
                if (!p.drapeau) return false;
                const {garde: g} = p, {x, taille} = p.sprite('Cactus');
                g.tailles = g.tailles || new Set();
                if (x > g.x + 100) g.passages = (g.passages || 0) + 1;
                g.x = x;
                if (x < 200) g.tailles.add(Math.round(taille));
                if (g.tailles.size > (g.passages || 0) + 2) return 'Il change de taille en avançant. Il doit choisir une seule fois, au départ.';
                if (g.passages >= 3 && g.tailles.size === 1) return 'Ils ont tous la même taille pour l\'instant.';
                return g.passages >= 2 && g.tailles.size >= 3;
            }},
            atoi: {
                indices: [
                    'Un bloc d\'Apparence *met la taille* à un nombre. Et tu connais le bloc vert qui choisit un nombre au hasard.',
                    'Glisse *nombre aléatoire entre 50 et 100* dans le trou de *mettre la taille à*.',
                    'À quel moment un nouveau cactus commence-t-il ? Juste après *aller à x : 240*. Il y en a deux dans ton script !'
                ],
                solution: [{sprite: 'Cactus', scripts: {cactus: [drapeau(), mettre('points', 0), mettre('vitesse', -8), allerXY(240, -102), auHasard(), toujours(ajouterX(variable('vitesse')),
                    si(inf(x(), -230), allerXY(240, -102), auHasard(), ajouter('points', 1), ajouter('vitesse', -1)))]}}]
            }
        }
    ],
    defis: [
        'Ajoute le son « saut » quand le dino saute.',
        'Dessine un oiseau qui vole plus haut : là, il ne faut pas sauter !',
        'Fais dire « Bravo ! » au dino quand il a 10 points.'
    ]
};
