import {drapeau, demander, element, variable, mettre, ajouter, sinon, egal, reponse, dire, direPendant, regrouper, repeter, longueur, jouerSon} from '../blocs.mjs';

const question = () => demander(element(variable('numéro'), 'questions'));
const correction = () => sinon(egal(reponse(), element(variable('numéro'), 'réponses')),
    [ajouter('points', 1), jouerSon('ding'), direPendant('Bravo !', 1)],
    [direPendant(regrouper('C\'était ', element(variable('numéro'), 'réponses')), 2)]);

export default {
    etapes: [
        {
            titre: 'Pose une question',
            texte: 'Le hibou pose une question et attend la réponse. Écris la question que tu veux.',
            sprite: 'Hibou',
            scripts: {quiz: [drapeau(), demander('Combien font 7 fois 8 ?'), direPendant(reponse(), 2)]},
            pourquoi: 'Ce que la personne écrit est rangé dans le bloc rond « réponse », jusqu\'à la prochaine question.'
        },
        {
            titre: 'Une liste de questions',
            texte: 'Le projet a déjà deux listes : *questions* et *réponses*. Remplace ta question par *l\'élément numéro… de questions*. La variable *numéro* commence à 1.',
            sprite: 'Hibou',
            scripts: {quiz: [drapeau(), mettre('numéro', 1), question(), direPendant(reponse(), 2)]},
            astuce: 'Dans Variables, coche la case à côté de « questions » pour voir la liste sur la scène.',
            pourquoi: 'Une liste est une variable avec plusieurs cases numérotées. La question 2 et la réponse 2 ont le même numéro : c\'est ce qui les relie.'
        },
        {
            titre: 'Bon ou mauvais ?',
            texte: 'Remplace le dernier bloc par un *si… sinon* qui compare la réponse avec la bonne.',
            sprite: 'Hibou',
            scripts: {quiz: [drapeau(), mettre('numéro', 1), question(), correction()]},
            astuce: 'Scratch ne fait pas de différence entre « mercure » et « Mercure ».'
        },
        {
            titre: 'Toutes les questions',
            texte: 'Répète autant de fois qu\'il y a de questions. À la fin de chaque tour, ajoute *1* au numéro.',
            sprite: 'Hibou',
            scripts: {quiz: [drapeau(), mettre('numéro', 1), mettre('points', 0), repeter(longueur('questions'), question(), correction(), ajouter('numéro', 1))]},
            pourquoi: 'On pourrait écrire « répéter 3 fois ». Mais avec « longueur de questions », le jeu s\'adapte tout seul quand tu en ajoutes.'
        },
        {
            titre: 'Le résultat',
            texte: 'Après la boucle, le hibou annonce tes points.',
            sprite: 'Hibou',
            scripts: {quiz: [drapeau(), mettre('numéro', 1), mettre('points', 0), repeter(longueur('questions'), question(), correction(), ajouter('numéro', 1)),
                dire(regrouper(variable('points'), ' points !'))]}
        },
        {
            titre: 'Réponds au quiz',
            texte: 'Clique sur le drapeau vert et réponds aux trois questions.',
            devine: {question: 'Si tu écris une bonne réponse sans majuscule, est-elle acceptée ?', choix: ['Oui', 'Non'], bon: 0,
                surprise: 'Pour Scratch, « Mercure » et « mercure » sont égaux. En Python, ils seraient différents !'},
            jouer: {but: 'Trouve 2 bonnes réponses', quand: p => p.drapeau && p.variable('points') >= 2}
        },
        {
            titre: 'Tes questions à toi',
            texte: 'Dans *Variables*, coche *questions* et *réponses*. Sur la scène, clique sur le *+* en bas de chaque liste et ajoute au moins une question avec sa réponse.',
            categorie: 'variables',
            verifier: p => {
                const q = p.liste('questions').filter(v => String(v).trim()).length, r = p.liste('réponses').filter(v => String(v).trim()).length;
                if (q <= 3) return 'La liste « questions » en a encore trois.';
                return r === q || `Il y a ${q} questions, mais ${r} réponses.`;
            },
            faire: 'quiz',
            pourquoi: 'Tu n\'as pas touché au code, et pourtant ton jeu est plus long. Séparer les données du code, c\'est un truc de pro.'
        },
        {
            titre: 'À toi : le mot de la fin',
            texte: 'À la fin, le hibou dit un message *spécial* si toutes les réponses sont bonnes, et un *autre message* sinon. Joue ensuite deux fois : une partie parfaite, et une avec une erreur.',
            jouer: {but: 'Joue une partie parfaite et une autre avec une erreur', quand: (p, m) => {
                if (!p.drapeau) return false;
                const {garde: g} = p, total = p.liste('questions').length, {bulle} = p.sprite('Hibou'), points = Number(p.variable('points'));
                m.dits = m.dits || new Set();
                if (Number(p.variable('numéro')) > total && bulle) m.dits.add(String(bulle).replace(/\d+/g, ''));
                if (!p.roule && m.dits.size) g[points === total ? 'parfait' : 'erreur'] = [...m.dits].join('|');
                if (!g.parfait || !g.erreur) return g.parfait ? 'Partie parfaite, noté ! Rejoue en te trompant une fois.' : g.erreur ? 'Partie avec une erreur, notée ! Rejoue sans te tromper.' : false;
                return g.parfait !== g.erreur || 'Le hibou a dit la même chose les deux fois.';
            }},
            atoi: {
                indices: [
                    'Il faut choisir entre deux messages : tu as déjà utilisé le bloc qui fait ça.',
                    'Une partie est parfaite quand *points* est égal à la *longueur de questions*. Avec un nombre écrit à la main, il faudrait le changer à chaque nouvelle question.',
                    'Remplace le dernier bloc « dire », après la boucle, par un *si… sinon* avec un « dire » de chaque côté.'
                ],
                solution: [{sprite: 'Hibou', scripts: {quiz: [drapeau(), mettre('numéro', 1), mettre('points', 0), repeter(longueur('questions'), question(), correction(), ajouter('numéro', 1)),
                    sinon(egal(variable('points'), longueur('questions')), [dire('Parfait, aucune erreur !')], [dire(regrouper(variable('points'), ' points. Tu peux faire mieux !'))])]}}]
            }
        }
    ],
    defis: [
        'Donne deux essais pour chaque question.',
        'Pose les questions dans un ordre différent à chaque partie.',
        'Ajoute un chronomètre : 10 secondes par question.'
    ]
};
