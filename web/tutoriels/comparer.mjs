// Compare les blocs demandés par une leçon à ceux que la personne a posés.
// Indulgent : d'autres blocs peuvent s'intercaler, et les nombres peuvent
// changer tant que leur signe reste le même. Rien ici ne dépend de la page.

export const estBloc = v => Array.isArray(v) && typeof v[0] === 'string';
export const estPile = v => Array.isArray(v) && !estBloc(v);
const simple = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const estNombre = v => String(v).trim() !== '' && isFinite(v);

const PLACES = new Set(['motion_gotoxy', 'motion_setx', 'motion_sety', 'motion_pointindirection', 'marquis_3dPosition', 'marquis_3dCamera', 'marquis_3dSoleil']);
const COULEUR = /^#[0-9a-f]{6}$/i;
const TEXTES_LIBRES = new Set(['looks_say', 'looks_sayforsecs', 'looks_think', 'looks_thinkforsecs', 'sensing_askandwait', 'operator_join']);
const RETOURNABLES = new Set(['operator_add', 'operator_multiply', 'operator_equals', 'operator_and', 'operator_or']);
const MIROIR = {operator_lt: 'operator_gt', operator_gt: 'operator_lt'};

// Lit les blocs d'un sprite dans la mémoire de l'éditeur.
export const lecteur = blocs => {
    const suite = id => {
        const liste = [];
        for (let b = blocs[id]; b; b = blocs[b.next]) liste.push(b);
        return liste;
    };
    const nomPerso = b => {
        if (b.opcode === 'procedures_call') return b.mutation.proccode;
        const p = b.inputs.custom_block && blocs[b.inputs.custom_block.block];
        return p ? p.mutation.proccode : '';
    };
    // Un bloc, un texte, ou null quand le trou est vide.
    const valeur = (b, nom) => {
        if (nom === 'NOM' && b.opcode.startsWith('procedures')) return nomPerso(b);
        if (b.fields[nom]) return b.fields[nom].value;
        const dedans = b.inputs[nom] && blocs[b.inputs[nom].block];
        if (!dedans) return null;
        const champs = Object.values(dedans.fields);
        return dedans.shadow && champs.length ? champs[0].value : dedans;
    };
    return {
        tetes: () => Object.values(blocs).filter(b => b.topLevel && !b.shadow),
        tous: () => Object.values(blocs).filter(b => !b.shadow),
        suite, valeur,
        dedans: (b, nom) => (b.inputs[nom] && b.inputs[nom].block ? suite(b.inputs[nom].block) : [])
    };
};

const memeTexte = (opcode, nom, voulu, pose) => {
    if (TEXTES_LIBRES.has(opcode) && !estNombre(voulu)) return simple(pose) !== '';
    if (nom === 'CODE') return simple(pose).replace(/\s/g, '') === simple(voulu).replace(/\s/g, '');
    if (typeof voulu === 'number') {
        if (!estNombre(pose)) return false;
        return PLACES.has(opcode) && opcode !== 'motion_pointindirection' && nom !== 'I' || Math.sign(voulu) === Math.sign(pose);
    }
    if (COULEUR.test(voulu) && COULEUR.test(pose)) return true; // chacun ses goûts
    return simple(voulu) === simple(pose);
};

// Rend null si le bloc posé convient, sinon {attendu, cause}. attendu est le
// bloc demandé le plus précis qui manque.
const ecartBloc = (L, voulu, pose, code) => {
    const [opcode, valeurs] = voulu;
    if (pose.opcode !== opcode) {
        if (MIROIR[opcode] === pose.opcode) {
            return ecartBloc(L, [pose.opcode, {OPERAND1: valeurs.OPERAND2, OPERAND2: valeurs.OPERAND1}], pose, code) && {attendu: voulu, cause: 'valeur'};
        }
        return {attendu: voulu, cause: 'absent'};
    }
    const droit = ecartValeurs(L, opcode, valeurs, pose, code);
    if (droit && RETOURNABLES.has(opcode)) {
        const [un, deux] = Object.keys(valeurs);
        if (!ecartValeurs(L, opcode, {[un]: valeurs[deux], [deux]: valeurs[un]}, pose, code)) return null;
    }
    return droit && (droit.attendu ? droit : {...droit, attendu: voulu});
};

const ecartValeurs = (L, opcode, valeurs, pose, code) => {
    for (const [nom, v] of Object.entries(valeurs)) {
        if (estPile(v)) {
            const e = ecartSuite(L, v, L.dedans(pose, nom), code);
            if (e) return {...e, dans: e.dans || opcode};
            continue;
        }
        const p = L.valeur(pose, nom);
        if (estBloc(v)) {
            if (!p || typeof p !== 'object') return {attendu: v, cause: 'absent', dans: opcode};
            const e = ecartBloc(L, v, p, code);
            if (e) return {...e, dans: e.dans || opcode};
        } else if (p && typeof p === 'object') {
            // Un bloc rond à la place d'un nombre : c'est une bonne idée.
            continue;
        } else if (p === null || !(nom === 'CODE' && code ? code.test(p) : memeTexte(opcode, nom, v, p))) {
            return {cause: 'valeur', nom, voulu: v, pose: p};
        }
    }
    return null;
};

