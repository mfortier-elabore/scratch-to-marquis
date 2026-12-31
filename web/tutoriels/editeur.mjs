// Le lien entre une leçon et l'éditeur : lire le projet, montrer les blocs en
// images, trouver un bloc dans la palette et poser un script à la place de la
// personne.
import {estBloc, estPile, ecartScript, lecteur, opcodesDe} from './comparer.mjs';

const SB = () => window.ScratchBlocks;
const pause = ms => new Promise(oui => setTimeout(oui, ms));

// Ce que la palette ne décrit pas toujours : [entrée, bloc de l'ombre, champ].
const OMBRES = {
    data_setvariableto: {VALUE: ['text', 'TEXT']},
    data_changevariableby: {VALUE: ['math_number', 'NUM']},
    data_itemoflist: {INDEX: ['math_integer', 'NUM']},
    event_broadcast: {BROADCAST_INPUT: ['event_broadcast_menu', 'BROADCAST_OPTION']}
};
const CATEGORIES = {
    motion: ['motion', 'Mouvement', '#4C97FF'], looks: ['looks', 'Apparence', '#9966FF'], sound: ['sound', 'Son', '#CF63CF'],
    event: ['events', 'Événements', '#C08A00'], control: ['control', 'Contrôle', '#D98200'], sensing: ['sensing', 'Capteurs', '#3A93BB'],
    operator: ['operators', 'Opérateurs', '#459A45'], data: ['variables', 'Variables', '#E57A00'], procedures: ['myBlocks', 'Mes Blocs', '#E8476B'],
    pen: ['pen', 'Stylo', '#0B8E69'], music: ['music', 'Musique', '#0B8E69'], marquis: ['marquis', 'Marquis', '#7a3b69'], vraie3d: ['vraie3d', 'Vraie 3D', '#2f55a4']
};
export const categorieDe = opcode => {
    if (opcode === 'control_start_as_clone') return CATEGORIES.control;
    if (/^marquis_3d(?!(Murs|Voir|Arreter|Marcher|Distance)$)/.test(opcode)) return CATEGORIES.vraie3d;
    return CATEGORIES[opcode.split('_')[0]] || ['', '', '#666'];
};
export const categorie = id => Object.values(CATEGORIES).find(c => c[0] === id);

const modeles = new Map();
const apprendre = () => {
    const palette = SB().getMainWorkspace().options.languageTree;
    if (!palette) return;
    for (const m of palette.querySelectorAll('block[type]')) {
        if (!modeles.has(m.getAttribute('type'))) modeles.set(m.getAttribute('type'), m);
    }
};

const noeud = (nom, attributs = {}, ...enfants) => {
    const n = document.createElementNS('http://www.w3.org/1999/xhtml', nom);
    for (const [k, v] of Object.entries(attributs)) n.setAttribute(k, v);
    n.append(...enfants);
    return n;
};
const enfant = (n, balise, nom) => [...n.children].find(e => e.localName === balise && e.getAttribute('name') === nom);
const mutation = (nom, prototype) => noeud('mutation', {proccode: nom, argumentids: '[]', warp: 'false',
    ...(prototype ? {argumentnames: '[]', argumentdefaults: '[]'} : {})});

