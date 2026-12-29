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
  const camera = {x: 0, y: 0, monde: null, suivi: null, prete: false};
  const FIXE = Symbol('marquis fixe');
  const fixe = cible => cible.isStage || !!cible[FIXE];
  const remplacer = (objet, nom, faire) => {
    const avant = objet[nom];
    objet[nom] = function (...a) { return faire.call(this, (...b) => avant.apply(this, b), ...a); };
  };
  // Fait croire à Scratch, le temps d'un calcul, que la scène a la taille du monde.
  const dansLeMonde = (cible, calcul, vue) => {
    const r = runtime.renderer, m = cible && fixe(cible) ? null : camera.monde;
    if (!m && !vue) return calcul();
    const garde = [runtime.stageWidth, runtime.stageHeight, r._xLeft, r._xRight, r._yBottom, r._yTop];
    const [l, h] = m || [garde[0], garde[1]], x = m ? 0 : camera.x, y = m ? 0 : camera.y;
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
      x = Math.min(Math.max(x, -l), l); y = Math.min(Math.max(y, -h), h);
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
    remplacer(r, 'getFencedPositionOfDrawable', (calculer, id, p) => dansLeMonde(cibleDe(id), () => calculer(id, p)));
    remplacer(r, '_touchingBounds', (calculer, id) => dansLeMonde(null, () => calculer(id), true));
    // Le stylo dessine sur l'écran, là où on voit le sprite.
    remplacer(r, 'penLine', (tracer, peau, trait, a, b, c, d) => {
      const [x, y] = suitLaCamera() ? [camera.x, camera.y] : [0, 0];
      tracer(peau, trait, a - x, b - y, c - x, d - y);
    });
    remplacer(r, 'penPoint', (tracer, peau, trait, a, b) => {
      const [x, y] = suitLaCamera() ? [camera.x, camera.y] : [0, 0];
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
    if (!camera.prete) return;
    camera.monde = camera.suivi = null;
    for (const c of runtime.targets) if (c[FIXE]) { delete c[FIXE]; enPlace(c); }
    allerCamera(0, 0);
  });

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

  // ----------------------------------------------------------- carte des murs
  // La fenêtre est dans web/carte.mjs; ici, on lui donne le projet et on y
  // range ce qu'elle rend. La carte reste une liste ordinaire.
  const blocsMurs = () => runtime.targets.filter(c => c.isOriginal).flatMap(c =>
    Object.values(c.blocks._blocks).filter(b => b.opcode === 'marquis_3dMurs').map(bloc => ({bloc, cible: c})));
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
  const blocsDuDepart = (nomListe, x, y, direction) => {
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
    const si = (bouton, faire) => bloc('control_if', {CONDITION: bloc('marquis_appuie', {}, {J: 1, B: bouton}), SUBSTACK: faire});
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

  const ouvrirCarte = async nomVoulu => {
    const {dessinerCarte, estUneCarte, horizon} = await import(new URL('../web/carte.mjs', location.href).href);
    const scene = runtime.getTargetForStage(), murs = blocsMurs(), utiles = new Set(murs.map(m => m.bloc.fields.LISTE.value));
    const rangees = v => v.value.map(String);
    const toutes = listesVues(), listes = toutes.filter(v => utiles.has(v.name) || v.name === nomVoulu || estUneCarte(rangees(v)));
    let choisie = nomVoulu || (listes[0] || {}).name;
    for (let i = 1; !choisie; i++) {
      const nom = i > 1 ? `carte ${i}` : 'carte';
      if (!toutes.some(v => v.name === nom)) choisie = nom;
    }
    const mur = murs.find(m => m.bloc.fields.LISTE.value === choisie) || murs[0];
    const cote = mur && mur.cible.blocks.getBlock(mur.bloc.inputs.TAILLE.block);
    const taille = cote && cote.fields.NUM ? Math.max(1, nombre(cote.fields.NUM.value)) : 40;
    const debute = !runtime.targets.some(c => Object.values(c.blocks._blocks).some(b => b.opcode.startsWith('marquis_3d')));
    const image = c => c.asset.encodeDataURI();
    const resultat = await dessinerCarte({
      cartes: listes.map(v => ({nom: v.name, rangees: rangees(v)})), choisie, taille,
      arrierePlans: scene.getCostumes().map(c => ({nom: c.name, image: image(c)})),
      sprites: runtime.targets.filter(c => c.isOriginal && !c.isStage).map(c =>
        ({id: c.id, nom: c.getName(), x: c.x, y: c.y, image: image(c.getCostumes()[c.currentCostume])})),
      aider: debute ? 'Pour commencer : ajouter le ciel, le sol et les blocs pour s\'y promener' : ''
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
    for (const a of resultat.ajouts) await ajouterImage(scene, a.nom, a);
    for (const s of resultat.sprites) {
      const c = runtime.getTargetById(s.id);
      if (c) c.setXY(s.x, s.y, true);
    }
    if (resultat.aider) {
      const heros = vm.editingTarget && !vm.editingTarget.isStage ? vm.editingTarget : runtime.targets.find(c => c.isOriginal && !c.isStage);
      // Un ciel seulement si la scène est encore vide.
      if (scene.getCostumes().filter(c => !/^mur( |$)/i.test(c.name)).length < 2) {
        await ajouterImage(scene, 'ciel et sol', await horizon(runtime.stageWidth, runtime.stageHeight), true);
      }
      if (heros) {
        await vm.shareBlocksToTarget(blocsDuDepart(choisie, heros.x, heros.y, versLePassage(resultat.cartes[choisie] || rangees(listes.find(v => v.name === choisie)), heros.x / 40, heros.y / 40)), heros.id);
        vm.setEditingTarget(heros.id);
      }
    }
    vm.refreshWorkspace();
    vm.emitTargetsUpdate();
    runtime.emitProjectChanged();
    runtime.requestRedraw();
  };
  const montrerCarte = nom => ouvrirCarte(nom).catch(e => {
    console.error(e);
    alert('La carte ne s\'ouvre pas : ' + e.message);
  });

  // Un double-clic sur « bâtir les murs », ou son menu du clic droit, ouvre la carte.
  const brancherBlocs = () => {
    const SB = window.ScratchBlocks;
    if (!SB || SB.marquisCarte) return;
    SB.marquisCarte = true;
    const deLaCarte = b => b && b.type === 'marquis_3dMurs' && !b.isInFlyout;
    let dernier = null, instant = 0;
    const cliquer = SB.Gesture.prototype.doBlockClick_;
    SB.Gesture.prototype.doBlockClick_ = function () {
      const b = this.startBlock_;
      if (!deLaCarte(b)) return cliquer.call(this);
      const deuxieme = dernier === b.id && Date.now() - instant < 500;
      dernier = deuxieme ? null : b.id;
      instant = Date.now();
      return deuxieme ? montrerCarte(b.getFieldValue('LISTE')) : cliquer.call(this);
    };
    const menu = SB.BlockSvg.prototype.showContextMenu_;
    SB.BlockSvg.prototype.showContextMenu_ = function (e) {
      if (deLaCarte(this)) {
        this.customContextMenu = options => options.unshift(
          {text: 'Dessiner la carte…', enabled: true, callback: () => montrerCarte(this.getFieldValue('LISTE'))});
      }
      return menu.call(this, e);
    };
  };

  class Marquis {
    getInfo () {
      brancherBlocs();
      const C = Scratch.BlockType.COMMAND, R = Scratch.BlockType.REPORTER;
      const n = v => ({type: Scratch.ArgumentType.NUMBER, defaultValue: v});
      const menu = m => ({type: Scratch.ArgumentType.STRING, menu: m});
      const titre = text => ({blockType: Scratch.BlockType.LABEL, text});
      const animation = {type: Scratch.ArgumentType.STRING, defaultValue: 'marche'};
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
          titre('Labyrinthe en 3D'),
          {func: 'carte', blockType: Scratch.BlockType.BUTTON, text: 'Dessiner la carte des murs'},
          {opcode: '3dMurs', blockType: C, text: 'bâtir les murs de la liste [LISTE], cases de [TAILLE] pas', arguments: {LISTE: menu('listes'), TAILLE: n(40)}},
          {opcode: '3dVoir', blockType: C, text: 'voir en 3D par les yeux de ce sprite'},
          {opcode: '3dArreter', blockType: C, text: 'revenir à la vue d\'en haut'},
          {opcode: '3dMarcher', blockType: C, text: 'aller vers [COTE] de [PAS] pas sans traverser les murs', arguments: {COTE: menu('cotes3d'), PAS: n(3)}},
          {opcode: '3dDistance', blockType: R, text: 'distance du mur devant'},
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
          cotes3d: {acceptReporters: false, items: ['l\'avant', 'l\'arrière', 'la gauche', 'la droite']},
          listes: {acceptReporters: false, items: 'listes'},
          attaches: {acceptReporters: false, items: ['à l\'écran', 'au monde']},
          joueurs: {acceptReporters: false, items: ['1', '2', '3', '4']},
          boutons: {acceptReporters: false, items: ['gauche', 'droite', 'haut', 'bas', 'A', 'B', 'X', 'Y', 'Start', 'Select', 'L', 'R']}
        }
      };
    }

    planche () { demanderPlanche(); }
    carte () { montrerCarte(); }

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

  Scratch.extensions.register(new Marquis());
})(Scratch);
