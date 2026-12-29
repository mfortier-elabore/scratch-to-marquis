// L'éditeur de code, le même pour un bloc Python et pour un jeu tout en Python.
import 'monaco-editor/features/register.all.js';
import 'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js';
import 'monaco-editor/languages/definitions/python/register.js';
import * as monaco from 'monaco-editor/editor/editor.api.js';

self.MonacoEnvironment = {getWorker: () => new Worker(new URL('./editor.worker.js', import.meta.url))};

// ------------------------------------------------------------------ l'analyse
// Un Python à part, qui connaît le moteur (web/analyse.py).
const ouvrier = new Worker(new URL('../../analyse.mjs', import.meta.url), {type: 'module'});
const attentes = new Map();
let numero = 0;
export const pret = new Promise(oui => {
  ouvrier.onmessage = ({data}) => {
    if (data.pret !== undefined) return oui(data.pret);
    attentes.get(data.id)(data.resultat);
    attentes.delete(data.id);
  };
  ouvrier.onerror = () => oui(false);
});
const demander = async (quoi, ...args) => {
  if (!await pret) return null;
  return new Promise(oui => {
    attentes.set(++numero, oui);
    ouvrier.postMessage({id: numero, quoi, args});
  });
};

// ------------------------------------------------------------------- couleurs
const sombre = matchMedia('(prefers-color-scheme: dark)');
const GENRES = ['sprite', 'jeu', 'parametre', 'moteur', 'fonction', 'mienne', 'classe', 'constante', 'soi'];
const theme = (base, fond, c) => ({
  base, inherit: true, colors: {'editor.background': fond, 'editorGutter.background': fond},
  rules: Object.entries(c).map(([token, foreground]) => ({token, foreground}))
});
// Les couleurs des blocs : variables orange, mes blocs roses, moteur bleu.
monaco.editor.defineTheme('marquis-clair', theme('vs', '#ffffff', {
  sprite: 'b25000', jeu: '8a5a00', parametre: 'b3265c', moteur: '1f5fbf', fonction: '1f7a4d', mienne: 'b3265c',
  classe: '6b3fa0', constante: '6b3fa0', soi: '7a7280', comment: '6f7a6b', string: '9a3412', number: '0f6b6b', keyword: '6b2fb3'}));
monaco.editor.defineTheme('marquis-sombre', theme('vs-dark', '#1c1820', {
  sprite: 'ffab5e', jeu: 'ffd166', parametre: 'ff8fb0', moteur: '7db4ff', fonction: '7fd6a8', mienne: 'ff8fb0',
  classe: 'c9a5ff', constante: 'c9a5ff', soi: 'a79cae', comment: '8b9a85', string: 'f0a58a', number: '8fd3d3', keyword: 'd3a4ff'}));
const appliquerTheme = () => monaco.editor.setTheme(sombre.matches ? 'marquis-sombre' : 'marquis-clair');
sombre.addEventListener('change', appliquerTheme);
appliquerTheme();
// Le menu du clic droit est posé sur la page, hors de l'éditeur : sans cette classe, il n'a ni fond ni couleurs.
document.body.classList.add('monaco-component');

// ------------------------------------------------- ce que Monaco demande à Python
let courant = {avant: '', apres: '', retrait: 0};
const code = modele => modele.getValue(monaco.editor.EndOfLinePreference.LF);
const {CompletionItemKind: K, CompletionItemInsertTextRule: R} = monaco.languages;
const ICONES = {variable: K.Variable, propriete: K.Property, fonction: K.Function, bloc: K.Event, classe: K.Class, module: K.Module, mot: K.Keyword};

