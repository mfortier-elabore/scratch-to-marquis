// Les shaders : deux petits programmes que la carte graphique exécute. Celui des
// sommets place chaque coin de l'objet, celui des fragments colore chaque point.
// Le code du joueur est glissé dans le matériau de three.js, donc la lumière et
// les ombres marchent toujours. Les couleurs s'écrivent comme à l'écran (sRGB) :
// elles sont converties ici, parce que la lumière se calcule en valeurs linéaires.

// Ce qu'un shader peut lire. Le même texte sert à vérifier le code.
const OUTILS = `
uniform float temps;
uniform float choc;
float hasard(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bruit(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hasard(i), hasard(i + vec2(1.0, 0.0)), f.x), mix(hasard(i + vec2(0.0, 1.0)), hasard(i + vec2(1.0, 1.0)), f.x), f.y);
}
float nuage(vec2 p) { return bruit(p) * 0.5 + bruit(p * 2.1 + 7.0) * 0.3 + bruit(p * 4.3 + 3.0) * 0.2; }
vec3 arc_en_ciel(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
`;

// Des exemples tout faits, à lire et à recopier dans « mon shader ».
export const TOUT_FAITS = {
  'aucun': '',
  'lave': `
    vec2 p = monde.xz * 0.35;
    float n = nuage(p + nuage(p * 1.7 + temps * 0.12) * 1.8 + vec2(temps * 0.05, 0.0));
    float feu = smoothstep(0.42, 0.75, n);
    couleur = mix(vec3(0.33, 0.2, 0.2), vec3(0.95, 0.48, 0.17), feu);
    lumiere = vec3(1.0, 0.45, 0.15) * feu + vec3(0.3, 0.5, 0.3) * smoothstep(0.6, 0.8, n);`,
  'eau': `
    vec2 p = monde.xz * 0.6;
    float n = nuage(p + vec2(temps * 0.25, temps * 0.15)) + nuage(p * 1.6 - vec2(temps * 0.2, 0.0));
    couleur = mix(vec3(0.1, 0.42, 0.65), vec3(0.42, 0.8, 0.88), n * 0.6);
    lumiere = vec3(0.7, 0.9, 1.0) * smoothstep(1.18, 1.35, n) * 0.6;
    opacite = 0.82;`,
  'néon': `
    vec2 d = abs(uv - 0.5) * 2.0;
    float trait = max(smoothstep(0.8, 0.95, max(d.x, d.y)), pow(bord, 2.0));
    lumiere = couleur * (0.45 + trait * (0.9 + 0.2 * sin(temps * 3.0)) + choc);
    couleur *= 0.4;`,
  'hologramme': `
    float raie = 0.5 + 0.5 * sin(monde.y * 40.0 - temps * 6.0);
    lumiere = couleur * (0.3 + 0.5 * raie + 1.5 * pow(bord, 2.0));
    opacite = 0.25 + 0.25 * raie + 0.5 * bord;`,
  'arc-en-ciel': `
    couleur = arc_en_ciel(position.y * 0.5 + position.x * 0.2 + temps * 0.2);
    lumiere = couleur * 0.25;`,
  'dessin animé': `
    float jour = dot(normale, normalize(vec3(0.4, 0.8, 0.5)));
    lumiere = couleur * (jour > 0.6 ? 0.9 : jour > 0.15 ? 0.6 : 0.35);
    if (bord > 0.72) lumiere = vec3(0.0);
    couleur = vec3(0.0);`,
  'pierre': `
    float n = nuage(position.xz * 2.0 + position.y * 3.0);
    couleur *= 0.55 + 0.7 * n;`
};

const ENTREES = 'vec2 uv = mUv; vec3 position = mPosition; vec3 monde = mMonde;';

// Les accents ne sont pas permis dans ce langage : « opacité » devient opacite.
const sansAccent = code => code.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7f]/g, ' ');
// 2 devient 2.0, sauf dans un nom, un indice ou un nombre à virgule.
const enDecimales = code => code.replace(/(^|[^\w.\[])(\d+)(?![\w.\]])/g, '$1$2.0');