// variables(nom, genre) rend l'identifiant de la variable, de la liste ou du message.
const enXML = (bloc, variables, marque) => {
    const [opcode, valeurs] = bloc;
    const xml = noeud('block', {type: opcode});
    if (marque) xml.setAttribute('id', marque(bloc));
    if (opcode === 'procedures_definition') {
        xml.append(noeud('statement', {name: 'custom_block'}, noeud('shadow', {type: 'procedures_prototype'}, mutation(valeurs.NOM, true))));
        return xml;
    }
    if (opcode === 'procedures_call') {
        xml.append(mutation(valeurs.NOM));
        return xml;
    }
    if (opcode === 'control_stop') xml.append(noeud('mutation', {hasnext: 'false'}));
    const modele = modeles.get(opcode);
    const champ = (nom, v) => {
        const f = noeud('field', {name: nom}, String(v));
        const genre = {VARIABLE: '', LIST: 'list', BROADCAST_OPTION: 'broadcast_msg'}[nom];
        if (genre !== undefined) {
            f.setAttribute('id', variables(v, genre));
            f.setAttribute('variabletype', genre);
        }
        return f;
    };
    for (const [nom, v] of Object.entries(valeurs)) {
        if (estPile(v)) {
            if (v.length) xml.append(noeud('statement', {name: nom}, pileEnXML(v, variables, marque)));
            continue;
        }
        const appris = modele && enfant(modele, 'value', nom), ombre = appris && enfant2(appris, 'shadow'), connue = (OMBRES[opcode] || {})[nom];
        if (!ombre && !connue && !estBloc(v)) {
            xml.append(champ(nom, v));
            continue;
        }
        const entree = noeud('value', {name: nom});
        if (ombre || connue) {
            const type = ombre ? ombre.getAttribute('type') : connue[0], s = noeud('shadow', {type});
            const f = ombre && enfant2(ombre, 'field'), nomDuChamp = f ? f.getAttribute('name') : connue ? connue[1] : nomDeChamp(type);
            if (estBloc(v)) { if (f || connue) s.append(noeud('field', {name: nomDuChamp}, f ? f.textContent : '1')); } else s.append(champ(nomDuChamp, v));
            entree.append(s);
        }
        if (estBloc(v)) entree.append(enXML(v, variables, marque));
        xml.append(entree);
    }
    return xml;
};
const enfant2 = (n, balise) => [...n.children].find(e => e.localName === balise);
const pileEnXML = (blocs, variables, marque) => {
    const xml = blocs.map(b => enXML(b, variables, marque));
    for (let i = xml.length - 1; i > 0; i--) xml[i - 1].append(noeud('next', {}, xml[i]));
    return xml[0];
};
// Un menu sans valeur dans la palette : on demande au bloc le nom de son champ.
const nomsDeChamps = new Map();
const nomDeChamp = type => {
    if (!nomsDeChamps.has(type)) {
        const e = atelier(), b = sansEvenements(() => e.newBlock(type));
        nomsDeChamps.set(type, b.inputList.flatMap(i => i.fieldRow).map(f => f.name).find(Boolean));
        sansEvenements(() => b.dispose());
    }
    return nomsDeChamps.get(type);
};
const sansEvenements = f => {
    SB().Events.disable();
    try { return f(); } finally { SB().Events.enable(); }
};

// ------------------------------------------------------------------- images
// Un petit espace de travail caché dessine les vrais blocs, dans la langue et
// les couleurs de l'éditeur. On en garde une copie.
let espace = null;
const atelier = () => {
    if (espace) return espace;
    const cache = document.createElement('div');
    cache.setAttribute('aria-hidden', 'true');
    cache.style.cssText = 'position:fixed;left:-9000px;top:0;width:1200px;height:1200px;visibility:hidden;pointer-events:none';
    document.body.append(cache);
    const principal = SB().getMainWorkspace();
    espace = SB().inject(cache, {readOnly: true, media: principal.options.pathToMedia, zoom: {startScale: 1}, scrollbars: false});
    SB().mainWorkspace = principal;
    return espace;
};

