"""Traduit un projet Scratch ou TurboWarp (.sb3) en jeu pygame lisible.

    python traducteur/traduire.py mon_jeu.sb3 dossier_de_sortie

Le dossier de sortie reçoit un lanceur .sh pour RetroPie et un sous-dossier
avec le code, les images et les sons. Un bloc que le traducteur ne connaît pas
arrête tout avec un message clair : rien n'est ignoré en silence.
"""

import argparse
import ast
import base64
import builtins
import copy
import inspect
import io
import json
import keyword
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import wave
import zipfile
from xml.etree import ElementTree

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOTEUR = os.path.join(RACINE, "moteur", "marquis.py")
sys.path.insert(0, os.path.dirname(MOTEUR))
import marquis

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame

TOUCHES = {"space": "espace", "up arrow": "haut", "down arrow": "bas", "left arrow": "gauche",
           "right arrow": "droite", "enter": "entrée", "any": "toutes"}
SENS = ["haut", "bas", "gauche", "droite"]
BOUTONS = ["A", "B", "X", "Y", "Start", "Select", "L", "R"]

# Priorités de Python, pour ne mettre que les parenthèses utiles.
OU, ET, NON, COMPARE, SOMME, PRODUIT, MOINS, ATOME = range(1, 9)
INVERSE = {">": "<=", "<": ">=", "==": "!="}


class ErreurTraduction(Exception):
    pass


class Code:
    """Un bout d'expression Python, son type (nombre, texte, booleen, inconnu)
    et sa priorité."""

    def __init__(self, texte, type="inconnu", priorite=ATOME, compare=None, valeur=None):
        self.texte, self.type, self.priorite, self.compare = texte, type, priorite, compare
        self.valeur = valeur  # le texte d'origine, s'il est écrit directement

    def dans(self, priorite):
        return self.texte if self.priorite >= priorite else "(%s)" % self.texte


def identifiant(nom, pris):
    """« vitesse x » devient vitesse_x. Les accents restent."""
    n = re.sub(r"\W+", "_", unicodedata.normalize("NFKC", nom)).strip("_") or "sans_nom"
    if n[0].isdigit():
        n = "_" + n
    if keyword.iskeyword(n):
        n += "_"
    base, i = n, 2
    while n in pris:
        n, i = "%s_%d" % (base, i), i + 1
    pris.add(n)
    return n


def nom_de_fichier(nom, pris=()):
    """Sans accent ni majuscule : une clé USB relue par le Pi peut les abîmer."""
    n = re.sub(r"[\W_]+", "_", unicodedata.normalize("NFKD", nom).encode("ascii", "ignore").decode().lower()).strip("_") or "sans_nom"
    base, i = n, 2
    while n in pris:
        n, i = "%s_%d" % (base, i), i + 1
    return n


def nom_de_classe(nom, pris):
    mots = re.split(r"\W+", unicodedata.normalize("NFKC", nom))
    return identifiant("".join(m[:1].upper() + m[1:] for m in mots) or "Sprite", pris)


def litteral(v):
    """Un nombre écrit normalement devient un nombre, le reste reste du texte."""
    if isinstance(v, bool):
        return Code(str(v), "booleen")
    if v is None or v != v or v in (math.inf, -math.inf):
        return Code('nombre("%s")' % ("" if v is None or v != v else "Infinity" if v > 0 else "-Infinity"), "nombre")
    if isinstance(v, (int, float)):
        return Code(repr(v), "nombre", ATOME if v >= 0 else MOINS)
    if re.fullmatch(r"-?(0|[1-9]\d*)(\.\d*[1-9])?", v) and v != "-0":
        n = float(v) if "." in v else int(v)
        return Code(repr(n), "nombre", ATOME if n >= 0 else MOINS)
    return Code(json.dumps(v, ensure_ascii=False), "texte", valeur=v)


def est_une_carte(valeurs):
    """Vrai pour une liste dont les rangées, l'une sous l'autre, font un dessin."""
    rangees = [marquis.texte(x) for x in valeurs]
    return (len(rangees) > 2 and len(rangees[0]) > 4 and len(set(map(len, rangees))) == 1
            and len(set("".join(rangees))) < 20 and any(re.search(r"[^\d.-]", r) for r in rangees)
            and any(re.search(r"(.)\1\1", r) for r in rangees))


ERREURS_PYTHON = [
    (r"unterminated (triple-quoted )?(f-)?string.*|EOL while scanning.*", "il manque un guillemet"),
    (r"expected ':'", "il manque « : » à la fin de la ligne"),
    (r"expected an indented block.*", "il faut des lignes décalées (4 espaces) sous celle qui finit par « : »"),
    (r"unexpected indent", "cette ligne est trop décalée"),
    (r"unindent does not match.*", "le décalage de cette ligne ne suit pas les autres"),
    (r"'(.)' was never closed", r"« \1 » n'est jamais refermé"),
    (r"unmatched '(.)'", r"« \1 » est en trop"),
    (r"invalid syntax\. Maybe you meant '==' or ':=' instead of '='\?", "pour comparer, écris « == »"),
    (r"invalid syntax\. Perhaps you forgot a comma\?", "il manque peut-être une virgule"),
    (r"unexpected EOF.*|.*was never closed", "le code s'arrête trop tôt"),
    (r"'(\w+)' outside.*(function|loop).*", r"« \1 » n'a pas sa place ici"),
    (r"invalid syntax", "Python ne comprend pas cette ligne"),
    (r"cannot assign to (.*?) here.*|cannot assign to (.*)", "on ne peut pas donner une valeur à ceci"),
    (r"invalid decimal literal", "un nom ne commence pas par un chiffre"),
    (r"invalid (non-printable )?character.*", "un caractère n'est pas permis ici"),
]


def francais(message):
    """Le message d'une erreur de syntaxe de Python, en français."""
    for modele, texte in ERREURS_PYTHON:
        m = re.fullmatch(modele, message)
        if m:
            return m.expand(texte)
    return message


def cede(arbre):
    """Y a-t-il un `yield` au niveau du code, hors des fonctions définies dedans ?"""
    if isinstance(arbre, (ast.Yield, ast.YieldFrom)):
        return True
    return any(cede(n) for n in ast.iter_child_nodes(arbre)
               if not isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda, ast.ClassDef)))


def conseils(arbre, prend_du_temps=lambda nom: None):
    """Les oublis de `yield`, que Python laisse passer sans rien dire : (ligne, message)."""
    attendus = {id(n.value) for n in ast.walk(arbre) if isinstance(n, ast.YieldFrom)}
    for n in ast.walk(arbre):
        if isinstance(n, ast.While) and isinstance(n.test, ast.Constant) and n.test.value and not any(
                isinstance(x, (ast.Break, ast.Return, ast.Raise, ast.Yield, ast.YieldFrom)) for x in ast.walk(n)):
            yield n.lineno, "cette boucle ne finit jamais, mets un « yield » dedans pour passer à l'image suivante"
        if isinstance(n, ast.Expr) and isinstance(n.value, ast.Call) and getattr(n.value.func, "id", "") == "attendre":
            yield n.lineno, "écris « yield attendre(…) »"
        if (isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "animer"
                and getattr(n.func.value, "attr", "") == "objet3d" and id(n) not in attendus):
            yield n.lineno, "objet3d.animer prend du temps, écris « yield from self.objet3d.animer(…) »"
        if not (isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
                and isinstance(n.func.value, ast.Name) and n.func.value.id in ("self", "jeu")):
            continue
        nom, qui = n.func.attr, n.func.value.id
        attend = prend_du_temps(nom) if qui == "self" else None
        connu = attend is not None
        if not connu:
            attend = inspect.isgeneratorfunction(getattr(marquis.Sprite if qui == "self" else marquis.Jeu, nom, None))
        if attend and id(n) not in attendus:
            yield n.lineno, "%s.%s prend du temps, écris « yield from %s.%s(…) »" % (qui, nom, qui, nom)
        elif connu and not attend and id(n) in attendus:
            yield n.lineno, "%s.%s est instantané, enlève « yield from »" % (qui, nom)


