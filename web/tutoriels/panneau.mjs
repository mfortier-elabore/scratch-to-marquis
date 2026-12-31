// Les tutoriels de l'éditeur : choisir une leçon, la suivre à côté des blocs.
// L'éditeur appelle ouvrir(outils). Les leçons sont des données (lecons/).
import {parcours} from './parcours.mjs';
import {ecartScript, nouveaux} from './comparer.mjs';
import {categorie, categorieDe, choisir, creerPour, dessiner, lire, montrerCategorie, poser, scriptsFournis} from './editeur.mjs';

const ici = chemin => new URL(chemin, import.meta.url).href;
const el = (nom, props = {}, ...enfants) => {
    const {classe, ...reste} = props, e = Object.assign(document.createElement(nom), reste);
    if (classe) e.className = classe;
    e.append(...enfants.filter(v => v !== null && v !== undefined && v !== false));
    return e;
};
// *mot* devient important.
const riche = texte => texte.split('*').map((t, i) => (i % 2 ? el('strong', {}, t) : t));
const sansEtoiles = t => t.replace(/\*/g, '');

const CLE = 'marquis-tutoriels';
const progres = () => {
    const vide = {finies: [], encours: {}, vues: [], defis: [], reussies: {}};
    try { return {...vide, ...JSON.parse(localStorage.getItem(CLE))}; } catch (e) { return vide; }
};
const garder = faire => {
    const p = progres();
    faire(p);
    try { localStorage.setItem(CLE, JSON.stringify(p)); } catch (e) { /* navigation privée */ }
};

const toutes = parcours.flatMap(p => p.lecons.map(l => ({...l, parcours: p})));
let outils = null, style = null, lecon = null, choix = null;

const bouton = (texte, faire, classe = '') => {
    const b = el('button', {type: 'button', classe}, texte);
    b.addEventListener('click', e => {
        // Sans ça, la barre d'espace du jeu appuierait encore sur ce bouton.
        if (e.detail) b.blur();
        faire(b);
    });
    return b;
};

// ------------------------------------------------------------------ le choix
export const ouvrir = async (o, demande) => {
    outils = o;
    if (!style) {
        style = el('link', {rel: 'stylesheet', href: ici('panneau.css')});
        document.head.append(style);
        await new Promise(oui => { style.onload = style.onerror = oui; });
    }
    const voulue = toutes.find(l => l.id === demande);
    if (voulue) return commencer(voulue);
    if (lecon && lecon.reduite) return lecon.agrandir();
    montrerChoix();
};

const montrerChoix = () => {
    if (choix) return;
    const p = progres();
    choix = el('dialog', {classe: 'tuto tuto-choix'});
    choix.setAttribute('aria-label', 'Tutoriels');
    choix.append(el('header', {}, el('h2', {}, 'Tutoriels'), bouton('Fermer', () => choix.close())));
    for (const par of parcours) {
        const grille = el('div', {classe: 'tuto-lecons'});
        for (const l of par.lecons) {
            const finie = p.finies.includes(l.id), etape = p.encours[l.id];
            const dit = finie ? p.defis.includes(l.id) ? '★ Terminé, défi réussi' : '✓ Terminé' : p.vues.includes(l.id) ? 'Vue, pas encore réussie' : `Environ ${l.minutes} minutes`;
            const carte = bouton('', () => { choix.close(); commencer(toutes.find(t => t.id === l.id)); }, 'tuto-carte');
            carte.append(el('img', {src: ici(`images/${l.id}.svg`), alt: ''}), el('span', {classe: 'nom'}, l.titre), el('span', {classe: 'texte'}, l.texte),
                el('span', {classe: `etat${finie && !etape ? ' fait' : ''}`}, etape ? `Rendu à l'étape ${etape + 1}` : dit));
            grille.append(carte);
        }
        choix.append(el('section', {}, el('h3', {}, par.titre), el('p', {}, par.pour), grille));
    }
    choix.addEventListener('keydown', e => e.stopPropagation());
    choix.addEventListener('close', () => { choix.remove(); choix = null; });
    document.body.append(choix);
    choix.showModal();
};