export const dessiner = (script, neufs = new Set(), largeur = 290) => {
    apprendre();
    const e = atelier(), numeros = new Map();
    const marque = b => { numeros.set(b, `tuto${numeros.size}`); return numeros.get(b); };
    return sansEvenements(() => {
        e.clear();
        const variables = (nom, genre) => (e.getVariable(nom, genre) || e.createVariable(nom, genre)).getId();
        const bloc = SB().Xml.domToBlock(pileEnXML(script, variables, marque), e);
        const {width: l, height: h} = bloc.getHeightWidth(), racine = bloc.getSvgRoot(), copie = racine.cloneNode(true);
        for (const b of neufs) {
            const g = copie.getAttribute('data-id') === numeros.get(b) ? copie : copie.querySelector(`[data-id="${numeros.get(b)}"]`);
            const contour = g && [...g.children].find(c => c.localName === 'path');
            if (contour) contour.classList.add('neuf');
        }
        e.clear();
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), bord = 4, haut = script[0][0].startsWith('event') || /start_as_clone|definition/.test(script[0][0]) ? 22 : 4;
        copie.setAttribute('transform', `translate(${bord},${haut})`);
        const echelle = Math.min(0.8, Math.max(largeur < 260 ? 0.45 : 0.55, largeur / (l + 2 * bord)));
        svg.setAttribute('viewBox', `0 0 ${l + 2 * bord} ${h + haut + bord + 6}`);
        svg.setAttribute('width', (l + 2 * bord) * echelle);
        svg.setAttribute('height', (h + haut + bord + 6) * echelle);
        svg.setAttribute('class', 'blocklySvg tuto-blocs');
        svg.append(copie);
        return svg;
    });
};

// ------------------------------------------------------------ lire le projet
export const lire = vm => {
    const trouver = nom => vm.runtime.targets.find(t => t.isOriginal && t.getName() === nom);
    const variables = genre => vm.runtime.targets.filter(t => t.isOriginal).flatMap(t => Object.values(t.variables)).filter(v => v.type === genre);
    return {
        cible: trouver,
        sprite: nom => {
            const t = trouver(nom);
            if (!t) return {};
            const bulle = t.getCustomState('Scratch.looks');
            return {x: t.x, y: t.y, direction: t.direction, visible: t.visible, costume: t.currentCostume, taille: t.size, couleur: t.effects.color, bulle: bulle ? bulle.text : ''};
        },
        clones: nom => vm.runtime.targets.filter(t => !t.isOriginal && t.getName() === nom).length,
        lesClones: nom => vm.runtime.targets.filter(t => !t.isOriginal && t.getName() === nom).map(t => ({id: t.id, x: t.x, y: t.y})),
        // Des scripts roulent-ils encore ?
        roule: vm.runtime.threads.some(t => !t.isMonitor && !t.updateMonitor),
        // Les valeurs écrites dans chaque bloc de ce genre : [{sprite, X: '1', …}]
        ecrits: opcode => vm.runtime.targets.filter(t => t.isOriginal).flatMap(t => {
            const L = lecteur(t.blocks._blocks);
            return L.tous().filter(b => b.opcode === opcode).map(b => {
                const v = {sprite: t.getName()};
                for (const nom of [...Object.keys(b.fields), ...Object.keys(b.inputs)]) v[nom] = L.valeur(b, nom);
                return v;
            });
        }),
        variable: nom => (variables('').find(v => v.name === nom) || {}).value,
        existe: nom => variables('').some(v => v.name.trim().toLowerCase() === nom),
        liste: nom => (variables('list').find(v => v.name === nom) || {value: []}).value,
        souris: vm.runtime.ioDevices.mouse.getIsDown()
    };
};

// ------------------------------------------------------------ agir pour aider
const onglet = n => window.ReduxStore.dispatch({type: 'scratch-gui/navigation/ACTIVATE_TAB', activeTabIndex: n});
export const choisir = async (vm, nom) => {
    const cible = lire(vm).cible(nom);
    if (!cible) return null;
    onglet(0);
    if (vm.editingTarget !== cible) vm.setEditingTarget(cible.id);
    await pause(60);
    return cible;
};

export const montrerCategorie = async (vm, id, opcode) => {
    if (vm.editingTarget.isStage) {
        const premier = vm.runtime.targets.find(t => !t.isStage && t.isOriginal);
        if (premier && id === 'motion') vm.setEditingTarget(premier.id);
    }
    onglet(0);
    await pause(60);
    const e = SB().getMainWorkspace(), {toolbox_: palette} = e;
    if (!palette) return;
    palette.setSelectedCategoryById(id);
    await pause(350);
    const bloc = opcode && e.getFlyout().getWorkspace().getTopBlocks(false).find(b => b.type === opcode);
    if (!bloc) return;
    e.getFlyout().scrollTo(Math.max(0, bloc.getRelativeToSurfaceXY().y - 60));
    const racine = bloc.getSvgRoot();
    racine.classList.add('tuto-ici');
    setTimeout(() => racine.classList.remove('tuto-ici'), 4000);
};