class Projet:
    def __init__(self, chemin, analyse=False):
        """analyse : pour l'éditeur de code, qui veut tout voir, même un projet
        en chantier ou un bloc personnalisé que personne n'appelle."""
        self.analyse = analyse
        self.zip = zipfile.ZipFile(chemin)
        self.json = json.loads(self.zip.read("project.json").decode("utf-8"))
        self.nom = os.path.splitext(os.path.basename(getattr(chemin, "name", chemin)))[0]
        self.problemes = []
        self.medias = {"images": set(), "sons": set()}  # fichiers déjà nommés
        # Les listes qui servent de carte à la vue 3D ou de niveau.
        self.cartes = {b["fields"]["LISTE"][0] for c in self.json["targets"] for b in c["blocks"].values()
                       if isinstance(b, dict) and b["opcode"] in ("marquis_3dMurs", "marquis_poserDecor")}
        self._reglages()
        self._nommer()

    def _reglages(self):
        self.reglages = {"width": 480, "height": 360, "framerate": 30, "runtimeOptions": {}}
        for c in self.json["targets"][0].get("comments", {}).values():
            for ligne in c["text"].split("\n"):
                if ligne.endswith("_twconfig_"):
                    self.reglages.update(json.loads(ligne[:ligne.rindex("}") + 1]))

    def _nommer(self):
        """Choisit les noms Python et déduit le type des variables."""
        classes = set(marquis.__all__) | {"jeu"}
        self.variables, self.types, self.cibles = {}, {}, []
        self.pris_jeu = set(dir(marquis.Jeu()))
        for c in sorted(self.json["targets"], key=lambda c: (not c["isStage"], c["layerOrder"])):
            self.cibles.append(Cible(self, c, classes))
        # On part de « tout est nombre » et on retire ce qui ne l'est pas,
        # jusqu'à ce que plus rien ne change.
        change = True
        while change:
            change = False
            self.problemes = []
            for c in self.cibles:
                change |= c.analyser()

    def degrader(self, cle, type):
        ancien = self.types.get(cle, "nombre")
        nouveau = type if ancien == "nombre" else (ancien if ancien == type else "inconnu")
        self.types[cle] = nouveau
        return nouveau != ancien

    def python(self):
        r = self.reglages
        o = dict({"fencing": True, "miscLimits": True, "maxClones": 300}, **r["runtimeOptions"])
        options = "" if o["fencing"] else ", cloture=False"
        options += "" if o["miscLimits"] else ", limites=False"
        if o["maxClones"] != 300:
            n = o["maxClones"]
            options += ", clones_max=%d" % (min(n, 10 ** 9) if n is not None else 10 ** 9)
        if any(c.utilise(*SOURIS_UTILE) or c.json.get("draggable") or b"_mouse_" in json.dumps(c.blocs).encode()
               for c in self.cibles):
            options += ", souris=True"
        lignes = ['"""%s, traduit depuis les blocs par Marquis."""' % self.nom, "",
                  "from marquis import *", "",
                  "jeu = Jeu(%s, largeur=%d, hauteur=%d, images_par_seconde=%d%s)" % (
                      litteral_texte(self.nom), r["width"], r["height"], r["framerate"] or 60, options)]
        tempo = propre(self.cibles[0].json.get("tempo", 60) or 60)
        if tempo != 60 and any("music_" in b.get("opcode", "") for c in self.cibles for b in c.blocs.values() if isinstance(b, dict)):
            lignes.append("jeu.tempo = %s" % tempo)
        globales = self.cibles[0].declarations()
        if globales:
            lignes += ["", "# Variables pour tous les sprites"] + globales
        gardees = [self.variables[self.cibles[0].classe, "variables", i][4:]
                   for i, v in self.cibles[0].json["variables"].items() if v[2:3] == [True] or v[0].startswith("☁")]
        if gardees:
            lignes += ["", "# Les variables nuage gardent leur valeur d'une partie à l'autre"]
            lignes += ["jeu.conserver(%s)" % ", ".join(litteral_texte(n) for n in gardees)]
        classes = [c.python() for c in self.cibles]
        lignes += self._touches_manettes(["\n".join(c) for c in classes])
        for c in classes:
            lignes += ["", ""] + c
        lignes += self._afficheurs()
        lignes += ["", "", 'if __name__ == "__main__":',
                   "    jeu.lancer([%s], __file__)" % ", ".join(c.classe for c in self.cibles)]
        if self.problemes and not self.analyse:
            python = all(" : Python" in p for p in self.problemes)
            raise ErreurTraduction(("À corriger dans un bloc Python :\n" if python else "Je ne sais pas encore traduire :\n") + "\n".join(
                "  - " + p for p in dict.fromkeys(self.problemes)))
        return "\n".join(l if l.strip() else "" for l in lignes) + "\n"

    def _touches_manettes(self, classes):
        """Quelle touche du clavier chaque bouton de manette enfonce. Un projet
        qui a déjà des blocs de manette n'en reçoit pas, sauf s'il le demande
        avec un commentaire « Manettes »."""
        manettes = {1: {}, 2: {}}
        code = "\n".join(classes)
        if "jeu.joueur(" not in code and "jeu.manette(" not in code:
            manettes = self._deviner_manettes(classes)
        for cible in self.json["targets"]:
            for c in cible.get("comments", {}).values():
                lignes = c["text"].strip().split("\n")
                if lignes[0].strip(" :").lower() == "manettes":
                    for ligne in filter(str.strip, lignes[1:]):
                        self._regler_manette(manettes, ligne)
        manettes = {j: {b: t[0] if len(t) == 1 else t for b, t in m.items() if t} for j, m in manettes.items()}
        if not any(manettes.values()):
            return []
        return ["", "# Les touches que les boutons de chaque manette enfoncent", "jeu.touches_manettes = {"] + [
            "    %d: {%s}," % (j, ", ".join("%s: %s" % (litteral_texte(b), json.dumps(t, ensure_ascii=False)) for b, t in m.items()))
            for j, m in manettes.items() if m] + ["}"]

    @staticmethod
    def _deviner_manettes(classes):
        trouvees = [re.findall(r'(?:jeu\.clavier|@quand_touche)\("((?:[^"\\]|\\.)*)"\)|jeu\.(souris_enfoncee)', c) for c in classes]
        trouvees = [[t or "clic" for t, _ in l] for l in trouvees]
        toutes = [t for l in trouvees for t in l]
        fleches = dict(zip(SENS, SENS))
        lettres = dict(zip(SENS, "wsad" if "w" in toutes or "a" in toutes else "zsqd"))
        # Il faut au moins deux lettres de direction : « z » seul est un bouton.
        if len(set(lettres.values()) & set(toutes)) < 2:
            lettres = {}
        a_fleches, a_lettres = (any(t in toutes for t in d.values()) for d in (fleches, lettres))
        # Flèches et lettres dans le même sprite : un seul joueur, qui a le choix.
        ensemble = any(set(l) & set(SENS) and set(l) & set(lettres.values()) for l in trouvees)
        deux = a_fleches and a_lettres and not ensemble
        manettes = {1: {}, 2: {}}
        for sens in SENS:
            manettes[1][sens] = [t for t in (fleches[sens], None if deux else lettres.get(sens)) if t in toutes]
            manettes[2][sens] = [t for t in (lettres.get(sens),) if deux and t in toutes]
        actions = [t for t in dict.fromkeys(toutes) if t not in SENS and t not in lettres.values() and t != "toutes"]
        actions.sort(key=toutes.count, reverse=True)
        for joueur in (1, 2):
            siennes = [t for t in actions if (deux and t in "fgrtqe12") == (joueur == 2)]
            libres = list(BOUTONS)
            if "entrée" in siennes:
                manettes[joueur]["Start"] = ["entrée"]
                libres.remove("Start")
                siennes.remove("entrée")
            manettes[joueur].update((b, [t]) for b, t in zip(libres, siennes))
        if manettes[1] == dict.fromkeys(SENS, []) and "toutes" in toutes:
            manettes[1]["A"] = ["espace"]
        return manettes

    def _regler_manette(self, manettes, ligne):
        """« joueur 1, A : espace ». « rien » libère le bouton."""
        m = re.match(r"\s*(?:joueur\s*([1-4])\s*,?\s*)?(\w+)\s*[:=]\s*(.+?)\s*$", ligne, re.I)
        bouton = m and next((b for b in SENS + BOUTONS if b.lower() == m.group(2).lower()), None)
        touches = [TOUCHES.get(t.strip().lower(), t.strip().lower()) for t in m.group(3).split(" et ")] if m else []
        if not bouton or any(t not in ("rien", "clic") and marquis._code_touche(t) is None for t in touches):
            self.problemes.append("réglage de manette « %s » (exemple : joueur 1, A : espace)" % ligne.strip())
            return
        manettes.setdefault(int(m.group(1) or 1), {})[bouton] = [t for t in touches if t != "rien"]

    def _afficheurs(self):
        """Les variables et les listes montrées à l'écran."""
        faits = {}
        for m in self.json.get("monitors", []):
            sprite = m.get("spriteName")
            c = next((c for c in self.cibles if c.nom == sprite), self.cibles[0]) if sprite else self.cibles[0]
            champ = [(m.get("params") or {}).get("LIST" if m["mode"] == "list" else "VARIABLE", ""), m["id"]]
            if m["opcode"] in ("data_variable", "data_listcontents"):
                genre = "lists" if m["mode"] == "list" else "variables"
                cle = c.cle(genre, *champ)
                if cle is None:
                    continue
                nom, valeur = c.etiquette(champ, genre), self.variables[cle]
            elif m["opcode"] in VALEURS and "{" not in VALEURS[m["opcode"]][0]:
                nom, valeur = AFFICHES.get(m["opcode"], m["opcode"]), VALEURS[m["opcode"]][0]
                if sprite:
                    nom = "%s: %s" % (sprite, nom)
                if m["opcode"] == "sensing_timer":
                    valeur = "round(jeu.chrono, 3)"
            else:
                if m.get("visible"):
                    self.problemes.append("valeur affichée à l'écran (%s)" % m["opcode"])
                continue
            options = "" if m.get("visible") else ", visible=False"
            if m["mode"] == "large":
                options += ", grand=True"
            if m["mode"] == "list":
                options += ", taille=(%d, %d)" % (m.get("width") or 100, m.get("height") or 200)
            # Scratch garde la place des afficheurs comme si la scène était en 480 par 360.
            x, y = [5 if m.get(k) is None else min(max(m[k] + (self.reglages[d] - t) / 2, 0), self.reglages[d])
                    for k, d, t in (("x", "width", 480), ("y", "height", 360))]
            faits[nom] = (valeur, c, x, y, options)
        for c in self.cibles:
            for genre, champ, ops in (("variables", "VARIABLE", ("data_showvariable", "data_hidevariable")),
                                      ("lists", "LIST", ("data_showlist", "data_hidelist"))):
                for b in c.utilise(*ops):
                    f = b["fields"][champ]
                    y = 5 + 27 * len(faits)
                    faits.setdefault(c.etiquette(f, genre), (
                        self.variables[c.cle(genre, *f)], c, 5, y, ", visible=False"))
        # Une variable jamais montrée n'a pas besoin d'afficheur.
        montrables = {c.etiquette(b["fields"][f], g) for c in self.cibles for op, g, f in (
            ("data_showvariable", "variables", "VARIABLE"), ("data_showlist", "lists", "LIST")) for b in c.utilise(op)}
        faits = {n: f for n, f in faits.items() if "visible=False" not in f[4] or n in montrables}
        if not faits:
            return []
        return ["", "", "jeu.afficheurs = ["] + [
            "    Afficheur(%s, lambda: %s, x=%d, y=%d%s)," % (
                litteral_texte(n), v.replace("self.", "jeu.sprite(%s)." % litteral_texte(c.nom)), x, y, o)
            for n, (v, c, x, y, o) in faits.items()] + ["]"]

    def exporter(self, sortie):
        code = self.python()  # d'abord : rien n'est écrit si la traduction échoue
        nom = nom_de_fichier(self.nom, {"marquis", "mes_jeux"})
        dossier = os.path.join(sortie, nom)
        for sous in ("images", "sons"):
            os.makedirs(os.path.join(dossier, sous), exist_ok=True)
        for c in self.cibles:
            c.exporter_medias(dossier)
        # Les modèles 3D importés (extension/marquis.js), que les blocs nomment sans « .glb ».
        modeles = self.json.get("extensionStorage", {}).get("marquis", {}).get("modeles", {})
        for n, contenu in modeles.items() if SCENE3D.search(code) else ():
            os.makedirs(os.path.join(dossier, "modeles"), exist_ok=True)
            with open(os.path.join(dossier, "modeles", re.sub(r'[\\/:*?"<>|]', "_", n) + ".glb"), "wb") as f:
                f.write(base64.b64decode(contenu))
        shutil.copyfile(MOTEUR, os.path.join(dossier, "marquis.py"))
        musique = os.path.join(os.path.dirname(MOTEUR), "musique.zip")
        if MUSIQUE.search(code) and os.path.exists(musique):  # une page web l'ajoute elle-même
            shutil.copyfile(musique, os.path.join(dossier, "musique.zip"))
        with open(os.path.join(os.path.dirname(MOTEUR), "lancer"), encoding="utf-8") as f:
            ecrire(os.path.join(dossier, "lancer"), f.read())
        ancien = os.path.join(dossier, "lancer.sh")  # son nom d'avant, que RetroPie montrait dans son menu
        if os.path.exists(ancien):
            os.remove(ancien)
        ecrire(os.path.join(dossier, nom + ".py"), code)
        lanceur = os.path.join(sortie, nom + ".sh")
        ecrire(lanceur, LANCEUR.format(nom=nom))
        os.chmod(lanceur, 0o755)
        ajouter_menu(sortie)
        return os.path.join(dossier, nom + ".py")


def ajouter_menu(sortie):
    """Le menu commun de tous les jeux du dossier : mes_jeux.sh."""
    moteur, dossier = os.path.dirname(MOTEUR), os.path.join(sortie, "mes_jeux")
    os.makedirs(dossier, exist_ok=True)
    for nom in ("mes_jeux.py", "marquis.py", "lancer"):
        with open(os.path.join(moteur, nom), encoding="utf-8") as f:
            ecrire(os.path.join(dossier, nom), f.read())
    ecrire(os.path.join(sortie, "mes_jeux.sh"), LANCEUR.format(nom="mes_jeux"))
    os.chmod(os.path.join(sortie, "mes_jeux.sh"), 0o755)


MUSIQUE = re.compile(r"\b(note|tambour|jouer_avec)\(")  # aussi dans web/jeu.html et outils/editeur-python/src/projets.js
SCENE3D = re.compile(r"\b(scene3d|objet3d)\b")  # la vraie 3D, comme dans web/jeu.html

LANCEUR = """#!/bin/bash
# Lanceur RetroPie. En cas de problème : {nom}/journal.txt
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*)
  echo "Ce fichier est pour le RetroPie. Sur ce PC, double-clique sur tester.bat."
  read -r -p "Appuie sur Entrée pour fermer."
  exit 1
esac
bash "$(dirname "$0")/{nom}/lancer" {nom}
"""


