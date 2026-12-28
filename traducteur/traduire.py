"""Traduit un projet Scratch ou TurboWarp (.sb3) en jeu pygame lisible.

    python traducteur/traduire.py mon_jeu.sb3 dossier_de_sortie

Le dossier de sortie reçoit un lanceur .sh pour RetroPie et un sous-dossier
avec le code, les images et les sons. Un bloc que le traducteur ne connaît pas
arrête tout avec un message clair : rien n'est ignoré en silence.
"""

import argparse
import io
import json
import keyword
import os
import re
import shutil
import subprocess
import sys
import unicodedata
import zipfile

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOTEUR = os.path.join(RACINE, "moteur", "marquis.py")
sys.path.insert(0, os.path.dirname(MOTEUR))
import marquis

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame

TOUCHES = {"space": "espace", "up arrow": "haut", "down arrow": "bas", "left arrow": "gauche",
           "right arrow": "droite", "enter": "entrée", "any": "toutes"}

# Priorités de Python, pour ne mettre que les parenthèses utiles.
OU, ET, NON, COMPARE, SOMME, PRODUIT, MOINS, ATOME = range(1, 9)
INVERSE = {">": "<=", "<": ">=", "==": "!="}


class ErreurTraduction(Exception):
    pass


class Code:
    """Un bout d'expression Python, son type (nombre, texte, booleen, inconnu)
    et sa priorité."""

    def __init__(self, texte, type="inconnu", priorite=ATOME, compare=None):
        self.texte, self.type, self.priorite, self.compare = texte, type, priorite, compare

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


def nom_de_classe(nom, pris):
    mots = re.split(r"\W+", unicodedata.normalize("NFKC", nom))
    return identifiant("".join(m[:1].upper() + m[1:] for m in mots) or "Sprite", pris)


def litteral(v):
    """Un nombre écrit normalement devient un nombre, le reste reste du texte."""
    if isinstance(v, bool):
        return Code(str(v), "booleen")
    if isinstance(v, (int, float)):
        return Code(repr(v), "nombre", ATOME if v >= 0 else MOINS)
    if re.fullmatch(r"-?(0|[1-9]\d*)(\.\d+)?", v):
        n = float(v) if "." in v else int(v)
        return Code(repr(n), "nombre", ATOME if n >= 0 else MOINS)
    return Code(json.dumps(v, ensure_ascii=False), "texte")


class Projet:
    def __init__(self, chemin):
        self.zip = zipfile.ZipFile(chemin)
        self.json = json.loads(self.zip.read("project.json").decode("utf-8"))
        self.nom = os.path.splitext(os.path.basename(chemin))[0]
        self.problemes = []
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
        self.variables, self.types = {}, {}
        self.cibles = [Cible(self, c, classes) for c in
                       sorted(self.json["targets"], key=lambda c: c["layerOrder"])]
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
        cloture = r["runtimeOptions"].get("fencing", True)
        lignes = ['"""%s, traduit depuis les blocs par Marquis."""' % self.nom, "",
                  "from marquis import *", "",
                  "jeu = Jeu(%s, largeur=%d, hauteur=%d, images_par_seconde=%d%s)" % (
                      litteral(self.nom).texte, r["width"], r["height"], r["framerate"] or 60,
                      "" if cloture else ", cloture=False")]
        globales = self.cibles[0].json["variables"]
        if globales:
            lignes += ["", "# Variables pour tous les sprites"]
            lignes += ["%s = %s" % (self.variables[i], litteral(v[1]).texte) for i, v in globales.items()]
        for c in self.cibles:
            lignes += ["", ""] + c.python()
        lignes += ["", "", 'if __name__ == "__main__":',
                   "    jeu.lancer([%s], __file__)" % ", ".join(c.classe for c in self.cibles)]
        if self.problemes:
            raise ErreurTraduction("Je ne sais pas encore traduire :\n" + "\n".join(
                "  - " + p for p in dict.fromkeys(self.problemes)))
        return "\n".join(lignes) + "\n"

    def exporter(self, sortie):
        code = self.python()  # d'abord : rien n'est écrit si la traduction échoue
        nom = identifiant(self.nom.lower(), set())
        dossier = os.path.join(sortie, nom)
        for sous in ("images", "sons"):
            os.makedirs(os.path.join(dossier, sous), exist_ok=True)
        for c in self.cibles:
            c.exporter_medias(dossier)
        shutil.copyfile(MOTEUR, os.path.join(dossier, "marquis.py"))
        ecrire(os.path.join(dossier, nom + ".py"), code)
        lanceur = os.path.join(sortie, nom + ".sh")
        ecrire(lanceur, LANCEUR.format(nom=nom))
        os.chmod(lanceur, 0o755)
        return os.path.join(dossier, nom + ".py")


