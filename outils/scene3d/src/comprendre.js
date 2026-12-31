// La vue pour comprendre : voir la scène comme dans l'éditeur d'un moteur 3D,
// pendant que le jeu roule. Inspecteur, axes, collisionneurs, vecteurs, caméra libre, et le
// temps qu'on arrête ou qu'on ralentit.
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {creerInspecteur} from './inspecteur.js';

const STYLE = `
#comprendre { position: fixed; z-index: 4; top: 8px; right: 8px; max-width: calc(100% - 16px); font: 14px/1.3 sans-serif; color: #fff; text-align: right; }
#comprendre button, #comprendre label { font: inherit; color: inherit; background: #000a; border: 1px solid #fff5; border-radius: 6px; padding: 5px 9px; cursor: pointer; }
#comprendre button:focus-visible, #comprendre input:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
#comprendre button:disabled { opacity: .5; cursor: default; }
#comprendre [aria-pressed=true] { background: #fff; color: #000; }
#comprendre div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin-top: 6px; }
#comprendre div[hidden] { display: none; }
#comprendre p { display: inline-block; margin: 6px 0 0; padding: 4px 8px; border-radius: 6px; background: #000a; }
#comprendre p:empty { display: none; }
#libre { position: fixed; inset: 0; z-index: 3; touch-action: none; cursor: grab; }
#libre[hidden] { display: none; }`;
const ROUGE = [1, 0.25, 0.25], VERT = [0.3, 0.95, 0.35], BLEU = [0.35, 0.55, 1], JAUNE = [1, 0.9, 0.1], ROSE = [1, 0.3, 0.9];
const TROP = 150; // au-delà, on ne montre pas les axes de chaque objet

