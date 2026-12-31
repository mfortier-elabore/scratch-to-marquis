// Un jeu tout en Python : le code, les images, les sons et le jeu qui roule à côté.
import {Editeur, demander, element, pret} from './editeur.js';
import * as projets from './projets.js';
import {appels, arrierePlans, changements, ecranDe, trouverCartes, trouverSprites} from './cartes.js';

const $ = id => document.getElementById(id);
const DEUX = n => String(n).padStart(2, '0');
let projet = null, cadre = null, minuterie = 0;

// ------------------------------------------------------------------- le code
const editeur = new Editeur($('code'), {
  panneau: $('panneau'),
  surChangement: () => {
    if (!projet) return;
    $('garde').textContent = '';
    clearTimeout(minuterie);
    minuterie = setTimeout(garder, 800);
  },
  surErreurs: async erreurs => {
    $('erreurs').replaceChildren(...erreurs.slice(0, 6).map(([ligne, , , grave, message]) => lien(`Ligne ${ligne} : ${message}`, ligne, grave)));
    montrerPlan();
  }
});
const lien = (texte, ligne, grave) => {
  const b = element('button', 'lien' + (grave ? ' grave' : ''), texte);
  b.onclick = () => editeur.allerA(ligne);
  return b;
};
const garder = async () => {
  clearTimeout(minuterie);
  if (!projet) return;
  projet.fichiers[projets.principal(projet)] = new TextEncoder().encode(editeur.code.replace(/\s*$/, '\n'));
  try {
    await projets.garder(projet);
    const d = new Date();
    $('garde').textContent = `Gardé dans ce navigateur à ${d.getHours()} h ${DEUX(d.getMinutes())}`;
  } catch (e) {
    $('garde').textContent = 'Le navigateur ne peut pas garder ce projet : utilise Enregistrer.';
  }
};
const montrerPlan = async () => {
  const plan = await demander('plan', editeur.code);
  if (!plan) return;
  $('plan').replaceChildren(...plan.map(([ligne, niveau, nom]) => {
    const b = lien(nom, ligne);
    b.classList.add('niveau' + niveau);
    return b;
  }));
};

// ------------------------------------------------------------ images et sons
const montrerFichiers = () => {
  $('fichiers').querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src));
  const debut = projet.nom + '/';
  $('fichiers').replaceChildren(...Object.keys(projet.fichiers).filter(c => /\.(png|jpe?g|gif|webp|bmp|wav|ogg|glb)$/i.test(c)).sort().map(chemin => {
    const court = chemin.slice(debut.length), l = element('div', 'fichier');
    const mettre = element('button', 'lien');
    mettre.title = `Écrire "${court}" dans le code`;
    if (/\.glb$/i.test(chemin)) mettre.append(element('span', 'note', '◆'));
    else if (!/\.(wav|ogg)$/i.test(chemin)) {
      const i = element('img');
      i.alt = '';
      i.src = URL.createObjectURL(new Blob([projet.fichiers[chemin]]));
      mettre.append(i);
    } else mettre.append(element('span', 'note', '♪'));
    mettre.append(court.split('/').pop());
    mettre.onclick = () => editeur.inserer(/\.glb$/i.test(court) ? `self.objet3d.modele("${court.slice(8, -4)}")` : `"${court}"`);
    const retirer = element('button', 'lien retirer', '✕');
    retirer.title = retirer.ariaLabel = `Retirer ${court}`;
    retirer.onclick = () => {
      const utile = editeur.code.includes(court) ? ' Le code s\'en sert encore.' : '';
      if (!confirm(`Retirer ${court} du projet ?${utile}`)) return;
      delete projet.fichiers[chemin];
      montrerFichiers();
      garder();
    };
    l.append(mettre, retirer);
    return l;
  }));
};
$('ajouter').onchange = async e => {
  for (const f of e.target.files) {
    const m = f.name.match(/^(.*)\.(\w+)$/), ext = m[2].toLowerCase(), son = /wav|ogg/.test(ext), modele = ext === 'glb';
    const nom = m[1].normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'fichier';
    const dossier = modele ? 'modeles' : son ? 'sons' : 'images';
    let court = `${dossier}/${nom}.${ext}`;
    for (let i = 2; projet.fichiers[`${projet.nom}/${court}`]; i++) court = `${dossier}/${nom}_${i}.${ext}`;
    projet.fichiers[`${projet.nom}/${court}`] = new Uint8Array(await f.arrayBuffer());
    if (modele) editeur.inserer(`self.objet3d.modele("${court.slice(8, -4)}")`);
    else if (son) editeur.inserer(`"${nom}": "${court}"`);
    else {
      const image = await createImageBitmap(f);
      editeur.inserer(`Costume("${nom}", "${court}", centre=(${image.width / 2}, ${image.height / 2})),`);
    }
  }
  e.target.value = '';
  montrerFichiers();
  garder();
};