const creerVariable = (nom, genre = '', locale = false) => {
    const e = SB().getMainWorkspace();
    return e.getVariable(nom, genre) || e.createVariable(nom, genre, null, locale, false);
};

export const scriptsFournis = vm => new Set(vm.runtime.targets.flatMap(t => Object.values(t.blocks._blocks)).filter(b => b.topLevel).map(b => b.id));

// Pose un script complet. Les essais faits seulement de blocs de la leçon sont
// remplacés; le reste est décroché et laissé à côté. Ctrl+Z annule tout.
export const poser = async (vm, sprite, scripts, avant, code, fournis = new Set(), refaire = false) => {
    apprendre();
    const cible = await choisir(vm, sprite), e = SB().getMainWorkspace();
    if (!cible) return;
    const variables = (nom, genre) => creerVariable(nom, genre).getId();
    SB().Events.setGroup(true);
    try {
        for (const [id, script] of Object.entries(scripts)) {
            if (!refaire && !ecartScript(cible.blocks._blocks, script, code)) continue;
            // Les autres scripts terminés de la leçon ne sont pas des essais.
            const autres = Object.entries(avant).filter(([i]) => i !== id).map(([, s]) => s);
            const appris = opcodesDe([script, avant[id] || []]);
            let place = null;
            for (const tete of e.getTopBlocks(true)) {
                if (fournis.has(tete.id)) continue;
                const siens = tete.getDescendants(false).filter(b => !b.isShadow());
                if (tete.type !== script[0][0] && !(avant[id] && tete.type === avant[id][0][0])) continue;
                const seuls = Object.fromEntries([...siens, ...tete.getDescendants(false)].map(b => [b.id, cible.blocks._blocks[b.id]]).filter(([, b]) => b));
                if (!seuls[tete.id]) continue;
                seuls[tete.id] = {...seuls[tete.id], topLevel: true};
                if (autres.some(s => !ecartScript(seuls, s))) continue;
                const champsTete = Object.entries(script[0][1]).every(([nom, v]) => nom === 'NOM' ||
                    seuls[tete.id].fields[nom] === undefined || seuls[tete.id].fields[nom].value === v);
                const ancien = avant[id] && !ecartScript(seuls, avant[id]);
                if (!champsTete && !ancien) continue;
                // Un script de la personne, sans rapport avec la leçon.
                if (siens.length > 1 && !siens.slice(1).some(b => appris.has(b.type))) continue;
                place = place || tete.getRelativeToSurfaceXY();
                if (siens.every(b => appris.has(b.type))) {
                    tete.dispose(false);
                } else {
                    const suite = tete.getNextBlock();
                    if (suite) {
                        suite.unplug();
                        suite.moveBy(420, 0);
                    }
                    tete.dispose(true);
                }
            }
            const bloc = SB().Xml.domToBlock(pileEnXML(script, variables), e);
            if (!place) {
                const bas = e.getTopBlocks(false).filter(b => b !== bloc).map(b => b.getRelativeToSurfaceXY().y + b.getHeightWidth().height);
                place = {x: 40, y: bas.length ? Math.max(...bas) + 50 : 40};
            }
            const ici = bloc.getRelativeToSurfaceXY();
            bloc.moveBy(place.x - ici.x, place.y - ici.y);
            e.centerOnBlock && e.centerOnBlock(bloc.id);
        }
    } finally {
        SB().Events.setGroup(false);
    }
    e.refreshToolboxSelection_ && e.refreshToolboxSelection_();
    await pause(80);
};

export const creerPour = async (vm, nom, locale = false) => {
    creerVariable(nom, '', locale);
    await pause(60);
    vm.refreshWorkspace();
};
