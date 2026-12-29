// Joue un projet dans le vrai moteur de TurboWarp, image par image, et note
// l'état de chaque sprite. comparer.py fait la même chose avec la version
// pygame et cherche la première différence.
//
//   npm install @turbowarp/packager@3.14.0 playwright
//   node tests/jouer_turbowarp.mjs projet.sb3 scenario.json resultat.json [dossier d'images]
//
// scenario.json : {"images": 300, "photos": [10, 200], "touches": [[5, 20, "droite"]],
//                  "souris": [[10, 50, -20, true]]}
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const charger = d => createRequire(d ? d + '/' : import.meta.url);
const {chromium} = charger(process.env.PLAYWRIGHT)('playwright');
const lecteur = path.join(path.dirname(charger(process.env.MODULES).resolve('@turbowarp/packager/package.json')), 'dist/scaffolding/scaffolding-min.js');
const blocs = fs.readFileSync(new URL('../extension/marquis.js', import.meta.url), 'utf8');
const [projet, scenario, sortie, dossier] = process.argv.slice(2);

const nav = await chromium.launch({executablePath: process.env.CHROME, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']});
const page = await nav.newPage();
page.on('pageerror', e => console.error('page :', e.message));
await page.setContent('<div id="p"></div>');
await page.addScriptTag({path: lecteur});
const resultat = await page.evaluate(async ([b64, sc, blocs]) => {
  const vraiHasard = Math.random;
  const s = new Scaffolding.Scaffolding();
  s.width = sc.largeur || 480; s.height = sc.hauteur || 360;
  document.getElementById('p').style.cssText = `width:${s.width}px;height:${s.height}px`;
  s.setup();
  s.appendTo(document.getElementById('p'));
  const vm = s.vm, r = vm.runtime;
  // Aucune manette branchée, sans télécharger l'extension.
  const charger = vm.extensionManager.loadExtensionURL;
  vm.extensionManager.loadExtensionURL = async id => id === 'music' ? charger.call(vm.extensionManager, id) : undefined;
  vm.extensionManager._loadedExtensions?.set?.('Gamepad', 'x');
  r._primitives.Gamepad_buttonDown = () => false;
  r._primitives.Gamepad_axisValue = () => 0;
  // Les vrais blocs Marquis, sans passer par le chargeur d'extensions.
  vm.extensionManager._loadedExtensions?.set?.('marquis', 'x');
  const types = new Proxy({}, {get: (_, n) => n});
  const Cast = {toNumber: v => Number(v) || 0, toString: String};
  const inscrire = e => { for (const b of e.getInfo().blocks) if (b.opcode) r._primitives['marquis_' + b.opcode] = (a, util) => e[b.opcode](a, util); };
  new Function('Scratch', blocs)({vm, Cast, BlockType: types, ArgumentType: types, extensions: {unsandboxed: true, register: inscrire}});
  await s.loadProject(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
  vm.setStageSize(s.width, s.height);
  vm.setFramerate(sc.cadence || 30);
  vm.setRuntimeOptions(sc.options || {});
  r.start = () => {};
  r.quit?.();
  // Les images vectorielles se chargent après coup.
  await new Promise(f => setTimeout(f, 1500));
  // Sans vraie carte graphique, un calcul de couleur plante : on le garde sur
  // le processeur, avec les pixels toujours prêts.
  r.renderer.setUseGpuMode('ForceCPU');
  const silhouette = r.renderer._allSkins.find(Boolean)._silhouette.constructor.prototype;
  const couleur = silhouette.colorAtNearest;
  silhouette.colorAtNearest = function (...a) { this.unlazy(); return couleur.apply(this, a); };
  r.renderer.draw();
  // Temps simulé et hasard partagé avec comparer.py. Seul le hasard demandé
  // par les blocs compte, pas celui des identifiants internes.
  let t = 1e6, lectures = 0;
  const horloge = () => (t += ++lectures < (sc.lectures || 200) ? 0.0001 : 5);
  Date.now = horloge;
  performance.now = horloge;
  let graine = 12345;
  Math.random = () => {
    if (/at e\.exports \(/.test(new Error().stack.split('\n')[2] || '')) return vraiHasard();
    graine = (graine * 16807) % 2147483647;
    return graine / 2147483647;
  };
  // Les sons et les minuteries suivent aussi le temps simulé.
  let attentes = [];
  const quand = (fin, faire) => { const a = {fin, faire}; attentes.push(a); return a; };
  window.setTimeout = (f, ms = 0) => quand(t + ms, f);
  window.clearTimeout = a => { attentes = attentes.filter(x => x !== a); };
  for (const c of r.targets) {
    const joues = {}, banque = c.sprite.soundBank;
    if (!banque) continue;
    const arreter = id => { const j = joues[id]; delete joues[id]; if (j) { clearTimeout(j.a); j.fini(); } };
    banque.playSound = (cible, id) => new Promise(fini => {
      arreter(id);
      const secondes = banque.soundPlayers[id].buffer.duration;
      joues[id] = {cible, fini, a: quand(t + 1000 * secondes, () => arreter(id))};
    });
    banque.stop = (cible, id) => { if (joues[id]?.cible === cible) arreter(id); };
    banque.stopAllSounds = (cible = '*') => { for (const id in joues) if (cible === '*' || joues[id].cible === cible) arreter(id); };
  }
  const duree = 1000 / (sc.cadence || 30) + 0.07;
  const cles = {haut: 'ArrowUp', bas: 'ArrowDown', gauche: 'ArrowLeft', droite: 'ArrowRight', espace: ' ', 'entrée': 'Enter', backspace: 'Backspace'};
  const enfoncees = new Set();
  const images = [], photos = {};
  vm.greenFlag();
  for (let i = 0; i < sc.images; i++) {
    const veut = new Set((sc.touches || []).filter(([a, b]) => a <= i && i < b).map(x => x[2]));
    for (const k of new Set([...veut, ...enfoncees])) {
      if (veut.has(k) !== enfoncees.has(k)) {
        vm.postIOData('keyboard', {key: cles[k] || k, isDown: veut.has(k)});
        veut.has(k) ? enfoncees.add(k) : enfoncees.delete(k);
      }
    }
    for (const [quand, x, y, bas] of sc.souris || []) {
      if (quand === i) vm.postIOData('mouse', {x: x + s.width / 2, y: s.height / 2 - y, canvasWidth: s.width, canvasHeight: s.height, isDown: bas});
    }
    const debut = t;
    lectures = 0;
    r._step();
    t = debut + duree;
    for (const a of attentes.filter(a => a.fin <= t)) { clearTimeout(a); a.faire(); }
    for (let p = 0; p < 10; p++) await null;  // certains blocs (volume, sons) finissent entre deux images
    const etat = {}, valeurs = {};
    for (const c of r.targets) {
      (etat[c.sprite.name] ||= []).push([c.x, c.y, c.direction, c.size, c.currentCostume, +c.visible]);
      if (c.isOriginal) for (const v of Object.values(c.variables)) if (v.type !== 'broadcast_msg') valeurs[c.sprite.name + '/' + v.name] = v.value;
    }
    const plans = r.renderer._drawList.map(d => r.targets.find(c => c.drawableID === d)).filter(Boolean).map(c => c.sprite.name);
    images.push(JSON.parse(JSON.stringify([etat, valeurs, plans])));
    r.renderer.draw();
    if ((sc.photos || []).includes(i)) {
      photos[i] = r.renderer.canvas.toDataURL('image/png');
    }
  }
  return {images, photos};
}, [fs.readFileSync(projet).toString('base64'), JSON.parse(fs.readFileSync(scenario, 'utf8')), blocs]);
await nav.close();
if (dossier) for (const [i, p] of Object.entries(resultat.photos)) fs.writeFileSync(path.join(dossier, `turbowarp_${i}.png`), Buffer.from(p.split(',')[1], 'base64'));
fs.writeFileSync(sortie, JSON.stringify({images: resultat.images}));