def ecrire(chemin, texte):
    # Fins de ligne Unix même sous Windows : le Pi refuse un .sh avec des CRLF.
    with open(chemin, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte)


# Correspondances simples : opcode -> texte Python, type du résultat.
# {NOM} est une entrée lue comme nombre, {NOM!t} comme texte, {NOM!v} telle quelle.
VALEURS = {
    "motion_xposition": ("self.x", "nombre"), "motion_yposition": ("self.y", "nombre"),
    "motion_direction": ("self.direction", "nombre"), "looks_size": ("arrondir(self.taille)", "nombre"),
    "sound_volume": ("self.volume", "nombre"),
    "sensing_mousex": ("jeu.souris_x", "nombre"), "sensing_mousey": ("jeu.souris_y", "nombre"),
    "sensing_mousedown": ("jeu.souris_enfoncee", "booleen"), "sensing_answer": ("jeu.reponse", "texte"),
    "sensing_timer": ("jeu.chrono", "nombre"), "sensing_dayssince2000": ("jours_depuis_2000()", "nombre"),
    "sensing_username": ('""', "texte"),
    "sensing_touchingcolor": ("self.touche_couleur({COLOR!v})", "booleen"),
    "sensing_coloristouchingcolor": ("self.touche_couleur({COLOR2!v}, la_mienne={COLOR!v})", "booleen"),
    "operator_round": ("arrondir({NUM})", "nombre"), "operator_length": ("len({STRING!t})", "nombre"),
    "operator_letter_of": ("lettre({LETTER}, {STRING!v})", "texte"),
    "music_getTempo": ("jeu.tempo", "nombre"),
    "marquis_noteDuPiano": ("jeu.piano.note", "nombre"), "marquis_forceDuPiano": ("jeu.piano.force", "nombre"),
    "marquis_pianoEnfonce": ("jeu.piano.enfoncee({N})", "booleen"), "marquis_pianoBranche": ("jeu.piano.branche", "booleen"),
    "marquis_3dDistance": ("jeu.vue3d.distance_du_mur(self)", "nombre"),
    "marquis_3dTouche": ("self.objet3d.touche({SPRITE!c})", "booleen"), "marquis_3dAuSol": ("self.objet3d.au_sol()", "booleen"),
    "marquis_3dDuree": ("jeu.scene3d.duree_image", "nombre"), "marquis_3dDistanceVers": ("self.objet3d.distance({SPRITE!c})", "nombre"),
    "marquis_auSol": ("jeu.decor.au_sol(self)", "booleen"), "marquis_estTombe": ("jeu.decor.est_tombe(self)", "booleen"),
    "marquis_tuileA": ("jeu.decor.tuile_a({X}, {Y})", "texte"),
    "marquis_cameraX": ("jeu.camera.x", "nombre"), "marquis_cameraY": ("jeu.camera.y", "nombre"),
    "marquis_vitesseX": ("self.vx", "nombre"), "marquis_vitesseY": ("self.vy", "nombre"),
    "marquis_appuie": ("jeu.joueur({J!n}).appuie({B!c})", "booleen"),
    "operator_contains": ("contient({STRING1!v}, {STRING2!v})", "booleen"),
}
ACTIONS = {
    "motion_movesteps": "self.avancer({STEPS})", "motion_gotoxy": "self.aller_a({X}, {Y})",
    "motion_pointindirection": "self.direction = {DIRECTION}", "motion_ifonedgebounce": "self.rebondir_si_bord()",
    "motion_setx": "self.x = {X}", "motion_sety": "self.y = {Y}",
    "looks_say": "self.dire({MESSAGE!v})", "looks_think": "self.penser({MESSAGE!v})",
    "looks_show": "self.montrer()", "looks_hide": "self.cacher()", "looks_nextcostume": "self.costume += 1",
    "looks_nextbackdrop": "jeu.fond += 1", "looks_cleargraphiceffects": "self.annuler_effets()",
    "looks_setsizeto": "self.taille = {SIZE}",
    "sound_stopallsounds": "jeu.arreter_sons()", "sound_cleareffects": "self.annuler_effets_son()",
    "sound_setvolumeto": "self.volume = {VOLUME}",
    "sensing_resettimer": "jeu.remettre_chrono()", "control_delete_this_clone": "self.supprimer_ce_clone()",
    "pen_clear": "jeu.effacer_tout()", "pen_stamp": "self.tamponner()", "pen_penDown": "self.stylo_bas()",
    "pen_penUp": "self.stylo_haut()", "pen_setPenColorToColor": "self.couleur_stylo({COLOR!v})",
    "pen_setPenSizeTo": "self.taille_stylo = {SIZE}",
    "music_setInstrument": "self.instrument = {INSTRUMENT!m}", "music_setTempo": "jeu.tempo = {TEMPO}",
    "marquis_pianoJoue": "jeu.piano.jouer_avec(self)",
    "marquis_3dVoir": "jeu.vue3d.voir(self)", "marquis_3dArreter": "jeu.vue3d.arreter()",
    "marquis_3dFond": "jeu.scene3d.fond({COULEUR!v})",
    "marquis_3dBrouillard": "jeu.scene3d.brouillard({COULEUR!v}, {D}, {F})",
    "marquis_3dAmbiante": "jeu.scene3d.lumiere_ambiante({COULEUR!v}, {I})",
    "marquis_3dSoleil": "jeu.scene3d.lumiere_directionnelle({COULEUR!v}, {I}, {X}, {Y}, {Z})",
    "marquis_3dLampe": "self.objet3d.lumiere({COULEUR!v}, {I}, {P})",
    "marquis_3dGravite": "jeu.scene3d.gravite = {G}",
    "marquis_3dCamera": "jeu.scene3d.placer_camera({X}, {Y}, {Z}, vers=({VX}, {VY}, {VZ}))",
    "marquis_3dChamp": "jeu.scene3d.champ_de_vision = {D}",
    "marquis_3dSuivre": "jeu.scene3d.suivre(self, {D}, {H}, {MODE!c})",
    "marquis_3dGeometrie": "self.objet3d.geometrie({FORME!c}, {L}, {H}, {P})",
    "marquis_3dModele": "self.objet3d.modele({NOM!c})",
    "marquis_3dPosition": "self.objet3d.position = {X}, {Y}, {Z}",
    "marquis_3dDeplacer": "self.objet3d.deplacer({X}, {Y}, {Z}, {REPERE!c})",
    "marquis_3dRotation": "self.objet3d.rotation = {X}, {Y}, {Z}",
    "marquis_3dTourner": "self.objet3d.tourner({AXE!c}, {D}, {REPERE!c})",
    "marquis_3dEchelle": "self.objet3d.echelle = {X}, {Y}, {Z}",
    "marquis_3dRegarder": "self.objet3d.regarder({SPRITE!c}, {COMMENT!c})",
    "marquis_3dCommeLui": "self.objet3d.se_placer_comme({SPRITE!c})",
    "marquis_3dAttacher": "self.objet3d.attacher({SPRITE!c})",
    "marquis_3dDetacher": "self.objet3d.detacher()",
    "marquis_3dCouleur": "self.objet3d.couleur({COULEUR!v})",
    "marquis_3dMateriau": "self.objet3d.materiau(rugosite={R}, metal={M}, opacite={O})",
    "marquis_3dEmission": "self.objet3d.emission({COULEUR!v}, {I})",
    "marquis_3dShader": "self.objet3d.shader({NOM!c})",
    "marquis_3dShaderFragments": "self.objet3d.shader({CODE!s})",
    "marquis_3dShaderSommets": "self.objet3d.shader_sommets({CODE!s})",
    "marquis_3dCorps": "self.objet3d.corps_rigide({GENRE!c}, masse={M}, rotation={ROTATION!c})",
    "marquis_3dCollisionneur": "self.objet3d.collisionneur({FORME!c})",
    "marquis_3dSurface": "self.objet3d.surface(rebond={R}, friction={F})",
    "marquis_3dVitesse": "self.objet3d.vitesse = {X}, {Y}, {Z}",
    "marquis_3dAvancer": "self.objet3d.avancer({V})",
    "marquis_3dSauter": "self.objet3d.sauter({V})",
    "marquis_3dImpulsion": "self.objet3d.impulsion({X}, {Y}, {Z}, {REPERE!c})",
    "marquis_3dForce": "self.objet3d.force({X}, {Y}, {Z}, {REPERE!c})",
    "marquis_3dExploser": "self.objet3d.exploser({F}, {R})",
    "marquis_3dJet": "self.objet3d.jet({X}, {Y}, {Z}, ouverture={A}, gravite={G}, melange={MELANGE!c})",
    "marquis_3dParticules": "self.objet3d.particules({N}, {COULEUR!v}, taille={T}, vitesse={V}, duree={S})",
    "marquis_3dSon": "self.objet3d.portee_du_son = {P}",
    "marquis_3dAnimation": "self.objet3d.animation({NOM!t}, {COMMENT!c}, {F})",
    "marquis_sauter": "jeu.decor.sauter(self, {V})", "marquis_tomber": "jeu.decor.tomber(self, {G})",
    "marquis_enleverDecor": "jeu.decor.enlever()",
    "marquis_monde": "jeu.camera.monde({L}, {H})", "marquis_placerCamera": "jeu.camera.placer({X}, {Y})",
    "marquis_suivre": "jeu.camera.suivre(self)",
    "marquis_mettreVitesse": "self.vx, self.vy = {X}, {Y}",
    "marquis_propulser": "self.propulser({V}, {D})", "marquis_bouger": "self.bouger()",
    "marquis_rebondir": "self.rebondir({COTE!c}, {P})", "marquis_animer": "self.animer({NOM!t}, {IPS})",
}
REGLAGES_SON = {"sound_setvolumeto", "sound_changevolumeby", "sound_seteffectto", "sound_changeeffectby"}
# Ces actions prennent du temps : elles s'écrivent avec `yield`.
ATTENTES = {
    "control_wait": "yield attendre({DURATION})", "motion_glidesecstoxy": "yield from self.glisser({SECS}, {X}, {Y})",
    "looks_sayforsecs": "yield from self.dire_pendant({MESSAGE!v}, {SECS})",
    "looks_thinkforsecs": "yield from self.penser_pendant({MESSAGE!v}, {SECS})",
    "music_playDrumForBeats": "yield from self.tambour({DRUM!m}, {BEATS})",
    "music_playNoteForBeats": "yield from self.note({NOTE}, {BEATS})",
    "music_restForBeats": "yield from self.silence({BEATS})",
    "marquis_animerUneFois": "yield from self.animer_une_fois({NOM!t}, {IPS})",
    "sensing_askandwait": "yield from self.demander({QUESTION!v})",
}
CHANGEMENTS = {
    "music_changeTempo": ("jeu.tempo", "TEMPO", "+"),
    "motion_changexby": ("self.x", "DX", "+"), "motion_changeyby": ("self.y", "DY", "+"),
    "motion_turnright": ("self.direction", "DEGREES", "+"), "motion_turnleft": ("self.direction", "DEGREES", "-"),
    "looks_changesizeby": ("self.taille", "CHANGE", "+"), "sound_changevolumeby": ("self.volume", "VOLUME", "+"),
    "marquis_gravite": ("self.vy", "G", "-"),
    "pen_changePenSizeBy": ("self.taille_stylo", "SIZE", "+"),
}
# Les numéros des vieux blocs de Scratch 2, vers ceux d'aujourd'hui.
INSTRUMENTS_MIDI = [1, 1, 1, 1, 2, 2, 4, 4, 17, 17, 17, 16, 19, 16, 17, 17, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 5, 5, 5,
    5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 8, 8, 8, 8, 8, 7, 8, 19, 8, 8, 8, 8, 15, 15, 15, 19, 9, 9, 9, 9, 9, 9, 9, 9,
    11, 11, 11, 11, 14, 14, 14, 10, 12, 12, 13, 13, 13, 13, 12, 12, 20, 20, 20, 20, 20, 20, 20, 20, 21, 21, 21,
    21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 4, 4, 4, 4, 17, 14, 8, 10, 17, 17, 18, 19, 1, 1, 1, 1, 21,
    21, 21, 21, 21, 21, 21, 21]