const demander = (titre, texte, ...choix_) => new Promise(oui => {
    const d = el('dialog', {classe: 'tuto tuto-choix'});
    d.style.cssText = 'width:min(92vw, 460px);padding:24px';
    d.append(el('h2', {}, titre), el('p', {style: 'margin:10px 0 20px'}, texte),
        el('div', {classe: 'tuto-aides', style: 'justify-content:flex-end'}, ...choix_.map(([t, v], i) => bouton(t, () => { d.returnValue = v; d.close(); }, i === choix_.length - 1 ? 'plein' : ''))));
    d.addEventListener('keydown', e => e.stopPropagation());
    d.addEventListener('close', () => { d.remove(); oui(d.returnValue); });
    document.body.append(d);
    d.showModal();
});

// ---------------------------------------------------------------- une leçon
const commencer = async infos => {
    const {vm} = outils;
    let debut = 0;
    if (lecon && lecon.infos.id === infos.id && !lecon.perdue) return lecon.agrandir();
    const rendu = progres().encours[infos.id];
    if (rendu) {
        const r = await demander(infos.titre, `Tu étais à l'étape ${rendu + 1}. Pour continuer, les blocs des étapes d'avant sont replacés comme sur les images.`,
            ['Recommencer', 'debut'], ['Continuer', 'suite']);
        if (!r) return;
        if (r === 'suite') debut = rendu;
    }
    if (!outils.peutCharger()) return;
    if (lecon) lecon.fermer();
    let module, octets;
    try {
        [module, octets] = await Promise.all([import(ici(`lecons/${infos.id}.mjs`)),
            fetch(ici(`departs/${infos.id}.sb3`)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })]);
    } catch (e) {
        // eslint-disable-next-line no-alert
        alert('Cette leçon n\'a pas pu charger. Vérifie Internet, puis réessaie.');
        return;
    }
    await outils.charger(octets, infos.titre);
    // Un projet sans bloc Stylo n'ouvre pas l'extension tout seul.
    for (const x of module.default.extensions || []) if (!vm.extensionManager.isExtensionLoaded(x)) await vm.extensionManager.loadExtensionURL(x);
    lecon = new Lecon(infos, module.default);
    await lecon.preparer(debut);
    return lecon;
};

// Le texte écrit dans le premier bloc Python ou shader d'un script.
const codeDe = script => {
    const code = JSON.stringify(script).match(/"CODE":("(?:[^"\\]|\\.)*")/);
    return code && JSON.parse(code[1]);
};

class Lecon {
    constructor (infos, contenu) {
        this.infos = infos;
        this.etapes = contenu.etapes;
        this.defis = contenu.defis || [];
        this.n = 0;
        this.reussies = new Set();
        this.reponses = {}; // les prédictions
        this.indices = {}; // combien sont ouverts, par étape
        this.fournis = scriptsFournis(outils.vm); // déjà dans le départ : on n'y touche pas
        const {vm} = outils;
        this.panneau = el('section', {classe: `tuto tuto-panneau tuto-${infos.parcours.id}`});
        this.panneau.setAttribute('aria-label', `Leçon : ${infos.titre}`);
        this.languette = bouton('Leçon', () => this.agrandir(), 'plein');
        this.poignee = el('div', {classe: 'tuto'}, this.languette);
        this.languette.classList.add('tuto-ouvrir');
        this.poignee.hidden = true;
        document.body.append(this.panneau, this.poignee);
        this.ecoutes = [
            [vm.runtime, 'PROJECT_START', () => { this.drapeau = true; this.memoire = {}; }],
            [vm.runtime, 'PROJECT_LOADED', () => { this.perdue = true; this.fermer(); }]
        ];
        for (const [o, nom, f] of this.ecoutes) o.on(nom, f);
        this.surPygame = () => {
            Object.assign(this, {pygame: true, partie: null, arret: '', memoire: {}, manque: this.etapeIncomplete()});
        };
        this.surTaille = () => this.placer();
        // En 2D, le but est regardé à chaque image du jeu : un saut passe vite.
        this.surImage = () => {
            const e = this.etapes[this.n];
            if (e && e.jouer && !e.jouer.pygame) this.verifier();
        };
        vm.runtime.on('AFTER_EXECUTE', this.surImage);
        // En pygame, la page du jeu raconte la partie (web/jeu.html, « observer »).
        this.surMessage = ({source, data}) => {
            if (!data || !data.quoi || source === window || source !== this.cadreDuJeu()) return;
            if (data.quoi === 'charge') source.postMessage({quoi: 'observer'}, '*');
            if (data.quoi === 'temoin') this.partie = {image: this.partie && this.partie.image, ...data.valeur};
            if (data.quoi === 'erreur') this.arret = String(data.valeur);
            if (data.quoi === 'temoin' || data.quoi === 'erreur') this.verifier();
        };
        addEventListener('message', this.surMessage);
        addEventListener('marquis-jouer', this.surPygame);
        addEventListener('resize', this.surTaille);
        this.scene = window.ReduxStore.getState().scratchGui.stageSize.stageSize;
        this.placer();
        this.horloge = setInterval(() => {
            const e = this.etapes[this.n];
            this.accompagner();
            if (!e || !e.jouer || e.jouer.pygame) this.verifier();
        }, 250);
    }

