// L'inspecteur : on clique sur un objet pour voir ses réglages et les changer
// pendant que le jeu roule. Chaque réglage montre le bloc et la ligne de Python
// qui font la même chose, pour les remettre ensuite dans son programme.
import * as T from 'three';

const STYLE = `
#inspecteur { position: fixed; z-index: 5; top: 0; left: 0; bottom: 0; width: min(290px, 62%); box-sizing: border-box; overflow: auto; padding: 10px; font: 13px/1.35 sans-serif; color: #fff; background: #14161fee; }
#inspecteur[hidden], #viser[hidden] { display: none; }
#inspecteur select, #inspecteur input { font: inherit; color: #fff; background: #2a2e3d; border: 1px solid #6b7288; border-radius: 5px; padding: 3px 5px; min-width: 0; width: 100%; box-sizing: border-box; }
#inspecteur input[type=color] { padding: 1px; height: 26px; }
#inspecteur :focus-visible { outline: 2px solid #ffd84d; outline-offset: 1px; }
#inspecteur p { margin: 6px 0; color: #c9cede; }
#inspecteur section { border-top: 1px solid #ffffff2e; margin-top: 9px; padding-top: 7px; }
#inspecteur h2 { font-size: 13px; margin: 0 0 5px; }
#inspecteur .champs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
#inspecteur label { display: block; color: #c9cede; }
#inspecteur label.large { grid-column: span 2; }
#inspecteur .bloc, #inspecteur code { display: block; margin-top: 5px; padding: 4px 7px; border-radius: 5px; overflow-wrap: anywhere; user-select: all; cursor: text; }
#inspecteur .bloc { background: #2f55a4; color: #fff; }
#inspecteur code { background: #0009; color: #cfe3ff; font: 12px/1.4 monospace; }
#viser { position: fixed; inset: 0; z-index: 2; cursor: crosshair; touch-action: none; }`;

const GENRES = ['dynamique', 'cinématique', 'statique', 'capteur', 'aucun'];
const xyz = lettre => ['x', 'y', 'z'].map(a => ({nom: a, pas: lettre === 'r' ? 5 : 0.1, lire: (o, api) => api.lire(o.id, lettre + a)}));
const nombre = (nom, cle, pas, plus) => ({nom, pas, lire: o => (o[cle] === null ? '' : o[cle]), ...plus});
// Une section : ses champs, ce qui l'applique, et le bloc et le Python qui font pareil.
const SECTIONS = [
  {titre: 'Position (mètres)', champs: xyz('p'), appliquer: (api, id, v) => api.position(id, ...v),
    bloc: v => `mettre la position 3D à x: ${v[0]} y: ${v[1]} z: ${v[2]}`, python: v => `self.objet3d.position = ${v.join(', ')}`},
  {titre: 'Rotation (degrés)', champs: xyz('r'), appliquer: (api, id, v) => api.rotation(id, ...v),
    bloc: v => `mettre la rotation à x: ${v[0]} y: ${v[1]} z: ${v[2]} degrés`, python: v => `self.objet3d.rotation = ${v.join(', ')}`},
  {titre: 'Échelle', champs: xyz('e'), appliquer: (api, id, v) => api.echelle(id, ...v),
    bloc: v => `mettre l'échelle à x: ${v[0]} y: ${v[1]} z: ${v[2]}`, python: v => `self.objet3d.echelle = ${v.join(', ')}`},
  {titre: 'Couleur', champs: [{nom: 'couleur', genre: 'color', lire: o => o.couleur || '#ffffff'}], appliquer: (api, id, v) => api.couleur(id, v[0]),
    bloc: v => `matériau : couleur ${v[0]}`, python: v => `self.objet3d.couleur("${v[0]}")`},
  {titre: 'Matériau (de 0 à 1)', champs: [nombre('rugosité', 'rugosite', 0.05, {max: 1}), nombre('métal', 'metal', 0.05, {max: 1}), nombre('opacité', 'opacite', 0.05, {max: 1})],
    appliquer: (api, id, v) => api.materiau(id, ...v),
    bloc: v => `matériau : rugosité ${v[0]} métal ${v[1]} opacité ${v[2]}`, python: v => `self.objet3d.materiau(rugosite=${v[0]}, metal=${v[1]}, opacite=${v[2]})`},
  {titre: 'Corps rigide', champs: [{nom: 'genre', choix: GENRES, large: true, lire: o => o.genre}, nombre('masse (kg)', 'masse', 0.5, {min: 0.001}),
    {nom: 'rotation', choix: ['libre', 'bloquée'], large: true, lire: o => (o.verrou ? 'bloquée' : 'libre')}],
  appliquer: (api, id, v) => api.corps(id, v[0], v[1], v[2] === 'bloquée'),
  bloc: v => `corps rigide ${v[0]} masse ${v[1]} kg rotation ${v[2]}`, python: v => `self.objet3d.corps_rigide("${v[0]}", masse=${v[1]}, rotation="${v[2]}")`},
  {titre: 'Surface', champs: [nombre('rebond', 'rebond', 0.1), nombre('friction', 'friction', 0.1)], appliquer: (api, id, v) => api.surface(id, ...v),
    bloc: v => `surface : rebond ${v[0]} friction ${v[1]}`, python: v => `self.objet3d.surface(rebond=${v[0]}, friction=${v[1]})`},
  {titre: 'Vitesse (m/s)', si: o => o.genre === 'dynamique' && !o.parent, champs: xyz('v'), appliquer: (api, id, v) => api.vitesse(id, ...v),
    bloc: v => `mettre la vitesse à x: ${v[0]} y: ${v[1]} z: ${v[2]} m/s`, python: v => `self.objet3d.vitesse = ${v.join(', ')}`}
];

