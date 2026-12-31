// Le petit langage des leçons. Un bloc est [opcode, {entrée ou champ: valeur}].
// Une valeur est un nombre, un texte, un bloc, ou une liste de blocs pour ce
// qui va à l'intérieur d'un « si » ou d'une boucle.
const b = (opcode, valeurs = {}) => [opcode, valeurs];
export {b as bloc};

// Événements
export const drapeau = () => b('event_whenflagclicked');
export const quandTouche = t => b('event_whenkeypressed', {KEY_OPTION: t});
export const quandClic = () => b('event_whenthisspriteclicked');
export const quandRecoit = m => b('event_whenbroadcastreceived', {BROADCAST_OPTION: m});
export const envoyer = m => b('event_broadcast', {BROADCAST_INPUT: m});
// Mouvement
export const avancer = n => b('motion_movesteps', {STEPS: n});
export const tournerDroite = n => b('motion_turnright', {DEGREES: n});
export const tournerGauche = n => b('motion_turnleft', {DEGREES: n});
export const orienter = n => b('motion_pointindirection', {DIRECTION: n});
export const orienterVers = s => b('motion_pointtowards', {TOWARDS: s});
export const allerA = s => b('motion_goto', {TO: s});
export const allerXY = (x, y) => b('motion_gotoxy', {X: x, Y: y});
export const ajouterX = n => b('motion_changexby', {DX: n});
export const ajouterY = n => b('motion_changeyby', {DY: n});
export const mettreX = n => b('motion_setx', {X: n});
export const mettreY = n => b('motion_sety', {Y: n});
export const x = () => b('motion_xposition');
export const y = () => b('motion_yposition');
// Apparence et son
export const dire = t => b('looks_say', {MESSAGE: t});
export const direPendant = (t, s) => b('looks_sayforsecs', {MESSAGE: t, SECS: s});
export const costumeSuivant = () => b('looks_nextcostume');
export const costume = nom => b('looks_switchcostumeto', {COSTUME: nom});
export const effet = (nom, n) => b('looks_changeeffectby', {EFFECT: nom, CHANGE: n});
export const sansEffets = () => b('looks_cleargraphiceffects');
export const montrer = () => b('looks_show');
export const cacher = () => b('looks_hide');
export const jouerSon = nom => b('sound_play', {SOUND_MENU: nom});
// Contrôle
export const attendre = s => b('control_wait', {DURATION: s});
export const attendreQue = c => b('control_wait_until', {CONDITION: c});
export const repeter = (n, ...blocs) => b('control_repeat', {TIMES: n, SUBSTACK: blocs});
export const toujours = (...blocs) => b('control_forever', {SUBSTACK: blocs});
export const jusqua = (c, ...blocs) => b('control_repeat_until', {CONDITION: c, SUBSTACK: blocs});
export const si = (c, ...blocs) => b('control_if', {CONDITION: c, SUBSTACK: blocs});
export const sinon = (c, oui, non) => b('control_if_else', {CONDITION: c, SUBSTACK: oui, SUBSTACK2: non});
export const stopTout = () => b('control_stop', {STOP_OPTION: 'all'});
export const cloner = () => b('control_create_clone_of', {CLONE_OPTION: '_myself_'});
export const quandClone = () => b('control_start_as_clone');
export const supprimerClone = () => b('control_delete_this_clone');
// Capteurs et opérateurs
export const touche = s => b('sensing_touchingobject', {TOUCHINGOBJECTMENU: s});
export const sourisX = () => b('sensing_mousex');
export const sourisPressee = () => b('sensing_mousedown');
export const demander = q => b('sensing_askandwait', {QUESTION: q});
export const reponse = () => b('sensing_answer');
export const hasard = (a, z) => b('operator_random', {FROM: a, TO: z});
export const inf = (a, z) => b('operator_lt', {OPERAND1: a, OPERAND2: z});
export const sup = (a, z) => b('operator_gt', {OPERAND1: a, OPERAND2: z});
export const egal = (a, z) => b('operator_equals', {OPERAND1: a, OPERAND2: z});
export const ou = (a, z) => b('operator_or', {OPERAND1: a, OPERAND2: z});
export const regrouper = (a, z) => b('operator_join', {STRING1: a, STRING2: z});
// Variables, listes, mes blocs
export const variable = nom => b('data_variable', {VARIABLE: nom});
export const mettre = (nom, v) => b('data_setvariableto', {VARIABLE: nom, VALUE: v});
export const ajouter = (nom, v) => b('data_changevariableby', {VARIABLE: nom, VALUE: v});
export const element = (i, liste) => b('data_itemoflist', {INDEX: i, LIST: liste});
export const longueur = liste => b('data_lengthoflist', {LIST: liste});
export const definir = nom => b('procedures_definition', {NOM: nom});
export const appeler = nom => b('procedures_call', {NOM: nom});
// Stylo
export const effacerTout = () => b('pen_clear');
export const styloBas = () => b('pen_penDown');
export const styloHaut = () => b('pen_penUp');
export const couleurStylo = n => b('pen_changePenColorParamBy', {COLOR_PARAM: 'color', VALUE: n});
export const grosseurStylo = n => b('pen_changePenSizeBy', {SIZE: n});
// Marquis
export const vitesse = (vx, vy) => b('marquis_mettreVitesse', {X: vx, Y: vy});
export const gravite = n => b('marquis_gravite', {G: n});
export const bouger = () => b('marquis_bouger');
export const rebondir = (cote, p) => b('marquis_rebondir', {COTE: cote, P: p});
export const appuie = (joueur, bouton) => b('marquis_appuie', {J: String(joueur), B: bouton});
export const cameraSuit = () => b('marquis_suivre');
export const poserNiveau = (liste, taille) => b('marquis_poserDecor', {LISTE: liste, TAILLE: taille});
export const allerVers = (cote, pas) => b('marquis_allerDecor', {COTE: cote, PAS: pas});
export const tomber = g => b('marquis_tomber', {G: g});
export const sauter = v => b('marquis_sauter', {V: v});
export const estTombe = () => b('marquis_estTombe');
export const tuile = (tx, ty) => b('marquis_tuileA', {X: tx, Y: ty});
export const python = code => b('marquis_python', {CODE: code});
// Vraie 3D : le nom du bloc sans « marquis_3d », et ses valeurs par leur nom
export const trois = (nom, valeurs) => b(`marquis_3d${nom}`, valeurs);
const xyz = (X, Y, Z) => ({X, Y, Z});
export const forme = (FORME, L = 1, H = 1, P = 1) => trois('Geometrie', {FORME, L, H, P});
export const place = (...p) => trois('Position', xyz(...p));
export const couleur = c => trois('Couleur', {COULEUR: c});
export const camera = (X, Y, Z, VX, VY, VZ) => trois('Camera', {X, Y, Z, VX, VY, VZ});
export const pivoter = (AXE, D, REPERE = 'local') => trois('Tourner', {AXE, D, REPERE});
export const glisser = (x, y, z, REPERE = 'local') => trois('Deplacer', {...xyz(x, y, z), REPERE});
export const corps = (GENRE, M = 1, ROTATION = 'libre') => trois('Corps', {GENRE, M, ROTATION});
export const animer = (QUOI, x, y, z, S, COURBE) => trois('Animer', {QUOI, ...xyz(x, y, z), S, COURBE});
export const enfantDe = s => trois('Attacher', {SPRITE: s});
export const touche3d = s => trois('Touche', {SPRITE: s});
export const fragments = CODE => trois('ShaderFragments', {CODE});
export const sommets = CODE => trois('ShaderSommets', {CODE});