    // --- le jeu en pygame et l'éditeur de code s'ouvrent par-dessus tout. Le
    // panneau entre alors dans leur fenêtre, pour rester à côté et utilisable.
    fenetre () { return [...document.querySelectorAll('dialog[open]')].find(d => !d.classList.contains('tuto') && d.querySelector('iframe')); }

    cadreDuJeu () {
        const f = this.fenetre(), cadre = f && f.querySelector('iframe');
        return cadre && cadre.title === 'Jeu en pygame' ? cadre.contentWindow : null;
    }

    // Jamais l'éditeur de code : ce qui y est écrit serait perdu.
    fermerLeJeu () {
        if (!this.cadreDuJeu()) return;
        const f = this.fenetre();
        document.body.append(this.panneau, this.poignee);
        f.close();
    }

    accompagner () {
        const f = this.ferme ? null : this.fenetre(), maison = f || document.body;
        if (this.hote && this.hote !== f) this.hote.classList.remove('tuto-a-cote');
        this.hote = f;
        if (f) f.classList.toggle('tuto-a-cote', !this.reduite);
        if (this.panneau.parentNode === maison) return;
        maison.append(this.panneau, this.poignee);
        if (f) f.addEventListener('close', () => setTimeout(() => { if (!this.ferme) this.accompagner(); }), {once: true});
    }

    // La première étape d'avant dont les blocs manquent, ou -1.
    etapeIncomplete () {
        const voulus = new Map(), p = lire(outils.vm);
        this.etapes.slice(0, this.n).forEach((e, i) => {
            for (const [id, script] of Object.entries(e.scripts || {})) voulus.set(`${e.sprite}/${id}`, {e, i, script});
        });
        const rates = [...voulus.values()].filter(({e, script}) => {
            const cible = p.cible(e.sprite);
            return !cible || ecartScript(cible.blocks._blocks, script, e.code);
        }).map(v => v.i);
        return rates.length ? Math.min(...rates) : -1;
    }

    // Les scripts de la leçon tels qu'ils doivent être avant l'étape n.
    scriptsAvant (n) {
        const par = {};
        for (const e of this.etapes.slice(0, n)) if (e.scripts) Object.assign(par[e.sprite] = par[e.sprite] || {}, e.scripts);
        return par;
    }

    async preparer (debut) {
        const {vm} = outils;
        this.fermerLeJeu(); // celui de la leçon d'avant
        for (let i = 0; i < debut; i++) await this.faire(i);
        if (debut) this.reussies = new Set(progres().reussies[this.infos.id] || this.etapes.slice(0, debut).map((_, i) => i));
        const premiere = this.etapes.slice(debut).find(e => e.sprite) || this.etapes.find(e => e.sprite);
        if (premiere) {
            vm.setEditingTarget(vm.runtime.getTargetForStage().id); // rafraîchit tout, même avec un seul sprite
            await choisir(vm, premiere.sprite);
        }
        this.aller(debut);
    }

