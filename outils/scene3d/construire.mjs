// Construit web/scene3d/ : npm install, puis npm run build.
import {build} from 'esbuild';
import {copyFileSync, mkdirSync} from 'node:fs';

const sortie = '../../web/scene3d';
mkdirSync(sortie, {recursive: true});
await build({entryPoints: ['src/scene3d.js'], outfile: sortie + '/scene3d.js', bundle: true, minify: true, format: 'esm',
  legalComments: 'none', target: 'es2022', logLevel: 'info'});
copyFileSync('node_modules/three/LICENSE', sortie + '/LICENSE-three.txt');
copyFileSync('node_modules/@dimforge/rapier3d-compat/LICENSE', sortie + '/LICENSE-rapier.txt');
