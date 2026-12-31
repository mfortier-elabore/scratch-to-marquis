// Les jeux tout en Python : leur fichier (le même .zip que pour le RetroPie),
// et leur copie gardée par le navigateur.
import {unzipSync, zipSync, strToU8, strFromU8} from 'fflate';

// Pour les cadres où roule un jeu : son code ne voit rien du reste du site.
export const ISOLE = 'allow-scripts allow-modals';

const SITE = new URL('../../../', import.meta.url);
const TEMPORAIRES = /(^|\/)(__pycache__|\.|marquis\.py$|musique\.zip$|vignette\.png$|lancer(\.sh)?$|journal\.txt$|mesure\.txt$|appareil\.txt$)/;

// Un projet : {nom, fichiers: {'casse_briques/images/x.png': octets}, origine}.
// Son code est dans nom/nom.py; origine est le .sb3 d'avant la bascule.
export const principal = projet => `${projet.nom}/${projet.nom}.py`;

export const lireZip = octets => {
  let contenu;
  try {
    contenu = unzipSync(octets);
  } catch (e) {
    throw new Error('Ce fichier .zip est illisible.');
  }
  const trouve = Object.keys(contenu).map(c => c.match(/^(.*\/)?(?!mes_jeux\/)([^/]+)\/\2\.py$/)).find(Boolean);
  if (!trouve) throw new Error('Ce fichier .zip ne contient pas un jeu en Python de Marquis.');
  const [, avant = '', nom] = trouve;
  const projet = {nom, fichiers: {}, origine: null};
  for (const [chemin, donnees] of Object.entries(contenu)) {
    if (chemin.endsWith('/') || !chemin.startsWith(avant)) continue;
    const c = chemin.slice(avant.length);
    if (c === `${nom}/blocs.sb3`) projet.origine = donnees;
    else if (c.startsWith(nom + '/') && !TEMPORAIRES.test(c)) projet.fichiers[c] = donnees;
  }
  return projet;
};

const avecMusique = fichiers => Object.entries(fichiers)
  .some(([chemin, donnees]) => chemin.endsWith('.py') && /\b(note|tambour|jouer_avec)\(/.test(strFromU8(donnees)));

// Le jeu complet, avec le moteur à jour. Décompressé dans roms/ports, il est prêt.
export const ecrireZip = async (projet, avecOrigine) => {
  const {nom, fichiers, origine} = projet;
  const prendre = async f => new Uint8Array(await (await fetch(new URL(f, SITE))).arrayBuffer());
  const [moteur, lancer, menu] = await Promise.all(['marquis.py', 'lancer', 'mes_jeux.py'].map(f => prendre('moteur/' + f)));
  const lanceur = nom => [strToU8(`#!/bin/bash\n# Lanceur RetroPie. En cas de problème : ${nom}/journal.txt\nbash "$(dirname "$0")/${nom}/lancer" ${nom}\n`), {os: 3, attrs: 0o100755 << 16}];
  const contenu = {
    [`${nom}.sh`]: lanceur(nom), ...fichiers, [`${nom}/marquis.py`]: moteur, [`${nom}/lancer`]: lancer,
    // Le menu commun de tous les jeux du dossier ports.
    'mes_jeux.sh': lanceur('mes_jeux'), 'mes_jeux/mes_jeux.py': menu, 'mes_jeux/marquis.py': moteur, 'mes_jeux/lancer': lancer
  };
  if (avecMusique(fichiers)) contenu[`${nom}/musique.zip`] = [await prendre('moteur/musique.zip'), {level: 0}];
  if (avecOrigine && origine) contenu[`${nom}/blocs.sb3`] = origine;
  return zipSync(contenu, {level: 6});
};

// Seulement ce qui est propre au projet : le moteur vient du site.
export const compacter = ({nom, fichiers, origine}) =>
  zipSync({...fichiers, ...(origine && {[`${nom}/blocs.sb3`]: origine})}, {level: 0});

export const telecharger = (octets, nom, type = 'application/zip') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([octets], {type}));
  a.download = nom;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

