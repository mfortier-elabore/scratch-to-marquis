"""Vérifie les blocs de base : la même partie que TurboWarp, image par image,
puis ce que la comparaison ne voit pas (sons, questions, recommencer, sauvegarde).

    python -m unittest discover tests
"""

import ast
import base64
import gzip
import json
import os
import sys
import tempfile
import time
import unittest

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import comparer
from comparer import RACINE, differences, marquis, ouvrir, pygame, traduire
sys.path.insert(0, os.path.join(RACINE, "exemples"))
from blocs import *


def reference(nom):
    with gzip.open(os.path.join(ICI, nom + "_reference.json.gz"), "rt", encoding="utf-8") as f:
        images = json.load(f)["images"]
    with open(os.path.join(ICI, nom + "_scenario.json"), encoding="utf-8") as f:
        return images, json.load(f)


class CommeTurboWarp(unittest.TestCase):
    maxDiff = None

    def comparer(self, projet, nom):
        images, scenario = reference(nom)
        self.assertEqual(differences(images, comparer.jouer(projet, scenario)), [])

    def test_tous_les_blocs(self):
        self.comparer(os.path.join(ICI, "temoins.sb3"), "temoins")

    def test_casse_briques(self):
        self.comparer(os.path.join(RACINE, "exemples", "casse-briques", "casse_briques.sb3"), "casse_briques")

    def test_blocs_marquis(self):
        self.comparer(os.path.join(ICI, "marquis.sb3"), "marquis")

    def test_canons(self):
        self.comparer(os.path.join(RACINE, "exemples", "canons", "canons.sb3"), "canons")

    def test_syntaxe_python_37(self):
        with tempfile.TemporaryDirectory() as d:
            for projet in (os.path.join(ICI, "temoins.sb3"), os.path.join(ICI, "marquis.sb3"),
                           os.path.join(RACINE, "exemples", "canons", "canons.sb3"),
                           os.path.join(RACINE, "exemples", "casse-briques", "casse_briques.sb3")):
                with open(traduire.Projet(projet).exporter(d), encoding="utf-8") as f:
                    ast.parse(f.read(), feature_version=(3, 7))


class Manettes(unittest.TestCase):
    class Appareil:
        """Une manette pygame, sans l'appareil."""
        def __init__(self, nom="Generic USB Joystick", boutons=(), axes=(0, 0), croix=()):
            self.nom, self.enfonces, self.axes, self.croix = nom, boutons, axes, croix

        def get_numbuttons(self): return 12
        def get_button(self, n): return n in self.enfonces
        def get_numaxes(self): return len(self.axes)
        def get_axis(self, n): return self.axes[n]
        def get_numhats(self): return len(self.croix)
        def get_hat(self, n): return self.croix[n]

    def appuis(self, numero=1, **etat):
        jeu = marquis.Jeu("essai")
        jeu.clavier = lambda touche: False
        jeu._appareils = [self.Appareil(**etat)]
        jeu._boutons = [{"A": 2, "B": 3, "X": 0, "Y": 1, "Start": 4, "Select": 5}]
        return {b for b in ("gauche", "droite", "haut", "bas", "A", "B", "X", "Y", "L", "R", "Start", "Select")
                if jeu.joueur(numero).appuie(b)}

    def test_boutons_et_directions(self):
        self.assertEqual(self.appuis(), set())
        self.assertEqual(self.appuis(boutons=(2, 4)), {"A", "Start"})
        self.assertEqual(self.appuis(axes=(-1, 1)), {"gauche", "bas"})
        self.assertEqual(self.appuis(axes=(0.1, -0.1)), set())
        self.assertEqual(self.appuis(axes=(), croix=((1, 1),)), {"droite", "haut"})
        self.assertEqual(self.appuis(numero=2, boutons=(2,)), set())


