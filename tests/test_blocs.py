"""Vérifie les blocs de base : la même partie que TurboWarp, image par image,
puis ce que la comparaison ne voit pas (sons, questions, recommencer, sauvegarde).

    python -m unittest discover tests
"""

import ast
import zipfile
import collections
import base64
import gzip
import importlib.util
import json
import os
import sys
import tempfile
import types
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

    def test_camera(self):
        self.comparer(os.path.join(ICI, "camera.sb3"), "camera")

    def test_niveau(self):
        """Les tuiles solides, les plateformes, le trou et les bords d'un monde
        qui commence au coin de l'écran."""
        self.comparer(os.path.join(ICI, "niveau.sb3"), "niveau")

    def test_grimpette(self):
        self.comparer(os.path.join(RACINE, "exemples", "grimpette", "grimpette.sb3"), "grimpette")

    def test_musique(self):
        """Les notes arrivent au même moment, à deux images près."""
        images, scenario = reference("musique")
        voulu = images[-1][1]["Stage/notes"]
        obtenu = comparer.jouer(os.path.join(ICI, "musique.sb3"), scenario)[-1][1]["Stage/notes"]
        self.assertEqual(len(obtenu), len(voulu))
        for a, b in zip(sorted(map(float, obtenu)), sorted(map(float, voulu))):
            self.assertAlmostEqual(a, b, delta=0.07)

    def test_labyrinthe(self):
        """Le joueur avance jusqu'au mur au bout du couloir, sans le traverser."""
        etats = comparer.jouer(os.path.join(RACINE, "exemples", "labyrinthe", "labyrinthe.sb3"), {
            "images": 200, "cadence": 30, "touches": [[5, 145, "haut"]]})
        x, y = etats[-1][0]["Joueur"][0][:2]
        self.assertEqual(x, -260)
        self.assertTrue(66 < y < 70, y)

    def test_syntaxe_python_37(self):
        with tempfile.TemporaryDirectory() as d:
            for projet in (os.path.join(ICI, "temoins.sb3"), os.path.join(ICI, "marquis.sb3"),
                           os.path.join(ICI, "camera.sb3"), os.path.join(ICI, "musique.sb3"), os.path.join(ICI, "niveau.sb3"),
                           os.path.join(RACINE, "exemples", "canons", "canons.sb3"),
                           os.path.join(RACINE, "exemples", "casse-briques", "casse_briques.sb3")):
                with open(traduire.Projet(projet).exporter(d), encoding="utf-8") as f:
                    ast.parse(f.read(), feature_version=(3, 7))