    placer () {
        const {dispatch} = window.ReduxStore, large = Math.round(Math.min(420, Math.max(300, innerWidth * 0.26)));
        this.large = large;
        document.documentElement.style.setProperty('--tuto-large', `${large}px`);
        document.body.classList.toggle('tuto-place', !this.reduite);
        // La petite scène laisse de la place aux blocs; la grande revient en jouant.
        const voulue = !this.reduite && innerWidth < 1700 ? 'small' : this.scene;
        if (window.ReduxStore.getState().scratchGui.stageSize.stageSize !== voulue) dispatch({type: 'scratch-gui/StageSize/SET_STAGE_SIZE', stageSize: voulue});
        clearTimeout(this.retaille);
        this.retaille = setTimeout(() => {
            removeEventListener('resize', this.surTaille);
            dispatchEvent(new Event('resize'));
            if (!this.ferme) addEventListener('resize', this.surTaille);
        }, 60);
    }

    reduire () {
        this.reduite = true;
        this.panneau.hidden = true;
        this.poignee.hidden = false;
        this.placer();
        this.accompagner();
        this.languette.focus();
    }

    agrandir () {
        this.reduite = false;
        this.panneau.hidden = false;
        this.poignee.hidden = true;
        this.placer();
        this.accompagner();
    }

    fermer () {
        if (this.ferme) return;
        this.ferme = this.reduite = true;
        clearInterval(this.horloge);
        this.taire();
        for (const [o, nom, f] of this.ecoutes) o.off(nom, f);
        removeEventListener('marquis-jouer', this.surPygame);
        removeEventListener('message', this.surMessage);
        outils.vm.runtime.off('AFTER_EXECUTE', this.surImage);
        if (this.hote) this.hote.classList.remove('tuto-a-cote');
        if (this.bravo) this.bravo.remove();
        this.panneau.remove();
        this.poignee.remove();
        this.placer();
        removeEventListener('resize', this.surTaille);
        if (lecon === this) lecon = null;
    }

    aller (n) {
        this.taire();
        if (n !== this.n) this.fermerLeJeu(); // la suite se passe dans l'éditeur
        this.n = n;
        this.drapeau = this.pygame = false;
        this.partie = null;
        this.arret = '';
        this.memoire = {};
        this.garde = {}; // comme memoire, mais d'une partie à l'autre
        this.dernier = null;
        if (this.bravo) this.bravo.remove();
        garder(p => {
            if (n >= this.etapes.length) {
                const {id} = this.infos, noter = liste => { if (!liste.includes(id)) liste.push(id); };
                delete p.encours[id];
                delete p.reussies[id];
                noter(this.passees().length ? p.vues : p.finies);
                if (this.trouve) noter(p.defis);
            } else if (n) {
                p.encours[this.infos.id] = n;
                p.reussies[this.infos.id] = [...this.reussies];
            } else delete p.encours[this.infos.id];
        });
        this.montrer();
        this.verifier();
    }

    // Les étapes à réussir qui ne le sont pas. « À toi » est un plus.
    passees () {
        return this.etapes.map((e, i) => i).filter(i => {
            const e = this.etapes[i];
            return (e.scripts || e.jouer || e.verifier) && !e.atoi && !this.reussies.has(i);
        });
    }

    montrer () {
        const {infos, etapes, n} = this, e = etapes[n], fin = !e;
        const tete = el('div', {classe: 'tuto-tete'},
            el('div', {}, bouton('Tutoriels', montrerChoix, 'discret'), el('div', {}, bouton('Réduire', () => this.reduire(), 'discret'), bouton('Quitter', () => this.fermer(), 'discret'))),
            el('p', {}, fin ? infos.titre : `${infos.titre}, étape ${n + 1} sur ${etapes.length}`),
            el('div', {classe: 'tuto-barre'}, ...etapes.map((_, i) => el('i', {classe: i === n ? 'ici' : i < n ? 'fait' : ''}))));
        const corps = el('div', {classe: 'tuto-corps'}), pied = el('div', {classe: 'tuto-pied'});
        const titre = el('h2', {tabIndex: -1}, fin ? this.passees().length ? 'Tu as tout vu' : 'Bravo, c\'est ton jeu !' : e.titre);
        corps.append(titre);
        if (fin) this.montrerFin(corps, pied);
        else this.montrerEtape(e, corps, pied);
        this.panneau.replaceChildren(tete, corps, pied);
        corps.scrollTop = 0;
        if (n) titre.focus({preventScroll: true});
    }

