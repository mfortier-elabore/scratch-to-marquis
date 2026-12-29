// L'éditeur de carte : on y peint, case par case, les murs de la vue 3D ou un
// niveau en tuiles vu de côté. Il sert à l'éditeur de blocs
// (extension/marquis.js) et à la page Python.
//
// Une carte est une liste de rangées de texte, une lettre ou un chiffre par
// case. L'image du mur « 1 » est l'arrière-plan « mur 1 » ou « mur 1 brique »,
// celle de la tuile « 1 » est « tuile 1 solide herbe » :
// ce fichier s'occupe de ces noms pour que personne n'ait à les connaître.

const PASSAGE = ' ', MAX = 64;
const SIGNES = [...'123456789abcdefghijklmnopqrstuvwxyz!$%&*+=?@~'];
const TEINTES = ['#b05c4a', '#5c7ab0', '#68965c', '#b49650', '#8c64a0', '#828282']; // comme marquis.Vue3D
const vide = c => c === undefined || ' .0'.includes(c);
const teinte = signe => TEINTES[((signe.charCodeAt(0) - 49) % 6 + 6) % 6];

/** Le mur que montre un arrière-plan : {signe, nom}, ou null. */
export const lireMur = nom => {
  const m = nom.match(/^mur (\S)(?: (.+))?$/i);
  return m && {signe: m[1].toLowerCase(), nom: m[2] || nom};
};

const GENRES = {solide: 'on ne passe pas', plateforme: 'on y monte par-dessous', décor: 'on passe devant'};
/** La tuile que montre un arrière-plan : {signe, genre, nom}, ou null. */
export const lireTuile = nom => {
  const m = nom.match(/^tuile (\S)(?: (solide|plateforme|décor))?(?: (.+))?$/i);
  return m && {signe: m[1].toLowerCase(), genre: (m[2] || 'solide').toLowerCase(), nom: m[3] || nom};
};

/** Vrai si ces rangées ressemblent à une carte. */
export const estUneCarte = rangees => rangees.length > 2 && rangees[0].length > 2 &&
  rangees.every(r => r.length === rangees[0].length) && rangees.some(r => /(.)\1\1/.test(r)) && rangees.some(r => /[^\d.-]/.test(r));

export const carteVide = (signe, largeur = 13, hauteur = 9) => Array.from({length: hauteur}, (_, l) =>
  l % (hauteur - 1) ? signe + PASSAGE.repeat(largeur - 2) + signe : signe.repeat(largeur));

// ------------------------------------------------------- les matériaux fournis
const COTE = 64;
const hasard = graine => () => ((graine = Math.imul(graine ^ graine >>> 15, 1 | graine) + 0x6D2B79F5 | 0) >>> 0) / 2 ** 32;
const couleur = (r, v, b, n = 0) => `rgb(${[r, v, b].map(c => Math.max(0, Math.min(255, Math.round(c + n)))).join()})`;
const rangs = (d, de, base, joint, haut, large, ecart) => {
  d.fillStyle = joint;
  d.fillRect(0, 0, COTE, COTE);
  for (let l = 0; l < COTE / haut; l++) {
    const tons = Array.from({length: COTE / large}, () => de() * ecart - ecart / 2);
    for (let c = -1; c < COTE / large; c++) {
      const n = tons[(c + tons.length) % tons.length], x = c * large + l % 2 * large / 2 + 1, y = l * haut + 1; // le bord droit rejoint le gauche
      d.fillStyle = couleur(...base, n);
      d.fillRect(x, y, large - 2, haut - 2);
      d.fillStyle = couleur(...base, n + 22);
      d.fillRect(x, y, large - 2, 1);
    }
  }
};
const MATERIAUX = {
  brique: (d, de) => rangs(d, de, [150, 82, 66], '#46302c', 8, 16, 28),
  pierre: (d, de) => {
    rangs(d, de, [118, 122, 130], '#3e424c', 16, 32, 34);
    for (let i = 0; i < 160; i++) {
      d.fillStyle = couleur(118, 122, 130, de() * 60 - 40);
      d.fillRect(de() * COTE | 0, de() * COTE | 0, 1, 1);
    }
  },
  bois: (d, de) => {
    for (let p = 0; p < 4; p++) {
      const n = de() * 26 - 13;
      for (let x = 0; x < 16; x++) {
        d.fillStyle = couleur(142, 98, 56, n + (x ? Math.sin(x * 1.7 + p * 2) * 9 + de() * 8 : -70));
        d.fillRect(p * 16 + x, 0, 1, COTE);
      }
      d.fillStyle = '#3a2614';
      for (const y of [6, 57]) d.fillRect(p * 16 + 8, y, 2, 2);
    }
  },
  métal: (d, de) => {
    for (let y = 0; y < COTE; y++) {
      d.fillStyle = couleur(132, 142, 152, 18 - y % 32 + de() * 8);
      d.fillRect(0, y, COTE, 1);
    }
    d.fillStyle = '#4a525c';
    for (const v of [0, 32]) { d.fillRect(0, v, COTE, 2); d.fillRect(v, 0, 2, COTE); }
    for (let i = 0; i < 16; i++) {
      const x = i % 4 * 16 + (i % 2 ? 11 : 5), y = (i >> 2) * 16 + ((i >> 2) % 2 ? 11 : 5);
      d.fillStyle = '#5b646e'; d.fillRect(x, y, 3, 3);
      d.fillStyle = '#d4dbe2'; d.fillRect(x, y, 2, 2);
    }
  },
  haie: (d, de) => {
    d.fillStyle = '#1f4a26';
    d.fillRect(0, 0, COTE, COTE);
    for (let i = 0; i < 700; i++) {
      d.fillStyle = couleur(58, 118, 52, de() * 70 - 40);
      d.fillRect(de() * COTE | 0, de() * COTE | 0, 3, 2);
    }
  },
  carreaux: (d, de) => {
    for (let i = 0; i < 16; i++) {
      const x = i % 4 * 16, y = (i >> 2) * 16, clair = (i + (i >> 2)) % 2;
      d.fillStyle = clair ? couleur(224, 226, 230, de() * 10) : couleur(62, 104, 150, de() * 14);
      d.fillRect(x, y, 16, 16);
      d.fillStyle = 'rgba(255,255,255,.35)'; d.fillRect(x + 1, y + 1, 13, 1);
      d.fillStyle = 'rgba(0,0,0,.35)'; d.fillRect(x, y + 15, 16, 1); d.fillRect(x + 15, y, 1, 16);
    }
  }
};
// Les tuiles des niveaux, dans un carré de 40 par 40 : [genre, dessin].
const HERBE = '#4aa548', TERRE = [134, 92, 58];
const points = (d, de, base, n, haut = 0) => {
  for (let i = 0; i < n; i++) {
    d.fillStyle = couleur(...base, de() * 44 - 30);
    d.fillRect(2 * (de() * 19 | 0), haut + 2 * (de() * (39 - haut) / 2 | 0), 4, 2);
  }
};
const rond = (d, c, ...ronds) => {
  d.fillStyle = c;
  for (const [x, y, rx, ry = rx] of ronds) { d.beginPath(); d.ellipse(x, y, rx, ry, 0, 0, 7); d.fill(); }
};
const comme = nom => (d, de, cote) => d.drawImage(fourni(nom), 0, 0, 40, 40);
const terre = (d, de) => { d.fillStyle = couleur(...TERRE); d.fillRect(0, 0, 40, 40); points(d, de, TERRE, 34); };
const TUILES = {
  herbe: ['solide', (d, de) => {
    terre(d, de);
    d.fillStyle = HERBE;
    d.fillRect(0, 0, 40, 9);
    for (let x = 0; x < 40; x += 4) d.fillRect(x, 9, 4, 2 + 2 * (de() * 4 | 0));
    d.fillStyle = '#7ccb62'; d.fillRect(0, 0, 40, 3);
  }],
  terre: ['solide', terre], pierre: ['solide', comme('pierre')], brique: ['solide', comme('brique')], bois: ['solide', comme('bois')],
  neige: ['solide', (d, de) => {
    d.fillStyle = '#8fa9c4'; d.fillRect(0, 0, 40, 40); points(d, de, [143, 169, 196], 26);
    d.fillStyle = '#fff'; d.fillRect(0, 0, 40, 10);
    for (let x = 0; x < 40; x += 8) d.fillRect(x, 10, 8, 2 + 2 * (de() * 3 | 0));
  }],
  planche: ['plateforme', d => {
    d.fillStyle = '#8f6238'; d.fillRect(0, 0, 40, 12);
    d.fillStyle = '#b98650'; d.fillRect(0, 0, 40, 4);
    d.fillStyle = '#5d3d20'; d.fillRect(0, 10, 40, 2); d.fillRect(19, 0, 2, 12);
    for (const x of [6, 32]) d.fillRect(x, 5, 2, 2);
  }],
  corniche: ['plateforme', d => {
    d.fillStyle = '#7d828c'; d.fillRect(0, 0, 40, 10); d.fillRect(4, 10, 32, 4);
    d.fillStyle = '#b4bac4'; d.fillRect(0, 0, 40, 3);
    d.fillStyle = '#565b66'; d.fillRect(0, 8, 40, 2); d.fillRect(12, 3, 2, 5); d.fillRect(27, 3, 2, 5);
  }],
  nuage: ['décor', d => { rond(d, '#dfeaf4', [10, 25, 9, 7], [21, 22, 11, 11], [31, 26, 8, 6]); rond(d, '#fff', [10, 23, 8, 6], [21, 19, 10, 10], [31, 24, 7, 5]); }],
  buisson: ['décor', (d, de) => {
    rond(d, '#2f7a3a', [10, 32, 10, 9], [21, 27, 12, 14], [31, 32, 9, 9]);
    rond(d, '#46a04a', [11, 29, 6, 5], [21, 22, 8, 7], [31, 29, 5, 5]);
    d.clearRect(0, 40, 40, 9);
    rond(d, '#d8434e', [14, 33, 2], [24, 28, 2], [31, 35, 2]);
  }],
  fleurs: ['décor', d => {
    for (const [x, y, c] of [[8, 24, '#f2c230'], [20, 18, '#e8588a'], [32, 26, '#f4f4f8']]) {
      d.fillStyle = '#3f8f40'; d.fillRect(x - 1, y, 2, 40 - y); d.fillRect(x + 1, y + 9, 4, 2);
      rond(d, c, [x - 3, y, 3], [x + 3, y, 3], [x, y - 3, 3], [x, y + 3, 3]);
      rond(d, '#b8641c', [x, y, 2]);
    }
  }],
  clôture: ['décor', d => {
    for (const y of [20, 30]) { d.fillStyle = '#a87c4c'; d.fillRect(0, y, 40, 4); d.fillStyle = '#7a5530'; d.fillRect(0, y + 3, 40, 1); }
    for (const x of [6, 26]) { d.fillStyle = '#c0935c'; d.fillRect(x, 13, 8, 27); d.fillStyle = '#7a5530'; d.fillRect(x + 6, 13, 2, 27); }
  }],
  panneau: ['décor', d => {
    d.fillStyle = '#7a5530'; d.fillRect(17, 20, 6, 20);
    d.fillStyle = '#c0935c'; d.fillRect(3, 6, 34, 17);
    d.fillStyle = '#5d3d20'; d.fillRect(3, 21, 34, 2); d.fillRect(9, 13, 14, 4);
    d.beginPath(); d.moveTo(22, 8); d.lineTo(31, 15); d.lineTo(22, 21.5); d.fill();
  }],
  lave: ['décor', (d, de) => {
    d.fillStyle = '#d8431c'; d.fillRect(0, 12, 40, 28);
    d.fillStyle = '#ffb02e'; for (let x = 0; x < 40; x += 8) d.fillRect(x, 10 + x / 8 % 2 * 4, 8, 6);
    points(d, de, [240, 120, 40], 14, 20);
  }]
};
const toile = (l, h) => Object.assign(document.createElement('canvas'), {width: l, height: h});
const fourni = nom => {
  const t = toile(COTE, COTE);
  MATERIAUX[nom](t.getContext('2d'), hasard(7));
  return t;
};
// À la taille d'une case : le jeu n'a rien à réduire, et l'image reste nette.
const tuileFournie = (nom, cote) => {
  const t = toile(cote, cote), d = t.getContext('2d');
  d.scale(cote / 40, cote / 40);
  TUILES[nom][1](d, hasard(7));
  return t;
};
const enPng = async t => new Uint8Array(await (await new Promise(oui => t.toBlob(oui, 'image/png'))).arrayBuffer());

