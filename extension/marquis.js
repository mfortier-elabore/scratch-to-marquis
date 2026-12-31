// Les blocs Marquis pour TurboWarp : vitesse, gravité, animations, manettes et
// planches de sprites. Le traducteur connaît chaque bloc et l'écrit en Python;
// moteur/marquis.py contient la même logique, bloc par bloc.
//
// Dans TurboWarp : Extensions > Extension personnalisée > Fichier, en cochant
// « Exécuter sans bac à sable ».
(function (Scratch) {
  'use strict';
  if (!Scratch.extensions.unsandboxed) {
    throw new Error('Coche « Exécuter sans bac à sable » pour les blocs Marquis.');
  }
  const vm = Scratch.vm, runtime = vm.runtime;
  const nombre = v => Scratch.Cast.toNumber(v), texte = v => Scratch.Cast.toString(v);

  // ----------------------------------------------------------------- vitesse
  const CLE = Symbol('marquis');
  const etat = cible => cible[CLE] || (cible[CLE] = {vx: 0, vy: 0, animation: null, debut: 0});
  runtime.on('targetWasCreated', (nouveau, source) => {
    if (source && source[CLE]) nouveau[CLE] = Object.assign({}, source[CLE]);
  });
  runtime.on('PROJECT_START', () => { for (const c of runtime.targets) delete c[CLE]; });

  // --------------------------------------------------------------- animations
  // Les costumes « marche1, marche2… » ou « marche 1, marche 2… » forment
  // l'animation « marche », dans l'ordre de la liste des costumes.
  const images = (cible, nom) => {
    const trouvees = [];
    cible.getCostumes().forEach((c, i) => {
      const suite = c.name.startsWith(nom) ? c.name.slice(nom.length) : 'x';
      if (/^([ _-]?[0-9]+)?$/.test(suite)) trouvees.push(i);
    });
    return trouvees;
  };
  const rang = (debut, ips) => Math.floor((runtime.currentMSecs - debut) / 1000 * ips + 1e-6);

  // ----------------------------------------------------------------- manettes
  // Numéros de la « manette standard » des navigateurs.
  const BOUTONS = {A: 0, B: 1, X: 2, Y: 3, L: 4, R: 5, Select: 8, Start: 9, haut: 12, bas: 13, gauche: 14, droite: 15};
  const CLAVIER = {
    1: {haut: 'up arrow', bas: 'down arrow', gauche: 'left arrow', droite: 'right arrow',
        A: 'l', B: 'k', X: 'o', Y: 'i', L: 'u', R: 'p', Start: 'enter', Select: 'backspace'},
    2: {haut: 'w', bas: 's', gauche: 'a', droite: 'd', A: 'f', B: 'g', X: 'r', Y: 't', L: 'q', R: 'e'}
  };
  const STICK = {gauche: [0, -1], droite: [0, 1], haut: [1, -1], bas: [1, 1]};
  const appuie = (joueur, bouton) => {
    const touche = (CLAVIER[joueur] || {})[bouton];
    if (touche && runtime.ioDevices.keyboard.getKeyIsDown(touche)) return true;
    const manettes = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    const m = manettes[joueur - 1];
    if (!m) return false;
    if (m.buttons[BOUTONS[bouton]] && m.buttons[BOUTONS[bouton]].pressed) return true;
    const s = STICK[bouton];
    return !!s && (m.axes[s[0]] || 0) * s[1] > 0.4;
  };

  // ------------------------------------------------------------------ caméra
  // Le monde défile, l'arrière-plan, le stylo et les sprites fixés restent en
  // place. Rien n'est touché dans l'éditeur avant le premier bloc de caméra.
  const camera = {x: 0, y: 0, monde: null, milieu: [0, 0], suivi: null, prete: false};
  const FIXE = Symbol('marquis fixe'), VOULU = Symbol('marquis voulu');
  const fixe = cible => cible.isStage || !!cible[FIXE];
  const remplacer = (objet, nom, faire) => {
    const avant = objet[nom];
    objet[nom] = function (...a) { return faire.call(this, (...b) => avant.apply(this, b), ...a); };
  };
  // Fait croire à Scratch, le temps d'un calcul, que la scène a la taille du
  // monde. Scratch la veut centrée sur (0, 0) : si le monde ne l'est pas, on y
  // pousse le sprite, puis on le ramène.
  let pousse = null;
  const dansLeMonde = (cible, calcul, vue) => {
    const r = runtime.renderer, m = cible && fixe(cible) ? null : camera.monde, [mx, my] = camera.milieu;
    if (!m && !vue) return calcul();
    if (cible && (mx || my) && !pousse) {
      const placer = (x, y) => {
        cible.x += x; cible.y += y;
        r.updateDrawablePosition(cible.drawableID, [cible.x, cible.y]);
      };
      placer(-mx, -my);
      pousse = [mx, my];
      try { return dansLeMonde(cible, calcul); } finally { pousse = null; placer(mx, my); }
    }
    const garde = [runtime.stageWidth, runtime.stageHeight, r._xLeft, r._xRight, r._yBottom, r._yTop];
    const [l, h] = m || [garde[0], garde[1]], x = vue ? (m ? mx : camera.x) : 0, y = vue ? (m ? my : camera.y) : 0;
    [runtime.stageWidth, runtime.stageHeight, r._xLeft, r._xRight, r._yBottom, r._yTop] = [l, h, x - l / 2, x + l / 2, y - h / 2, y + h / 2];
    try { return calcul(); } finally {
      [runtime.stageWidth, runtime.stageHeight, r._xLeft, r._xRight, r._yBottom, r._yTop] = garde;
    }
  };
  const enPlace = cible => {
    if (cible.drawableID === undefined || cible.drawableID === null) return;
    const k = fixe(cible) ? 1 : 0;
    runtime.renderer.updateDrawablePosition(cible.drawableID, [cible.x + k * camera.x, cible.y + k * camera.y]);
  };
  const toutEnPlace = () => {
    for (const c of runtime.targets) {
      if (fixe(c)) enPlace(c);
      const bulle = c._customState && c._customState['Scratch.looks'];
      if (bulle && bulle.drawableId !== null && bulle.drawableId !== undefined && runtime.ext_scratch3_looks) runtime.ext_scratch3_looks._positionBubble(c);
    }
    const stylo = runtime.ext_pen;
    if (stylo && stylo._penDrawableId >= 0) runtime.renderer.updateDrawablePosition(stylo._penDrawableId, [camera.x, camera.y]);
  };
  const allerCamera = (x, y) => {
    if (camera.monde) {
      const [l, h] = [(camera.monde[0] - runtime.stageWidth) / 2, (camera.monde[1] - runtime.stageHeight) / 2];
      const [mx, my] = camera.milieu;
      x = Math.min(Math.max(x, mx - l), mx + l); y = Math.min(Math.max(y, my - h), my + h);
    }
    x = Math.round(x); y = Math.round(y);
    if (x === camera.x && y === camera.y) return;
    camera.x = x; camera.y = y;
    toutEnPlace();
    runtime.requestRedraw();
  };
  const preparerCamera = cible => {
    if (camera.prete || !runtime.renderer) return;
    camera.prete = true;
    const r = runtime.renderer, scene = runtime.getTargetForStage();
    const Cible = Object.getPrototypeOf(scene || cible);
    const actif = () => runtime.sequencer.activeThread && runtime.sequencer.activeThread.target;
    const suitLaCamera = () => { const c = actif(); return !(c && !c.isStage && fixe(c)); };

    remplacer(r, 'draw', function (dessiner) {
      if (!camera.x && !camera.y) return dessiner();
      const p = this._projection, q = p.slice();
      q[12] -= camera.x * p[0];
      q[13] -= camera.y * p[5];
      this._projection = q;
      try { dessiner(); } finally { this._projection = p; }
    });
    remplacer(r, 'clientSpaceToScratchBounds', (calculer, ...a) => {
      const b = calculer(...a);
      b.initFromBounds(b.left + camera.x, b.right + camera.x, b.bottom + camera.y, b.top + camera.y);
      return b;
    });
    // L'image d'un sprite qu'on déplace à la souris dans l'éditeur.
    remplacer(r, 'extractDrawableScreenSpace', (extraire, id) => {
      const d = extraire(id);
      d.x -= camera.x * r.canvas.clientWidth / runtime.stageWidth;
      d.y += camera.y * r.canvas.clientHeight / runtime.stageHeight;
      return d;
    });
    const cibleDe = id => runtime.targets.find(c => c.drawableID === id);
    remplacer(r, 'getFencedPositionOfDrawable', (calculer, id, p) => {
      const c = cibleDe(id), [x, y] = camera.monde && c && !fixe(c) && !pousse ? camera.milieu : [0, 0];
      const q = dansLeMonde(c, () => calculer(id, [p[0] - x, p[1] - y]));
      // Où il allait, si le bord vient de le retenir.
      if (c) c[VOULU] = q[0] + x === p[0] && q[1] + y === p[1] ? null : [...p, runtime.currentMSecs];
      return [q[0] + x, q[1] + y];
    });
    remplacer(r, '_touchingBounds', (calculer, id) => dansLeMonde(null, () => calculer(id), true));
    // Le stylo dessine sur l'écran, là où on voit le sprite.
    const decalage = () => {
      const [x, y] = suitLaCamera() ? [camera.x, camera.y] : [0, 0], [px, py] = pousse || [0, 0];
      return [x - px, y - py];
    };
    remplacer(r, 'penLine', (tracer, peau, trait, a, b, c, d) => {
      const [x, y] = decalage();
      tracer(peau, trait, a - x, b - y, c - x, d - y);
    });
    remplacer(r, 'penPoint', (tracer, peau, trait, a, b) => {
      const [x, y] = decalage();
      tracer(peau, trait, a - x, b - y);
    });
    remplacer(r, 'penStamp', (tamponner, peau, id) => {
      const d = r._allDrawables[id], [x, y] = d._position;
      d.updatePosition([x - camera.x, y - camera.y]);
      try { tamponner(peau, id); } finally { d.updatePosition([x, y]); }
    });
    const souris = runtime.ioDevices.mouse;
    remplacer(souris, 'getScratchX', lire => lire() + (suitLaCamera() ? camera.x : 0));
    remplacer(souris, 'getScratchY', lire => lire() + (suitLaCamera() ? camera.y : 0));

    // Un sprite fixé est dessiné ailleurs qu'à sa position : on l'y remet pour les calculs.
    remplacer(Cible, 'setXY', function (bouger, ...a) {
      if (!this[FIXE]) return bouger(...a);
      r.updateDrawablePosition(this.drawableID, [this.x, this.y]);
      bouger(...a);
      enPlace(this);
    });
    for (const nom of ['updateAllDrawableProperties', 'initDrawable']) {
      if (Cible[nom]) remplacer(Cible, nom, function (faire, ...a) { faire(...a); if (fixe(this)) enPlace(this); });
    }
    remplacer(Cible, 'getBounds', function (calculer) {
      const b = calculer();
      if (b && this[FIXE]) b.initFromBounds(b.left - camera.x, b.right - camera.x, b.bottom - camera.y, b.top - camera.y);
      return b;
    });
    remplacer(Cible, 'isTouchingEdge', function (calculer) { return dansLeMonde(this, calculer); });
    if (runtime.ext_scratch3_motion) {
      remplacer(runtime.ext_scratch3_motion, '_ifOnEdgeBounce', (rebondir, c) => dansLeMonde(c, () => rebondir(c)));
    }
    if (runtime.ext_scratch3_looks) {
      // La bulle reste dans l'écran, près de l'image du sprite.
      let enCours = false; // placer une bulle peut la retourner, donc la replacer
      remplacer(runtime.ext_scratch3_looks, '_positionBubble', (placer, c) => {
        if (enCours) return placer(c);
        enCours = true;
        const bornes = c.getBoundsForBubble, poser = r.updateDrawablePosition;
        c.getBoundsForBubble = function () {
          const b = bornes.call(this);
          b.initFromBounds(b.left - camera.x, b.right - camera.x, b.bottom - camera.y, b.top - camera.y);
          return b;
        };
        r.updateDrawablePosition = function (id, [x, y]) { return poser.call(this, id, [x + camera.x, y + camera.y]); };
        try { placer(c); } finally { enCours = false; delete c.getBoundsForBubble; r.updateDrawablePosition = poser; }
      });
    }
    runtime.on('AFTER_EXECUTE', () => {
      if (!camera.suivi) return;
      if (runtime.targets.includes(camera.suivi)) allerCamera(camera.suivi.x, camera.suivi.y);
      else camera.suivi = null;
    });
  };
  runtime.on('targetWasCreated', (nouveau, source) => {
    if (source && source[FIXE]) { nouveau[FIXE] = true; enPlace(nouveau); }
  });
  runtime.on('PROJECT_START', () => {
    if (runtime.targets.some(c => c.blocks.getScripts().some(b => c.blocks.getBlock(b).opcode === 'marquis_quandNote'))) ouvrirPiano();
    enleverDecor();
    if (blocsMurs(POSER.niveau).length) preparerCamera(runtime.getTargetForStage());
    if (!camera.prete) return;
    camera.monde = camera.suivi = null;
    camera.milieu = [0, 0];
    for (const c of runtime.targets) if (c[FIXE]) { delete c[FIXE]; enPlace(c); }
    allerCamera(0, 0);
  });

  // --------------------------------------------------------- niveau en tuiles
  // La même chose que marquis.Decor, ligne par ligne.
  const NOM_TUILE = /^tuile (\S)(?: (solide|plateforme|décor))?(?: (.+))?$/i;
  const TEINTES = ['#b05c4a', '#5c7ab0', '#68965c', '#b49650', '#8c64a0', '#828282'];
  const MARGE = 0.25; // un costume qui dépasse un peu dans le sol n'y reste pas pris
  const decor = {grille: [], tuiles: new Map(), dessins: [], taille: 40, gauche: 0, haut: 0, bords: null, liste: ''};
  const vide = c => c === undefined || ' .0'.includes(c);

  const enleverDecor = () => {
    const r = runtime.renderer;
    for (const [dessin, peau] of decor.dessins) {
      if (r._allDrawables[dessin]) r.destroyDrawable(dessin, 'pen');
      if (r._allSkins[peau]) r.destroySkin(peau);
    }
    Object.assign(decor, {grille: [], tuiles: new Map(), dessins: [], taille: 40, gauche: 0, haut: 0, bords: null});
    runtime.requestRedraw();
  };
  runtime.on('RUNTIME_DISPOSED', () => {
    if (!runtime.renderer) return;
    enleverDecor();
    camera.monde = camera.suivi = null;
    camera.milieu = [0, 0];
    if (camera.prete) allerCamera(0, 0);
  });

  const poserDecor = (lignes, taille) => {
    enleverDecor();
    const scene = runtime.getTargetForStage(), {stageWidth: L, stageHeight: H} = runtime;
    lignes = lignes.map(l => texte(l).toLowerCase());
    const colonnes = Math.max(0, ...lignes.map(l => l.length));
    const t = decor.taille = Math.min(Math.max(Math.round(taille), 4), 400);
    decor.grille = lignes.map(l => [...l.padEnd(colonnes)].map(c => (vide(c) ? null : c)));
    for (const c of scene.getCostumes()) {
      const m = c.name.match(NOM_TUILE), signe = m && m[1].toLowerCase();
      if (m && !decor.tuiles.has(signe)) decor.tuiles.set(signe, {genre: (m[2] || 'solide').toLowerCase(), nom: m[3] || m[1], costume: c});
    }
    decor.gauche = -Math.floor(L / 2);
    const bas = -Math.floor(H / 2), l = Math.max(colonnes * t, L), h = Math.max(lignes.length * t, H);
    decor.haut = bas + lignes.length * t;
    decor.bords = [decor.gauche, decor.gauche + l, bas, bas + h];
    if (runtime.renderer) dessinerDecor(colonnes, t);
    camera.monde = [l, h];
    camera.milieu = [decor.gauche + l / 2, bas + h / 2];
    allerCamera(camera.x, camera.y);
    // Au départ, un sprite a pu partir vers sa place avant que le niveau soit là.
    for (const c of runtime.targets) {
      const v = c[VOULU];
      if (v && v[2] === runtime.currentMSecs) c.setXY(v[0], v[1]);
    }
  };

  // En pas : l'éditeur d'images de Scratch met deux pixels par pas.
  const mesures = c => {
    const k = c.bitmapResolution || 1;
    return {largeur: c.size[0] / k, hauteur: c.size[1] / k, cx: c.rotationCenterX / k, cy: c.rotationCenterY / k};
  };
  const imageDeTuile = c => {
    const m = decor.tuiles.get(c), s = m && runtime.renderer._allSkins[m.costume.skinId]._silhouette;
    if (!s) return null;
    if (s.unlazy) s.unlazy();
    if (!s._colorData) return null;
    const toile = Object.assign(document.createElement('canvas'), {width: s._width, height: s._height});
    toile.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(s._colorData), s._width, s._height), 0, 0);
    // Retouchée dans Scratch, une tuile peut être rognée; son centre reste au
    // milieu de la case.
    const {largeur: l, hauteur: h, cx, cy} = mesures(m.costume), cote = 2 * Math.max(cx, cy, l - cx, h - cy);
    if (Math.abs(l - cote) + Math.abs(h - cote) <= 1) return toile;
    const t = decor.taille, k = t / cote, vue = Object.assign(document.createElement('canvas'), {width: t, height: t}), d = vue.getContext('2d');
    d.imageSmoothingEnabled = toile.width > l * k;
    d.imageSmoothingQuality = 'high';
    d.drawImage(toile, Math.round(t / 2 - cx * k), Math.round(t / 2 - cy * k), Math.max(1, Math.round(l * k)), Math.max(1, Math.round(h * k)));
    return vue;
  };
  // En morceaux : une carte graphique refuse les images trop larges.
  const dessinerDecor = (colonnes, t) => {
    // Le décor va devant le stylo, donc le stylo doit exister avant.
    if (runtime.ext_pen) runtime.ext_pen._getPenLayerID();
    const r = runtime.renderer, images = new Map(), large = Math.max(1, Math.floor(1024 / t));
    for (let debut = 0; debut < colonnes; debut += large) {
      const rangees = decor.grille.map(g => g.slice(debut, debut + large));
      const haut = rangees.findIndex(g => g.some(Boolean));
      if (haut < 0) continue;
      let bas = rangees.length;
      while (!rangees[bas - 1].some(Boolean)) bas--;
      const toile = Object.assign(document.createElement('canvas'), {width: rangees[0].length * t, height: (bas - haut) * t});
      const d = toile.getContext('2d');
      d.imageSmoothingQuality = 'high';
      rangees.slice(haut, bas).forEach((g, j) => g.forEach((c, i) => {
        if (!c) return;
        if (!images.has(c)) images.set(c, imageDeTuile(c));
        const image = images.get(c);
        d.imageSmoothingEnabled = !!image && image.width > t;
        d.fillStyle = TEINTES[((c.charCodeAt(0) - 49) % 6 + 6) % 6];
        if (image) d.drawImage(image, i * t, j * t, t, t);
        else d.fillRect(i * t, j * t, t, t);
      }));
      const peau = r.createBitmapSkin(d.getImageData(0, 0, toile.width, toile.height), 1, [0, 0]);
      const dessin = r.createDrawable('pen');
      r.updateDrawableSkinId(dessin, peau);
      r.updateDrawablePosition(dessin, [decor.gauche + debut * t, decor.haut - haut * t]);
      decor.dessins.push([dessin, peau]);
    }
    runtime.requestRedraw();
  };

  const genreDeCase = (colonne, rangee) => {
    const c = (decor.grille[rangee] || [])[colonne];
    return c && (decor.tuiles.has(c) ? decor.tuiles.get(c).genre : 'solide');
  };
  // À la première image, un sprite attend à sa place que le niveau soit posé.
  const pasEncoreLa = cible => !decor.bords && !!cible[VOULU] && cible[VOULU][2] === runtime.currentMSecs;
  const boiteDe = cible => {
    const b = cible.getBounds(), x = Math.round(cible.x), y = Math.round(cible.y);
    return b ? [b.left - x, b.right - x, b.bottom - y, b.top - y] : [0, 0, 0, 0];
  };
  const colonnesDe = (x, g, d) => {
    const marge = Math.min(0.12, (d - g) / decor.taille / 8);
    return [(x + g - decor.gauche) / decor.taille + marge, (x + d - decor.gauche) / decor.taille - marge];
  };
  const retenir = (bord, pas, mini, maxi) => {
    if (!decor.bords) return bord + pas;
    return pas > 0 ? Math.max(bord, Math.min(bord + pas, maxi)) : Math.min(bord, Math.max(bord + pas, mini));
  };
  // La première face de tuile que rencontre un bord du sprite. Une face cachée
  // par sa voisine ne compte pas : le sol est lisse.
  const faceDevant = (vertical, depart, pas, debut, fin, plateformes = false) => {
    if (!(Math.abs(pas) < 1000 && isFinite(depart + debut + fin))) return null;
    const sens = pas > 0 ? 1 : -1, arrivee = depart + pas;
    const premier = Math.floor(debut + 1e-6), dernier = Math.ceil(fin - 1e-6);
    for (let i = sens > 0 ? Math.ceil(depart - MARGE) : Math.floor(depart + MARGE); (arrivee - i) * sens > 0; i += sens) {
      const tuile = sens > 0 ? i : i - 1;
      for (let n = premier; n < dernier; n++) {
        const genre = vertical ? genreDeCase(n, tuile) : genreDeCase(tuile, n);
        if (genre === 'plateforme' && plateformes) return i;
        if (genre === 'solide' && (vertical ? genreDeCase(n, tuile - sens) : genreDeCase(tuile - sens, n)) !== 'solide') return i;
      }
    }
    return null;
  };
  const solSousLesPieds = cible => {
    if (etat(cible).vy > 0) return false;
    const [g, d, b] = boiteDe(cible);
    return faceDevant(true, (decor.haut - cible.y - b) / decor.taille, 0.02, ...colonnesDe(cible.x, g, d), true) !== null;
  };

  // -------------------------------------------------------------- piano MIDI
  const piano = {ouvert: false, branche: false, note: 0, force: 0, enfoncees: new Set(), attente: [], cible: null};
  const ouvrirPiano = async () => {
    if (piano.ouvert) return;
    piano.ouvert = true;
    runtime.on('BEFORE_EXECUTE', () => {
      if (!piano.attente.length) return;  // une note par image, pour qu'un accord ne perde rien
      [piano.note, piano.force] = piano.attente.shift();
      runtime.startHats('marquis_quandNote');
    });
    runtime.on('PROJECT_START', () => { piano.cible = null; piano.attente = []; });
    if (!navigator.requestMIDIAccess) return;
    try {
      const midi = await navigator.requestMIDIAccess();
      const ecouter = () => {
        const entrees = [...midi.inputs.values()];
        piano.branche = entrees.some(e => e.state === 'connected');
        for (const e of entrees) e.onmidimessage = m => recevoirNote(...m.data);
      };
      midi.onstatechange = ecouter;
      ecouter();
    } catch (e) {
      console.warn('Piano MIDI :', e);
    }
  };
  const recevoirNote = (etat, note, force = 0) => {
    if (etat >> 4 === 9 && force) {
      piano.enfoncees.add(note);
      piano.attente.push([note, Math.max(1, Math.round(force / 1.27))]);
      const jouer = piano.cible && runtime._primitives.music_playNoteForBeats;
      if (jouer) jouer({NOTE: note, BEATS: 1}, {runtime, target: piano.cible, stackFrame: {}, yield () {}});
    } else if (etat >> 4 === 8 || etat >> 4 === 9) {
      piano.enfoncees.delete(note);
    }
  };

  // ------------------------------------------------------ planches de sprites
  const demanderPlanche = () => {
    const cible = vm.editingTarget;
    if (!cible) return;
    const boite = document.createElement('dialog');
    boite.innerHTML = `<form method="dialog" style="display:grid;gap:12px;font:16px sans-serif;min-width:280px">
      <strong>Découper une planche en costumes</strong>
      <label>Image <input name="image" type="file" accept="image/png,image/gif,image/webp,image/jpeg" required></label>
      <label>Colonnes <input name="colonnes" type="number" min="1" max="64" value="4" required></label>
      <label>Rangées <input name="rangees" type="number" min="1" max="64" value="1" required></label>
      <label>Nom de l'animation <input name="nom" value="marche" required></label>
      <span><button value="ok">Découper</button> <button value="" formnovalidate>Annuler</button></span></form>`;
    document.body.appendChild(boite);
    boite.addEventListener('keydown', e => e.stopPropagation());
    boite.addEventListener('close', async () => {
      const f = boite.querySelector('form').elements;
      boite.remove();
      if (boite.returnValue !== 'ok' || !f.image.files[0]) return;
      await decouper(cible, f.image.files[0], +f.colonnes.value, +f.rangees.value, f.nom.value.trim());
    });
    boite.showModal();
  };

  const decouper = async (cible, fichier, colonnes, rangees, nom) => {
    const planche = await createImageBitmap(fichier);
    const l = Math.floor(planche.width / colonnes), h = Math.floor(planche.height / rangees);
    let n = images(cible, nom).length;
    for (let r = 0; r < rangees; r++) {
      for (let c = 0; c < colonnes; c++) {
        const toile = document.createElement('canvas');
        toile.width = l; toile.height = h;
        const dessin = toile.getContext('2d');
        dessin.drawImage(planche, c * l, r * h, l, h, 0, 0, l, h);
        // Une case vide au bout de la planche ne devient pas un costume.
        if (!dessin.getImageData(0, 0, l, h).data.some((v, i) => i % 4 === 3 && v)) continue;
        const blob = await new Promise(f => toile.toBlob(f, 'image/png'));
        const stockage = runtime.storage;
        const donnees = stockage.createAsset(stockage.AssetType.ImageBitmap, stockage.DataFormat.PNG,
          new Uint8Array(await blob.arrayBuffer()), null, true);
        const md5ext = donnees.assetId + '.png';
        await vm.addCostume(md5ext, {name: `${nom} ${++n}`, md5: md5ext, asset: donnees, dataFormat: 'png',
          bitmapResolution: 1, rotationCenterX: l / 2, rotationCenterY: h / 2}, cible.id);
      }
    }
  };

  // ------------------------------------------- carte des murs, niveau en tuiles
  // La fenêtre est dans web/carte.mjs; ici, on lui donne le projet et on y
  // range ce qu'elle rend. La carte reste une liste ordinaire.
  const POSER = {murs: 'marquis_3dMurs', niveau: 'marquis_poserDecor'};
  const blocsMurs = opcode => runtime.targets.filter(c => c.isOriginal).flatMap(c =>
    Object.values(c.blocks._blocks).filter(b => b.opcode === opcode).map(bloc => ({bloc, cible: c})));
  const listesVues = () => [runtime.getTargetForStage(), vm.editingTarget].filter((c, i, t) => c && t.indexOf(c) === i)
    .flatMap(c => Object.values(c.variables).filter(v => v.type === 'list'));

  const ajouterImage = async (cible, nom, {png, largeur, hauteur}, montrer) => {
    const stockage = runtime.storage, avant = cible.currentCostume;
    const asset = stockage.createAsset(stockage.AssetType.ImageBitmap, stockage.DataFormat.PNG, png, null, true);
    const md5 = asset.assetId + '.png';
    await vm.addCostume(md5, {name: nom, md5, asset, dataFormat: 'png', bitmapResolution: 1,
      rotationCenterX: largeur / 2, rotationCenterY: hauteur / 2}, cible.id);
    if (!montrer) cible.setCostume(avant); // Scratch montre toujours le dernier ajouté
  };

  // De quoi se promener dans une première carte, en blocs ordinaires.
  const fabrique = () => {
    const blocs = [];
    const bloc = (opcode, inputs = {}, fields = {}, reste = {}) => {
      const b = {id: `d${blocs.length}`, opcode, inputs: {}, fields: {}, next: null, parent: null, topLevel: false, shadow: false, ...reste};
      blocs.push(b);
      for (const [name, value] of Object.entries(fields)) b.fields[name] = {name, value: String(value)};
      for (const [name, v] of Object.entries(inputs)) {
        const dedans = typeof v === 'number' ?
          bloc(name === 'DIRECTION' ? 'math_angle' : 'math_number', {}, {NUM: v}, {shadow: true}) : v;
        dedans.parent = b.id;
        b.inputs[name] = {name, block: dedans.id, shadow: dedans.shadow ? dedans.id : null};
      }
      return b;
    };
    const suite = liste => {
      liste.forEach((b, i) => { if (i) { b.parent = liste[i - 1].id; liste[i - 1].next = b.id; } });
      return liste[0];
    };
    const appuie = bouton => bloc('marquis_appuie', {}, {J: 1, B: bouton});
    const si = (bouton, faire) => bloc('control_if', {CONDITION: typeof bouton === 'string' ? appuie(bouton) : bouton, SUBSTACK: faire});
    return {blocs, bloc, suite, si, appuie};
  };
  // Les vitesses vont avec la grandeur des cases : un saut monte de deux cases.
  const blocsDuNiveau = (nomListe, taille, x, y) => {
    const {blocs, bloc, suite, si, appuie} = fabrique(), dixieme = n => Math.round(n * 10) / 10;
    const marcher = (cote, direction) => suite([
      bloc('motion_pointindirection', {DIRECTION: direction}),
      bloc('marquis_allerDecor', {PAS: dixieme(taille / 10)}, {COTE: cote})]);
    suite([
      bloc('event_whenflagclicked', {}, {}, {topLevel: true, x: 40, y: 40}),
      bloc('marquis_poserDecor', {TAILLE: taille}, {LISTE: nomListe}),
      bloc('motion_gotoxy', {X: x, Y: y}),
      bloc('motion_setrotationstyle', {}, {STYLE: 'left-right'}),
      bloc('marquis_suivre'),
      bloc('control_forever', {SUBSTACK: suite([
        si('gauche', marcher('la gauche', -90)),
        si('droite', marcher('la droite', 90)),
        si(bloc('operator_or', {OPERAND1: appuie('A'), OPERAND2: appuie('haut')}), bloc('marquis_sauter', {V: dixieme(taille * 0.3)})),
        bloc('marquis_tomber', {G: dixieme(taille / 50)}),
        si(bloc('marquis_estTombe'), suite([bloc('motion_gotoxy', {X: x, Y: y}), bloc('marquis_mettreVitesse', {X: 0, Y: 0})]))
      ])})
    ]);
    return blocs;
  };
  const blocsDuDepart = (nomListe, x, y, direction) => {
    const {blocs, bloc, suite, si} = fabrique();
    suite([
      bloc('event_whenflagclicked', {}, {}, {topLevel: true, x: 40, y: 40}),
      bloc('motion_gotoxy', {X: x, Y: y}),
      bloc('motion_pointindirection', {DIRECTION: direction}),
      bloc('marquis_3dMurs', {TAILLE: 40}, {LISTE: nomListe}),
      bloc('marquis_3dVoir'),
      bloc('control_forever', {SUBSTACK: suite([
        si('gauche', bloc('motion_turnleft', {DEGREES: 4})),
        si('droite', bloc('motion_turnright', {DEGREES: 4})),
        si('haut', bloc('marquis_3dMarcher', {PAS: 3}, {COTE: 'l\'avant'})),
        si('bas', bloc('marquis_3dMarcher', {PAS: 2}, {COTE: 'l\'arrière'}))
      ])})
    ]);
    return blocs;
  };

  // La direction où l'on voit le plus loin, pour ne pas commencer le nez au mur.
  const versLePassage = (rangees, x, y) => {
    const colonne = Math.floor(x + rangees[0].length / 2), ligne = Math.floor(rangees.length / 2 - y);
    const loin = ([, dc, dl]) => {
      let n = 1;
      while ((rangees[ligne + dl * n] || '')[colonne + dc * n] === ' ') n++;
      return n;
    };
    return [[90, 1, 0], [180, 0, 1], [-90, -1, 0], [0, 0, -1]].reduce((a, b) => (loin(b) > loin(a) ? b : a))[0];
  };

  // Où un sprite commence : le premier « aller à x y » de ses scripts du
  // drapeau. Sans lui, c'est là où il est.
  const allersA = c => {
    const valeur = (b, n) => {
      const v = b.inputs[n] && c.blocks.getBlock(b.inputs[n].block);
      return v && v.fields.NUM ? v.fields.NUM : null;
    };
    return Object.values(c.blocks._blocks).filter(b => b.opcode === 'motion_gotoxy').map(b => ({b, x: valeur(b, 'X'), y: valeur(b, 'Y')})).filter(a => a.x && a.y);
  };
  const depart = c => {
    const allers = allersA(c);
    for (const id of c.blocks.getScripts()) {
      let b = c.blocks.getBlock(id);
      if (b.opcode !== 'event_whenflagclicked') continue;
      for (; b; b = c.blocks.getBlock(b.next)) {
        const a = allers.find(aller => aller.b === b);
        if (a) return [nombre(a.x.value), nombre(a.y.value)];
      }
    }
    return [c.x, c.y];
  };
  const deplacerDepart = (c, x, y) => {
    const [vx, vy] = depart(c);
    for (const a of allersA(c)) {
      if (nombre(a.x.value) === vx && nombre(a.y.value) === vy) { a.x.value = String(x); a.y.value = String(y); }
    }
    c.blocks.resetCache();
    c.setXY(x, y, true);
  };

  // Ce qu'on voit d'un sprite, à partir de sa position.
  const allure = c => {
    const costume = c.getCostumes()[c.currentCostume], {largeur, hauteur, cx, cy} = mesures(costume), k = c.size / 100;
    return {id: c.id, nom: c.getName(), x: depart(c)[0], y: depart(c)[1], image: costume.asset.encodeDataURI(),
      dessin: [-cx * k, cy * k, largeur * k, hauteur * k]};
  };

  const ouvrirCarte = async (nomVoulu, niveau, reprise = null) => {
    const {dessinerCarte, estUneCarte, horizon, ciel} = await import(new URL('../web/carte.mjs', location.href).href);
    const scene = runtime.getTargetForStage(), opcode = niveau ? POSER.niveau : POSER.murs;
    const noms = o => new Set(blocsMurs(o).map(m => m.bloc.fields.LISTE.value));
    const murs = blocsMurs(opcode), utiles = noms(opcode), ailleurs = noms(niveau ? POSER.murs : POSER.niveau);
    const rangees = v => v.value.map(String);
    const toutes = listesVues(), listes = toutes.filter(v => utiles.has(v.name) || v.name === nomVoulu || !ailleurs.has(v.name) && estUneCarte(rangees(v)));
    let choisie = nomVoulu || (listes[0] || {}).name;
    for (let i = 1; !choisie; i++) {
      const base = niveau ? 'niveau' : 'carte', nom = i > 1 ? `${base} ${i}` : base;
      if (!toutes.some(v => v.name === nom)) choisie = nom;
    }
    const mur = murs.find(m => m.bloc.fields.LISTE.value === choisie) || murs[0];
    const cote = mur && mur.cible.blocks.getBlock(mur.bloc.inputs.TAILLE.block);
    const taille = cote && cote.fields.NUM ? Math.max(1, nombre(cote.fields.NUM.value)) : 40;
    const debute = !runtime.targets.some(c => Object.values(c.blocks._blocks).some(b => (niveau ? b.opcode === opcode : /^marquis_3d(Murs|Voir|Marcher)$/.test(b.opcode))));
    const image = c => c.asset.encodeDataURI();
    const resultat = await dessinerCarte({
      cartes: listes.map(v => ({nom: v.name, rangees: rangees(v)})), choisie, taille,
      arrierePlans: scene.getCostumes().map(c => ({nom: c.name, image: image(c), mesures: mesures(c)})),
      atelier: !!window.ReduxStore, reprise,
      sprites: runtime.targets.filter(c => c.isOriginal && !c.isStage).map(allure),
      ecran: niveau ? [runtime.stageWidth, runtime.stageHeight] : null,
      aider: !debute ? '' : niveau ? 'Pour commencer : ajouter le ciel et les blocs pour courir et sauter' :
        'Pour commencer : ajouter le ciel, le sol et les blocs pour s\'y promener'
    });
    if (!resultat) return;
    for (const [nom, valeurs] of Object.entries(resultat.cartes)) {
      let v = listesVues().find(l => l.name === nom);
      if (!v) {
        const id = `carte-${Date.now().toString(36)}-${Object.keys(scene.variables).length}`;
        scene.createVariable(id, nom, 'list');
        v = scene.variables[id];
      }
      v.value = valeurs;
      v._monitorUpToDate = false;
    }
    for (const {nom, nouveau} of resultat.renoms) scene.renameCostume(scene.getCostumes().findIndex(c => c.name === nom), nouveau);
    for (const a of resultat.ajouts) await ajouterImage(scene, a.nom, a);
    if (resultat.reprise) choisie = resultat.reprise.choisie;
    const carte = () => rangees(listesVues().find(v => v.name === choisie));
    if (niveau) { // on voit tout de suite le résultat sur la scène
      preparerCamera(scene);
      poserDecor(carte(), taille);
    }
    for (const s of resultat.sprites) {
      const c = runtime.getTargetById(s.id);
      if (c) deplacerDepart(c, s.x, s.y);
    }
    if (resultat.aider) {
      for (const c of runtime.targets) if (c.isOriginal && !c.isStage) c.setXY(...depart(c), true);
      const heros = vm.editingTarget && !vm.editingTarget.isStage ? vm.editingTarget : runtime.targets.find(c => c.isOriginal && !c.isStage);
      // Un ciel seulement si la scène est encore vide.
      if (scene.getCostumes().filter(c => !/^(mur|tuile)( |$)/i.test(c.name)).length < 2) {
        await ajouterImage(scene, niveau ? 'ciel' : 'ciel et sol', await (niveau ? ciel : horizon)(runtime.stageWidth, runtime.stageHeight), true);
      }
      if (heros && niveau) {
        // Un héros plus haut que deux cases ne passe nulle part.
        const [, , bas, haut] = boiteDe(heros);
        if (haut - bas > 2 * taille) {
          heros.setSize(Math.floor(heros.size * 1.5 * taille / (haut - bas)));
          heros.setXY(heros.x, heros.y + bas - boiteDe(heros)[2], true); // les pieds au même endroit
        }
        await vm.shareBlocksToTarget(blocsDuNiveau(choisie, taille, Math.round(heros.x), Math.round(heros.y)), heros.id);
      } else if (heros) {
        await vm.shareBlocksToTarget(blocsDuDepart(choisie, heros.x, heros.y, versLePassage(carte(), heros.x / 40, heros.y / 40)), heros.id);
      }
      if (heros) vm.setEditingTarget(heros.id);
    }
    vm.refreshWorkspace();
    vm.emitTargetsUpdate();
    runtime.emitProjectChanged();
    runtime.requestRedraw();
    if (resultat.editer) await ouvrirAtelier(resultat.editer, niveau, taille, resultat.reprise);
  };

  // L'éditeur d'images de Scratch, avec un bouton pour revenir à la carte. La
  // carte est déjà rangée dans le projet : rien à perdre en chemin.
  const onglet = n => window.ReduxStore.dispatch({type: 'scratch-gui/navigation/ACTIVATE_TAB', activeTabIndex: n});
  const pause = ms => new Promise(oui => setTimeout(oui, ms));
  const remplacerImage = async (costume, toile, resolution) => {
    const avant = costume.asset, {width: l, height: h} = toile;
    vm._updateBitmap(costume, toile.getContext('2d').getImageData(0, 0, l, h), l / 2, h / 2, resolution);
    for (let i = 0; i < 100 && costume.asset === avant; i++) await pause(20);
  };
  let barre = null;
  const fermerBarre = () => { if (barre) barre.remove(); barre = null; };
  runtime.on('RUNTIME_DISPOSED', fermerBarre);
  const ouvrirAtelier = async ({nom, neuf}, niveau, taille, reprise) => {
    fermerBarre();
    const scene = runtime.getTargetForStage(), costume = scene.getCostumes().find(c => c.name === nom);
    const cible = vm.editingTarget.id, fond = scene.getCostumes()[scene.currentCostume];
    // Scratch dessine à deux pixels par pas.
    const image = new Image();
    image.src = costume.asset.encodeDataURI();
    await image.decode();
    const {largeur, hauteur, cx, cy} = mesures(costume);
    const cote = neuf ? niveau ? taille : 64 : Math.round(2 * Math.max(cx, cy, largeur - cx, hauteur - cy));
    if (!neuf && (costume.bitmapResolution || 1) === 1) {
      const t = Object.assign(document.createElement('canvas'), {width: 2 * cote, height: 2 * cote}), d = t.getContext('2d');
      d.imageSmoothingEnabled = false;
      d.drawImage(image, cote - 2 * cx, cote - 2 * cy, 2 * largeur, 2 * hauteur);
      await remplacerImage(costume, t, 2);
    }
    onglet(0);
    vm.setEditingTarget(scene.id);
    scene.setCostume(scene.getCostumes().indexOf(costume));
    vm.emitTargetsUpdate();
    onglet(1);

    const quoi = niveau ? 'au niveau' : 'à la carte', court = nom.replace(/^\S+ \S+ (solide |plateforme |décor )?/, '');
    barre = document.createElement('div');
    barre.setAttribute('role', 'region');
    barre.setAttribute('aria-label', 'Dessin d\'une case');
    barre.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:500;display:flex;gap:14px;align-items:center;max-width:min(94vw,460px);padding:10px 12px 10px 18px;border-radius:12px;background:#2a2130;color:#fff;font:15px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
    const mots = document.createElement('span'), bouton = document.createElement('button');
    mots.textContent = neuf ? `Dessine « ${court} » à la grandeur que tu veux : elle remplira la case.` : `Tu modifies « ${court} ». Ce qui dépasse de la case sera coupé.`;
    bouton.textContent = `Revenir ${quoi}`;
    bouton.style.cssText = 'font:inherit;font-weight:600;padding:8px 16px;border:0;border-radius:8px;background:#f0c8e4;color:#2a2130;cursor:pointer;white-space:nowrap';
    barre.append(mots, bouton);
    document.body.append(barre);
    bouton.addEventListener('click', async () => {
      bouton.disabled = true;
      onglet(0); // l'éditeur d'images range ce qui était en cours
      await pause(300);
      try {
        const {cadrer} = await import(new URL('../web/carte.mjs', location.href).href);
        const encore = scene.getCostumes().includes(costume);
        if (encore) {
          const t = await cadrer(costume.asset.encodeDataURI(), mesures(costume), cote, {neuf, mur: !niveau});
          if (t) await remplacerImage(costume, t, 1);
          else if (neuf) scene.deleteCostume(scene.getCostumes().indexOf(costume));
          // Un autre nom est permis, mais la carte a besoin du début.
          const debut = nom.match(/^\S+ \S+( (solide|plateforme|décor)(?= |$))?/)[0];
          if (t && !costume.name.startsWith(debut)) scene.renameCostume(scene.getCostumes().indexOf(costume), `${debut} ${costume.name}`);
        }
        const f = scene.getCostumes().indexOf(fond);
        if (f >= 0) scene.setCostume(f);
        if (runtime.getTargetById(cible)) vm.setEditingTarget(cible);
        vm.emitTargetsUpdate();
      } finally { fermerBarre(); }
      montrerCarte(reprise.choisie, niveau, reprise);
    });
  };
  const montrerCarte = (nom, niveau, reprise) => ouvrirCarte(nom, niveau, reprise).catch(e => {
    console.error(e);
    alert(`${niveau ? 'Le niveau' : 'La carte'} ne s'ouvre pas : ` + e.message);
  });

  // Un double-clic sur « bâtir les murs » ou « poser le niveau », ou leur menu du clic droit, ouvre la carte.
  const brancherBlocs = () => {
    const SB = window.ScratchBlocks;
    if (!SB || SB.marquisCarte) return;
    SB.marquisCarte = true;
    const deLaCarte = b => b && Object.values(POSER).includes(b.type) && !b.isInFlyout;
    const montrer = b => montrerCarte(b.getFieldValue('LISTE'), b.type === POSER.niveau);
    let dernier = null, instant = 0;
    const cliquer = SB.Gesture.prototype.doBlockClick_;
    SB.Gesture.prototype.doBlockClick_ = function () {
      const b = this.startBlock_;
      if (!deLaCarte(b)) return cliquer.call(this);
      const deuxieme = dernier === b.id && Date.now() - instant < 500;
      dernier = deuxieme ? null : b.id;
      instant = Date.now();
      return deuxieme ? montrer(b) : cliquer.call(this);
    };
    const menu = SB.BlockSvg.prototype.showContextMenu_;
    SB.BlockSvg.prototype.showContextMenu_ = function (e) {
      if (deLaCarte(this)) {
        this.customContextMenu = options => options.unshift(
          {text: this.type === POSER.niveau ? 'Dessiner le niveau…' : 'Dessiner la carte…', enabled: true, callback: () => montrer(this)});
      }
      return menu.call(this, e);
    };
  };

  const modeles3d = () => ((runtime.extensionStorage || {}).marquis || {}).modeles || {};

  const COULEURS_3D = {color1: '#2f55a4', color2: '#27478a', color3: '#1d3669'};

  class Marquis {
    getInfo () {
      brancherBlocs();
      const C = Scratch.BlockType.COMMAND, R = Scratch.BlockType.REPORTER;
      const n = v => ({type: Scratch.ArgumentType.NUMBER, defaultValue: v});
      const menu = m => ({type: Scratch.ArgumentType.STRING, menu: m});
      const coul = c => ({type: Scratch.ArgumentType.COLOR, defaultValue: c});
      const titre = text => ({blockType: Scratch.BlockType.LABEL, text});
      const animation = {type: Scratch.ArgumentType.STRING, defaultValue: 'marche'};
      const vraie3d = (...blocs) => blocs.map(b => ({...b, ...COULEURS_3D, vraie3d: true}));
      return {
        id: 'marquis', name: 'Marquis', color1: '#7a3b69', color2: '#66305a', color3: '#4d2344',
        blocks: [
          titre('Vitesse et gravité'),
          {opcode: 'mettreVitesse', blockType: C, text: 'mettre la vitesse à x: [X] y: [Y]', arguments: {X: n(0), Y: n(0)}},
          {opcode: 'ajouterVitesse', blockType: C, text: 'ajouter à la vitesse x: [X] y: [Y]', arguments: {X: n(1), Y: n(0)}},
          {opcode: 'propulser', blockType: C, text: 'propulser à la vitesse [V] vers la direction [D]', arguments: {V: n(10), D: {type: Scratch.ArgumentType.ANGLE, defaultValue: 45}}},
          {opcode: 'gravite', blockType: C, text: 'subir la gravité [G]', arguments: {G: n(0.5)}},
          {opcode: 'bouger', blockType: C, text: 'bouger selon la vitesse'},
          {opcode: 'rebondir', blockType: C, text: 'rebondir vers [COTE] en gardant [P] % de la vitesse', arguments: {COTE: menu('cotes'), P: n(100)}},
          {opcode: 'vitesseX', blockType: R, text: 'vitesse x'},
          {opcode: 'vitesseY', blockType: R, text: 'vitesse y'},
          titre('Animations'),
          {opcode: 'animer', blockType: C, text: 'animer [NOM] à [IPS] costumes par seconde', arguments: {NOM: animation, IPS: n(10)}},
          {opcode: 'animerUneFois', blockType: C, text: 'animer [NOM] une fois à [IPS] costumes par seconde', arguments: {NOM: animation, IPS: n(10)}},
          {func: 'planche', blockType: Scratch.BlockType.BUTTON, text: 'Découper une planche en costumes'},
          titre('Manettes'),
          {opcode: 'appuie', blockType: Scratch.BlockType.BOOLEAN, text: 'joueur [J] appuie sur [B] ?', arguments: {J: menu('joueurs'), B: menu('boutons')}},
          titre('Caméra'),
          {opcode: 'monde', blockType: C, text: 'agrandir le monde à [L] par [H]', arguments: {L: n(1600), H: n(360)}},
          {opcode: 'suivre', blockType: C, text: 'la caméra suit ce sprite'},
          {opcode: 'placerCamera', blockType: C, text: 'placer la caméra à x: [X] y: [Y]', arguments: {X: n(0), Y: n(0)}},
          {opcode: 'fixer', blockType: C, text: 'attacher ce sprite [OU]', arguments: {OU: menu('attaches')}},
          {opcode: 'cameraX', blockType: R, text: 'x de la caméra'},
          {opcode: 'cameraY', blockType: R, text: 'y de la caméra'},
          titre('Niveau en tuiles'),
          {func: 'niveau', blockType: Scratch.BlockType.BUTTON, text: 'Dessiner un niveau'},
          {opcode: 'poserDecor', blockType: C, text: 'poser le niveau [LISTE], cases de [TAILLE] pas', arguments: {LISTE: menu('listes'), TAILLE: n(40)}},
          {opcode: 'allerDecor', blockType: C, text: 'aller vers [COTE] de [PAS] pas sans traverser le solide', arguments: {COTE: menu('cotesDecor'), PAS: n(4)}},
          {opcode: 'tomber', blockType: C, text: 'tomber avec la gravité [G] jusqu\'au sol', arguments: {G: n(0.8)}},
          {opcode: 'sauter', blockType: C, text: 'sauter à la vitesse [V] si je suis au sol', arguments: {V: n(12)}},
          {opcode: 'auSol', blockType: Scratch.BlockType.BOOLEAN, text: 'au sol ?'},
          {opcode: 'estTombe', blockType: Scratch.BlockType.BOOLEAN, text: 'tombé sous le niveau ?'},
          {opcode: 'tuileA', blockType: R, text: 'tuile à x: [X] y: [Y]', arguments: {X: n(0), Y: n(0)}},
          {opcode: 'enleverDecor', blockType: C, text: 'enlever le niveau'},
          titre('Labyrinthe en 3D'),
          {func: 'carte', blockType: Scratch.BlockType.BUTTON, text: 'Dessiner la carte des murs'},
          {opcode: '3dMurs', blockType: C, text: 'bâtir les murs de la liste [LISTE], cases de [TAILLE] pas', arguments: {LISTE: menu('listes'), TAILLE: n(40)}},
          {opcode: '3dVoir', blockType: C, text: 'voir en 3D par les yeux de ce sprite'},
          {opcode: '3dArreter', blockType: C, text: 'revenir à la vue d\'en haut'},
          {opcode: '3dMarcher', blockType: C, text: 'aller vers [COTE] de [PAS] pas sans traverser les murs', arguments: {COTE: menu('cotes3d'), PAS: n(3)}},
          {opcode: '3dDistance', blockType: R, text: 'distance du mur devant'},
          ...vraie3d(
          titre('La scène et les lumières'),
          {opcode: '3dFond', blockType: C, text: 'couleur du fond [COULEUR]', arguments: {COULEUR: coul('#8fc7ea')}},
          {opcode: '3dBrouillard', blockType: C, text: 'brouillard [COULEUR] de [D] à [F] mètres', arguments: {COULEUR: coul('#8fc7ea'), D: n(20), F: n(60)}},
          {opcode: '3dAmbiante', blockType: C, text: 'lumière ambiante [COULEUR] intensité [I]', arguments: {COULEUR: coul('#ffffff'), I: n(0.8)}},
          {opcode: '3dSoleil', blockType: C, text: 'lumière directionnelle [COULEUR] intensité [I] qui vient de x: [X] y: [Y] z: [Z]', arguments: {COULEUR: coul('#ffffff'), I: n(2.5), X: n(18), Y: n(40), Z: n(22)}},
          {opcode: '3dLampe', blockType: C, text: 'porter une lumière ponctuelle [COULEUR] intensité [I] portée [P] m', arguments: {COULEUR: coul('#ffd9a0'), I: n(30), P: n(10)}},
          {opcode: '3dGravite', blockType: C, text: 'mettre la gravité à y: [G] m/s²', arguments: {G: n(-9.81)}},
          {opcode: '3dDuree', blockType: R, text: 'durée d\'une image en secondes'},
          titre('La caméra'),
          {opcode: '3dCamera', blockType: C, text: 'placer la caméra à x: [X] y: [Y] z: [Z] et viser x: [VX] y: [VY] z: [VZ]', arguments: {X: n(0), Y: n(5), Z: n(12), VX: n(0), VY: n(0), VZ: n(0)}},
          {opcode: '3dChamp', blockType: C, text: 'champ de vision de la caméra [D] degrés', arguments: {D: n(60)}},
          {opcode: '3dSuivre', blockType: C, text: 'la caméra suit ce sprite, vue [MODE] distance [D] hauteur [H]', arguments: {MODE: menu('modes3d'), D: n(10), H: n(5)}},
          titre('L\'objet et sa place'),
          {opcode: '3dGeometrie', blockType: C, text: 'géométrie [FORME] largeur [L] hauteur [H] profondeur [P]', arguments: {FORME: menu('formes3d'), L: n(1), H: n(1), P: n(1)}},
          {func: 'importerModele', blockType: Scratch.BlockType.BUTTON, text: 'Importer un modèle 3D (.glb)'},
          {opcode: '3dModele', blockType: C, text: 'prendre le modèle 3D [NOM]', arguments: {NOM: menu('modeles3d')}},
          {opcode: '3dPosition', blockType: C, text: 'mettre la position 3D à x: [X] y: [Y] z: [Z]', arguments: {X: n(0), Y: n(2), Z: n(0)}},
          {opcode: '3dDeplacer', blockType: C, text: 'se déplacer de x: [X] y: [Y] z: [Z] dans le repère [REPERE]', arguments: {X: n(0), Y: n(0), Z: n(-0.1), REPERE: menu('reperes3d')}},
          {opcode: '3dRotation', blockType: C, text: 'mettre la rotation à x: [X] y: [Y] z: [Z] degrés', arguments: {X: n(0), Y: n(90), Z: n(0)}},
          {opcode: '3dTourner', blockType: C, text: 'tourner autour de l\'axe [AXE] de [D] degrés dans le repère [REPERE]', arguments: {AXE: menu('axes3d'), D: n(5), REPERE: menu('reperes3d')}},
          {opcode: '3dEchelle', blockType: C, text: 'mettre l\'échelle à x: [X] y: [Y] z: [Z]', arguments: {X: n(1), Y: n(1), Z: n(1)}},
          {opcode: '3dRegarder', blockType: C, text: 'regarder [SPRITE] [COMMENT]', arguments: {SPRITE: menu('sprites3d'), COMMENT: menu('regards3d')}},
          {opcode: '3dCommeLui', blockType: C, text: 'prendre la place et la rotation de [SPRITE]', arguments: {SPRITE: menu('sprites3d')}},
          {opcode: '3dAttacher', blockType: C, text: 'devenir l\'enfant de [SPRITE]', arguments: {SPRITE: menu('sprites3d')}},
          {opcode: '3dDetacher', blockType: C, text: 'se détacher de son parent'},
          {opcode: '3dValeur', blockType: R, text: '[QUOI] en 3D', arguments: {QUOI: menu('valeurs3d')}},
          {opcode: '3dDistanceVers', blockType: R, text: 'distance 3D jusqu\'à [SPRITE]', arguments: {SPRITE: menu('sprites3d')}},
          titre('Le matériau et les shaders'),
          {opcode: '3dCouleur', blockType: C, text: 'matériau : couleur [COULEUR]', arguments: {COULEUR: coul('#ff8800')}},
          {opcode: '3dMateriau', blockType: C, text: 'matériau : rugosité [R] métal [M] opacité [O]', arguments: {R: n(0.6), M: n(0), O: n(1)}},
          {opcode: '3dEmission', blockType: C, text: 'matériau : émission [COULEUR] intensité [I]', arguments: {COULEUR: coul('#ffcc00'), I: n(1)}},
          {opcode: '3dShader', blockType: C, text: 'shader tout fait [NOM]', arguments: {NOM: menu('shaders')}},
          {opcode: '3dShaderFragments', blockType: C, text: 'mon shader de fragments [CODE]', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: 'couleur = arc_en_ciel(uv.x + temps);'}}},
          {opcode: '3dShaderSommets', blockType: C, text: 'mon shader de sommets [CODE]', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: 'position.y += 0.2 * sin(position.x * 4.0 + temps * 3.0);'}}},
          titre('La physique et les collisions'),
          {opcode: '3dCorps', blockType: C, text: 'corps rigide [GENRE] masse [M] kg rotation [ROTATION]', arguments: {GENRE: menu('genres3d'), M: n(1), ROTATION: menu('rotations3d')}},
          {opcode: '3dCollisionneur', blockType: C, text: 'collisionneur [FORME]', arguments: {FORME: menu('collisionneurs3d')}},
          {opcode: '3dSurface', blockType: C, text: 'surface : rebond [R] friction [F]', arguments: {R: n(0.2), F: n(0.6)}},
          {opcode: '3dVitesse', blockType: C, text: 'mettre la vitesse à x: [X] y: [Y] z: [Z] m/s', arguments: {X: n(0), Y: n(6), Z: n(0)}},
          {opcode: '3dAvancer', blockType: C, text: 'marcher vers l\'avant à [V] m/s', arguments: {V: n(5)}},
          {opcode: '3dSauter', blockType: C, text: 'sauter à [V] m/s si je suis au sol', arguments: {V: n(6)}},
          {opcode: '3dImpulsion', blockType: C, text: 'impulsion x: [X] y: [Y] z: [Z] dans le repère [REPERE]', arguments: {X: n(0), Y: n(2), Z: n(-5), REPERE: menu('reperes3d')}},
          {opcode: '3dForce', blockType: C, text: 'force x: [X] y: [Y] z: [Z] newtons dans le repère [REPERE]', arguments: {X: n(0), Y: n(12), Z: n(0), REPERE: menu('reperes3d')}},
          {opcode: '3dExploser', blockType: C, text: 'explosion de force [F] sur un rayon de [R] m', arguments: {F: n(12), R: n(4)}},
          {opcode: '3dTouche', blockType: Scratch.BlockType.BOOLEAN, text: 'touche [SPRITE] en 3D ?', arguments: {SPRITE: menu('sprites3d')}},
          {opcode: '3dAuSol', blockType: Scratch.BlockType.BOOLEAN, text: 'au sol en 3D ?'},
          titre('L\'animation'),
          {opcode: '3dAnimer', blockType: C, text: 'animer [QUOI] vers x: [X] y: [Y] z: [Z] en [S] secondes, courbe [COURBE]', arguments: {QUOI: menu('images3d'), X: n(0), Y: n(90), Z: n(0), S: n(0.5), COURBE: menu('courbes3d')}},
          {opcode: '3dAnimation', blockType: C, text: 'jouer l\'animation [NOM] du modèle [COMMENT] fondu [F] s', arguments: {NOM: {type: Scratch.ArgumentType.STRING, defaultValue: 'marche'}, COMMENT: menu('boucles3d'), F: n(0.2)}},
          titre('Les particules et le son'),
          {opcode: '3dParticules', blockType: C, text: 'lancer [N] particules [COULEUR] taille [T] m vitesse [V] m/s pendant [S] s', arguments: {N: n(20), COULEUR: coul('#ffb347'), T: n(0.3), V: n(4), S: n(1)}},
          {opcode: '3dJet', blockType: C, text: 'jet de particules vers x: [X] y: [Y] z: [Z] ouverture [A] degrés gravité [G] m/s² mélange [MELANGE]', arguments: {X: n(0), Y: n(1), Z: n(0), A: n(40), G: n(0), MELANGE: menu('melanges3d')}},
          {opcode: '3dSon', blockType: C, text: 'mes sons viennent d\'ici, portée [P] m', arguments: {P: n(20)}}
          ),
          titre('Piano'),
          {opcode: 'quandNote', blockType: Scratch.BlockType.EVENT, text: 'quand une note est jouée au piano', isEdgeActivated: false},
          {opcode: 'noteDuPiano', blockType: R, text: 'note jouée au piano'},
          {opcode: 'forceDuPiano', blockType: R, text: 'force de la note'},
          {opcode: 'pianoEnfonce', blockType: Scratch.BlockType.BOOLEAN, text: 'note [N] enfoncée au piano ?', arguments: {N: {type: Scratch.ArgumentType.NOTE, defaultValue: 60}}},
          {opcode: 'pianoBranche', blockType: Scratch.BlockType.BOOLEAN, text: 'piano branché ?'},
          {opcode: 'pianoJoue', blockType: C, text: 'faire entendre le piano avec mon instrument'},
          titre('Python'),
          {opcode: 'python', blockType: C, text: 'Python [CODE]', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: '# mon code'}}},
          {opcode: 'pythonValeur', blockType: R, text: 'valeur Python [CODE]', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: 'self.x + 10'}}},
          {opcode: 'pythonTest', blockType: Scratch.BlockType.BOOLEAN, text: 'Python [CODE] ?', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: 'self.y > 0'}}}
        ],
        menus: {
          cotes: {acceptReporters: false, items: ['haut', 'bas', 'gauche', 'droite']},
          cotesDecor: {acceptReporters: false, items: ['la droite', 'la gauche', 'le haut', 'le bas']},
          cotes3d: {acceptReporters: false, items: ['l\'avant', 'l\'arrière', 'la gauche', 'la droite']},
          listes: {acceptReporters: false, items: 'listes'},
          formes3d: {acceptReporters: false, items: ['cube', 'boule', 'cylindre', 'cône', 'capsule', 'anneau', 'plan', 'vide']},
          genres3d: {acceptReporters: false, items: ['dynamique', 'cinématique', 'statique', 'capteur', 'aucun']},
          rotations3d: {acceptReporters: false, items: ['libre', 'bloquée']},
          collisionneurs3d: {acceptReporters: false, items: ['automatique', 'boîte', 'boule', 'capsule', 'cylindre', 'cône', 'enveloppe']},
          reperes3d: {acceptReporters: false, items: ['local', 'monde']},
          axes3d: {acceptReporters: false, items: ['y', 'x', 'z']},
          regards3d: {acceptReporters: false, items: ['à plat', 'en 3D']},
          valeurs3d: {acceptReporters: false, items: ['position x', 'position y', 'position z', 'rotation x', 'rotation y', 'rotation z', 'vitesse', 'vitesse x', 'vitesse y', 'vitesse z', 'force du choc', 'distance de l\'obstacle devant']},
          images3d: {acceptReporters: false, items: ['rotation', 'position', 'échelle']},
          courbes3d: {acceptReporters: false, items: ['douce', 'linéaire', 'accélère', 'freine', 'élastique', 'rebondit']},
          melanges3d: {acceptReporters: false, items: ['additif', 'normal']},
          boucles3d: {acceptReporters: false, items: ['en boucle', 'une fois']},
          shaders: {acceptReporters: false, items: ['lave', 'eau', 'néon', 'hologramme', 'arc-en-ciel', 'dessin animé', 'pierre', 'aucun']},
          modes3d: {acceptReporters: false, items: ['loin', 'derrière', 'yeux']},
          modeles3d: {acceptReporters: false, items: 'modeles3d'},
          sprites3d: {acceptReporters: false, items: 'sprites3d'},
          attaches: {acceptReporters: false, items: ['à l\'écran', 'au monde']},
          joueurs: {acceptReporters: false, items: ['1', '2', '3', '4']},
          boutons: {acceptReporters: false, items: ['gauche', 'droite', 'haut', 'bas', 'A', 'B', 'X', 'Y', 'Start', 'Select', 'L', 'R']}
        }
      };
    }

    planche () { demanderPlanche(); }
    carte () { montrerCarte('', false); }
    niveau () { montrerCarte('', true); }

    mettreVitesse ({X, Y}, {target}) { const e = etat(target); e.vx = nombre(X); e.vy = nombre(Y); }
    ajouterVitesse ({X, Y}, {target}) { const e = etat(target); e.vx += nombre(X); e.vy += nombre(Y); }
    propulser ({V, D}, {target}) {
      const e = etat(target), a = (90 - nombre(D)) * Math.PI / 180;
      e.vx = nombre(V) * Math.cos(a); e.vy = nombre(V) * Math.sin(a);
    }
    gravite ({G}, {target}) { etat(target).vy -= nombre(G); }
    bouger (_, {target}) { const e = etat(target); target.setXY(target.x + e.vx, target.y + e.vy); }
    rebondir ({COTE, P}, {target}) {
      const e = etat(target), k = nombre(P) / 100;
      if (COTE === 'haut') e.vy = Math.abs(e.vy) * k;
      if (COTE === 'bas') e.vy = -Math.abs(e.vy) * k;
      if (COTE === 'droite') e.vx = Math.abs(e.vx) * k;
      if (COTE === 'gauche') e.vx = -Math.abs(e.vx) * k;
    }
    vitesseX (_, {target}) { return etat(target).vx; }
    vitesseY (_, {target}) { return etat(target).vy; }

    monde ({L, H}, {target}) {
      preparerCamera(target);
      camera.milieu = [0, 0];
      camera.monde = [Math.max(nombre(L), runtime.stageWidth), Math.max(nombre(H), runtime.stageHeight)];
      allerCamera(camera.x, camera.y);
    }
    suivre (_, {target}) { preparerCamera(target); camera.suivi = target; }
    placerCamera ({X, Y}, {target}) { preparerCamera(target); camera.suivi = null; allerCamera(nombre(X), nombre(Y)); }
    fixer ({OU}, {target}) {
      if (target.isStage) return;
      preparerCamera(target);
      target[FIXE] = OU !== 'au monde';
      enPlace(target);
      runtime.requestRedraw();
    }

    poserDecor ({LISTE, TAILLE}, {target}) {
      const v = target.lookupVariableByNameAndType(texte(LISTE), 'list');
      if (!v) return;
      preparerCamera(target);
      poserDecor(v.value, nombre(TAILLE));
    }
    enleverDecor () { enleverDecor(); }
    allerDecor ({COTE, PAS}, {target}) {
      const vertical = /haut|bas/.test(COTE), pas = nombre(PAS) * (/gauche|bas/.test(COTE) ? -1 : 1), t = decor.taille;
      if (!pas || pasEncoreLa(target)) return;
      const [g, d, b, h] = boiteDe(target), bornes = decor.bords || [];
      let {x, y} = target;
      if (vertical) {
        const bord = pas > 0 ? h : b;
        const face = faceDevant(true, (decor.haut - y - bord) / t, -pas / t, ...colonnesDe(x, g, d));
        y = face === null ? retenir(y + bord, pas, bornes[2], bornes[3]) - bord : decor.haut - face * t - bord;
      } else {
        const bord = pas > 0 ? d : g, haut = (decor.haut - y - h) / t, bas = (decor.haut - y - b) / t;
        const marge = Math.min(MARGE, (bas - haut) / 4);
        const face = faceDevant(false, (x + bord - decor.gauche) / t, pas / t, haut + marge, bas - marge);
        x = face === null ? retenir(x + bord, pas, bornes[0], bornes[1]) - bord : decor.gauche + face * t - bord;
      }
      target.setXY(x, y);
    }
    tomber ({G}, {target}) {
      const e = etat(target), t = decor.taille;
      if (pasEncoreLa(target)) return;
      e.vy -= nombre(G);
      if (!e.vy) return;
      const [g, d, b, h] = boiteDe(target), bord = e.vy < 0 ? b : h;
      const face = faceDevant(true, (decor.haut - target.y - bord) / t, -e.vy / t, ...colonnesDe(target.x, g, d), e.vy < 0);
      if (face === null) return target.setXY(target.x, target.y + e.vy);
      e.vy = 0;
      target.setXY(target.x, decor.haut - face * t - bord);
    }
    sauter ({V}, {target}) { if (solSousLesPieds(target)) etat(target).vy = nombre(V); }
    auSol (_, {target}) { return solSousLesPieds(target); }
    estTombe (_, {target}) { return target.y + boiteDe(target)[2] < (decor.bords ? decor.bords[2] : -runtime.stageHeight / 2); }
    tuileA ({X, Y}) {
      const c = (decor.grille[Math.floor((decor.haut - nombre(Y)) / decor.taille)] || [])[Math.floor((nombre(X) - decor.gauche) / decor.taille)];
      return c ? (decor.tuiles.has(c) ? decor.tuiles.get(c).nom : c) : '';
    }
    // La vue en 3D se joue seulement en pygame, comme le Python : ici, on voit
    // les sprites d'en haut.
    listes () {
      const cibles = [runtime.getTargetForStage(), runtime.getEditingTarget()];
      const noms = cibles.flatMap(c => c ? Object.values(c.variables).filter(v => v.type === 'list').map(v => v.name) : []);
      return noms.length ? [...new Set(noms)] : ['labyrinthe'];
    }
    '3dMurs' () {}
    '3dVoir' () {}
    '3dArreter' () {}
    '3dMarcher' ({COTE, PAS}, {target}) {
      const a = (target.direction + {arrière: 180, gauche: -90, droite: 90, avant: 0}[COTE.split(/['’ ]/).pop()]) * Math.PI / 180;
      target.setXY(target.x + nombre(PAS) * Math.sin(a), target.y + nombre(PAS) * Math.cos(a));
    }
    '3dDistance' () { return 0; }
    // La vraie 3D aussi (web/scene3d) : le drapeau vert joue ces projets dans la page du jeu.
    sprites3d () {
      const noms = runtime.targets.filter(c => c.isOriginal && !c.isStage).map(c => c.getName());
      return noms.length ? noms : ['Sprite1'];
    }
    modeles3d () {
      const noms = Object.keys(modeles3d());
      return noms.length ? noms : ['aucun modèle importé'];
    }
    // Les modèles .glb voyagent dans le .sb3, à côté des blocs.
    importerModele () {
      const choix = document.createElement('input');
      choix.type = 'file';
      choix.accept = '.glb';
      choix.multiple = true;
      choix.onchange = async () => {
        for (const f of choix.files) {
          const octets = new Uint8Array(await f.arrayBuffer());
          if (new TextDecoder().decode(octets.subarray(0, 4)) !== 'glTF') {
            alert(`« ${f.name} » n'est pas un modèle .glb. Dans Blender : Fichier, Exporter, glTF 2.0, format « glTF Binary (.glb) ».`);
            continue;
          }
          if (octets.length > 10e6 && !confirm(`« ${f.name} » pèse ${Math.round(octets.length / 1e6)} Mo. Le projet sera lent à ouvrir et à enregistrer. L'importer quand même ?`)) continue;
          let texte = '';
          for (let i = 0; i < octets.length; i += 32768) texte += String.fromCharCode(...octets.subarray(i, i + 32768));
          const nom = f.name.replace(/\.glb$/i, ''), avant = modeles3d();
          if (avant[nom] && !confirm(`Remplacer le modèle « ${nom} » ?`)) continue;
          runtime.extensionStorage.marquis = {...runtime.extensionStorage.marquis, modeles: {...avant, [nom]: btoa(texte)}};
          runtime.emitProjectChanged();
        }
        Scratch.vm.extensionManager.refreshBlocks();
      };
      choix.click();
    }
    '3dValeur' () { return 0; }
    '3dDuree' () { return 1 / 60; }
    '3dDistanceVers' () { return 0; }
    '3dTouche' () { return false; }
    '3dAuSol' () { return false; }

    noteDuPiano () { ouvrirPiano(); return piano.note; }
    forceDuPiano () { ouvrirPiano(); return piano.force; }
    pianoEnfonce ({N}) { ouvrirPiano(); return piano.enfoncees.has(Math.round(nombre(N))); }
    pianoBranche () { ouvrirPiano(); return piano.branche; }
    pianoJoue (_, {target}) {
      ouvrirPiano();
      piano.cible = target;
      if (!runtime._primitives.music_playNoteForBeats) Scratch.vm.extensionManager.loadExtensionURL('music');
    }

    cameraX () { return camera.x; }
    cameraY () { return camera.y; }

    animer ({NOM, IPS}, {target}) {
      const e = etat(target), nom = texte(NOM), liste = images(target, nom);
      if (!liste.length) return;
      if (e.animation !== nom) { e.animation = nom; e.debut = runtime.currentMSecs; }
      const n = liste[Math.max(0, rang(e.debut, nombre(IPS))) % liste.length];
      if (target.currentCostume !== n) target.setCostume(n);
    }
    animerUneFois ({NOM, IPS}, util) {
      const f = util.stackFrame, liste = images(util.target, texte(NOM));
      if (!liste.length || nombre(IPS) <= 0) return;
      if (f.debut === undefined) f.debut = runtime.currentMSecs;
      const n = Math.max(0, rang(f.debut, nombre(IPS)));
      if (n >= liste.length) { etat(util.target).animation = null; return; }
      util.target.setCostume(liste[n]);
      util.yield();
    }

    // Le Python tourne seulement en pygame : ici, dans Scratch, ces blocs ne font rien.
    python () {}
    pythonValeur () { return ''; }
    pythonTest () { return false; }

    appuie ({J, B}) { return appuie(Number(J), B); }
  }

  // La vraie 3D a sa propre catégorie dans la palette, mais ses blocs gardent
  // leur nom « marquis_3d… » : les projets déjà enregistrés s'ouvrent sans rien changer.
  const enXML = runtime.getBlocksXML;
  runtime.getBlocksXML = function (cible) {
    const categories = this._blockInfo.flatMap(c => {
      if (c.id !== 'marquis') return [c];
      const en3d = b => Boolean(b.info.vraie3d);
      return [{...c, blocks: c.blocks.filter(b => !en3d(b))}, {...c, ...COULEURS_3D, id: 'vraie3d', name: 'Vraie 3D', blocks: c.blocks.filter(en3d)}];
    });
    return enXML.call(Object.create(this, {_blockInfo: {value: categories}}), cible);
  };

  for (const nom of ['Fond', 'Brouillard', 'Ambiante', 'Soleil', 'Lampe', 'Gravite', 'Camera', 'Champ', 'Suivre', 'Geometrie', 'Modele', 'Position',
    'Deplacer', 'Rotation', 'Tourner', 'Echelle', 'Regarder', 'CommeLui', 'Attacher', 'Detacher', 'Couleur', 'Materiau', 'Emission', 'Shader',
    'ShaderFragments', 'ShaderSommets', 'Corps', 'Collisionneur', 'Surface', 'Vitesse', 'Avancer', 'Sauter', 'Impulsion', 'Force', 'Exploser',
    'Animer', 'Animation', 'Particules', 'Jet', 'Son']) Marquis.prototype[`3d${nom}`] = () => {};
  Scratch.extensions.register(new Marquis());
})(Scratch);
