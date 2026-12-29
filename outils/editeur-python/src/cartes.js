// Les cartes de murs dans le code Python : les trouver, puis y écrire les changements.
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

/** [{nom, chemin, rangees, debut, fin, ligne, retrait}], celles qui servent aux murs d'abord. */
export const trouverCartes = (code, estUneCarte) => {
  const utiles = new Set([...code.matchAll(/vue3d\.murs\(\s*([\p{L}\d_.]+)/gu)].map(m => m[1].split('.').pop()));
  return [...code.matchAll(LISTE)].flatMap(m => {
    const rangees = rangeesDe(m[4]);
    return rangees && (utiles.has(m[3]) || estUneCarte(rangees)) ?
      [{nom: m[3], chemin: m[2], rangees, retrait: m[1], debut: m.index, fin: m.index + m[0].length, ligne: ligneDe(code, m.index)}] : [];
  }).sort((a, b) => utiles.has(b.nom) - utiles.has(a.nom));
};
export const appels = code => [...code.matchAll(/^.*vue3d\.murs\(\s*([\p{L}\d_.]+)(?:\s*,\s*([\d.]+))?/gmu)]
  .map(m => ({nom: m[1].split('.').pop(), taille: Number(m[2]) || 40, ligne: ligneDe(code, m.index)}));

/** Les costumes de la scène : {liste: [{nom, fichier}], debut, fin} de l'intérieur des crochets, ou null. */
export const arrierePlans = code => {
  const classe = code.match(/^class [\p{L}\d_]+\(Scene\):\n(?:[ \t]+.*\n|\n)*/mu);
  const m = classe && classe[0].match(/costumes = \[([\s\S]*?)\n?[ \t]*\](?=\n)/);
  if (!m) return null;
  const debut = classe.index + m.index + 'costumes = ['.length;
  return {debut, fin: debut + m[1].length,
    liste: [...m[1].matchAll(/Costume\(\s*"([^"]*)"\s*,\s*"([^"]*)"/g)].map(c => ({nom: c[1], fichier: c[2]}))};
};

/** Les remplacements à faire dans le code. ajouts : [{nom, fichier, largeur, hauteur}] */
export const changements = (code, cartes, resultat, ajouts) => {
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
  if (ajouts.length && fond) {
    const lignes = ajouts.map(a => `\n        Costume(${JSON.stringify(a.nom)}, ${JSON.stringify(a.fichier)}, centre=(${a.largeur / 2}, ${a.hauteur / 2})),`).join('');
    const virgule = /[^,\s]\s*$/.test(code.slice(fond.debut, fond.fin)) ? ',' : '';
    const ferme = /^\s*\n/.test(code.slice(fond.fin)) ? '' : '\n    ';
    bouts.push({debut: fond.fin, fin: fond.fin, texte: virgule + lignes + ferme});
  }
  return bouts;
};