/** Un ciel et un sol, pour l'arrière-plan d'une première carte. */
export const horizon = async (l, h) => {
  const t = toile(l, h), d = t.getContext('2d');
  for (const [y, haut, bas] of [[0, '#4f8fd0', '#cfe6f5'], [h / 2, '#4a4038', '#8f7c66']]) {
    const g = d.createLinearGradient(0, y, 0, y + h / 2);
    g.addColorStop(0, haut); g.addColorStop(1, bas);
    d.fillStyle = g;
    d.fillRect(0, y, l, Math.ceil(h / 2));
  }
  return {png: await enPng(t), largeur: l, hauteur: h};
};

/** Un ciel et des collines, pour l'arrière-plan d'un premier niveau. */
export const ciel = async (l, h) => {
  const t = toile(l, h), d = t.getContext('2d'), g = d.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#6db3ea'); g.addColorStop(1, '#d9effb');
  d.fillStyle = g;
  d.fillRect(0, 0, l, h);
  for (const [x, y, rx, ry, c] of [[0.12, 1, 0.3, 0.36, '#a9cfe0'], [0.75, 1, 0.42, 0.44, '#a9cfe0'], [0.45, 1.05, 0.36, 0.3, '#93c2c8'], [1, 1.05, 0.25, 0.28, '#93c2c8']]) rond(d, c, [x * l, y * h, rx * l, ry * h]);
  return {png: await enPng(t), largeur: l, hauteur: h};
};
const niveauVide = (sol, planche, largeur, hauteur) => Array.from({length: hauteur}, (_, l) =>
  l === hauteur - 1 ? sol.repeat(largeur) : planche && l === hauteur - 4 ? (PASSAGE.repeat(7) + planche.repeat(3)).padEnd(largeur) : PASSAGE.repeat(largeur));

const charger = src => new Promise(oui => {
  const i = new Image();
  i.onload = () => oui(i);
  i.onerror = () => oui(null);
  i.src = src;
});
// Une photo devient un carré de mur : le centre, à une taille que le Pi aime.
const enCarre = image => {
  const l = image.naturalWidth || image.width, h = image.naturalHeight || image.height, c = Math.min(l, h), t = toile(COTE, COTE), d = t.getContext('2d');
  d.imageSmoothingQuality = 'high';
  d.drawImage(image, (l - c) / 2, (h - c) / 2, c, c, 0, 0, COTE, COTE);
  return t;
};