TAMBOURS_MIDI = [2, 2, 3, 1, 8, 1, 2, 6, 2, 6, 2, 5, 2, 2, 4, 2, 5, 4, 5, 7, 4, 11, 4, 17, 5, 13, 13, 14, 14, 14,
    13, 13, 11, 11, 15, 15, 18, 18, 16, 16, 9, 10, 10, 18, 18, 12, 12]
EFFETS = {"COLOR": "couleur", "FISHEYE": "fisheye", "WHIRL": "tournoyer", "PIXELATE": "pixelisation",
          "MOSAIC": "mosaïque", "BRIGHTNESS": "luminosité", "GHOST": "fantôme",
          "PITCH": "hauteur", "PAN": "gauche-droite"}
STYLO = {"color": "teinte", "saturation": "saturation", "brightness": "luminosité", "transparency": "transparence"}
ROTATIONS = {"all around": "libre", "left-right": "gauche-droite", "don't rotate": "fixe"}
MATHS = {"abs": "abs(%s)", "floor": "plancher(%s)", "ceiling": "plafond(%s)", "sqrt": "racine(%s)",
         "sin": "sinus(%s)", "cos": "cosinus(%s)", "tan": "tangente(%s)", "asin": "arcsinus(%s)",
         "acos": "arccosinus(%s)", "atan": "arctangente(%s)", "ln": "ln(%s)", "log": "log10(%s)",
         "e ^": "exponentielle(%s)", "10 ^": "dix_puissance(%s)"}
DATES = {"YEAR": "année", "MONTH": "mois", "DATE": "jour", "HOUR": "heure", "MINUTE": "minute",
         "SECOND": "seconde", "DAYOFWEEK": "jour de la semaine"}
SPECIAUX = {"_mouse_": "SOURIS", "_edge_": "BORD", "_random_": "AU_HASARD"}
PROPRIETES = {"x position": "x", "y position": "y", "direction": "direction", "costume #": "costume",
              "costume name": "nom_costume", "size": "taille", "volume": "volume",
              "backdrop #": "costume", "backdrop name": "nom_costume"}
AFFICHES = {"sensing_timer": "chronomètre", "sensing_answer": "réponse", "sensing_mousex": "souris x",
            "sensing_mousey": "souris y", "motion_xposition": "abscisse x", "motion_yposition": "ordonnée y",
            "motion_direction": "direction", "looks_size": "taille", "sound_volume": "volume",
            "music_getTempo": "tempo", "sensing_username": "nom d'utilisateur", "sensing_dayssince2000": "jours depuis 2000",
            "sensing_mousedown": "souris pressée ?"}
SOURIS_UTILE = {"sensing_mousex", "sensing_mousey", "sensing_mousedown", "event_whenthisspriteclicked",
                "event_whenstageclicked"}