// La vraie 3D ne se joue que dans le navigateur (la même règle que web/jeu.html).
export const en3D = fichiers => Object.entries(fichiers).some(([chemin, f]) => /\.py$/.test(chemin) && /\b(scene3d|objet3d)\b/.test(typeof f === 'string' ? f : new TextDecoder().decode(f)));

// Traduit un .sb3 en projet Python. Le .sb3 n'est pas changé.
export const convertir = (nomFichier, octets) => new Promise((oui, non) => {
  const cadre = document.createElement('iframe');
  cadre.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;border:0';
  cadre.title = 'Traduction';
  const finir = action => { removeEventListener('message', recevoir); cadre.remove(); action(); };
  const recevoir = e => {
    if (e.source !== cadre.contentWindow) return;
    const {quoi, valeur} = e.data;
    if (quoi === 'charge') cadre.contentWindow.postMessage({quoi: 'jouer', nom: nomFichier, projet: octets, exporter: true, versPython: true}, '*');
    if (quoi === 'erreur') finir(() => non(new Error(valeur)));
    if (quoi === 'zip') finir(() => oui({...lireZip(valeur), origine: octets}));
  };
  addEventListener('message', recevoir);
  cadre.sandbox = ISOLE;
  cadre.src = new URL('web/jeu.html', SITE);
  document.body.append(cadre);
});

// ------------------------------------------------------- gardés par le navigateur
const base = () => new Promise((oui, non) => {
  const r = indexedDB.open('marquis', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('projets', {keyPath: 'cle'});
  r.onsuccess = () => oui(r.result);
  r.onerror = () => non(r.error);
});
const faire = async (mode, action) => {
  const b = await base();
  return new Promise((oui, non) => {
    const t = b.transaction('projets', mode), r = action(t.objectStore('projets'));
    t.oncomplete = () => { b.close(); oui(r.result); };
    t.onerror = t.onabort = () => { b.close(); non(t.error); };
  });
};
export const garder = projet => faire('readwrite', s => s.put({...projet, date: Date.now()}));
export const reprendre = cle => faire('readonly', s => s.get(cle));
export const effacer = cle => faire('readwrite', s => s.delete(cle));
export const liste = async () => (await faire('readonly', s => s.getAll()))
  .map(({cle, nom, date}) => ({cle, nom, date})).sort((a, b) => b.date - a.date);
// Un nouveau projet n'écrase jamais celui du même nom.
export const ajouter = async projet => {
  const prises = new Set((await liste()).map(p => p.cle));
  let cle = projet.nom;
  for (let i = 2; prises.has(cle); i++) cle = `${projet.nom} (${i})`;
  await garder({...projet, cle});
  return cle;
};
export const empreinte = async ({fichiers}) => {
  const tout = zipSync(Object.fromEntries(Object.entries(fichiers).sort(([a], [b]) => (a < b ? -1 : 1))), {level: 0, mtime: '2026-01-01'});
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', tout))].join();
};
// Un projet venu de la base en ligne remplace sa copie d'ici, sauf si elle a
// été changée depuis : les deux sont alors gardés.
export const recevoir = async (projet, lien, nom) => {
  const enligne = {...lien, nom, empreinte: await empreinte(projet)};
  const ici = (await faire('readonly', s => s.getAll())).filter(p => p.enligne && p.enligne.id === lien.id);
  for (const p of ici) {
    if (await empreinte(p) !== p.enligne.empreinte) continue;
    await garder({...projet, cle: p.cle, enligne});
    return {cle: p.cle};
  }
  return {cle: await ajouter({...projet, enligne}), aCote: ici.length ? ici[0].cle : null};
};
export const adresse = cle => new URL('python/#' + encodeURIComponent(cle), SITE).href;