monaco.languages.registerCompletionItemProvider('python', {
  triggerCharacters: ['.'],
  async provideCompletionItems(modele, p) {
    const debut = modele.getLineContent(p.lineNumber).slice(0, p.column - 1);
    if (/^[^"']*#/.test(debut)) return {suggestions: []};
    const mot = modele.getWordUntilPosition(p);
    const range = new monaco.Range(p.lineNumber, mot.startColumn, p.lineNumber, mot.endColumn);
    const suite = modele.getLineContent(p.lineNumber)[p.column - 1];
    const liste = await demander('completer', courant, code(modele), p.lineNumber, p.column) || [];
    const avant = debut.match(/^(\s*)((?:self|jeu)\.)\w*$/);
    return {suggestions: liste.map(c => {
      const attend = c.detail.includes('yield from') && avant;
      return {
        label: {label: c.nom, description: c.detail}, kind: ICONES[c.genre] || K.Variable, sortText: c.rang, range,
        insertText: suite === '(' ? c.nom : c.inserer, insertTextRules: R.InsertAsSnippet, documentation: c.aide,
        additionalTextEdits: attend ? [{range: new monaco.Range(p.lineNumber, avant[1].length + 1, p.lineNumber, avant[1].length + 1), text: 'yield from '}] : [],
        command: c.inserer.includes('($1') ? {id: 'editor.action.triggerParameterHints', title: ''} : undefined
      };
    })};
  }
});
monaco.languages.registerHoverProvider('python', {
  async provideHover(modele, p) {
    const s = await demander('survoler', courant, code(modele), p.lineNumber, p.column);
    return s && {contents: [{value: '```python\n' + s.titre + '\n```'}, {value: s.aide.replace(/[<>*_`[\]]/g, '\\$&')}]};
  }
});
monaco.languages.registerSignatureHelpProvider('python', {
  signatureHelpTriggerCharacters: ['(', ','], signatureHelpRetriggerCharacters: [','],
  async provideSignatureHelp(modele, p) {
    const s = await demander('signature', courant, code(modele), p.lineNumber, p.column);
    return s && {dispose() {}, value: {activeSignature: 0, activeParameter: s.actif, signatures: [{
      label: `${s.nom}(${s.params.join(', ')})`, documentation: s.aide, parameters: s.params.map(label => ({label}))}]}};
  }
});
const couleursChangees = new monaco.Emitter();
monaco.languages.registerDocumentSemanticTokensProvider('python', {
  onDidChange: couleursChangees.event,
  getLegend: () => ({tokenTypes: GENRES, tokenModifiers: []}),
  async provideDocumentSemanticTokens(modele) {
    return {data: new Uint32Array(await demander('couleurs', courant, code(modele)) || [])};
  },
  releaseDocumentSemanticTokens() {}
});

// ------------------------------------------------------------------ l'éditeur
const element = (nom, classe, texte) => {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
};

export class Editeur {
  constructor(boite, {panneau, surChangement = () => {}, surErreurs = () => {}} = {}) {
    Object.assign(this, {panneau, surChangement, surErreurs});
    this.monaco = monaco.editor.create(boite, {
      language: 'python', automaticLayout: true, fontSize: 15, minimap: {enabled: false}, scrollBeyondLastLine: false,
      'semanticHighlighting.enabled': true, tabSize: 4, insertSpaces: true, detectIndentation: false, renderLineHighlight: 'line',
      quickSuggestions: {other: true, comments: false, strings: false}, wordBasedSuggestions: 'off', fixedOverflowWidgets: true,
      padding: {top: 10}, lineNumbersMinChars: 3, unicodeHighlight: {ambiguousCharacters: false, nonBasicASCII: false},
      suggest: {showStatusBar: false, preview: false}, bracketPairColorization: {enabled: true}, stickyScroll: {enabled: true},
      accessibilitySupport: 'auto', ariaLabel: 'Code Python'
    });
    this.execution = this.monaco.createDecorationsCollection();
    this.monaco.onDidChangeModelContent(() => {
      this.execution.clear();
      this.surChangement();
      clearTimeout(this.minuterie);
      this.minuterie = setTimeout(() => this.analyser(), 350);
    });
    this.monaco.onDidChangeCursorPosition(e => {
      if (this.ligne === e.position.lineNumber) return;
      this.ligne = e.position.lineNumber;
      clearTimeout(this.minuteriePanneau);
      this.minuteriePanneau = setTimeout(() => this.remplirPanneau(), 250);
    });
  }

  get code() { return code(this.monaco.getModel()); }

  ouvrir(texte, contexte = {avant: '', apres: '', retrait: 0}) {
    courant = contexte;
    const ancien = this.monaco.getModel();
    this.monaco.setModel(monaco.editor.createModel(texte, 'python'));
    if (ancien) ancien.dispose();
    this.ligne = 1;
    this.analyser();
    this.monaco.focus();
  }

  changerContexte(contexte) {
    courant = contexte;
    couleursChangees.fire();
    this.analyser();
  }

  async analyser() {
    const modele = this.monaco.getModel(), version = modele.getVersionId();
    this.remplirPanneau();
    const trouvees = await demander('erreurs', courant, code(modele));
    if (!trouvees || modele.isDisposed() || modele.getVersionId() !== version) return;
    monaco.editor.setModelMarkers(modele, 'marquis', trouvees.map(([l, c, fin, grave, message]) => ({
      startLineNumber: l, startColumn: c, endLineNumber: l, endColumn: fin, message,
      severity: grave ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning})));
    this.surErreurs(trouvees);
  }

  async remplirPanneau() {
    if (!this.panneau) return;
    const groupes = await demander('disponible', courant, this.code, this.ligne || 1);
    const signe = JSON.stringify(groupes);
    if (!groupes || signe === this.signe) return;
    this.signe = signe;
    const ouverts = new Map([...this.panneau.querySelectorAll('details')].map(d => [d.dataset.nom, d.open]));
    this.panneau.replaceChildren(...groupes.map(g => {
      const d = element('details');
      d.dataset.nom = g.nom;
      d.open = ouverts.has(g.nom) ? ouverts.get(g.nom) : g.ouvert;
      d.append(element('summary', '', g.nom), ...g.choix.map(c => {
        const b = element('button', 'choix');
        b.type = 'button';
        b.append(element('code', '', c.code.replace(/\$\{\d+:([^}]*)\}/g, '$1')), element('span', '', c.aide));
        b.onclick = () => this.inserer(c.code);
        return b;
      }));
      return d;
    }));
  }

  inserer(bout) {
    this.monaco.focus();
    this.monaco.getContribution('snippetController2').insert(bout);
  }

  /** Un lien au-dessus de certaines lignes. trouver(code) → [{ligne, texte, args}] */
  liens(trouver, action) {
    const id = this.monaco.addCommand(0, (_, ...args) => action(...args));
    monaco.languages.registerCodeLensProvider('python', {
      provideCodeLenses: modele => ({dispose() {}, lenses: trouver(code(modele)).map(({ligne, texte, args}) => ({
        range: new monaco.Range(ligne, 1, ligne, 1), command: {id, title: texte, arguments: args}}))})
    });
  }

  /** Remplace des bouts du code : [{debut, fin, texte}]. Un seul Ctrl+Z défait tout. */
  remplacer(bouts) {
    const modele = this.monaco.getModel(), p = i => modele.getPositionAt(i);
    this.monaco.pushUndoStop();
    this.monaco.executeEdits('marquis', bouts.map(({debut, fin, texte}) => ({range: monaco.Range.fromPositions(p(debut), p(fin)), text: texte})));
    this.monaco.pushUndoStop();
  }

  allerA(ligne, erreur) {
    this.monaco.revealLineInCenter(ligne);
    this.monaco.setPosition({lineNumber: ligne, column: this.monaco.getModel().getLineFirstNonWhitespaceColumn(ligne) || 1});
    if (erreur) this.execution.set([{range: new monaco.Range(ligne, 1, ligne, 1), options: {isWholeLine: true, className: 'ligne-en-erreur', hoverMessage: {value: erreur}}}]);
    else this.monaco.focus();
  }

  raccourci(touche, action) {
    const {KeyMod: M, KeyCode: C} = monaco;
    this.monaco.addCommand({'Ctrl+S': M.CtrlCmd | C.KeyS, F5: C.F5}[touche], action);
  }
}

export {demander, element, monaco};