LANCEUR = """#!/bin/bash
# Lanceur RetroPie. Les erreurs vont dans journal.txt, les temps dans mesure.txt.
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*)
  echo "Ce fichier est pour le RetroPie. Sur ce PC, double-clique sur tester.bat."
  read -r -p "Appuie sur Entrée pour fermer."
  exit 1
esac
cd "$(dirname "$0")/{nom}" || exit 1
# Le Python du système, ou à défaut un environnement du dossier personnel qui a pygame.
for PY in python3 ~/*/bin/python3 ~/.*/bin/python3 python3; do
  "$PY" -c "import pygame" 2>/dev/null && break
done
{{ grep PRETTY_NAME /etc/os-release; "$PY" --version; }} > journal.txt 2>&1
"$PY" {nom}.py --mesure >> journal.txt 2>&1
# RetroPie copie ce dossier sur la clé USB la prochaine fois qu'on la branche.
RAPPORT=/opt/retropie/configs/ports/{nom}
mkdir -p "$RAPPORT" 2>/dev/null && cp journal.txt mesure.txt "$RAPPORT" 2>/dev/null
sync
"""


def ecrire(chemin, texte):
    # Fins de ligne Unix même sous Windows : le Pi refuse un .sh avec des CRLF.
    with open(chemin, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte)