class Cible:
    """Un sprite ou la scène."""

    def __init__(self, projet, cible, classes):
        self.projet, self.json, self.blocs = projet, cible, cible["blocks"]
        self.scene = cible["isStage"]
        self.nom = cible["name"]
        self.classe = nom_de_classe("Fond" if self.scene else self.nom, classes)
        # Une variable ne doit pas cacher une méthode du moteur.
        self.pris = set(dir(marquis.Sprite(marquis.Jeu()))) | {"nom", "jeu", "_scripts"}
        self.donnees = {}  # nom Scratch ou identifiant -> clé dans projet.variables
        pris = projet.pris_jeu if self.scene else self.pris
        for genre in ("variables", "lists"):
            for i, v in cible.get(genre, {}).items():
                self._declarer(genre, i, v, pris)
        for b in self.blocs.values():
            if isinstance(b, list):
                continue
            for genre, champ in (("variables", "VARIABLE"), ("lists", "LIST")):
                if champ in b["fields"]:
                    self._assurer(genre, b["fields"][champ][0], (b["fields"][champ] + [None])[1], pris)
            for e in b["inputs"].values():
                for v in e[1:]:
                    if isinstance(v, list) and v[0] in (12, 13):
                        self._assurer("lists" if v[0] == 13 else "variables", v[1], v[2], pris)
        self.procedures, self.variantes = {}, {}
        for i, b in self._tetes("procedures_definition", "procedures_definition_return"):
            m = self.blocs[b["inputs"]["custom_block"][1]]["mutation"]
            if m["proccode"] in self.procedures:
                continue  # Scratch garde la première définition
            params = set(marquis.__all__) | {"self", "jeu"} | set(dir(builtins))
            nom = identifiant(re.sub(r"%[sbn]", " ", m["proccode"]).strip(), self.pris)
            self.procedures[m["proccode"]] = {
                "nom": nom, "ids": json.loads(m["argumentids"]), "definition": i,
                "rapide": m.get("warp") in ("true", True),
                "params": {n: identifiant(n, params) for n in json.loads(m["argumentnames"])}}
        self.params, self.proc, self.rapide, self.cede, self.rend = {}, None, False, False, False
        self.fichiers = {}
        self._nommer_medias()

    # --- variables
    def _declarer(self, genre, i, v, pris):
        cle = (self.classe, genre, i)
        self.projet.variables[cle] = ("jeu." if self.scene else "self.") + identifiant(v[0], pris)
        self.donnees[genre, i] = cle
        self.donnees.setdefault((genre, v[0], "nom"), cle)
        if genre == "variables":
            self.projet.degrader(cle, litteral(v[1]).type)

    def _assurer(self, genre, nom, i, pris):
        """Comme Scratch, crée la variable qu'un bloc utilise mais qui n'existe plus."""
        if self.cle(genre, nom, i) is None:
            self.json.setdefault(genre, {})[i or nom] = [nom, [] if genre == "lists" else 0]
            self._declarer(genre, i or nom, self.json[genre][i or nom], pris)

    def cle(self, genre, nom, i):
        """La variable du sprite, ou celle de tous les sprites."""
        endroits = [self.donnees, self.projet.cibles[0].donnees if self.projet.cibles else {}]
        for k in ((genre, i), (genre, nom, "nom")):
            for d in endroits:
                if k in d:
                    return d[k]
        return None

    def variable(self, champ):
        return self.cle("variables", champ[0], (champ + [None])[1])

    def liste(self, champ):
        return self.projet.variables[self.cle("lists", champ[0], (champ + [None])[1])]

    def etiquette(self, champ, genre):
        """Le nom que Scratch met à côté de la valeur affichée."""
        cle = self.cle(genre, champ[0], (champ + [None])[1])
        return champ[0] if cle[0] == self.projet.cibles[0].classe else "%s: %s" % (self.nom, champ[0])

    def _tetes(self, *opcodes):
        return [(i, b) for i, b in self.blocs.items()
                if isinstance(b, dict) and b.get("topLevel") and b["opcode"] in opcodes]

    def utilise(self, *opcodes):
        return [b for b in self.blocs.values() if isinstance(b, dict) and b["opcode"] in opcodes]

    def probleme(self, quoi):
        self.projet.problemes.append("%s : %s" % (self.nom, quoi))

    # --- entrées des blocs
    def entree(self, b, nom, defaut=0):
        e = b["inputs"].get(nom)
        if not e or e[1] is None:
            return litteral(defaut)
        v = e[1]
        if isinstance(v, list):
            if v[0] == 12:
                cle = self.cle("variables", v[1], v[2])
                return Code(self.projet.variables[cle], self.projet.types[cle])
            if v[0] == 13:
                return Code("str(%s)" % self.liste(v[1:3]), "texte")
            if v[0] in (9, 11):
                return Code(litteral_texte(v[1]), "texte")
            return litteral(v[1])
        return self.expression(self.blocs[v])

    def num(self, b, nom, priorite=ATOME):
        return en_nombre(self.entree(b, nom)).dans(priorite)

    def txt(self, b, nom):
        c = self.entree(b, nom, "")
        return c.texte if c.type == "texte" else "texte(%s)" % c.texte

    def condition(self, b, nom):
        c = self.entree(b, nom, False)
        return c if c.type == "booleen" else Code("vrai(%s)" % c.texte, "booleen")

    def menu(self, b, nom):
        """Valeur fixe d'un menu, ou None si un bloc a été déposé dedans."""
        e = b["inputs"].get(nom)
        d = self.blocs.get(e[1]) if e and isinstance(e[1], str) else None
        if d and d["shadow"] and d["fields"]:
            return next(iter(d["fields"].values()))[0]
        return None

    def choix(self, b, nom, noms=None):
        """Le code Python d'un menu, fixe ou calculé."""
        m = self.menu(b, nom)
        if m is None:
            return self.entree(b, nom, "").texte
        return SPECIAUX.get(m) or litteral_texte((noms or {}).get(m, m))

    def remplir(self, modele, b):
        def remplacer(m):
            nom, genre = m.group(1), m.group(2)
            if genre in ("c", "n"):  # le choix d'un menu : un texte ou un nombre
                v = b["fields"][nom][0]
                return litteral_texte(v) if genre == "c" else str(int(v))
            if genre == "s":  # du code GLSL, sur plusieurs lignes
                v = self.entree(b, nom, "")
                t = v.valeur if v.type == "texte" else None
                if t and "\n" in t and "\\" not in t and '"""' not in t:
                    return '"""\n%s\n"""' % t.strip("\n")
                return v.texte
            if genre == "m":  # un numéro choisi dans un menu, ou calculé
                m = self.menu(b, nom)
                return self.num(b, nom, 0) if m is None else str(propre(marquis.nombre(m)))
            if genre == "t":
                return self.txt(b, nom)
            return self.entree(b, nom, "").texte if genre == "v" else self.num(b, nom, 0)
        return re.sub(r"\{(\w+)(?:!(\w))?\}", remplacer, modele)

    # --- expressions
    def expression(self, b):
        op = b["opcode"]
        if op == "note":
            return litteral(b["fields"]["NOTE"][0])
        if op in VALEURS:
            modele, type = VALEURS[op]
            return Code(self.remplir(modele, b), type)
        deux = {"operator_add": ("+", SOMME), "operator_subtract": ("-", SOMME),
                "operator_multiply": ("*", PRODUIT)}
        if op in deux:
            signe, p = deux[op]
            gauche, droite = self.num(b, "NUM1", p), en_nombre(self.entree(b, "NUM2"))
            # a * (b / c) garde ses parenthèses, a * b * c n'en a pas besoin.
            serre = signe == "-" or signe == "*" and re.search("[/%]", droite.texte)
            droite = droite.dans(p + 1 if serre else p)
            if signe == "-" and gauche == "0":
                return Code("-" + self.num(b, "NUM2", MOINS), "nombre", MOINS)
            return Code("%s %s %s" % (gauche, signe, droite), "nombre", p)
        if op in ("operator_divide", "operator_mod"):
            bas = self.num(b, "NUM2", MOINS)
            signe, fonction = ("/", "diviser") if op == "operator_divide" else ("%", "modulo")
            if re.fullmatch(r"-?\d+(\.\d+)?", bas) and float(bas):
                return Code("%s %s %s" % (self.num(b, "NUM1", PRODUIT), signe, bas), "nombre", PRODUIT)
            return Code("%s(%s, %s)" % (fonction, self.num(b, "NUM1", 0), self.num(b, "NUM2", 0)), "nombre")
        if op == "operator_random":
            # « 1.0 » écrit avec un point demande des décimales.
            bouts = [b["inputs"].get(n, [0, None])[1] for n in ("FROM", "TO")]
            point = any(isinstance(v, list) and v[0] <= 10 and "." in str(v[1]) for v in bouts)
            return Code("hasard(%s, %s%s)" % (self.num(b, "FROM", 0), self.num(b, "TO", 0),
                                              ", decimales=True" if point else ""), "nombre")
        if op in ("operator_gt", "operator_lt", "operator_equals"):
            signe, fonction = {"operator_gt": (">", "plus_grand"), "operator_lt": ("<", "plus_petit"),
                               "operator_equals": ("==", "egal")}[op]
            g, d = self.entree(b, "OPERAND1", ""), self.entree(b, "OPERAND2", "")
            if g.type == d.type == "nombre":
                return Code("%s %s %s" % (g.dans(SOMME), signe, d.dans(SOMME)), "booleen", COMPARE,
                            (g.dans(SOMME), signe, d.dans(SOMME)))
            return Code("%s(%s, %s)" % (fonction, g.texte, d.texte), "booleen")
        if op in ("operator_and", "operator_or"):
            mot, p = ("and", ET) if op == "operator_and" else ("or", OU)
            return Code("%s %s %s" % (self.condition(b, "OPERAND1").dans(p), mot,
                                      self.condition(b, "OPERAND2").dans(p)), "booleen", p)
        if op == "operator_not":
            return self.negation(self.condition(b, "OPERAND"))
        if op == "operator_join":
            return Code("%s + %s" % (self.txt(b, "STRING1"), self.txt(b, "STRING2")), "texte", SOMME)
        if op == "operator_mathop" and b["fields"]["OPERATOR"][0] in MATHS:
            return Code(MATHS[b["fields"]["OPERATOR"][0]] % self.num(b, "NUM", 0), "nombre")
        if op == "marquis_3dValeur":
            quoi, _, axe = b["fields"]["QUOI"][0].partition(" ")
            if len(axe) == 1:
                return Code("self.objet3d.%s" % axe if quoi == "position" else "self.objet3d.%s[%d]" % (quoi, "xyz".index(axe)), "nombre")
            return Code("self.objet3d." + {"vitesse": "rapidite", "force": "choc"}.get(quoi, "obstacle_devant()"), "nombre")
        if op == "looks_costumenumbername":
            return Code("self.costume", "nombre") if b["fields"]["NUMBER_NAME"][0] == "number" \
                else Code("self.nom_costume", "texte")
        if op == "looks_backdropnumbername":
            return Code("jeu.fond", "nombre") if b["fields"]["NUMBER_NAME"][0] == "number" \
                else Code("jeu.nom_fond", "texte")
        if op in ("argument_reporter_string_number", "argument_reporter_boolean"):
            nom = b["fields"]["VALUE"][0]
            if nom in self.params:
                return Code(self.params[nom], self.projet.types.get((id(self), self.proc, nom), "nombre"))
            if op == "argument_reporter_boolean":
                return litteral(nom.lower() in ("is compiled?", "is turbowarp?"))
            return litteral(0)
        if op == "sensing_touchingobject":
            return Code("self.touche(%s)" % self.choix(b, "TOUCHINGOBJECTMENU"), "booleen")
        if op == "sensing_distanceto":
            return Code("self.distance(%s)" % self.choix(b, "DISTANCETOMENU"), "nombre")
        if op == "sensing_keypressed":
            return Code("jeu.clavier(%s)" % self.choix(b, "KEY_OPTION", TOUCHES), "booleen")
        if op == "sensing_current" and b["fields"]["CURRENTMENU"][0] in DATES:
            return Code("maintenant(%s)" % litteral_texte(DATES[b["fields"]["CURRENTMENU"][0]]), "nombre")
        if op == "sensing_of":
            return self._propriete_de(b)
        if op.startswith("data_") and "LIST" in b["fields"]:
            nom = self.liste(b["fields"]["LIST"])
            if op == "data_itemoflist":
                return Code("%s.element(%s)" % (nom, self.entree(b, "INDEX").texte))
            if op == "data_itemnumoflist":
                return Code("%s.position(%s)" % (nom, self.entree(b, "ITEM", "").texte), "nombre")
            if op == "data_lengthoflist":
                return Code("len(%s)" % nom, "nombre")
            if op == "data_listcontainsitem":
                return Code("%s.contient(%s)" % (nom, self.entree(b, "ITEM", "").texte), "booleen")
            if op == "data_listcontents":
                return Code("str(%s)" % nom, "texte")
        if op == "data_variable":
            cle = self.variable(b["fields"]["VARIABLE"])
            return Code(self.projet.variables[cle], self.projet.types[cle])
        if op == "procedures_call":
            appel, attend = self._appel(b)
            return Code("(yield from %s)" % appel if attend else appel) if appel else litteral("")
        if op in ("marquis_pythonValeur", "marquis_pythonTest"):
            return self._valeur_python(b)
        if op in ("Gamepad_buttonDown", "Gamepad_axisValue"):
            quoi, manette = self.menu(b, "b"), self.menu(b, "i")
            if quoi and manette:
                quoi = '"tous"' if quoi == "any" else quoi
                manette = '"toutes"' if manette == "any" else manette
                if op == "Gamepad_buttonDown":
                    return Code("jeu.manette(%s).bouton(%s)" % (manette, quoi), "booleen")
                return Code("jeu.manette(%s).axe(%s)" % (manette, quoi), "nombre")
        self.probleme("bloc %s" % op)
        return litteral(0)

    def _propriete_de(self, b):
        objet, quoi = self.menu(b, "OBJECT"), b["fields"]["PROPERTY"][0]
        autre = next((c for c in self.projet.cibles if (c.scene if objet == "_stage_" else c.nom == objet)), None)
        if objet is None:
            self.probleme("bloc sensing_of avec un bloc dans le menu")
            return litteral(0)
        if autre is None:
            return litteral(0)
        d = autre.donnees.get(("variables", quoi, "nom"))
        if quoi in PROPRIETES and (d is None or not autre.scene):
            return Code("jeu.sprite(%s).%s" % (litteral_texte(autre.nom), PROPRIETES[quoi]),
                        "texte" if quoi.endswith("name") else "nombre")
        if d is None:
            return litteral(0)
        nom = self.projet.variables[d]
        return Code(nom if autre.scene else "jeu.sprite(%s).%s" % (litteral_texte(autre.nom), nom[5:]),
                    self.projet.types[d])

    def negation(self, c):
        if c.texte in ("True", "False"):
            return litteral(c.texte == "False")
        if c.texte.startswith("not ") and c.priorite == NON:
            return Code(c.texte[4:], "booleen", COMPARE)
        if c.compare:
            g, signe, d = c.compare
            return Code("%s %s %s" % (g, INVERSE[signe], d), "booleen", COMPARE)
        return Code("not " + c.dans(NON), "booleen", NON)

    # --- piles de blocs
    def pile(self, i):
        lignes = []
        while i:
            b = self.blocs[i]
            lignes += self.instruction(b)
            i = b["next"]
        return lignes

    def corps(self, b, nom="SUBSTACK"):
        e = b["inputs"].get(nom)
        return self.pile(e[1]) if e and e[1] else []

    def attente(self, *lignes):
        """Des lignes avec `yield` : l'appelant devra faire `yield from`."""
        self.cede = True
        return list(lignes)

    def tour(self, sans_fin):
        """La fin d'un tour de boucle. Dans un bloc « sans rafraîchir l'écran »,
        on continue tout de suite, sauf si la boucle s'éternise."""
        if not self.rapide:
            return self.attente("yield")
        return self.attente("if jeu.trop_long():", "    yield") if sans_fin else []

    def instruction(self, b):
        lignes = self._instruction(b)
        # Scratch prend une image pour régler un son, sauf quand ses limites sont levées.
        if b["opcode"] in REGLAGES_SON and not self.rapide and self.projet.reglages["runtimeOptions"].get("miscLimits", True):
            lignes = lignes + self.attente("yield IMAGE_SUIVANTE")
        return lignes

    def _instruction(self, b):
        op = b["opcode"]
        bloc = lambda tete, corps: [tete] + ["    " + l for l in corps or ["pass"]]
        if op in ACTIONS:
            return [self.remplir(ACTIONS[op], b)]
        if op in ATTENTES:
            return self.attente(self.remplir(ATTENTES[op], b))
        if op in CHANGEMENTS:
            nom, entree, signe = CHANGEMENTS[op]
            return [augmenter(nom, self.num(b, entree, MOINS if signe == "-" else 0), signe)]
        if op == "marquis_ajouterVitesse":
            v = [(n, self.num(b, e, 0)) for n, e in (("self.vx", "X"), ("self.vy", "Y"))]
            return [augmenter(n, x) for n, x in v if x != "0"]
        if op in ("data_setvariableto", "data_changevariableby"):
            cle = self.variable(b["fields"]["VARIABLE"])
            nom = self.projet.variables[cle]
            if op == "data_setvariableto":
                v = self.entree(b, "VALUE", "")
                self.change |= self.projet.degrader(cle, v.type)
                return ["%s = %s" % (nom, v.texte)]
            if self.projet.types[cle] != "nombre":
                self.change |= self.projet.degrader(cle, "nombre")
                return ["%s = nombre(%s) + %s" % (nom, nom, self.num(b, "VALUE", SOMME))]
            return [augmenter(nom, self.num(b, "VALUE", 0))]
        if op in ("data_showvariable", "data_hidevariable", "data_showlist", "data_hidelist"):
            genre, champ = ("lists", "LIST") if op.endswith("list") else ("variables", "VARIABLE")
            return ["jeu.%s_variable(%s)" % ("montrer" if "show" in op else "cacher",
                                             litteral_texte(self.etiquette(b["fields"][champ], genre)))]
        if op.startswith("data_") and "LIST" in b["fields"]:
            nom = self.liste(b["fields"]["LIST"])
            v = lambda n: self.entree(b, n, "").texte
            faire = {"data_addtolist": lambda: "ajouter(%s)" % v("ITEM"),
                     "data_deleteoflist": lambda: "supprimer(%s)" % v("INDEX"),
                     "data_deletealloflist": lambda: "vider()",
                     "data_insertatlist": lambda: "inserer(%s, %s)" % (v("INDEX"), v("ITEM")),
                     "data_replaceitemoflist": lambda: "remplacer(%s, %s)" % (v("INDEX"), v("ITEM"))}
            if op in faire:
                return ["%s.%s" % (nom, faire[op]())]
        if op in ("control_if", "control_if_else"):
            lignes = bloc("if %s:" % self.condition(b, "CONDITION").texte, self.corps(b))
            if op == "control_if_else":
                lignes += bloc("else:", self.corps(b, "SUBSTACK2"))
            return lignes
        if op == "control_forever":
            return bloc("while True:", self.corps(b) + self.tour(True))
        if op in ("control_repeat_until", "control_while"):
            c = self.condition(b, "CONDITION")
            c = c if op == "control_while" else self.negation(c)
            return bloc("while %s:" % c.texte, self.corps(b) + self.tour(True))
        if op == "control_repeat":
            n = self.num(b, "TIMES", 0)
            if n == "inf":
                return bloc("while True:", self.corps(b) + self.tour(True))
            n = n if re.fullmatch(r"\d+", n) else "arrondir(%s)" % n
            return bloc("for _ in range(%s):" % n, self.corps(b) + self.tour(False))
        if op == "control_for_each":
            cle = self.variable(b["fields"]["VARIABLE"])
            self.change |= self.projet.degrader(cle, "nombre")
            n = self.num(b, "VALUE", 0)
            n = str(int(n) + 1) if re.fullmatch(r"\d+", n) else "plafond(%s) + 1" % n
            return bloc("for %s in range(1, %s):" % (self.projet.variables[cle], n),
                        self.corps(b) + self.tour(False))
        if op == "control_all_at_once":
            return self.corps(b)
        if op == "control_wait_until":
            c = self.negation(self.condition(b, "CONDITION"))
            return bloc("while %s:" % c.texte, self.attente("yield"))
        if op == "control_stop":
            quoi = b["fields"]["STOP_OPTION"][0]
            if quoi == "this script":
                return ['return ""' if self.rend else "return"]
            if quoi == "all":
                return ["jeu.tout_arreter()"]
            if quoi in ("other scripts in sprite", "other scripts in stage"):
                return ["self.arreter_autres_scripts()"]
        if op == "control_create_clone_of":
            m = self.menu(b, "CLONE_OPTION")
            return ["self.creer_clone()" if m == "_myself_" else
                    "jeu.creer_clone(%s)" % self.choix(b, "CLONE_OPTION")]
        if op == "event_broadcast":
            return ["jeu.envoyer(%s)" % self.txt(b, "BROADCAST_INPUT")]
        if op == "event_broadcastandwait":
            return self.attente("yield from jeu.envoyer_et_attendre(%s)" % self.txt(b, "BROADCAST_INPUT"))
        if op == "motion_goto":
            return ["self.aller_vers(%s)" % self.choix(b, "TO")]
        if op == "motion_glideto":
            return self.attente("yield from self.glisser_vers(%s, %s)" % (self.num(b, "SECS", 0), self.choix(b, "TO")))
        if op == "motion_pointtowards":
            return ["self.regarder(%s)" % self.choix(b, "TOWARDS")]
        if op == "motion_setrotationstyle":
            return ["self.style_rotation = %s" % litteral_texte(ROTATIONS[b["fields"]["STYLE"][0]])]
        if op == "looks_switchcostumeto":
            return ["self.costume = %s" % self.choix(b, "COSTUME")]
        if op == "looks_switchbackdropto":
            return ["jeu.fond = %s" % self.choix(b, "BACKDROP")]
        if op == "looks_switchbackdroptoandwait":
            return self.attente("yield from jeu.changer_fond_et_attendre(%s)" % self.choix(b, "BACKDROP"))
        if op in ("looks_changeeffectby", "looks_seteffectto", "sound_changeeffectby", "sound_seteffectto"):
            return ["self.%s_effet%s(%s, %s)" % (
                "changer" if "change" in op else "mettre", "_son" if op[0] == "s" else "",
                litteral_texte(EFFETS[b["fields"]["EFFECT"][0]]),
                self.num(b, "CHANGE" if op == "looks_changeeffectby" else "VALUE", 0))]
        if op == "looks_gotofrontback":
            return ["self.%s()" % ("premier_plan" if b["fields"]["FRONT_BACK"][0] == "front" else "arriere_plan")]
        if op == "looks_goforwardbackwardlayers":
            return ["self.%s(%s)" % ("avancer_plans" if b["fields"]["FORWARD_BACKWARD"][0] == "forward"
                                     else "reculer_plans", self.num(b, "NUM", 0))]
        if op == "sound_play":
            return ["self.jouer_son(%s)" % self.choix(b, "SOUND_MENU")]
        if op == "sound_playuntildone":
            return self.attente("yield from self.jouer_son_et_attendre(%s)" % self.choix(b, "SOUND_MENU"))
        if op in ("marquis_3dMurs", "marquis_poserDecor"):
            nom = b["fields"]["LISTE"][0]
            cle = self.cle("lists", nom, None)
            if cle is None:
                bloc = "« bâtir les murs » : la carte" if op == "marquis_3dMurs" else "« poser le niveau » : le niveau"
                self.probleme("%s « %s » n'existe pas encore. Double-clique sur le bloc pour le dessiner" % (bloc, nom))
                return []
            return ["%s(%s, %s)" % ("jeu.vue3d.murs" if op == "marquis_3dMurs" else "jeu.decor.poser", self.projet.variables[cle], self.num(b, "TAILLE", 0))]
        if op == "marquis_3dAnimer":
            quoi = b["fields"]["QUOI"][0].replace("é", "e")
            return self.attente("yield from self.objet3d.animer(%s, %s, %s)" % (
                litteral_texte(quoi), ", ".join(self.num(b, n, 0) for n in "XYZS"), litteral_texte(b["fields"]["COURBE"][0])))
        if op == "marquis_allerDecor":
            cote = b["fields"]["COTE"][0].split()[-1]
            return ["jeu.decor.aller(self, %s, %s)" % (self.num(b, "PAS", 0), litteral_texte(cote))]
        if op == "marquis_3dMarcher":
            cote = b["fields"]["COTE"][0].replace("'", " ").split()[-1]
            return ["jeu.vue3d.marcher(self, %s%s)" % (self.num(b, "PAS", 0), "" if cote == "avant" else ", " + litteral_texte(cote))]
        if op == "marquis_fixer":
            return ["jeu.camera.fixer(self%s)" % ("" if b["fields"]["OU"][0] == "à l'écran" else ", False")]
        if op in ("music_midiPlayDrumForBeats", "music_midiSetInstrument"):
            nom, table, debut = ("DRUM", TAMBOURS_MIDI, 35) if "Drum" in op else ("INSTRUMENT", INSTRUMENTS_MIDI, 1)
            e = b["inputs"][nom][1]
            m = self.menu(b, nom) or (e[1] if isinstance(e, list) and e[0] < 11 else None)
            if m is not None:
                i = marquis.arrondir(marquis.nombre(m)) - debut
                n = table[i] if 0 <= i < len(table) else 3 if table is TAMBOURS_MIDI else 21
                if table is INSTRUMENTS_MIDI:
                    return ["self.instrument = %d" % n]
                return self.attente("yield from self.tambour(%d, %s)" % (n, self.num(b, "BEATS", 0)))
        if op == "marquis_python":
            return self._python(b)
        if op == "sensing_setdragmode":
            return ["self.glissable = %s" % (b["fields"]["DRAG_MODE"][0] == "draggable")]
        if op in ("pen_changePenColorParamBy", "pen_setPenColorParamTo"):
            m = self.menu(b, "COLOR_PARAM")
            if m in STYLO:
                return ["self.%s_stylo(%s, %s)" % ("changer" if "change" in op else "regler",
                                                   litteral_texte(STYLO[m]), self.num(b, "VALUE", 0))]
        if op == "procedures_return":
            return ["return %s" % self.entree(b, "VALUE", "").texte]
        if op == "procedures_call":
            appel, attend = self._appel(b)
            if not appel:
                return []  # Scratch ignore aussi l'appel d'un bloc effacé
            lignes = self.attente("yield from " + appel) if attend else [appel]
            if b["mutation"]["proccode"] == self.proc and not self.rapide:
                lignes = self.attente("yield") + lignes  # comme Scratch, un bloc qui s'appelle lui-même
            return lignes
        self.probleme("bloc %s" % op)
        return []

    def _appel(self, b):
        """(code de l'appel, faut-il l'attendre ?) pour un bloc personnalisé."""
        m = b["mutation"]
        p = self.procedures.get(m["proccode"])
        if p is None:
            return None, False
        args = []
        genres = re.findall(r"%[sbn]", m["proccode"])
        for cle, nom, genre in zip(p["ids"], p["params"], genres):
            v = self.condition(b, cle) if genre == "%b" else self.entree(b, cle, "")
            self.change |= self.projet.degrader((id(self), m["proccode"], nom), v.type)
            args.append(v.texte)
        v = self._variante(m["proccode"], p, self.rapide or p["rapide"])
        return "self.%s(%s)" % (v["nom"], ", ".join(args)), v["attend"]

    def _variante(self, code, p, rapide):
        variante = (code, rapide)
        if variante not in self.variantes:
            # Appelé depuis un bloc « sans rafraîchir », un bloc ordinaire l'est aussi.
            nom = p["nom"] if variante[1] == p["rapide"] else identifiant(p["nom"] + "_sans_rafraichir", self.pris)
            self.variantes[variante] = {"nom": nom, "attend": False}
            self.change = True
        v = self.variantes[variante]
        self.cede |= v["attend"]
        return v

    # --- blocs Python
    def _lire_python(self, b):
        """(code, arbre) du Python écrit dans un bloc, ou (code, None) s'il a une erreur."""
        v = (b["inputs"].get("CODE") or [1, [10, ""]])[1]
        if not isinstance(v, list) or v[0] in (12, 13):
            self.probleme("un bloc est déposé dans le Python d'un autre : écris le code à la place")
            return "", None
        code = str(v[1]).replace("\r\n", "\n").rstrip()
        valeur = b["opcode"] != "marquis_python"
        if valeur and code and code.strip()[0] != "#":
            code = code.strip()
        try:
            arbre = ast.parse(code, mode="eval" if valeur else "exec", feature_version=(3, 7))
        except (SyntaxError, ValueError) as e:
            ligne = getattr(e, "lineno", None) or 1
            montre = (code.split("\n") + [""])[min(ligne, code.count("\n") + 1) - 1].strip()
            self.probleme("Python, ligne %d : %s\n      %s" % (ligne, francais(getattr(e, "msg", str(e))), montre))
            return code, None
        self._examiner(arbre)
        return code, arbre

    def _examiner(self, arbre):
        """Ce que le Python d'un bloc change pour le reste du projet."""
        for n in ast.walk(arbre):
            # Une variable écrite par du Python peut contenir n'importe quoi.
            if isinstance(n, ast.Attribute) and isinstance(n.ctx, ast.Store):
                for cle, nom in self.projet.variables.items():
                    if cle[1] == "variables" and nom.split(".")[1] == n.attr:
                        self.change |= self.projet.degrader(cle, "inconnu")
            if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store):
                for scratch, nom in self.params.items():
                    if nom == n.id:
                        self.change |= self.projet.degrader((id(self), self.proc, scratch), "inconnu")
        for ligne, message in conseils(arbre, self._prend_du_temps):
            self.probleme("Python, ligne %d : %s" % (ligne, message))

    def _prend_du_temps(self, nom):
        """`self.nom(…)` contient-il des `yield` ? None pour ce qui n'est pas un bloc personnalisé."""
        for code, p in self.procedures.items():
            if p["nom"] == nom:
                return self._variante(code, p, p["rapide"])["attend"]
        return None

    def _python(self, b):
        code, arbre = self._lire_python(b)
        if arbre is None:
            return []
        if cede(arbre):
            self.cede = True
        # Une chaîne sur plusieurs lignes ne doit pas être décalée : ses lignes
        # restent collées à la première.
        suite = set()
        for n in ast.walk(arbre):
            if isinstance(n, ast.JoinedStr) or isinstance(n, ast.Constant) and isinstance(n.value, (str, bytes)):
                suite.update(range(n.lineno + 1, n.end_lineno + 1))
        lignes = []
        for numero, ligne in enumerate(code.split("\n"), 1):
            if numero in suite:
                lignes[-1] += "\n" + ligne
            else:
                lignes.append(ligne.rstrip() if numero + 1 not in suite else ligne)
        while lignes and not lignes[0].strip():
            lignes.pop(0)
        return lignes if arbre.body else lignes + ["pass"]

    def _valeur_python(self, b):
        code, arbre = self._lire_python(b)
        if arbre is None:
            return litteral(0)
        corps = arbre.body
        if cede(arbre):
            self.probleme("Python : « yield » va dans un bloc Python, pas dans une valeur")
        texte = ast.get_source_segment(code, corps) or code
        if isinstance(corps, (ast.Compare, ast.UnaryOp)) and "\n" not in texte and (
                isinstance(corps, ast.Compare) or isinstance(corps.op, ast.Not)):
            return Code(texte, "booleen", COMPARE if isinstance(corps, ast.Compare) else NON)
        simple = isinstance(corps, (ast.Name, ast.Attribute, ast.Call, ast.Subscript, ast.Constant))
        return Code(texte if simple else "(%s)" % texte)

    # --- méthodes
    def analyser(self):
        """Une passe à blanc. Renvoie True si un type a changé."""
        self.change = False
        self.methodes()
        return self.change

    def _tete(self, b):
        """(décorateur, nom de la méthode) d'un script."""
        op, champs = b["opcode"], b["fields"]
        if op == "event_whenflagclicked":
            return "@quand_drapeau", "au_drapeau"
        if op == "event_whenbroadcastreceived":
            m = champs["BROADCAST_OPTION"][0]
            return "@quand_recoit(%s)" % litteral_texte(m), "recoit_" + m
        if op == "event_whenkeypressed":
            t = champs["KEY_OPTION"][0]
            t = TOUCHES.get(t, t)
            return "@quand_touche(%s)" % litteral_texte(t), "appuie_" + t
        if op in ("event_whenthisspriteclicked", "event_whenstageclicked"):
            return "@quand_clique", "au_clic"
        if op == "control_start_as_clone":
            return "@quand_clone", "devient_clone"
        if op == "marquis_quandNote":
            return "@quand_piano", "note_au_piano"
        if op == "event_whenbackdropswitchesto":
            f = champs["BACKDROP"][0]
            return "@quand_fond(%s)" % litteral_texte(f), "fond_" + f
        if op == "event_whengreaterthan" and champs["WHENGREATERTHANMENU"][0] == "TIMER":
            v = self.num(b, "VALUE", 0)
            if re.fullmatch(r"-?\d+(\.\d+)?", v):
                return "@quand_chrono(%s)" % v, "chrono_" + v
        if op.startswith("control_start_as") or "when" in op:
            self.probleme("déclencheur %s" % op)
        return None  # un bloc posé seul dans un coin ne fait rien

    def _methode(self, i):
        self.cede = False
        return self.pile(i)

    def methodes(self):
        scripts = []
        pris = set(self.pris) | {v.split(".")[1] for v in self.projet.variables.values() if v.startswith("self.")}
        for i, b in self.blocs.items():
            tete = self._tete(b) if isinstance(b, dict) and b.get("topLevel") else None
            if tete is None or not b["next"]:
                continue
            corps = self._methode(b["next"])
            scripts.append([tete[0], "def %s(self):" % identifiant(tete[1], pris)] + ["    " + l for l in corps or ["pass"]])
        if self.projet.analyse:
            for code, p in self.procedures.items():
                self._variante(code, p, p["rapide"])
        sorties, faites = [], set()
        while set(self.variantes) - faites:  # un bloc peut en réclamer un autre
            for (code, rapide), v in list(self.variantes.items()):
                if (code, rapide) in faites:
                    continue
                faites.add((code, rapide))
                p = self.procedures[code]
                self.params, self.proc, self.rapide = p["params"], code, rapide
                self.rend = self._rend_une_valeur(self.blocs[p["definition"]]["next"])
                corps = self._methode(self.blocs[p["definition"]]["next"])
                if self.rend and not corps[-1].startswith("return"):
                    corps.append('return ""')
                if self.cede != v["attend"]:
                    v["attend"] = self.change = True
                titre = "def %s(%s):" % (v["nom"], ", ".join(["self"] + list(p["params"].values())))
                sorties.append([titre] + ["    " + l for l in corps or ["pass"]])
        self.params, self.proc, self.rapide, self.rend = {}, None, False, False
        return sorties + scripts

    def _rend_une_valeur(self, i):
        while i:
            b = self.blocs[i]
            if b["opcode"] == "procedures_return" or any(
                    self._rend_une_valeur(b["inputs"][s][1]) for s in ("SUBSTACK", "SUBSTACK2") if s in b["inputs"]):
                return True
            i = b["next"]
        return False

    def python(self):
        c = self.json
        lignes = ["class %s(%s):" % (self.classe, "Scene" if self.scene else "Sprite"),
                  "    nom = %s" % litteral_texte(self.nom), "    costumes = ["]
        for x in c["costumes"]:
            if x["dataFormat"] == "svg":
                source = self.projet.zip.read(x["md5ext"])
                if any(photo_incluse(n) is None for n in photos(source)):
                    self.probleme("costume « %s » : une photo illisible dans une image vectorielle "
                                  "(dans l'éditeur : convertir en bitmap)" % x["name"])
            k, e = x.get("bitmapResolution", 1) or 1, self._echelle(x)
            lignes.append("        Costume(%s, %s, centre=(%s, %s)%s)," % (
                litteral_texte(x["name"]), litteral_texte(self.fichiers[id(x)]),
                propre(x["rotationCenterX"] / k), propre(x["rotationCenterY"] / k),
                ", echelle=%d" % e if e > 1 else ""))
        lignes.append("    ]")
        if c["sounds"]:
            lignes.append("    sons = {%s}" % ", ".join("%s: %s" % (
                litteral_texte(s["name"]), litteral_texte(self.fichiers[id(s)])) for s in c["sounds"]))
        depart = {}
        if not self.scene:
            depart = {"x": propre(c["x"]), "y": propre(c["y"])}
            if not c["visible"]:
                depart["visible"] = False
            if c["size"] != 100:
                depart["taille"] = propre(c["size"])
            if c["direction"] != 90:
                depart["direction"] = propre(c["direction"])
            if c.get("rotationStyle", "all around") != "all around":
                depart["style_rotation"] = ROTATIONS[c["rotationStyle"]]
            if c.get("draggable"):
                depart["glissable"] = True
        if c["currentCostume"]:
            depart["costume"] = c["currentCostume"] + 1
        if c.get("volume", 100) != 100:
            depart["volume"] = propre(c["volume"])
        if depart:
            lignes.append("    depart = {%s}" % ", ".join(
                '"%s": %s' % (k, litteral_texte(v) if isinstance(v, str) else v) for k, v in depart.items()))
        if not self.scene and (c["variables"] or c.get("lists")):
            lignes += ["", "    # Variables de ce sprite"]
            lignes += ["    " + l for l in self.declarations()]
        for m in self.methodes():
            lignes += [""] + ["    " + l for l in m]
        return lignes

    def declarations(self):
        noms, moi = self.projet.variables, self.classe
        debut = 0 if self.scene else 5  # dans la classe, sans « self. »
        lignes = ["%s = %s" % (noms[moi, "variables", i][debut:], litteral(v[1]).texte)
                  for i, v in self.json["variables"].items()]
        for i, v in self.json.get("lists", {}).items():
            nom = noms[moi, "lists", i][debut:]
            if v[1] and (v[0] in self.projet.cartes or est_une_carte(v[1])):
                lignes += ["%s = Liste([" % nom] + ["    %s," % litteral_texte(marquis.texte(x)) for x in v[1]] + ["])"]
                continue
            valeurs = [litteral(x).texte for x in v[1]]
            if sum(map(len, valeurs)) < 90:
                lignes.append("%s = Liste(%s)" % (nom, "[%s]" % ", ".join(valeurs) if valeurs else ""))
                continue
            lignes += ["%s = Liste([" % nom, "   "]
            for x in valeurs:
                if len(lignes[-1]) + len(x) > 100:
                    lignes.append("   ")
                lignes[-1] += " %s," % x
            lignes.append("])")
        return lignes

    # --- images et sons
    def _nommer_medias(self):
        for genre, medias in (("images", self.json["costumes"]), ("sons", self.json["sounds"])):
            pris = self.projet.medias[genre]
            for x in medias:
                ext = "svg.png" if x["dataFormat"] == "svg" else "png" if genre == "images" else "wav" if x["dataFormat"] == "mp3" else x["dataFormat"]
                n = nom_de_fichier(self.classe + "_" + x["name"], pris)
                pris.add(n)
                self.fichiers[id(x)] = "%s/%s.%s" % (genre, n, ext)

    def _echelle(self, costume):
        """Combien de fois plus grand dessiner l'image, pour un sprite qui
        dépasse 100 % de sa taille."""
        if self.scene:
            return 1
        tailles = [self.json["size"]]
        for b in self.utilise("looks_setsizeto", "looks_changesizeby"):
            v = b["inputs"].get("SIZE", [1, None])[1]
            tailles.append(marquis.nombre(v[1]) if isinstance(v, list) and v[0] < 12 else 200)
        voulue = max(1, min(4, math.ceil(max(tailles) / 100)))
        if costume["dataFormat"] == "svg":
            return voulue
        return min(voulue, costume.get("bitmapResolution", 1) or 1)

    def exporter_medias(self, dossier):
        for x in self.json["costumes"]:
            donnees = self.projet.zip.read(x["md5ext"])
            cible = os.path.join(dossier, self.fichiers[id(x)])
            k, e = x.get("bitmapResolution", 1) or 1, self._echelle(x)
            if x["dataFormat"] == "png" and k == e:
                with open(cible, "wb") as f:
                    f.write(donnees)
                continue
            # Tout est mis à la taille finale ici, sur le PC, pas sur le Pi.
            if x["dataFormat"] == "svg":
                donnees = agrandir_svg(donnees, e)
            image = (dessiner_svg(donnees) if x["dataFormat"] == "svg" else
                     par_un_fichier(pygame.image.load, donnees, "." + x["dataFormat"]))
            if x["dataFormat"] != "svg" and k != e:
                copie = pygame.Surface(image.get_size(), pygame.SRCALPHA)
                copie.blit(image, (0, 0))
                image = pygame.transform.smoothscale(
                    copie, [max(1, round(t * e / k)) for t in image.get_size()])
            if x["dataFormat"] == "svg":
                # Scratch coupe la fraction de pixel au bout du dessin.
                image = image.subsurface([0, 0] + [
                    max(1, min(v, math.floor(t * e + 1e-6))) for v, t in zip(image.get_size(), taille_svg(donnees, e))])
            pygame.image.save(image, cible)
        for x in self.json["sounds"]:
            donnees = self.projet.zip.read(x["md5ext"])
            with open(os.path.join(dossier, self.fichiers[id(x)]), "wb") as f:
                f.write(donnees if son_simple(donnees) else convertir_son(donnees))


