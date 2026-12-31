// Suit chaque leçon dans le vrai éditeur avec « Placer les blocs pour moi »,
// joue à chaque étape à jouer, vérifie que l'étape est acceptée, puis traduit le
// jeu terminé en Python. L'étape « À toi » doit être refusée avant sa solution.
//
//   node tests/test_tutoriels.mjs [leçon…]     (demande playwright)
//   GARDER=dossier garde les jeux terminés, en .sb3; PHOTOS=dossier, des images
//   la leçon « panneau » vérifie le panneau lui-même
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {parcours} from '../web/tutoriels/parcours.mjs';
import {ecartScript, nouveaux} from '../web/tutoriels/comparer.mjs';
import * as b from '../web/tutoriels/blocs.mjs';
import {hauteurAuCentre} from '../web/tutoriels/regards.mjs';
import {EN_2D, EN_PYGAME, conduireEn2D} from './jouer_lecons.mjs';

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

verifier(Math.abs(hauteurAuCentre('position.y += 0.4 * sin(position.x + temps * 2.0);')(1) - 0.4 * Math.sin(2)) < 1e-9, 'la hauteur de la mer');
verifier(hauteurAuCentre('position.y += alert(1);') === null, 'une formule inconnue');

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

const ouvrir = async (id, texte) => {
    const contexte = await navigateur.newContext({viewport: {width: 1366, height: 768}, locale: 'fr-CA', serviceWorkers: 'block'});
    const page = await contexte.newPage(), dire = t => `${texte || id} : ${t}`;
    // Le test bloque les « service workers » : la page s'en plaint, sans conséquence.
    page.on('pageerror', e => { if (!/serviceWorker/.test(e.message)) verifier(false, dire(e.message)); });
    page.on('dialog', d => d.accept());
    await page.addInitScript(() => addEventListener('message', e => {
        if (!e.data || !e.data.quoi) return;
        if (e.data.quoi === 'temoin') window.temoin = {...e.data.valeur, image: null};
        if (e.data.quoi === 'erreur') window.erreurDuJeu = e.data.valeur;
    }));
    await page.goto(`${site}/editeur/editor.html?tutoriels=${id}`);
    await page.waitForSelector('.tuto-panneau', {timeout: 60000});
    await page.waitForTimeout(400);
    const reussie = (ms = 5000) => page.waitForFunction(() => (document.querySelector('.tuto-etat') || {className: ''}).className.includes('reussi'), null, {timeout: ms, polling: 100}).then(() => true, () => false);
    return {contexte, page, dire, reussie, etat: () => page.locator('.tuto-etat').innerText(), suivant: () => page.locator('.tuto-pied button').last().click()};
};

// Joue jusqu'à la réussite, ou pendant `ms`. Rend vrai si l'étape est réussie.
const jouer = async ({page, reussie}, id, n, etape, ms) => {
    await page.evaluate(() => { window.temoin = window.erreurDuJeu = null; });
    if (etape.jouer.pygame) {
        await page.getByRole('button', {name: 'Jouer en pygame'}).click();
        const debut = Date.now(), tables = EN_PYGAME[id] || {}, faire = tables[n] || (id === '3d-modele' || id === '3d-personnage' ? null : tables.autre), fait = {};
        while (!await page.evaluate(() => window.temoin || window.erreurDuJeu) && Date.now() - debut < 90000) await page.waitForTimeout(200);
        const cadre = page.frames().find(f => /jeu\.html/.test(f.url())), depart = Date.now();
        while (Date.now() - depart < ms) {
            if (await reussie(100)) return true;
            if (faire) await faire({page, cadre, fait, jeu: await page.evaluate(() => window.temoin)});
        }
        for (const t of fait.tenues || []) await page.keyboard.up(t);
        return false;
    }
    if (!etape.jouer.sansDrapeau) await page.evaluate(() => window.vm.greenFlag());
    await page.evaluate(conduireEn2D, [String(EN_2D[id]), n]);
    const r = await reussie(ms);
    await page.evaluate(() => window.lacher());
    return r;
};
const fermerLeJeu = page => page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) if (d.querySelector('iframe')) d.close(); });

