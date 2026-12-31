// La vraie 3D des jeux Marquis : three.js dessine, Rapier fait la physique.
// Le jeu reste en Python : moteur/marquis.py (Scene3D et Objet3D) appelle les
// fonctions rendues par `creer`, avec le numéro de l'objet.
//
// Repère habituel de three.js et de glTF : x vers la droite, y vers le haut, z
// vers le joueur, en mètres. L'avant d'un objet est son axe -z. Une rotation
// positive autour de y tourne vers la gauche.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {clone as cloner} from 'three/addons/utils/SkeletonUtils.js';
import R from '@dimforge/rapier3d-compat';
import {creerVue} from './comprendre.js';
import {JET, creerParticules} from './particules.js';
import {TOUT_FAITS, habiller, verifier} from './shaders.js';

const RAD = Math.PI / 180, PAS = 1 / 60, HAUT = new T.Vector3(0, 1, 0);
// Une valeur folle (« pas un nombre », infini) ferait planter la physique.
const sage = (v, max = 1e4) => (Number.isFinite(v) ? Math.min(Math.max(v, -max), max) : 0);
const vecteur = (x, y, z, max) => new T.Vector3(sage(x, max), sage(y, max), sage(z, max));
const couleurDe = c => new T.Color(/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff');
const COURBES = {
  'linéaire': t => t, 'douce': t => t * t * (3 - 2 * t), 'accélère': t => t * t, 'freine': t => 1 - (1 - t) ** 2,
  'élastique': t => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * 2.0944) + 1),
  'rebondit': t => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  }
};