    montrerEtape (e, corps, pied) {
        corps.append(el('p', {}, ...riche(e.texte)));
        if (e.devine) corps.append(this.prediction(e.devine));
        this.image(e, corps);
        this.etat = el('div', {classe: 'tuto-etat'});
        this.etat.setAttribute('role', 'status');
        this.etat.hidden = true;
        const aides = el('div', {classe: 'tuto-aides'});
        if (e.jouer && !e.jouer.pygame) aides.append(bouton('Jouer en grand', () => this.jouer(e)));
        if (e.categorie) aides.append(bouton(`Ouvrir ${categorie(e.categorie)[1]}`, () => montrerCategorie(outils.vm, e.categorie)));
        if (e.scripts || e.faire) {
            aides.append(bouton(e.scripts ? 'Placer les blocs pour moi' : 'Le faire pour moi', async b => {
                b.disabled = true;
                await this.faire(this.n);
                b.disabled = false;
                this.verifier();
            }));
        }
        if (window.speechSynthesis) aides.append(bouton('Écouter', () => this.lire(e)));
        corps.append(this.etat, aides);
        if (e.atoi) corps.append(this.aideParIndices(e.atoi));
        for (const [nom, texte] of [['Un truc', e.astuce], ['Pourquoi ça marche ?', e.pourquoi]]) {
            if (texte) corps.append(el('details', {}, el('summary', {}, nom), el('p', {}, ...riche(texte))));
        }
        this.suivant = bouton('Suivant', () => this.aller(this.n + 1));
        const avant = bouton('Précédent', () => this.aller(this.n - 1), 'discret');
        avant.style.visibility = this.n ? '' : 'hidden';
        pied.append(avant, this.suivant);
        // Une étape à lire seulement est déjà réussie.
        if (!e.scripts && !e.jouer && !e.verifier) this.suivant.className = 'plein';
    }

    // Une question avant de jouer. Elle ne bloque rien : se tromper est utile.
    prediction ({question, choix, bon, surprise}) {
        const n = this.n, boite = el('div', {classe: 'tuto-devine'}), suite = el('p', {});
        suite.setAttribute('role', 'status');
        boite.setAttribute('role', 'group');
        boite.setAttribute('aria-label', 'Devine avant de jouer');
        const boutons = choix.map((c, i) => bouton(c, () => { this.reponses[n] = i; montrer(); }));
        const montrer = () => {
            const r = this.reponses[n], fini = this.reussies.has(n);
            boutons.forEach((b, i) => { b.ariaPressed = String(i === r); b.disabled = fini; });
            suite.textContent = fini ? `${r === bon ? 'Bien deviné !' : `Réponse : ${choix[bon].toLowerCase()}.`} ${surprise}` : r === undefined ? '' : 'Maintenant, joue pour vérifier.';
        };
        this.surPrediction = montrer;
        boite.append(el('p', {}, el('strong', {}, 'Devine avant de jouer. '), question), el('div', {classe: 'tuto-aides'}, ...boutons), suite);
        montrer();
        return boite;
    }

