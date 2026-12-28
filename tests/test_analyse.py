"""Vérifie l'aide de l'éditeur de code. Demande `pip install jedi pyflakes`."""

import json
import os
import sys
import unittest
import zipfile

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(RACINE, "web"), os.path.join(RACINE, "exemples")]
try:
    import analyse
except ImportError:
    raise unittest.SkipTest("pip install jedi pyflakes")
from blocs import *

LIBRE = {"avant": "", "apres": "", "retrait": 0}


def projet(*scripts, code=None):
    """Un project.json avec ces scripts, et l'identifiant du bloc Python « ICI »."""
    p = Projet()
    fond = p.costume("fond", rectangle(48, 36, (255, 255, 255)))
    p.cible("Stage", [fond], variables={"score": 0, "record": 0})
    s = p.cible("Héros", [p.costume("carré", rectangle(4, 4, (255, 0, 0)))], variables={"énergie": 0}, listes=["sac"])
    for blocs in scripts:
        s.script(0, 0, *blocs)
    chemin = "/tmp/analyse.sb3"
    p.enregistrer(chemin, 480, 360, 30, extensions=("marquis",))
    j = json.loads(zipfile.ZipFile(chemin).read("project.json"))
    bloc = next(i for c in j["targets"] for i, b in c["blocks"].items() if b["inputs"].get("CODE", [0, [0, ""]])[1][1] == "ICI")
    return j, bloc


class Contexte(unittest.TestCase):
    def noms(self, ctx, code="", ligne=1):
        return {g["nom"]: [c["code"] for c in g["choix"]] for g in analyse.disponible(ctx, code, ligne)}

    def test_dans_un_script(self):
        ctx = analyse.contexte(*projet([drapeau(), python("total = 3"), toujours(python("ICI"))]), "python")
        self.assertEqual(ctx["retrait"], 12)
        d = self.noms(ctx)
        self.assertEqual(d["Dans ce script"], ["total"])
        self.assertIn("self.énergie", d["Variables de ce sprite"])
        self.assertIn("self.sac", d["Variables de ce sprite"])
        self.assertIn("jeu.score", d["Variables pour tous"])

    def test_pas_encore_accroche(self):
        ctx = analyse.contexte(*projet([python("ICI")]), "python")
        self.assertIn("class Héros", ctx["avant"])

    def test_bloc_personnalise_jamais_appele(self):
        tete, _ = definir("sauter de %s", "hauteur")
        ctx = analyse.contexte(*projet([tete, python("ICI")]), "python")
        self.assertEqual(self.noms(ctx)["Reçu par ce bloc"], ["hauteur"])
        self.assertEqual(analyse.couleurs(ctx, "self.y += hauteur")[-2], analyse.GENRES.index("parametre"))

    def test_valeur(self):
        for blocs in ([drapeau(), mettre("score", plus(1, valeur_python("ICI")))], [mettre("score", valeur_python("ICI"))]):
            ctx = analyse.contexte(*projet(blocs), "pythonValeur")
            self.assertIn("jeu.score = ", ctx["avant"])
            self.assertEqual(analyse.erreurs(ctx, "self.x + 1  # note"), [])
            self.assertIn("jeu.record", self.noms(ctx)["Variables pour tous"])

    def test_malgre_un_bloc_inconnu(self):
        ctx = analyse.contexte(*projet([drapeau(), B("inconnu_bloc"), python("if"), python("ICI")]), "python")
        self.assertIn("class Héros", ctx["avant"])


class Ecrire(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tete, _ = definir("sauter de %s", "hauteur")
        cls.ctx = analyse.contexte(*projet([drapeau(), si(sup(1, 0), python("ICI"))], [tete, python("yield")]), "python")

    def completer(self, code):
        lignes = code.split("\n")
        return [c["nom"] for c in analyse.completer(self.ctx, code, len(lignes), len(lignes[-1]) + 1)]

    def test_completer(self):
        self.assertEqual(self.completer("self.")[:2], ["énergie", "sac"])
        self.assertIn("aller_a", self.completer("self.al"))
        self.assertEqual(self.completer("a = 1\njeu.")[:2], ["score", "record"])
        self.assertIn("hasard", self.completer("has"))
        self.assertIn("append", self.completer("l = []\nl.app"))
        self.assertIn("envoyer", self.completer("jeu."))

    def messages(self, code):
        return [(l, m) for l, c, f, g, m in analyse.erreurs(self.ctx, code)]

    def test_erreurs(self):
        self.assertEqual(self.messages("self.x += 1\nreturn"), [])
        self.assertEqual(self.messages("mot = '''a\nb'''\njeu.score = mot\nself.nouveau = 2\nself.nouveau += 1"), [])
        self.assertIn("il manque", self.messages("a = 1\nif a\n    self.x = 1")[0][1])
        self.assertEqual(self.messages("self.x = truc"), [(1, "« truc » n'existe pas")])
        self.assertEqual(self.messages("a = 1\nself.energie = 2\nself.x = self.énergi + a"),
                         [(3, "ce sprite n'a pas de « énergi ». Est-ce « énergie » ?")])
        self.assertIn("ne finit jamais", self.messages("while True:\n    self.x += 1")[0][1])
        self.assertIn("yield from self.sauter_de", self.messages("self.sauter_de(3)")[0][1])
        self.assertEqual(self.messages("break")[0][0], 1)

    def test_place_des_erreurs(self):
        self.assertEqual(analyse.erreurs(self.ctx, "a = 1\nself.x = é + a + truc")[1][:3], (2, 18, 22))

    def test_couleurs(self):
        genres = analyse.couleurs(self.ctx, "self.x = self.énergie + jeu.score + hasard(1, 2)")[3::5]
        self.assertEqual([analyse.GENRES[g] for g in genres], ["soi", "moteur", "soi", "sprite", "soi", "jeu", "fonction"])

    def test_survol_et_signature(self):
        self.assertIn("variable de ce sprite", analyse.survoler(self.ctx, "self.énergie = 1", 1, 8)["aide"])
        self.assertIn("glisser(secondes, x, y)", analyse.survoler(self.ctx, "yield from self.glisser(1, 2, 3)", 1, 20)["titre"])
        s = analyse.signature(self.ctx, "self.aller_a(1, ", 1, 17)
        self.assertEqual((s["nom"], s["params"], s["actif"]), ("aller_a", ["x", "y"], 1))

    def test_fichier_complet(self):
        code = self.ctx["avant"] + " " * 12 + "pass" + self.ctx["apres"]
        self.assertEqual(analyse.erreurs(LIBRE, code), [])
        self.assertIn((0, "Héros"), [(n, t) for _, n, t in analyse.plan(code)])
        self.assertEqual([g["nom"] for g in analyse.disponible(LIBRE, code, code.split("\n").index("    def sauter_de(self, hauteur):") + 2)][0], "Reçu par ce bloc")
        ligne = code.split("\n").index(" " * 12 + "pass") + 1
        self.assertIn("énergie", [c["nom"] for c in analyse.completer(LIBRE, code.replace(" " * 12 + "pass", " " * 12 + "self."), ligne, 18)])


if __name__ == "__main__":
    unittest.main()