// ------------------------------------------- la carte des murs et les niveaux
// La fenêtre est la même que dans l'éditeur de blocs.
const module = import(new URL('../../carte.mjs', import.meta.url).href);
let estUneCarte = () => false;
const mesurer = adresse => new Promise(oui => {
  const i = new Image();
  i.onload = () => oui([i.naturalWidth, i.naturalHeight]);
  i.onerror = () => oui([0, 0]);
  i.src = adresse;
});
const dessiner = async (nom, niveau = false) => {
  const {dessinerCarte} = await module;
  const avant = editeur.code, cartes = trouverCartes(avant, estUneCarte, niveau), fond = arrierePlans(avant);
  const choisie = nom || (cartes[0] || {}).nom || (niveau ? 'niveau' : 'carte'), murs = appels(avant).filter(a => a.niveau === niveau);
  const sprites = trouverSprites(avant);
  const adresses = [];
  const image = court => {
    const octets = projet.fichiers[`${projet.nom}/${court}`];
    if (octets) adresses.push(URL.createObjectURL(new Blob([octets])));
    return octets ? adresses.at(-1) : '';
  };
  const surLaCarte = await Promise.all(sprites.map(async s => {
    const adresse = image(s.fichier), [l, h] = await mesurer(adresse), k = s.taille / 100 / s.echelle;
    return {id: s.id, nom: s.nom, x: s.x, y: s.y, image: adresse,
      dessin: [-s.centre[0] * s.taille / 100, s.centre[1] * s.taille / 100, l * k, h * k]};
  }));
  const fonds = await Promise.all((fond ? fond.liste : []).map(async ({nom: n, fichier, centre: [cx, cy], echelle}) => {
    const adresse = image(fichier), [l, h] = await mesurer(adresse);
    return {nom: n, image: adresse, mesures: {largeur: l / echelle, hauteur: h / echelle, cx, cy}};
  }));
  const resultat = await dessinerCarte({
    ecran: niveau ? ecranDe(avant) : null, sprites: surLaCarte,
    cartes: cartes.map(({nom: n, rangees}) => ({nom: n, rangees})), choisie,
    taille: (murs.find(m => m.nom === choisie) || murs[0] || {}).taille, nomPython: true,
    arrierePlans: fonds
  });
  adresses.forEach(a => URL.revokeObjectURL(a));
  if (!resultat) return;
  if (resultat.ajouts.length && !fond) alert('Les nouvelles images sont dans le projet, mais je ne trouve pas la liste costumes de la classe Scene pour les y mettre.');
  const ajouts = resultat.ajouts.map(a => {
    const base = `images/${a.nom.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w-]+/g, '_').toLowerCase()}`;
    let fichier = `${base}.png`;
    for (let i = 2; projet.fichiers[`${projet.nom}/${fichier}`]; i++) fichier = `${base}_${i}.png`;
    projet.fichiers[`${projet.nom}/${fichier}`] = a.png;
    return {...a, fichier};
  });
  editeur.remplacer(changements(avant, cartes, resultat, ajouts, sprites));
  montrerFichiers();
  garder();
  const c = trouverCartes(editeur.code, estUneCarte, niveau).find(x => x.nom === Object.keys(resultat.cartes)[0]);
  if (c) editeur.allerA(c.ligne);
};
module.then(m => { estUneCarte = m.estUneCarte; });
editeur.liens(texte => {
  const lien = ({ligne, nom, niveau}) => ({ligne, texte: niveau ? 'Dessiner le niveau' : 'Dessiner la carte', args: [nom, niveau]});
  const niveaux = trouverCartes(texte, estUneCarte, true).filter(c => appels(texte).some(a => a.niveau && a.nom === c.nom));
  const cartes = trouverCartes(texte, estUneCarte).filter(c => !niveaux.some(n => n.nom === c.nom));
  return [...niveaux, ...cartes, ...appels(texte)].map(lien);
}, dessiner);
$('carte').onclick = () => dessiner();
$('niveau').onclick = () => dessiner('', true);

