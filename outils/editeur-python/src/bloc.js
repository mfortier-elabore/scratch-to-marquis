// La fenêtre de code d'un bloc Python. L'éditeur de blocs l'affiche dans un
// cadre et lui envoie le bloc à ouvrir; elle renvoie le code.
import {Editeur, demander, pret} from './editeur.js';

const $ = id => document.getElementById(id);
const dire = (quoi, valeur) => {
  if (quoi !== 'charge') document.activeElement.blur(); // rend le clavier aux blocs
  parent.postMessage({quoi, valeur}, location.origin);
};
const TITRES = {python: 'Bloc Python', pythonValeur: 'Valeur Python', pythonTest: 'Condition Python'};
const EXPLIQUE = {
  python: 'Ce code roule quand le bloc est joué. Un commentaire à la première ligne devient le titre du bloc.',
  pythonValeur: 'Une seule valeur, comme dans un bloc rond.',
  pythonTest: 'Quelque chose de vrai ou faux, comme dans un bloc à six côtés.'
};

let demande = null, depart = '';
const resume = liste => {
  const graves = liste.filter(e => e[3]);
  const e = graves[0] || liste[0];
  $('erreur').textContent = e ? `Ligne ${e[0]} : ${e[4]}` : '';
  $('erreur').className = graves.length ? 'grave' : '';
  $('erreur').hidden = !e;
  $('erreur').onclick = () => editeur.allerA(e[0]);
};
const editeur = new Editeur($('code'), {panneau: $('panneau'), surErreurs: resume});
const finir = () => dire('termine', editeur.code.replace(/\s+$/, ''));
const annuler = () => {
  if (editeur.code !== depart && !confirm('Fermer sans garder les changements ?')) return;
  dire('annule');
};
$('termine').onclick = finir;
$('annuler').onclick = annuler;
editeur.raccourci('Ctrl+S', finir);
addEventListener('keydown', e => {
  if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finir(); }
});

addEventListener('message', async e => {
  if (e.origin !== location.origin || e.data.quoi !== 'ouvrir') return;
  demande = e.data;
  const {genre, code, projet, bloc, sprite} = demande, cette = demande;
  depart = code;
  $('titre').textContent = `${TITRES[genre]} de ${sprite}`;
  $('explique').textContent = EXPLIQUE[genre];
  resume([]);
  editeur.ouvrir(code, {avant: '', apres: '', retrait: genre === 'python' ? 0 : null, provisoire: true});
  const contexte = await demander('contexte', projet, bloc, genre);
  if (contexte && demande === cette) editeur.changerContexte(contexte);
});
pret.then(oui => {
  $('etat').textContent = oui ? '' : 'L\'aide n\'a pas pu charger. Le code reste utilisable.';
  $('etat').hidden = oui;
});
dire('charge');
