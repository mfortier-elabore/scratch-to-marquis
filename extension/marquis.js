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

  class Marquis {
    getInfo () {
      const C = Scratch.BlockType.COMMAND, R = Scratch.BlockType.REPORTER;
      const n = v => ({type: Scratch.ArgumentType.NUMBER, defaultValue: v});
      const menu = m => ({type: Scratch.ArgumentType.STRING, menu: m});
      const animation = {type: Scratch.ArgumentType.STRING, defaultValue: 'marche'};
      return {
        id: 'marquis', name: 'Marquis', color1: '#7a3b69', color2: '#66305a', color3: '#4d2344',
        blocks: [
          {opcode: 'mettreVitesse', blockType: C, text: 'mettre la vitesse à x: [X] y: [Y]', arguments: {X: n(0), Y: n(0)}},
          {opcode: 'ajouterVitesse', blockType: C, text: 'ajouter à la vitesse x: [X] y: [Y]', arguments: {X: n(1), Y: n(0)}},
          {opcode: 'propulser', blockType: C, text: 'propulser à la vitesse [V] vers la direction [D]', arguments: {V: n(10), D: {type: Scratch.ArgumentType.ANGLE, defaultValue: 45}}},
          {opcode: 'gravite', blockType: C, text: 'subir la gravité [G]', arguments: {G: n(0.5)}},
          {opcode: 'bouger', blockType: C, text: 'bouger selon la vitesse'},
          {opcode: 'rebondir', blockType: C, text: 'rebondir vers [COTE] en gardant [P] % de la vitesse', arguments: {COTE: menu('cotes'), P: n(100)}},
          {opcode: 'vitesseX', blockType: R, text: 'vitesse x'},
          {opcode: 'vitesseY', blockType: R, text: 'vitesse y'},
          '---',
          {opcode: 'animer', blockType: C, text: 'animer [NOM] à [IPS] costumes par seconde', arguments: {NOM: animation, IPS: n(10)}},
          {opcode: 'animerUneFois', blockType: C, text: 'animer [NOM] une fois à [IPS] costumes par seconde', arguments: {NOM: animation, IPS: n(10)}},
          {func: 'planche', blockType: Scratch.BlockType.BUTTON, text: 'Découper une planche en costumes'},
          '---',
          {opcode: 'appuie', blockType: Scratch.BlockType.BOOLEAN, text: 'joueur [J] appuie sur [B] ?', arguments: {J: menu('joueurs'), B: menu('boutons')}},
          '---',
          {opcode: 'python', blockType: C, text: 'Python [CODE]', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: '# mon code'}}},
          {opcode: 'pythonValeur', blockType: R, text: 'valeur Python [CODE]', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: 'self.x + 10'}}},
          {opcode: 'pythonTest', blockType: Scratch.BlockType.BOOLEAN, text: 'Python [CODE] ?', arguments: {CODE: {type: Scratch.ArgumentType.STRING, defaultValue: 'self.y > 0'}}}
        ],
        menus: {
          cotes: {acceptReporters: false, items: ['haut', 'bas', 'gauche', 'droite']},
          joueurs: {acceptReporters: false, items: ['1', '2', '3', '4']},
          boutons: {acceptReporters: false, items: ['gauche', 'droite', 'haut', 'bas', 'A', 'B', 'X', 'Y', 'Start', 'Select', 'L', 'R']}
        }
      };
    }

    planche () { demanderPlanche(); }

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
