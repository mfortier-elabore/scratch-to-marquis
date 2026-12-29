// La fenêtre « Projets en ligne », la même dans l'éditeur de blocs et dans l'éditeur Python.
import {Supabase} from './supabase.js';

// Vrai quand la base est configurée (web/enligne/config.js). À attendre avant ouvrir().
let depot = null;
export const disponible = import(new URL('../../enligne/config.js', import.meta.url).href).then(({default: config}) => {
  if (config.adresse && config.cle) depot = new Supabase(config);
  return !!depot;
});

const STYLE = `
.marquis-enligne { box-sizing: border-box; border: 0; border-radius: 12px; padding: 20px; width: min(94vw, 620px); max-height: 88vh; background: #fff; color: #2a2130; font: 16px/1.5 system-ui, sans-serif; color-scheme: light; }
.marquis-enligne::backdrop { background: #0008; }
.marquis-enligne [hidden] { display: none !important; }
.marquis-enligne header, .marquis-enligne .rangee { display: flex; gap: 10px; align-items: center; }
.marquis-enligne header strong { flex: 1; font-size: 20px; }
.marquis-enligne .actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 4px; }
.marquis-enligne button { font: inherit; padding: 7px 14px; border-radius: 8px; border: 1px solid #b9adb9; background: #fff; color: #2a2130; cursor: pointer; }
.marquis-enligne button.principal { background: #7a3b69; border-color: #7a3b69; color: #fff; font-weight: 600; }
.marquis-enligne button:disabled { opacity: .45; cursor: default; }
.marquis-enligne button.discret { border-color: transparent; color: #6b6072; padding: 7px 8px; font-size: 14px; }
.marquis-enligne button:focus-visible, .marquis-enligne input:focus-visible { outline: 3px solid #c583b2; outline-offset: 1px; }
.marquis-enligne input { font: inherit; padding: 8px 10px; border-radius: 8px; border: 1px solid #b9adb9; background: #fff; color: #2a2130; width: 100%; box-sizing: border-box; margin: 2px 0 10px; }
.marquis-enligne .etat { min-height: 1.5em; margin: 6px 0; }
.marquis-enligne .etat.grave { color: #b3261e; }
.marquis-enligne .rangee { border-top: 1px solid #ece5dd; padding: 6px 0; }
.marquis-enligne .rangee .nom { flex: 1; min-width: 0; text-align: left; border-color: transparent; padding: 6px 8px; overflow-wrap: anywhere; }
.marquis-enligne .rangee .nom:hover:enabled { background: #f6f3ee; }
.marquis-enligne .rangee .nom b { display: block; }
.marquis-enligne .rangee small { color: #6b6072; }
.marquis-enligne a { color: #7a3b69; }
.marquis-enligne summary { cursor: pointer; margin-top: 12px; color: #6b6072; }`;