    // Les indices s'ouvrent un à un; la solution vient en dernier.
    aideParIndices ({indices, solution}) {
        const n = this.n, boite = el('div', {classe: 'tuto-indices'});
        const montrer = () => {
            const ouverts = this.indices[n] || 0;
            boite.replaceChildren(...indices.slice(0, ouverts).map((t, i) => el('p', {}, el('strong', {}, `Indice ${i + 1}. `), ...riche(t))));
            if (ouverts > indices.length) {
                boite.append(el('p', {}, el('strong', {}, 'Une solution possible. '), 'La tienne peut être différente.'));
                for (const s of solution) {
                    if (s.dupliquer) boite.append(el('p', {}, `Duplique le sprite « ${s.dupliquer} » avec un clic droit.`));
                    if (s.creer) boite.append(el('p', {}, `Crée la variable « ${s.creer} »${s.locale ? ', pour ce sprite uniquement' : ''}.`));
                    for (const script of Object.values(s.scripts || {})) {
                        const cadre = el('div', {classe: 'tuto-image', tabIndex: 0}), code = s.montrerCode && codeDe(script);
                        cadre.setAttribute('role', 'img');
                        cadre.setAttribute('aria-label', `Les blocs de ${s.sprite}`);
                        cadre.append(code ? el('pre', {}, code) : dessiner(script, new Set(), this.large - 52));
                        boite.append(el('p', {}, `Dans « ${s.sprite} » :`), cadre);
                    }
                }
                return;
            }
            boite.append(bouton(ouverts === indices.length ? 'Voir une solution' : ouverts ? 'Un autre indice' : 'Un indice', () => {
                this.indices[n] = ouverts + 1;
                montrer();
            }));
        };
        montrer();
        return boite;
    }

    image (e, corps) {
        if (!e.scripts) return;
        const avant = this.scriptsAvant(this.n)[e.sprite] || {};
        let anciens = false;
        for (const [id, script] of Object.entries(e.scripts)) {
            const neufs = nouveaux(avant[id], script);
            anciens = anciens || Boolean(avant[id]);
            if (avant[id] && !neufs.size) continue;
            const cadre = el('div', {classe: 'tuto-image', tabIndex: 0});
            cadre.setAttribute('role', 'img');
            cadre.setAttribute('aria-label', 'Les blocs à assembler');
            const code = e.montrerCode && codeDe(script);
            if (code) cadre.append(el('pre', {}, code));
            else cadre.append(dessiner(script, avant[id] ? neufs : new Set(), this.large - 52));
            corps.append(cadre);
            // Un long script s'ouvre à l'endroit qui change.
            const neuf = cadre.querySelector('.neuf');
            if (neuf) requestAnimationFrame(() => { cadre.scrollTop += Math.max(0, neuf.getBoundingClientRect().top - cadre.getBoundingClientRect().top - 60); });
        }
        if (anciens && !e.montrerCode) corps.append(el('p', {classe: 'tuto-legende'}, 'Les blocs au contour foncé sont nouveaux ou changés.'));
    }

    montrerFin (corps, pied) {
        const rang = toutes.findIndex(l => l.id === this.infos.id), suite = toutes[rang + 1];
        const passees = this.passees();
        if (passees.length) {
            corps.append(el('p', {}, 'Tu as passé des étapes. Réussis-les pour que la leçon soit terminée :'),
                el('div', {classe: 'tuto-aides'}, ...passees.map(i => bouton(`${i + 1}. ${this.etapes[i].titre}`, () => this.aller(i)))));
        }
        corps.append(el('p', {}, 'Garde ton jeu avec Fichier, puis « Sauvegarder sur votre ordinateur », ou avec le bouton En ligne.'),
            el('h2', {}, 'Des défis pour continuer'), el('p', {}, 'Ici, pas d\'image : à toi d\'inventer.'), el('ul', {}, ...this.defis.map(d => el('li', {}, d))));
        pied.append(bouton('Précédent', () => this.aller(this.n - 1), 'discret'), suite ? bouton(`Leçon suivante : ${suite.titre}`, () => commencer(suite), 'plein') :
            bouton('Voir les tutoriels', montrerChoix, 'plein'));
        this.etat = this.suivant = null;
    }

