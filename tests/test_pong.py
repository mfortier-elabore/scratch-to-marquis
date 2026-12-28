"""Vérifie que le Pong traduit se joue comme l'original en blocs.

    python -m unittest discover tests
"""

import ast
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile

os.environ["SDL_VIDEODRIVER"] = "dummy"
os.environ["SDL_AUDIODRIVER"] = "dummy"
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
PONG = os.path.join(RACINE, "exemples", "pong", "pong.sb3")
sys.path.insert(0, os.path.join(RACINE, "traducteur"))
import traduire


class Pong(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dossier = tempfile.TemporaryDirectory()
        cls.fichier = traduire.Projet(PONG).exporter(cls.dossier.name)

    @classmethod
    def tearDownClass(cls):
        cls.dossier.cleanup()

    def test_meme_partie_que_turbowarp(self):
        """Mêmes touches, même partie, image par image."""
        with open(os.path.join(ICI, "pong_reference.json")) as f:
            ref = json.load(f)
        spec = importlib.util.spec_from_file_location("pong_traduit", self.fichier)
        sys.path.insert(0, os.path.dirname(self.fichier))
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        jeu, temps, touches = m.jeu, [0.0], set()

        def horloge():
            temps[0] += 0.0002
            return temps[0]

        jeu.horloge = horloge
        jeu.clavier = lambda t: t in touches
        jeu.preparer([m.Fond, m.Balle, m.Raquette1, m.Raquette2, m.Score1, m.Score2, m.Message],
                     os.path.dirname(self.fichier))
        s = {x.nom: x for x in jeu.sprites}
        for i, (attendu, t) in enumerate(zip(ref["images"], ref["touches"])):
            touches = set(t)
            debut = temps[0]
            jeu._avancer_scripts()
            temps[0] = max(temps[0], debut + 1 / 60)
            obtenu = [s["Balle"].x, s["Balle"].y, s["Raquette 1"].y, s["Raquette 2"].y,
                      jeu.score_1, jeu.score_2, jeu.gagnant, s["Score 1"]._costume,
                      s["Score 2"]._costume, s["Message"]._costume,
                      int(s["Message"]._visible), int(s["Balle"]._visible)]
            self.assertEqual(obtenu, attendu, "image %d" % i)

    def test_syntaxe_python_37(self):
        for nom in (self.fichier, os.path.join(os.path.dirname(self.fichier), "marquis.py")):
            with open(nom, encoding="utf-8") as f:
                ast.parse(f.read(), feature_version=(3, 7))

    def test_lanceur_en_fins_de_ligne_unix(self):
        for nom in ("pong.sh", os.path.join("pong", "lancer.sh")):
            with open(os.path.join(self.dossier.name, nom), "rb") as f:
                self.assertNotIn(b"\r", f.read())

    def test_tester_refuse_un_autre_fichier(self):
        """Le mauvais fichier glissé donne un message, avant toute installation."""
        r = subprocess.run([sys.executable, os.path.join(RACINE, "tester.py"), __file__],
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.assertEqual(r.returncode, 1)
        self.assertIn(b"pas un projet .sb3", r.stderr)

    def test_bloc_inconnu_refuse(self):
        """Un bloc non traduit est nommé, et rien n'est écrit."""
        with zipfile.ZipFile(PONG) as z:
            contenu = {n: z.read(n) for n in z.namelist()}
        p = json.loads(contenu["project.json"])
        for b in p["targets"][1]["blocks"].values():
            if b["opcode"] == "looks_hide":
                b["opcode"] = "music_playDrumForBeats"
        contenu["project.json"] = json.dumps(p).encode()
        with tempfile.TemporaryDirectory() as d:
            chemin = os.path.join(d, "x.sb3")
            with zipfile.ZipFile(chemin, "w") as z:
                for n, v in contenu.items():
                    z.writestr(n, v)
            with self.assertRaisesRegex(traduire.ErreurTraduction, "Balle : bloc music_playDrumForBeats"):
                traduire.Projet(chemin).exporter(os.path.join(d, "sortie"))
            self.assertFalse(os.path.exists(os.path.join(d, "sortie")))


class FausseManette:
    def __init__(self, axes=(), boutons=(), croix=()):
        self.a, self.b, self.c = axes, boutons, croix

    def get_numaxes(self): return len(self.a)
    def get_axis(self, i): return self.a[i]
    def get_numbuttons(self): return len(self.b)
    def get_button(self, i): return self.b[i]
    def get_numhats(self): return len(self.c)
    def get_hat(self, i): return self.c[i]


class Manettes(unittest.TestCase):
    def manette(self, **k):
        return traduire.marquis.Manette([FausseManette(**k)])

    def test_croix_en_axes(self):
        """Les manettes DragonRise envoient leur croix sur les axes 0 et 1."""
        self.assertEqual(self.manette(axes=(0, -1), boutons=(0,) * 10).axe(2), -1)

    def test_croix_en_chapeau(self):
        m = self.manette(axes=(0, 0), boutons=(0,) * 10, croix=((0, -1),))
        self.assertTrue(m.bouton(14))
        self.assertFalse(m.bouton(13))

    def test_stick_presque_au_centre(self):
        self.assertEqual(self.manette(axes=(0.05, 0.05)).axe(2), 0)

    def test_boutons(self):
        m = self.manette(boutons=(0, 0, 1))
        self.assertTrue(m.bouton(3) and m.bouton("tous"))
        self.assertFalse(m.bouton(1) or m.bouton(12))


if __name__ == "__main__":
    unittest.main()