def par_un_fichier(charger, donnees, extension):
    """Dans un navigateur, pygame lit les fichiers mais pas les données en mémoire."""
    with tempfile.TemporaryDirectory() as d:
        chemin = os.path.join(d, "x" + extension)
        with open(chemin, "wb") as f:
            f.write(donnees)
        return charger(chemin)


def son_simple(donnees):
    """Un .wav non compressé, que n'importe quel pygame sait lire."""
    i = donnees.find(b"fmt ", 0, 200)
    return donnees[:4] == b"RIFF" and i > 0 and donnees[i + 8:i + 10] == b"\1\0"


def convertir_son(donnees):
    # Dans un navigateur, fermer puis rouvrir le son abîme la mémoire : on garde le même.
    navigateur = sys.platform == "emscripten"
    ancien = os.environ.get("SDL_AUDIODRIVER")
    if not navigateur:
        os.environ["SDL_AUDIODRIVER"] = "dummy"  # pas besoin de haut-parleurs pour convertir
    try:
        if not navigateur:
            pygame.mixer.quit()
        pygame.mixer.init(22050, -16, 1)
        taux, _, canaux = pygame.mixer.get_init()
        sortie = io.BytesIO()
        with wave.open(sortie, "wb") as w:
            w.setnchannels(canaux)
            w.setsampwidth(2)
            w.setframerate(taux)
            w.writeframes(par_un_fichier(pygame.mixer.Sound, donnees, ".mp3" if donnees[:4] != b"RIFF" else ".wav").get_raw())
        return sortie.getvalue()
    finally:
        if not navigateur:
            pygame.mixer.quit()
            os.environ.pop("SDL_AUDIODRIVER", None)
            if ancien is not None:
                os.environ["SDL_AUDIODRIVER"] = ancien