export function creerVue ({camera, visee, rendreClavier, ...jeu}) {
  const montre = {axes: false, collisionneurs: false, vecteurs: false, libre: false};
  const groupe = new T.Group(), lignes = () => {
    const l = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({vertexColors: true, depthTest: false, transparent: true, toneMapped: false, fog: false}));
    l.frustumCulled = false;
    l.renderOrder = 10;
    groupe.add(l);
    return l;
  };
  const traits = lignes(), coques = lignes();
  const repere = new T.Group();
  repere.add(new T.GridHelper(40, 40, '#ffffff', '#8899aa'));
  repere.children[0].material.transparent = true;
  repere.children[0].material.opacity = 0.35;
  for (const [nom, couleur, ...place] of [['x', '#ff4040', 5.4, 0, 0], ['y', '#4df25a', 0, 5.4, 0], ['z', '#5a8cff', 0, 0, 5.4]]) {
    const c = document.createElement('canvas'), d = c.getContext('2d');
    c.width = c.height = 64;
    Object.assign(d, {font: 'bold 52px sans-serif', textAlign: 'center', textBaseline: 'middle', fillStyle: couleur, strokeStyle: '#000', lineWidth: 6});
    d.strokeText(nom, 32, 32);
    d.fillText(nom, 32, 32);
    const e = new T.Sprite(new T.SpriteMaterial({map: new T.CanvasTexture(c), depthTest: false, toneMapped: false, fog: false}));
    e.position.set(...place);
    e.scale.setScalar(0.8);
    e.renderOrder = 11;
    repere.add(e);
  }
  groupe.add(repere);
  const cadre = new T.CameraHelper(camera);
  groupe.add(cadre);

  // --- les boutons
  document.head.append(Object.assign(document.createElement('style'), {textContent: STYLE}));
  const boite = Object.assign(document.createElement('div'), {id: 'comprendre'}), barre = document.createElement('div');
  const surface = Object.assign(document.createElement('div'), {id: 'libre', hidden: true}), aide = document.createElement('p');
  const bouton = (texte, titre, faire, bascule = true) => {
    const b = Object.assign(document.createElement('button'), {type: 'button', textContent: texte, title: titre});
    if (bascule) b.ariaPressed = 'false';
    b.onclick = () => { faire(b); rendreClavier(); };
    return b;
  };
  let pause = false, ralenti = false, pas = 0, compte = 0, ici = 0, avant = performance.now();
  const voir = (quoi, texte, titre, legende = '') => bouton(texte, titre, b => {
    montre[quoi] = !montre[quoi];
    b.ariaPressed = String(montre[quoi]);
    aide.textContent = montre[quoi] ? legende : '';
    if (quoi === 'libre') liberer();
  });
  const suivante = bouton('Image suivante', 'Avance d\'une seule image', () => { pas = 1; }, false);
  suivante.disabled = true;
  const inspecteur = creerInspecteur({...jeu, camera: () => (montre.libre ? oeil : camera), rendreClavier});
  let inspecte = false;
  barre.hidden = true;
  barre.append(
    voir('axes', 'Axes', 'Les axes de la scène et de chaque objet', 'Rouge : x. Vert : y. Bleu : z. Un carreau mesure 1 mètre.'),
    voir('collisionneurs', 'Collisionneurs', 'Les formes que la physique utilise', 'Les lignes sont les formes que la physique voit, pas celles du dessin.'),
    voir('vecteurs', 'Vecteurs', 'La vitesse et l\'accélération des corps dynamiques', 'Jaune : la vitesse. Rose : l\'accélération donnée par la gravité et les forces.'),
    voir('libre', 'Caméra libre', 'Tourner autour de la scène', 'Glisse pour tourner, molette pour zoomer, clic droit pour déplacer.'),
    bouton('Inspecteur', 'Clique sur un objet pour voir et changer ses réglages', b => { inspecte = !inspecte; b.ariaPressed = String(inspecte); inspecteur.ouvrir(inspecte); }),
    bouton('Pause', 'Arrête le temps du jeu', b => { pause = !pause; b.ariaPressed = String(pause); suivante.disabled = !pause; }),
    suivante,
    bouton('Ralenti', 'Quatre fois plus lent', b => { ralenti = !ralenti; b.ariaPressed = String(ralenti); }));
  boite.append(bouton('Comprendre', 'Voir comment la scène fonctionne', b => { barre.hidden = !barre.hidden; b.ariaPressed = String(!barre.hidden); if (barre.hidden) aide.textContent = ''; }), barre, aide);
  document.body.append(surface, boite);

  const oeil = camera.clone(), orbite = new OrbitControls(oeil, surface);
  surface.addEventListener('pointerup', rendreClavier);
  inspecteur.surveiller(surface);
  const liberer = () => {
    surface.hidden = !montre.libre;
    if (!montre.libre) return;
    oeil.position.copy(camera.position);
    orbite.target.copy(visee());
    orbite.update();
  };

  // --- les lignes, refaites à chaque image
  const poser = (l, sommets, couleurs, n) => {
    l.geometry.dispose();
    l.geometry = new T.BufferGeometry();
    l.geometry.setAttribute('position', new T.BufferAttribute(sommets, 3));
    l.geometry.setAttribute('color', new T.BufferAttribute(couleurs, n));
  };
  const a = new T.Vector3(), q = new T.Quaternion(), v = new T.Vector3(), cote = new T.Vector3(), bout = new T.Vector3();
  const dessiner = (scene, monde, objets) => {
    if (groupe.parent !== scene) scene.add(groupe);
    inspecteur.dessiner();
    repere.visible = montre.axes;
    cadre.visible = montre.libre;
    if (montre.libre) { cadre.update(); orbite.update(); }
    coques.visible = montre.collisionneurs;
    if (coques.visible) { const {vertices, colors} = monde.debugRender(); poser(coques, vertices, colors, 4); }
    traits.visible = montre.axes || montre.vecteurs;
    if (!traits.visible) return;
    const p = [], c = [], ligne = (de, vers, couleur) => { p.push(de.x, de.y, de.z, vers.x, vers.y, vers.z); c.push(...couleur, ...couleur); };
    const fleche = (de, sens, couleur) => {
      if (sens.length() < 0.05) return;
      bout.copy(de).add(sens);
      ligne(de, bout, couleur);
      cote.set(sens.z, 0, -sens.x);
      if (cote.lengthSq() < 1e-6) cote.set(1, 0, 0);
      cote.normalize().multiplyScalar(0.12);
      const recul = sens.clone().setLength(Math.min(0.25, sens.length() / 2));
      for (const k of [1, -1]) ligne(bout, bout.clone().sub(recul).addScaledVector(cote, k), couleur);
    };
    const origine = new T.Vector3();
    if (montre.axes) for (const [sens, couleur] of [[[5, 0, 0], ROUGE], [[0, 5, 0], VERT], [[0, 0, 5], BLEU]]) fleche(origine, v.set(...sens), couleur);
    const vus = [...objets.values()].filter(o => o.visible);
    for (const o of vus) {
      o.racine.getWorldPosition(a);
      if (montre.axes && (vus.length < TROP || o.genre === 'dynamique')) {
        o.racine.getWorldQuaternion(q);
        for (const [sens, couleur] of [[[0.9, 0, 0], ROUGE], [[0, 0.9, 0], VERT], [[0, 0, 0.9], BLEU]]) ligne(a, v.set(...sens).applyQuaternion(q).add(a), couleur);
      }
      if (montre.vecteurs && o.genre === 'dynamique' && !o.parent && o.corps.isEnabled()) {
        fleche(a, v.copy(o.corps.linvel()).multiplyScalar(0.3), JAUNE);
        v.copy(monde.gravity);
        if (o.pousse) v.addScaledVector(o.pousse, 1 / o.masse);
        fleche(a, v.multiplyScalar(0.08), ROSE);
      }
    }
    poser(traits, new Float32Array(p), new Float32Array(c), 3);
  };

  return {
    dessiner,
    camera: () => (montre.libre ? oeil : camera),
    ajuster () { oeil.aspect = camera.aspect; oeil.updateProjectionMatrix(); },
    // Le jeu avance-t-il cette fois-ci ?
    avance () {
      if (pause) return pas-- > 0 || (pas = 0, false);
      return !ralenti || compte++ % 4 === 0;
    },
    // Le temps du jeu, en secondes : les blocs « attendre » s'arrêtent et ralentissent aussi.
    horloge () {
      const t = performance.now();
      ici += pause ? 0 : (t - avant) / (ralenti ? 4000 : 1000);
      avant = t;
      return ici;
    },
    sauter (secondes) { if (pause) ici += secondes; }
  };
}