const ecartSuite = (L, voulus, poses, code) => {
    let i = 0;
    for (const v of voulus) {
        let premier = null, j = i;
        for (; j < poses.length; j++) {
            const e = ecartBloc(L, v, poses[j], code);
            if (!e) break;
            // Le même bloc, presque bon, en dit plus qu'un bloc absent.
            if (poses[j].opcode === v[0] && !premier) premier = e;
        }
        if (j === poses.length) return premier || {attendu: v, cause: 'absent'};
        i = j + 1;
    }
    return null;
};

// Le script posé qui ressemble le plus au script voulu.
// `autres` : les autres scripts de la leçon, dont les têtes ne sont pas des erreurs.
export const ecartScript = (blocs, script, code, autres = []) => {
    const L = lecteur(blocs), [tete, ...reste] = script;
    let meilleur = null, bienFaits = -1;
    for (const t of L.tetes()) {
        const e = ecartBloc(L, tete, t, code);
        if (e) {
            if (t.opcode === tete[0] && !meilleur && !autres.some(s => !ecartBloc(L, s[0], t))) meilleur = e;
            continue;
        }
        const poses = L.suite(t.id).slice(1), ecart = ecartSuite(L, reste, poses, code);
        if (!ecart) return null;
        // Combien de blocs demandés y sont déjà, dans l'ordre ?
        let n = 0;
        while (n < reste.length && !ecartSuite(L, reste.slice(0, n + 1), poses, code)) n++;
        const note = n + Math.min(poses.length, 20) / 100;
        if (note > bienFaits) { bienFaits = note; meilleur = ecart; }
    }
    const e = meilleur || {attendu: tete, cause: 'absent'};
    // Le bloc existe, mais ailleurs : c'est sa place qui compte.
    if (e.cause === 'absent' && L.tous().some(b => b.opcode === e.attendu[0] && !ecartBloc(L, e.attendu, b, code) &&
        occurrences(script, e.attendu[0]) <= L.tous().filter(o => o.opcode === e.attendu[0]).length)) e.cause = 'place';
    return e;
};

const occurrences = (v, opcode) => (estBloc(v) ? (v[0] === opcode ? 1 : 0) + Object.values(v[1]).reduce((n, w) => n + occurrences(w, opcode), 0) :
    Array.isArray(v) ? v.reduce((n, w) => n + occurrences(w, opcode), 0) : 0);

// ---------------------------------------------------------------- nouveautés
const pareil = (a, z) => JSON.stringify(a) === JSON.stringify(z);
const coeur = v => JSON.stringify(v, (k, w) => (k === 'SUBSTACK' || k === 'SUBSTACK2' ? undefined : w));

// Les blocs de `apres` qui ne sont pas dans `avant` : ceux à poser maintenant.
export const nouveaux = (avant, apres) => {
    const ensemble = new Set();
    const tout = v => {
        if (estBloc(v)) { ensemble.add(v); Object.values(v[1]).forEach(tout); } else if (Array.isArray(v)) v.forEach(tout);
    };
    const suite = (a, z) => {
        let i = 0;
        for (const bloc of z) {
            let j = a.findIndex((v, n) => n >= i && coeur(v) === coeur(bloc));
            if (j < 0) j = a.findIndex((v, n) => n >= i && v[0] === bloc[0] && !z.some(w => w !== bloc && coeur(w) === coeur(v)));
            if (j < 0) { tout(bloc); continue; }
            i = j + 1;
            un(a[j], bloc);
        }
    };
    const un = (a, z) => {
        if (pareil(a, z)) return;
        for (const [nom, v] of Object.entries(z[1])) {
            const w = a[1][nom];
            if (estPile(v)) suite(w || [], v);
            else if (estBloc(v)) { if (estBloc(w) && w[0] === v[0]) un(w, v); else tout(v); } else if (!pareil(v, w)) ensemble.add(z);
        }
    };
    suite(avant || [], apres);
    return ensemble;
};

// Tous les blocs d'un script posé viennent-ils de la leçon ? Alors on peut le
// remplacer sans rien perdre.
export const opcodesDe = (v, s = new Set()) => {
    if (estBloc(v)) { s.add(v[0]); Object.values(v[1]).forEach(w => opcodesDe(w, s)); } else if (Array.isArray(v)) v.forEach(w => opcodesDe(w, s));
    return s;
};