const element = (nom, classe, texte) => {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
};
const taille = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} ko` : `${(n / 1e6).toFixed(1).replace('.', ',')} Mo`;
const quand = d => new Date(d).toLocaleString('fr-CA', {dateStyle: 'medium', timeStyle: 'short'});

// genre : « blocs » ou « python ». octets() donne le .sb3 ou le .zip du projet ouvert.
// lien : le projet en ligne d'où il vient ({id, version}), ou null.
// peutOuvrir() demande avant de remplacer le projet ouvert; surOuvert le remplace.
export const ouvrir = ({genre, nom, lien, octets, surEnregistre, peutOuvrir = () => true, surOuvert}) => {
  if (!document.getElementById('marquis-enligne-style')) {
    const s = element('style', '', STYLE);
    s.id = 'marquis-enligne-style';
    document.head.append(s);
  }
  const boite = element('dialog', 'marquis-enligne');
  boite.setAttribute('aria-label', 'Projets en ligne');
  const tete = element('header'), fermer = element('button', '', 'Fermer');
  tete.append(element('strong', '', 'Projets en ligne'), fermer);
  const etat = element('p', 'etat');
  etat.setAttribute('role', 'status');
  const corps = element('div');
  boite.append(tete, etat, corps);
  let occupe = false;
  const dire = (texte, grave) => { etat.textContent = texte || ''; etat.classList.toggle('grave', !!grave); };
  const bouton = (texte, action, classe) => {
    const b = element('button', classe, texte);
    b.type = 'button';
    b.onclick = action;
    return b;
  };
  // Une action à la fois; la fenêtre reste ouverte pendant ce temps.
  const faire = async action => {
    if (occupe) return;
    occupe = true;
    const actifs = [...boite.querySelectorAll('button:enabled, input:enabled')];
    actifs.forEach(b => { b.disabled = true; });
    try {
      await action();
    } catch (e) {
      dire(e.message, true);
    } finally {
      occupe = false;
      actifs.forEach(b => { b.disabled = false; });
    }
  };
  const progres = verbe => (fait, total) => dire(total > 1e6 ? `${verbe} ${taille(fait)} sur ${taille(total)}` : `${verbe}`);

  const connecter = () => {
    const formulaire = element('form');
    const champ = (texte, type, auto) => {
      const l = element('label', '', texte), i = element('input');
      Object.assign(i, {type, name: type, autocomplete: auto, required: true});
      l.append(i);
      formulaire.append(l);
      return i;
    };
    const courriel = champ('Courriel', 'email', 'username'), motDePasse = champ('Mot de passe', 'password', 'current-password');
    const actions = element('div', 'actions'), oui = element('button', 'principal', 'Se connecter');
    actions.append(oui);
    formulaire.append(actions);
    formulaire.onsubmit = e => {
      e.preventDefault();
      faire(async () => {
        dire('Connexion…');
        await depot.brancher(courriel.value, motDePasse.value);
        await montrer();
      });
    };
    corps.replaceChildren(element('p', '', 'Connecte-toi pour retrouver tes projets sur tous tes appareils. Cet appareil s\'en souviendra.'), formulaire);
    courriel.focus();
  };

  const envoyer = async cible => {
    dire('Préparation…');
    const neuf = await depot.enregistrer({nom, genre, octets: await octets(), lien: cible, surProgres: progres('Envoi…')});
    lien = neuf;
    await surEnregistre(neuf, nom);
    await montrer();
    dire(`« ${nom} » est enregistré en ligne.`);
  };
  const choisir = (question, autre) => {
    dire('');
    const actions = element('div', 'actions');
    actions.append(
      bouton('Garder les deux', () => faire(async () => { nom = libre(`${nom} (copie)`); await envoyer(null); }), 'principal'),
      bouton('Remplacer', () => faire(() => envoyer(autre))),
      bouton('Annuler', () => faire(montrer)));
    corps.replaceChildren(element('p', '', question), actions);
    actions.firstChild.focus();
  };
  let projets = [];
  const libre = voulu => {
    const pris = new Set(projets.map(p => p.nom));
    let n = voulu;
    for (let i = 2; pris.has(n); i++) n = `${voulu} ${i}`;
    return n;
  };
  const enregistrer = copie => faire(async () => {
    dire('Vérification…');
    projets = await depot.lister();
    const connu = !copie && lien && projets.find(p => p.id === lien.id);
    if (connu && connu.version !== lien.version) {
      return choisir(`« ${connu.nom} » a été changé en ligne le ${quand(connu.date)}, peut-être sur un autre appareil. Remplacer efface ces changements.`, connu);
    }
    if (connu) return envoyer(connu);
    if (copie) { nom = libre(`${nom} (copie)`); return envoyer(null); }
    const pareil = projets.find(p => p.genre === genre && !p.jete && p.nom === nom);
    if (pareil) return choisir(`Un autre projet s'appelle déjà « ${nom} », du ${quand(pareil.date)}.`, pareil);
    return envoyer(null);
  });

  const rangee = p => {
    const l = element('div', 'rangee');
    const b = bouton('', () => {
      if (!peutOuvrir()) return;
      faire(async () => {
        const {octets: recus, nom: titre, lien: neuf} = await depot.lire(p.id, progres('Ouverture…'));
        await surOuvert(recus, titre, neuf);
        boite.close();
      });
    }, 'nom');
    b.append(element('b', '', p.nom), element('small', '', `${quand(p.date)}, ${taille(p.taille)}`));
    const changer = action => () => faire(async () => { await action(); await montrer(); });
    if (p.jete) {
      b.disabled = true;
      l.append(b, bouton('Reprendre', changer(() => depot.jeter(p.id, p.version, false)), 'discret'),
        bouton('Effacer', () => confirm(`Effacer « ${p.nom} » pour toujours ?`) && changer(() => depot.effacer(p.id, p.version))(), 'discret'));
    } else l.append(b, bouton('Jeter', changer(() => depot.jeter(p.id, p.version, true)), 'discret'));
    return l;
  };
  const montrer = async () => {
    dire('Chargement de la liste…');
    projets = await depot.lister();
    dire('');
    const elements = [];
    if (octets) {
      const actions = element('div', 'actions');
      actions.append(bouton(`Enregistrer « ${nom} »`, () => enregistrer(false), 'principal'));
      if (lien) actions.append(bouton('Enregistrer une copie', () => enregistrer(true)));
      elements.push(actions);
    }
    const miens = projets.filter(p => p.genre === genre), presents = miens.filter(p => !p.jete), jetes = miens.filter(p => p.jete);
    elements.push(...presents.map(rangee));
    if (!presents.length) elements.push(element('p', '', 'Aucun projet en ligne pour l\'instant.'));
    if (jetes.length) {
      const d = element('details');
      d.append(element('summary', '', `Corbeille (${jetes.length})`), ...jetes.map(rangee));
      elements.push(d);
    }
    const ailleurs = projets.filter(p => p.genre !== genre && !p.jete).length;
    const pied = element('p');
    if (ailleurs) {
      const l = element('a', '', `${ailleurs} projet${ailleurs > 1 ? 's' : ''} ${genre === 'blocs' ? 'en Python' : 'en blocs'}`);
      l.href = new URL(genre === 'blocs' ? '../../../python/?enligne' : '../../../editeur/editor.html?enligne', import.meta.url);
      l.target = '_blank';
      pied.append(l, ' ');
    }
    pied.append(bouton('Se déconnecter', () => {
      if (occupe) return;
      depot.debrancher();
      dire('');
      connecter();
    }, 'discret'));
    elements.push(pied);
    corps.replaceChildren(...elements);
    const premier = corps.querySelector('.principal');
    if (premier) premier.focus();
  };

  fermer.onclick = () => boite.close();
  boite.addEventListener('cancel', e => { if (occupe) e.preventDefault(); });
  // Les éditeurs ne doivent pas recevoir les touches tapées ici.
  boite.addEventListener('keydown', e => e.stopPropagation());
  boite.addEventListener('close', () => boite.remove());
  document.body.append(boite);
  boite.showModal();
  if (depot.compte) faire(async () => {
    try { await montrer(); } catch (e) {
      if (depot.compte) corps.replaceChildren(bouton('Réessayer', () => faire(montrer)));
      else connecter();
      throw e;
    }
  });
  else connecter();
};
