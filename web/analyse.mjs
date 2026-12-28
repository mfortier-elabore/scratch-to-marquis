// Le Python qui aide à écrire du Python, dans un fil à part pour ne jamais
// bloquer l'éditeur.
import {loadPyodide} from './pyodide/pyodide.mjs';

const octets = async url => {
  const r = await fetch(new URL(url, import.meta.url));
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
};

const demarrer = async () => {
  const py = await loadPyodide({indexURL: new URL('./pyodide/', import.meta.url).href});
  const [aides] = await Promise.all([octets('python/aides.zip'), py.loadPackage('pygame-ce'),
    ...['traducteur/traduire.py', 'moteur/marquis.py', 'web/analyse.py'].map(async f => {
      py.FS.mkdirTree('/ide/' + f.split('/')[0]);
      py.FS.writeFile('/ide/' + f, await octets('../' + f));
    })]);
  py.unpackArchive(aides, 'zip', {extractDir: '/aides'});
  return py.runPython(`
import json, sys
sys.path[:0] = ["/ide/web", "/aides"]
import analyse
lambda quoi, args: json.dumps(getattr(analyse, quoi)(*json.loads(args)))
`);
};

const python = demarrer();
python.then(() => postMessage({pret: true}), e => { console.error(e); postMessage({pret: false}); });
addEventListener('message', async ({data: {id, quoi, args}}) => {
  let resultat = null;
  try {
    resultat = JSON.parse((await python)(quoi, JSON.stringify(args)));
  } catch (e) {
    console.warn(quoi, String(e.message || e).slice(-600));
  }
  postMessage({id, resultat});
});
