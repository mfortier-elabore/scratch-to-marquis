"""Marquis : le petit moteur qui fait rouler en pygame un jeu fait en blocs.

Un script Scratch devient une méthode. Chaque `yield` veut dire « on affiche
une image, puis on continue ». Les coordonnées sont celles de Scratch :
(0, 0) au centre de l'écran, y vers le haut.

Compatible avec Python 3.7 et pygame 2.0 ou plus récent. Aucune autre librairie.
"""

import array
import colorsys
import datetime
import json
import math
import os
import random
import re
import sys
import tempfile
import time
import traceback
import warnings
import zipfile

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame
try:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        import audioop  # plus rapide, mais retiré de Python 3.13
except ImportError:
    audioop = None

__all__ = ["Jeu", "Sprite", "Scene", "Costume", "Liste", "Afficheur",
           "quand_drapeau", "quand_recoit", "quand_touche", "quand_clique", "quand_clone",
           "quand_fond", "quand_chrono", "quand_piano", "attendre", "IMAGE_SUIVANTE", "SOURIS", "BORD", "AU_HASARD",
           "nombre", "texte", "vrai", "plus_grand", "plus_petit", "egal", "lettre", "contient",
           "diviser", "modulo", "arrondir", "plancher", "plafond", "racine", "sinus", "cosinus",
           "tangente", "arcsinus", "arccosinus", "arctangente", "ln", "log10", "exponentielle",
           "dix_puissance", "hasard", "maintenant", "jours_depuis_2000", "math"]

SOURIS, BORD, AU_HASARD = "_mouse_", "_edge_", "_random_"

TOUCHES = {
    "espace": pygame.K_SPACE, "haut": pygame.K_UP, "bas": pygame.K_DOWN,
    "gauche": pygame.K_LEFT, "droite": pygame.K_RIGHT, "entrée": pygame.K_RETURN,
}
# Noms de Scratch, quand la touche vient d'une variable.
TOUCHES_ANGLAISES = {
    "space": pygame.K_SPACE, "up arrow": pygame.K_UP, "down arrow": pygame.K_DOWN,
    "left arrow": pygame.K_LEFT, "right arrow": pygame.K_RIGHT, "enter": pygame.K_RETURN,
    "backspace": pygame.K_BACKSPACE, "delete": pygame.K_DELETE, "shift": pygame.K_LSHIFT,
    "caps lock": pygame.K_CAPSLOCK, "control": pygame.K_LCTRL, "escape": pygame.K_ESCAPE,
    "insert": pygame.K_INSERT, "home": pygame.K_HOME, "end": pygame.K_END,
    "page up": pygame.K_PAGEUP, "page down": pygame.K_PAGEDOWN,
}


# ---------------------------------------------------------------- valeurs Scratch
_NOMBRE = re.compile(r"[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$|[+-]?Infinity$", re.I)


def _lire(v):
    """Le nombre écrit dans v, ou None si ce n'en est pas un."""
    if isinstance(v, (int, float)):
        return None if v != v else v
    t = v.strip() if isinstance(v, str) else ""
    if _NOMBRE.match(t):
        n = float(t)
        return int(n) if abs(n) < 1e15 and n == int(n) else n
    if t[:2].lower() == "0x":
        try:
            return int(t, 16)
        except ValueError:
            pass
    return None


def nombre(v):
    """Lit une valeur comme Scratch : ce qui n'est pas un nombre vaut 0."""
    return _lire(v) or 0


def texte(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int) and abs(v) >= 10 ** 21:
        v = float(v) if abs(v) < 10 ** 308 else math.copysign(math.inf, v)
    if isinstance(v, float):
        if v != v:
            return "NaN"
        if v in (math.inf, -math.inf):
            return "Infinity" if v > 0 else "-Infinity"
        if v == int(v) and abs(v) < 1e21:
            return str(int(v))
        t = repr(v)
        if "e-" in t:
            if abs(v) >= 1e-6:
                return ("%.20f" % v)[:22].rstrip("0")
            return t.replace("e-0", "e-")
        return t
    return str(v)


def vrai(v):
    if isinstance(v, str):
        return v.lower() not in ("", "0", "false")
    return bool(v)


def _comparer(a, b):
    """Négatif, zéro ou positif. En nombres si possible, sinon en texte."""
    x, y = _lire(a), _lire(b)
    if x is None or y is None:
        x, y = texte(a).lower(), texte(b).lower()
    return (x > y) - (x < y)


def plus_grand(a, b): return _comparer(a, b) > 0
def plus_petit(a, b): return _comparer(a, b) < 0
def egal(a, b): return _comparer(a, b) == 0


def lettre(position, v):
    t, i = texte(v), plancher(position) - 1
    return t[i] if 0 <= i < len(t) else ""


def contient(a, b):
    return texte(b).lower() in texte(a).lower()


def diviser(a, b):
    if b == 0:
        return 0 if a == 0 else math.copysign(math.inf, a)
    return a / b


def modulo(a, b):
    return a % b if b else 0


def _entier(fonction):
    """L'infini n'a pas d'entier voisin : on le laisse passer au lieu de planter."""
    def calculer(n):
        return fonction(n) if math.isfinite(n) else (n if n == n else 0)
    return calculer


plancher, plafond = _entier(math.floor), _entier(math.ceil)
arrondir = _entier(lambda n: math.floor(n + 0.5))


def racine(n): return math.sqrt(n) if n >= 0 else 0
def sinus(degres): return round(math.sin(math.radians(degres)), 10)
def cosinus(degres): return round(math.cos(math.radians(degres)), 10)
def arcsinus(n): return math.degrees(math.asin(n)) if -1 <= n <= 1 else 0
def arccosinus(n): return math.degrees(math.acos(n)) if -1 <= n <= 1 else 0
def arctangente(n): return math.degrees(math.atan(n))
def ln(n): return math.log(n) if n > 0 else (-math.inf if n == 0 else 0)
def log10(n): return math.log10(n) if n > 0 else (-math.inf if n == 0 else 0)


def tangente(degres):
    if degres % 180 == 90:
        return math.inf if degres % 360 == 90 else -math.inf
    return round(math.tan(math.radians(degres)), 10)


def exponentielle(n):
    return math.exp(n) if n < 709 else math.inf


def dix_puissance(n):
    return 10 ** n if n < 308 else math.inf


def hasard(a, b, decimales=False):
    a, b = min(a, b), max(a, b)
    if not decimales and a == plancher(a) and b == plancher(b):
        return a + math.floor(random.random() * (b - a + 1))
    return a + random.random() * (b - a)


def maintenant(quoi):
    d = datetime.datetime.now()
    return {"année": d.year, "mois": d.month, "jour": d.day, "heure": d.hour, "minute": d.minute,
            "seconde": d.second, "jour de la semaine": d.isoweekday() % 7 + 1}[quoi]


def jours_depuis_2000():
    return (datetime.datetime.now() - datetime.datetime(2000, 1, 1)).total_seconds() / 86400


class Liste(list):
    """Une liste Scratch. C'est aussi une liste Python, mais ces méthodes
    comptent à partir de 1 et acceptent "last", "random" et "all"."""

    LIMITE = 200000

    def _index(self, i, longueur):
        """Position Python, ou None si elle n'existe pas."""
        if i == "last":
            i = longueur
        elif i in ("random", "any"):
            i = 1 + math.floor(random.random() * longueur)
        i = plancher(nombre(i))
        return i - 1 if 1 <= i <= longueur else None

    def ajouter(self, v):
        if len(self) < self.LIMITE:
            self.append(v)

    def supprimer(self, i):
        if i == "all":
            return self.clear()
        i = self._index(i, len(self))
        if i is not None:
            del self[i]

    def vider(self):
        self.clear()

    def inserer(self, i, v):
        i = self._index(i, len(self) + 1)
        if i is not None and len(self) < self.LIMITE:
            self.insert(i, v)

    def remplacer(self, i, v):
        i = self._index(i, len(self))
        if i is not None:
            self[i] = v

    def element(self, i):
        i = self._index(i, len(self))
        return "" if i is None else self[i]

    def position(self, v):
        """Où est cette valeur, à partir de 1. 0 si elle n'y est pas."""
        for i, x in enumerate(self):
            if egal(x, v):
                return i + 1
        return 0

    def contient(self, v):
        return self.position(v) > 0

    def __str__(self):
        colle = all(isinstance(x, str) and len(x) == 1 for x in self)
        return ("" if colle else " ").join(texte(x) for x in self)


# ----------------------------------------------------------------------- scripts
def _declencheur(genre, valeur=None):
    def decorer(methode):
        methode.declencheur = (genre, valeur)
        return methode
    return decorer


def quand_recoit(message):
    """Le script démarre quand ce message est envoyé."""
    return _declencheur("message", message.lower())


def quand_touche(touche):
    """Le script démarre quand on appuie sur cette touche."""
    return _declencheur("touche", touche)


def quand_fond(nom):
    """Le script démarre quand cet arrière-plan apparaît."""
    return _declencheur("fond", nom.lower())


def quand_chrono(secondes):
    """Le script démarre quand le chronomètre dépasse cette valeur."""
    return _declencheur("chrono", secondes)


quand_drapeau = _declencheur("drapeau")  # démarre avec le jeu
quand_clique = _declencheur("clic")      # démarre quand on clique le sprite
quand_clone = _declencheur("clone")      # démarre dans chaque nouveau clone
quand_piano = _declencheur("piano")      # démarre à chaque note jouée au piano MIDI


class attendre:
    """`yield attendre(1)` : le script dort une seconde."""

    def __init__(self, secondes):
        self.secondes = max(0, secondes)


class _Tenir(attendre):
    """Le temps d'une note. Comme dans Scratch, l'écran n'a pas à être redessiné."""


class _ImageSuivante:
    """Pas avant la prochaine image, même si rien n'a bougé à l'écran."""


IMAGE_SUIVANTE = _ImageSuivante()


class _ArretScript(Exception):
    """Termine le script en cours, même au fond d'un bloc personnalisé."""


class _Fil:
    """Un script en train de rouler."""

    def __init__(self, sprite, methode):
        self.sprite, self.methode = sprite, methode
        self.reveil = self.fin_note = None
        self.fini = False
        # Un script sans `yield` est une méthode ordinaire, lancée à son tour.
        self.etapes = None

    def avancer(self, jeu):
        """Roule jusqu'au prochain `yield`. Renvoie True si le script est actif."""
        maintenant = jeu.horloge()
        if self.reveil is not None:
            if maintenant < self.reveil:
                return False
            self.reveil = None
        jeu._fil_actif, jeu._debut_fil = self, maintenant
        try:
            if self.etapes is None:
                self.etapes = self.methode(self.sprite)
                if self.etapes is None:
                    self.fini = True
                    return True
            pause = next(self.etapes)
        except (StopIteration, _ArretScript):
            self.fini = True
            return True
        if pause is IMAGE_SUIVANTE:
            self.reveil = math.inf  # le jeu le réveille au début de chaque image
            return False
        if isinstance(pause, attendre):
            self.reveil = maintenant + pause.secondes
            jeu.a_redessiner = jeu.a_redessiner or not isinstance(pause, _Tenir)
            return False
        return True


# ---------------------------------------------------------------------- costumes
EFFETS = ("couleur", "fisheye", "tournoyer", "pixelisation", "mosaïque", "luminosité", "fantôme")


def _repeindre(image, changer):
    """Copie d'une image où `changer(pixels, largeur, hauteur)` refait les pixels."""
    l, h = image.get_size()
    pixels = memoryview(pygame.image.tostring(image, "RGBA")).cast("I")
    neuve = array.array("I", changer(pixels, l, h))
    return pygame.image.fromstring(neuve.tobytes(), (l, h), "RGBA").convert_alpha()


def _teinter(valeur):
    def changer(pixels, l, h):
        table = {}
        for p in set(pixels):
            r, v, b, a = p.to_bytes(4, sys.byteorder)
            t, s, lum = colorsys.rgb_to_hsv(r / 255, v / 255, b / 255)
            # Un gris n'a pas de teinte : Scratch lui en donne une petite.
            if lum < 0.055:
                t, s, lum = 0, 1, 0.055
            elif s < 0.09:
                t, s = 0, 0.09
            c = colorsys.hsv_to_rgb((t + valeur / 200) % 1, s, lum)
            table[p] = int.from_bytes([int(x * 255 + 0.5) for x in c] + [a], sys.byteorder)
        return [table[p] for p in pixels]
    return changer


def _tuiles(mosaique):
    return max(1, min(512, arrondir((abs(mosaique) + 10) / 10)))


def _repeter(u, taille, tuiles, grain):
    """La mosaïque puis la pixelisation, sur une coordonnée entre 0 et 1."""
    u = u * tuiles % 1
    return (math.floor(u * taille / grain) + 0.5) * grain / taille if grain else u


def _deformer(echelle, fisheye, tournoyer, pixelisation, mosaique):
    """Chaque pixel va chercher sa couleur ailleurs dans l'image."""
    tuiles = _tuiles(mosaique)
    grain, bombe, angle = abs(pixelisation) / 10 * echelle, max(0, (fisheye + 100) / 100), math.radians(-tournoyer)

    def changer(pixels, l, h):
        for y in range(h):
            for x in range(l):
                u = 2 * _repeter((x + 0.5) / l, l, tuiles, grain) - 1
                v = 2 * _repeter((y + 0.5) / h, h, tuiles, grain) - 1
                r = math.hypot(u, v)
                if angle and r < 1:
                    a = angle * (1 - r) ** 2
                    u, v = u * math.cos(a) + v * math.sin(a), v * math.cos(a) - u * math.sin(a)
                if bombe != 1 and 0 < r < 1:
                    k = r ** (bombe - 1)
                    u, v = u * k, v * k
                i, j = math.floor((u + 1) / 2 * l), math.floor((v + 1) / 2 * h)
                yield pixels[j * l + i] if 0 <= i < l and 0 <= j < h else 0
    return changer