const opaque = t => t.getContext('2d').getImageData(0, 0, t.width, t.height).data.every((v, i) => i % 4 !== 3 || v > 200);
// Le rectangle de ce qu'on voit : [gauche, haut, droite, bas], ou null si l'image est vide.
const visible = image => {
  const l = image.naturalWidth || image.width, h = image.naturalHeight || image.height, d = toile(l, h).getContext('2d');
  d.drawImage(image, 0, 0);
  const pixels = d.getImageData(0, 0, l, h).data;
  let [g, haut, droite, bas] = [l, h, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < l; x++) {
      if (!pixels[(y * l + x) * 4 + 3]) continue;
      g = Math.min(g, x); droite = Math.max(droite, x + 1); haut = Math.min(haut, y); bas = y + 1;
    }
  }
  return bas ? [g, haut, droite, bas] : null;
};
// L'éditeur d'images de Scratch rogne ce qui est transparent. Le centre du
// costume, lui, reste au centre de la case : on la retrouve à partir de lui.
const enCase = (image, {largeur, hauteur, cx, cy}, cote, coteDuJeu = 2 * Math.max(cx, cy, largeur - cx, hauteur - cy)) => {
  const t = toile(cote, cote), d = t.getContext('2d'), k = cote / coteDuJeu;
  d.imageSmoothingEnabled = (image.naturalWidth || image.width) > largeur * k;
  d.imageSmoothingQuality = 'high';
  d.drawImage(image, (coteDuJeu / 2 - cx) * k, (coteDuJeu / 2 - cy) * k, largeur * k, hauteur * k);
  return t;
};
/**
 * Fait une tuile, ou un mur, d'un costume qui sort de l'éditeur d'images.
 * mesures : {largeur, hauteur, cx, cy} en pas; neuf : dessiné à n'importe quelle grandeur.
 * Renvoie une toile de cote par cote, ou null si le dessin est vide.
 */
export const cadrer = async (adresse, mesures, cote, {neuf = false, mur = false} = {}) => {
  const image = await charger(adresse), vu = image && image.width && visible(image);
  if (!vu) return null;
  const k = mesures.largeur / image.naturalWidth, x = cote / 2 - mesures.cx, y = cote / 2 - mesures.cy;
  const dedans = x + vu[2] * k > 1 && y + vu[3] * k > 1 && x + vu[0] * k < cote - 1 && y + vu[1] * k < cote - 1;
  let t;
  if (dedans && !neuf) t = enCase(image, mesures, cote, cote); // ce qui dépasse est coupé
  else { // pas encore de case : on le met à sa grandeur
    const rogne = toile(vu[2] - vu[0], vu[3] - vu[1]);
    rogne.getContext('2d').drawImage(image, -vu[0], -vu[1]);
    t = mur ? enCarre(rogne) : enTuile(rogne, cote);
  }
  if (mur) { // un mur n'a pas de trous
    const d = t.getContext('2d');
    d.globalCompositeOperation = 'destination-over';
    d.fillStyle = '#808080';
    d.fillRect(0, 0, t.width, t.height);
  }
  return t;
};
// Une image découpée entre au complet dans la case, posée en bas.
const enTuile = (image, cote) => {
  const t = toile(cote, cote), d = t.getContext('2d'), carre = enCarre(image);
  d.imageSmoothingQuality = 'high';
  if (opaque(carre)) { d.drawImage(carre, 0, 0, cote, cote); return t; }
  const l = image.naturalWidth || image.width, h = image.naturalHeight || image.height, k = cote / Math.max(l, h);
  d.imageSmoothingEnabled = k < 1;
  d.drawImage(image, (cote - l * k) / 2, cote - h * k, l * k, h * k);
  return t;
};

// ------------------------------------------------------------------ la fenêtre
const STYLE = `
:host { --fond: #f6f3ee; --carte: #fff; --encre: #2a2130; --doux: #6b6072; --trait: #ddd5cc; --prune: #7a3b69; --sol: #efe9df; --grille: #d8cfc3; --ciel: #cfe7f7; --quadrillage: rgba(30, 60, 90, .16); }
@media (prefers-color-scheme: dark) { :host { --fond: #28222d; --carte: #1c1820; --encre: #f1ebf2; --doux: #b5a9ba; --trait: #443b4a; --prune: #c583b2; --sol: #37303d; --grille: #4a414f; --ciel: #35506a; --quadrillage: rgba(255, 255, 255, .13); } }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
dialog { padding: 0; border: 0; border-radius: 12px; width: min(96vw, 1120px); height: min(94vh, 800px); overflow: hidden; background: var(--fond); color: var(--encre); font: 15px/1.4 system-ui, sans-serif; }
dialog::backdrop { background: rgba(20, 14, 24, .55); }
main { height: 100%; display: grid; grid-template: auto minmax(0, 1fr) auto / 220px minmax(0, 1fr); }
header, footer { grid-column: 1 / -1; display: flex; gap: 8px 12px; align-items: center; padding: 10px 14px; flex-wrap: wrap; }
header { border-bottom: 1px solid var(--trait); }
footer { border-top: 1px solid var(--trait); justify-content: space-between; min-height: 46px; }
h1 { font-size: 17px; margin: 0; }
.pousse { flex: 1; }
button, select, .bouton { font: inherit; color: inherit; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--trait); background: var(--carte); cursor: pointer; }
button:hover, .bouton:hover { border-color: var(--encre); }
button:disabled { opacity: .45; cursor: default; }
button:focus-visible, select:focus-visible, canvas:focus-visible, .bouton:focus-within, input:focus-visible { outline: 3px solid var(--prune); outline-offset: 1px; }
.principal { background: var(--prune); border-color: var(--prune); color: var(--fond); font-weight: 600; }
aside { overflow: auto; padding: 10px; border-right: 1px solid var(--trait); }
h2 { font-size: 13px; color: var(--doux); margin: 0 4px 6px; font-weight: 600; }
.materiau { display: flex; gap: 10px; align-items: center; width: 100%; text-align: left; padding: 5px; margin-bottom: 4px; border: 2px solid transparent; background: none; overflow-wrap: anywhere; }
.materiau[aria-pressed=true] { border-color: var(--prune); background: var(--carte); font-weight: 600; }
.materiau canvas { width: 44px; height: 44px; border-radius: 4px; flex: none; image-rendering: pixelated; }
#palette h2 { margin: 10px 4px 2px; color: var(--encre); }
#palette h2 small { font-weight: 400; color: var(--doux); display: block; }
.niveau .materiau { padding: 3px 5px; margin-bottom: 1px; }
.niveau .materiau canvas { width: 34px; height: 34px; }
.niveau .materiau canvas, .niveau .choix canvas { background: var(--ciel); }
#genre { display: grid; gap: 4px; margin: 10px 4px 0; font-size: 13px; color: var(--doux); }
#genre select { color: var(--encre); font-size: 14px; }
.outils input { font: inherit; color: inherit; width: 68px; padding: 4px 6px; border-radius: 8px; border: 1px solid var(--trait); background: var(--carte); }
.gestes { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 10px 4px 0; }
.gestes button { padding: 5px 4px; font-size: 14px; }
.gestes button:only-child, .gestes [hidden] + button { grid-column: 1 / -1; }
#planche { width: min(94vw, 860px); height: auto; max-height: 92vh; padding: 16px; }
#planche[open] { display: grid; gap: 12px; grid-template-rows: auto auto minmax(0, 1fr) auto; }
#planche p { margin: 0; }
#planche input { font: inherit; color: inherit; width: 72px; padding: 4px 6px; border-radius: 8px; border: 1px solid var(--trait); background: var(--carte); }
#planche .vue { overflow: auto; background: var(--sol); border-radius: 6px; padding: 10px; }
#planche .vue canvas { display: block; cursor: pointer; touch-action: manipulation; }
#planche .rang { display: flex; gap: 8px 14px; align-items: center; flex-wrap: wrap; }
.ajouter { width: 100%; margin-top: 6px; }
.choix { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; padding-top: 10px; border-top: 1px solid var(--trait); }
.choix button { padding: 5px; display: grid; gap: 4px; justify-items: center; font-size: 13px; overflow-wrap: anywhere; }
.choix canvas { width: 56px; height: 56px; image-rendering: pixelated; border-radius: 4px; }
.choix .bouton { grid-column: 1 / -1; text-align: center; font-size: 14px; }
.bouton input { position: absolute; opacity: 0; width: 1px; height: 1px; }
section { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.outils { display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 10px 14px; align-items: center; }
.outils > div { display: flex; gap: 4px; align-items: center; }
.outils button { padding: 4px 10px; }
.outils button[aria-pressed=true] { border-color: var(--prune); box-shadow: inset 0 0 0 1px var(--prune); font-weight: 600; }
.outils output { min-width: 26px; text-align: center; font-variant-numeric: tabular-nums; }
.plan { flex: 1; min-height: 0; overflow: auto; padding: 4px 14px 14px; display: grid; place-items: safe center; }
.niveau .plan { justify-items: safe start; }
.plan canvas { touch-action: none; cursor: crosshair; border-radius: 4px; display: block; }
#etat { color: var(--doux); font-size: 14px; }
#etat.alerte { color: var(--encre); font-weight: 600; }
label.case { display: flex; gap: 8px; align-items: center; cursor: pointer; }
@media (max-width: 640px) { main { grid-template-columns: 116px minmax(0, 1fr); } .materiau { flex-direction: column; text-align: center; } .choix { grid-template-columns: 1fr; } }`;
const PAGE = `<dialog aria-labelledby="titre"><main>
<header><h1 id="titre">Carte des murs</h1><select id="cartes" aria-label="Quelle carte"></select><span class="pousse"></span>
<button id="annuler">Annuler</button><button id="termine" class="principal">Terminé</button></header>
<aside><h2>Peindre avec</h2><div id="palette"></div><label id="genre">Cette tuile est
<select><option value="solide">solide</option><option value="plateforme">une plateforme</option><option value="décor">du décor</option></select></label><div id="gestes" class="gestes"><button id="modifier" title="Dans l'éditeur d'images de Scratch">Modifier</button><button id="exporter" title="L'image PNG de cette case">Exporter</button></div><button id="ajouter" class="ajouter" aria-expanded="false">Ajouter un matériau</button><div id="choix" class="choix" hidden></div></aside>
<section><div class="outils">
<div><button id="pinceau" aria-pressed="true" title="Peins au clic, ou en glissant. Le clic droit efface.">Pinceau</button><button id="remplir" aria-pressed="false" title="Remplit toute la zone d'un clic">Remplir</button></div>
<div><button id="defaire" title="Ctrl+Z">Défaire</button><button id="refaire" title="Ctrl+Y">Refaire</button></div>
<div class="murs">Largeur <button data-taille="-1,0" aria-label="Moins large" title="Moins large, des deux côtés à la fois">−</button><output id="largeur"></output><button data-taille="1,0" aria-label="Plus large" title="Plus large, des deux côtés à la fois">+</button></div>
<div class="murs">Hauteur <button data-taille="0,-1" aria-label="Moins haute" title="Moins haute, des deux côtés à la fois">−</button><output id="hauteur"></output><button data-taille="0,1" aria-label="Plus haute" title="Plus haute, des deux côtés à la fois">+</button></div>
<label class="case tuiles" title="Les cases s'ajoutent à droite">Largeur <input id="colonnes" type="number" min="3" max="300"></label>
<label class="case tuiles" title="Les cases s'ajoutent en haut">Hauteur <input id="rangees" type="number" min="3" max="64"></label>
</div><div class="plan"><canvas id="plan" tabindex="0" role="application" aria-label="La carte vue d'en haut. Les flèches changent de case, la barre d'espace peint."></canvas></div></section>
<footer><span id="etat" role="status"></span><label class="case" id="aider"><input type="checkbox" checked> <span></span></label></footer>
</main></dialog>
<dialog id="planche" aria-labelledby="titre-planche"><h1 id="titre-planche">Découper une planche</h1>
<div class="rang"><label>Côté d'une case, en pixels <input id="pas" type="number" min="4" max="512"></label>
<label>Nom <input id="nom-planche" style="width: 150px"></label><button id="toutes">Tout choisir</button></div>
<div class="vue"><canvas id="cases" aria-label="Clique sur les cases à garder"></canvas></div>
<div class="rang"><span id="compte" role="status"></span><span class="pousse"></span><button id="laisser">Annuler</button><button id="garder" class="principal">Ajouter</button></div></dialog>`;