// -------------------------------------------------------------------- le jeu
const etat = texte => { $('etat').textContent = texte; $('etat').hidden = !texte; };
const arreter = () => {
  if (cadre) cadre.remove();
  cadre = null;
  $('arreter').disabled = true;
  etat('Appuie sur Jouer (F5).');
};
const jouer = async () => {
  if (!projet) return;
  await garder();
  if (cadre) cadre.remove();
  $('sortie').replaceChildren();
  $('arreter').disabled = false;
  etat('Chargement…');
  cadre = element('iframe');
  cadre.title = 'Jeu';
  cadre.allow = 'autoplay *; gamepad *; fullscreen *';
  cadre.sandbox = projets.ISOLE;
  cadre.src = '../web/jeu.html';
  $('scene').prepend(cadre);
};
const ecrire = (texte, classe) => {
  const colle = $('sortie').scrollHeight - $('sortie').scrollTop - $('sortie').clientHeight < 30;
  $('sortie').append(element('div', classe, texte));
  while ($('sortie').childElementCount > 300) $('sortie').firstChild.remove();
  if (colle) $('sortie').scrollTop = $('sortie').scrollHeight;
};
addEventListener('message', e => {
  if (!cadre || e.source !== cadre.contentWindow) return;
  const {quoi, valeur, ligne} = e.data;
  if (quoi === 'charge') cadre.contentWindow.postMessage({quoi: 'jouer', nom: projet.nom, fichiers: projet.fichiers, principal: projets.principal(projet)}, '*');
  if (quoi === 'piano') import(new URL('../../piano.mjs', import.meta.url).href).then(m => m.brancher(cadre));
  if (quoi === 'etat') etat(valeur);
  if (quoi === 'pret') { etat(''); cadre.focus(); }
  if (quoi === 'fini') etat('Partie terminée.');
  if (quoi === 'sortie') ecrire(valeur);
  if (quoi === 'erreur') {
    etat('Le jeu s\'est arrêté.\n' + valeur);
    ecrire(valeur, 'grave');
    if (ligne) editeur.allerA(ligne, valeur);
  }
});

