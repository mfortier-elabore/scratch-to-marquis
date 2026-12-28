// Joue pong.sb3 dans le vrai moteur de TurboWarp, image par image, et note
// l'état du jeu dans pong_reference.json. test_pong.py rejoue ensuite les mêmes
// touches dans la version pygame et compare.
//
//   npm install @turbowarp/packager@3.14.0 playwright
//   node tests/reference_turbowarp.mjs
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const require = createRequire(process.env.MODULES ? process.env.MODULES + '/' : import.meta.url);
const {chromium} = createRequire(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/' : import.meta.url)('playwright');
const ici = path.dirname(fileURLToPath(import.meta.url));
const lecteur = path.join(path.dirname(require.resolve('@turbowarp/packager/package.json')), 'dist/scaffolding/scaffolding-min.js');
const projet = fs.readFileSync(path.join(ici, '../exemples/pong/pong.sb3')).toString('base64');

const nav = await chromium.launch({executablePath: process.env.CHROME, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']});
const page = await nav.newPage();
page.on('pageerror', e => console.error('page :', e.message));
await page.setContent('<div id="p" style="width:640px;height:480px"></div>');
await page.addScriptTag({path: lecteur});
const resultat = await page.evaluate(async b64 => {
  // Temps simulé : chaque lecture de l'horloge avance un peu, chaque image de 1/60 s.
  let t = 1e6;
  Date.now = () => (t += 0.2);
  performance.now = () => (t += 0.2);
  const s = new Scaffolding.Scaffolding();
  s.width = 320; s.height = 240;
  s.setup();
  s.appendTo(document.getElementById('p'));
  const vm = s.vm;
  // Manette absente : mêmes réponses que l'extension Gamepad sans manette branchée.
  vm.securityManager = Object.assign(vm.securityManager || {}, {});
  vm.extensionManager.loadExtensionURL = async () => {};
  vm.extensionManager._loadedExtensions?.set?.('Gamepad', 'x');
  vm.runtime._primitives.Gamepad_buttonDown = () => false;
  vm.runtime._primitives.Gamepad_axisValue = () => 0;
  const octets = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  await s.loadProject(octets.buffer);
  vm.setFramerate(60);
  vm.setRuntimeOptions({fencing: false, miscLimits: false, maxClones: Infinity});
  vm.runtime.start = () => {};
  vm.runtime.quit?.();
  if (vm.runtime._steppingInterval) clearInterval(vm.runtime._steppingInterval);
  const cible = n => vm.runtime.targets.find(x => x.sprite.name === n);
  const val = n => { for (const c of vm.runtime.targets) for (const v of Object.values(c.variables)) if (v.name === n) return v.value; };
  const images = [], touches = [];
  const enfoncees = new Set();
  vm.greenFlag();
  for (let i = 0; i < 6000; i++) {
    const balle = cible('Balle');
    const veut = {};
    const suivre = (r, haut, bas, rate) => {
      const d = balle.y - cible(r).y;
      if (!rate && d > 4) veut[haut] = 1;
      if (!rate && d < -4) veut[bas] = 1;
    };
    // Des échanges, puis des points des deux côtés, puis une nouvelle partie.
    suivre('Raquette 1', 'ArrowUp', 'ArrowDown', Math.floor(i / 300) % 3 === 1);
    suivre('Raquette 2', 'w', 's', Math.floor(i / 300) % 3 === 2 || i > 3000);
    if (i % 700 > 690) veut[' '] = 1;
    for (const k of ['ArrowUp', 'ArrowDown', 'w', 's', ' ']) {
      if (!!veut[k] !== enfoncees.has(k)) {
        vm.postIOData('keyboard', {key: k, isDown: !!veut[k]});
        veut[k] ? enfoncees.add(k) : enfoncees.delete(k);
      }
    }
    touches.push([...enfoncees].map(k => ({ArrowUp: 'haut', ArrowDown: 'bas', ' ': 'espace'}[k] || k)).sort());
    const debut = t;
    vm.runtime._step();
    t = Math.max(t, debut + 1000 / 60);
    images.push([balle.x, balle.y, cible('Raquette 1').y, cible('Raquette 2').y, +val('score 1'), +val('score 2'), +val('gagnant'),
      cible('Score 1').currentCostume, cible('Score 2').currentCostume, cible('Message').currentCostume, +cible('Message').visible, +balle.visible]);
  }
  return {images, touches, scene: [vm.runtime.stageWidth, vm.runtime.stageHeight], compile: vm.runtime.targets.length};
}, projet);
await nav.close();
fs.writeFileSync(path.join(ici, 'pong_reference.json'), JSON.stringify(resultat));
const d = resultat.images.at(-1);
console.log('images', resultat.images.length, 'fin', d, 'scène', resultat.scene, 'max scores', Math.max(...resultat.images.map(x => x[4])), Math.max(...resultat.images.map(x => x[5])));
