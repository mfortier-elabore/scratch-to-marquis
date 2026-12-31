import {drapeau, toujours, python} from '../blocs.mjs';
import {objet, parcouru} from '../regards.mjs';

const nage = code => [drapeau(), toujours(python(code))];

export default {
    etapes: [
        {
            titre: 'Un bloc qui contient du code',
            texte: 'Prends le bloc *Python*, dans *Marquis*. Fais un *double-clic* dessus, efface ce qu\'il contient et écris la ligne de l\'image. Ferme ensuite la fenêtre avec son bouton pour garder ton code.',
            sprite: 'Tortue',
            scripts: {nage: nage('self.x += 3')},
            code: /self\s*\.\s*x\s*(\+=|=\s*self\s*\.\s*x\s*\+)\s*[\d.]+/,
            pourquoi: '« self » veut dire « moi », donc la tortue. « self.x += 3 » veut dire : ajoute 3 à mon x. C\'est exactement le bloc « ajouter 3 à x ».'
        },
        {
            titre: 'Lance-le',
            texte: 'Clique sur le *drapeau vert*. Ton jeu s\'ouvre en pygame, parce que le Python roule seulement là. La première fois prend quelques secondes.',
            devine: {question: 'Que fera la tortue arrivée au bord de l\'écran ?', choix: ['Elle s\'arrête', 'Elle fait demi-tour', 'Elle sort de l\'écran'], bon: 2,
                surprise: 'Tu lui as dit d\'ajouter 3 à son x, toujours. Elle obéit, même là où on ne la voit plus.'},
            jouer: {pygame: true, but: 'Fais nager la tortue', quand: (p, m) => parcouru(m, 'x', [objet(p, 'Tortue').x]) > 60 || 'Regarde la tortue avancer…'}
        },
        {
            titre: 'Si… en Python',
            texte: 'La tortue sort de l\'écran. Ajoute un *if* pour qu\'elle revienne de l\'autre côté. Les *quatre espaces* au début de la dernière ligne sont obligatoires.',
            sprite: 'Tortue',
            scripts: {nage: nage('self.x += 3\nif self.x > 240:\n    self.x = -240')},
            code: /self\.x[\s\S]*if\s+self\.x\s*>=?\s*\d+\s*:\s*\n\s+self\.x\s*=\s*-\s*\d+/,
            montrerCode: true,
            pourquoi: 'Dans Scratch, le « si » entoure les blocs. En Python, ce sont les espaces au début de la ligne qui disent ce qui est à l\'intérieur.'
        },
        {
            titre: 'Une vague',
            texte: 'Une dernière ligne, et la tortue nage en vagues. Elle n\'est *pas* dans le « if », donc sans espaces au début.',
            sprite: 'Tortue',
            scripts: {nage: nage('self.x += 3\nif self.x > 240:\n    self.x = -240\nself.y = 40 * math.sin(self.x / 30)')},
            code: /if\s+self\.x[\s\S]*\n(import math\n)?self\.y\s*=[^\n]*math\.sin\(/,
            montrerCode: true,
            pourquoi: 'math.sin fait une valeur qui monte et descend doucement entre -1 et 1. On la multiplie par 40 pour avoir une vague de 40 pas.'
        },
        {
            titre: 'Regarde la vague',
            texte: 'Relance avec le *drapeau vert*. Clique ensuite sur *Voir le Python* : ton code est au milieu du jeu traduit.',
            jouer: {pygame: true, but: 'Regarde ta tortue nager', quand: (p, m) => parcouru(m, 'y', [objet(p, 'Tortue').y]) > 30 || 'Regarde la vague…'}
        },
        {
            titre: 'Et après ?',
            texte: 'Le bouton *Passer en Python*, en haut, traduit un jeu au complet et l\'ouvre dans un éditeur de code. Tes blocs restent intacts : tu continues sur une copie.'
        },
        {
            titre: 'À toi : elle respire',
            texte: 'Fais *grossir puis rapetisser* la tortue, encore et encore, pendant qu\'elle nage. Écris-le dans ton bloc Python. Sa taille est dans *self.taille*, et 100 est la taille normale.',
            jouer: {pygame: true, but: 'Fais respirer la tortue', quand: (p, m) => {
                const {taille} = objet(p, 'Tortue');
                m.bas = Math.min(m.bas ?? taille, taille);
                m.haut = Math.max(m.haut ?? taille, taille);
                const sens = Math.sign(taille - (m.taille ?? taille));
                if (sens && m.sens && sens !== m.sens) m.virages = (m.virages || 0) + 1;
                m.sens = sens || m.sens;
                m.taille = taille;
                if (m.haut - m.bas < 5) return p.jeu.temps > 3 ? 'Sa taille ne change pas encore.' : 'Regarde sa taille…';
                return m.virages >= 2 || 'Sa taille change. Va-t-elle dans les deux sens ?';
            }},
            atoi: {
                indices: [
                    'Tu as déjà une ligne qui fait monter et descendre un nombre tout seul : celle de la vague.',
                    '*math.sin(self.x / 30)* va de -1 à 1. Multiplié par 20, il va de -20 à 20.',
                    'La taille doit tourner autour de 100 : *100 + …*'
                ],
                solution: [{sprite: 'Tortue', montrerCode: true, scripts: {nage: nage('self.x += 3\nif self.x > 240:\n    self.x = -240\nself.y = 40 * math.sin(self.x / 30)\nself.taille = 100 + 20 * math.sin(self.x / 30)')}}]
            }
        }
    ],
    defis: [
        'Change 40 et 30 dans la vague. Lequel change la hauteur, lequel change la longueur ?',
        'Reprends un jeu d\'une autre leçon et remplace un de ses blocs par du Python.'
    ]
};