// Pose la solution d'une étape « À toi » : la leçon ne l'offre jamais.
const resoudre = (page, id, n) => page.evaluate(async ([url, lecon, rang]) => {
    const {poser, creerPour, choisir} = await import(`${url}/editeur.mjs`), {vm} = window;
    const {etapes} = (await import(`${url}/lecons/${lecon}.mjs`)).default, avant = {};
    for (const e of etapes.slice(0, rang)) Object.assign(avant[e.sprite] = avant[e.sprite] || {}, e.scripts);
    for (const s of etapes[rang].atoi.solution) {
        if (s.dupliquer) {
            await vm.duplicateSprite(vm.runtime.getSpriteTargetByName(s.dupliquer).id);
            avant[s.sprite] = avant[s.dupliquer];
        }
        if (!await choisir(vm, s.sprite)) throw new Error(`sprite absent : ${s.sprite}`);
        if (s.creer) await creerPour(vm, s.creer, s.locale);
        await poser(vm, s.sprite, s.scripts, avant[s.sprite] || {}, undefined, new Set(), true);
    }
}, [`${site}/web/tutoriels`, id, n]);

const suivre = async id => {
    const o = await ouvrir(id), {contexte, page, dire, reussie, etat, suivant} = o;
    const {etapes} = (await import(`../web/tutoriels/lecons/${id}.mjs`)).default;
    verifier(etapes.filter(e => e.atoi).length === 1 && etapes[etapes.length - 1].atoi, dire('la dernière étape doit être « À toi »'));
    for (const [i, e] of etapes.entries()) {
        const nom = `étape ${i + 1}, ${e.titre}`, aide = page.locator('.tuto-aides button', {hasText: 'pour moi'});
        await page.waitForTimeout(400);
        if (e.scripts || e.jouer || e.verifier) verifier(!await page.locator('.tuto-etat.reussi').count(), dire(`${nom} : déjà réussie avant de commencer`));
        if (e.devine) {
            await page.locator('.tuto-devine button').nth(e.devine.bon).click();
            verifier(/Maintenant, joue/.test(await page.locator('.tuto-devine').innerText()), dire(`${nom} : la prédiction`));
        }
        if (e.atoi) {
            verifier(!await aide.count(), dire('« À toi » ne place pas les blocs'));
            verifier(!await jouer(o, id, i, e, 5000), dire(`${nom} : réussie sans la solution`));
            await fermerLeJeu(page);
            for (let k = 0; k <= e.atoi.indices.length; k++) await page.locator('.tuto-indices > button').click();
            verifier(await page.locator('.tuto-indices .tuto-image').count() > 0, dire(`${nom} : pas d'image de la solution`));
            await resoudre(page, id, i);
        }
        if (e.jouer) {
            const r = await jouer(o, id, i, e, id === '3d-personnage' ? 100000 : 45000);
            verifier(r, dire(`${nom} : pas réussie en jouant : ${await etat()} ${await page.evaluate(() => window.erreurDuJeu || '')}`));
            if (e.devine) verifier(/Bien deviné/.test(await page.locator('.tuto-devine').innerText()), dire(`${nom} : la réponse de la prédiction`));
            if (process.env.PHOTOS) await page.screenshot({path: path.join(process.env.PHOTOS, `${id}-${i + 1}.png`)});
        } else if (await aide.count()) {
            await aide.click();
            verifier(await reussie(), dire(`${nom} : refusée : ${await etat()}`));
        }
        await suivant();
    }
    verifier(await page.locator('.tuto-corps h2').first().innerText() === 'Bravo, c\'est ton jeu !', dire('la fin de la leçon'));
    const octets = await page.evaluate(async () => Array.from(new Uint8Array(await window.vm.saveProjectSb3('arraybuffer'))));
    await contexte.close();
    const fichier = path.join(dossier, `${id}.sb3`);
    fs.writeFileSync(fichier, Buffer.from(octets));
    try {
        execFileSync(process.env.PYTHON || 'python3', [path.join(RACINE, 'traducteur/traduire.py'), fichier, path.join(dossier, id)], {stdio: 'pipe', env: {...process.env, SDL_VIDEODRIVER: 'dummy', SDL_AUDIODRIVER: 'dummy'}});
    } catch (e) { verifier(false, dire(`traduction : ${e.stderr}`)); }
    console.log(id, etapes.length, 'étapes');
};

