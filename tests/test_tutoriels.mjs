// Suit chaque leçon dans le vrai éditeur avec « Placer les blocs pour moi »,
// vérifie que l'étape est acceptée, puis traduit le jeu terminé en Python.
//
//   node tests/test_tutoriels.mjs [leçon…]     (demande playwright)
//   GARDER=dossier garde les jeux terminés, en .sb3
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {parcours} from '../web/tutoriels/parcours.mjs';
import {ecartScript, nouveaux} from '../web/tutoriels/comparer.mjs';
import * as b from '../web/tutoriels/blocs.mjs';

const {chromium} = createRequire(process.env.PLAYWRIGHT ? process.env.PLAYWRIGHT + '/' : import.meta.url)('playwright');
const RACINE = path.resolve(import.meta.dirname, '..');
let echecs = 0;
const verifier = (vrai, texte) => { if (!vrai) { echecs++; console.error('ÉCHEC', texte); } };

// ------------------------------------------------ la comparaison, sans éditeur
const nombre = (n, v) => ({id: n, opcode: 'math_number', shadow: true, fields: {NUM: {value: v}}, inputs: {}, next: null});
const pose = (dy, touche = 'space') => ({
    t: {id: 't', opcode: 'event_whenkeypressed', topLevel: true, fields: {KEY_OPTION: {value: touche}}, inputs: {}, next: 'm'},
    m: {id: 'm', opcode: 'motion_changeyby', fields: {}, inputs: {DY: {block: 'n'}}, next: null}, n: nombre('n', dy)
});
const voulu = [b.quandTouche('space'), b.ajouterY(-5)];
verifier(ecartScript(pose('-5'), voulu) === null, 'le même script');
verifier(ecartScript(pose('-8'), voulu) === null, 'un autre nombre, même signe');
verifier(ecartScript(pose('5'), voulu)?.cause === 'valeur', 'un signe oublié');
verifier(ecartScript(pose('-5', 'a'), voulu)?.cause === 'valeur', 'une autre touche');
const teinte = c => ({c: {id: 'c', opcode: 'marquis_3dCouleur', topLevel: true, fields: {}, inputs: {COULEUR: {block: 'o'}}, next: null},
    o: {id: 'o', opcode: 'colour_picker', shadow: true, fields: {COLOUR: {value: c}}, inputs: {}, next: null}});
verifier(ecartScript(teinte('#123456'), [b.couleur('#ff0000')]) === null, 'une autre couleur');
verifier(ecartScript({}, voulu)?.cause === 'absent', 'rien de posé');
verifier(ecartScript(pose('-5'), [...voulu, b.costumeSuivant()])?.attendu[0] === 'looks_nextcostume', 'le bloc qui manque');
verifier(nouveaux(voulu, [...voulu, b.costumeSuivant()]).size === 1, 'un seul bloc nouveau');

// ------------------------------------------------------------- dans l'éditeur
const TYPES = {html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', wasm: 'application/wasm'};
const serveur = http.createServer((q, r) => {
    const f = path.join(RACINE, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    fs.readFile(f, (e, d) => {
        r.writeHead(e ? 404 : 200, {'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'access-control-allow-origin': '*'});
        r.end(d);
    });
}).listen(0);
await new Promise(oui => serveur.once('listening', oui));
const site = `http://localhost:${serveur.address().port}`, dossier = process.env.GARDER || fs.mkdtempSync(path.join(os.tmpdir(), 'tuto-'));
const navigateur = await chromium.launch({executablePath: process.env.CHROME, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']});

const suivre = async id => {
    const contexte = await navigateur.newContext({viewport: {width: 1366, height: 768}, locale: 'fr-CA', serviceWorkers: 'block'});
    const page = await contexte.newPage(), dire = t => `${id} : ${t}`;
    page.on('pageerror', e => verifier(false, dire(e.message)));
    page.on('dialog', d => d.accept());
    await page.goto(`${site}/editeur/editor.html?tutoriels=${id}`);
    await page.waitForSelector('.tuto-panneau', {timeout: 60000});
    const etapes = await page.locator('.tuto-barre i').count();
    const reussie = () => page.waitForFunction(() => document.querySelector('.tuto-etat').className.includes('reussi'), null, {timeout: 5000}).then(() => true, () => false);
    for (let i = 1; i <= etapes; i++) {
        const aide = page.locator('.tuto-aides button', {hasText: 'pour moi'});
        if (await aide.count()) {
            await page.waitForTimeout(400);
            verifier(!await page.locator('.tuto-etat.reussi').count(), dire(`étape ${i} déjà réussie avant de commencer`));
            await aide.click();
            verifier(await reussie(), dire(`étape ${i} refusée : ${await page.locator('.tuto-etat').innerText()}`));
        }
        await page.locator('.tuto-pied button').last().click();
    }
    const octets = await page.evaluate(async () => Array.from(new Uint8Array(await window.vm.saveProjectSb3('arraybuffer'))));
    await contexte.close();
    const fichier = path.join(dossier, `${id}.sb3`);
    fs.writeFileSync(fichier, Buffer.from(octets));
    try {
        execFileSync(process.env.PYTHON || 'python3', [path.join(RACINE, 'traducteur/traduire.py'), fichier, path.join(dossier, id)], {stdio: 'pipe', env: {...process.env, SDL_VIDEODRIVER: 'dummy', SDL_AUDIODRIVER: 'dummy'}});
    } catch (e) { verifier(false, dire(`traduction : ${e.stderr}`)); }
    console.log(id, etapes, 'étapes');
};

const demandees = process.argv.slice(2), file = parcours.flatMap(p => p.lecons.map(l => l.id)).filter(id => !demandees.length || demandees.includes(id));
await Promise.all([1, 2, 3, 4].map(async () => {
    while (file.length) {
        const id = file.shift();
        await suivre(id).catch(e => verifier(false, `${id} : ${e.message}`));
    }
}));
await navigateur.close();
serveur.close();
if (!process.env.GARDER) fs.rmSync(dossier, {recursive: true});
console.log(echecs ? `${echecs} échec(s)` : 'Tout va bien.');
process.exitCode = echecs ? 1 : 0;