class Costume:
    """Une image. `echelle` vaut 2 si elle est dessinée deux fois plus grande."""

    GARDEES = 800  # images prêtes gardées en mémoire

    def __init__(self, nom, fichier, centre, echelle=1):
        self.nom, self.fichier, self.centre, self.echelle = nom, fichier, centre, echelle
        self.vectoriel = ".svg." in fichier
        self._pretes, self._bornes, self._rangees, self._deformees = {}, {}, None, {}

    def charger(self, dossier):
        self.image = pygame.image.load(os.path.join(dossier, self.fichier)).convert_alpha()
        self.taille = [t / self.echelle for t in self.image.get_size()]

    def pret(self, taille, direction, miroir=False, effets=()):
        """(image, centre, forme de collision), calculés une fois puis gardés."""
        cle = (round(taille, 1), round(direction) % 360, miroir, effets)
        if cle not in self._pretes:
            if len(self._pretes) >= self.GARDEES:
                self._pretes.clear()
            source = self._deformee(*effets[1:5]) if effets and any(effets[1:5]) else self.image
            vue = self._colorer(source, effets[0], *effets[5:]) if effets else source
            image, cx, cy = self._tourner(vue, *cle[:3])
            forme = self._forme(cle[0] / 100, cle[1], miroir, effets)
            self._pretes[cle] = (image, cx, cy, forme)
        return self._pretes[cle]

    def _tourner(self, image, taille, direction, miroir):
        k = taille / 100
        largeur, hauteur = self.taille[0] * k, self.taille[1] * k
        cx, cy = self.centre[0] * k, self.centre[1] * k
        voulue = (max(1, round(largeur)), max(1, round(hauteur)))
        if image.get_size() != voulue:
            lisse = voulue[0] < image.get_width()
            image = (pygame.transform.smoothscale if lisse else pygame.transform.scale)(image, voulue)
        if miroir:
            image, cx = pygame.transform.flip(image, True, False), largeur - cx
        if direction != 90:
            angle = 90 - direction
            decalage = pygame.math.Vector2(largeur / 2 - cx, hauteur / 2 - cy).rotate(-angle)
            image = pygame.transform.rotate(image, angle)
            cx = image.get_width() / 2 - decalage.x
            cy = image.get_height() / 2 - decalage.y
        return image, cx, cy

    def _points(self, k, direction, miroir, effets, cadre=False):
        """Où Scratch regarde dans l'image quand il teste une collision : les
        points entiers, en étirant un peu l'image. Une forme peut donc déborder
        d'un pixel d'un côté. Renvoie (x0, colonnes, y0, rangées) dans l'image
        tournée. Direction : 90, 180, 270 ou 0. `cadre` : sans dépasser le
        cadre du sprite, au pixel près."""
        tuiles, grain = (_tuiles(effets[4]), abs(effets[3]) / 10) if effets else (1, 0)

        def sources(taille, centre, pixels, retourne=False):
            trouvees = []
            n = pixels * (1 if self.vectoriel else 2)  # Scratch double les images bitmap
            grandeur, c = taille * k or 1, centre * k
            debut, fin = (c - grandeur, c) if retourne else (-c, grandeur - c)
            marge = 0 if cadre else math.ceil(grandeur) + 1
            for i in range(math.floor(debut) - marge, math.ceil(fin) + marge + 1):
                u = ((c - i) if retourne else (i + c)) / grandeur
                if 0 <= u < 1:
                    u = _repeter(u, taille, tuiles, grain)
                source = math.floor(u * (n - 1))
                if u >= 0 and source < n:
                    trouvees.append((i, source if self.vectoriel else source // 2))
            return trouvees[0][0] if trouvees else 0, [t[1] for t in trouvees] or [0]

        l, h = self.image.get_size()
        x = lambda retourne: sources(self.taille[0], self.centre[0], l, retourne)
        y = lambda retourne: sources(self.taille[1], self.centre[1], h, retourne)
        depuis_la_fin = lambda s, n: (s[0], [n - 1 - i for i in s[1]])
        if direction == 180:
            return depuis_la_fin(y(True), h) + x(False)
        if direction == 0:
            return y(False) + depuis_la_fin(x(True), l)
        if direction == 270:
            return depuis_la_fin(x(True), l) + depuis_la_fin(y(True), h)
        return x(miroir) + y(False)

    def _pencher(self, image, k, direction):
        """L'image tournée d'un angle quelconque, étirée comme dans `_points`.
        Renvoie (image, x0, y0)."""
        tailles, sources = [t * k or 1 for t in self.taille], []
        for grandeur, pixels in zip(tailles, image.get_size()):
            n = pixels * (1 if self.vectoriel else 2)
            trouvees = (math.floor((i + 0.5) / grandeur * (n - 1)) for i in range(math.ceil(2 * grandeur) + 1))
            sources.append([s if self.vectoriel else s // 2 for s in trouvees if s < n] or [0])
        image = _etirer(image, *sources)
        coin = pygame.math.Vector2(image.get_width() / 2 - self.centre[0] * k,
                                   image.get_height() / 2 - self.centre[1] * k).rotate(direction - 90)
        image = pygame.transform.rotate(image, 90 - direction)
        return image, math.ceil(coin.x - image.get_width() / 2), math.ceil(coin.y - image.get_height() / 2)

    def _forme(self, k, direction, miroir, effets):
        """Les pixels touchables, et la position du premier par rapport au
        centre du sprite."""
        tordus = effets[1:3] if effets else (0, 0)
        image = self._deformee(*tordus + (0, 0)) if any(tordus) else self.image
        pixels = pygame.mask.from_surface(image, 0)
        if self.vectoriel and (effets and any(effets[1:5]) or direction % 90 or not 0.99 < k < 1.01):
            # Un point touche alors aussi quand un pixel voisin est visible.
            proches = pygame.mask.Mask(pixels.get_size())
            for d in ((0, 0), (-1, 0), (0, -1), (-1, -1)):
                proches.draw(pixels, d)
            pixels = proches
        blanc = pixels.to_surface(setcolor=(255, 255, 255, 255), unsetcolor=(0, 0, 0, 255))
        if direction % 90:
            blanc, x0, y0 = self._pencher(blanc, k, direction)
        else:
            x0, xs, y0, ys = self._points(k, direction, miroir, effets, cadre=True)
            blanc = _etirer(pygame.transform.rotate(blanc, 90 - direction), xs, ys)
        return pygame.mask.from_threshold(blanc, (255, 255, 255), (1, 1, 1, 255)), x0, y0

    def couleurs(self, taille, direction, miroir=False, effets=()):
        """(image, x, y) des couleurs touchables, placées comme les collisions."""
        cle = ("couleurs", round(taille, 1), round(direction) % 360, miroir, effets)
        if cle not in self._pretes:
            tordus = effets[1:3] if effets else (0, 0)
            image = self._deformee(*tordus + (0, 0)) if any(tordus) else self.image
            if effets:
                image = self._colorer(image, effets[0], *effets[5:])
            k = cle[1] / 100
            if cle[2] % 90:
                self._pretes[cle] = self._pencher(image, k, cle[2])
            else:
                x0, xs, y0, ys = self._points(k, cle[2], miroir, effets)
                self._pretes[cle] = _etirer(pygame.transform.rotate(image, 90 - cle[2]), xs, ys), x0, y0
        return self._pretes[cle]

    def _deformee(self, *effets):
        if effets not in self._deformees:
            fisheye, tournoyer, pixelisation, mosaique = effets
            if fisheye or tournoyer:
                self._deformees[effets] = _repeindre(self.image, _deformer(self.echelle, *effets))
            else:  # il suffit de répéter des colonnes et des rangées : beaucoup plus rapide
                tuiles, grain = _tuiles(mosaique), abs(pixelisation) / 10 * self.echelle
                xs, ys = [[min(n - 1, math.floor(_repeter((i + 0.5) / n, n, tuiles, grain) * n)) for i in range(n)]
                          for n in self.image.get_size()]
                self._deformees[effets] = _etirer(self.image, xs, ys)
        return self._deformees[effets]

    def _colorer(self, image, couleur, luminosite, fantome):
        if couleur:
            image = _repeindre(image, _teinter(couleur))
        if luminosite or fantome:
            image = image.copy()
        if luminosite:
            v = int(abs(luminosite) * 2.55)
            image.fill((v, v, v), special_flags=pygame.BLEND_RGB_ADD if luminosite > 0 else pygame.BLEND_RGB_SUB)
        if fantome:
            image.fill((255, 255, 255, int(255 * (1 - fantome / 100))), special_flags=pygame.BLEND_RGBA_MULT)
        return image

    def bornes(self, taille, direction, miroir, serrees):
        """(gauche, droite, bas, haut) autour du centre du sprite. Serrées sur
        les pixels visibles, ou larges sur l'image complète."""
        cle = (taille, direction, miroir, serrees)
        if cle not in self._bornes:
            if len(self._bornes) >= self.GARDEES:
                self._bornes.clear()
            points = self._contour() if serrees else [(x, y) for x in (0, self.taille[0]) for y in (0, self.taille[1])]
            xs, ys = zip(*self._placer(points or [self.centre], taille, direction, miroir))
            self._bornes[cle] = min(xs), max(xs), min(ys), max(ys)
        return self._bornes[cle]

    def tranche_du_haut(self, taille, direction, miroir):
        """(gauche, droite, bas) des huit derniers pixels en haut de l'image."""
        cle = (taille, direction, miroir, "haut")
        if cle not in self._bornes:
            points = self._placer(self._contour() or [self.centre], taille, direction, miroir)
            sommet = max(y for _, y in points)
            xs, ys = zip(*[(x, y) for x, y in points if y > sommet - 8])
            self._bornes[cle] = min(xs), max(xs), min(ys)
        return self._bornes[cle]

    def _placer(self, points, taille, direction, miroir):
        """Des points de l'image, placés autour du centre du sprite."""
        k, a = taille / 100, math.radians(90 - direction)
        c, s = math.cos(a) * k, math.sin(a) * k
        places = [((x - self.centre[0]) * (-1 if miroir else 1), self.centre[1] - y) for x, y in points]
        return [(dx * c - dy * s, dx * s + dy * c) for dx, dy in places]

    def _contour(self):
        """Le premier et le dernier point de chaque rangée, mesurés comme Scratch :
        un point touche si un des quatre pixels autour est visible."""
        if self._rangees is None:
            l, h = self.image.get_size()
            large, haut = self.taille
            bouts = []
            for y in range(h):
                r = self.image.subsurface((0, y, l, 1)).get_bounding_rect()
                bouts.append((r.left, r.right - 1) if r.w else None)
            colonnes = [math.floor(x / large * (l - 1)) for x in range(math.ceil(large))]
            self._rangees = []
            for y in range(math.ceil(haut)):
                source = math.floor(y / haut * (h - 1))
                voisines = [b for b in bouts[source:source + 2] if b]
                if voisines:
                    g, d = min(b[0] for b in voisines), max(b[1] for b in voisines)
                    dedans = [x for x, c in enumerate(colonnes) if g - 1 <= c <= d] or [0]
                    self._rangees += [(dedans[0] + 0.5, y + 0.5), (dedans[-1] + 0.5, y + 0.5)]
        return self._rangees


def _etirer(image, xs, ys):
    """L'image faite de ces colonnes et de ces rangées, sans mélanger de pixels."""
    l, h = image.get_size()
    ancien, _ = image.get_alpha(), image.set_alpha(None)  # copier la transparence telle quelle
    etiree = pygame.Surface((len(xs), h), pygame.SRCALPHA)
    for i, source in enumerate(xs):
        etiree.blit(image, (i, 0), (source, 0, 1, h))
    image.set_alpha(ancien)
    etiree.set_alpha(None)
    finale = pygame.Surface((len(xs), len(ys)), pygame.SRCALPHA)
    for i, source in enumerate(ys):
        finale.blit(etiree, (0, i), (0, source, len(xs), 1))
    return finale


def _couleur(v):
    """« #ff8800 » ou un nombre comme Scratch, vers (rouge, vert, bleu)."""
    if isinstance(v, str) and v.startswith("#"):
        try:
            return tuple(pygame.Color(v))[:3]
        except ValueError:
            return 0, 0, 0
    n = int(nombre(v))
    return n >> 16 & 255, n >> 8 & 255, n & 255


# ----------------------------------------------------------------------- sprites
class _Stylo:
    """Le stylo d'un sprite. Teinte, saturation, etc. vont de 0 à 100."""

    def __init__(self):
        self.baisse, self.taille = False, 1
        self.reglages = {"teinte": 200 / 3, "saturation": 100, "luminosité": 100, "transparence": 0}

    def copier(self):
        s = _Stylo()
        s.baisse, s.taille, s.reglages = self.baisse, self.taille, dict(self.reglages)
        return s

    def couleur(self):
        t, s, l, a = (self.reglages[n] / 100 for n in ("teinte", "saturation", "luminosité", "transparence"))
        return [int(c * 255) for c in colorsys.hsv_to_rgb(t % 1, s, l)] + [round(255 * (1 - a))]


class Sprite:
    costumes = []
    sons = {}
    depart = {}

    def __init__(self, jeu):
        d = self.depart
        self.jeu, self.est_clone = jeu, False
        self._x, self._y = d.get("x", 0), d.get("y", 0)
        self._visible = d.get("visible", True)
        self._taille = d.get("taille", 100)
        self._direction = d.get("direction", 90)
        self._style = d.get("style_rotation", "libre")
        self._costume = d.get("costume", 1) - 1
        self._instrument = 1
        self._volume, self._effets_son = d.get("volume", 100), {"hauteur": 0, "gauche-droite": 0}
        self.glissable = d.get("glissable", False)
        self.vx = self.vy = 0    # vitesse, en pixels par image
        self._animation, self._debut_animation = None, 0
        self._effets = {}
        self._stylo = _Stylo()
        self._canaux, self._attendus, self._bulle = {}, [], None
        self._image = None       # résultat gardé de _pret()
        self._voulu = None       # où il allait, si le bord vient de le retenir
        self._fixe = False       # à l'écran, sans suivre la caméra
        self._objet3d = None       # son objet en vraie 3D, s'il en a un
        for nom, v in vars(type(self)).items():
            if isinstance(v, Liste):
                setattr(self, nom, Liste(v))

    # --- mouvement
    @property
    def x(self):
        r = round(self._x)
        return r if abs(self._x - r) < 1e-9 else self._x

    @x.setter
    def x(self, v): self.aller_a(v, self._y)

    @property
    def y(self):
        r = round(self._y)
        return r if abs(self._y - r) < 1e-9 else self._y

    @y.setter
    def y(self, v): self.aller_a(self._x, v)

    def aller_a(self, x, y):
        avant = self._x, self._y
        if self.jeu.cloture:
            voulu = x, y
            x, y = self._cloturer(x, y)
            self._voulu = None if (x, y) == voulu else (voulu, self.jeu._maintenant)
        self._x, self._y = x, y
        if self._stylo.baisse:
            self.jeu._tracer(avant, (x, y), self._stylo, self._fixe)
        self._change()

    def avancer(self, pas):
        a = math.radians(90 - self._direction)
        self.aller_a(self._x + pas * math.cos(a), self._y + pas * math.sin(a))

    def aller_vers(self, but):
        """But : le nom d'un sprite, SOURIS ou AU_HASARD."""
        p = self.jeu._ou(but, self._fixe)
        if p:
            self.aller_a(*p)

    def glisser(self, secondes, x, y):
        """Glisse jusqu'à (x, y). À appeler avec `yield from`."""
        if secondes > 0:
            x0, y0, debut = self._x, self._y, self.jeu.horloge()
            yield
            while True:
                t = (self.jeu.horloge() - debut) / secondes
                if t >= 1:
                    break
                self.aller_a(x0 + t * (x - x0), y0 + t * (y - y0))
                yield
        self.aller_a(x, y)

    def glisser_vers(self, secondes, but):
        p = self.jeu._ou(but, self._fixe)
        if p:
            yield from self.glisser(secondes, *p)

    @property
    def direction(self): return self._direction

    @direction.setter
    def direction(self, v):
        if math.isfinite(v):
            self._direction = v - math.floor((v + 179) / 360) * 360
            self._change(image=True)

    def regarder(self, but):
        """S'oriente vers un sprite, SOURIS ou AU_HASARD."""
        if but == AU_HASARD:
            self.direction = arrondir(random.random() * 360) - 180
            return
        p = self.jeu._ou(but, self._fixe)
        if p:
            self.direction = 90 - math.degrees(math.atan2(p[1] - self._y, p[0] - self._x))

    @property
    def style_rotation(self): return self._style

    @style_rotation.setter
    def style_rotation(self, v):
        """« libre », « gauche-droite » ou « fixe »."""
        self._style = v
        self._change(image=True)

    def rebondir_si_bord(self):
        g, d, b, h = self._dans_les_bords(serrees=True)
        large, haut = self._bords()
        bords = [(max(0, large + g), "gauche"), (max(0, haut - h), "haut"),
                 (max(0, large - d), "droite"), (max(0, haut + b), "bas")]
        distance, bord = min(bords, key=lambda x: x[0])
        if distance > 0:
            return
        a = math.radians(90 - self._direction)
        dx, dy = math.cos(a), -math.sin(a)
        if bord == "gauche":
            dx = max(0.2, abs(dx))
        elif bord == "droite":
            dx = -max(0.2, abs(dx))
        elif bord == "haut":
            dy = max(0.2, abs(dy))
        else:
            dy = -max(0.2, abs(dy))
        self.direction = math.degrees(math.atan2(dy, dx)) + 90
        g, d, b, h = self._dans_les_bords(serrees=True)
        self.aller_a(self._x + max(0, -large - g) + min(0, large - d),
                     self._y + min(0, haut - h) + max(0, -haut - b))

    def _bords(self):
        """Jusqu'où va la scène, ou le monde si la caméra en a un plus grand."""
        monde = None if self._fixe else self.jeu._camera.taille_monde
        l, h = monde or (self.jeu.largeur, self.jeu.hauteur)
        return l / 2, h / 2

    def _ici(self):
        """La position dans le monde, au pixel entier comme Scratch."""
        x, y = arrondir(self._x), arrondir(self._y)
        c = self.jeu._camera
        return (x + c.x, y + c.y) if self._fixe else (x, y)

    def _limites(self, serrees=False):
        """(gauche, droite, bas, haut) du sprite dans la scène."""
        g, d, b, h = self.costumes[self._costume].bornes(self._taille, *self._orientation(), serrees)
        x, y = arrondir(self._x), arrondir(self._y)  # Scratch dessine au pixel entier
        return x + g, x + d, y + b, y + h

    def _dans_les_bords(self, serrees=False):
        """Les mêmes limites, comptées à partir du milieu du monde."""
        (g, d, b, h), (mx, my) = self._limites(serrees), self._milieu()
        return g - mx, d - mx, b - my, h - my

    def _milieu(self):
        return (0, 0) if self._fixe else self.jeu._camera.milieu

    def _haut_du_corps(self):
        """(gauche, droite, bas) à l'écran de la tranche du haut : la bulle s'y accroche."""
        x, y = self.jeu._camera.a_l_ecran(self)
        if self._objet3d:
            return x - 10, x + 10, y
        g, d, b = self.costumes[self._costume].tranche_du_haut(self._taille, *self._orientation())
        return x + g, x + d, y + b

    def _cloturer(self, x, y):
        """Comme Scratch, garde un bout du sprite à l'écran."""
        ici_x, ici_y = arrondir(self._x), arrondir(self._y)
        g, d, b, h = self._dans_les_bords()
        marge = min(15, math.floor(min(d - g, h - b) / 2))
        large, haut = self._bords()
        sx, sy = large - marge, haut - marge
        dx, dy = x - ici_x, y - ici_y
        if d + dx < -sx:
            x = math.ceil(ici_x - (sx + d))
        elif g + dx > sx:
            x = math.floor(ici_x + (sx - g))
        if h + dy < -sy:
            y = math.ceil(ici_y - (sy + h))
        elif b + dy > sy:
            y = math.floor(ici_y + (sy - b))
        return x, y

    def _change(self, image=False):
        if image:
            self._image = None
        if self._visible:
            self.jeu.a_redessiner = True

    # --- vitesse et gravité
    def propulser(self, vitesse, direction):
        """Donne une vitesse vers une direction (0 = haut, 90 = droite)."""
        a = math.radians(90 - direction)
        self.vx, self.vy = vitesse * math.cos(a), vitesse * math.sin(a)

    def bouger(self):
        """Avance de la vitesse (vx, vy). À faire une fois par image."""
        self.aller_a(self._x + self.vx, self._y + self.vy)

    def rebondir(self, cote, pourcent=100):
        """Repart vers "haut", "bas", "gauche" ou "droite", en gardant une partie
        de la vitesse."""
        k = pourcent / 100
        if cote in ("haut", "bas"):
            self.vy = abs(self.vy) * (k if cote == "haut" else -k)
        else:
            self.vx = abs(self.vx) * (k if cote == "droite" else -k)

    # --- animations
    def _images(self, nom):
        """Les costumes « marche1, marche2… » forment l'animation « marche »."""
        suite = re.compile(re.escape(nom) + r"([ _-]?[0-9]+)?$")
        return [i for i, c in enumerate(self.costumes) if suite.match(c.nom)]

    def animer(self, nom, par_seconde):
        """Met le costume du moment. À appeler à chaque image."""
        if self._animation is None or self._animation[0] != nom:
            self._animation, self._debut_animation = (nom, self._images(nom)), self.jeu._maintenant
        images = self._animation[1]
        if images:
            n = math.floor((self.jeu._maintenant - self._debut_animation) * par_seconde + 1e-6)
            n = images[max(0, n) % len(images)]
            if n != self._costume:
                self.costume = n + 1

    def animer_une_fois(self, nom, par_seconde):
        """Joue l'animation au complet. À appeler avec `yield from`."""
        images, debut = self._images(nom), self.jeu._maintenant
        while images and par_seconde > 0:
            n = max(0, math.floor((self.jeu._maintenant - debut) * par_seconde + 1e-6))
            if n >= len(images):
                self._animation = None
                break
            self.costume = images[n] + 1
            yield

    # --- apparence
    def montrer(self): self._montrer(True)
    def cacher(self): self._montrer(False)

    def _montrer(self, visible):
        self.jeu.a_redessiner = self.jeu.a_redessiner or visible
        self._visible = visible
        if self._objet3d:
            self._objet3d._montrer(visible)

    @property
    def objet3d(self):
        """Son objet en vraie 3D : forme, matériau, physique et shaders."""
        if self._objet3d is None:
            self._objet3d = Objet3D(self)
        return self._objet3d

    @property
    def costume(self): return self._costume + 1

    @costume.setter
    def costume(self, v):
        """Un nombre choisit par position (1 = premier), un texte choisit par nom."""
        if not isinstance(v, (int, float)):
            noms = [c.nom for c in self.costumes]
            if v in noms:
                v = noms.index(v) + 1
            elif v in ("next costume", "next backdrop"):
                v = self.costume + 1
            elif v in ("previous costume", "previous backdrop"):
                v = self.costume - 1
            else:
                v = _lire(v)
                if v is None:
                    return
        self._costume = (arrondir(v) - 1) % len(self.costumes) if math.isfinite(v) else 0
        self._change(image=True)

    @property
    def nom_costume(self): return self.costumes[self._costume].nom

    @property
    def taille(self): return self._taille

    @taille.setter
    def taille(self, v):
        if self.jeu.limites:
            l, h = self.costumes[self._costume].taille
            petit = min(1, max(5 / l, 5 / h))
            grand = min(1.5 * self.jeu.largeur / l, 1.5 * self.jeu.hauteur / h)
            v = min(max(v / 100, petit), grand) * 100
        self._taille = max(0, v)
        self._change(image=True)

    def mettre_effet(self, nom, v):
        """Effets : couleur, fisheye, tournoyer, pixelisation, mosaïque, luminosité, fantôme."""
        if nom == "fantôme":
            v = min(max(v, 0), 100)
        elif nom == "luminosité":
            v = min(max(v, -100), 100)
        self._effets[nom] = v
        self._change(image=True)

    def changer_effet(self, nom, v):
        self.mettre_effet(nom, self._effets.get(nom, 0) + v)

    def annuler_effets(self):
        self._effets = {}
        self._change(image=True)

    def premier_plan(self): self.jeu._deplacer_plan(self, math.inf)
    def arriere_plan(self): self.jeu._deplacer_plan(self, -math.inf)
    def avancer_plans(self, n): self.jeu._deplacer_plan(self, n)
    def reculer_plans(self, n): self.jeu._deplacer_plan(self, -n)

    def _orientation(self):
        """(direction dessinée, en miroir ?)"""
        if self._style == "libre":
            return self._direction, False
        return 90, self._style == "gauche-droite" and self._direction < 0

    def _allure(self):
        """(taille, direction, miroir, effets) à dessiner."""
        effets = ()
        if any(self._effets.values()):
            effets = tuple(round(self._effets.get(n, 0)) for n in EFFETS)
            effets = (effets[0] % 200,) + effets[1:]
        return (self._taille,) + self._orientation() + (effets if any(effets) else (),)

    def _pret(self):
        if self._image is None:
            self._image = self.costumes[self._costume].pret(*self._allure())
        return self._image

    def _couleurs(self):
        """(image, x, y) des couleurs que les autres touchent, y vers le bas."""
        image, x, y = self.costumes[self._costume].couleurs(*self._allure())
        ici = self._ici()
        return image, ici[0] + x, y - ici[1]

    def _rect(self):
        image, cx, cy, _ = self._pret()
        x, y = self.jeu._camera.a_l_ecran(self)
        return image.get_rect(topleft=(math.ceil(self.jeu.largeur / 2 + x - cx - 0.5),
                                       math.floor(self.jeu.hauteur / 2 - y - cy + 0.5)))

    def _zone(self):
        """(forme, x, y) pour les collisions, y vers le bas."""
        masque, x0, y0 = self._pret()[3]
        ici = self._ici()
        return masque, ici[0] + x0, y0 - ici[1]

    # --- bulles
    def dire(self, message, pensee=False):
        """Une bulle au-dessus du sprite. Un texte vide l'enlève."""
        if isinstance(message, float) and abs(message) >= 0.01 and message % 1:
            message = "%.2f" % message
        message = texte(message)[:330]
        self._bulle = _Bulle(message, pensee) if message else None
        self.jeu.a_redessiner = True

    def penser(self, message): self.dire(message, pensee=True)

    def dire_pendant(self, message, secondes, pensee=False):
        """À appeler avec `yield from`."""
        self.dire(message, pensee)
        bulle = self._bulle
        yield attendre(secondes)
        if self._bulle is bulle:
            self.dire("")

    def penser_pendant(self, message, secondes):
        return self.dire_pendant(message, secondes, pensee=True)

    def demander(self, question):
        """Pose une question et attend la réponse, qui arrive dans jeu.reponse.
        À appeler avec `yield from`."""
        q = _Question(self, texte(question))
        self.jeu._questions.append(q)
        while q in self.jeu._questions:
            yield IMAGE_SUIVANTE

    # --- capteurs
    def touche(self, but):
        """Est-ce que je touche ce sprite, SOURIS ou BORD ?"""
        if but == BORD:
            g, d, b, h = self._dans_les_bords(serrees=True)
            large, haut = self._bords()
            return g < -large or d > large or h > haut or b < -haut
        if but == SOURIS:
            return self._touche_point(*self.jeu._souris_monde())
        if not self._visible:
            return False
        # Rectangles d'abord, pixels ensuite.
        masque, x, y = self._zone()
        large, haut = masque.get_size()
        for autre in self.jeu._par_nom.get(but, ()):
            if autre is self or not autre._visible:
                continue
            m, ax, ay = autre._zone()
            dx, dy = ax - x, ay - y
            w, h = m.get_size()
            if -w < dx < large and -h < dy < haut and masque.overlap(m, (dx, dy)):
                return True
        return False

    def _touche_point(self, px, py):
        """Un point du monde."""
        masque, x, y = self._zone()
        p = px - x, -py - y
        return 0 <= p[0] < masque.get_size()[0] and 0 <= p[1] < masque.get_size()[1] and bool(masque.get_at(p))

    def touche_couleur(self, couleur, la_mienne=None):
        """Est-ce que je touche cette couleur, peu importe le sprite ? Avec
        `la_mienne`, seule cette couleur-là du sprite compte."""
        masque, x, y = self._zone()
        ici = pygame.Rect((x, y), masque.get_size())
        zone = ici.clip(self.jeu._camera.zone_visible())
        if not zone.w or not zone.h:
            return False
        if la_mienne is not None:
            image, mx, my = self._couleurs()
            masque = pygame.mask.Mask(ici.size)
            masque.draw(_masque_couleur(image, la_mienne, 4, 4), (mx - x, my - y))
        dessous = _masque_couleur(self.jeu._peindre(zone, sauf=self), couleur)
        return bool(masque.overlap(dessous, (zone.x - x, zone.y - y)))

    def distance(self, but):
        p = self.jeu._ou(but, self._fixe)
        return math.hypot(self._x - p[0], self._y - p[1]) if p else 10000

    # --- clones et scripts
    def creer_clone(self):
        """Une copie de ce sprite, juste derrière lui."""
        jeu = self.jeu
        if jeu._clones >= jeu.clones_max:
            return
        clone = type(self).__new__(type(self))
        clone.__dict__.update(self.__dict__)
        for nom, v in vars(self).items():
            if isinstance(v, (Liste, dict)):
                setattr(clone, nom, type(v)(v))
        clone.est_clone, clone._stylo = True, self._stylo.copier()
        clone._canaux, clone._attendus, clone._bulle = {}, [], None
        clone._objet3d = self._objet3d and Objet3D(clone, self._objet3d)
        jeu._clones += 1
        jeu.sprites.insert(jeu.sprites.index(self), clone)
        jeu._par_nom[self.nom].append(clone)
        clone._change()
        jeu._demarrer("clone", None, clone)

    def supprimer_ce_clone(self):
        """Fait disparaître ce clone et termine ses scripts. Sans effet sur l'original."""
        if self.est_clone:
            self._disparaitre()
            raise _ArretScript

    def _disparaitre(self):
        jeu = self.jeu
        jeu._clones -= 1
        jeu.sprites.remove(self)
        jeu._par_nom[self.nom].remove(self)
        if self._objet3d:
            self._objet3d._retirer()
        self._arreter_scripts()
        self._change()

    def _arreter_scripts(self, sauf=None):
        for fil in self.jeu._fils:
            if fil.sprite is self and fil is not sauf:
                fil.fini = True
        self.jeu._questions = [q for q in self.jeu._questions if q.sprite is not self]
        for canal, son in self._attendus:  # les « jouer jusqu'au bout » s'arrêtent avec leur script
            if canal.get_sound() is son:
                canal.stop()
        self._attendus = []

    def arreter_autres_scripts(self):
        self._arreter_scripts(sauf=self.jeu._fil_actif)

    # --- sons
    def jouer_son(self, son):
        """Un son du sprite, par son nom ou sa position (1 = premier)."""
        noms = list(self.sons)
        if son not in self.sons:
            n = _lire(son)
            if n is None or not noms:
                return None
            son = noms[(plancher(n) - 1) % len(noms)]
        s = self.jeu._son(self, son)
        if s is None:
            return None
        # Le même son recommence, il ne se superpose pas, même entre clones.
        ancien, joue = self.jeu._sons_joues.get((self.nom, son), (None, None))
        if ancien and ancien.get_sound() is joue:
            ancien.stop()
        canal = s.play()
        if canal:
            self._canaux[son] = canal
            self.jeu._sons_joues[self.nom, son] = canal, s
            canal.set_volume(*self._gauche_droite())
            return canal, s
        return None

    def jouer_son_et_attendre(self, son):
        """À appeler avec `yield from`."""
        joue = self.jouer_son(son)
        if joue:
            self._attendus = [(c, s) for c, s in self._attendus if c.get_sound() is s] + [joue]
        while joue and joue[0].get_busy() and joue[0].get_sound() is joue[1]:
            yield IMAGE_SUIVANTE

    # --- musique
    @property
    def instrument(self):
        """De 1 (piano) à 21, comme dans les blocs Musique de Scratch."""
        return self._instrument

    @instrument.setter
    def instrument(self, v): self._instrument = (arrondir(nombre(v)) - 1) % len(INSTRUMENTS) + 1

    def note(self, note, temps):
        """Joue une note (60 = do) pendant ce nombre de temps. À appeler avec `yield from`."""
        note, temps = min(max(nombre(note), 0), 130), min(max(nombre(temps), 0), 100)
        if temps:
            self.jeu._musique.note(self, note, temps * 60 / self.jeu.tempo)
            yield from self.silence(temps)

    def tambour(self, numero, temps):
        """Frappe un tambour, de 1 à 18, puis attend. À appeler avec `yield from`."""
        self.jeu._musique.tambour(self, (arrondir(nombre(numero)) - 1) % 18 + 1)
        yield from self.silence(temps)

    def silence(self, temps):
        """Attend ce nombre de temps. À appeler avec `yield from`."""
        fil, maintenant = self.jeu._fil_actif, self.jeu.horloge()
        # Le script se réveille toujours un peu après la fin de la note : la
        # suivante est raccourcie d'autant, pour que la musique ne traîne pas.
        debut = maintenant if fil.fin_note is None or maintenant - fil.fin_note > 0.1 else fil.fin_note
        fil.fin_note = debut + min(max(nombre(temps), 0), 100) * 60 / self.jeu.tempo
        yield _Tenir(fil.fin_note - maintenant) if fil.fin_note > maintenant else None

    def _gauche_droite(self):
        cote, v = self._effets_son["gauche-droite"], self._volume / 100 * math.sqrt(2)
        if self._objet3d and self._objet3d._portee:
            force, ou = self._objet3d._ecouter()
            cote, v = min(max(cote + 100 * ou, -100), 100), v * force
        p = (cote + 100) / 400 * math.pi
        return min(1, v * math.cos(p)), min(1, v * math.sin(p))

    @property
    def volume(self): return self._volume

    @volume.setter
    def volume(self, v):
        self._volume = min(max(v, 0), 100)
        self._regler_canaux()

    def _regler_canaux(self):
        for canal in self._canaux.values():
            if canal.get_busy():
                canal.set_volume(*self._gauche_droite())

    def mettre_effet_son(self, nom, v):
        """« hauteur » (10 par demi-ton, pour les prochains sons) ou « gauche-droite »."""
        borne = 100 if nom == "gauche-droite" else 360 if self.jeu.limites else 1200
        self._effets_son[nom] = min(max(v, -borne), borne)
        self._regler_canaux()

    def changer_effet_son(self, nom, v): self.mettre_effet_son(nom, self._effets_son[nom] + v)

    def annuler_effets_son(self):
        self._effets_son = {"hauteur": 0, "gauche-droite": 0}
        self._regler_canaux()

    # --- stylo
    def stylo_bas(self):
        self._stylo.baisse = True
        self.jeu._tracer((self._x, self._y), (self._x, self._y), self._stylo, self._fixe)

    def stylo_haut(self): self._stylo.baisse = False

    def tamponner(self):
        """Imprime le costume sur le fond."""
        self.jeu._sur_le_fond(lambda s: s.blit(self._pret()[0], self._rect()))

    @property
    def taille_stylo(self): return self._stylo.taille

    @taille_stylo.setter
    def taille_stylo(self, v): self._stylo.taille = min(max(v, 1), 1200) if self.jeu.limites else max(v, 0)

    def couleur_stylo(self, couleur):
        t, s, l = colorsys.rgb_to_hsv(*[c / 255 for c in _couleur(couleur)])
        self._stylo.reglages = {"teinte": t * 100, "saturation": s * 100, "luminosité": l * 100, "transparence": 0}

    def regler_stylo(self, quoi, v):
        """teinte, saturation, luminosité ou transparence, de 0 à 100."""
        self._stylo.reglages[quoi] = v - math.floor(v / 101) * 101 if quoi == "teinte" else min(max(v, 0), 100)

    def changer_stylo(self, quoi, v): self.regler_stylo(quoi, self._stylo.reglages[quoi] + v)


def _masque_couleur(image, couleur, pas=8, pas_bleu=16):
    """Les pixels à peu près de cette couleur. Scratch ignore les 3 derniers
    bits du rouge et du vert et les 4 derniers du bleu."""
    pas = (pas, pas, pas_bleu)
    bas = [c - c % n for c, n in zip(_couleur(couleur), pas)]
    seuils = tuple(n // 2 + 1 for n in pas) + (255,)
    # pygame mesure une distance : deux distances qui se croisent font un intervalle.
    a, b = (pygame.mask.from_threshold(image, tuple(min(255, c + n // 2 - d) for c, n in zip(bas, pas)) + (255,), seuils)
            for d in (1, 0))
    return a.overlap_mask(b, (0, 0))


class Scene(Sprite):
    """L'arrière-plan. Ses costumes sont les fonds."""

    def __init__(self, jeu):
        super().__init__(jeu)
        self._fixe = True  # l'arrière-plan ne défile pas

    def aller_a(self, x, y): pass


# ------------------------------------------------------- bulles, questions, afficheurs
_polices = {}


def _police(taille):
    if taille not in _polices:
        _polices[taille] = pygame.font.Font(None, taille)
    return _polices[taille]


def _boite(taille, fond=(255, 255, 255), bord=(170, 170, 170), rayon=6):
    s = pygame.Surface(taille, pygame.SRCALPHA)
    pygame.draw.rect(s, bord, s.get_rect(), border_radius=rayon)
    pygame.draw.rect(s, fond, s.get_rect().inflate(-2, -2), border_radius=rayon - 1)
    return s


class _Bulle:
    LARGEUR = 170

    def __init__(self, message, pensee=False):
        self.a_droite = True
        police, lignes = _police(20), []
        for paragraphe in message.split("\n"):
            ligne = ""
            for mot in paragraphe.split(" "):
                essai = ligne + " " + mot if ligne else mot
                if ligne and police.size(essai)[0] > self.LARGEUR:
                    lignes.append(ligne)
                    essai = mot
                while police.size(essai)[0] > self.LARGEUR and len(essai) > 1:
                    n = next(n for n in range(len(essai) - 1, 0, -1)
                             if n == 1 or police.size(essai[:n])[0] <= self.LARGEUR)
                    lignes.append(essai[:n])
                    essai = essai[n:]
                ligne = essai
            lignes.append(ligne)
        rendues = [police.render(l, True, (87, 94, 117)) for l in lignes]
        l = max(50, max(r.get_width() for r in rendues)) + 24
        h = 16 * len(rendues) + 24
        self._vide = self._fond(l, h, pensee)
        self.image, self._gauche = self._vide.copy(), None
        self._textes = [(r, (12, 14 + 16 * i)) for i, r in enumerate(rendues)]
        for r, place in self._textes:
            self.image.blit(r, place)

    @staticmethod
    def _fond(l, h, pensee):
        """La bulle vide, dessinée trois fois trop grande puis réduite : bords doux."""
        grande = pygame.Surface((l * 3, (h + 10) * 3), pygame.SRCALPHA)
        for marge, couleur in ((0, (0, 0, 0, 38)), (2, (255, 255, 255, 255))):
            m = marge * 3
            pygame.draw.rect(grande, couleur, (m, m, l * 3 - 2 * m, h * 3 - 2 * m), border_radius=54 - m)
            if pensee:
                pygame.draw.ellipse(grande, couleur, (84 + m, h * 3 - 18 + m, 36 - 2 * m, 30 - 2 * m))
                pygame.draw.circle(grande, couleur, (81, h * 3 + 18), 12 - m)
            else:
                pygame.draw.polygon(grande, couleur, [(54 + m, h * 3 - 6), (36 + m, h * 3 + 28 - m), (45, h * 3 + 28 - m),
                                                      (75 - m, h * 3 + 18 - m), (102 - m, h * 3 - 6)])
        return pygame.transform.smoothscale(grande, (l, h + 10))

    def dessiner(self, jeu, sprite):
        g, d, b = sprite._haut_du_corps()
        l, haut = self.image.get_size()
        large = jeu.largeur / 2
        if self.a_droite and d + l > large and g - l > -large:
            self.a_droite = False
        elif not self.a_droite and g - l < -large and d + l < large:
            self.a_droite = True
        x = min(d, large - l) if self.a_droite else max(g - l, -large)
        image = self.image
        if not self.a_droite:
            if not self._gauche:  # la pointe change de côté, pas le texte
                self._gauche = pygame.transform.flip(self._vide, True, False)
                for r, place in self._textes:
                    self._gauche.blit(r, place)
            image = self._gauche
        jeu.ecran.blit(image, (large + max(x, -large), max(0, jeu.hauteur / 2 - b - haut)))


class _Question:
    def __init__(self, sprite, question):
        self.sprite, self.question, self.reponse = sprite, question, ""
        self.bulle = _Bulle(question) if question and sprite._visible and not isinstance(sprite, Scene) else None

    def dessiner(self, jeu):
        if self.bulle:
            self.bulle.dessiner(jeu, self.sprite)
        else:
            t = _police(20).render(self.question, True, (87, 94, 117), (255, 255, 255))
            jeu.ecran.blit(t, (8, jeu.hauteur - 48))
        boite = _boite((jeu.largeur - 12, 26), bord=(76, 151, 255))
        t = _police(22).render(self.reponse + "|", True, (87, 94, 117))
        boite.blit(t, (min(8, boite.get_width() - 8 - t.get_width()), 5))
        jeu.ecran.blit(boite, (6, jeu.hauteur - 32))


class Afficheur:
    """Une variable ou une liste montrée à l'écran. `lire` donne sa valeur."""

    def __init__(self, nom, lire, x=5, y=5, grand=False, visible=True, taille=(100, 120)):
        self.nom, self.lire, self.x, self.y = nom, lire, x, y
        self.grand, self.visible, self.taille = grand, visible, taille
        self._valeur = self._image = None

    def dessiner(self, ecran):
        v = self.lire()
        v = tuple(v) if isinstance(v, list) else v
        if self._image is None or v != self._valeur:
            self._valeur, self._image = v, self._liste(v) if isinstance(v, tuple) else self._variable(v)
        ecran.blit(self._image, (self.x, self.y))

    def _variable(self, v):
        v = texte(round(v, 6) if isinstance(v, float) and math.isfinite(v) else v)
        valeur = _police(24 if self.grand else 18).render(v, True, (255, 255, 255))
        l, h = max(valeur.get_width() + 12, 30), valeur.get_height() + 2
        case = _boite((l, h), (255, 140, 26), (255, 140, 26), 4)
        case.blit(valeur, ((l - valeur.get_width()) // 2, 2))
        if self.grand:
            return case
        nom = _police(18).render(self.nom.replace("☁", "").strip(), True, (87, 94, 117))
        s = _boite((nom.get_width() + l + 18, h + 4), (230, 240, 255))
        s.blit(nom, (7, 4))
        s.blit(case, (nom.get_width() + 12, 2))
        return s

    def _liste(self, v):
        l, h = int(self.taille[0]), int(self.taille[1])
        s, p, gris = _boite((l, h), (230, 240, 255)), _police(18), (87, 94, 117)
        s.blit(p.render(self.nom, True, gris), (6, 5))
        for i, x in enumerate(v[:max(0, (h - 38) // 18)]):
            y = 21 + 18 * i
            s.blit(p.render(str(i + 1), True, gris), (5, y + 2))
            pygame.draw.rect(s, (252, 102, 44), (24, y, l - 30, 16), border_radius=3)
            s.blit(p.render(texte(x), True, (255, 255, 255)), (28, y + 2), (0, 0, l - 38, 16))
        pied = p.render("longueur %d" % len(v), True, gris)
        s.blit(pied, ((l - pied.get_width()) // 2, h - 16))
        return s


# ---------------------------------------------------------------------- manettes
class Manette:
    """Les numéros sont ceux des blocs « Gamepad » de TurboWarp."""

    CROIX = {13: (1, 1), 14: (1, -1), 15: (0, -1), 16: (0, 1)}

    def __init__(self, appareils):
        self.appareils = appareils

    def bouton(self, numero):
        return any(self._bouton(a, numero) for a in self.appareils)

    def _bouton(self, a, numero):
        if numero == "tous":
            return any(a.get_button(i) for i in range(a.get_numbuttons()))
        if numero in self.CROIX and a.get_numhats():
            sens, valeur = self.CROIX[numero]
            return a.get_hat(0)[sens] == valeur
        return 0 < numero <= a.get_numbuttons() and bool(a.get_button(numero - 1))

    def axe(self, numero):
        """De -1 à 1. Un stick presque au centre donne 0."""
        meilleur = 0
        for a in self.appareils:
            if not 0 < numero <= a.get_numaxes():
                continue
            i = numero - 1
            v = a.get_axis(i)
            voisin = a.get_axis(i ^ 1) if (i ^ 1) < a.get_numaxes() else 0
            if math.hypot(v, voisin) > 0.1 and abs(v) > abs(meilleur):
                meilleur = v
        return meilleur


class Joueur:
    """Un joueur : sa manette, ou des touches du clavier s'il n'en a pas."""

    CLAVIERS = {
        1: {"haut": "haut", "bas": "bas", "gauche": "gauche", "droite": "droite", "A": "l", "B": "k",
            "X": "o", "Y": "i", "L": "u", "R": "p", "Start": "entrée", "Select": "backspace"},
        2: {"haut": "w", "bas": "s", "gauche": "a", "droite": "d", "A": "f", "B": "g",
            "X": "r", "Y": "t", "L": "q", "R": "e"},
    }
    STICK = {"gauche": (0, -1), "droite": (0, 1), "haut": (1, -1), "bas": (1, 1)}
    CROIX = {"gauche": (0, -1), "droite": (0, 1), "haut": (1, 1), "bas": (1, -1)}

    def __init__(self, jeu, numero):
        self.jeu, self.clavier = jeu, self.CLAVIERS.get(numero, {})
        self.appareil = jeu._appareils[numero - 1] if 0 < numero <= len(jeu._appareils) else None
        self.boutons = jeu._boutons[numero - 1] if self.appareil else {}

    def appuie(self, bouton):
        """bouton : gauche, droite, haut, bas, A, B, X, Y, L, R, Start ou Select."""
        return (bouton in self.clavier and self.jeu.clavier(self.clavier[bouton])) or self.manette_appuie(bouton)

    def manette_appuie(self, bouton):
        """Comme appuie, sans regarder le clavier."""
        a = self.appareil
        if a is None:
            return False
        n = self.boutons.get(bouton)
        if n is not None and n < a.get_numbuttons() and a.get_button(n):
            return True
        if bouton not in self.STICK:
            return False
        sens, valeur = self.CROIX[bouton]
        if a.get_numhats() and a.get_hat(0)[sens] == valeur:
            return True
        axe, signe = self.STICK[bouton]
        return axe < a.get_numaxes() and a.get_axis(axe) * signe > 0.4


def _boutons(appareil):
    """Le numéro de chaque bouton, tel que configuré dans EmulationStation."""
    import xml.etree.ElementTree as ET
    chemin = "/opt/retropie/configs/all/emulationstation/es_input.cfg"
    boutons = {"A": 0, "B": 1, "X": 2, "Y": 3, "L": 4, "R": 5, "Select": 8, "Start": 9}
    noms = {"a": "A", "b": "B", "x": "X", "y": "Y", "leftshoulder": "L", "rightshoulder": "R", "pageup": "L", "pagedown": "R", "select": "Select",
            "start": "Start", "up": "haut", "down": "bas", "left": "gauche", "right": "droite"}
    try:
        for c in ET.parse(chemin).getroot().iter("inputConfig"):
            if c.get("deviceName", "").split() == appareil.get_name().split():
                return {noms[i.get("name")]: int(i.get("id")) for i in c
                        if i.get("type") == "button" and i.get("name") in noms}
    except (OSError, ET.ParseError, ValueError):
        pass
    return boutons


# --------------------------------------------------------------------------- jeu
class Camera:
    """La partie du monde qu'on voit. (x, y) est le point au centre de l'écran.
    L'arrière-plan, le stylo et les sprites fixés restent en place à l'écran."""

    def __init__(self, jeu):
        self._jeu = jeu
        self._recommencer()

    def _recommencer(self):
        self.x = self.y = 0
        self.taille_monde = self._suivi = None
        self.milieu = 0, 0  # le point au milieu du monde
        for s in self._jeu.sprites[1:]:
            s._fixe = False

    def monde(self, largeur, hauteur, milieu=(0, 0)):
        """Agrandit la scène : les bords sont ceux du monde, centré sur (0, 0),
        et la caméra n'en sort pas."""
        self.milieu = milieu
        self.taille_monde = max(largeur, self._jeu.largeur), max(hauteur, self._jeu.hauteur)
        self._aller(self.x, self.y)

    def placer(self, x, y):
        """Montre cet endroit, et ne suit plus personne."""
        self._suivi = None
        self._aller(x, y)

    def suivre(self, sprite):
        """Garde ce sprite au centre de l'écran, à chaque image."""
        self._suivi = sprite

    def fixer(self, sprite, oui=True):
        """Un sprite fixé garde sa place à l'écran : score, vies, viseur."""
        if not isinstance(sprite, Scene):
            sprite._fixe = oui
            sprite._change()

    def _aller(self, x, y):
        if self.taille_monde:
            l, h = [(m - e) / 2 for m, e in zip(self.taille_monde, (self._jeu.largeur, self._jeu.hauteur))]
            mx, my = self.milieu
            x, y = min(max(x, mx - l), mx + l), min(max(y, my - h), my + h)
        x, y = arrondir(x), arrondir(y)
        if (x, y) != (self.x, self.y):
            self.x, self.y = x, y
            self._jeu.a_redessiner = True

    def _avancer(self):
        """Après les scripts de chaque image."""
        if self._suivi:
            if self._suivi in self._jeu.sprites:
                self._aller(self._suivi._x, self._suivi._y)
            else:
                self._suivi = None

    def a_l_ecran(self, sprite):
        if sprite._objet3d:
            return sprite._objet3d._a_l_ecran()
        x, y = arrondir(sprite._x), arrondir(sprite._y)
        return (x, y) if sprite._fixe else (x - self.x, y - self.y)

    def zone_visible(self):
        """Où chercher une couleur, y vers le bas : tout le monde, ou l'écran."""
        l, h = self.taille_monde or (self._jeu.largeur, self._jeu.hauteur)
        x, y = self.milieu if self.taille_monde else (self.x, self.y)
        return int(x - l // 2), int(-y - h // 2), int(l + 1), int(h + 1)


class Decor:
    """Un niveau fait de tuiles : le sol, les plateformes, les nuages.

    C'est une liste de lignes de texte, un caractère par case; un espace, un
    point ou un 0 est vide. L'image de la tuile « 1 » est l'arrière-plan
    « tuile 1 solide herbe ». Trois genres : « solide », « plateforme » (on y
    tombe, mais on passe au travers en montant) et « décor » (pour les yeux).

    Le coin en bas à gauche du niveau est celui de l'écran de départ : l'ajout
    de cases à droite ou en haut ne déplace rien."""

    NOM = re.compile(r"tuile (\S)(?: (solide|plateforme|décor))?(?: (.+))?$", re.I)
    TEINTES = [(176, 92, 74), (92, 122, 176), (104, 150, 92), (180, 150, 80), (140, 100, 160), (130, 130, 130)]
    MARGE = 0.25  # un costume qui dépasse un peu dans le sol n'y reste pas pris

    def __init__(self, jeu):
        self._jeu = jeu
        self.enlever()

    # --- ce que les scripts utilisent
    def poser(self, lignes, taille=40):
        """Installe le niveau : `lignes`, une liste de textes; `taille`, le côté
        d'une case en pas. Le monde et la caméra prennent sa grandeur."""
        jeu, lignes = self._jeu, [texte(l).lower() for l in lignes]
        colonnes = max(map(len, lignes), default=0)
        self._grille = [[None if c in " .0" else c for c in l.ljust(colonnes)] for l in lignes]
        self.taille = t = min(max(arrondir(nombre(taille)), 4), 400)
        self._tuiles = {}
        for c in jeu.sprites[0].costumes:
            m = self.NOM.match(c.nom)
            if m and m.group(1).lower() not in self._tuiles:
                self._tuiles[m.group(1).lower()] = (m.group(2) or "solide").lower(), m.group(3) or m.group(1), c
        self._gauche, self._bas = -(jeu.largeur // 2), -(jeu.hauteur // 2)
        self._haut = self._bas + len(lignes) * t
        l, h = max(colonnes * t, jeu.largeur), max(len(lignes) * t, jeu.hauteur)
        self._bords = self._gauche, self._gauche + l, self._bas, self._bas + h
        self._dessiner_d_avance()
        jeu._camera.monde(l, h, (self._gauche + l / 2, self._bas + h / 2))
        # Au départ, un sprite a pu partir vers sa place avant que le niveau soit là.
        for s in jeu.sprites[1:]:
            if s._voulu and s._voulu[1] == jeu._maintenant:
                s.aller_a(*s._voulu[0])
        jeu.a_redessiner = True

    def enlever(self):
        self._grille, self._tuiles, self._morceaux, self.taille = [], {}, [], 40
        self._gauche = self._bas = self._haut = 0
        self._bords = None
        self._jeu.a_redessiner = True

    def aller(self, sprite, pas, cote="droite"):
        """Va vers la « droite », la « gauche », le « haut » ou le « bas » sans
        traverser les tuiles solides ni sortir du niveau."""
        if self._pas_encore_la(sprite):
            return
        pas, vertical = nombre(pas), cote in ("haut", "bas")
        if cote in ("gauche", "bas"):
            pas = -pas
        if not pas:
            return
        g, d, b, h = self._boite(sprite)
        x, y = sprite.x, sprite.y
        if vertical:
            bord = h if pas > 0 else b
            face = self._face(True, (self._haut - y - bord) / self.taille, -pas / self.taille, *self._colonnes(x, g, d))
            y = self._retenir(y + bord, pas, self._bords and self._bords[2:]) - bord if face is None else self._haut - face * self.taille - bord
        else:
            bord = d if pas > 0 else g
            haut, bas = (self._haut - y - h) / self.taille, (self._haut - y - b) / self.taille
            marge = min(self.MARGE, (bas - haut) / 4)
            face = self._face(False, (x + bord - self._gauche) / self.taille, pas / self.taille, haut + marge, bas - marge)
            x = self._retenir(x + bord, pas, self._bords and self._bords[:2]) - bord if face is None else self._gauche + face * self.taille - bord
        sprite.aller_a(x, y)

    def tomber(self, sprite, gravite=0.8):
        """Ajoute la gravité à sa vitesse, puis monte ou descend. Les tuiles
        solides l'arrêtent, et les plateformes quand il descend."""
        if self._pas_encore_la(sprite):
            return
        sprite.vy -= nombre(gravite)
        if not sprite.vy:
            return
        g, d, b, h = self._boite(sprite)
        bord = b if sprite.vy < 0 else h
        face = self._face(True, (self._haut - sprite.y - bord) / self.taille, -sprite.vy / self.taille,
                          *self._colonnes(sprite.x, g, d), plateformes=sprite.vy < 0)
        if face is None:
            sprite.aller_a(sprite.x, sprite.y + sprite.vy)
        else:
            sprite.vy = 0
            sprite.aller_a(sprite.x, self._haut - face * self.taille - bord)

    def au_sol(self, sprite):
        """Vrai s'il est debout sur une tuile solide ou une plateforme."""
        if sprite.vy > 0:
            return False
        g, d, b, h = self._boite(sprite)
        return self._face(True, (self._haut - sprite.y - b) / self.taille, 0.02,
                          *self._colonnes(sprite.x, g, d), plateformes=True) is not None

    def sauter(self, sprite, vitesse=12):
        """Saute, mais seulement s'il est debout sur le décor."""
        if self.au_sol(sprite):
            sprite.vy = nombre(vitesse)

    def est_tombe(self, sprite):
        """Vrai s'il est passé sous le niveau, dans un trou."""
        return sprite.y + self._boite(sprite)[2] < (self._bords[2] if self._bords else -self._jeu.hauteur / 2)

    def tuile_a(self, x, y):
        """Le nom de la tuile à cet endroit, comme « herbe », ou ""."""
        c = self._case(math.floor((nombre(x) - self._gauche) / self.taille), math.floor((self._haut - nombre(y)) / self.taille))
        return self._tuiles[c][1] if c in self._tuiles else c or ""

    def _pas_encore_la(self, sprite):
        """À la première image, il attend à sa place que le niveau soit posé."""
        return not self._bords and sprite._voulu and sprite._voulu[1] == self._jeu._maintenant

    # --- les collisions, en cases à partir du coin en haut à gauche
    def _case(self, colonne, rangee):
        if 0 <= rangee < len(self._grille) and 0 <= colonne < len(self._grille[0]):
            return self._grille[rangee][colonne]

    def _genre(self, colonne, rangee):
        c = self._case(colonne, rangee)
        return c and (self._tuiles[c][0] if c in self._tuiles else "solide")

    def _boite(self, sprite):
        """(gauche, droite, bas, haut) de ce qu'on voit du sprite, à partir de son centre."""
        g, d, b, h = sprite._limites(serrees=True)
        x, y = arrondir(sprite.x), arrondir(sprite.y)
        return g - x, d - x, b - y, h - y

    def _colonnes(self, x, g, d):
        marge = min(0.12, (d - g) / self.taille / 8)
        return (x + g - self._gauche) / self.taille + marge, (x + d - self._gauche) / self.taille - marge

    @staticmethod
    def _retenir(bord, pas, bornes):
        """Le bord du sprite après ce pas, sans sortir du niveau."""
        if bornes and pas > 0:
            return max(bord, min(bord + pas, bornes[1]))
        if bornes:
            return min(bord, max(bord + pas, bornes[0]))
        return bord + pas

    def _face(self, vertical, depart, pas, debut, fin, plateformes=False):
        """La première face de tuile que rencontre un bord du sprite. Une face
        cachée par sa voisine ne compte pas : le sol est lisse."""
        sens, arrivee = (1 if pas > 0 else -1), depart + pas
        i = math.ceil(depart - self.MARGE) if sens > 0 else math.floor(depart + self.MARGE)
        rangs = range(math.floor(debut + 1e-6), math.ceil(fin - 1e-6))
        if not (abs(pas) < 1000 and math.isfinite(depart + debut + fin)):
            return None  # une vitesse folle : le niveau est loin derrière
        while (arrivee - i) * sens > 0:
            tuile = i if sens > 0 else i - 1
            for n in rangs:
                genre = self._genre(n, tuile) if vertical else self._genre(tuile, n)
                if genre == "plateforme" and plateformes:
                    return i
                if genre == "solide" and (self._genre(n, tuile - sens) if vertical else self._genre(tuile - sens, n)) != "solide":
                    return i
            i += sens
        return None

    # --- le dessin
    def _dessiner_d_avance(self):
        """Colle les tuiles une fois pour toutes, en morceaux larges comme deux
        écrans environ. RLEACCEL saute les trous : le Pi copie juste les tuiles."""
        t, self._morceaux, images = self.taille, [], {}
        colonnes = len(self._grille[0]) if self._grille else 0
        large = max(1, 1024 // t)
        for debut in range(0, colonnes, large):
            rangees = [r[debut:debut + large] for r in self._grille]
            pleines = [i for i, r in enumerate(rangees) if any(r)]
            if not pleines:
                continue
            haut, bas = pleines[0], pleines[-1] + 1
            image = pygame.Surface((len(rangees[0]) * t, (bas - haut) * t), pygame.SRCALPHA)
            for j, r in enumerate(rangees[haut:bas]):
                for i, c in enumerate(r):
                    if c:
                        if c not in images:
                            images[c] = self._image(c)
                        image.blit(images[c], (i * t, j * t))
            image.set_alpha(255, pygame.RLEACCEL)
            # x du monde, et y vers le bas
            self._morceaux.append((image, self._gauche + debut * t, haut * t - self._haut))

    def _image(self, c):
        t = self.taille
        if c in self._tuiles:
            costume = self._tuiles[c][2]
            source, (l, h), (cx, cy) = costume.image, costume.taille, costume.centre
            # Retouchée dans Scratch, une tuile peut être rognée; son centre reste
            # au milieu de la case.
            cote = 2 * max(cx, cy, l - cx, h - cy)
            if abs(l - cote) + abs(h - cote) > 1:
                k, vue = t / cote, pygame.Surface((t, t), pygame.SRCALPHA)
                image, x, y = costume._tourner(source, 100 * k, 90, False)
                vue.blit(image, (arrondir(t / 2 - x), arrondir(t / 2 - y)))
                return vue
            if source.get_size() == (t, t):
                return source
            reduire = t < source.get_width() and t < source.get_height()
            image = (pygame.transform.smoothscale if reduire else pygame.transform.scale)(source, (t, t))
            if pygame.mask.from_surface(source, 254).count() < source.get_width() * source.get_height():
                return image
            # smoothscale rend un peu transparent; une tuile pleine doit le rester.
            pleine = pygame.Surface((t, t)).convert()
            pleine.fill(image.get_at((t // 2, t // 2))[:3])
            pleine.blit(image, (0, 0))
            return pleine
        image = pygame.Surface((t, t))
        image.fill(self.TEINTES[(ord(c[0]) - 49) % len(self.TEINTES)])
        return image

    def _coller(self, ecran, x, y):
        """Dessine la partie du niveau dont le coin en haut à gauche est en (x, y), y vers le bas."""
        l, h = ecran.get_size()
        for image, gauche, haut in self._morceaux:
            if gauche - x < l and gauche - x + image.get_width() > 0 and haut - y < h and haut - y + image.get_height() > 0:
                ecran.blit(image, (gauche - x, haut - y))


class Vue3D:
    """Le jeu vu par les yeux d'un sprite, comme dans les premiers jeux en 3D.

    Le monde reste à plat : chaque sprite garde son x, son y et sa direction. Les
    murs viennent d'une liste de lignes de texte, vue d'en haut. Un espace, un
    point ou un 0 est un passage; tout autre caractère est un mur."""

    LARGEUR_COLONNE, OUVERTURE = 3, 0.62  # en pixels; 0.62 donne un angle de 64 degrés
    TEINTES = [(176, 92, 74), (92, 122, 176), (104, 150, 92), (180, 150, 80), (140, 100, 160), (130, 130, 130)]

    def __init__(self, jeu):
        self._jeu, self._sprite, self._grille, self.taille = jeu, None, [], 40
        self._textures, self._colonnes, self._vues = {}, {}, {}

    # --- ce que les scripts utilisent
    def murs(self, lignes, taille=40):
        """Bâtit les murs. `lignes` : une liste comme ["11111", "1...1", "11111"];
        `taille` : le côté d'une case, en pas."""
        lignes = [texte(l) for l in lignes]
        colonnes = max(map(len, lignes), default=0)
        self._grille = [[None if c in " .0" else c for c in l.ljust(colonnes)] for l in lignes]
        self.taille = max(1, nombre(taille))
        self._jeu._camera.monde(colonnes * self.taille, len(lignes) * self.taille)
        self._jeu.a_redessiner = True

    def voir(self, sprite):
        """Montre le jeu par les yeux de ce sprite."""
        self._sprite, self._jeu.a_redessiner = sprite, True

    def arreter(self):
        """Revient à la vue d'en haut."""
        self._sprite, self._jeu.a_redessiner = None, True

    def marcher(self, sprite, pas, cote="avant"):
        """Avance sans traverser les murs; en biais, le sprite glisse le long.
        `cote` : avant, arrière, gauche ou droite."""
        angle = math.radians(sprite.direction + {"arrière": 180, "gauche": -90, "droite": 90}.get(cote, 0))
        reste, rayon = nombre(pas), self.taille * 0.2
        while abs(reste) > 1e-9:  # à petits pas, pour ne pas sauter par-dessus un mur
            un = max(-rayon, min(rayon, reste))
            reste -= un
            x, y = sprite._x + un * math.sin(angle), sprite._y + un * math.cos(angle)
            if not self._bloque(x, sprite._y, rayon):
                sprite.aller_a(x, sprite._y)
            if not self._bloque(sprite._x, y, rayon):
                sprite.aller_a(sprite._x, y)

    def mur_a(self, x, y):
        """Le caractère du mur à cet endroit, ou "" dans un passage."""
        colonne, ligne = self._case(x, y)
        return self._lire_case(int(colonne // 1), int(ligne // 1)) or ""

    def distance_du_mur(self, sprite):
        """La distance, en pas, du mur qui est droit devant ce sprite."""
        a = math.radians(sprite.direction)
        return self._rayon(*self._case(sprite._x, sprite._y), math.sin(a), -math.cos(a))[0] * self.taille

    # --- la grille, avec y vers le bas
    def _case(self, x, y):
        largeur = len(self._grille[0]) if self._grille else 0
        return x / self.taille + largeur / 2, len(self._grille) / 2 - y / self.taille

    def _lire_case(self, colonne, ligne):
        if 0 <= ligne < len(self._grille) and 0 <= colonne < len(self._grille[0]):
            return self._grille[ligne][colonne]
        return None

    def _bloque(self, x, y, rayon):
        return any(self.mur_a(x + a, y + b) for a in (-rayon, rayon) for b in (-rayon, rayon))

    def _rayon(self, x, y, dx, dy):
        """Suit un rayon de case en case. Renvoie (distance, mur, endroit du mur
        touché de 0 à 1, vrai pour un mur est ou ouest)."""
        grille = self._grille
        hauteur, largeur = len(grille), len(grille[0]) if grille else 0
        colonne, ligne = math.floor(x), math.floor(y)
        pas_x, pas_y = 1 if dx > 0 else -1, 1 if dy > 0 else -1
        ecart_x, ecart_y = abs(1 / dx) if dx else math.inf, abs(1 / dy) if dy else math.inf
        loin_x = (colonne + 1 - x if dx > 0 else x - colonne) * ecart_x if dx else math.inf
        loin_y = (ligne + 1 - y if dy > 0 else y - ligne) * ecart_y if dy else math.inf
        while True:
            if loin_x < loin_y:
                distance, cote = loin_x, True
                loin_x += ecart_x
                colonne += pas_x
                if not 0 <= colonne < largeur and (colonne < 0) == (dx < 0):
                    return math.inf, None, 0, True
            else:
                distance, cote = loin_y, False
                loin_y += ecart_y
                ligne += pas_y
                if not 0 <= ligne < hauteur and (ligne < 0) == (dy < 0):
                    return math.inf, None, 0, False
            if 0 <= ligne < hauteur and 0 <= colonne < largeur and grille[ligne][colonne] is not None:
                return distance, grille[ligne][colonne], ((y + distance * dy) if cote else (x + distance * dx)) % 1, cote

    # --- le dessin
    def _texture(self, mur):
        """L'image d'un mur : pour les 1, l'arrière-plan « mur 1 » ou « mur 1 brique »;
        sinon « mur »."""
        if mur not in self._textures:
            costumes = {" ".join(c.nom.lower().split(" ")[:2]): c for c in reversed(self._jeu.sprites[0].costumes)}
            c = costumes.get("mur " + mur.lower()) or costumes.get("mur")
            self._textures[mur] = c.image.convert() if c else None
        return self._textures[mur]

    def _colonne(self, mur, u, hauteur, ombre, ecran):
        """Une tranche de mur prête à coller. Les tranches servent souvent : on les garde."""
        cle = mur, u, hauteur, ombre
        tranche = self._colonnes.get(cle)
        if tranche is None:
            if len(self._colonnes) > 6000:
                self._colonnes.clear()
            source = self._texture(mur)
            visible = min(hauteur, ecran)
            tranche = pygame.Surface((self.LARGEUR_COLONNE, visible)).convert()
            if source:
                haut = source.get_height()
                # Seulement la partie visible, et un peu plus pour que les
                # tranches voisines s'alignent.
                marge = max(0, int(haut * (1 - visible / hauteur) / 2) - 1)
                pris = haut - 2 * marge
                morceau = source.subsurface((min(u, source.get_width() - 1), marge, 1, pris))
                morceau = pygame.transform.scale(morceau, (self.LARGEUR_COLONNE, max(1, round(pris * hauteur / haut))))
                tranche.blit(morceau, (0, (visible - morceau.get_height()) // 2))
            else:
                tranche.fill(self.TEINTES[(ord(mur[0]) - 49) % len(self.TEINTES)])
            tranche.fill((ombre,) * 3, special_flags=pygame.BLEND_RGB_MULT)
            self._colonnes[cle] = tranche
        return tranche

    def _dessiner(self, ecran, visibles):
        jeu, oeil, pas = self._jeu, self._sprite, self.LARGEUR_COLONNE
        largeur, hauteur = jeu.largeur, jeu.hauteur
        angle, k = math.radians(oeil.direction), self.OUVERTURE
        dx, dy = math.sin(angle), -math.cos(angle)
        cx, cy = -dy * k, dx * k  # vers la droite de l'écran
        x, y = self._case(oeil._x, oeil._y)
        focale, milieu = largeur / 2 / k, hauteur / 2
        profondeurs, collages = [], []
        for ecran_x in range(0, largeur, pas):
            c = 2 * (ecran_x + pas / 2) / largeur - 1
            distance, mur, u, cote = self._rayon(x, y, dx + cx * c, dy + cy * c)
            profondeurs.append(distance)
            if mur is None:
                continue
            h = int(focale / max(distance, 0.05))
            h = max(2, h & ~1 if h < hauteur else h & ~15)
            texture = self._texture(mur)
            ombre = max(70, 255 - int(distance) * 22 - (45 if cote else 0))
            tranche = self._colonne(mur, int(u * texture.get_width()) if texture else 0, h, ombre, hauteur)
            collages.append((tranche, (ecran_x, milieu - tranche.get_height() // 2)))
        ecran.blits(collages, False)
        devant = []
        for s in visibles:
            if s._fixe or s is oeil:
                continue
            a, b = self._case(s._x, s._y)
            a, b = a - x, b - y
            loin = a * dx + b * dy
            if loin > 0.25:
                devant.append((loin, (b * dx - a * dy) / loin, s))
        for loin, cote, s in sorted(devant, key=lambda v: -v[0]):
            self._dessiner_sprite(ecran, s, loin, largeur / 2 + cote * focale, focale / loin, profondeurs)

    def _dessiner_sprite(self, ecran, sprite, loin, centre, case, profondeurs):
        """Le costume, toujours de face, les pieds sur le sol."""
        source, cx, _, _ = sprite.costumes[sprite._costume].pret(sprite._taille, 90, False, sprite._allure()[3])
        zoom = case / self.taille
        h = int(source.get_height() * zoom)
        h = h & ~1 if h < 100 else h & ~7
        w = int(source.get_width() * zoom)
        gauche = centre - cx * zoom
        if h < 2 or w < 1 or h > 4 * self._jeu.hauteur or gauche > self._jeu.largeur or gauche + w < 0:
            return
        cle = id(source), h
        garde = self._vues.get(cle)
        if garde is None or garde[0] is not source:
            if len(self._vues) > 300:
                self._vues.clear()
            garde = self._vues[cle] = source, pygame.transform.scale(source, (max(1, round(source.get_width() * h / source.get_height())), h))
        image, pas = garde[1], self.LARGEUR_COLONNE
        gauche, haut = int(gauche), int(self._jeu.hauteur / 2 + case / 2 - h)
        debut, derniere = None, min(len(profondeurs), (gauche + image.get_width()) // pas + 1)
        for i in range(max(0, gauche // pas), derniere + 1):
            visible = i < derniere and profondeurs[i] > loin
            if visible and debut is None:
                debut = i
            elif not visible and debut is not None:
                x = debut * pas - gauche
                ecran.blit(image, (debut * pas, haut), (x, 0, (i - debut) * pas, h)) if x >= 0 else ecran.blit(
                    image, (gauche, haut), (0, 0, (i - debut) * pas + x, h))
                debut = None


# Pour chaque instrument : combien de secondes le son met à s'éteindre après la
# note, et les notes enregistrées. Les autres notes sont calculées.
INSTRUMENTS = [
    (0.5, (24, 36, 48, 60, 72, 84, 96, 108)), (0.5, (60,)), (0.5, (60,)), (0.5, (60,)), (0.5, (60,)),
    (0.25, (36, 48)), (0.25, (60,)), (0.1, (36, 48, 60)), (0.01, (36, 48, 60)), (0.01, (48, 60)),
    (0.01, (36, 60, 84)), (0.01, (60, 72)), (0.01, (60, 72)), (0.01, (36, 48, 60)), (0.25, (48, 60, 72)),
    (0.5, (60, 72)), (0.25, (60,)), (0.5, (60,)), (0.01, (60,)), (0.1, (60,)), (0.25, (60,))]


class Scene3D:
    """La vraie 3D : une scène avec des lumières, une caméra et de la physique.

    Elle a besoin d'une carte graphique et se joue seulement dans la page web :
    c'est web/scene3d/scene3d.js qui dessine et qui calcule. Un sprite devient un
    objet de la scène avec `self.objet3d`. x va vers la droite, y vers le haut et
    z vers toi, en mètres. L'avant d'un objet est du côté des z négatifs. Les
    sprites sans objet 3D et les variables restent à plat, devant la scène."""

    def __init__(self, jeu):
        self._jeu, self._pont, self._calque, self._octets = jeu, None, None, None
        self._gravite, self._champ = -9.81, 60

    def _ouvrir(self):
        if not self._pont:
            try:
                from js import marquis3d
            except ImportError:
                raise RuntimeError("La vraie 3D se joue seulement dans la page web, pas sur le RetroPie.") from None
            self._pont = marquis3d
            self._calque = pygame.Surface((self._jeu.largeur, self._jeu.hauteur), pygame.SRCALPHA)
        return self._pont

    # --- le décor et les lumières
    def fond(self, couleur):
        """La couleur derrière tout le reste."""
        self._ouvrir().fond(_hexa(couleur))

    def brouillard(self, couleur, debut=20, fin=60):
        """Les objets se fondent dans cette couleur, de `debut` à `fin` mètres."""
        self._ouvrir().brouillard(_hexa(couleur), nombre(debut), nombre(fin))

    def lumiere_ambiante(self, couleur="#ffffff", intensite=0.8):
        """Une lumière égale partout, sans ombre : elle éclaire les côtés sombres."""
        self._ouvrir().ambiante(_hexa(couleur), nombre(intensite))

    def lumiere_directionnelle(self, couleur="#ffffff", intensite=2.5, x=18, y=40, z=22):
        """Comme le soleil : des rayons parallèles qui viennent de ce côté, avec des ombres."""
        self._ouvrir().soleil(_hexa(couleur), nombre(intensite), nombre(x), nombre(y), nombre(z))

    @property
    def gravite(self):
        """L'accélération vers le haut, en m/s² : -9.81 sur la Terre, -1.62 sur la Lune."""
        return self._gravite

    @gravite.setter
    def gravite(self, v):
        self._gravite = nombre(v)
        self._ouvrir().gravite(0, self._gravite, 0)

    @property
    def duree_image(self):
        """Le temps d'une image, en secondes : une vitesse fois cette durée donne
        la distance à faire pendant l'image."""
        return 1 / self._jeu.images_par_seconde

    # --- la caméra
    def placer_camera(self, x, y, z, vers=(0, 0, 0)):
        """Met la caméra à cet endroit et la tourne vers un autre."""
        self._ouvrir().placerCamera(*map(nombre, (x, y, z)), *map(nombre, vers))

    def suivre(self, sprite, distance=10, hauteur=5, mode="loin"):
        """La caméra suit ce sprite. mode : "loin", "derrière" ou "yeux"."""
        _choix("vue", mode, ("loin", "derrière", "yeux"))
        self._ouvrir().suivre(sprite.objet3d._id, nombre(distance), nombre(hauteur), mode)

    @property
    def champ_de_vision(self):
        """L'angle vu par la caméra, en degrés : petit pour zoomer, grand pour voir large."""
        return self._champ

    @champ_de_vision.setter
    def champ_de_vision(self, v):
        self._champ = nombre(v)
        self._ouvrir().champ(self._champ)

    # --- à chaque image
    def _recommencer(self):
        for s in self._jeu.sprites:
            s._objet3d = None
        if self._pont:
            self._pont.recommencer()
            self._gravite, self._champ = -9.81, 60

    def _dessiner(self):
        jeu, calque = self._jeu, self._calque
        self._pont.image(jeu.images_par_seconde, not jeu._arrete)
        calque.fill((0, 0, 0, 0))
        visibles = [s for s in jeu.sprites[1:] if s._visible]
        for s in visibles:
            if not s._objet3d:
                calque.blit(s._pret()[0], s._rect())
        for s in jeu.sprites:
            if s._canaux and s._objet3d and s._objet3d._portee:
                s._regler_canaux()  # l'objet ou la caméra a bougé
        ecran, jeu.ecran = jeu.ecran, calque
        try:
            jeu._dessiner_les_mots(visibles)
        finally:
            jeu.ecran = ecran
        octets = pygame.image.tostring(calque, "RGBA")
        if octets != self._octets:  # rien à envoyer si rien n'a changé
            self._octets = octets
            self._pont.poserCalque(octets, jeu.largeur, jeu.hauteur)


def _hexa(couleur):
    if not isinstance(couleur, (tuple, list)):
        couleur = _couleur(couleur)
    return "#%02x%02x%02x" % tuple(min(max(int(c), 0), 255) for c in couleur[:3])


def _choix(quoi, valeur, choix):
    if valeur not in choix:
        raise ValueError("3D : %s « %s » n'existe pas. Choix : %s" % (quoi, valeur, ", ".join(choix)))
    return valeur


def _verifier(erreur):
    if erreur:
        raise ValueError("3D : " + erreur)



class Objet3D:
    """L'objet d'un sprite dans la scène 3D, qu'on trouve dans `self.objet3d`."""

    def __init__(self, sprite, modele=None):
        self._sprite, self._pont = sprite, sprite.jeu._scene3d._ouvrir()
        self._id = self._pont.copier(modele._id) if modele else self._pont.nouveau(sprite.nom, bool(sprite._visible))
        self._portee = modele._portee if modele else 0

    def _montrer(self, visible): self._pont.montrer(self._id, bool(visible))
    def _retirer(self): self._pont.retirer(self._id)

    def _a_l_ecran(self):
        jeu, p = self._sprite.jeu, self._pont.projeter(self._id)
        return round(p[0] * jeu.largeur / 2), round(p[1] * jeu.hauteur / 2)

    def _lire(self, quoi): return round(self._pont.lire(self._id, quoi), 6)
    def _lire3(self, quoi): return tuple(self._lire(quoi + axe) for axe in "xyz")

    def _autre(self, nom):
        """L'objet 3D d'un autre sprite, par son nom."""
        if isinstance(nom, Sprite):
            return nom.objet3d
        autre = self._sprite.jeu.sprite(texte(nom))
        if autre is None:
            raise ValueError("3D : le sprite « %s » n'existe pas" % texte(nom))
        return autre.objet3d

    # --- le maillage
    def geometrie(self, forme="cube", largeur=1, hauteur=1, profondeur=1):
        """forme : cube, boule, cylindre, cône, capsule, anneau, plan, ou vide
        (rien à voir : un point où attacher d'autres objets)."""
        _choix("géométrie", forme, ("cube", "boule", "cylindre", "cône", "capsule", "anneau", "plan", "vide"))
        self._pont.geometrie(self._id, forme, nombre(largeur), nombre(hauteur), nombre(profondeur))

    def modele(self, nom):
        """Prend la forme d'un modèle .glb importé dans le projet."""
        _verifier(self._pont.modele(self._id, texte(nom)))

    # --- les transformations
    @property
    def position(self):
        """(x, y, z) en mètres, dans le repère du parent s'il est attaché."""
        return self._lire3("p")

    @position.setter
    def position(self, v): self._pont.position(self._id, *map(nombre, v))

    x = property(lambda self: self._lire("px"), lambda self, v: self.aller_a(v, self.y, self.z), doc="De gauche à droite.")
    y = property(lambda self: self._lire("py"), lambda self, v: self.aller_a(self.x, v, self.z), doc="La hauteur.")
    z = property(lambda self: self._lire("pz"), lambda self, v: self.aller_a(self.x, self.y, v), doc="Plus c'est grand, plus c'est proche de toi.")

    def aller_a(self, x, y, z): self.position = x, y, z

    def deplacer(self, x, y, z, repere="local"):
        """Ajoute à sa position. repere : "local" suit son orientation (son avant
        est -z), "monde" suit les axes de la scène."""
        _choix("repère", repere, ("local", "monde"))
        self._pont.deplacer(self._id, nombre(x), nombre(y), nombre(z), repere == "local")

    @property
    def rotation(self):
        """(x, y, z) en degrés autour de chaque axe : x penche, y tourne, z roule."""
        return self._lire3("r")

    @rotation.setter
    def rotation(self, v): self._pont.rotation(self._id, *map(nombre, v))

    def tourner(self, axe="y", degres=5, repere="local"):
        """Ajoute une rotation autour d'un axe, « x », « y » ou « z »."""
        _choix("axe", axe, ("x", "y", "z"))
        _choix("repère", repere, ("local", "monde"))
        self._pont.tourner(self._id, axe, nombre(degres), repere == "local")

    @property
    def echelle(self):
        """(x, y, z) : 1 est la grandeur normale, 2 le double."""
        return self._lire3("e")

    @echelle.setter
    def echelle(self, v):
        v = v if isinstance(v, (tuple, list)) else (v, v, v)
        self._pont.echelle(self._id, *map(nombre, v))

    def regarder(self, autre, comment="à plat"):
        """Tourne son avant vers un autre sprite. comment : "à plat" (reste
        debout) ou "en 3D" (se penche aussi)."""
        _choix("façon de regarder", comment, ("à plat", "en 3D"))
        self._pont.regarder(self._id, self._autre(autre)._id, comment == "à plat")

    def se_placer_comme(self, autre):
        """Prend la position et la rotation d'un autre sprite."""
        self._pont.placerComme(self._id, self._autre(autre)._id)

    def distance(self, autre):
        """La distance jusqu'à un autre sprite, en mètres."""
        return round(self._pont.distance(self._id, self._autre(autre)._id), 6)

    def attacher(self, parent):
        """Devient l'enfant d'un autre sprite : il bouge et tourne avec lui, et sa
        position se compte à partir de lui. Il sent les contacts sans pousser."""
        _verifier(self._pont.attacher(self._id, self._autre(parent)._id))

    def detacher(self):
        """Redevient libre, à la même place."""
        self._pont.attacher(self._id, 0)

    # --- le matériau
    def couleur(self, couleur):
        """Une couleur comme "#ff8800" ou (255, 136, 0)."""
        self._pont.couleur(self._id, _hexa(couleur))

    def materiau(self, rugosite=0.6, metal=0, opacite=1):
        """Trois nombres de 0 à 1. rugosite : 0 est un miroir, 1 est mat.
        metal : 1 est du métal. opacite : 0 est invisible."""
        self._pont.materiau(self._id, nombre(rugosite), nombre(metal), nombre(opacite))

    def emission(self, couleur, intensite=1):
        """La lumière que la surface émet elle-même, même dans le noir."""
        self._pont.emission(self._id, _hexa(couleur), nombre(intensite))

    def shader(self, code):
        """Le shader de fragments, qui colore chaque point. Un tout fait (lave,
        eau, néon, hologramme, arc-en-ciel, dessin animé, pierre, aucun) ou le
        tien, en GLSL. Il change `couleur`, `lumiere` et `opacite` à partir de
        `temps`, `uv`, `position`, `monde`, `normale`, `bord` et `choc`."""
        self._shader(code, False)

    def shader_sommets(self, code):
        """Le shader de sommets, qui déforme l'objet, en GLSL. Il change
        `position` à partir de `temps`, `normale`, `uv` et `choc`."""
        self._shader(code, True)

    def _shader(self, code, sommets):
        # Entre trois guillemets, le code commence souvent sur la ligne suivante :
        # sans elle, une erreur donne le numéro de ligne qu'on voit dans le bloc.
        code = texte(code)
        _verifier(self._pont.shader(self._id, code[1:] if code.startswith("\n") else code, sommets))

    def lumiere(self, couleur="#ffffff", intensite=30, portee=10):
        """Une lumière ponctuelle au centre de l'objet : elle éclaire autour."""
        self._pont.lampe(self._id, _hexa(couleur), nombre(intensite), nombre(portee))

    # --- la physique
    def corps_rigide(self, genre="dynamique", masse=1, rotation="libre"):
        """genre : "dynamique" (la physique le déplace), "cinématique" (ton code le
        déplace et il pousse les autres), "statique" (il ne bouge pas),
        "capteur" (il sent les contacts sans bloquer) ou "aucun". masse en kg.
        rotation : "libre", ou "bloquée" pour qu'il reste debout."""
        _choix("corps rigide", genre, ("dynamique", "cinématique", "statique", "capteur", "aucun"))
        _choix("rotation", rotation, ("libre", "bloquée"))
        self._pont.corps(self._id, genre, nombre(masse), rotation == "bloquée")

    def collisionneur(self, forme="automatique"):
        """La forme simple qui sert aux contacts : automatique, boîte, boule,
        capsule, cylindre, cône ou enveloppe (qui épouse les bosses)."""
        _choix("collisionneur", forme, ("automatique", "boîte", "boule", "capsule", "cylindre", "cône", "enveloppe"))
        self._pont.collisionneur(self._id, forme)

    def surface(self, rebond=0.2, friction=0.6):
        """rebond : 0 s'arrête, 1 rebondit sans fin. friction : 0 glisse."""
        self._pont.surface(self._id, nombre(rebond), nombre(friction))

    @property
    def vitesse(self):
        """(x, y, z), en mètres par seconde."""
        return self._lire3("v")

    @vitesse.setter
    def vitesse(self, v): self._pont.vitesse(self._id, *map(nombre, v), False)

    @property
    def rapidite(self):
        """La vitesse, peu importe la direction."""
        return math.hypot(*self.vitesse)

    def avancer(self, vitesse=5):
        """Donne une vitesse vers l'avant, sans changer sa chute. À répéter à chaque image."""
        self._pont.marcher(self._id, nombre(vitesse), self._sprite.jeu.images_par_seconde)

    def sauter(self, vitesse=6):
        """Donne une vitesse vers le haut, s'il est posé sur quelque chose."""
        if self.au_sol():
            x, _, z = self.vitesse
            self.vitesse = x, vitesse, z

    def impulsion(self, x, y, z, repere="monde"):
        """Un coup d'un instant : change la vitesse de impulsion ÷ masse."""
        _choix("repère", repere, ("local", "monde"))
        self._pont.impulsion(self._id, nombre(x), nombre(y), nombre(z), repere == "local")

    def force(self, x, y, z, repere="monde"):
        """Une poussée en newtons, pendant une image. À répéter, comme un moteur."""
        _choix("repère", repere, ("local", "monde"))
        self._pont.force(self._id, nombre(x), nombre(y), nombre(z), repere == "local")

    def au_sol(self): return bool(self._pont.auSol(self._id))

    def touche(self, autre):
        """Est-ce que je touche ce sprite, ou un de ses clones ?"""
        return bool(self._pont.touche(self._id, texte(autre)))

    @property
    def choc(self):
        """La force du coup reçu pendant la dernière image : 0 si rien ne l'a frappé."""
        c = self._lire("choc")
        return c if c > 1 else 0

    def obstacle_devant(self):
        """Lance un rayon vers l'avant : la distance du premier obstacle, 1000 au plus."""
        return round(self._pont.rayon(self._id), 6)

    def exploser(self, force=12, rayon=4):
        """Une impulsion qui repousse tout ce qui est dynamique autour, avec un éclair."""
        self._pont.exploser(self._id, nombre(force), nombre(rayon))

    # --- les particules et le son
    def jet(self, x=0, y=1, z=0, ouverture=360, gravite=0, melange="additif"):
        """Règle les prochaines particules. x, y, z : leur direction, dans le repère
        de l'objet. ouverture du cône en degrés : 0 est un jet droit, 360 part de
        tous les côtés. gravite en m/s² : -9.81 tombe, 1 monte. melange : "additif"
        (feu, étincelles, magie) ou "normal" (fumée, poussière)."""
        _choix("mélange", melange, ("additif", "normal"))
        self._pont.jet(self._id, *map(nombre, (x, y, z, ouverture, gravite)), melange == "additif")

    def particules(self, combien=20, couleur="#ffb347", taille=0.3, vitesse=4, duree=1):
        """Lance des particules d'un coup : taille en mètres, vitesse en m/s, durée
        en secondes. À chaque image, ça devient un jet continu."""
        self._pont.particules(self._id, nombre(combien), _hexa(couleur), nombre(taille), nombre(vitesse), nombre(duree))

    @property
    def portee_du_son(self):
        """La distance, en mètres, où les sons de ce sprite ne s'entendent plus. Ils
        baissent avec la distance et viennent de son côté. 0 : comme en 2D."""
        return self._portee

    @portee_du_son.setter
    def portee_du_son(self, v):
        self._portee = max(0, nombre(v))
        self._sprite._regler_canaux()

    def _ecouter(self):
        distance, cote = self._pont.ecouter(self._id)
        return max(0, 1 - distance / self._portee) ** 2, cote

    # --- l'animation
    def animer(self, quoi, x, y, z, secondes=0.5, courbe="douce"):
        """Va de l'état actuel à une image clé. quoi : position, rotation ou
        echelle. courbe : linéaire, douce, accélère, freine, élastique ou rebondit."""
        _choix("animation de", quoi, ("position", "rotation", "echelle"))
        _choix("courbe", courbe, ("linéaire", "douce", "accélère", "freine", "élastique", "rebondit"))
        debut, but = getattr(self, quoi), [nombre(v) for v in (x, y, z)]
        images = max(1, round(nombre(secondes) * self._sprite.jeu.images_par_seconde))
        for i in range(1, images + 1):
            setattr(self, quoi, [self._pont.entre(a, b, i / images, courbe) for a, b in zip(debut, but)])
            yield

    def animation(self, nom, comment="en boucle", fondu=0.2):
        """Joue une animation du modèle .glb. comment : "en boucle" ou "une fois".
        fondu : le temps pour passer de l'ancienne animation à celle-ci."""
        _choix("façon de jouer", comment, ("en boucle", "une fois"))
        _verifier(self._pont.animation(self._id, texte(nom), comment == "en boucle", nombre(fondu)))


class _Musique:
    """Joue les notes et les tambours de Scratch, rangés dans musique.zip."""

    def __init__(self, jeu):
        self.jeu, self._zip, self._enregistres, self._notes, self._en_cours = jeu, None, {}, {}, []

    def _enregistre(self, nom):
        if nom not in self._enregistres:
            son = None
            try:
                if self._zip is None:
                    self._zip = zipfile.ZipFile(os.path.join(os.path.dirname(os.path.abspath(__file__)), "musique.zip"))
                # Dans un navigateur, pygame ne lit un son que dans un fichier.
                with tempfile.TemporaryDirectory() as d:
                    son = pygame.mixer.Sound(self._zip.extract(nom + ".ogg", d))
            except (OSError, KeyError, pygame.error) as e:
                print("musique : %s ne se joue pas (%s)" % (nom, e))
            self._enregistres[nom] = son
        return self._enregistres[nom]

    def _jouer(self, sprite, son, fin=math.inf, chute=0, force=1):
        if len(self._en_cours) > 30:
            return None
        canal = son and son.play()
        if canal:
            canal.set_volume(sprite._volume / 100 * force)
            self._en_cours.append([canal, son, fin, chute])
        return canal

    def tambour(self, sprite, numero):
        if pygame.mixer.get_init():
            self._jouer(sprite, self._enregistre("t-%d" % numero))

    def note(self, sprite, note, duree=None, force=1):
        """Sans durée, la note sonne jusqu'à `relacher`."""
        if not pygame.mixer.get_init():
            return None
        chute, notes = INSTRUMENTS[sprite._instrument - 1]
        fin = math.inf if duree is None else self.jeu.horloge() + duree
        son = self._a_la_hauteur(sprite._instrument, notes, note, 60 if duree is None else duree + chute)
        return self._jouer(sprite, son, fin, chute, force)

    def relacher(self, canal):
        for n in self._en_cours:
            if n[0] is canal:
                n[2] = 0

    def _a_la_hauteur(self, instrument, notes, note, duree):
        """La note demandée, calculée une fois à partir de l'enregistrement juste en dessous."""
        proche = max((n for n in notes if n <= note), default=notes[0])
        source = self._enregistre("%d-%d" % (instrument, proche))
        if source is None or note == proche:
            return source
        son, assez = self._notes.get((instrument, note), (None, 0))
        if assez < duree:
            taux, genre, canaux = pygame.mixer.get_init()
            octets, vitesse = abs(genre) // 8, 2 ** ((note - proche) / 12)
            assez = math.ceil(duree * 2) / 2
            trame = octets * canaux
            brut = source.get_raw()[:int(assez * vitesse * taux + 2) * trame]
            if audioop and genre == -16:
                brut = audioop.ratecv(brut, 2, canaux, round(taux * vitesse), taux, None)[0]
            else:
                voie = memoryview(brut).cast({8: "B", -8: "b", 16: "H", -16: "h", 32: "f"}[genre])[::canaux].tolist()
                pas = [i * vitesse for i in range(int((len(voie) - 1) / vitesse))]
                entre = array.array("f" if genre == 32 else "h" if octets == 2 else "b")
                valeurs = [voie[int(p)] + (voie[int(p) + 1] - voie[int(p)]) * (p % 1) for p in pas]
                entre.extend(valeurs if genre == 32 else map(int, valeurs))
                tout = array.array(entre.typecode, bytes(len(entre) * trame))
                for c in range(canaux):
                    tout[c::canaux] = entre
                brut = tout.tobytes()
            son = pygame.mixer.Sound(buffer=brut)
            self._notes[instrument, note] = son, assez
        return son

    def avancer(self):
        """Laisse mourir les notes finies."""
        if not self._en_cours:
            return
        maintenant, reste = self.jeu.horloge(), []
        for n in self._en_cours:
            canal, son, fin, chute = n
            if canal.get_sound() is not son:
                continue  # terminé, ou remplacé par un autre son
            if maintenant >= fin:
                canal.fadeout(int(chute * 1000))
                n[2] = math.inf
            reste.append(n)
        self._en_cours = reste


class Piano:
    """Un piano MIDI branché en USB : ce qu'on y joue, et ce qu'il fait entendre."""

    def __init__(self, jeu):
        self._jeu, self._ouvert, self._essai = jeu, False, 0
        self._note = self._force = 0
        self._enfoncees, self._attente, self._sprite = {}, [], None
        self._entrees, self._restes = {}, {}

    # --- ce que les scripts utilisent
    @property
    def note(self):
        """La dernière note jouée. 60 est le do du milieu."""
        self._ouvrir()
        return self._note

    @property
    def force(self):
        """La force de la dernière note, de 1 à 100."""
        self._ouvrir()
        return self._force

    @property
    def branche(self):
        self._ouvrir()
        return bool(self._entrees)

    def enfoncee(self, note):
        """Est-ce que cette touche du piano est enfoncée ?"""
        self._ouvrir()
        return arrondir(nombre(note)) in self._enfoncees

    def jouer_avec(self, sprite):
        """Fait entendre le piano avec l'instrument et le volume de ce sprite."""
        self._ouvrir()
        self._sprite = sprite

    # --- branchement : un fichier sous Linux, le navigateur, ou pygame.midi
    def _ouvrir(self):
        if self._ouvert:
            return
        self._ouvert = True
        if sys.platform == "emscripten":
            import js
            js.brancherPiano()
        elif not sys.platform.startswith("linux"):
            try:
                import pygame.midi
                pygame.midi.init()
                for i in range(pygame.midi.get_count()):
                    if pygame.midi.get_device_info(i)[2]:
                        self._entrees[i] = pygame.midi.Input(i)
            except Exception as e:  # sans pilote MIDI, le jeu continue sans piano
                print("piano : %s" % e)

    def _recevoir(self):
        """Les messages arrivés : (état, note, force)."""
        if sys.platform == "emscripten":
            import js
            if js.pianoBranche:
                self._entrees = {0: None}
            else:
                self._entrees = {}
            while js.notesDuPiano.length:
                m = int(js.notesDuPiano.shift())
                yield m >> 16, m >> 8 & 255, m & 255
        elif sys.platform.startswith("linux"):
            yield from self._lire_linux()
        else:
            for entree in self._entrees.values():
                while entree.poll():
                    for (etat, a, b, _), _ in entree.read(16):
                        yield etat, a, b

    def _lire_linux(self):
        maintenant = time.perf_counter()
        if maintenant >= self._essai:  # le piano peut être branché pendant le jeu
            self._essai = maintenant + 3
            try:
                noms = [n for n in os.listdir("/dev/snd") if n.startswith("midi")]
            except OSError:
                noms = []
            for nom in noms:
                if nom not in self._entrees:
                    try:
                        self._entrees[nom] = os.open("/dev/snd/" + nom, os.O_RDONLY | os.O_NONBLOCK)
                    except OSError:
                        continue
                    self._restes[nom] = [0, []]
        for nom, entree in list(self._entrees.items()):
            try:
                octets = os.read(entree, 512)
            except BlockingIOError:
                continue
            except OSError:  # débranché
                os.close(entree)
                del self._entrees[nom]
                self._enfoncees.clear()
                continue
            yield from self._decoder(self._restes[nom], octets)

    @staticmethod
    def _decoder(reste, octets):
        """Un message MIDI peut arriver en morceaux, et son premier octet est
        sous-entendu quand il est le même que le précédent."""
        for o in octets:
            if o >= 0xF8:
                continue  # horloge
            if o & 0x80:
                reste[:] = [o, []]
            elif reste[0] and reste[0] < 0xF0:
                reste[1].append(o)
                if len(reste[1]) == (1 if reste[0] >> 4 in (0xC, 0xD) else 2):
                    yield (reste[0],) + tuple((reste[1] + [0])[:2])
                    reste[1] = []

    def _avancer(self):
        """Une fois par image. Le son part tout de suite; les scripts voient
        une note par image, pour qu'un accord ne perde rien."""
        if not self._ouvert:
            return
        for etat, note, force in self._recevoir():
            if etat >> 4 == 9 and force:
                self._relacher(note)
                self._attente.append((note, max(1, round(force / 1.27))))
                son = self._sprite and self._jeu._musique.note(self._sprite, note, force=force / 127)
                self._enfoncees[note] = son
            elif etat >> 4 in (8, 9):
                self._relacher(note)
        if self._attente:
            self._note, self._force = self._attente.pop(0)
            self._jeu._demarrer("piano", None)

    def _relacher(self, note):
        canal = self._enfoncees.pop(note, None)
        if canal:
            self._jeu._musique.relacher(canal)

    def _recommencer(self):
        self._sprite, self._attente = None, []


class Jeu:
    """Le jeu : ses variables globales, ses sprites et sa boucle."""

    def __init__(self, titre="Jeu", largeur=480, hauteur=360, images_par_seconde=30, cloture=True,
                 limites=True, clones_max=300, souris=False):
        self.titre, self.largeur, self.hauteur = titre, largeur, hauteur
        self.images_par_seconde, self.cloture, self.limites = images_par_seconde, cloture, limites
        self.clones_max, self.souris = clones_max, souris
        self.horloge = time.perf_counter
        self.a_redessiner = True
        self.sprites, self.sons, self.afficheurs, self.reponse = [], {}, [], ""
        self._fils, self._fil_actif, self._debut_fil = [], None, 0
        self._sons_joues = {}
        self._par_nom, self._clones, self._questions = {}, 0, []
        self._appareils, self._boutons, self._quitter, self._touches = [], [], [], ()
        self.touches_manettes = {}  # {1: {"A": "espace"}} : le bouton A du joueur 1 appuie sur espace
        self._tenues, self._derniere = {}, None  # touches tenues par une manette : depuis quand
        self._souris, self._clic, self._glisse = (0, 0), False, None
        self._debut_chrono = self._maintenant = 0
        self._depasses, self._arrete = set(), False
        self._encre = self._decor = None
        self._conservees, self._sauve, self._fichier_sauve = [], None, None
        self.camera = self._camera = Camera(self)
        self.decor = self._tuiles = Decor(self)
        self.vue3d = self._vue3d = Vue3D(self)
        self.scene3d = self._scene3d = Scene3D(self)
        self._musique, self._tempo = _Musique(self), 60
        self.piano = self._piano = Piano(self)

    # --- ce que les scripts utilisent
    def envoyer(self, message):
        return self._demarrer("message", message.lower())

    def envoyer_et_attendre(self, message):
        """À appeler avec `yield from`."""
        yield from self._attendre_fils(self.envoyer(message))

    def _attendre_fils(self, fils):
        while any(f in self._fils for f in fils):
            yield

    def clavier(self, touche):
        if touche in ("toutes", "any"):
            return any(self._touches) or bool(self._tenues)
        code = _code_touche(touche)
        return code is not None and (bool(self._touches[code]) or code in self._tenues)

    def joueur(self, numero): return Joueur(self, numero)

    def manette(self, numero):
        if numero == "toutes":
            return Manette(self._appareils)
        return Manette(self._appareils[numero - 1:numero])

    @property
    def tempo(self):
        """La vitesse de la musique, en temps par minute."""
        return self._tempo

    @tempo.setter
    def tempo(self, v): self._tempo = min(max(nombre(v), 20), 500)

    @property
    def souris_x(self): return self._souris_pour_le_script()[0]

    @property
    def souris_y(self): return self._souris_pour_le_script()[1]

    def _souris_monde(self):
        return self._souris[0] + self._camera.x, self._souris[1] + self._camera.y

    def _souris_pour_le_script(self):
        """Dans le monde; pour un sprite fixé, à l'écran, comme sa position."""
        fixe = self._fil_actif and self._fil_actif.sprite._fixe and not isinstance(self._fil_actif.sprite, Scene)
        return self._souris if fixe else self._souris_monde()

    @property
    def souris_enfoncee(self): return self._clic or "clic" in self._tenues

    @property
    def chrono(self): return max(0, self._maintenant - self._debut_chrono)

    def remettre_chrono(self):
        self._debut_chrono = self._maintenant
        self._depasses.clear()

    def sprite(self, nom):
        """L'original de ce sprite, ou None."""
        return next((s for s in self._par_nom.get(nom, ()) if not s.est_clone), None)

    def creer_clone(self, nom):
        s = self.sprite(nom)
        if s and not isinstance(s, Scene):
            s.creer_clone()

    @property
    def fond(self): return self.sprites[0].costume

    @fond.setter
    def fond(self, v): self._changer_fond(v)

    @property
    def nom_fond(self): return self.sprites[0].nom_costume

    def changer_fond_et_attendre(self, v):
        """À appeler avec `yield from`."""
        yield from self._attendre_fils(self._changer_fond(v))

    def _changer_fond(self, v):
        scene = self.sprites[0]
        if v == "random backdrop":
            n = len(scene.costumes)
            v = (scene.costume + math.floor(random.random() * (n - 1))) % n + 1 if n > 1 else 1
        scene.costume = v
        self._decor = None
        return self._demarrer("fond", scene.nom_costume.lower())

    def conserver(self, *noms):
        """Ces variables du jeu gardent leur valeur d'une partie à l'autre."""
        self._conservees += noms

    def _charger_sauvegarde(self, dossier):
        self._fichier_sauve = os.path.join(dossier, "sauvegarde.json")
        try:
            with open(self._fichier_sauve, encoding="utf-8") as f:
                for nom, v in json.load(f).items():
                    if nom in self._conservees:
                        setattr(self, nom, v)
        except (OSError, ValueError):
            pass  # première partie, ou fichier abîmé : on garde les valeurs du jeu
        self._sauve = {n: getattr(self, n) for n in self._conservees}

    def _sauvegarder(self):
        valeurs = {n: getattr(self, n) for n in self._conservees}
        if self._fichier_sauve and valeurs != self._sauve:
            self._sauve = valeurs
            try:
                with open(self._fichier_sauve, "w", encoding="utf-8") as f:
                    json.dump(valeurs, f, ensure_ascii=False)
            except OSError:
                pass

    def montrer_variable(self, nom, visible=True):
        for a in self.afficheurs:
            if a.nom == nom:
                a.visible = visible

    def cacher_variable(self, nom): self.montrer_variable(nom, False)

    def arreter_sons(self):
        if pygame.mixer.get_init():
            pygame.mixer.stop()

    def trop_long(self):
        """Dans un bloc « sans rafraîchir l'écran » : vrai après une demi-seconde,
        pour laisser le jeu respirer si la boucle ne finit pas."""
        return self.horloge() - self._debut_fil > 0.5

    def drapeau(self):
        """Recommence, comme le drapeau vert : les variables gardent leur valeur."""
        self._tout_arreter()
        self._arrete = False
        self.remettre_chrono()
        for s in self.sprites:
            s.vx, s.vy, s._animation = 0, 0, None
        self._camera._recommencer()
        self._piano._recommencer()
        self._vue3d.arreter()
        self._scene3d._recommencer()
        self._tuiles.enlever()
        self._demarrer("drapeau", None)

    def tout_arreter(self):
        self._tout_arreter()
        raise _ArretScript

    def _tout_arreter(self):
        self._arrete = True
        for s in [s for s in self.sprites if s.est_clone]:
            s._disparaitre()
        for s in self.sprites:
            s.annuler_effets()
            s._bulle = None
        self._questions = []
        self.arreter_sons()
        # Comme Scratch : les scripts qui restaient à avancer dans cette image
        # font encore un tour, le temps par exemple d'afficher « perdu ».
        if self._fil_actif:
            self._fil_actif.fini = True
        self._fils = []

    def _ou(self, but, a_l_ecran=False):
        """Position d'un sprite, de la souris ou d'un point au hasard."""
        if but == SOURIS:
            return self._souris if a_l_ecran else self._souris_monde()
        if but == AU_HASARD:
            return (arrondir(self.largeur * (random.random() - 0.5)),
                    arrondir(self.hauteur * (random.random() - 0.5)))
        s = self.sprite(texte(but))
        return (s._x, s._y) if s else None

    def _deplacer_plan(self, sprite, n):
        if isinstance(sprite, Scene):
            return
        i = self.sprites.index(sprite)
        del self.sprites[i]
        self.sprites.insert(int(min(max(i + n, 1), len(self.sprites))), sprite)
        sprite._change()

    # --- stylo et couleurs
    def effacer_tout(self):
        """Efface les traits de stylo et les tampons."""
        self._encre = self._decor = None
        self.a_redessiner = True

    def _fond_complet(self):
        """Fond et stylo fusionnés en une image opaque : beaucoup moins
        d'ouvrage pour le Pi que deux images plein écran."""
        if self._decor is None:
            self._decor = pygame.Surface((self.largeur, self.hauteur)).convert()
            self._decor.fill((255, 255, 255))
            scene = self.sprites[0]
            self._decor.blit(scene._pret()[0], scene._rect())
            if self._encre:
                self._decor.blit(self._encre, (0, 0))
        return self._decor

    def _sur_le_fond(self, dessiner):
        decor = self._fond_complet()
        if self._encre is None:
            self._encre = pygame.Surface((self.largeur, self.hauteur), pygame.SRCALPHA)
        dessiner(self._encre)
        dessiner(decor)
        self.a_redessiner = True

    def _tracer(self, a, b, stylo, a_l_ecran=False):
        c, d = stylo.couleur(), stylo.taille
        if not c[3]:
            return
        if not a_l_ecran:
            a, b = [(x - self._camera.x, y - self._camera.y) for x, y in (a, b)]
        # Un trait de 1 ou 3 pixels tombe pile sur les pixels.
        o = 0.5 if d in (1, 3) else 0
        (x1, y1), (x2, y2) = [(self.largeur / 2 + x + o, self.hauteur / 2 - y - o) for x, y in (a, b)]
        r = d / 2
        g, h = math.floor(min(x1, x2) - r) - 1, math.floor(min(y1, y2) - r) - 1
        boite = pygame.Rect(g, h, math.ceil(max(x1, x2) + r) + 2 - g, math.ceil(max(y1, y2) + r) + 2 - h)
        vue = boite.clip((0, 0, self.largeur, self.hauteur))
        if not vue.w or not vue.h:
            return
        trait = pygame.Surface(vue.size, pygame.SRCALPHA)
        x1, y1, x2, y2 = x1 - vue.x, y1 - vue.y, x2 - vue.x, y2 - vue.y
        if d < 2:
            pygame.draw.line(trait, c, (math.floor(x1), math.floor(y1)), (math.floor(x2), math.floor(y2)))
        else:
            for x, y in ((x1, y1), (x2, y2)):
                pygame.draw.circle(trait, c, (round(x), round(y)), max(1, round(r)))
            n = math.hypot(x2 - x1, y2 - y1)
            if n:
                u, v = (y1 - y2) / n * r, (x2 - x1) / n * r
                pygame.draw.polygon(trait, c, [(x1 + u, y1 + v), (x2 + u, y2 + v), (x2 - u, y2 - v), (x1 - u, y1 - v)])
        self._sur_le_fond(lambda s: s.blit(trait, vue))

    def _peindre(self, zone, sauf):
        """Les couleurs de cette zone, sans le sprite `sauf`. (0, 0) est le
        centre de la scène."""
        s = pygame.Surface(zone.size).convert()
        s.fill((255, 255, 255))
        for sprite in self.sprites:
            if sprite is not sauf and sprite._visible:
                image, x, y = sprite._couleurs()
                if zone.colliderect((x, y), image.get_size()):
                    s.blit(image, (x - zone.x, y - zone.y))
            if sprite is self.sprites[0]:
                if self._encre:
                    s.blit(self._encre, (self._camera.x - self.largeur // 2 - zone.x, -self._camera.y - self.hauteur // 2 - zone.y))
                self._tuiles._coller(s, zone.x, zone.y)
        return s

    # --- sons
    def _son(self, sprite, nom):
        """Le son demandé, à la hauteur demandée."""
        son = self.sons.get((sprite.nom, nom))
        hauteur = round(sprite._effets_son["hauteur"])
        if son is None or not hauteur:
            return son
        cle = (sprite.nom, nom, hauteur)
        if cle not in self.sons:
            octets = pygame.mixer.get_init()[2] * 2
            source = memoryview(son.get_raw()).cast("I" if octets == 4 else "H")
            vitesse = 2 ** (hauteur / 120)
            morceau = array.array(source.format, [source[int(i * vitesse)] for i in range(int(len(source) / vitesse))])
            self.sons[cle] = pygame.mixer.Sound(buffer=morceau.tobytes())
        return self.sons[cle]

    # --- scripts
    def _demarrer(self, genre, valeur, seulement=None, relancer=True):
        """Démarre les scripts de ce déclencheur et renvoie leurs fils."""
        fils = []
        # Scratch part du sprite de devant vers la scène.
        for sprite in [seulement] if seulement else self.sprites[::-1]:
            for methode in sprite._scripts:
                if methode.declencheur != (genre, valeur):
                    continue
                nouveau = _Fil(sprite, methode)
                for i, fil in enumerate(self._fils):
                    if fil.sprite is sprite and fil.methode is methode and not fil.fini:
                        if not relancer:
                            break
                        if fil.etapes is not None and not fil.etapes.gi_running:
                            fil.etapes.close()
                        fil.fini = True
                        self._fils[i] = nouveau  # le script recommence à sa place
                        fils.append(nouveau)
                        break
                else:
                    self._fils.append(nouveau)
                    fils.append(nouveau)
        return fils

    def _verifier_chrono(self):
        for seuil in self._seuils:
            if self.chrono <= seuil:
                self._depasses.discard(seuil)
            elif seuil not in self._depasses:
                self._depasses.add(seuil)
                self._demarrer("chrono", seuil, relancer=False)

    def _avancer_scripts(self):
        """Une image de jeu, avec la même règle que Scratch : les scripts
        tournent en boucle jusqu'à ce que quelque chose change à l'écran, ou
        jusqu'à 75 % du temps de l'image."""
        if self._seuils:
            self._verifier_chrono()  # Scratch le fait avant de lire l'heure
        self._maintenant = self.horloge()
        limite = self._maintenant + 0.75 / self.images_par_seconde
        self.a_redessiner = False
        for fil in self._fils:
            if fil.reveil == math.inf:
                fil.reveil = None
        actifs = True
        while actifs and not self.a_redessiner and self.horloge() < limite:
            actifs = False
            i, fils = 0, self._fils
            while i < len(fils):
                fil = fils[i]
                if not fil.fini and fil.avancer(self):
                    actifs = True
                i += 1
            self._fils = [f for f in self._fils if not f.fini]
            if self._scene3d._pont:
                break  # le monde bouge à chaque image : un tour suffit
        self._camera._avancer()

    # --- boucle
    def preparer(self, classes, dossier):
        pygame.mixer.pre_init(44100, -16, 2, 512)
        pygame.init()
        self.ecran = pygame.display.set_mode(
            (self.largeur, self.hauteur), pygame.SCALED | pygame.RESIZABLE)
        pygame.display.set_caption(self.titre)
        pygame.mouse.set_visible(self.souris)
        pygame.key.set_repeat(500, 33)
        if pygame.mixer.get_init():
            pygame.mixer.set_num_channels(32)
        for classe in classes:
            for costume in classe.costumes:
                costume.charger(dossier)
            if pygame.mixer.get_init():
                for nom, fichier in classe.sons.items():
                    self.sons[classe.nom, nom] = pygame.mixer.Sound(os.path.join(dossier, fichier))
            classe._scripts = [m for m in vars(classe).values() if hasattr(m, "declencheur")]
            sprite = classe(self)
            self.sprites.append(sprite)
            self._par_nom[classe.nom] = [sprite]
        if any(m.declencheur[0] == "piano" for c in classes for m in c._scripts):
            self._piano._ouvrir()
        self._seuils = {m.declencheur[1] for c in classes for m in c._scripts if m.declencheur[0] == "chrono"}
        self._touches = pygame.key.get_pressed()
        self._trouver_manettes()
        self._debut_chrono = self._maintenant = self.horloge()
        self._demarrer("drapeau", None)

    def _trouver_manettes(self):
        # Un navigateur peut refuser l'accès aux manettes : on joue alors au clavier.
        n = pygame.joystick.get_count() if pygame.joystick.get_init() else 0
        self._appareils = [pygame.joystick.Joystick(i) for i in range(n)]
        for a in self._appareils:
            a.init()
        self._boutons = [_boutons(a) for a in self._appareils]
        self._quitter = [(a, b.get("Select", 8), b.get("Start", 9)) for a, b in zip(self._appareils, self._boutons)]

    def _evenements(self):
        """Renvoie False quand il faut quitter."""
        for e in pygame.event.get():
            if e.type == pygame.QUIT or e.type == pygame.KEYDOWN and e.key == pygame.K_ESCAPE:
                return False
            if e.type == pygame.KEYDOWN and e.key == pygame.K_F5 or self._arrete and (
                    e.type == pygame.KEYDOWN and e.key == pygame.K_RETURN or
                    e.type == pygame.JOYBUTTONDOWN and self._est_start(e)):
                self.drapeau()
            elif e.type in (pygame.JOYDEVICEADDED, pygame.JOYDEVICEREMOVED):
                self._trouver_manettes()
            elif self._questions and e.type in (pygame.KEYDOWN, pygame.TEXTINPUT, pygame.JOYBUTTONDOWN):
                self._repondre(e)
            elif e.type == pygame.KEYDOWN:
                self._appuyer(e.key)
            elif e.type in (pygame.MOUSEMOTION, pygame.MOUSEBUTTONDOWN, pygame.MOUSEBUTTONUP):
                self._bouger_souris(e)
        self._piano._avancer()
        self._musique.avancer()
        self._touches = pygame.key.get_pressed()
        self._manettes_au_clavier()
        for a, select, start in self._quitter:
            if max(select, start) < a.get_numbuttons() and a.get_button(select) and a.get_button(start):
                return False
        return True

    def _manettes_au_clavier(self):
        """Les manettes appuient sur les touches choisies dans touches_manettes.
        Quand un seul joueur est prévu, toutes les manettes jouent pour lui."""
        if not self.touches_manettes:
            return
        voulues, maintenant = [], self.horloge()
        for i in range(len(self._appareils)):
            joueur = self.joueur(i + 1)
            touches = self.touches_manettes.get(i + 1 if len(self.touches_manettes) > 1 else min(self.touches_manettes), {})
            for bouton, noms in touches.items():
                if joueur.manette_appuie(bouton):
                    voulues += [noms] if isinstance(noms, str) else noms
        codes = ["clic" if nom == "clic" else _code_touche(nom) for nom in voulues]
        self._tenues = {c: self._tenues.get(c) for c in codes if c is not None}
        for code, depuis in list(self._tenues.items()):
            if depuis is None:
                self._tenues[code], self._derniere = maintenant + 0.5, code
            elif code != self._derniere or maintenant < depuis:
                continue
            else:  # une touche tenue se répète, comme au clavier
                self._tenues[code] = maintenant + 0.033
            if code != "clic" and not self._questions:
                self._appuyer(code)

    def _est_start(self, e):
        return any(e.button == start and e.instance_id == a.get_instance_id() for a, _, start in self._quitter)

    def _appuyer(self, code):
        for touche in sorted({m.declencheur[1] for s in self.sprites for m in s._scripts
                              if m.declencheur[0] == "touche" and m.declencheur[1] != "toutes"}):
            if _code_touche(touche) == code:
                self._demarrer("touche", touche, relancer=False)
        self._demarrer("touche", "toutes", relancer=False)

    def _repondre(self, e):
        """Le clavier, ou un bouton de manette pour accepter la réponse."""
        q = self._questions[0]
        self.a_redessiner = True
        if e.type == pygame.TEXTINPUT:
            q.reponse += e.text
        elif e.type == pygame.JOYBUTTONDOWN or e.key in (pygame.K_RETURN, pygame.K_KP_ENTER):
            self.reponse = q.reponse
            del self._questions[0]
        elif e.key == pygame.K_BACKSPACE:
            q.reponse = q.reponse[:-1]

    def _bouger_souris(self, e):
        self._souris = (arrondir(min(max(e.pos[0], 0), self.largeur) - self.largeur / 2),
                        arrondir(self.hauteur / 2 - min(max(e.pos[1], 0), self.hauteur)))
        if self._glisse:
            sprite, dx, dy, _ = self._glisse
            x, y = self._ou(SOURIS, sprite._fixe)
            sprite._x, sprite._y = x + dx, y + dy
            self._glisse[3] = self._glisse[3] or e.type == pygame.MOUSEMOTION
            sprite._change()
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
            self._clic = True
            cible = next((s for s in self.sprites[:0:-1] if s._visible and s._effets.get("fantôme", 0) < 100
                          and s._touche_point(*self._souris_monde())), self.sprites[0])
            if cible.glissable:
                x, y = self._ou(SOURIS, cible._fixe)
                self._glisse = [cible, cible._x - x, cible._y - y, False]
            else:
                self._demarrer("clic", None, cible)
        elif e.type == pygame.MOUSEBUTTONUP and e.button == 1:
            self._clic = False
            glisse, self._glisse = self._glisse, None
            if glisse and not glisse[3]:
                self._demarrer("clic", None, glisse[0])

    def dessiner(self):
        if self._scene3d._pont:
            return self._scene3d._dessiner()
        scene = self.sprites[0]
        if scene._image is None:
            self._decor = None  # l'arrière-plan vient de changer
        self.ecran.blit(self._fond_complet(), (0, 0))
        visibles = [s for s in self.sprites[1:] if s._visible]
        if self._vue3d._sprite:
            self._vue3d._dessiner(self.ecran, visibles)
            visibles = [s for s in visibles if s._fixe]
        else:
            self._tuiles._coller(self.ecran, self._camera.x - self.largeur // 2, -self._camera.y - self.hauteur // 2)
        for sprite in visibles:
            self.ecran.blit(sprite._pret()[0], sprite._rect())
        self._dessiner_les_mots(visibles)

    def _dessiner_les_mots(self, visibles):
        """Les bulles, les variables et la question, par-dessus le reste."""
        for sprite in visibles:
            if sprite._bulle:
                sprite._bulle.dessiner(self, sprite)
        for a in self.afficheurs:
            if a.visible:
                a.dessiner(self.ecran)
        if self._questions:
            self._questions[0].dessiner(self)

    def lancer(self, classes, fichier):
        """Joue jusqu'à Échap, ou Select + Start sur une manette. F5 recommence;
        après un « stop tout », Entrée ou Start aussi."""
        montre = pygame.time.Clock()
        try:
            for _ in self.partie(classes, os.path.dirname(os.path.abspath(fichier))):
                montre.tick(self.images_par_seconde)
        except Exception:
            traceback.print_exc()
            sys.exit(1)

    def partie(self, classes, dossier):
        """La partie, une image à la fois. Une page web a sa propre horloge :
        elle demande l'image suivante quand elle est prête, sans `lancer`."""
        mesure, vignette = _Mesure(self) if "--mesure" in sys.argv else None, None
        try:
            if self._conservees:
                self._charger_sauvegarde(dossier)
            self.preparer(classes, dossier)
            images = 0
            while self._evenements():
                t0 = time.perf_counter()
                self._avancer_scripts()
                t1 = time.perf_counter()
                self.dessiner()
                t2 = time.perf_counter()
                pygame.display.flip()
                t3 = time.perf_counter()
                yield
                images += 1
                if self._conservees and images % 100 == 0:
                    self._sauvegarder()
                if mesure:
                    mesure.noter(t1 - t0, t2 - t1, t3 - t2, time.perf_counter() - t0)
                    if images in (2 * self.images_par_seconde, 10 * self.images_par_seconde):
                        vignette = self.ecran.copy()  # pour le menu « Mes jeux »
        finally:
            self._sauvegarder()
            if mesure:
                mesure.ecrire(os.path.join(dossier, "mesure.txt"))
            if vignette:
                try:
                    pygame.image.save(vignette, os.path.join(dossier, "vignette.png"))
                except (OSError, pygame.error):
                    pass
            fermer()


def fermer():
    _polices.clear()  # avant pygame.quit() : une police ne lui survit pas
    pygame.quit()


def _code_touche(nom):
    nom = nom if isinstance(nom, str) else texte(nom)
    code = TOUCHES.get(nom) or TOUCHES_ANGLAISES.get(nom)
    if code is None:
        try:
            code = pygame.key.key_code(nom[:1].lower() or "?")
        except ValueError:
            return None
    return code


class _Mesure:
    """Temps par image, écrit dans mesure.txt à la fin de la partie."""

    def __init__(self, jeu):
        self.jeu, self.images = jeu, []

    def noter(self, *temps):
        self.images.append(temps)

    def ecrire(self, chemin):
        budget = 1000 / self.jeu.images_par_seconde
        lignes = ["Python " + sys.version.split()[0],
                  "pygame %s, SDL %s" % (pygame.version.ver, ".".join(map(str, pygame.get_sdl_version()))),
                  "affichage %s, écran %s" % (pygame.display.get_driver(), pygame.display.get_desktop_sizes())
                  if hasattr(pygame.display, "get_desktop_sizes") and pygame.display.get_init() else ""]
        for a in self.jeu._appareils:
            lignes.append("manette « %s » : %d axes, %d boutons, %d croix" % (
                a.get_name(), a.get_numaxes(), a.get_numbuttons(), a.get_numhats()))
        images = self.images[30:]  # le démarrage ne compte pas
        if images:
            lignes.append("%d images, budget %.1f ms par image" % (len(images), budget))
            for nom, i in (("scripts", 0), ("dessin", 1), ("envoi à l'écran", 2), ("image complète", 3)):
                t = sorted(x[i] * 1000 for x in images)
                lignes.append("%-16s moyenne %6.2f ms   95 %% sous %6.2f ms   pire %6.2f ms" % (
                    nom, sum(t) / len(t), t[int(len(t) * 0.95)], t[-1]))
            lentes = sum(x[3] * 1000 > budget * 1.5 for x in images)
            lignes.append("images en retard : %d (%.1f %%)" % (lentes, 100 * lentes / len(images)))
        with open(chemin, "w", encoding="utf-8") as f:
            f.write("\n".join(l for l in lignes if l) + "\n")