class Cible:
    """Un sprite ou la scène."""

    def __init__(self, projet, cible, classes):
        self.projet, self.json, self.blocs = projet, cible, cible["blocks"]
        self.scene = cible["isStage"]
        self.nom = cible["name"]
        self.classe = nom_de_classe("Fond" if self.scene else self.nom, classes)
        # Une variable ne doit pas cacher une méthode du moteur.
        self.pris = set(dir(marquis.Sprite(marquis.Jeu()))) | {"nom", "jeu", "_scripts"}
        pris = set(dir(marquis.Jeu())) if self.scene else self.pris
        for i, v in cible["variables"].items():
            projet.variables[i] = ("jeu." if self.scene else "self.") + identifiant(v[0], pris)
            projet.degrader(i, litteral(v[1]).type)
        self.procedures = {}
        for i, b in self._tetes("procedures_definition"):
            m = self.blocs[b["inputs"]["custom_block"][1]]["mutation"]
            params = set()
            self.procedures[m["proccode"]] = {
                "nom": identifiant(re.sub(r"%[sb]", " ", m["proccode"]).strip(), self.pris),
                "ids": json.loads(m["argumentids"]), "params": {
                    n: identifiant(n, params) for n in json.loads(m["argumentnames"])},
                "attend": False, "definition": i}
        self.params, self.proc = {}, None
        self.fichiers = {}
        self._nommer_medias()

    def _tetes(self, *opcodes):
        return [(i, b) for i, b in self.blocs.items()
                if isinstance(b, dict) and b.get("topLevel") and b["opcode"] in opcodes]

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
                return Code(self.projet.variables[v[2]], self.projet.types[v[2]])
            if v[0] == 13:
                self.probleme("liste « %s »" % v[1])
                return litteral(0)
            return litteral(v[1])
        return self.expression(self.blocs[v])

    def num(self, b, nom, priorite=ATOME):
        c = self.entree(b, nom)
        if c.type in ("nombre", "booleen"):
            return c.dans(priorite)
        if c.texte == '""':
            return "0"
        return "nombre(%s)" % c.texte

    def condition(self, b, nom):
        c = self.entree(b, nom, False)
        return c if c.type == "booleen" else Code("%s == True" % c.dans(SOMME), "booleen", COMPARE)

    def menu(self, b, nom):
        """Valeur fixe d'un menu, ou None si un bloc a été déposé dedans."""
        d = self.blocs.get(b["inputs"][nom][1]) if isinstance(b["inputs"][nom][1], str) else None
        if d and d["shadow"] and d["fields"]:
            return next(iter(d["fields"].values()))[0]
        return None

    # --- expressions
    def expression(self, b):
        op = b["opcode"]
        deux = {"operator_add": ("+", SOMME), "operator_subtract": ("-", SOMME),
                "operator_multiply": ("*", PRODUIT)}
        if op in deux:
            signe, p = deux[op]
            gauche, droite = self.num(b, "NUM1", p), self.num(b, "NUM2", p + (signe == "-"))
            if signe == "-" and gauche == "0":
                return Code("-" + self.num(b, "NUM2", MOINS), "nombre", MOINS)
            return Code("%s %s %s" % (gauche, signe, droite), "nombre", p)
        if op in ("operator_divide", "operator_mod"):
            bas = self.num(b, "NUM2", MOINS)
            signe, fonction = ("/", "diviser") if op == "operator_divide" else ("%", "modulo")
            if re.fullmatch(r"-?\d+(\.\d+)?", bas) and float(bas):
                return Code("%s %s %s" % (self.num(b, "NUM1", PRODUIT), signe, bas), "nombre", PRODUIT)
            return Code("%s(%s, %s)" % (fonction, self.num(b, "NUM1", 0), self.num(b, "NUM2", 0)), "nombre")
        if op == "operator_round":
            return Code("arrondir(%s)" % self.num(b, "NUM", 0), "nombre")
        if op == "operator_random":
            return Code("hasard(%s, %s)" % (self.num(b, "FROM", 0), self.num(b, "TO", 0)), "nombre")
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
            return Code("texte(%s) + texte(%s)" % (self.entree(b, "STRING1", "").texte,
                                                   self.entree(b, "STRING2", "").texte), "texte", SOMME)
        if op in ("motion_xposition", "motion_yposition"):
            return Code("self." + op[7], "nombre")
        if op == "argument_reporter_string_number" and b["fields"]["VALUE"][0] in self.params:
            nom = b["fields"]["VALUE"][0]
            return Code(self.params[nom], self.projet.types.get((id(self), self.proc, nom), "nombre"))
        if op == "sensing_touchingobject":
            nom = self.menu(b, "TOUCHINGOBJECTMENU")
            if nom and not nom.startswith("_"):
                return Code("self.touche(%s)" % litteral_texte(nom), "booleen")
            self.probleme("« touche » autre chose qu'un sprite (%s)" % (nom or "bloc dans le menu"))
            return litteral(False)
        if op == "sensing_keypressed":
            t = self.menu(b, "KEY_OPTION")
            if t is not None:
                return Code("jeu.clavier(%s)" % litteral_texte(TOUCHES.get(t, t)), "booleen")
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

    def negation(self, c):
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

    def instruction(self, b):
        op = b["opcode"]
        bloc = lambda tete, corps: [tete] + ["    " + l for l in corps or ["pass"]]
        if op in ("data_setvariableto", "data_changevariableby"):
            cle = b["fields"]["VARIABLE"][1]
            nom = self.projet.variables[cle]
            if op == "data_setvariableto":
                v = self.entree(b, "VALUE", "")
                self.change |= self.projet.degrader(cle, v.type)
                return ["%s = %s" % (nom, v.texte)]
            v = self.num(b, "VALUE", 0)
            if self.projet.types[cle] != "nombre":
                self.change |= self.projet.degrader(cle, "nombre")
                return ["%s = nombre(%s) + %s" % (nom, nom, self.num(b, "VALUE", SOMME))]
            return [augmenter(nom, v)]
        if op in ("control_if", "control_if_else"):
            lignes = bloc("if %s:" % self.condition(b, "CONDITION").texte, self.corps(b))
            if op == "control_if_else":
                lignes += bloc("else:", self.corps(b, "SUBSTACK2"))
            return lignes
        if op == "control_forever":
            return bloc("while True:", self.corps(b) + ["yield"])
        if op == "control_repeat_until":
            c = self.negation(self.condition(b, "CONDITION"))
            return bloc("while %s:" % c.texte, self.corps(b) + ["yield"])
        if op == "control_repeat":
            n = self.num(b, "TIMES", 0)
            n = n if re.fullmatch(r"\d+", n) else "arrondir(%s)" % n
            return bloc("for _ in range(%s):" % n, self.corps(b) + ["yield"])
        if op == "control_wait":
            return ["yield attendre(%s)" % self.num(b, "DURATION", 0)]
        if op == "control_wait_until":
            c = self.negation(self.condition(b, "CONDITION"))
            return bloc("while %s:" % c.texte, ["yield"])
        if op == "control_stop":
            quoi = b["fields"]["STOP_OPTION"][0]
            if quoi == "this script":
                return ["return"]
            if quoi == "all":
                return ["jeu.tout_arreter()", "return"]
        if op == "event_broadcast":
            return ["jeu.envoyer(%s)" % self.entree(b, "BROADCAST_INPUT", "").texte]
        if op == "motion_gotoxy":
            return ["self.aller_a(%s, %s)" % (self.num(b, "X", 0), self.num(b, "Y", 0))]
        if op in ("motion_setx", "motion_sety"):
            return ["self.%s = %s" % (op[-1], self.num(b, op[-1].upper(), 0))]
        if op in ("motion_changexby", "motion_changeyby"):
            axe = op[13]
            return [augmenter("self." + axe, self.num(b, "D" + axe.upper(), 0))]
        if op == "looks_show":
            return ["self.montrer()"]
        if op == "looks_hide":
            return ["self.cacher()"]
        if op == "looks_nextcostume":
            return ["self.costume += 1"]
        if op == "looks_switchcostumeto":
            nom = self.menu(b, "COSTUME")
            return ["self.costume = %s" % (
                litteral_texte(nom) if nom is not None else self.entree(b, "COSTUME").texte)]
        if op == "sound_play":
            nom = self.menu(b, "SOUND_MENU")
            if nom is not None:
                return ["self.jouer_son(%s)" % litteral_texte(nom)]
        if op == "procedures_call":
            m = b["mutation"]
            p = self.procedures.get(m["proccode"])
            if p is None:
                return []  # Scratch ignore aussi l'appel d'un bloc effacé
            args = []
            for cle, nom in zip(p["ids"], p["params"]):
                v = self.entree(b, cle, "")
                self.change |= self.projet.degrader((id(self), m["proccode"], nom), v.type)
                args.append(v.texte)
            return ["%sself.%s(%s)" % ("yield from " if p["attend"] else "", p["nom"], ", ".join(args))]
        self.probleme("bloc %s" % op)
        return []

    # --- méthodes
    def analyser(self):
        """Une passe à blanc. Renvoie True si un type a changé."""
        self.change = False
        self.methodes()
        return self.change

    def methodes(self):
        sorties = []
        for code, p in self.procedures.items():
            self.params, self.proc = p["params"], code
            corps = self.pile(self.blocs[p["definition"]]["next"])
            attend = any(re.match(r"\s*yield\b", l) for l in corps)
            if attend != p["attend"]:
                p["attend"], self.change = attend, True
            sorties.append(["def %s(%s):" % (p["nom"], ", ".join(["self"] + list(p["params"].values())))]
                           + ["    " + l for l in corps or ["pass"]])
        self.params, self.proc = {}, None
        pris = set(self.pris) | {v.split(".")[1] for v in self.projet.variables.values() if v.startswith("self.")}
        for i, b in self.blocs.items():
            if not isinstance(b, dict) or not b.get("topLevel") or b["opcode"] == "procedures_definition":
                continue
            if b["opcode"] == "event_whenflagclicked":
                tete, nom = "@quand_drapeau", "au_drapeau"
            elif b["opcode"] == "event_whenbroadcastreceived":
                message = b["fields"]["BROADCAST_OPTION"][0]
                tete, nom = "@quand_recoit(%s)" % litteral_texte(message), "recoit_" + message
            else:
                if b["opcode"].startswith(("event_", "control_start_as")) or "when" in b["opcode"]:
                    self.probleme("déclencheur %s" % b["opcode"])
                continue  # un bloc posé seul dans un coin ne fait rien
            corps = self.pile(b["next"])
            sorties.append([tete, "def %s(self):" % identifiant(nom, pris)]
                           + ["    " + l for l in corps or ["pass"]])
        return sorties

    def python(self):
        c = self.json
        lignes = ["class %s(%s):" % (self.classe, "Scene" if self.scene else "Sprite"),
                  "    nom = %s" % litteral_texte(self.nom), "    costumes = ["]
        for x in c["costumes"]:
            if x["dataFormat"] == "svg" and b"<text" in self.projet.zip.read(x["md5ext"]):
                self.probleme("costume « %s » : texte dans une image vectorielle "
                              "(dans l'éditeur : convertir en bitmap)" % x["name"])
            k = x.get("bitmapResolution", 1) or 1
            lignes.append("        Costume(%s, %s, centre=(%s, %s))," % (
                litteral_texte(x["name"]), litteral_texte(self.fichiers[id(x)]),
                propre(x["rotationCenterX"] / k), propre(x["rotationCenterY"] / k)))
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
                if c.get("rotationStyle") == "all around":
                    depart["direction"] = propre(c["direction"])
                else:
                    self.probleme("style de rotation « %s »" % c["rotationStyle"])
        if c["currentCostume"]:
            depart["costume"] = c["currentCostume"] + 1
        if depart:
            lignes.append("    depart = {%s}" % ", ".join('"%s": %s' % kv for kv in depart.items()))
        if not self.scene and c["variables"]:
            lignes += ["", "    # Variables de ce sprite"]
            lignes += ["    %s = %s" % (self.projet.variables[i][5:], litteral(v[1]).texte)
                       for i, v in c["variables"].items()]
        for m in self.methodes():
            lignes += [""] + ["    " + l for l in m]
        return lignes

    # --- images et sons
    def _nommer_medias(self):
        for genre, medias in (("images", self.json["costumes"]), ("sons", self.json["sounds"])):
            pris = set()
            for x in medias:
                ext = "png" if genre == "images" else x["dataFormat"]
                base = identifiant(self.classe + "_" + x["name"], set()).lower()
                n, i = base, 2
                while n in pris:
                    n, i = "%s_%d" % (base, i), i + 1
                pris.add(n)
                self.fichiers[id(x)] = "%s/%s.%s" % (genre, n, ext)

    def exporter_medias(self, dossier):
        for x in self.json["costumes"] + self.json["sounds"]:
            donnees = self.projet.zip.read(x["md5ext"])
            cible = os.path.join(dossier, self.fichiers[id(x)])
            k = x.get("bitmapResolution", 1) or 1
            if cible.endswith(".png") and (x["dataFormat"] != "png" or k != 1):
                # Tout est mis à la taille finale ici, sur le PC, pas sur le Pi.
                image = pygame.image.load(io.BytesIO(donnees), "x." + x["dataFormat"])
                if k != 1:
                    copie = pygame.Surface(image.get_size(), pygame.SRCALPHA)
                    copie.blit(image, (0, 0))
                    image = pygame.transform.smoothscale(
                        copie, [max(1, round(t / k)) for t in image.get_size()])
                pygame.image.save(image, cible)
            else:
                with open(cible, "wb") as f:
                    f.write(donnees)


def litteral_texte(t):
    return json.dumps(t, ensure_ascii=False)


def propre(n):
    return int(n) if n == int(n) else round(n, 4)


def augmenter(nom, v):
    if re.fullmatch(r"-[\w.]+", v):
        return "%s -= %s" % (nom, v[1:])
    return "%s += %s" % (nom, v)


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