class NomsDeFichiers(unittest.TestCase):
    def test_sans_accent_ni_doublon(self):
        """« Été » et « ete » ne se marchent pas dessus, même sous Windows."""
        with tempfile.TemporaryDirectory() as d:
            pygame.init()
            p = Projet()
            carre = rectangle(4, 4, (0, 0, 0))
            p.cible("Stage", [p.costume("arrière-plan", carre)])
            for nom in ("Été", "ete", "夏"):
                p.cible(nom, [p.costume("à", carre), p.costume("A", carre)])
            chemin = os.path.join(d, "Drôle de jeu.sb3")
            p.enregistrer(chemin, 480, 360, 30, extensions=[], options=None)
            fichier = traduire.Projet(chemin).exporter(d)
            self.assertEqual(os.path.basename(fichier), "drole_de_jeu.py")
            images = os.listdir(os.path.join(os.path.dirname(fichier), "images"))
            self.assertEqual(len(images), 7)
            self.assertTrue(all(n.isascii() for n in images))


class Dessins(unittest.TestCase):
    def test_photo_dans_un_dessin(self):
        """Une image bitmap collée dans un costume vectoriel garde sa place et son ordre."""
        pygame.init()
        carre = pygame.Surface((4, 4))
        carre.fill((0, 0, 255))
        photo = base64.b64encode(png(carre)).decode()
        svg = """<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
            width="20" height="10" viewBox="0,0,20,10"><rect width="20" height="10" fill="#ff0000"/>
            <image x="10" y="4" width="4" height="4" transform="scale(1,1)" xlink:href="data:image/png;base64,%s"/>
            <rect x="12" y="4" width="2" height="4" fill="#00ff00"/></svg>""" % photo
        image = traduire.dessiner_svg(svg.encode())
        self.assertEqual([tuple(image.get_at((x, 6)))[:3] for x in (5, 11, 13)],
                         [(255, 0, 0), (0, 0, 255), (0, 255, 0)])

    def test_dessin_vide(self):
        image = traduire.dessiner_svg(b'<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"></svg>')
        self.assertEqual(image.get_size(), (1, 1))


def menu_son(nom): return Menu("sound_sounds_menu", {"SOUND_MENU": nom})
def jouer_son(nom): return B("sound_play", SOUND_MENU=menu_son(nom))