    async faire (n) {
        const e = this.etapes[n], {vm} = outils;
        if (e.scripts) return poser(vm, e.sprite, e.scripts, this.scriptsAvant(n)[e.sprite] || {}, e.code, this.fournis);
        if (!e.faire) return;
        const [quoi, nom] = e.faire.split(':');
        if (quoi === 'creerVariable') return creerPour(vm, nom);
        const p = lire(vm), changer = (liste, valeur) => {
            const v = vm.runtime.getTargetForStage().lookupVariableByNameAndType(liste, 'list');
            v.value = valeur;
            v._monitorUpToDate = false;
        };
        if (quoi === 'niveau') {
            const rangees = p.liste('niveau').map(String), bas = rangees.length - 2;
            this.memoire.avant = this.memoire.avant || JSON.stringify(rangees);
            rangees[bas] = rangees[bas].replace(/^(\S+)( +)(?=\S)/, (_, a, trou) => a + '3'.repeat(trou.length));
            rangees[bas - 1] = `${rangees[bas - 1].slice(0, 22).padEnd(22)}4 `;
            changer('niveau', rangees);
        } else if (quoi === 'quiz') {
            changer('questions', [...p.liste('questions'), 'Quel animal est le plus grand du monde ?']);
            changer('réponses', [...p.liste('réponses'), 'La baleine bleue']);
        }
        vm.runtime.emitProjectChanged();
    }

    // null : rien à vérifier. true : réussi. Sinon, ce qu'il faut dire.
    juger (e) {
        const {vm} = outils, p = lire(vm);
        if (e.jouer) {
            Object.assign(p, {drapeau: this.drapeau, pygame: this.pygame, jeu: this.partie, garde: this.garde});
            if (e.jouer.pygame) {
                if (!this.pygame) return {texte: e.jouer.but, but: true};
                if (this.arret) return {texte: 'Le jeu s\'est arrêté. Lis le message, corrige, puis relance.'};
                if (this.manque >= 0 && !e.atoi) return {texte: `Il manque des blocs de l'étape ${this.manque + 1}, « ${this.etapes[this.manque].titre} ».`, etape: this.manque};
                if (!this.partie) return {texte: 'Le jeu se prépare…'};
            }
            // Vrai : réussi. Un texte : ce qui manque encore.
            const r = e.jouer.quand(p, this.memoire);
            return r === true || {texte: typeof r === 'string' ? r : e.jouer.but, but: typeof r !== 'string'};
        }
        if (e.verifier) {
            const r = e.verifier(p, this.memoire);
            return r === true || {texte: r};
        }
        if (!e.scripts) return null;
        const cible = p.cible(e.sprite);
        if (!cible) return {texte: `Le sprite « ${e.sprite} » n'est plus là. Annule avec Modifier, puis Restaurer.`};
        const connus = {...this.scriptsAvant(this.n)[e.sprite], ...e.scripts};
        for (const [id, script] of Object.entries(e.scripts)) {
            const autres = Object.entries(connus).filter(([i]) => i !== id).map(([, s]) => s);
            const ecart = ecartScript(cible.blocks._blocks, script, e.code, autres);
            if (!ecart) continue;
            const editee = vm.editingTarget;
            if (editee !== cible) {
                const ailleurs = !ecartScript(editee.blocks._blocks, script, e.code);
                return {texte: ailleurs ? `Bien fait, mais ces blocs sont dans « ${editee.getName()} ». Il faut les mettre dans « ${e.sprite} ».` :
                    `Clique d'abord sur le sprite « ${e.sprite} », en bas à droite.`, sprite: e.sprite};
            }
            return {ecart};
        }
        return true;
    }

