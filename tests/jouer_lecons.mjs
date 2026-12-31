// Un joueur automatique pour tests/test_tutoriels.mjs. Il joue vraiment à chaque
// étape : au clavier et à la souris dans l'éditeur, ou dans la fenêtre du jeu.

// ----------------------------------------------- en 2D, dans la page de l'éditeur
// Appelé toutes les 30 ms avec v (la machine), n (le numéro de l'étape), t (le
// tour) et s, une mémoire. Ces fonctions sont envoyées à la page en texte.
export const EN_2D = {
    chat: ({touche, t}) => { ['ArrowRight', 'ArrowLeft', 'ArrowUp'].forEach((c, i) => touche(c, Math.floor(t / 20) % 3 === i && t % 4 < 2)); },
    pommes: ({souris, sprite, t, n}) => souris(n < 2 ? Math.sin(t / 10) * 150 : sprite('Pomme').x, 0),
    fantome: ({cliquer, sprite, t}) => { if (sprite('Fantôme').visible && t % 10 === 0) cliquer('Fantôme'); },
    danse: ({touche, cliquer, t, n}) => { if (n < 3) touche(' ', t % 200 === 5); else if (t % 250 === 5) cliquer('Bouton'); },
    crayon: ({souris, touche, t, n}) => {
        souris(100 * Math.cos(t / 10), 100 * Math.sin(t / 10), n < 3);
        touche('c', n === 8 && t % 300 === 5);
        touche('t', n > 8 && t % 100 === 5);
    },
    dino: ({touche, sprite, variable, t, n, relancer}) => {
        if (n > 1) relancer();
        const loin = sprite('Cactus').x + 150, v = n > 7 ? Math.abs(variable('vitesse')) || 8 : 8;
        touche(' ', n < 2 ? t % 30 === 5 : loin > 0 && loin < v * 11);
    },
    gravite: ({touche, t}) => { touche('ArrowUp', t % 100 > 40); touche('ArrowRight', t % 80 < 30); touche('ArrowLeft', t % 80 > 50); },
    espace: ({touche, sprite, clones, t, variable, mettre}) => {
        const but = clones('Astéroïde').filter(c => c.y > -60).sort((a, z) => a.y - z.y)[0], d = but ? but.x - sprite('Vaisseau').x : 0;
        touche(' ', t % 12 < 3);
        touche('ArrowRight', d > 8);
        touche('ArrowLeft', d < -8);
        if (variable('vies') < 3 && variable('vies') > 0) mettre('vies', 3);
    },
    niveau: ({touche, t, n}) => { touche('ArrowRight', true); touche('ArrowUp', n < 7 || t % 90 < 35); touche('k', n > 7 && t % 120 > 60); },
    dragon: ({souris, sprite, variable, mettre}) => { souris(sprite('Dragon').x, -120); if (variable('vies') < 4) mettre('vies', 5); },
    quiz: ({element, repondre, variable, relancer, question, s}) => {
        relancer(() => { s.partie = (s.partie || 0) + 1; });
        if (question()) repondre((s.partie || 0) % 2 && Number(variable('numéro')) === 1 ? 'zzz' : element('réponses', variable('numéro')));
    },
    course: ({touche, sprite, s, n}) => {
        const piste = [[110, -140], [185, -70], [185, 60], [110, 138], [-110, 138], [-185, 70], [-185, -70], [-110, -140], [-20, -141]], gazon = [[110, -140], [185, -70], [150, 0], [0, 0], [-60, 60], [60, -60], [0, 0]];
        const {x, y, direction} = sprite('Voiture rouge'), route = n > 7 ? gazon : piste;
        if (!s.i || s.n !== n) Object.assign(s, {i: 0, n});
        if (Math.hypot(route[s.i][0] - x, route[s.i][1] - y) < 25) s.i = (s.i + 1) % route.length;
        const [bx, by] = route[s.i], d = ((Math.atan2(bx - x, by - y) * 180 / Math.PI - direction) % 360 + 540) % 360 - 180;
        touche('ArrowRight', d > 6);
        touche('ArrowLeft', d < -6);
        touche('ArrowUp', Math.abs(d) < 60);
    }
};