class Musique(unittest.TestCase):
    """Les vrais sons de musique.zip et un faux piano."""

    def setUp(self):
        pygame.mixer.init(44100, -16, 2, 512)
        self.jeu = marquis.Jeu("essai")
        self.sprite = marquis.Sprite.__new__(marquis.Sprite)
        self.sprite._instrument, self.sprite._volume = 1, 80

    def tearDown(self): pygame.mixer.quit()

    def frequence(self, son, taux=44100):
        """Compte les passages par zéro du début de la note."""
        voie = memoryview(son.get_raw()).cast("h")[::2].tolist()[taux // 10:taux // 10 + taux // 5]
        sommet = max(voie) / 3
        n, haut = 0, False
        for v in voie:
            if not haut and v > sommet:
                n, haut = n + 1, True
            elif haut and v < -sommet:
                haut = False
        return n * 5

    def test_hauteur_des_notes(self):
        m = self.jeu._musique
        for rapide in (marquis.audioop, None):
            marquis.audioop, garde = rapide, marquis.audioop
            m._notes.clear()
            try:
                for note in (62, 65, 72):  # la flûte, au-dessus de son do
                    self.assertAlmostEqual(self.frequence(m._a_la_hauteur(13, (60,), note, 1)),
                                           440 * 2 ** ((note - 69) / 12), delta=8)
            finally:
                marquis.audioop = garde

    def test_tous_les_instruments(self):
        m = self.jeu._musique
        for i, (_, notes) in enumerate(marquis.INSTRUMENTS):
            for n in notes:
                self.assertIsNotNone(m._enregistre("%d-%d" % (i + 1, n)))
        for i in range(18):
            self.assertIsNotNone(m._enregistre("t-%d" % (i + 1)))

    def test_message_midi_en_morceaux(self):
        recus, reste = [], [0, []]
        for bout in (b"\x40\x90\x3c", b"\x64\xf8\x40", b"\x7f\x3c\x00\xc0\x05\x80\x40\x00"):
            recus += marquis.Piano._decoder(reste, bout)
        self.assertEqual(recus, [(0x90, 60, 100), (0x90, 64, 127), (0x90, 60, 0), (0xC0, 5, 0), (0x80, 64, 0)])

    def test_accord(self):
        jeu, p, vus = self.jeu, self.jeu.piano, []
        messages = [(0x90, 60, 127), (0x90, 64, 64), (0x80, 60, 0)]
        p._ouvert, p._recevoir = True, lambda: [messages.pop(0) for _ in messages[:]]
        jeu._demarrer = lambda genre, valeur: vus.append((genre, p.note, p.force))
        jeu.piano.jouer_avec(self.sprite)
        for _ in range(3):
            p._avancer()
        self.assertEqual(vus, [("piano", 60, 100), ("piano", 64, 50)])
        self.assertTrue(p.enfoncee(64))
        self.assertFalse(p.enfoncee(60))
        self.assertEqual([n[2] for n in jeu._musique._en_cours], [0, marquis.math.inf])


class VueEn3D(unittest.TestCase):
    def setUp(self):
        self.ouvert = Jouet(["111111", "1  2 1", "1 11 1", "1    1", "111111"])

    def test_distances(self):
        jeu, oeil = self.ouvert.jeu, self.ouvert.oeil
        oeil.aller_a(-60, 40)  # la case en haut à gauche
        for direction, voulu in ((90, 60), (0, 20), (-90, 20), (180, 100)):
            oeil.direction = direction
            self.assertAlmostEqual(jeu.vue3d.distance_du_mur(oeil), voulu)
        self.assertEqual(jeu.vue3d.mur_a(20, 40), "2")
        self.assertEqual(jeu.vue3d.mur_a(-60, 40), "")
        self.assertEqual(jeu.vue3d.mur_a(9999, 0), "")

    def test_murs_solides(self):
        jeu, oeil = self.ouvert.jeu, self.ouvert.oeil
        oeil.aller_a(-60, 40)
        oeil.direction = 90
        jeu.vue3d.marcher(oeil, 500)
        self.assertTrue(-13 < oeil.x <= -8, oeil.x)
        jeu.vue3d.marcher(oeil, 10, "arrière")
        self.assertTrue(-23 < oeil.x <= -18, oeil.x)
        oeil.aller_a(-60, 40)
        oeil.direction = 150  # en biais : il longe le mur jusqu'en bas
        for _ in range(100):
            jeu.vue3d.marcher(oeil, 3)
        self.assertTrue(-52 < oeil.y + 0 <= -40, oeil.y)

    def test_un_mur_cache_un_sprite(self):
        jeu, oeil, cible = self.ouvert.jeu, self.ouvert.oeil, self.ouvert.cible
        jeu.vue3d.voir(oeil)
        oeil.aller_a(-60, -40)
        oeil.direction = 90
        cible.aller_a(60, -40)
        self.assertTrue(self.ouvert.voit_la_cible())
        oeil.aller_a(-60, 40)
        cible.aller_a(60, 40)  # derrière le mur 2
        self.assertFalse(self.ouvert.voit_la_cible())
        jeu.vue3d.arreter()
        self.assertTrue(self.ouvert.voit_la_cible())

    def test_le_nom_de_l_image_d_un_mur(self):
        """« mur 1 brique » habille les murs 1, « mur » tous ceux qui n'ont pas d'image."""
        jeu = self.ouvert.jeu
        fond = jeu.sprites[0].costumes[0]
        jeu.sprites[0].costumes = [types.SimpleNamespace(nom=n, image=pygame.Surface((l, 4)))
                                   for n, l in (("ciel et sol", 1), ("Mur 1 brique", 2), ("mur 2", 3), ("mur 10 bois", 5), ("mur", 7))]
        self.assertEqual([jeu.vue3d._texture(m).get_width() for m in "123"], [2, 3, 7])
        jeu.sprites[0].costumes = [fond]

    def tearDown(self): marquis.fermer()


class Jouet:
    """Un petit jeu ouvert : un oeil, une cible rose et des murs."""

    def __init__(self, murs):
        rose = pygame.Surface((20, 20), pygame.SRCALPHA)
        rose.fill((255, 0, 200))
        with tempfile.TemporaryDirectory() as d:
            pygame.image.save(rose, os.path.join(d, "rose.png"))
            classes = [type(nom, (base,), {"nom": nom, "costumes": [marquis.Costume("rose", "rose.png", centre=(10, 10))]
                                           if nom != "Fond" else [marquis.Costume("fond", "fond.png", centre=(160, 120))]})
                       for nom, base in (("Fond", marquis.Scene), ("Oeil", marquis.Sprite), ("Cible", marquis.Sprite))]
            pygame.image.save(pygame.Surface((320, 240)), os.path.join(d, "fond.png"))
            self.jeu = marquis.Jeu("essai", 320, 240)
            self.jeu.preparer(classes, d)
        self.oeil, self.cible = self.jeu.sprites[1:]
        self.oeil.taille = 10
        self.jeu.vue3d.murs(murs, 40)

    def voit_la_cible(self):
        self.jeu.dessiner()
        e = self.jeu.ecran
        return any(e.get_at((x, y))[:3] == (255, 0, 200) for x in range(0, 320, 4) for y in range(0, 240, 4))


class MenuCommun(unittest.TestCase):
    def test_choisir_un_jeu(self):
        with tempfile.TemporaryDirectory() as d:
            for projet in ("canons/canons", "pong/pong", "grimpette/grimpette"):
                traduire.Projet(os.path.join(RACINE, "exemples", projet + ".sb3")).exporter(d)
            for nom, contenu in (("GalacticPongLauncher", "source venv/bin/activate\npython main.py"),
                                 ("doom", '"/opt/retropie/runcommand.sh" 0 _PORT_ doom')):
                with open(os.path.join(d, nom + ".sh"), "w") as f:
                    f.write("#!/bin/bash\n" + contenu + "\n")
            menu = importlib.util.spec_from_file_location("mes_jeux", os.path.join(d, "mes_jeux", "mes_jeux.py"))
            m = importlib.util.module_from_spec(menu)
            menu.loader.exec_module(m)
            essai = m.Menu()
            self.assertEqual([j.titre for j in essai.jeux], ["Canons", "Galactic Pong", "Grimpette", "Pong"])
            essai.ouvrir()
            # Le premier appui vient du jeu qu'on quitte : il ne compte pas.
            suite = [{"A"}, set(), {"droite"}, set(), {"bas"}, set(), {"Start"}, set()]
            essai.jeu.joueur = lambda n: type("J", (), {
                "manette_appuie": lambda s, b: False, "appuie": lambda s, b: b in suite[0]})()
            vrai = essai.appuis

            def appuis():
                try:
                    return vrai()
                finally:
                    suite.pop(0)
            essai.appuis = appuis
            self.assertEqual(essai.choisir().nom, "pong")
            lances, m.subprocess.call = [], lambda commande, **_: lances.append(commande) or 0
            essai.jouer(essai.jeux[3])
            self.assertEqual(lances, [["bash", os.path.join(d, "pong.sh")]])
            self.assertEqual(m.Menu().choix, 3)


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

    def test_manettes_refusees(self):
        """Dans un navigateur qui refuse les manettes, le jeu se joue au clavier."""
        jeu = marquis.Jeu()
        pygame.joystick.quit()
        jeu._trouver_manettes()
        self.assertEqual(jeu._appareils, [])
        self.assertFalse(jeu.joueur(1).manette_appuie("A"))
        self.assertEqual(jeu.manette("toutes").axe(0), 0)

    def test_touches_enfoncees_par_une_manette(self):
        """Un projet fait pour le clavier se joue à la manette, répétition comprise."""
        jeu = marquis.Jeu("essai")
        appuyees, temps = [], [0]
        jeu._appuyer, jeu.horloge, jeu._touches = appuyees.append, lambda: temps[0], collections.defaultdict(bool)
        jeu._appareils = [self.Appareil(), self.Appareil()]
        jeu._boutons = [{"A": 2}, {"A": 2}]
        jeu.touches_manettes = {1: {"gauche": ["gauche", "a"], "A": "espace", "B": "clic"}}

        def image(secondes, manette, boutons=(), axes=(0, 0)):
            temps[0] = secondes
            jeu._appareils[manette].enfonces, jeu._appareils[manette].axes = boutons, axes
            del appuyees[:]
            jeu._manettes_au_clavier()
            return len(appuyees)

        self.assertEqual(image(0, 0), 0)
        self.assertFalse(jeu.clavier("toutes"))
        self.assertEqual(image(0.1, 0, axes=(-1, 0)), 2)
        self.assertTrue(jeu.clavier("gauche") and jeu.clavier("a") and jeu.clavier("toutes"))
        self.assertEqual(image(0.2, 0), 0)
        self.assertEqual(image(0.3, 1, boutons=(2,)), 1)  # seule, la 2e manette joue aussi pour le joueur 1
        self.assertEqual([image(t, 1, boutons=(2,)) for t in (0.5, 0.79, 0.81, 0.82, 0.85)], [0, 0, 1, 0, 1])
        jeu.touches_manettes[2] = {"A": "f"}
        image(1, 1, boutons=(2,))
        self.assertTrue(jeu.clavier("f") and not jeu.clavier("espace"))

    def test_correspondance_devinee(self):
        def deviner(*sprites):
            m = traduire.Projet._deviner_manettes(["".join('jeu.clavier("%s")\n' % t for t in s) for s in sprites])
            return {j: {b: t for b, t in x.items() if t} for j, x in m.items()}
        self.assertEqual(deviner(["haut", "gauche", "espace"]), {1: {"haut": ["haut"], "gauche": ["gauche"], "A": ["espace"]}, 2: {}})
        self.assertEqual(deviner(["gauche", "a", "w"]), {1: {"haut": ["w"], "gauche": ["gauche", "a"]}, 2: {}})
        self.assertEqual(deviner(["gauche", "l", "entrée"], ["a", "d", "f"]), {
            1: {"gauche": ["gauche"], "A": ["l"], "Start": ["entrée"]}, 2: {"gauche": ["a"], "droite": ["d"], "A": ["f"]}})
        self.assertEqual(deviner(["gauche", "z"]), {1: {"gauche": ["gauche"], "A": ["z"]}, 2: {}})

    def test_commentaire_manettes(self):
        with tempfile.TemporaryDirectory() as d:
            pygame.init()
            p, carre = Projet(), rectangle(4, 4, (0, 0, 0))
            p.cible("Stage", [p.costume("fond", carre)])
            p.cible("Chat", [p.costume("chat", carre)]).script(0, 0, drapeau(), si(clavier("space"), aller(0, 0)))
            avant, apres = os.path.join(d, "avant.sb3"), os.path.join(d, "apres.sb3")
            p.enregistrer(avant, 480, 360, 30, extensions=[], options=None)
            for reglages, voulu in (("A : rien\njoueur 2, b = p et up arrow", '    2: {"B": ["p", "haut"]},\n}'), ("Z : p", None)):
                with zipfile.ZipFile(avant) as a, zipfile.ZipFile(apres, "w") as b:
                    for nom in a.namelist():
                        x = a.read(nom)
                        if nom == "project.json":
                            j = json.loads(x)
                            j["targets"][1]["comments"] = {"c": {"text": "Manettes\n" + reglages}}
                            x = json.dumps(j)
                        b.writestr(nom, x)
                if voulu:
                    self.assertIn("jeu.touches_manettes = {\n" + voulu, traduire.Projet(apres).python())
                else:
                    self.assertRaises(traduire.ErreurTraduction, traduire.Projet(apres).python)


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

    def lancer(self, *scripts, variables=None, listes=None):
        pygame.init()
        p = Projet()
        carre = rectangle(40, 40, (255, 0, 0))
        p.cible("Stage", [p.costume("fond", rectangle(480, 360, (255, 255, 255)))], variables=variables or {}, listes=listes or {})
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

    # --- blocs Python
    def refuse(self, *blocs):
        with self.assertRaises(traduire.ErreurTraduction) as e:
            self.lancer([drapeau(), *blocs], variables={"score": 0})
        return str(e.exception)

    def test_python(self):
        code = """# Compte sans toucher aux lignes d'un texte
total = 0
for i in range(1, 4):

    total += i
jeu.mot = \"\"\"deux
lignes\"\"\"
self.x = total"""
        jeu = self.lancer([drapeau(), si(test_python("not jeu.score > 3"), python(code)),
                           mettre("score", plus(valeur_python("self.x * 2  # le double"), 1)),
                           python("jeu.score += total")], variables={"score": 0, "mot": 0})
        self.images(2)
        self.assertEqual((jeu.mot, jeu.score), ("deux\nlignes", 19))
        with open(self.fichier, encoding="utf-8") as f:
            source = f.read()
        self.assertIn("if not jeu.score > 3:", source)
        self.assertNotRegex(source, r"[ ]\n")

    def test_liste_qui_dessine_une_carte(self):
        """Une rangée par ligne, tout en texte, et le jeu lit les mêmes valeurs."""
        jeu = self.lancer([drapeau(), mettre("score", plus(B("data_itemoflist", {"LIST": "carte"}, INDEX=1), 1)),
                           mettre("ou", B("data_itemnumoflist", {"LIST": "carte"}, ITEM=11111))],
                          variables={"score": 0, "ou": 0},
                          listes={"carte": ["11111", "1   1", "11111"], "prix": ["10000", "25000", "30000"], "mots": ["chat", "rien", "lion"]})
        self.images(1)
        self.assertEqual((jeu.score, jeu.ou), (11112, 1))
        with open(self.fichier, encoding="utf-8") as f:
            source = f.read()
        self.assertIn('jeu.carte = Liste([\n    "11111",\n    "1   1",\n    "11111",\n])', source)
        self.assertIn("jeu.prix = Liste([10000, 25000, 30000])", source)
        self.assertIn('jeu.mots = Liste(["chat", "rien", "lion"])', source)

    def test_python_vide(self):
        self.lancer([drapeau(), python("")], [drapeau(), python("# rien")], [drapeau(), toujours(python("\n"))])
        self.images(2)

    def test_python_qui_attend(self):
        jeu = self.lancer([drapeau(), python("for i in range(3):\n    jeu.score = i\n    yield attendre(0.05)"), mettre("score", 10)],
                          variables={"score": 0})
        self.images(1)
        self.assertEqual(jeu.score, 0)
        self.images(12, 0.03)
        self.assertEqual(jeu.score, 10)

    def test_python_dans_un_bloc_personnalise(self):
        tete, monter = definir("monter de %s", "pas")
        jeu = self.lancer([drapeau(), monter(5), python("yield from self.monter_de(7)")],
                          [tete, python("self.y += pas\nyield")])
        self.images(3)
        self.assertEqual(jeu.sprites[1].y, 12)

    def test_python_type_des_variables(self):
        """Une variable écrite en Python n'est plus sûre d'être un nombre."""
        jeu = self.lancer([drapeau(), python("jeu.score = '4'"), mettre("score", plus(var("score"), 1))], variables={"score": 0})
        self.images(1)
        self.assertEqual(jeu.score, 5)

    def test_python_refuse(self):
        self.assertIn("Sprite : Python, ligne 2 : ", self.refuse(python("a = 1\nif a")))
        self.assertIn("ne finit jamais", self.refuse(python("while True:\n    self.x += 1")))
        self.assertIn("yield from self.glisser", self.refuse(python("self.glisser(1, 0, 0)")))
        self.assertIn("yield attendre", self.refuse(python("attendre(1)")))
        self.assertIn("va dans un bloc Python", self.refuse(mettre("score", valeur_python("(yield)"))))
        self.assertIn("est déposé", self.refuse(python(var("score"))))
        tete, _ = definir("sauter")
        self.assertIn("yield from self.sauter", self._refuse_bloc(tete, "self.sauter()", "yield"))
        self.assertIn("est instantané", self._refuse_bloc(tete, "yield from self.sauter()", "self.y = 3"))

    def _refuse_bloc(self, tete, code, corps):
        with self.assertRaises(traduire.ErreurTraduction) as e:
            self.lancer([drapeau(), python(code)], [tete, python(corps)])
        return str(e.exception)


if __name__ == "__main__":
    unittest.main()