    verifier () {
        const e = this.etapes[this.n];
        // Un bloc en train de bouger n'est pas encore une réponse.
        if (!e || !this.etat || e.jouer && this.dernier === `${this.n}oui` || this.reduite && !e.jouer || window.ScratchBlocks.getMainWorkspace().isDragging()) return;
        let r;
        try { r = this.juger(e); } catch (erreur) { console.error('Tutoriel', erreur); return; }
        if (r === null) return;
        const cle = this.n + (r === true ? 'oui' : JSON.stringify([r.texte, r.ecart]));
        if (this.reussies.has(this.n) && e.jouer) r = true;
        if (cle === this.dernier || r === true && this.dernier === `${this.n}oui`) return;
        this.dernier = r === true ? `${this.n}oui` : cle;
        this.etat.hidden = false;
        this.etat.className = `tuto-etat${r === true ? ' reussi' : ''}`;
        this.suivant.className = r === true ? 'plein' : '';
        this.suivant.textContent = r === true ? this.n === this.etapes.length - 1 ? 'Terminer' : 'Suivant' : 'Passer';
        if (r === true) {
            this.reussies.add(this.n);
            // L'étoile est pour qui a trouvé sans ouvrir la solution.
            const vue = e.atoi && this.indices[this.n] > e.atoi.indices.length;
            if (e.atoi && !vue) this.trouve = true;
            this.etat.replaceChildren(vue ? 'Réussi ! Efface la solution et refais-la à ta façon : c\'est là qu\'on apprend.' : e.atoi ? '★ Défi réussi, et sans recette !' : e.jouer ? 'Réussi !' : 'C\'est ça ! Tu peux continuer.');
            if (e.devine) this.surPrediction();
            if (window.ReduxStore.getState().scratchGui.mode.isFullScreen) this.feliciter();
        } else if (r.ecart) this.etat.replaceChildren(...this.expliquer(r.ecart));
        else if (r.etape !== undefined) this.etat.replaceChildren(r.texte, el('div', {classe: 'tuto-manque'}, bouton('Y aller', () => this.aller(r.etape))));
        else this.etat.replaceChildren(r.but ? el('strong', {}, `But : ${r.texte.charAt(0).toLowerCase()}${r.texte.slice(1)}`) : r.texte, r.sprite ? el('div', {classe: 'tuto-manque'}, bouton('Y aller', () => choisir(outils.vm, r.sprite))) : '');
    }

    expliquer ({attendu, cause, voulu, pose}) {
        const [id, nom] = categorieDe(attendu[0]);
        // Sans ce qu'il contient, sinon l'image répète toute l'étape.
        const seul = [attendu[0], Object.fromEntries(Object.entries(attendu[1]).filter(([k]) => !k.startsWith('SUBSTACK')))];
        const texte = cause === 'place' ? 'Ce bloc est là, mais pas au bon endroit :' : cause === 'valeur' ?
            typeof voulu === 'number' && isFinite(pose) ? `Regarde bien le nombre et son signe (${voulu}) dans :` : 'Vérifie ce qui est choisi ou écrit dans :' : `Prochain bloc, dans ${nom} :`;
        const image = el('div', {classe: 'tuto-manque'}, dessiner([seul], new Set(), 250));
        const ou = cause === 'absent' && bouton('Où est-il ?', () => montrerCategorie(outils.vm, id, attendu[0]));
        return [texte, image, ou ? el('div', {classe: 'tuto-manque'}, ou) : ''];
    }

    jouer (e) {
        window.ReduxStore.dispatch({type: 'scratch-gui/mode/SET_FULL_SCREEN', isFullScreen: true});
        if (!e.jouer.sansDrapeau) outils.vm.greenFlag();
    }

    feliciter () {
        if (this.bravo) this.bravo.remove();
        this.bravo = el('div', {classe: 'tuto tuto-bravo'}, 'Réussi !', bouton('Revenir à la leçon', () => {
            this.bravo.remove();
            window.ReduxStore.dispatch({type: 'scratch-gui/mode/SET_FULL_SCREEN', isFullScreen: false});
        }, 'plein'));
        this.bravo.setAttribute('role', 'status');
        document.body.append(this.bravo);
    }

    lire (e) {
        const parle = speechSynthesis.speaking;
        this.taire();
        if (parle) return;
        const mots = new SpeechSynthesisUtterance(`${e.titre}. ${sansEtoiles(e.texte)}`), voix = speechSynthesis.getVoices();
        mots.lang = 'fr-CA';
        mots.voice = voix.find(v => v.lang.replace('_', '-') === 'fr-CA') || voix.find(v => v.lang.startsWith('fr')) || null;
        mots.rate = 0.95;
        speechSynthesis.speak(mots);
    }

    taire () {
        if (window.speechSynthesis) speechSynthesis.cancel();
    }
}