const el = (balise, reglages = {}, ...enfants) => {
  const e = Object.assign(document.createElement(balise), reglages);
  e.append(...enfants);
  return e;
};
const rond = v => (typeof v === 'number' ? Number(v.toFixed(2)) + 0 : v);

export function creerInspecteur ({camera, api, objets, scene, rendreClavier}) {
  let ouvert = false, choisi = null, liste = '';
  const cadre = new T.Box3Helper(new T.Box3(), '#ffd84d');
  Object.assign(cadre.material, {depthTest: false, transparent: true, toneMapped: false, fog: false});
  cadre.renderOrder = 12;
  cadre.frustumCulled = false;

  document.head.append(el('style', {textContent: STYLE}));
  const menu = el('select', {ariaLabel: 'Objet à inspecter'}), note = el('p'), corps = el('div');
  const boite = el('aside', {id: 'inspecteur', hidden: true, ariaLabel: 'Inspecteur'}, menu, note, corps);
  const surface = el('div', {id: 'viser', hidden: true});
  document.body.append(surface, boite);
  // Ce qu'on écrit ici ne doit pas faire bouger le jeu.
  for (const quoi of ['keydown', 'keyup', 'keypress']) boite.addEventListener(quoi, e => e.stopPropagation());
  boite.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { document.activeElement.blur(); rendreClavier(); } });

  const parties = SECTIONS.map(s => {
    const entrees = s.champs.map(c => (c.choix ? el('select', {}, ...c.choix.map(v => new Option(v))) :
      el('input', c.genre ? {type: c.genre} : {type: 'number', step: c.pas, min: c.min ?? (c.max ? 0 : ''), max: c.max ?? ''})));
    const bloc = el('span', {className: 'bloc'}), python = el('code');
    const boiteS = el('section', {}, el('h2', {textContent: s.titre}),
      el('div', {className: 'champs'}, ...entrees.map((e, i) => el('label', {className: s.champs[i].large ? 'large' : ''}, s.champs[i].nom, e))), bloc, python);
    const partie = {s, entrees, bloc, python, boite: boiteS};
    for (const e of entrees) {
      e.addEventListener('input', () => {
        if (!choisi) return;
        // Un champ vide ou à moitié écrit : on attend la suite.
        const v = entrees.map((x, i) => (s.champs[i].pas ? x.valueAsNumber : x.value)).map((x, i) => (Number.isNaN(x) && entrees[i] !== e ? 0 : x));
        if (v.some(Number.isNaN)) return;
        s.appliquer(api(), choisi.id, v);
        ecrire(partie, v);
      });
      if (e.localName === 'select') e.addEventListener('change', rendreClavier);
    }
    return partie;
  });
  corps.append(...parties.map(p => p.boite), el('p', {textContent: 'Ces réglages durent jusqu\'à la fin de la partie. Pour les garder, remets les mêmes nombres dans tes blocs ou ton Python. Si un nombre revient tout seul, c\'est que ton programme le change à chaque image : essaie avec Pause.'}));

  const ecrire = (p, v) => {
    const [b, c] = [p.s.bloc(v.map(rond)), p.s.python(v.map(rond))];
    if (p.bloc.textContent !== b) { p.bloc.textContent = b; p.python.textContent = c; }
  };
  // Le premier du nom est le sprite, les autres sont ses clones. Un clone garde son numéro.
  const noms = new WeakMap(), rangs = {};
  const nomDe = o => {
    if (!noms.has(o)) {
      const n = rangs[o.nom] = (rangs[o.nom] ?? -1) + 1;
      noms.set(o, n ? `${o.nom} (clone ${n})` : o.nom);
    }
    return noms.get(o);
  };
  const choisir = o => { choisi = o; actualiser(); };
  menu.onchange = () => { choisir(objets().get(Number(menu.value)) || null); rendreClavier(); };

  // Garde les nombres à jour, sauf dans la section où on est en train d'écrire.
  const actualiser = () => {
    if (choisi && objets().get(choisi.id) !== choisi) choisi = null;
    const tous = [...objets().values()], cle = tous.map(o => o.id).join();
    if (cle !== liste && document.activeElement !== menu) {
      liste = cle;
      menu.replaceChildren(new Option('Choisis un objet…', ''), ...tous.map(o => new Option(nomDe(o), o.id)));
    }
    if (document.activeElement !== menu) menu.value = choisi ? choisi.id : '';
    corps.hidden = !choisi;
    const dit = !choisi ? 'Clique sur un objet de la scène, ou choisis-le dans la liste.' :
      [choisi.parent && `Enfant de ${nomDe(choisi.parent)} : sa position se compte à partir de lui.`, !choisi.visible && 'Il est caché, donc sans collisions.'].filter(Boolean).join(' ');
    if (note.textContent !== dit) note.textContent = dit;
    if (!choisi) return;
    for (const p of parties) {
      p.boite.hidden = !!p.s.si && !p.s.si(choisi);
      if (p.boite.hidden || p.boite.contains(document.activeElement)) continue;
      const v = p.s.champs.map(c => c.lire(choisi, api()));
      p.entrees.forEach((e, i) => { const t = String(rond(v[i])); if (e.value !== t) e.value = t; });
      ecrire(p, v.map(x => (x === '' ? 0 : x)));
    }
  };

  // --- viser avec la souris ou le doigt
  const rayon = new T.Raycaster(), point = new T.Vector2();
  const surveiller = zone => {
    let depart = null;
    zone.addEventListener('pointerdown', e => { depart = [e.clientX, e.clientY]; });
    zone.addEventListener('pointerup', e => {
      if (!ouvert || !depart || Math.hypot(e.clientX - depart[0], e.clientY - depart[1]) > 5) return;
      const r = document.querySelector('canvas').getBoundingClientRect();
      point.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
      rayon.setFromCamera(point, camera());
      const parRacine = new Map([...objets().values()].filter(o => o.visible).map(o => [o.racine, o]));
      const touches = rayon.intersectObjects([...parRacine.keys()], true).filter(t => t.object.isMesh);
      let n = touches.length ? touches[0].object : null;
      while (n && !parRacine.has(n)) n = n.parent; // du triangle touché jusqu'à son sprite
      choisir(n ? parRacine.get(n) : null);
      rendreClavier();
    });
  };
  surveiller(surface);

  return {
    surveiller,
    ouvrir (oui) {
      ouvert = oui;
      boite.hidden = surface.hidden = !oui;
      if (!oui) cadre.removeFromParent();
      else actualiser();
    },
    dessiner () {
      if (!ouvert) return;
      actualiser();
      cadre.visible = !!choisi && choisi.visible;
      if (!cadre.visible) return;
      if (cadre.parent !== scene()) scene().add(cadre);
      cadre.box.setFromObject(choisi.visuel);
      if (cadre.box.isEmpty()) { choisi.racine.getWorldPosition(cadre.box.min); cadre.box.max.copy(cadre.box.min); }
      cadre.box.expandByScalar(0.04);
    }
  };
}
