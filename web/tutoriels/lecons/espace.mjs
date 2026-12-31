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
            devine: {question: 'Tu tires, puis tu bouges le vaisseau. Que fait le laser ?', choix: ['Il suit le vaisseau', 'Il monte tout droit'], bon: 1,
                surprise: 'Il va au vaisseau une seule fois, à sa naissance. Ensuite, chaque clone vit sa vie.'},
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
        },
        {
            titre: 'À toi : chacun sa vitesse',
            texte: 'Certains astéroïdes tombent *lentement*, d\'autres *vite*. Chacun choisit sa vitesse au hasard à sa naissance, et la garde *jusqu\'en bas*.',
            jouer: {but: 'Fais tomber 3 astéroïdes à des vitesses différentes', quand: (p, m) => {
                if (!p.drapeau) return false;
                m.vus = m.vus || new Map();
                for (const {id, y} of p.lesClones('Astéroïde')) {
                    const v = m.vus.get(id) || {n: 0};
                    if (v.y < 168 && v.y !== y) {
                        const pas = v.y - y;
                        v.n++;
                        v.change = v.change || v.pas !== undefined && Math.abs(pas - v.pas) > 0.01;
                        v.pas = pas;
                    }
                    v.y = y;
                    m.vus.set(id, v);
                }
                const tous = [...m.vus.values()].filter(v => v.n >= 20);
                if (tous.filter(v => v.change).length >= 2) return 'Leur vitesse change pendant la chute. Chacun doit garder la sienne.';
                const longs = tous.filter(v => v.n >= 32 && !v.change), vitesses = new Set(longs.map(v => v.pas.toFixed(1)));
                return vitesses.size >= 3 || (longs.length >= 4 && vitesses.size === 1 ? 'Ils tombent encore tous à la même vitesse.' : false);
            }},
            atoi: {
                indices: [
                    'Il faut se souvenir de la vitesse : c\'est le travail d\'une *variable*. Ensuite, elle remplace le -4 de « ajouter à y ».',
                    'Avec une variable « pour tous les sprites », chaque nouvel astéroïde changerait la vitesse de tous les autres. Choisis *Pour ce sprite uniquement* : chaque clone a alors la sienne.',
                    'Donne-lui sa valeur au début de la vie du clone, avant la boucle : un nombre aléatoire entre *-7* et *-2*.'
                ],
                solution: [{sprite: 'Astéroïde', creer: 'chute', locale: true, scripts: {vie: [quandClone(), mettre('chute', hasard(-7, -2)), allerXY(hasard(-220, 220), 170), montrer(),
                    jusqua(inf(y(), -170), ajouterY(variable('chute')), abattu(), si(touche('Vaisseau'), ajouter('vies', -1), supprimerClone())), supprimerClone()]}}]
            }
        }
    ],
    defis: [
        'Rends le jeu de plus en plus difficile : le temps d\'attente entre deux astéroïdes diminue avec les points.',
        'Crée un astéroïde géant qui demande trois lasers. Il te faut une variable « pour ce sprite uniquement ».',
        'Ajoute un bonus qui tombe parfois et redonne une vie.'
    ]
};