// ------------------------------------------------------------ ouvrir, enregistrer
const montrer = p => {
  projet = p;
  arreter();
  document.title = `${p.cle} en Python`;
  $('nom').textContent = p.cle;
  $('origine').hidden = !p.origine;
  $('accueil').hidden = true;
  $('atelier').hidden = false;
  history.replaceState(null, '', '#' + encodeURIComponent(p.cle));
  editeur.ouvrir(new TextDecoder().decode(p.fichiers[projets.principal(p)]).replace(/\r\n/g, '\n'));
  montrerFichiers();
  montrerPlan();
};
const accueil = async message => {
  if (projet) await garder();
  projet = null;
  arreter();
  document.title = 'Marquis en Python';
  history.replaceState(null, '', location.pathname);
  $('message').textContent = message || '';
  $('atelier').hidden = true;
  $('accueil').hidden = false;
  const gardes = await projets.liste().catch(() => []);
  $('recents').hidden = !gardes.length;
  $('gardes').replaceChildren(...gardes.map(g => {
    const l = element('div', 'garde'), b = element('button', '', g.cle), x = element('button', 'lien retirer', '✕');
    b.onclick = async () => montrer(await projets.reprendre(g.cle));
    x.title = x.ariaLabel = `Effacer ${g.cle}`;
    x.onclick = async () => {
      if (!confirm(`Effacer « ${g.cle} » de ce navigateur ? S'il n'a pas été enregistré en fichier, il sera perdu.`)) return;
      await projets.effacer(g.cle);
      accueil();
    };
    l.append(b, element('span', '', new Date(g.date).toLocaleString('fr-CA', {dateStyle: 'medium', timeStyle: 'short'})), x);
    return l;
  }));
};
const ouvrir = async (nom, octets) => {
  try {
    if (projet) await garder();
    $('message').textContent = 'Ouverture…';
    const p = /\.sb3$/i.test(nom) ? await projets.convertir(nom, octets) : projets.lireZip(octets);
    montrer(await projets.reprendre(await projets.ajouter(p)));
  } catch (e) {
    accueil(e.message);
  }
};
const choisi = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) ouvrir(f.name, new Uint8Array(await f.arrayBuffer()));
};
// Les projets en ligne (web/enligne/config.js).
const enLigne = import('./enligne.js');
enLigne.catch(() => {}); // dit au moment du clic
const ouvrirEnLigne = async () => {
  if (projet) await garder();
  const m = await enLigne.catch(() => null);
  if (!m || !await m.disponible.catch(() => false)) return alert('Les projets en ligne n\'ont pas pu charger. Vérifie Internet, puis recharge la page avec Ctrl + Maj + R.');
  m.ouvrir({
    genre: 'python', nom: projet ? (projet.enligne || {}).nom || projet.cle : '', lien: projet && projet.enligne,
    octets: projet && (() => projets.compacter(projet)),
    surEnregistre: async (lien, nom) => {
      projet.enligne = {...lien, nom, empreinte: await projets.empreinte(projet)};
      await garder();
    },
    surOuvert: async (octets, nom, lien) => {
      const {cle, aCote} = await projets.recevoir(projets.lireZip(octets), lien, nom);
      montrer(await projets.reprendre(cle));
      if (aCote) $('garde').textContent = `« ${aCote} », dans ce navigateur, avait d'autres changements : il est gardé à part.`;
    }
  });
};
const enregistrer = async () => {
  await garder();
  projets.telecharger(await projets.ecrireZip(projet, true), `${projet.cle} en Python.zip`);
};
$('ouvrir').onchange = choisi;
$('fermer').onclick = () => accueil();
$('enregistrer').onclick = enregistrer;
for (const b of document.querySelectorAll('.enligne')) b.onclick = ouvrirEnLigne;
$('jouer').onclick = jouer;
$('arreter').onclick = () => { arreter(); editeur.monaco.focus(); };
$('plein').onclick = () => cadre && $('scene').requestFullscreen().then(() => cadre.focus());
$('origine').onclick = () => projets.telecharger(projet.origine, `${projet.cle}.sb3`, 'application/octet-stream');
$('pi').onclick = async () => {
  await garder();
  if (projets.en3D(projet.fichiers)) return ecrire('Ce jeu est en vraie 3D : il se joue ici, dans le navigateur. Le RetroPie n\'est pas assez puissant.');
  projets.telecharger(await projets.ecrireZip(projet), `${projet.cle} pour RetroPie.zip`);
  ecrire('Pour le RetroPie : décompresse le fichier dans retropie/roms/ports sur ta clé USB, branche-la dans le Pi, puis redémarre EmulationStation.');
};
for (const b of document.querySelectorAll('[data-exemple]')) {
  b.onclick = async () => ouvrir(b.dataset.exemple.split('/').pop(), new Uint8Array(await (await fetch(b.dataset.exemple)).arrayBuffer()));
}
editeur.raccourci('Ctrl+S', enregistrer);
editeur.raccourci('F5', jouer);
addEventListener('keydown', e => {
  if (!projet) return;
  if (e.key === 'F5') { e.preventDefault(); jouer(); }
  if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enregistrer(); }
});
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f && /\.(zip|sb3)$/i.test(f.name)) ouvrir(f.name, new Uint8Array(await f.arrayBuffer()));
});
document.addEventListener('visibilitychange', () => { if (document.hidden) garder(); });
pret.then(oui => { $('aide').textContent = oui ? '' : 'L\'aide n\'a pas pu charger. Le code reste utilisable.'; });

(async () => {
  const demande = new URLSearchParams(location.search).has('enligne'); // depuis l'éditeur de blocs
  const cle = decodeURIComponent(location.hash.slice(1));
  const p = cle && await projets.reprendre(cle).catch(() => null);
  if (p) montrer(p); else await accueil();
  if (demande) ouvrirEnLigne();
})();