// ------------------------------------------------- ce que le panneau doit refuser
const cas = {
    // Tout passer : « Vue », et la liste de ce qui reste. Sans les blocs, le jeu
    // ne suffit pas, et la consigne reste à côté de la fenêtre du jeu.
    async passer () {
        const {page, dire, etat, suivant, contexte} = await ouvrir('3d-physique', 'tout passer');
        for (let i = 0; i < 6; i++) await suivant();
        await page.getByRole('button', {name: 'Jouer en pygame'}).click();
        await page.waitForFunction(() => window.temoin, null, {timeout: 90000}).catch(() => {});
        await page.waitForTimeout(1500);
        verifier(/Il manque des blocs de l'étape 1/.test(await etat()), dire(`démolir sans blocs : ${await etat()}`));
        const [panneau, jeu] = await Promise.all([page.locator('.tuto-panneau').boundingBox(), page.locator('dialog.tuto-a-cote').boundingBox()]);
        verifier(jeu.x >= panneau.x + panneau.width && jeu.x + jeu.width <= 1366, dire(`le jeu cache la consigne : ${JSON.stringify([panneau, jeu])}`));
        if (process.env.PHOTOS) await page.screenshot({path: path.join(process.env.PHOTOS, 'consigne.png')});
        await page.locator('.tuto-etat button', {hasText: 'Y aller'}).click();
        verifier(/étape 1 sur/.test(await page.locator('.tuto-tete').innerText()) && !await page.locator('dialog[open].tuto-a-cote').count(), dire('« Y aller » ferme le jeu et ouvre l\'étape'));
        const total = await page.locator('.tuto-barre i').count();
        for (let i = 0; i < total; i++) await suivant();
        verifier(await page.locator('.tuto-corps h2').first().innerText() === 'Tu as tout vu', dire('la fin annonce une réussite'));
        await page.locator('.tuto-tete button', {hasText: 'Tutoriels'}).click();
        verifier(await page.locator('.tuto-choix', {hasText: 'Vue, pas encore réussie'}).count() === 1, dire('la carte dit « Terminé »'));
        await contexte.close();
    },
    // Une faute à la ligne 2 du bloc est annoncée à la ligne 2.
    async shader () {
        const {page, dire, contexte} = await ouvrir('3d-fragments', 'shader');
        await page.locator('.tuto-pied button').last().click();
        await page.locator('.tuto-aides button', {hasText: 'pour moi'}).click();
        await page.waitForTimeout(600);
        await page.evaluate(() => {
            for (const c of Object.values(window.vm.editingTarget.blocks._blocks)) for (const f of Object.values(c.fields)) if (/vec3/.test(f.value)) f.value = 'couleur = vec3(uv.x, uv.y, 0.0);\nlumiere = vec3(0.0) + faute;';
        });
        await page.getByRole('button', {name: 'Jouer en pygame'}).click();
        await page.waitForFunction(() => window.erreurDuJeu, null, {timeout: 90000}).catch(() => {});
        const erreur = await page.evaluate(() => String(window.erreurDuJeu));
        verifier(/ligne 2\b/.test(erreur.split('\n').find(l => /faute/.test(l)) || ''), dire(`la ligne de la faute : ${erreur.slice(-400)}`));
        await contexte.close();
    }
};

const demandees = process.argv.slice(2), file = parcours.flatMap(p => p.lecons.map(l => l.id)).filter(id => !demandees.length || demandees.includes(id));
if (!demandees.length || demandees.includes('panneau')) file.push(...Object.keys(cas));
await Promise.all(Array.from({length: Number(process.env.EN_MEME_TEMPS) || 4}, async () => {
    while (file.length) {
        const id = file.shift();
        await (cas[id] || suivre)(id).catch(e => verifier(false, `${id} : ${e.message}`));
    }
}));
await navigateur.close();
serveur.close();
if (!process.env.GARDER) fs.rmSync(dossier, {recursive: true});
console.log(echecs ? `${echecs} échec(s)` : 'Tout va bien.');
process.exitCode = echecs ? 1 : 0;
