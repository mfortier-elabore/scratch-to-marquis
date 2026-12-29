// Les cartes de murs et les niveaux dans le code Python : les trouver, puis y écrire les changements.
const LISTE = /^([ \t]*)((?:jeu\.|self\.)?(\p{L}[\p{L}\d_]*)) = Liste\(\[([^\]]*)\]\)/gmu;
const TEXTE = /\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|(\d+))\s*(?:,|$)(?:[ \t]*#.*)?/y;

const rangeesDe = dedans => {
  const rangees = [];
  let i = 0;
  while (dedans.slice(i).trim()) {
    TEXTE.lastIndex = i;
    const m = TEXTE.exec(dedans);
    if (!m) return null; // autre chose que du texte simple : pas une carte
    rangees.push((m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, '$1'));
    i = TEXTE.lastIndex;
  }
  return rangees;
};
const ligneDe = (code, i) => code.slice(0, i).split('\n').length;
const ecrire = (retrait, chemin, rangees) =>
  `${retrait}${chemin} = Liste([\n${rangees.map(r => `${retrait}    ${JSON.stringify(r)},\n`).join('')}${retrait}])`;

const nomsDe = (code, niveau) => new Set(appels(code).filter(a => a.niveau === niveau).map(a => a.nom));

/** [{nom, chemin, rangees, debut, fin, ligne, retrait, niveau}] : les cartes de murs, ou les niveaux; celles qui servent d'abord. */
export const trouverCartes = (code, estUneCarte, niveau = false) => {
  const utiles = nomsDe(code, niveau), ailleurs = nomsDe(code, !niveau);
  return [...code.matchAll(LISTE)].flatMap(m => {
    const rangees = rangeesDe(m[4]);
    return rangees && (utiles.has(m[3]) || !ailleurs.has(m[3]) && estUneCarte(rangees)) ?
      [{nom: m[3], niveau, chemin: m[2], rangees, retrait: m[1], debut: m.index, fin: m.index + m[0].length, ligne: ligneDe(code, m.index)}] : [];
  }).sort((a, b) => utiles.has(b.nom) - utiles.has(a.nom));
};
export const appels = code => [...code.matchAll(/^.*(vue3d\.murs|decor\.poser)\(\s*([\p{L}\d_.]+)(?:\s*,\s*([\d.]+))?/gmu)]
  .map(m => ({nom: m[2].split('.').pop(), niveau: m[1] === 'decor.poser', taille: Number(m[3]) || 40, ligne: ligneDe(code, m.index)}));

/** Les costumes de la scène : {liste: [{nom, fichier}], debut, fin} de l'intérieur des crochets, ou null. */
export const arrierePlans = code => {
  const classe = code.match(/^class [\p{L}\d_]+\(Scene\):\n(?:[ \t]+.*\n|\n)*/mu);
  const m = classe && classe[0].match(/costumes = \[([\s\S]*?)\n?[ \t]*\](?=\n)/);
  if (!m) return null;
  const debut = classe.index + m.index + 'costumes = ['.length;
  return {debut, fin: debut + m[1].length,
    liste: [...m[1].matchAll(/Costume\(\s*"([^"]*)"\s*,\s*"([^"]*)"(?:\s*,\s*centre=\(([-\d.]+), ([-\d.]+)\))?(?:\s*,\s*echelle=([\d.]+))?/g)]
      .map(c => ({nom: c[1], fichier: c[2], centre: [Number(c[3]) || 0, Number(c[4]) || 0], echelle: Number(c[5]) || 1}))};
};

const NOMBRE = '-?\\d+(?:\\.\\d+)?';
/** La scène du jeu : [largeur, hauteur]. */
export const ecranDe = code => {
  const m = code.match(/^jeu = Jeu\(.*$/m) || [''], lire = n => Number((m[0].match(new RegExp(`${n}\\s*=\\s*(\\d+)`)) || [])[1]);
  return [lire('largeur') || 480, lire('hauteur') || 360];
};
/** Les sprites et où ils commencent : le premier self.aller_a(x, y) du drapeau, sinon `depart`. */
export const trouverSprites = code => [...code.matchAll(/^class ([\p{L}\d_]+)\(Sprite\):\n(?:[ \t]+.*\n?|\n)*/gmu)].flatMap(m => {
  const corps = m[0], valeur = n => (corps.match(/^ {4}depart = \{.*\}/m) || [''])[0].match(new RegExp(`"${n}": (${NOMBRE})`))?.[1];
  const costumes = [...corps.matchAll(/^\s+Costume\(\s*"[^"]*"\s*,\s*"([^"]*)"(?:\s*,\s*centre=\(([-\d.]+), ([-\d.]+)\))?(?:\s*,\s*echelle=([\d.]+))?/gm)];
  const c = costumes[(Number(valeur('costume')) || 1) - 1];
  if (!c) return [];
  const drapeau = corps.slice(Math.max(0, corps.indexOf('@quand_drapeau'))).match(new RegExp(`self\\.aller_a\\((${NOMBRE}), (${NOMBRE})\\)`));
  const aller = corps.includes('@quand_drapeau') && drapeau;
  return [{id: m[1], nom: corps.match(/^ {4}nom = "([^"]*)"/m)?.[1] || m[1], x: Number(aller ? aller[1] : valeur('x') || 0), y: Number(aller ? aller[2] : valeur('y') || 0),
    fichier: c[1], centre: [Number(c[2]) || 0, Number(c[3]) || 0], echelle: Number(c[4]) || 1, taille: Number(valeur('taille') || 100), debut: m.index, corps}];
});
const deplacer = (s, x, y) => {
  const bouts = [], ajouter = (motif, texte) => {
    for (const m of s.corps.matchAll(motif)) if (Number(m[1]) === s.x && Number(m[2]) === s.y) bouts.push({debut: s.debut + m.index, fin: s.debut + m.index + m[0].length, texte});
  };
  ajouter(new RegExp(`self\\.aller_a\\((${NOMBRE}), (${NOMBRE})\\)`, 'g'), `self.aller_a(${x}, ${y})`);
  const d = s.corps.match(/^ {4}depart = \{(.*)\}/m);
  if (d) {
    const reste = d[1].replace(new RegExp(`"[xy]": ${NOMBRE}(, )?`, 'g'), '').replace(/, $/, '');
    const debut = s.debut + d.index;
    bouts.push({debut, fin: debut + d[0].length, texte: `    depart = {"x": ${x}, "y": ${y}${reste ? `, ${reste}` : ''}}`});
  }
  return bouts;
};

/** Les remplacements à faire dans le code. ajouts : [{nom, fichier, largeur, hauteur}] */
export const changements = (code, cartes, resultat, ajouts, sprites = []) => {
  const bouts = [], fond = arrierePlans(code);
  for (const [nom, rangees] of Object.entries(resultat.cartes)) {
    const c = cartes.find(x => x.nom === nom);
    if (c) bouts.push({debut: c.debut, fin: c.fin, texte: ecrire(c.retrait, c.chemin, rangees)});
    else { // une nouvelle carte va avec les variables du jeu, avant les classes
      const jeu = [...code.matchAll(/^jeu\.[\p{L}\d_]+ = (?:Liste\(\[[^\]]*\]\)|.*)$|^jeu = .*$/gmu)].filter(m => m.index < (code.search(/^class /m) + 1 || Infinity)).pop();
      const i = jeu ? jeu.index + jeu[0].length : 0;
      bouts.push({debut: i, fin: i, texte: `\n${ecrire('', `jeu.${nom}`, rangees)}`});
    }
  }
  for (const {nom, nouveau} of resultat.renoms || []) {
    const cherche = `Costume(${JSON.stringify(nom)}`, i = fond ? code.indexOf(cherche, fond.debut) : -1;
    if (i >= 0 && i < fond.fin) bouts.push({debut: i, fin: i + cherche.length, texte: `Costume(${JSON.stringify(nouveau)}`});
  }
  for (const {id, x, y} of resultat.sprites || []) bouts.push(...deplacer(sprites.find(s => s.id === id), x, y));
  if (ajouts.length && fond) {
    const lignes = ajouts.map(a => `\n        Costume(${JSON.stringify(a.nom)}, ${JSON.stringify(a.fichier)}, centre=(${a.largeur / 2}, ${a.hauteur / 2})),`).join('');
    const virgule = /[^,\s]\s*$/.test(code.slice(fond.debut, fond.fin)) ? ',' : '';
    const ferme = /^\s*\n/.test(code.slice(fond.fin)) ? '' : '\n    ';
    bouts.push({debut: fond.fin, fin: fond.fin, texte: virgule + lignes + ferme});
  }
  return bouts;
};