export const conduireEn2D = ([source, n]) => {
    const {vm} = window, r = vm.runtime, faire = (0, eval)(`(${source})`), s = {}, enfoncees = {};
    const cible = nom => r.targets.find(c => c.isOriginal && c.getName() === nom);
    const trouver = (nom, genre) => r.targets.flatMap(c => Object.values(c.variables)).find(v => v.name === nom && v.type === genre) || {};
    let pose = false, t = 0;
    const attend = () => { pose = true; };
    r.on('QUESTION', attend);
    const outils = {
        n, s,
        touche: (key, isDown) => { if (Boolean(enfoncees[key]) !== isDown) { enfoncees[key] = isDown; vm.postIOData('keyboard', {key, isDown}); } },
        souris: (x, y, isDown = false) => vm.postIOData('mouse', {x: x + 240, y: 180 - y, canvasWidth: 480, canvasHeight: 360, isDown}),
        cliquer: nom => r.startHats('event_whenthisspriteclicked', null, cible(nom)),
        sprite: nom => cible(nom), clones: nom => r.targets.filter(c => !c.isOriginal && c.getName() === nom),
        variable: nom => trouver(nom, '').value, mettre: (nom, v) => { trouver(nom, '').value = v; },
        element: (nom, i) => trouver(nom, 'list').value[i - 1],
        question: () => pose, repondre: v => { pose = false; r.emit('ANSWER', String(v)); },
        relancer: avant => { if (!r.threads.some(f => !f.isMonitor && !f.updateMonitor)) { if (avant) avant(); vm.greenFlag(); } }
    };
    const horloge = setInterval(() => faire({...outils, t: t++}), 30);
    window.lacher = () => {
        clearInterval(horloge);
        r.off('QUESTION', attend);
        for (const key of Object.keys(enfoncees)) outils.touche(key, false);
        outils.souris(0, 0);
        vm.stopAll();
    };
};

// ------------------------------------------- en pygame, dans la fenêtre du jeu
// Une étape est une liste de boutons de « Comprendre » à ouvrir, puis une
// fonction appelée en boucle avec les touches et le dernier témoin du jeu.
const montrer = (...boutons) => async ({cadre, fait}) => {
    if (fait.montre) return;
    fait.montre = true;
    for (const b of ['Comprendre', ...boutons]) await cadre.locator('#comprendre button', {hasText: b}).first().click();
};
const taper = touche => async ({page}) => { await page.keyboard.press(touche); await page.waitForTimeout(300); };
// Un tir toutes les 5 secondes : le suivant reprend le boulet.
const tirer = async c => { if (Date.now() - (c.fait.tir || 0) > 5000) { c.fait.tir = Date.now(); await taper(' ')(c); } };
const suite = (...faire) => async c => { for (const f of faire) await f(c); };
const tenir = async (c, voulues) => {
    c.fait.tenues = c.fait.tenues || new Set();
    for (const t of c.fait.tenues) if (!voulues.includes(t)) { await c.page.keyboard.up(t); c.fait.tenues.delete(t); }
    for (const t of voulues) if (!c.fait.tenues.has(t)) { await c.page.keyboard.down(t); c.fait.tenues.add(t); }
};
const ramasser = async c => {
    const {jeu, fait} = c, moi = jeu && jeu.objets.find(o => o.nom === 'Joueur');
    if (!moi) return;
    const [x, y, z] = moi.position, pieces = jeu.objets.filter(o => o.nom === 'Pièce' && o.clone).map(o => o.position);
    if (!pieces.length) return tenir(c, []);
    const but = pieces.sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z))[0];
    // L'avant est du côté des z négatifs; un angle positif tourne vers la gauche.
    const angle = Math.atan2(2 * 0 + -(but[0] - x), -(but[2] - z)) * 180 / Math.PI, cap = fait.cap = capDe(moi.rotation);
    const d = ((angle - cap) % 360 + 540) % 360 - 180, immobile = fait.ou && Math.hypot(fait.ou[0] - x, fait.ou[1] - z) < 0.05;
    fait.ou = [x, z];
    await tenir(c, [...(d > 8 ? ['ArrowLeft'] : d < -8 ? ['ArrowRight'] : []), ...(Math.abs(d) < 40 ? ['ArrowUp'] : []), ...(immobile || y > 1.2 ? ['l'] : [])]);
};
// La rotation x, y, z en degrés, ramenée à un seul angle autour de y.
const capDe = ([rx, ry]) => (Math.abs(rx) > 90 ? 180 - ry : ry);
const courir = async c => {
    c.fait.tour = (c.fait.tour || 0) + 1;
    await tenir(c, c.fait.tour % 30 < 12 ? ['ArrowUp'] : ['ArrowUp', 'k']);
};

export const EN_PYGAME = {
    course: {6: taper('ArrowUp'), autre: c => tenir(c, ['ArrowUp'])},
    '3d-espace': {4: montrer('Axes')},
    '3d-lumiere': {7: suite(montrer('Inspecteur'), async ({cadre}) => {
        await cadre.locator('#inspecteur select').first().selectOption({label: 'Boule'});
        await cadre.locator('#inspecteur label', {hasText: 'rugosité'}).locator('input').fill('0.9');
    })},
    '3d-hierarchie': {7: montrer('Caméra libre')},
    '3d-animation': {6: suite(taper(' '), montrer('Ralenti'))},
    '3d-physique': {2: montrer('Collisionneurs', 'Vecteurs'), 6: tirer, 8: tirer},
    '3d-personnage': {4: suite(c => tenir(c, ['ArrowUp']), taper('l')), 8: ramasser, 9: ramasser},
    '3d-modele': {3: montrer('Caméra libre'), 6: c => tenir(c, ['ArrowUp']), 8: courir},
    '3d-particules': {5: taper(' ')}
};