class PetitProjet(unittest.TestCase):
    """Un projet fabriqué pour chaque test, joué en temps réel."""

    def lancer(self, *scripts, variables=None):
        pygame.init()
        p = Projet()
        carre = rectangle(40, 40, (255, 0, 0))
        p.cible("Stage", [p.costume("fond", rectangle(480, 360, (255, 255, 255)))], variables=variables or {})
        s = p.cible("Sprite", [p.costume("carre", carre)], [p.son("bip", son(440, 0.3))])
        for i, blocs in enumerate(scripts):
            s.script(0, 200 * i, *blocs)
        self.dossier = tempfile.TemporaryDirectory()
        self.addCleanup(self.dossier.cleanup)
        chemin = os.path.join(self.dossier.name, "petit.sb3")
        p.enregistrer(chemin, 480, 360, 30, extensions=[], options=None)
        self.fichier = traduire.Projet(chemin).exporter(self.dossier.name)
        self.jeu, classes = ouvrir(self.fichier)
        self.addCleanup(comparer.marquis.fermer)
        self.jeu.preparer(classes, os.path.dirname(self.fichier))
        return self.jeu

    def images(self, n=1, attente=0.0):
        for _ in range(n):
            self.assertTrue(self.jeu._evenements())
            self.jeu._avancer_scripts()
            self.jeu.dessiner()
            time.sleep(attente)

    def touche(self, code, texte=""):
        pygame.event.post(pygame.event.Event(pygame.KEYDOWN, key=code, unicode=texte, mod=0))
        if texte:
            pygame.event.post(pygame.event.Event(pygame.TEXTINPUT, text=texte))

    def test_question(self):
        jeu = self.lancer([drapeau(), B("sensing_askandwait", QUESTION="Ton nom ?"),
                           mettre("nom", B("sensing_answer"))], variables={"nom": "personne"})
        self.images(3)
        for lettre in "Zoé!":
            self.touche(ord(lettre.lower()), lettre)
        self.touche(pygame.K_BACKSPACE)
        self.images(2)
        self.assertEqual(jeu.nom, "personne")
        self.touche(pygame.K_RETURN)
        self.images(3)
        self.assertEqual(jeu.nom, "Zoé")

    def test_son_jusqu_au_bout(self):
        jeu = self.lancer([drapeau(), B("sound_playuntildone", SOUND_MENU=menu_son("bip")), mettre("fini", 1)],
                          variables={"fini": 0})
        debut = time.time()
        while not jeu.fini and time.time() < debut + 3:
            self.images(1, 0.01)
        self.assertEqual(jeu.fini, 1)
        self.assertGreater(time.time() - debut, 0.2)

    def test_hauteur_volume_et_cote(self):
        effet = lambda nom, v: B("sound_seteffectto", {"EFFECT": nom}, VALUE=v)
        jeu = self.lancer([drapeau(), B("sound_setvolumeto", VOLUME=50), effet("PAN", -100), jouer_son("bip")],
                          [B("event_whenkeypressed", {"KEY_OPTION": "a"}), effet("PITCH", 120), jouer_son("bip")])
        s = jeu.sprite("Sprite")
        self.images(4)  # le volume et l'effet prennent une image chacun, comme dans Scratch
        normal = s._canaux["bip"].get_sound().get_length()
        self.assertAlmostEqual(normal, 0.3, delta=0.02)
        self.assertGreater(s._gauche_droite()[0], 0.5)
        self.assertAlmostEqual(s._gauche_droite()[1], 0)
        self.touche(pygame.K_a, "a")
        self.images(4)
        self.assertAlmostEqual(s._canaux["bip"].get_sound().get_length(), normal / 2, delta=0.02)  # une octave

    def test_son_arrete_avec_son_script(self):
        stop = B("control_stop", {"STOP_OPTION": "other scripts in sprite"},
                 mutation={"tagName": "mutation", "children": [], "hasnext": "true"})
        jeu = self.lancer([drapeau(), B("sound_playuntildone", SOUND_MENU=menu_son("bip")), mettre("fini", 1)],
                          [B("event_whenkeypressed", {"KEY_OPTION": "a"}), stop], variables={"fini": 0})
        s = jeu.sprite("Sprite")
        self.images(2)
        self.assertTrue(s._attendus[0][0].get_busy())
        self.touche(pygame.K_a, "a")
        self.images(2)
        self.assertEqual((s._attendus, jeu.fini), ([], 0))

    def test_clic(self):
        jeu = self.lancer([B("event_whenthisspriteclicked"), ajouter("clics", 1)], variables={"clics": 0})
        self.images()
        for place in ((240, 180), (20, 20)):
            for genre in (pygame.MOUSEBUTTONDOWN, pygame.MOUSEBUTTONUP):
                pygame.event.post(pygame.event.Event(genre, pos=place, button=1))
            self.images(2)
        self.assertEqual(jeu.clics, 1)

    def test_recommencer(self):
        stop = B("control_stop", {"STOP_OPTION": "all"},
                 mutation={"tagName": "mutation", "children": [], "hasnext": "false"})
        jeu = self.lancer([drapeau(), ajouter("parties", 1), B("control_wait", DURATION=0.05), stop],
                          variables={"parties": 0})
        self.images(1)
        self.touche(pygame.K_RETURN)  # la partie n'est pas finie : Entrée ne fait rien
        self.images(5, 0.02)
        self.assertEqual(jeu.parties, 1)
        self.touche(pygame.K_RETURN)
        self.images(5, 0.02)
        self.assertEqual(jeu.parties, 2)
        self.touche(pygame.K_F5)
        self.images(1)
        self.assertEqual(jeu.parties, 3)

    def test_sauvegarde(self):
        jeu = self.lancer([drapeau(), ajouter("record", 5)], variables={"record": 0})
        jeu.conserver("record")
        dossier = os.path.dirname(self.fichier)
        jeu._charger_sauvegarde(dossier)
        self.images(1)
        jeu._sauvegarder()
        jeu.record = 0
        jeu._charger_sauvegarde(dossier)
        self.assertEqual(jeu.record, 5)


if __name__ == "__main__":
    unittest.main()
