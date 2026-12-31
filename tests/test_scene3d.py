"""La vraie 3D : chaque bloc se traduit, et ce qu'il appelle existe dans le moteur."""

import os
import re
import sys
import tempfile
import unittest

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
for sous in ("exemples", "traducteur", "moteur"):
    sys.path.insert(0, os.path.join(RACINE, sous))
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")
import blocs
import marquis
import traduire

ANCIENS = {"3dMurs", "3dVoir", "3dArreter", "3dMarcher", "3dDistance"}  # la vue 3D du labyrinthe


def blocs_de_l_extension():
    """{opcode: {argument: valeur de départ, ou premier choix du menu}}"""
    with open(os.path.join(RACINE, "extension", "marquis.js"), encoding="utf-8") as f:
        code = f.read()
    menus = {nom: [c.replace("\\'", "'") for c in re.findall(r"'((?:[^'\\]|\\.)*)'", choix)]
             for nom, choix in re.findall(r"(\w+): \{acceptReporters: false, items: (.*)\}", code)}
    for ligne in re.findall(r"\{opcode: '3d.*", code):
        opcode = re.search(r"'(3d\w+)'", ligne).group(1)
        if opcode in ANCIENS:
            continue
        suite = ligne.partition("arguments: ")[2]
        arguments = {}
        for nom, genre in re.findall(r"(\w+): (n\(|menu\('\w+'\)|coul\(|\{type)", suite):
            arguments[nom] = menus[genre[6:-2]] if genre.startswith("menu") else {"n(": 1, "coul(": "#ff8800", "{type": "texte"}[genre]
        yield opcode, arguments


class Scene3D(unittest.TestCase):
    def traduire(self, blocs_, **options):
        p = blocs.Projet()
        blocs.pygame.init()
        p.cible("Stage", [p.costume("fond", blocs.rectangle(480, 360, (0, 0, 0)))], variables={"v": 0})
        s = p.cible("sprites3d", [p.costume("s", blocs.rectangle(8, 8, (0, 0, 0)))])
        s.script(0, 0, blocs.drapeau(), *blocs_)
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "essai.sb3")
            p.enregistrer(chemin, 480, 360, extensions=("marquis",), **options)
            projet = traduire.Projet(chemin)
            projet.exporter(d)
            fichiers = {os.path.relpath(os.path.join(r, n), d) for r, _, noms in os.walk(d) for n in noms}
            with open(os.path.join(d, "essai", "essai.py"), encoding="utf-8") as f:
                return f.read(), projet.problemes, fichiers

    def test_tous_les_blocs(self):
        vus = 0
        for opcode, arguments in blocs_de_l_extension():
            longs = max([len(v) for v in arguments.values() if isinstance(v, list)] or [1])
            for i in range(longs):
                champs = {n: v[i % len(v)] for n, v in arguments.items() if isinstance(v, list)}
                b = blocs.B("marquis_" + opcode, champs, **{n: v for n, v in arguments.items() if not isinstance(v, list)})
                if opcode in ("3dDuree", "3dValeur", "3dDistanceVers"):
                    b = blocs.mettre("v", b)
                elif opcode in ("3dTouche", "3dAuSol"):
                    b = blocs.si(b, blocs.mettre("v", 1))
                with self.subTest(bloc=opcode, **champs):
                    code, problemes, _ = self.traduire([b])
                    self.assertEqual(problemes, [])
                    compile(code, "essai.py", "exec")
                    appels = re.findall(r"\b(objet3d|scene3d)\.(\w+)", code)
                    self.assertTrue(appels, code)
                    for quoi, nom in appels:
                        self.assertTrue(hasattr(marquis.Objet3D if quoi == "objet3d" else marquis.Scene3D, nom), nom)
                vus += 1
        self.assertGreater(vus, 80)

    def test_modele(self):
        code, _, fichiers = self.traduire([blocs.modele3d("chat")], modeles={"chat": b"glTF"})
        self.assertIn('self.objet3d.modele("chat")', code)
        self.assertIn(os.path.join("essai", "modeles", "chat.glb"), fichiers)

    def test_shader_lisible(self):
        code, _, _ = self.traduire([blocs.fragments3d("float a = 1.0;\ncouleur *= a;")])
        self.assertIn('self.objet3d.shader("""\nfloat a = 1.0;\ncouleur *= a;\n""")', code)

    def test_conseil(self):
        import ast
        oubli = list(traduire.conseils(ast.parse('self.objet3d.animer("rotation", 0, 90, 0)')))
        self.assertEqual(len(oubli), 1)
        self.assertEqual(list(traduire.conseils(ast.parse('def f(self):\n yield from self.objet3d.animer("rotation", 0, 90, 0)'))), [])

    def test_hors_de_la_page(self):
        with self.assertRaisesRegex(RuntimeError, "seulement dans la page web"):
            marquis.Jeu("essai").scene3d.fond("#000000")


if __name__ == "__main__":
    unittest.main()