export async function creer (canvas, calque, rendreClavier = () => {}) {
  await R.init();
  let rendu;
  try {
    rendu = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  } catch (e) {
    throw new Error('Ce navigateur ne peut pas dessiner en 3D (WebGL 2 est absent ou désactivé).');
  }
  const gl = rendu.getContext();
  rendu.shadowMap.enabled = true;
  rendu.toneMapping = T.NeutralToneMapping;
  const reflets = new T.PMREMGenerator(rendu), chambre = reflets.fromScene(new RoomEnvironment(), 0.04).texture;
  const dessus = calque.getContext('2d'), temps = {value: 0}, modeles = new Map(), particules = creerParticules(temps);
  const camera = new T.PerspectiveCamera(60, 4 / 3, 0.1, 500);
  let scene, monde, file, soleil, ambiance, objets, parCollider, eclats, vue, prochain = 1;

  const recommencer = () => {
    if (monde) {
      for (const o of objets.values()) jeter(o);
      for (const e of eclats) { e.maille.geometry.dispose(); e.maille.material.dispose(); }
      soleil.dispose();
      monde.free();
      file.free();
    }
    scene = new T.Scene();
    scene.background = couleurDe('#8fc7ea');
    scene.environment = chambre; // pour que le métal ait quelque chose à refléter
    scene.environmentIntensity = 0.35;
    monde = new R.World({x: 0, y: -9.81, z: 0});
    monde.timestep = PAS;
    file = new R.EventQueue(true);
    objets = new Map(); parCollider = new Map(); eclats = [];
    // De quoi voir quelque chose, comme la scène de départ de Blender.
    ambiance = new T.AmbientLight('#ffffff', 0.8);
    soleil = new T.DirectionalLight('#ffffff', 2.5);
    soleil.castShadow = true;
    soleil.shadow.mapSize.set(2048, 2048);
    soleil.shadow.normalBias = 0.04;
    Object.assign(soleil.shadow.camera, {left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 140});
    scene.add(ambiance, soleil, soleil.target);
    vue = {suivi: 0, distance: 10, hauteur: 5, mode: 'loin', neuve: true, vers: new T.Vector3(), soleil: new T.Vector3(18, 40, 22)};
    camera.fov = 60;
    camera.updateProjectionMatrix();
    camera.position.set(0, 5, 12);
    camera.lookAt(vue.vers);
    temps.value = 0;
    particules.entrer(scene);
  };

  // ------------------------------------------------- ce qu'on voit : maillages
  const maillages = (o, faire) => o.visuel.traverse(m => { if (m.isMesh) faire(m); });
  const geometrie = o => {
    const {forme, l, h, p} = o, n = o.sommets ? 24 : 1; // un shader de sommets a besoin de sommets
    if (forme === 'boule') return new T.SphereGeometry(l / 2, 40, 24).scale(1, h / l, p / l);
    if (forme === 'cylindre') return new T.CylinderGeometry(l / 2, l / 2, h, 40, n).scale(1, 1, p / l);
    if (forme === 'cône') return new T.ConeGeometry(l / 2, h, 40, n).scale(1, 1, p / l);
    if (forme === 'capsule') return new T.CapsuleGeometry(l / 2, Math.max(0.01, h - l), 8, 24);
    if (forme === 'anneau') return new T.TorusGeometry(l / 2, h / 2, 16, 48);
    if (forme === 'plan') return new T.PlaneGeometry(l, p, o.sommets ? 96 : 1, o.sommets ? 96 : 1).rotateX(-Math.PI / 2);
    return new T.BoxGeometry(l, h, p, n, n, n);
  };
  const jeterVisuel = o => {
    if (!o.visuel) return;
    maillages(o, m => { if (!o.modele) m.geometry.dispose(); if (m.material !== m.origine) m.material.dispose(); });
    if (o.melangeur) o.melangeur.stopAllAction();
    o.racine.remove(o.visuel);
  };
  const montrerForme = o => {
    jeterVisuel(o);
    o.melangeur = o.action = null;
    const m = o.modele && modeles.get(o.modele);
    if (m) {
      const copie = cloner(m.scene);
      copie.rotation.y += Math.PI; // un fichier glTF regarde vers +z
      o.visuel = new T.Group();
      o.visuel.add(copie);
      copie.traverse(x => { if (x.isMesh) x.origine = x.material; });
      if (m.animations.length) o.melangeur = new T.AnimationMixer(copie);
    } else {
      o.visuel = o.forme === 'vide' ? new T.Group() : new T.Mesh(geometrie(o));
    }
    o.racine.add(o.visuel);
    // La boîte qui l'entoure, avant l'échelle : elle sert au collisionneur.
    o.visuel.updateWorldMatrix(false, true);
    const parent = o.racine.parent, place = o.racine.matrixWorld.clone();
    o.racine.matrixWorld.identity();
    o.visuel.updateMatrixWorld(true);
    const boite = new T.Box3().setFromObject(o.visuel);
    o.racine.matrixWorld.copy(place);
    if (parent) o.racine.updateMatrixWorld(true);
    o.centre = boite.getCenter(new T.Vector3());
    o.boite = boite.getSize(new T.Vector3());
    if (o.forme === 'vide' && !m) { o.centre.set(0, 0, 0); o.boite.set(o.l, o.h, o.p); }
    peindre(o);
  };
  // Les réglages du matériau. Un matériau neuf seulement si son shader change :
  // la carte graphique doit alors le compiler.
  const peindre = o => {
    const cle = `${o.fragments}\n---\n${o.sommets}`;
    maillages(o, m => {
      if (m.habit !== cle || !m.material) {
        const avant = m.material;
        m.material = m.origine ? m.origine.clone() : new T.MeshStandardMaterial();
        if (o.fragments || o.sommets) habiller(m.material, o.fragments, o.sommets, {temps, choc: o.choque});
        if (avant && avant !== m.origine) avant.dispose();
        m.habit = cle;
      }
      const mat = m.material, vitre = m.origine ? m.origine.transparent : false;
      if (o.couleur || !m.origine) mat.color = couleurDe(o.couleur || '#ffffff');
      if (o.rugosite !== null) { mat.roughness = o.rugosite; mat.metalness = o.metal; }
      if (o.emission && mat.emissive) { mat.emissive = couleurDe(o.emission[0]); mat.emissiveIntensity = o.emission[1]; }
      mat.opacity = o.opacite * (m.origine ? m.origine.opacity : 1);
      const transparent = vitre || o.opacite < 1 || /\bopacite\b/.test(o.fragments);
      if (mat.transparent !== transparent) { mat.transparent = transparent; mat.needsUpdate = true; }
      if (o.forme === 'plan') mat.side = T.DoubleSide;
      m.castShadow = o.forme !== 'plan' && o.opacite > 0.5;
      m.receiveShadow = true;
      m.frustumCulled = !m.isSkinnedMesh && !o.sommets;
    });
  };

  // ------------------------------------------- ce qui se touche : corps rigides
  const mobile = o => o.genre === 'dynamique' && !o.parent;
  const enveloppe = o => {
    const e = o.racine.scale, [sx, sy, sz] = [e.x, e.y, e.z].map(v => Math.max(0.001, Math.abs(v)));
    const x = Math.max(0.02, o.boite.x * sx), y = Math.max(0.02, o.boite.y * sy), z = Math.max(0.02, o.boite.z * sz);
    let quoi = o.collision;
    if (quoi === 'automatique') quoi = o.modele || ['cube', 'plan', 'vide'].includes(o.forme) ? 'boîte' : o.forme === 'anneau' || o.forme === 'boule' && Math.max(x, y, z) > 1.1 * Math.min(x, y, z) ? 'enveloppe' : o.forme;
    let d = null;
    if (quoi === 'boule') d = R.ColliderDesc.ball(Math.max(x, y, z) / 2);
    if (quoi === 'cylindre') d = R.ColliderDesc.cylinder(y / 2, Math.max(x, z) / 2);
    if (quoi === 'cône') d = R.ColliderDesc.cone(y / 2, Math.max(x, z) / 2);
    if (quoi === 'capsule') { const r = Math.min(Math.max(x, z), y) / 2; d = R.ColliderDesc.capsule(Math.max(0.005, y / 2 - r), r); }
    if (quoi === 'enveloppe') {
      const points = [], v = new T.Vector3(), inverse = o.racine.matrixWorld.clone().invert();
      maillages(o, m => {
        const a = m.geometry.attributes.position, pas = Math.max(1, Math.floor(a.count / 3000));
        for (let i = 0; i < a.count; i += pas) {
          v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).applyMatrix4(inverse).multiply(e).sub(o.centre.clone().multiply(e));
          points.push(v.x, v.y, v.z);
        }
      });
      d = R.ColliderDesc.convexHull(new Float32Array(points));
      const brute = d && d.shape.intoRaw(); // rien, si les points n'ont pas de volume
      if (brute) brute.free(); else d = null;
    }
    o.demi = new T.Vector3(x / 2, y / 2, z / 2);
    o.rond = quoi === 'boule' ? Math.max(x, y, z) / 2 : 0;
    d = d || R.ColliderDesc.cuboid(x / 2, y / 2, z / 2);
    return d.setTranslation(o.centre.x * e.x, o.centre.y * e.y, o.centre.z * e.z);
  };
  const oublier = o => {
    if (!o.corps) return;
    parCollider.delete(o.collider.handle);
    for (const a of o.contacts) a.contacts.delete(o);
    o.contacts.clear();
    o.recents.clear();
    monde.removeRigidBody(o.corps);
    o.corps = o.collider = null;
  };
  const place = new T.Vector3(), tour = new T.Quaternion();
  const rebatir = o => {
    const v = o.corps && mobile(o) && o.corps.isDynamic() ? [o.corps.linvel(), o.corps.angvel()] : null;
    oublier(o);
    o.racine.updateWorldMatrix(true, true);
    o.racine.getWorldPosition(place);
    o.racine.getWorldQuaternion(tour);
    const d = mobile(o) ? R.RigidBodyDesc.dynamic().setCcdEnabled(true) : R.RigidBodyDesc.kinematicPositionBased();
    d.setTranslation(place.x, place.y, place.z).setRotation(tour);
    if (o.verrou) d.lockRotations();
    o.corps = monde.createRigidBody(d);
    // Attaché à un autre ou « capteur » : il sent les contacts sans pousser.
    o.collider = monde.createCollider(enveloppe(o).setMass(o.masse).setRestitution(o.rebond).setFriction(o.friction)
      .setSensor(o.genre === 'capteur' || !!o.parent).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
      .setActiveCollisionTypes(R.ActiveCollisionTypes.ALL), o.corps);
    parCollider.set(o.collider.handle, o);
    if (!o.visible || o.genre === 'aucun') o.corps.setEnabled(false);
    if (v && mobile(o)) { o.corps.setLinvel(v[0], true); o.corps.setAngvel(v[1], true); }
  };
  const touchable = o => o.visible && o.genre !== 'aucun';

  // --------------------------------------------------------------- objets
  const jeter = o => { jeterVisuel(o); o.racine.removeFromParent(); };
  const ajouter = (nom, o) => {
    const id = prochain++;
    Object.assign(o, {id, nom, racine: new T.Group(), visuel: null, corps: null, collider: null, contacts: new Set(), recents: new Set(),
      choc: 0, choque: {value: 0}, parent: null, lampe: null, force: null});
    o.racine.visible = o.visible;
    scene.add(o.racine);
    objets.set(id, o);
    return o;
  };
  const de = id => objets.get(id);
  const synchroniser = o => { // la place voulue par le jeu, vers la physique
    o.racine.updateWorldMatrix(true, false);
    o.racine.getWorldPosition(place);
    o.racine.getWorldQuaternion(tour);
    const avant = o.corps.translation(), loin = Math.hypot(place.x - avant.x, place.y - avant.y, place.z - avant.z);
    if (!mobile(o) && touchable(o) && loin < 1) { // un petit pas entraîne ce qui est posé dessus
      o.corps.setNextKinematicTranslation(place);
      o.corps.setNextKinematicRotation(tour);
    } else {
      o.corps.setTranslation(place, true);
      o.corps.setRotation(tour, true);
    }
    for (const e of objets.values()) if (e.parent === o) synchroniser(e);
  };
  const detacher = o => { if (o.parent) { scene.attach(o.racine); o.parent = null; } };
  const avantDe = o => new T.Vector3(0, 0, -1).applyQuaternion(o.racine.getWorldQuaternion(tour));
  const local = (o, v) => v.applyQuaternion(o.racine.quaternion);
  const lancerRayon = (o, sens, max) => {
    const c = o.corps.translation(), touche = monde.castRay(new R.Ray(c, sens), max, true, undefined, undefined, undefined, o.corps, a => !a.isSensor());
    return touche ? touche.timeOfImpact : max;
  };
  const auSol = o => {
    if (!o.corps.isEnabled()) return false;
    const {x, y, z} = o.collider.translation(), d = o.demi, q = o.corps.rotation(), v = new T.Vector3();
    // La demi-hauteur, même si l'objet est penché.
    let bas = o.rond;
    if (!bas) for (const [a, e] of [[d.x, [1, 0, 0]], [d.y, [0, 1, 0]], [d.z, [0, 0, 1]]]) bas += a * Math.abs(v.set(...e).applyQuaternion(q).y);
    for (const [a, b] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) {
      const r = new R.Ray({x: x + a * d.x, y, z: z + b * d.z}, {x: 0, y: -1, z: 0});
      if (monde.castRay(r, bas + 0.12, true, undefined, undefined, undefined, o.corps, c => !c.isSensor())) return true;
    }
    return false;
  };

  // ------------------------------------------------------------ une image
  const avancer = ips => {
    const tours = Math.max(1, Math.round(60 / ips));
    temps.value += tours * PAS;
    for (const o of objets.values()) { o.recents.clear(); o.choc = 0; }
    for (let i = 0; i < tours; i++) {
      const g = monde.gravity;
      for (const o of objets.values()) {
        if (!mobile(o) || !touchable(o)) continue;
        if (o.force) o.corps.applyImpulse({x: o.force.x * PAS, y: o.force.y * PAS, z: o.force.z * PAS}, true);
        o.avant = o.corps.linvel();
      }
      monde.step(file);
      file.drainCollisionEvents((a, b, debut) => {
        const oa = parCollider.get(a), ob = parCollider.get(b);
        if (!oa || !ob) return;
        if (debut) { oa.contacts.add(ob); ob.contacts.add(oa); oa.recents.add(ob); ob.recents.add(oa); }
        else { oa.contacts.delete(ob); ob.contacts.delete(oa); }
      });
      for (const o of objets.values()) {
        if (!mobile(o) || !touchable(o) || o.corps.isSleeping()) continue;
        const v = o.corps.linvel(), w = o.avant;
        o.choc = Math.max(o.choc, Math.hypot(v.x - w.x - g.x * PAS, v.y - w.y - g.y * PAS, v.z - w.z - g.z * PAS));
      }
    }
    for (const o of objets.values()) {
      o.pousse = o.force; // pour la vue « Comprendre »
      o.force = null;
      const u = o.choque;
      u.value = Math.max(u.value - 0.04 * tours, o.choc > 1.5 ? Math.min(1, o.choc / 12) : 0);
      if (o.melangeur) o.melangeur.update(tours * PAS);
      if (!mobile(o) || !touchable(o)) continue;
      const p = o.corps.translation();
      if (p.y < -500) { o.corps.setLinvel({x: 0, y: 0, z: 0}, false); o.corps.sleep(); } // tombé pour toujours
      o.racine.position.copy(p);
      o.racine.quaternion.copy(o.corps.rotation());
    }
    for (const o of objets.values()) if (o.parent) synchroniser(o);
    eclats = eclats.filter(e => {
      e.age += tours * PAS / 0.45;
      if (e.age >= 1) { scene.remove(e.maille); e.maille.geometry.dispose(); e.maille.material.dispose(); return false; }
      e.maille.scale.setScalar(e.rayon * (0.2 + 0.8 * Math.sqrt(e.age)));
      e.maille.material.opacity = 0.75 * (1 - e.age);
      return true;
    });
  };
  const viser = () => {
    const o = de(vue.suivi);
    if (o) {
      const p = o.racine.getWorldPosition(new T.Vector3()), avant = avantDe(o), yeux = vue.mode === 'yeux';
      const plat = vue.mode === 'loin' ? new T.Vector3(0, 0, -1) : new T.Vector3(avant.x, 0, avant.z).normalize();
      const but = p.clone();
      if (yeux) but.y += vue.hauteur; else but.addScaledVector(plat, -vue.distance).addScaledVector(HAUT, vue.hauteur);
      const vers = yeux ? but.clone().add(avant) : p, k = vue.neuve || yeux ? 1 : 0.12;
      camera.position.lerp(but, k);
      vue.vers.lerp(vers, k);
      vue.neuve = false;
      camera.lookAt(vue.vers);
      o.racine.visible = o.visible && !yeux;
    }
    // Les ombres suivent ce qu'on regarde.
    soleil.target.position.copy(vue.vers);
    soleil.position.copy(vue.vers).addScaledVector(vue.soleil.clone().normalize(), 60);
  };

  // La finesse baisse toute seule sur un ordinateur lent.
  let finesse = 1, lentes = 0, derniere = 0, taille = [0, 0];
  const mesurer = () => {
    const t = performance.now(), d = t - derniere;
    derniere = t;
    if (d > 200) return;
    lentes = d > 28 ? lentes + 1 : Math.max(0, lentes - 0.5);
    if (lentes > 45 && finesse > 0.5) { finesse -= 0.25; lentes = 0; ajuster(...taille); }
  };
  const ajuster = (l, h) => {
    taille = [l, h];
    if (!l || !h) return;
    rendu.setPixelRatio(Math.min(devicePixelRatio, 2) * finesse);
    rendu.setSize(l, h, false);
    particules.hauteur(rendu.domElement.height);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    aide.ajuster();
  };
  const aide = creerVue({camera, visee: () => vue.vers, rendreClavier, api: () => api, objets: () => objets, scene: () => scene});
  recommencer();
  const montrer = () => {
    aide.dessiner(scene, monde, objets);
    rendu.render(scene, aide.camera());
  };

  const api = {
    ajuster, recommencer,
    // Lit d'avance un modèle .glb ou .gltf : le jeu n'attend pas après lui.
    async charger (nom, octets) {
      try {
        modeles.set(nom, await new GLTFLoader().parseAsync(octets.slice().buffer, ''));
      } catch (e) {
        throw new Error(`Le modèle 3D « ${nom} » est illisible. Exporte-le en .glb, sans compression. (${e.message || e})`);
      }
    },
    // --- la scène
    fond (couleur) { scene.background = couleurDe(couleur); if (scene.fog) scene.fog.color = couleurDe(couleur); },
    brouillard (couleur, debut, fin) { scene.fog = new T.Fog(couleurDe(couleur), sage(debut), Math.max(sage(fin), sage(debut) + 0.1)); },
    ambiante (couleur, intensite) {
      ambiance.color = couleurDe(couleur);
      ambiance.intensity = Math.max(0, sage(intensite, 100));
      scene.environmentIntensity = Math.min(0.35, ambiance.intensity * 0.45);
    },
    soleil (couleur, intensite, x, y, z) {
      soleil.color = couleurDe(couleur);
      soleil.intensity = Math.max(0, sage(intensite, 100));
      vue.soleil = vecteur(x, y, z);
      if (vue.soleil.length() < 0.01) vue.soleil.set(0, 1, 0);
    },
    gravite (x, y, z) {
      monde.gravity = vecteur(x, y, z, 1000);
      for (const o of objets.values()) if (mobile(o)) o.corps.wakeUp();
    },
    // --- la caméra
    champ (degres) { camera.fov = Math.min(Math.max(sage(degres), 5), 150); camera.updateProjectionMatrix(); },
    placerCamera (x, y, z, vx, vy, vz) {
      vue.suivi = 0;
      camera.position.copy(vecteur(x, y, z));
      vue.vers = vecteur(vx, vy, vz);
      camera.lookAt(vue.vers);
    },
    suivre (id, distance, hauteur, mode) {
      if (vue.suivi !== id || vue.mode !== mode) vue.neuve = true;
      Object.assign(vue, {suivi: id, distance: sage(distance), hauteur: sage(hauteur), mode});
    },
    // --- les objets
    nouveau (nom, visible) {
      const o = ajouter(nom, {forme: 'cube', l: 1, h: 1, p: 1, modele: '', genre: 'statique', collision: 'automatique', masse: 1, verrou: false,
        rebond: 0.2, friction: 0.6, couleur: '', rugosite: 0.6, metal: 0, emission: null, opacite: 1, fragments: '', sommets: '', jet: JET, visible});
      montrerForme(o);
      rebatir(o);
      return o.id;
    },
    copier (id) {
      const s = de(id), {forme, l, h, p, modele, genre, collision, masse, verrou, rebond, friction, couleur, rugosite, metal, emission, opacite, fragments, sommets, visible} = s;
      const o = ajouter(s.nom, {forme, l, h, p, modele, genre, collision, masse, verrou, rebond, friction, couleur, rugosite, metal, emission, opacite, fragments, sommets, visible});
      s.racine.updateWorldMatrix(true, false);
      s.racine.matrixWorld.decompose(o.racine.position, o.racine.quaternion, o.racine.scale);
      montrerForme(o);
      o.jet = s.jet;
      if (s.lampe) this.lampe(o.id, '#' + s.lampe.color.getHexString(), s.lampe.intensity, s.lampe.distance);
      rebatir(o);
      if (mobile(o) && mobile(s)) { o.corps.setLinvel(s.corps.linvel(), true); o.corps.setAngvel(s.corps.angvel(), true); }
      return o.id;
    },
    retirer (id) {
      const o = de(id);
      if (!o) return;
      for (const e of objets.values()) if (e.parent === o) { detacher(e); rebatir(e); }
      oublier(o);
      jeter(o);
      objets.delete(id);
    },
    montrer (id, oui) {
      const o = de(id);
      if (o.visible === oui) return;
      o.visible = o.racine.visible = oui;
      rebatir(o);
    },
    geometrie (id, forme, l, h, p) {
      const o = de(id), cote = v => Math.max(0.02, Math.abs(sage(v, 1000)));
      Object.assign(o, {forme, l: cote(l), h: cote(h), p: cote(p), modele: ''});
      if (o.rugosite === null) { o.rugosite = 0.6; o.metal = 0; }
      montrerForme(o);
      rebatir(o);
    },
    modele (id, nom) {
      const o = de(id), n = modeles.has(nom) ? nom : [...modeles.keys()].find(m => m.replace(/\.\w+$/, '') === nom);
      if (!n) return modeles.size ? `le modèle 3D « ${nom} » n'existe pas. Choix : ${[...modeles.keys()].join(', ')}` : `le modèle 3D « ${nom} » n'est pas dans le projet`;
      Object.assign(o, {modele: n, rugosite: null, couleur: ''}); // ses matériaux viennent du fichier
      montrerForme(o);
      rebatir(o);
      return '';
    },
    lire (id, quoi) {
      const o = de(id), r = o.racine;
      if (quoi[0] === 'p') return r.position[quoi[1]];
      if (quoi[0] === 'e') return r.scale[quoi[1]];
      // Les angles donnés par le jeu, tant que l'objet n'a pas tourné autrement :
      // la même rotation peut s'écrire avec d'autres nombres.
      if (quoi[0] === 'r' && o.angles && o.angles.q.angleTo(r.quaternion) < 1e-3) return o.angles[quoi[1]];
      if (quoi[0] === 'r') return new T.Euler().setFromQuaternion(r.quaternion, 'YXZ')[quoi[1]] / RAD;
      if (quoi[0] === 'v') return mobile(o) ? o.corps.linvel()[quoi[1]] : 0;
      return quoi === 'choc' ? o.choc : 0;
    },
    position (id, x, y, z) { const o = de(id); o.racine.position.copy(vecteur(x, y, z)); synchroniser(o); },
    rotation (id, x, y, z) {
      const o = de(id);
      o.racine.quaternion.setFromEuler(new T.Euler(sage(x, 1e9) * RAD, sage(y, 1e9) * RAD, sage(z, 1e9) * RAD, 'YXZ'));
      o.angles = {x: sage(x, 1e9), y: sage(y, 1e9), z: sage(z, 1e9), q: o.racine.quaternion.clone()};
      synchroniser(o);
    },
    echelle (id, x, y, z) { // jamais tout à fait 0 : un objet sans volume n'a plus d'orientation
      const o = de(id), e = vecteur(x, y, z, 1000);
      for (const a of ['x', 'y', 'z']) if (Math.abs(e[a]) < 0.001) e[a] = 0.001;
      o.racine.scale.copy(e);
      rebatir(o);
    },
    deplacer (id, x, y, z, enLocal) {
      const o = de(id), v = vecteur(x, y, z);
      o.racine.position.add(enLocal ? local(o, v) : v);
      synchroniser(o);
    },
    tourner (id, axe, degres, enLocal) {
      const o = de(id), a = {x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1]}[axe], q = new T.Quaternion().setFromAxisAngle(new T.Vector3(...a), sage(degres, 1e6) * RAD);
      if (enLocal) o.racine.quaternion.multiply(q); else o.racine.quaternion.premultiply(q);
      synchroniser(o);
    },
    regarder (id, cible, aPlat) {
      const o = de(id), v = de(cible).racine.getWorldPosition(new T.Vector3()).sub(o.racine.getWorldPosition(new T.Vector3()));
      if (aPlat) v.y = 0;
      if (v.lengthSq() < 1e-6) return;
      const m = new T.Matrix4().lookAt(new T.Vector3(), v, HAUT); // son axe -z vers la cible
      o.racine.quaternion.setFromRotationMatrix(m);
      synchroniser(o);
    },
    placerComme (id, cible) {
      const o = de(id);
      de(cible).racine.getWorldPosition(o.racine.position);
      de(cible).racine.getWorldQuaternion(o.racine.quaternion);
      synchroniser(o);
    },
    distance: (id, cible) => de(id).racine.getWorldPosition(new T.Vector3()).distanceTo(de(cible).racine.getWorldPosition(new T.Vector3())),
    attacher (id, cible) {
      const o = de(id), parent = cible ? de(cible) : null;
      for (let p = parent; p; p = p.parent) if (p === o) return 'un objet ne peut pas être attaché à lui-même';
      detacher(o);
      if (parent) { parent.racine.attach(o.racine); o.parent = parent; }
      rebatir(o);
      return '';
    },
    // --- le matériau
    couleur (id, c) { const o = de(id); o.couleur = c; peindre(o); },
    materiau (id, rugosite, metal, opacite) {
      const o = de(id), part = v => Math.min(Math.max(sage(v), 0), 1);
      Object.assign(o, {rugosite: part(rugosite), metal: part(metal), opacite: part(opacite)});
      peindre(o);
    },
    emission (id, c, force) { const o = de(id); o.emission = [c, Math.max(0, sage(force, 100))]; peindre(o); },
    // Rend le message de l'erreur, ou un texte vide.
    shader (id, code, sommets) {
      const o = de(id), cle = sommets ? 'sommets' : 'fragments', tout = TOUT_FAITS[code.trim().toLowerCase()];
      const r = tout === undefined || sommets && tout ? verifier(gl, code, sommets) : {code: tout};
      if (r.erreur) return r.erreur;
      if (o[cle] === r.code) return '';
      const avant = !!o.sommets;
      o[cle] = r.code;
      if (!o.modele && avant !== !!o.sommets) montrerForme(o); else peindre(o);
      return '';
    },
    lampe (id, couleur, intensite, portee) {
      const o = de(id);
      if (!o.lampe) o.racine.add(o.lampe = new T.PointLight());
      o.lampe.color = couleurDe(couleur);
      o.lampe.intensity = Math.max(0, sage(intensite, 1e5));
      o.lampe.distance = Math.max(0, sage(portee));
    },
    // --- la physique
    corps (id, genre, masse, verrou) {
      Object.assign(de(id), {genre, masse: Math.min(Math.max(sage(masse, 1e6), 0.001), 1e6), verrou});
      rebatir(de(id));
    },
    collisionneur (id, quoi) { de(id).collision = quoi; rebatir(de(id)); },
    surface (id, rebond, friction) {
      const o = de(id);
      o.rebond = Math.min(Math.max(sage(rebond), 0), 1.2);
      o.friction = Math.max(sage(friction, 100), 0);
      o.collider.setRestitution(o.rebond);
      o.collider.setFriction(o.friction);
    },
    vitesse (id, x, y, z, enLocal) {
      const o = de(id), v = vecteur(x, y, z, 500);
      if (mobile(o)) o.corps.setLinvel(enLocal ? local(o, v) : v, true);
    },
    marcher (id, v, ips) { // vers l'avant, à plat, sans toucher à la chute
      const o = de(id), a = avantDe(o);
      a.y = 0;
      a.normalize().multiplyScalar(sage(v, 500));
      if (mobile(o)) return o.corps.setLinvel({x: a.x, y: o.corps.linvel().y, z: a.z}, true);
      o.racine.position.addScaledVector(a, 1 / ips);
      synchroniser(o);
    },
    impulsion (id, x, y, z, enLocal) {
      const o = de(id), v = vecteur(x, y, z, 1e6);
      if (mobile(o) && touchable(o)) o.corps.applyImpulse(enLocal ? local(o, v) : v, true);
    },
    force (id, x, y, z, enLocal) {
      const o = de(id), v = vecteur(x, y, z, 1e6);
      o.force = (o.force || new T.Vector3()).add(enLocal ? local(o, v) : v);
    },
    rayon: id => { const o = de(id); return lancerRayon(o, avantDe(o), 1000); },
    auSol: id => auSol(de(id)),
    touche (id, nom) {
      const o = de(id);
      for (const a of o.contacts) if (a.nom === nom && a.visible) return true;
      for (const a of o.recents) if (a.nom === nom && a.visible && objets.has(a.id)) return true;
      return false;
    },
    exploser (id, force, rayon) {
      const ici = de(id), c = ici.racine.getWorldPosition(new T.Vector3()), r = Math.max(0.1, sage(rayon, 1000)), f = sage(force, 1e5);
      for (const o of objets.values()) {
        if (o === ici || !mobile(o) || !touchable(o)) continue;
        const d = new T.Vector3().copy(o.corps.translation()).sub(c), loin = d.length();
        if (loin > r) continue;
        if (loin < 0.01) d.set(0, 1, 0); else d.divideScalar(loin);
        d.y += 0.4;
        o.corps.applyImpulse(d.multiplyScalar(f * (1 - loin / r)), true);
      }
      const maille = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshBasicMaterial({color: '#ffb040', transparent: true, depthWrite: false}));
      maille.position.copy(c);
      maille.scale.setScalar(0.01);
      scene.add(maille);
      eclats.push({maille, age: 0, rayon: r * 0.7});
    },
    // --- les particules et le son
    jet (id, x, y, z, ouverture, gravite, additif) { de(id).jet = {sens: [sage(x), sage(y), sage(z)], ouverture: sage(ouverture), gravite: sage(gravite, 1000), additif}; },
    particules (id, n, couleur, taille, vitesse, duree) {
      const o = de(id), rvb = [1, 3, 5].map(i => parseInt(couleur.slice(i, i + 2), 16) / 255);
      particules.lancer(o.racine.getWorldPosition(new T.Vector3()), o.racine.getWorldQuaternion(new T.Quaternion()), sage(n), rvb,
        Math.max(0, sage(taille, 100)), sage(vitesse, 1000), sage(duree, 60), o.jet);
    },
    // Ce qu'entend la caméra : la distance de l'objet, et de quel côté il est, de -1 à 1.
    ecouter (id) {
      camera.updateMatrixWorld();
      const p = camera.worldToLocal(de(id).racine.getWorldPosition(new T.Vector3())), d = p.length();
      return [d, d < 0.01 ? 0 : p.x / Math.max(d, 1)];
    },
    // --- l'animation
    entre: (a, b, t, courbe) => a + (b - a) * COURBES[courbe](Math.min(Math.max(t, 0), 1)),
    animation (id, nom, boucle, fondu) {
      const o = de(id), noms = o.modele ? modeles.get(o.modele).animations : [];
      const clip = noms.find(c => c.name === nom) || noms.find(c => c.name.toLowerCase() === nom.toLowerCase());
      if (!clip) return noms.length ? `l'animation « ${nom} » n'existe pas. Choix : ${noms.map(c => c.name).join(', ')}` : 'cet objet n\'a pas d\'animation : il faut un modèle .glb animé';
      const a = o.melangeur.clipAction(clip);
      if (o.action === a && (boucle || a.isRunning())) return '';
      a.reset().setLoop(boucle ? T.LoopRepeat : T.LoopOnce, Infinity);
      a.clampWhenFinished = true;
      a.play();
      if (o.action && o.action !== a) a.crossFadeFrom(o.action, Math.max(0, sage(fondu, 60)), false);
      o.action = a;
      return '';
    },
    // Le haut d'un objet à l'écran, de -1 à 1 : les bulles s'y accrochent.
    projeter (id) {
      const o = de(id), p = o.racine.localToWorld(new T.Vector3(o.centre.x, o.centre.y + o.boite.y / 2, o.centre.z)).project(aide.camera());
      return p.z < 1 ? [p.x, p.y] : [9, 9];
    },
    image (ips, bouge) {
      if (bouge) avancer(ips);
      viser();
      montrer();
      mesurer();
    },
    // En pause ou au ralenti : le jeu attend, mais on peut tourner autour.
    avance (ips) {
      const oui = aide.avance();
      if (oui) aide.sauter(1 / ips); else montrer();
      return oui;
    },
    horloge: aide.horloge,
    // Ce que pygame dessine par-dessus : textes, variables, sprites à plat.
    poserCalque (octets, l, h) {
      if (calque.width !== l || calque.height !== h) { calque.width = l; calque.height = h; }
      const vue8 = octets.getBuffer('u8clamped');
      try { dessus.putImageData(new ImageData(new Uint8ClampedArray(vue8.data), l, h), 0, 0); } finally { vue8.release(); }
    }
  };
  return api;
}
