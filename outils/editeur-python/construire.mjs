// Construit web/python/ : npm install, puis npm run build.
import {build} from 'esbuild';
import {copyFileSync, rmSync} from 'node:fs';

const commun = {bundle: true, minify: true, legalComments: 'none', target: 'es2020', logLevel: 'info'};
const sortie = '../../web/python';
rmSync(sortie + '/construit', {recursive: true, force: true});
await build({
  entryPoints: {bloc: 'src/bloc.js', projet: 'src/projet.js', projets: 'src/projets.js', enligne: 'src/enligne.js'},
  outdir: sortie + '/construit', splitting: true, format: 'esm',
  loader: {'.ttf': 'file'}, chunkNames: '[name]-[hash]', ...commun
});
// La traduction de Monaco est à part : elle doit être là avant lui.
await build({entryPoints: {'editor.worker': 'monaco-editor/editor/editor.worker.js', francais: 'monaco-editor/nls/lang/fr.js'}, outdir: sortie + '/construit', format: 'iife', ...commun});
copyFileSync('node_modules/monaco-editor/LICENSE', sortie + '/LICENSE-monaco.txt');
