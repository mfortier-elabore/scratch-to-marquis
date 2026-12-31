// Les particules : des points qui vivent un instant. Le jeu donne seulement leur
// départ. Ensuite, la carte graphique calcule leur place à chaque image avec la
// formule de la chute libre : place = départ + vitesse × t + gravité × t² ÷ 2.
import * as T from 'three';

const PLACES = 8000; // au-delà, les plus vieilles laissent la leur
const SOMMETS = `
attribute vec3 vitesse; attribute vec2 vie; attribute vec4 teinte; attribute vec2 allure;
uniform float temps; uniform float hauteur;
varying vec4 vTeinte; varying float vAge;
void main() {
  float t = temps - vie.x, age = t / vie.y;
  vTeinte = teinte; vAge = age;
  if (age < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec3 p = position + vitesse * t;
  p.y += 0.5 * allure.y * t * t;
  vec4 vue = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * vue;
  // La fumée s'étale en vieillissant, une étincelle rapetisse.
  float grandeur = allure.x * mix(1.0 + 1.5 * age, 1.0 - 0.7 * age, teinte.a);
  gl_PointSize = grandeur * hauteur * 0.5 * projectionMatrix[1][1] / max(0.05, -vue.z);
}`;
const FRAGMENTS = `
varying vec4 vTeinte; varying float vAge;
void main() {
  float a = smoothstep(1.0, 0.15, 2.0 * length(gl_PointCoord - 0.5)) * (1.0 - vAge) * min(1.0, vAge * 12.0 + 0.3);
  a *= mix(0.22, 0.75, vTeinte.a); // la fumée laisse voir au travers
  gl_FragColor = vec4(vTeinte.rgb * a, a * (1.0 - vTeinte.a)); // additif : rien n'est caché derrière
}`;

export const JET = {sens: [0, 1, 0], ouverture: 360, gravite: 0, additif: true};

export function creerParticules (temps) {
  const forme = new T.BufferGeometry(), listes = {position: 3, vitesse: 3, vie: 2, teinte: 4, allure: 2};
  for (const [nom, n] of Object.entries(listes)) forme.setAttribute(nom, new T.BufferAttribute(new Float32Array(PLACES * n), n).setUsage(T.DynamicDrawUsage));
  const hauteur = {value: 360};
  const points = new T.Points(forme, new T.ShaderMaterial({uniforms: {temps, hauteur}, vertexShader: SOMMETS, fragmentShader: FRAGMENTS, transparent: true,
    depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor}));
  points.frustumCulled = false;
  points.renderOrder = 5;
  points.visible = false;
  let suivante = 0;
  const axe = new T.Vector3(), un = new T.Vector3(), deux = new T.Vector3(), v = new T.Vector3();
  return {
    // Une nouvelle partie commence : plus aucune particule.
    entrer (scene) {
      forme.attributes.vie.array.fill(0);
      forme.attributes.vie.needsUpdate = true;
      points.visible = false;
      scene.add(points);
    },
    hauteur (h) { hauteur.value = h; },
    lancer (place, tour, n, couleur, taille, vitesse, duree, jet) {
      n = Math.min(Math.max(Math.round(n), 0), 1000);
      if (!n || duree <= 0) return;
      points.visible = true;
      axe.set(...jet.sens);
      if (axe.lengthSq() < 1e-9) axe.set(0, 1, 0);
      axe.normalize().applyQuaternion(tour);
      un.set(Math.abs(axe.y) < 0.9 ? 0 : 1, Math.abs(axe.y) < 0.9 ? 1 : 0, 0).cross(axe).normalize();
      deux.crossVectors(axe, un);
      const serre = Math.cos(Math.min(Math.max(jet.ouverture, 0), 360) / 2 * Math.PI / 180), [r, g, b] = couleur, a = forme.attributes;
      for (let i = 0; i < n; i++) {
        const c = 1 - Math.random() * (1 - serre), s = Math.sqrt(Math.max(0, 1 - c * c)), tournant = Math.random() * 2 * Math.PI, k = suivante;
        v.copy(axe).multiplyScalar(c).addScaledVector(un, s * Math.cos(tournant)).addScaledVector(deux, s * Math.sin(tournant)).multiplyScalar(vitesse * (0.5 + 0.5 * Math.random()));
        a.position.setXYZ(k, place.x, place.y, place.z);
        a.vitesse.setXYZ(k, v.x, v.y, v.z);
        a.vie.setXY(k, temps.value, duree * (0.6 + 0.4 * Math.random()));
        a.teinte.setXYZW(k, r, g, b, jet.additif ? 1 : 0);
        a.allure.setXY(k, taille * (0.7 + 0.3 * Math.random()), jet.gravite);
        suivante = (suivante + 1) % PLACES;
      }
      // Seulement ce qui a changé part vers la carte graphique.
      const debut = (suivante - n + PLACES) % PLACES, bouts = debut + n <= PLACES ? [[debut, n]] : [[debut, PLACES - debut], [0, debut + n - PLACES]];
      for (const [nom, taille_] of Object.entries(listes)) {
        for (const [de, combien] of bouts) a[nom].addUpdateRange(de * taille_, combien * taille_);
        a[nom].needsUpdate = true;
      }
    }
  };
}