const FRANCAIS = [
  [/'(.*?)' : undeclared identifier/, "« $1 » n'existe pas"],
  [/'(.*?)' : no matching overloaded function found/, "« $1 » n'existe pas, ou n'accepte pas ce qu'on lui donne"],
  [/'(.*?)' : redefinition/, '« $1 » existe déjà, prends un autre nom'],
  [/'(.*?)' : syntax error/, 'problème près de « $1 », il manque peut-être un « ; » avant'],
  [/.*cannot convert from '(?:const |mediump |highp |global |in )*(\w+)[^']*' to '(?:const |mediump |highp |global )*(\w+)[^']*'.*/, 'on ne peut pas mettre un $1 dans un $2'],
  [/.*wrong operand types.*/, 'ces deux valeurs ne vont pas ensemble dans ce calcul'],
  [/.*unexpected end of file.*/i, 'le code s\'arrête trop tôt']
];

const verifies = new Map();
// Essaie le code tout de suite, pour montrer l'erreur à la bonne ligne.
export function verifier (gl, brut, sommets) {
  const cle = (sommets ? 's' : 'f') + brut;
  if (verifies.has(cle)) return verifies.get(cle);
  const essayer = code => {
    const avant = `#version 300 es\nprecision highp float;\n${OUTILS}\n` + (sommets ?
      'in vec3 a; in vec2 b;\nvoid main() { vec3 position = a; vec3 normale = a; vec2 uv = b; {\n' :
      `in vec2 mUv; in vec3 mPosition; in vec3 mMonde; in vec3 mNormale;\nout vec4 sortie;\nvoid main() { vec3 couleur = vec3(1.0); vec3 lumiere = vec3(0.0); float opacite = 1.0; vec3 normale = mNormale; float bord = 0.5; ${ENTREES} {\n`);
    const apres = sommets ? '\n} gl_Position = vec4(position, 1.0); }' : '\n} sortie = vec4(couleur + lumiere, opacite); }';
    const s = gl.createShader(sommets ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER);
    gl.shaderSource(s, avant + code + apres);
    gl.compileShader(s);
    const bon = gl.getShaderParameter(s, gl.COMPILE_STATUS) || gl.isContextLost(), journal = bon ? '' : gl.getShaderInfoLog(s) || '';
    gl.deleteShader(s);
    if (bon) return '';
    const m = journal.match(/ERROR: \d+:(\d+): (.*)/) || [0, 0, journal.trim()];
    const ligne = Math.min(Math.max(m[1] - avant.split('\n').length + 1, 1), code.split('\n').length);
    let quoi = m[2];
    for (const [modele, texte] of FRANCAIS) if (modele.test(quoi)) { quoi = quoi.match(modele)[0].replace(modele, texte); break; }
    return `shader${sommets ? ' de sommets' : ''}, ligne ${ligne} : ${quoi}`;
  };
  const code = sansAccent(brut), choix = [code, enDecimales(code)], erreurs = choix.map(essayer), bon = erreurs.indexOf('');
  const resultat = bon < 0 ? {erreur: erreurs[1]} : {code: choix[bon]};
  verifies.set(cle, resultat);
  return resultat;
}

// Ajoute les deux codes au matériau.
export function habiller (materiau, fragments, sommets, uniformes) {
  materiau.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniformes);
    const passages = 'varying vec2 mUv; varying vec3 mPosition; varying vec3 mMonde; varying vec3 mNormale;\n';
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${passages}${OUTILS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 mP = position; vec3 normale = normal;
#define position mP
{
${sommets}
}
#undef position
transformed = mP; mPosition = mP; }
mUv = uv; mMonde = (modelMatrix * vec4(transformed, 1.0)).xyz; mNormale = mat3(modelMatrix) * normal;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${passages}vec3 mLumiere = vec3(0.0);\n${OUTILS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 couleur = pow(max(diffuseColor.rgb, 0.0), vec3(1.0 / 2.2)); vec3 lumiere = vec3(0.0); float opacite = diffuseColor.a; vec3 normale = normalize(mNormale); float bord = 1.0 - abs(dot(normale, normalize(cameraPosition - mMonde))); ${ENTREES} {\n${fragments}\n} diffuseColor = vec4(pow(max(couleur, 0.0), vec3(2.2)), opacite); mLumiere = pow(max(lumiere, 0.0), vec3(2.2)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mLumiere;');
  };
  materiau.customProgramCacheKey = () => `${fragments}\n---\n${sommets}`;
}