def taille_svg(donnees, echelle=1):
    """(largeur, hauteur) d'origine d'un dessin déjà agrandi `echelle` fois."""
    debut = re.search(rb"<svg\b[^>]*>", donnees).group().decode("utf-8")
    m = [re.search(r'\s%s="([\d.]+)(?:px)?"' % n, debut) for n in ("width", "height")]
    return [float(x.group(1)) / echelle if x else math.inf for x in m]


def agrandir_svg(donnees, echelle):
    """Le même dessin vectoriel, `echelle` fois plus grand et toujours net."""
    if echelle == 1:
        return donnees
    source = donnees.decode("utf-8")
    debut = re.search(r"<svg\b[^>]*>", source)
    tailles = {n: re.search(r'\s%s="([\d.]+)(?:px)?"' % n, debut.group()) for n in ("width", "height")}
    if not all(tailles.values()):
        return donnees
    l, h = (float(tailles[n].group(1)) for n in ("width", "height"))
    neuf = debut.group()
    for n, v in (("width", l), ("height", h)):
        neuf = neuf.replace(tailles[n].group(), ' %s="%s"' % (n, v * echelle))
    if "viewBox" not in neuf:
        neuf = neuf.replace("<svg", '<svg viewBox="0 0 %s %s"' % (l, h), 1)
    return (source[:debut.start()] + neuf + source[debut.end():]).encode("utf-8")