let ouverte = false;

/**
 * Ouvre la fenêtre. Renvoie null si la personne annule, sinon ce qui a changé :
 * {cartes: {nom: rangées}, ajouts: [{signe, nom, png, largeur, hauteur}], renoms: [{nom, nouveau}],
 *  sprites: [{id, x, y}], aider}
 *
 * cartes : [{nom, rangees}]; choisie : le nom de celle à montrer (créée au besoin)
 * taille : le côté d'une case, en pas
 * arrierePlans : [{nom, image}] ceux de la scène, murs compris; image est une adresse
 * sprites : [{id, nom, x, y, image}] à montrer sur la carte; pour un niveau, aussi
 *   dessin: [x, y, largeur, hauteur], l'image à partir du sprite
 * ecran : [largeur, hauteur] de la scène pour un niveau en tuiles, null pour des murs
 * nomPython : les noms de cartes sont des variables Python
 * atelier : vrai si l'éditeur d'images de Scratch est là. Le résultat peut alors avoir
 *   editer: {nom, neuf}, l'arrière-plan à y ouvrir, et reprise, à redonner pour continuer ensuite
 * aider : le texte d'une case à cocher, pour commencer un projet
 */
export const dessinerCarte = async ({cartes, choisie, taille = 40, arrierePlans, sprites = [], aider = '', nomPython = false, ecran = null, atelier = false, reprise = null}) => {
  if (ouverte) return null;
  ouverte = true;
  const hote = document.createElement('div');
  const racine = hote.attachShadow({mode: 'open'});
  racine.innerHTML = `<style>${STYLE}</style>${PAGE}`;
  const $ = id => racine.getElementById(id);
  const boite = racine.querySelector('dialog');
  const mot = ecran ? 'niveau' : 'carte', lire = ecran ? lireTuile : lireMur;
  taille = Math.max(4, Math.round(taille));
  boite.classList.toggle('niveau', !!ecran);
  for (const e of racine.querySelectorAll(ecran ? '.murs' : '.tuiles, #genre')) e.hidden = true;
  if (ecran) {
    $('titre').textContent = 'Niveau';
    $('cartes').setAttribute('aria-label', 'Quel niveau');
    $('ajouter').textContent = 'Ajouter une tuile';
    $('plan').setAttribute('aria-label', 'Le niveau vu de côté. Les flèches changent de case, la barre d\'espace peint.');
  }

  // --- les matériaux : ceux de la scène, puis les signes de la carte qui n'ont pas d'image
  const materiaux = new Map(), ajouts = [], autres = [];
  const avecImage = await Promise.all(arrierePlans.map(async a => {
    const img = await charger(a.image), m = a.mesures;
    const rogne = img && img.width && m && lire(a.nom) && Math.abs(2 * m.cx - m.largeur) + Math.abs(2 * m.cy - m.hauteur) + Math.abs(m.largeur - m.hauteur) > 1;
    return {...a, img: rogne ? enCase(img, m, ecran ? taille : COTE) : img};
  }));
  const commun = avecImage.find(a => a.nom.toLowerCase() === 'mur');
  for (const a of avecImage) {
    const m = lire(a.nom);
    if (m && !materiaux.has(m.signe)) materiaux.set(m.signe, {nom: m.nom, img: a.img, genre: m.genre, fond: a.nom});
    else if (!m && a !== commun && a.img && a.img.width) autres.push({nom: a.nom, toile: ecran ? enTuile(a.img, taille) : enCarre(a.img)});
  }
  const completer = rangees => {
    for (const c of new Set(rangees.join('').toLowerCase())) {
      if (!vide(c) && !materiaux.has(c)) materiaux.set(c, ecran ? {nom: `tuile ${c}, sans image`, genre: 'solide'} : {nom: commun ? 'mur' : `mur ${c}, sans image`, img: commun && commun.img});
    }
  };
  const ajouter = (nom, t, genre = 'solide') => {
    const signe = SIGNES.find(s => !materiaux.has(s));
    if (!signe) return null;
    materiaux.set(signe, {nom, img: t, genre});
    ajouts.push({signe, toile: t});
    return signe;
  };

  // --- les cartes
  const etats = new Map(); // nom → {rangees: tableau de tableaux, avant: [], apres: [], change}
  const preparer = (nom, rangees, change) => {
    const large = Math.max(1, ...rangees.map(r => r.length));
    etats.set(nom, {rangees: rangees.map(r => [...r.padEnd(large)].map(c => vide(c) ? PASSAGE : c.toLowerCase())), avant: [], apres: [], change, touche: false});
    completer(rangees);
  };
  for (const c of cartes) if (c.rangees.length) preparer(c.nom, c.rangees, false);
  const creer = nom => {
    if (ecran) {
      const premier = g => [...materiaux].find(([, m]) => m.genre === g)?.[0];
      if (!premier('solide')) for (const n of ['herbe', 'terre', 'pierre', 'planche', 'nuage', 'buisson', 'fleurs']) ajouter(n, tuileFournie(n, taille), TUILES[n][0]);
      return preparer(nom, niveauVide(premier('solide'), premier('plateforme'), Math.ceil(3 * ecran[0] / taille), Math.max(5, Math.ceil(ecran[1] / taille))), true);
    }
    let signe = [...materiaux.keys()][0];
    if (!signe) {
      signe = ajouter('brique', fourni('brique'));
      ajouter('pierre', fourni('pierre'));
    }
    preparer(nom, carteVide(signe), true);
  };
  // Au retour de l'éditeur d'images, tout est comme avant : Défaire marche encore.
  if (reprise) for (const [nom, c] of reprise.etats) etats.set(nom, {...c, change: false, touche: false});
  if (!etats.has(choisie)) creer(choisie);
  let nomCourant = choisie, carte = etats.get(choisie);
  let signe = reprise && materiaux.has(reprise.signe) ? reprise.signe : [...materiaux.keys()][0], outil = 'pinceau', curseur = null, clavier = false, cote = 30, deplace = null, survol = null;

  // Le milieu d'une carte de murs est toujours en x 0, y 0. Un niveau, lui, a
  // son coin en bas à gauche dans celui de l'écran de départ.
  const places = sprites.map(s => ({...s, bouge: false}));
  const origine = () => (ecran ? [Math.floor(ecran[0] / 2) / taille, carte.rangees.length - Math.floor(ecran[1] / 2) / taille] :
    [carte.rangees[0].length / 2, carte.rangees.length / 2]); // la case du point x 0, y 0
  const versCase = s => { const [c, l] = origine(); s.c = s.x / taille + c; s.l = l - s.y / taille; };
  const versPas = (c, l) => { const o = origine(); return [Math.round((c - o[0]) * taille), Math.round((o[1] - l) * taille)]; };
  // Le rectangle d'un sprite dans un niveau, en cases.
  const cadre = s => { const [x, y, l, h] = s.dessin || [-taille / 2, taille / 2, taille, taille]; return [s.c + x / taille, s.l - y / taille, l / taille, h / taille]; };
  const spriteSous = (c, l) => places.findLast(s => {
    if (!ecran) return Math.floor(s.c) === Math.floor(c) && Math.floor(s.l) === Math.floor(l);
    const [x, y, large, haut] = cadre(s);
    return c >= x && c <= x + large && l >= y && l <= y + haut;
  });
  places.forEach(versCase);
  await Promise.all(places.map(async s => { 
    s.img = await charger(s.image);
    if (ecran && s.img && s.img.width && s.dessin) s.pieds = (visible(s.img) || [0, 0, 0, 0])[3] / s.img.height * s.dessin[3] - s.dessin[1];
  }));

  // --- le dessin
  const carreau = (d, c, x, y, t) => {
    const m = materiaux.get(c);
    if (m && m.img) d.drawImage(m.img, x, y, t, t);
    else { d.fillStyle = teinte(c); d.fillRect(x, y, t, t); }
  };
  const plan = $('plan');
  let couleurs = {};
  const dessiner = () => {
    const L = carte.rangees[0].length, H = carte.rangees.length, p = plan.parentElement;
    cote = Math.max(16, Math.min(48, Math.floor(ecran ? (p.clientHeight - 34) / H : Math.min((p.clientWidth - 30) / L, (p.clientHeight - 20) / H))));
    const k = Math.min(devicePixelRatio || 1, 16000 / (L * cote)), d = plan.getContext('2d');
    plan.width = Math.round(L * cote * k); plan.height = H * cote * k;
    plan.style.width = `${L * cote}px`; plan.style.height = `${H * cote}px`;
    d.setTransform(k, 0, 0, k, 0, 0);
    d.imageSmoothingEnabled = cote * k < COTE;
    d.fillStyle = ecran ? couleurs.ciel : couleurs.sol;
    d.fillRect(0, 0, L * cote, H * cote);
    carte.rangees.forEach((r, l) => r.forEach((c, i) => { if (!vide(c)) carreau(d, c, i * cote, l * cote, cote); }));
    d.strokeStyle = ecran ? couleurs.quadrillage : couleurs.grille;
    d.lineWidth = 1;
    d.beginPath();
    for (let i = 0; i <= L; i++) { d.moveTo(i * cote + 0.5, 0); d.lineTo(i * cote + 0.5, H * cote); }
    for (let i = 0; i <= H; i++) { d.moveTo(0, i * cote + 0.5); d.lineTo(L * cote, i * cote + 0.5); }
    d.stroke();
    if (ecran) { // ce que montre l'écran au départ
      d.setLineDash([8, 6]); d.strokeStyle = couleurs.prune; d.lineWidth = 2;
      d.strokeRect(1, (H - ecran[1] / taille) * cote + 1, ecran[0] / taille * cote - 2, ecran[1] / taille * cote - 2);
      d.setLineDash([]);
    }
    for (const s of places) {
      if (ecran) {
        const [x, y, l, h] = cadre(s).map(v => v * cote);
        if (s.img && s.img.width) d.drawImage(s.img, x, y, l, h);
        d.strokeStyle = couleurs.prune; d.lineWidth = s === deplace || s === survol ? 3 : 1; d.strokeRect(x, y, l, h);
        continue;
      }
      const x = s.c * cote, y = s.l * cote, r = cote * 0.42;
      d.beginPath();
      d.arc(x, y, r, 0, 7);
      d.fillStyle = '#fff'; d.fill();
      d.strokeStyle = couleurs.prune; d.lineWidth = 2; d.stroke();
      if (s.img && s.img.width) {
        const e = r * 1.4 / Math.max(s.img.width, s.img.height);
        d.drawImage(s.img, x - s.img.width * e / 2, y - s.img.height * e / 2, s.img.width * e, s.img.height * e);
      }
    }
    if (curseur && !deplace && !survol) {
      d.strokeStyle = couleurs.prune; d.lineWidth = 3;
      d.strokeRect(curseur[0] * cote + 1.5, curseur[1] * cote + 1.5, cote - 3, cote - 3);
    }
  };
  const dire = () => {
    const arrete = c => !vide(c) && (!ecran || materiaux.get(c).genre === 'solide');
    const coince = places.find(s => arrete((carte.rangees[Math.floor(s.l)] || [])[Math.floor(s.c)]));
    let texte = 'Clique ou glisse pour peindre. Le clic droit efface.';
    if (curseur) {
      const [x, y] = versPas(curseur[0] + 0.5, curseur[1] + 0.5), c = carte.rangees[curseur[1]][curseur[0]];
      const ici = ecran ? deplace || survol : places.find(s => Math.floor(s.c) === curseur[0] && Math.floor(s.l) === curseur[1]);
      const m = materiaux.get(c), quoi = vide(c) ? ecran ? 'Vide' : 'Passage' : ecran ? `${m.nom}, ${m.genre}` : m.nom;
      texte = ecran && ici ? `${ici.nom} : glisse pour le déplacer. Il est en x ${Math.round(ici.x)}, y ${Math.round(ici.y)}.` :
        `${ici ? `${ici.nom} : glisse pour le déplacer` : quoi}. Milieu de la case : x ${x}, y ${y}.`;
    } else if (coince) texte = `${coince.nom} est dans ${ecran ? 'une tuile solide : glisse-le ailleurs' : 'un mur : glisse-le dans un passage'}.`;
    else if (ecran) texte += ' Le cadre en pointillé est l\'écran de départ.';
    $('etat').textContent = texte;
    $('etat').className = !curseur && coince ? 'alerte' : '';
  };
  const vignette = c => {
    const t = toile(COTE, COTE), d = t.getContext('2d');
    if (c === PASSAGE && ecran) { d.strokeStyle = couleurs.prune; d.lineWidth = 4; d.strokeRect(12, 12, 40, 40); } else if (c === PASSAGE) { d.fillStyle = couleurs.sol; d.fillRect(0, 0, COTE, COTE); d.strokeStyle = couleurs.grille; d.lineWidth = 3; d.strokeRect(1, 1, COTE - 2, COTE - 2); } else carreau(d, c, 0, 0, COTE);
    return t;
  };
  const bouton = (classe, texte, image, action) => {
    const b = document.createElement('button'), nom = document.createElement('span');
    b.className = classe;
    nom.textContent = texte;
    b.append(image, nom);
    b.onclick = action;
    return b;
  };
  const montrerPalette = () => {
    const choix = ([c, m]) => {
      const b = bouton('materiau', m.nom, vignette(c), () => { signe = c; montrerPalette(); });
      b.setAttribute('aria-pressed', c === signe);
      return b;
    };
    const m = materiaux.get(signe);
    $('gestes').hidden = !m || !m.img;
    $('modifier').hidden = !atelier || !m || !m.fond && !ajouts.some(a => a.signe === signe);
    if (!ecran) return $('palette').replaceChildren(...[[PASSAGE, {nom: 'passage'}], ...materiaux].map(choix));
    $('palette').replaceChildren(choix([PASSAGE, {nom: 'gomme'}]), ...Object.entries(GENRES).flatMap(([genre, aide]) => {
      const siens = [...materiaux].filter(([, m]) => m.genre === genre), h = document.createElement('h2'), petit = document.createElement('small');
      petit.textContent = aide;
      h.append(genre[0].toUpperCase() + genre.slice(1), petit);
      return siens.length ? [h, ...siens.map(choix)] : [];
    }));
    $('genre').hidden = signe === PASSAGE;
    if (signe !== PASSAGE) $('genre').querySelector('select').value = materiaux.get(signe).genre;
  };
  const montrer = () => {
    $('largeur').value = carte.rangees[0].length;
    $('hauteur').value = carte.rangees.length;
    $('colonnes').value = carte.rangees[0].length;
    $('rangees').value = carte.rangees.length;
    $('defaire').disabled = !carte.avant.length;
    $('refaire').disabled = !carte.apres.length;
    $('cartes').replaceChildren(...[...etats.keys()].map(n => new Option(n, n, false, n === nomCourant)), new Option(ecran ? 'Nouveau niveau…' : 'Nouvelle carte…', ''));
    dessiner();
    dire();
  };

  // --- les gestes
  const copie = () => carte.rangees.map(r => r.slice());
  const retenir = () => { carte.avant.push(copie()); carte.apres = []; carte.change = carte.touche = true; if (carte.avant.length > 200) carte.avant.shift(); };
  const echanger = (de, vers) => {
    if (!carte[de].length) return;
    carte[vers].push(copie());
    carte.rangees = carte[de].pop();
    carte.change = carte.touche = true;
    places.forEach(versCase);
    if (curseur && !carte.rangees[curseur[1]]?.[curseur[0]]) curseur = null;
    montrer();
  };
  const peindre = (c, l, avec) => {
    if (outil === 'remplir') {
      const cherche = carte.rangees[l][c], pile = [[c, l]];
      if (cherche === avec) return;
      while (pile.length) {
        const [x, y] = pile.pop();
        if (!carte.rangees[y] || carte.rangees[y][x] !== cherche) continue;
        carte.rangees[y][x] = avec;
        pile.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
    } else carte.rangees[l][c] = avec;
  };
  // Une souris rapide saute des cases : on peint aussi celles du chemin.
  const chemin = ([a, b], [c, l]) => {
    const n = Math.max(Math.abs(c - a), Math.abs(l - b), 1);
    return Array.from({length: n}, (_, i) => [Math.round(a + (c - a) * (i + 1) / n), Math.round(b + (l - b) * (i + 1) / n)]);
  };
  const caseDe = e => {
    const r = plan.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / cote), l = Math.floor((e.clientY - r.top) / cote);
    return carte.rangees[l]?.[c] === undefined ? null : [c, l];
  };
  const pointDe = e => { const r = plan.getBoundingClientRect(); return [(e.clientX - r.left) / cote, (e.clientY - r.top) / cote]; };
  let geste = null;
  plan.onpointerdown = e => {
    const ou = caseDe(e);
    if (!ou || e.button === 1) return;
    e.preventDefault();
    plan.focus({preventScroll: true});
    plan.setPointerCapture(e.pointerId);
    clavier = false;
    curseur = ou;
    deplace = e.button === 0 ? spriteSous(...pointDe(e)) : null;
    if (!deplace) {
      geste = {avec: e.button === 2 ? PASSAGE : signe, ou};
      retenir();
      peindre(...ou, geste.avec);
    }
    montrer();
  };
  plan.onpointermove = e => {
    const ou = caseDe(e);
    if (deplace && ou) {
      if (ou.join() !== [Math.floor(deplace.c), Math.floor(deplace.l)].join()) {
        [deplace.x, deplace.y] = versPas(ou[0] + 0.5, ou[1] + (ecran ? 1 : 0.5));
        if (ecran) deplace.y += Math.round(deplace.pieds || 0); // debout au bas de la case
        deplace.bouge = true;
        versCase(deplace);
      }
    } else if (geste && ou && outil === 'pinceau') {
      for (const p of chemin(geste.ou, ou)) peindre(...p, geste.avec);
      geste.ou = ou;
    }
    const dessous = ecran && !geste && !deplace && ou ? spriteSous(...pointDe(e)) : null;
    if (String(ou) === String(curseur) && dessous === survol) return;
    survol = dessous;
    curseur = ou;
    dessiner();
    dire();
  };
  plan.onpointerup = plan.onpointercancel = () => { geste = deplace = null; dessiner(); dire(); };
  plan.onpointerleave = () => { if (!geste && !deplace && !clavier) { curseur = survol = null; dessiner(); dire(); } };
  plan.oncontextmenu = e => e.preventDefault();
  plan.onkeydown = e => {
    const sens = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
    if (!sens && e.key !== ' ' && e.key !== 'Delete') return;
    e.preventDefault();
    clavier = true;
    if (!curseur) curseur = [0, 0];
    else if (sens) curseur = [Math.max(0, Math.min(carte.rangees[0].length - 1, curseur[0] + sens[0])), Math.max(0, Math.min(carte.rangees.length - 1, curseur[1] + sens[1]))];
    if (!sens) { retenir(); peindre(...curseur, e.key === ' ' ? signe : PASSAGE); }
    survol = null;
    montrer();
    const p = plan.parentElement;
    p.scrollLeft = Math.max(Math.min(p.scrollLeft, curseur[0] * cote), (curseur[0] + 1) * cote + 28 - p.clientWidth);
  };
  $('defaire').onclick = () => echanger('avant', 'apres');
  $('refaire').onclick = () => echanger('apres', 'avant');
  for (const o of ['pinceau', 'remplir']) {
    $(o).onclick = () => { outil = o; for (const x of ['pinceau', 'remplir']) $(x).setAttribute('aria-pressed', x === o); };
  }
  // On agrandit des deux côtés à la fois, en repoussant les murs du bord : le
  // milieu reste au milieu, donc les sprites et les positions écrites dans les
  // scripts tombent toujours aux mêmes endroits.
  for (const b of racine.querySelectorAll('[data-taille]')) {
    b.onclick = () => {
      const [dl, dh] = b.dataset.taille.split(',').map(Number), L = carte.rangees[0].length, H = carte.rangees.length;
      if (L + 2 * dl < 3 || L + 2 * dl > MAX || H + 2 * dh < 3 || H + 2 * dh > MAX) return;
      retenir();
      const elargir = (t, sens, neuf) => {
        if (sens > 0) { t.splice(-1, 0, neuf(t.at(-1))); t.splice(1, 0, neuf(t[0])); }
        if (sens < 0) { t.splice(-2, 1); t.splice(1, 1); }
      };
      const plein = r => r.every(c => c === r[0]);
      carte.rangees.forEach(r => { const c = plein(r) ? r[0] : PASSAGE; elargir(r, dl, () => c); });
      elargir(carte.rangees, dh, bord => bord.map((c, i) => i % (L - 1) ? PASSAGE : c));
      places.forEach(versCase);
      curseur = null;
      montrer();
    };
  }
  // Un niveau grandit à droite et en haut : rien ne bouge dans ce qui est déjà fait.
  // Les cases ajoutées à droite continuent le sol.
  const agrandir = (L, H) => {
    if (!L || !H || L === carte.rangees[0].length && H === carte.rangees.length) return montrer();
    retenir();
    for (const [l, r] of carte.rangees.entries()) {
      const bord = l >= carte.rangees.length - 2 ? r.at(-1) : PASSAGE;
      r.length = Math.min(r.length, L);
      while (r.length < L) r.push(!vide(bord) && materiaux.get(bord).genre === 'solide' ? bord : PASSAGE);
    }
    while (carte.rangees.length > H) carte.rangees.shift();
    while (carte.rangees.length < H) carte.rangees.unshift(Array(L).fill(PASSAGE));
    places.forEach(versCase);
    curseur = null;
    montrer();
  };
  for (const id of ['colonnes', 'rangees']) {
    $(id).onchange = () => {
      const [L, H] = ['colonnes', 'rangees'].map(n => Math.min(+$(n).max, Math.max(3, Math.round(+$(n).value) || 0)));
      agrandir(L, H);
    };
  }
  $('genre').querySelector('select').onchange = e => {
    const m = materiaux.get(signe);
    if (!m.fond && !ajouts.some(a => a.signe === signe)) { // une tuile sans image : le genre va dans le nom d'une image
      m.nom = 'couleur';
      m.img = toile(taille, taille);
      Object.assign(m.img.getContext('2d'), {fillStyle: teinte(signe)}).fillRect(0, 0, taille, taille);
      ajouts.push({signe, toile: m.img});
    }
    m.genre = e.target.value;
    carte.touche = true;
    montrerPalette();
    montrer();
  };
  // La roue fait défiler un niveau trop large pour la fenêtre.
  plan.parentElement.addEventListener('wheel', e => {
    const p = plan.parentElement;
    if (!ecran || e.deltaX || e.shiftKey || p.scrollHeight > p.clientHeight + 1) return;
    e.preventDefault();
    p.scrollLeft += e.deltaY;
  }, {passive: false});
  $('cartes').onchange = e => {
    let nom = e.target.value;
    if (!nom) {
      const entre = nomPython ? '_' : ' ';
      for (let i = 1; !nom || etats.has(nom); i++) nom = i > 1 ? `${mot}${entre}${i}` : mot;
      nom = (prompt(ecran ? 'Le nom du nouveau niveau :' : 'Le nom de la nouvelle carte :', nom) || '').trim();
      if (nomPython) nom = nom.replace(/[^\p{L}\d_]+/gu, '_').replace(/^\d/, '_$&');
      if (nom && !etats.has(nom)) creer(nom);
    }
    if (etats.has(nom)) {
      nomCourant = nom;
      carte = etats.get(nom);
      places.forEach(versCase);
    }
    curseur = null;
    montrerPalette();
    montrer();
  };

  let dessinerNeuf = null;
  // --- importer, découper, exporter
  const ouvrirFichier = async f => {
    const url = URL.createObjectURL(f), image = await charger(url);
    URL.revokeObjectURL(url);
    if (!image) alert(`${f.name} ne s'ouvre pas.`);
    return image;
  };
  const sansFin = f => f.name.replace(/([ _-]*\d+x\d+)?\.\w+$/, '');
  const importer = async fichiers => {
    const images = [];
    for (const f of fichiers) {
      const image = await ouvrirFichier(f);
      if (image) images.push([sansFin(f), ecran ? enTuile(image, taille) : enCarre(image)]);
    }
    if (images.length === 1) images[0][0] = (prompt(ecran ? 'Le nom de cette tuile :' : 'Le nom de ce matériau :', images[0][0]) || '').trim();
    prendre(images.filter(([nom]) => nom));
  };
  const decouper = async fichier => {
    const image = await ouvrirFichier(fichier);
    if (!image) return;
    const L = image.naturalWidth, H = image.naturalHeight, vue = $('cases'), choisies = new Set();
    // La plus grande case habituelle qui tombe juste.
    const dit = fichier.name.match(/(\d+)x\1(?!\d)/); // « tuiles 40x40.png »
    $('pas').value = dit ? +dit[1] : [128, 64, 48, 40, 32, 24, 18, 16, 8].find(n => L % n === 0 && H % n === 0 && L * H > n * n) || Math.min(L, H);
    $('nom-planche').value = sansFin(fichier);
    const entiere = toile(L, H);
    entiere.getContext('2d').drawImage(image, 0, 0);
    let pas, colonnes, pleines, k;
    const tracer = () => {
      vue.width = L * k; vue.height = H * k;
      const d = vue.getContext('2d');
      d.imageSmoothingEnabled = false;
      d.drawImage(entiere, 0, 0, L * k, H * k);
      for (const i of pleines) {
        const x = i % colonnes * pas * k, y = Math.floor(i / colonnes) * pas * k, pris = choisies.has(i);
        d.fillStyle = 'rgba(20, 14, 24, .45)';
        if (!pris) d.fillRect(x, y, pas * k, pas * k);
        d.strokeStyle = pris ? couleurs.prune : 'rgba(255, 255, 255, .7)';
        d.lineWidth = pris ? 3 : 1;
        d.strokeRect(x + 1.5, y + 1.5, pas * k - 3, pas * k - 3);
      }
      const place = SIGNES.length - materiaux.size;
      $('compte').textContent = choisies.size > place ? `${choisies.size} cases choisies, mais il reste ${place} places.` : `${choisies.size} sur ${pleines.length} choisies. Clique sur les cases à garder.`;
      $('garder').disabled = !choisies.size || choisies.size > place;
      $('toutes').textContent = choisies.size === pleines.length ? 'Ne rien choisir' : 'Tout choisir';
    };
    const morceau = i => {
      const t = toile(pas, pas);
      t.getContext('2d').drawImage(entiere, -(i % colonnes) * pas, -Math.floor(i / colonnes) * pas);
      return t;
    };
    const compter = () => {
      pas = Math.min(L, H, Math.max(4, Math.round(+$('pas').value) || 4));
      colonnes = Math.floor(L / pas);
      k = Math.max(1, Math.min(4, Math.round(36 / pas)), Math.min(4, Math.floor(700 / L)));
      const nombre = colonnes * Math.floor(H / pas);
      pleines = Array.from({length: Math.min(nombre, 2000)}, (_, i) => i).filter(i => visible(morceau(i)));
      choisies.clear();
      if (pleines.length <= SIGNES.length - materiaux.size) pleines.forEach(i => choisies.add(i));
      tracer();
    };
    $('pas').onchange = compter;
    vue.onclick = e => {
      const c = vue.getBoundingClientRect(), i = Math.floor((e.clientY - c.top) / k / pas) * colonnes + Math.floor((e.clientX - c.left) / k / pas);
      if (!pleines.includes(i)) return;
      if (!choisies.delete(i)) choisies.add(i);
      tracer();
    };
    $('toutes').onclick = () => {
      const tout = choisies.size < pleines.length;
      choisies.clear();
      if (tout) pleines.forEach(i => choisies.add(i));
      tracer();
    };
    $('laisser').onclick = () => $('planche').close();
    $('garder').onclick = () => {
      const nom = $('nom-planche').value.trim() || 'case', liste = [...choisies].sort((a, b) => a - b);
      $('planche').close();
      prendre(liste.map((i, n) => [liste.length > 1 ? `${nom} ${n + 1}` : nom, ecran ? enTuile(morceau(i), taille) : enCarre(morceau(i))]));
    };
    compter();
    $('planche').showModal();
  };
  const telecharger = async (t, nom) => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([await enPng(t)], {type: 'image/png'}));
    a.href = url;
    a.download = `${nom.replace(/[\\/:*?"<>|]+/g, '_')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const cotePng = ecran ? taille : COTE;
  const enToile = img => {
    const t = toile(cotePng, cotePng), d = t.getContext('2d');
    d.imageSmoothingEnabled = img.width > cotePng;
    d.imageSmoothingQuality = 'high';
    d.drawImage(img, 0, 0, cotePng, cotePng);
    return t;
  };
  $('exporter').onclick = () => { const m = materiaux.get(signe); telecharger(enToile(m.img), m.nom); };
  // Une planche que « Découper une planche » sait relire.
  const exporterTout = () => {
    const images = [...materiaux.values()].filter(m => m.img && m.img.width).map(m => m.img);
    if (!images.length) return;
    const c = cotePng, large = Math.min(8, images.length), t = toile(large * c, Math.ceil(images.length / large) * c), d = t.getContext('2d');
    images.forEach((i, n) => d.drawImage(enToile(i), n % large * c, Math.floor(n / large) * c));
    telecharger(t, `${ecran ? 'tuiles' : 'murs'} ${c}x${c}`);
  };

  // --- ajouter un matériau
  const prendre = images => {
    if (!images.length) return;
    carte.touche = true;
    for (const [nom, t, genre] of images) {
      const s = ajouter(nom, t, genre);
      if (!s) { alert(`${ecran ? 'Ce niveau' : 'Cette carte'} a déjà toutes les images possibles.`); break; }
      signe = s;
    }
    $('ajouter').click();
    montrerPalette();
    $('palette').querySelector('[aria-pressed=true]').scrollIntoView({block: 'nearest'});
  };
  $('ajouter').onclick = () => {
    const ouvre = $('choix').hidden;
    $('choix').hidden = !ouvre;
    $('ajouter').setAttribute('aria-expanded', ouvre);
    if (!ouvre) return;
    const pris = new Set([...materiaux.values()].map(m => m.nom));
    const choisir = (texte, multiple, faire) => {
      const fichier = document.createElement('label'), champ = document.createElement('input');
      fichier.className = 'bouton';
      Object.assign(champ, {type: 'file', accept: 'image/*', multiple});
      champ.onchange = () => faire([...champ.files]);
      fichier.append(texte, champ);
      return fichier;
    };
    const geste = (texte, action) => Object.assign(document.createElement('button'), {className: 'bouton', textContent: texte, onclick: action});
    $('choix').replaceChildren(
      ...(ecran ? Object.keys(TUILES).filter(n => !pris.has(n)).map(n => { const t = tuileFournie(n, taille); return bouton('', n, t, () => prendre([[n, t, TUILES[n][0]]])); }) : []),
      ...(ecran ? [] : Object.keys(MATERIAUX)).filter(n => !pris.has(n)).map(n => { const t = fourni(n); return bouton('', n, t, () => prendre([[n, t]])); }),
      ...autres.filter(a => !pris.has(a.nom) && (ecran ? visible(a.toile) : opaque(a.toile))).map(a => bouton('', a.nom, a.toile, () => prendre([[a.nom, a.toile]]))),
      ...(atelier ? [geste(ecran ? 'Dessiner une tuile…' : 'Dessiner un mur…', dessinerNeuf)] : []),
      choisir('Importer des images…', true, importer), choisir('Découper une planche…', false, ([f]) => f && decouper(f)),
      geste('Exporter tout en une planche', exporterTout));
    $('choix').scrollIntoView({block: 'nearest'});
  };

  // --- fermer
  $('aider').hidden = !aider;
  $('aider').lastElementChild.textContent = aider;
  document.body.append(hote);
  boite.showModal();
  const suivre = () => {
    const s = getComputedStyle(hote);
    couleurs = Object.fromEntries(['sol', 'grille', 'prune', 'ciel', 'quadrillage'].map(n => [n, s.getPropertyValue(`--${n}`).trim()]));
    montrerPalette();
    montrer();
  };
  suivre();
  plan.focus({preventScroll: true});
  const taillee = new ResizeObserver(dessiner);
  taillee.observe(plan.parentElement);
  const sombre = matchMedia('(prefers-color-scheme: dark)');
  sombre.addEventListener('change', suivre);
  return new Promise(oui => {
    const fermer = resultat => {
      taillee.disconnect();
      sombre.removeEventListener('change', suivre);
      boite.close();
      hote.remove();
      ouverte = false;
      oui(resultat);
    };
    const annuler = () => {
      if ([...etats.values()].some(c => c.touche) && !confirm('Fermer sans garder les changements ?')) return;
      fermer(null);
    };
    // L'éditeur derrière ne doit pas recevoir les touches tapées ici.
    for (const nom of ['keydown', 'keyup', 'keypress']) hote.addEventListener(nom, e => e.stopPropagation());
    boite.addEventListener('cancel', e => { e.preventDefault(); annuler(); });
    boite.addEventListener('keydown', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      const t = e.key.toLowerCase();
      if (t === 'z' || t === 'y') { e.preventDefault(); $(t === 'y' || e.shiftKey ? 'refaire' : 'defaire').click(); }
      if (t === 's') { e.preventDefault(); $('termine').click(); }
    });
    const nomDuFond = s => { const {nom, genre, fond} = materiaux.get(s); return ecran ? `tuile ${s} ${genre}${nom === fond ? '' : ` ${nom}`}` : `mur ${s} ${nom}`; };
    $('planche').addEventListener('cancel', e => e.stopPropagation());
    $('annuler').onclick = annuler;
    const terminer = async editer => fermer({
      cartes: Object.fromEntries([...etats].filter(([, c]) => c.change).map(([n, c]) => [n, c.rangees.map(r => r.join(''))])),
      ajouts: await Promise.all(ajouts.map(async ({signe: s, toile: t}) => ({signe: s, nom: nomDuFond(s), png: await enPng(t), largeur: t.width, hauteur: t.height}))),
      renoms: ecran ? [...materiaux].filter(([s, m]) => m.fond && lireTuile(m.fond).genre !== m.genre).map(([s, m]) => ({nom: m.fond, nouveau: nomDuFond(s)})) : [],
      sprites: places.filter(s => s.bouge).map(({id, x, y}) => ({id, x, y})),
      aider: !editer && !!aider && $('aider').firstElementChild.checked,
      ...(editer && {editer: {nom: nomDuFond(editer.signe), neuf: editer.neuf},
        reprise: {etats, choisie: nomCourant, signe: editer.signe, aider: $('aider').firstElementChild.checked, defile: plan.parentElement.scrollLeft}})
    });
    $('termine').onclick = () => terminer();
    $('modifier').onclick = () => terminer({signe, neuf: false});
    dessinerNeuf = () => {
      const nom = (prompt(ecran ? 'Le nom de la nouvelle tuile :' : 'Le nom du nouveau mur :', ecran ? 'ma tuile' : 'mon mur') || '').trim();
      const s = nom && ajouter(nom, toile(1, 1));
      if (s) terminer({signe: s, neuf: true});
    };
    if (reprise) {
      $('aider').firstElementChild.checked = reprise.aider;
      plan.parentElement.scrollLeft = reprise.defile;
    }
  });
};
