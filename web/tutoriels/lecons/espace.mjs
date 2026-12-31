import {drapeau, toujours, si, appuie, ajouterX, quandTouche, cloner, quandClone, allerA, allerXY, montrer, cacher, jusqua, sup, inf, y, ajouterY, supprimerClone, attendre, hasard, touche, ajouter, mettre, jouerSon, attendreQue, egal, variable, envoyer, quandRecoit, stopTout} from '../blocs.mjs';

const asteroide = (...plus) => [quandClone(), allerXY(hasard(-220, 220), 170), montrer(), jusqua(inf(y(), -170), ajouterY(-4), ...plus), supprimerClone()];
const abattu = () => si(touche('Laser'), ajouter('points', 1), jouerSon('boum'), supprimerClone());

export default {
    etapes: [
        {
            titre: 'Pilote ton vaisseau',
            texte: 'Le vaisseau va à gauche et à droite. Le bloc *joueur 1 appuie sur* (dans Marquis) marche avec les flèches, mais aussi avec une manette.',
            sprite: 'Vaisseau',
            scripts: {pilote: [drapeau(), toujours(si(appuie(1, 'droite'), ajouterX(7)), si(appuie(1, 'gauche'), ajouterX(-7)))]}
        },
        {
            titre: 'Tire !',
            texte: 'Clique sur le sprite *Laser* (il est caché, c\'est voulu). À chaque *espace*, on fabrique un clone du laser.',
            sprite: 'Laser',
            scripts: {tirer: [quandTouche('space'), cloner()]},
            pourquoi: 'Un clone est une copie du sprite, créée pendant le jeu. Un seul sprite Laser peut donc donner cent lasers.'
        },
        {
            titre: 'La vie d\'un laser',
            texte: 'Chaque clone part du vaisseau, monte jusqu\'en haut, puis se supprime.',
            sprite: 'Laser',
            scripts: {vie: [quandClone(), allerA('Vaisseau'), montrer(), jouerSon('laser'), jusqua(sup(y(), 170), ajouterY(12)), supprimerClone()]},
            pourquoi: 'Il faut toujours supprimer les clones devenus inutiles. Scratch en permet 300 à la fois : sans ménage, plus rien ne partirait.'
        },
        {
            titre: 'Essaie tes lasers',
            texte: 'Drapeau vert, flèches et *espace*.',
            jouer: {but: 'Tire 3 lasers', quand: (p, m) => {
                m.max = Math.max(m.max || 0, p.clones('Laser'));
                if (p.clones('Laser') > (m.avant || 0)) m.tirs = (m.tirs || 0) + 1;
                m.avant = p.clones('Laser');
                return p.drapeau && m.tirs >= 3;
            }}
        },
        {
            titre: 'Une pluie d\'astéroïdes',
            texte: 'Clique sur *Astéroïde*. L\'original reste caché et fabrique un clone chaque seconde.',
            sprite: 'Astéroïde',
            scripts: {usine: [drapeau(), cacher(), toujours(attendre(1), cloner())]}
        },
        {
            titre: 'Ils tombent',
            texte: 'Chaque clone d\'astéroïde apparaît en haut, à un endroit au hasard, et descend.',
            sprite: 'Astéroïde',
            scripts: {vie: asteroide()}
        },
        {
            titre: 'Boum !',
            texte: 'Dans la boucle, ajoute la collision : si l\'astéroïde touche un *Laser*, tu gagnes un point et il disparaît.',
            sprite: 'Astéroïde',
            scripts: {vie: asteroide(abattu())},
            pourquoi: 'Chaque clone vérifie sa propre collision. Tu écris la règle une seule fois, et elle vaut pour tous.'
        },
        {
            titre: 'Crée la variable « vies »',
            texte: 'Dans *Variables*, clique sur *Créer une variable*. Écris *vies* et garde « Pour tous les sprites ».',
            categorie: 'variables',
            verifier: p => p.existe('vies') || 'Je ne vois pas encore de variable nommée « vies ».',
            faire: 'creerVariable:vies',
            pourquoi: '« Pour tous les sprites » veut dire que le vaisseau, les astéroïdes et la scène voient la même variable.'
        },
        {
            titre: 'Trois vies',
            texte: 'Sur le *Vaisseau*, un nouveau script prépare la partie, attend qu\'il ne reste *plus de vies*, puis envoie le message *perdu*.',
            sprite: 'Vaisseau',
            scripts: {partie: [drapeau(), mettre('vies', 3), mettre('points', 0), attendreQue(egal(variable('vies'), 0)), envoyer('perdu')]}
        },
        {
            titre: 'Attention au vaisseau',
            texte: 'Dans la boucle de l\'*Astéroïde*, ajoute : si je touche le *Vaisseau*, on perd une vie et je disparais.',
            sprite: 'Astéroïde',
            scripts: {vie: asteroide(abattu(), si(touche('Vaisseau'), ajouter('vies', -1), supprimerClone()))}
        },
        {
            titre: 'Partie finie',
            texte: 'Le sprite *Fin* se cache au départ. Quand il reçoit *perdu*, il se montre et arrête tout.',
            sprite: 'Fin',
            scripts: {debut: [drapeau(), cacher()], fin: [quandRecoit('perdu'), montrer(), stopTout()]}
        },
        {
            titre: 'Joue !',
            texte: 'Détruis des astéroïdes sans te faire toucher.',
            jouer: {but: 'Marque 5 points', quand: p => p.drapeau && p.variable('points') >= 5}
        }
    ],
    defis: [
        'Rends le jeu de plus en plus difficile : le temps d\'attente entre deux astéroïdes diminue avec les points.',
        'Crée un astéroïde géant qui demande trois lasers. Il te faut une variable « pour ce sprite uniquement ».',
        'Ajoute un bonus qui tombe parfois et redonne une vie.'
    ]
};