SVG = "{http://www.w3.org/2000/svg}"
FORMES = {SVG + n for n in ("path", "rect", "circle", "ellipse", "line", "polyline", "polygon")}


def photos(donnees):
    """Les images placées dans un dessin vectoriel."""
    return list(ElementTree.fromstring(donnees).iter(SVG + "image")) if b"<image" in donnees else []


def photo_incluse(noeud):
    """(extension, données) de l'image, ou None si on ne sait pas la lire."""
    lien = noeud.get("{http://www.w3.org/1999/xlink}href") or noeud.get("href") or ""
    m = re.match(r"data:image/(png|jpe?g|bmp|gif);base64,", lien)
    try:
        return m and ("." + m.group(1), base64.b64decode(lien[m.end():]))
    except ValueError:
        return None


def dessiner_svg(donnees):
    """pygame dessine les formes d'un SVG, mais ni ses textes ni ses photos.
    On découpe donc le dessin en tranches, de l'arrière vers l'avant."""
    if 0 in taille_svg(donnees):
        return pygame.Surface((1, 1), pygame.SRCALPHA)  # un costume vide
    charger = lambda d: par_un_fichier(pygame.image.load, d, ".svg")
    if b"<text" not in donnees and b"<image" not in donnees:
        return charger(donnees)
    ElementTree.register_namespace("", SVG[1:-1])
    racine = ElementTree.fromstring(donnees)
    copie = pygame.Surface(charger(donnees).get_size(), pygame.SRCALPHA)
    tranches = [[]]  # des listes de formes, séparées par un texte ou une photo
    for noeud in racine.iter():
        if noeud.tag in FORMES:
            tranches[-1].append(noeud)
        elif noeud.tag in (SVG + "text", SVG + "image"):
            tranches += [noeud, []]
    for tranche in tranches:
        if not isinstance(tranche, list):
            ajouter_au_dessin(copie, racine, tranche)
        elif tranche:
            seule, gardees = copy.deepcopy(racine), {id(n) for n in tranche}
            jumeaux = list(zip(racine.iter(), seule.iter()))
            parents = {enfant: noeud for noeud in seule.iter() for enfant in noeud}
            for noeud, jumeau in jumeaux:
                if noeud.tag in (SVG + "text", SVG + "image") or noeud.tag in FORMES and id(noeud) not in gardees:
                    parents[jumeau].remove(jumeau)
            copie.blit(charger(ElementTree.tostring(seule)), (0, 0))
    return copie


def ajouter_au_dessin(copie, racine, voulu):
    """Un texte, avec une police du PC, ou une photo, à sa place dans le dessin."""
    vue = [float(n) for n in re.split(r"[\s,]+", racine.get("viewBox", "0 0 %d %d" % copie.get_size()).strip())]
    k = float(re.match(r"[\d.]+", racine.get("width", str(vue[2]))).group()) / (vue[2] or 1)
    pygame.font.init()

    def composer(m, transformation):
        for nom, valeurs in re.findall(r"(\w+)\s*\(([^)]*)\)", transformation or ""):
            v = [float(n) for n in re.split(r"[\s,]+", valeurs.strip())]
            if nom == "translate":
                n = [1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0]
            elif nom == "scale":
                n = [v[0], 0, 0, v[-1], 0, 0]
            elif nom == "rotate":
                c, s = math.cos(math.radians(v[0])), math.sin(math.radians(v[0]))
                n = [c, s, -s, c, 0, 0]
            elif nom == "matrix":
                n = v
            else:
                continue
            m = [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
                 m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
        return m

    def parcourir(noeud, m, herite):
        m = composer(m, noeud.get("transform"))
        herite = dict(herite, **{a: noeud.get(a) for a in ("fill", "font-size", "font-family", "font-weight")
                                 if noeud.get(a)})
        if noeud is voulu and noeud.tag == SVG + "image":
            placer_photo(copie, noeud, m)
        elif noeud is voulu:
            taille = float(re.match(r"[\d.]+", herite.get("font-size", "16")).group())
            grossi = math.hypot(m[0], m[1]) or 1
            police = pygame.font.SysFont(
                {"Sans Serif": "notosans,segoeui,arial,dejavusans", "Serif": "georgia,dejavuserif",
                 "Handwriting": "segoeprint,comicsansms", "Marker": "comicsansms", "Curly": "comicsansms",
                 "Pixel": "couriernew,dejavusansmono"}.get(herite.get("font-family"), "arial,dejavusans"),
                100, bold=herite.get("font-weight") == "bold")
            # La taille d'une police pygame compte tout le dessin : on vise la même largeur que Scratch.
            facteur = taille * grossi / 100
            y = 0
            for bout in ([noeud] if noeud.text and noeud.text.strip() else []) + list(noeud):
                y += float(re.match(r"-?[\d.]+", bout.get("dy", "0")).group())
                x = float(re.match(r"-?[\d.]+", bout.get("x", "0")).group())
                if not (bout.text or "").strip():
                    continue
                try:
                    couleur = pygame.Color(herite.get("fill", "#000000"))
                except ValueError:
                    couleur = pygame.Color(0, 0, 0)
                dessin = police.render(bout.text, True, couleur)
                l, h = dessin.get_width() * facteur, dessin.get_height() * facteur
                dessin = pygame.transform.smoothscale(dessin.convert_alpha() if pygame.display.get_surface()
                                                      else dessin, (max(1, round(l)), max(1, round(h))))
                haut = y * grossi - police.get_ascent() * facteur
                angle = math.atan2(m[1], m[0])
                cx, cy = x * grossi + l / 2, haut + h / 2
                px = m[4] + cx * math.cos(angle) - cy * math.sin(angle)
                py = m[5] + cx * math.sin(angle) + cy * math.cos(angle)
                if angle:
                    dessin = pygame.transform.rotate(dessin, -math.degrees(angle))
                copie.blit(dessin, dessin.get_rect(center=(round(px), round(py))))
            return
        for enfant in noeud:
            parcourir(enfant, m, herite)

    parcourir(racine, [k, 0, 0, k, -vue[0] * k, -vue[1] * k], {})


def placer_photo(copie, noeud, m):
    extension, donnees = photo_incluse(noeud)
    chargee = par_un_fichier(pygame.image.load, donnees, extension)
    photo = pygame.Surface(chargee.get_size(), pygame.SRCALPHA)
    photo.blit(chargee, (0, 0))
    x, y = float(noeud.get("x", 0)), float(noeud.get("y", 0))
    l, h = float(noeud.get("width", photo.get_width())), float(noeud.get("height", photo.get_height()))
    coins = [(m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]) for a in (x, x + l) for b in (y, y + h)]
    if m[0] * m[3] < m[1] * m[2]:
        photo = pygame.transform.flip(photo, False, True)
    angle = math.degrees(math.atan2(m[1], m[0]))
    if angle % 90:
        taille = [max(1, round(l * math.hypot(m[0], m[1]))), max(1, round(h * math.hypot(m[2], m[3])))]
        photo = pygame.transform.rotate(pygame.transform.smoothscale(photo, taille), -angle)
        copie.blit(photo, photo.get_rect(center=[round(sum(c) / 4) for c in zip(*coins)]))
    else:
        g, d, haut, bas = [round(f(c[i] for c in coins)) for i in (0, 1) for f in (min, max)]
        photo = pygame.transform.rotate(photo, -angle)
        copie.blit(pygame.transform.smoothscale(photo, (max(1, d - g), max(1, bas - haut))), (g, haut))


def en_nombre(c):
    if c.type in ("nombre", "booleen"):
        return c
    if c.valeur is not None:
        n = marquis.nombre(c.valeur)
        return Code('nombre("%s")' % c.valeur if n in (math.inf, -math.inf) else repr(n), "nombre", ATOME if n >= 0 else MOINS)
    return Code("nombre(%s)" % c.texte, "nombre")


def litteral_texte(t):
    return json.dumps(t, ensure_ascii=False)


def propre(n):
    return int(n) if n == int(n) else round(n, 4)


def augmenter(nom, v, signe="+"):
    if re.fullmatch(r"-[\w.]+", v):
        return "%s %s= %s" % (nom, "-" if signe == "+" else "+", v[1:])
    return "%s %s= %s" % (nom, signe, v)


def main():
    a = argparse.ArgumentParser(description="Traduit un projet Scratch en jeu pygame.")
    a.add_argument("projet", help="fichier .sb3")
    a.add_argument("sortie", help="dossier où écrire le jeu")
    a.add_argument("--jouer", action="store_true", help="lancer le jeu après la traduction")
    o = a.parse_args()
    try:
        fichier = Projet(o.projet).exporter(o.sortie)
    except ErreurTraduction as e:
        sys.exit(str(e))
    print("Jeu écrit dans", os.path.dirname(fichier))
    if o.jouer:
        sys.exit(subprocess.call([sys.executable, fichier]))


if __name__ == "__main__":
    main()
