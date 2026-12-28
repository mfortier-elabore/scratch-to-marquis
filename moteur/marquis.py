"""Marquis : le petit moteur qui fait rouler en pygame un jeu fait en blocs.

Un script Scratch devient une méthode. Chaque `yield` veut dire « on affiche
une image, puis on continue ». Les coordonnées sont celles de Scratch :
(0, 0) au centre de l'écran, y vers le haut.

Compatible avec Python 3.7 et pygame 2.0 ou plus récent. Aucune autre librairie.
"""

import math
import os
import random
import sys
import time
import traceback

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame

__all__ = ["Jeu", "Sprite", "Scene", "Costume", "quand_drapeau", "quand_recoit",
           "attendre", "nombre", "texte", "plus_grand", "plus_petit", "egal",
           "diviser", "modulo", "arrondir", "hasard", "math"]

TOUCHES = {
    "espace": pygame.K_SPACE, "haut": pygame.K_UP, "bas": pygame.K_DOWN,
    "gauche": pygame.K_LEFT, "droite": pygame.K_RIGHT, "entrée": pygame.K_RETURN,
}


# ---------------------------------------------------------------- valeurs Scratch
def nombre(v):
    """Lit une valeur comme Scratch : ce qui n'est pas un nombre vaut 0."""
    if isinstance(v, (int, float)):
        return 0 if v != v else v
    try:
        n = float(v)
    except (TypeError, ValueError):
        return 0
    if n != n:
        return 0
    return int(n) if abs(n) < 1e15 and n == int(n) else n


def texte(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float):
        if v != v:
            return "NaN"
        if v in (math.inf, -math.inf):
            return "Infinity" if v > 0 else "-Infinity"
        if v == int(v) and abs(v) < 1e21:
            return str(int(v))
    return str(v)


def _comparer(a, b):
    """Négatif, zéro ou positif. En nombres si possible, sinon en texte."""
    try:
        if texte(a).strip() and texte(b).strip():
            x, y = float(a), float(b)
            if x == x and y == y:
                return (x > y) - (x < y)
    except (TypeError, ValueError):
        pass
    x, y = texte(a).lower(), texte(b).lower()
    return (x > y) - (x < y)


def plus_grand(a, b): return _comparer(a, b) > 0
def plus_petit(a, b): return _comparer(a, b) < 0
def egal(a, b): return _comparer(a, b) == 0


def diviser(a, b):
    if b == 0:
        return 0 if a == 0 else math.copysign(math.inf, a)
    return a / b


def modulo(a, b):
    return a % b if b else 0


def arrondir(n):
    return math.floor(n + 0.5)


def hasard(a, b):
    a, b = min(a, b), max(a, b)
    if a == int(a) and b == int(b):
        return random.randint(int(a), int(b))
    return random.uniform(a, b)


# ----------------------------------------------------------------------- scripts
def quand_drapeau(methode):
    """Le script démarre avec le jeu."""
    methode.declencheur = ("drapeau", None)
    return methode


def quand_recoit(message):
    """Le script démarre quand ce message est envoyé."""
    def decorer(methode):
        methode.declencheur = ("message", message.lower())
        return methode
    return decorer


class attendre:
    """`yield attendre(1)` : le script dort une seconde."""

    def __init__(self, secondes):
        self.secondes = max(0, secondes)


class _Fil:
    """Un script en train de rouler."""

    def __init__(self, sprite, methode):
        self.sprite, self.methode = sprite, methode
        self.reveil = None
        self.fini = False
        # Un script sans `yield` est une méthode ordinaire, lancée à son tour.
        self.etapes = None

    def avancer(self, maintenant):
        """Roule jusqu'au prochain `yield`. Renvoie True si le script est actif."""
        if self.reveil is not None:
            if maintenant < self.reveil:
                return False
            self.reveil = None
        if self.etapes is None:
            self.etapes = self.methode(self.sprite)
            if self.etapes is None:
                self.fini = True
                return True
        try:
            pause = next(self.etapes)
        except StopIteration:
            self.fini = True
            return True
        if isinstance(pause, attendre):
            self.reveil = maintenant + pause.secondes
            return False
        return True


# ----------------------------------------------------------------------- sprites
class Costume:
    def __init__(self, nom, fichier, centre):
        self.nom, self.fichier, self.centre = nom, fichier, centre
        self._pretes = {}

    def charger(self, dossier, opaque=False):
        image = pygame.image.load(os.path.join(dossier, self.fichier))
        # Un fond opaque se copie beaucoup plus vite qu'une image transparente.
        self.image = image.convert() if opaque else image.convert_alpha()

    def pret(self, taille, direction):
        """(image, centre, forme de collision), calculés une fois puis gardés."""
        cle = (round(taille, 1), round(direction) % 360)
        if cle not in self._pretes:
            image, (cx, cy) = self.image, self.centre
            largeur, hauteur = image.get_size()
            if cle[0] != 100:
                k = cle[0] / 100
                image = pygame.transform.scale(
                    image, (max(1, round(largeur * k)), max(1, round(hauteur * k))))
                largeur, hauteur, cx, cy = largeur * k, hauteur * k, cx * k, cy * k
            if cle[1] != 90:
                angle = 90 - cle[1]
                decalage = pygame.math.Vector2(largeur / 2 - cx, hauteur / 2 - cy).rotate(-angle)
                image = pygame.transform.rotate(image, angle)
                cx = image.get_width() / 2 - decalage.x
                cy = image.get_height() / 2 - decalage.y
            self._pretes[cle] = (image, cx, cy, _forme(image, cx, cy))
        return self._pretes[cle]


def _forme(image, cx, cy):
    """Les pixels touchables d'une image, et la position du premier par rapport
    au centre du sprite. Scratch teste les coordonnées entières et étire un peu
    l'image pour le faire, donc une forme déborde d'un pixel d'un côté."""
    def colonnes(taille, centre):
        debut = math.ceil(-centre)
        sources, i = [], debut
        while True:
            source = math.floor((i + centre) / taille * (2 * taille - 1)) // 2
            if source >= taille:
                return debut, sources
            sources.append(source)
            i += 1

    largeur, hauteur = image.get_size()
    x0, xs = colonnes(largeur, cx)
    y0, ys = colonnes(hauteur, cy)
    brute = image.convert_alpha()
    brute.set_alpha(None)  # copier la transparence telle quelle, sans mélanger
    large = pygame.Surface((len(xs), hauteur), pygame.SRCALPHA)
    for i, source in enumerate(xs):
        large.blit(brute, (i, 0), (source, 0, 1, hauteur))
    large.set_alpha(None)
    finale = pygame.Surface((len(xs), len(ys)), pygame.SRCALPHA)
    for i, source in enumerate(ys):
        finale.blit(large, (0, i), (0, source, len(xs), 1))
    return pygame.mask.from_surface(finale, 0), x0, y0


class Sprite:
    costumes = []
    sons = {}
    depart = {}

    def __init__(self, jeu):
        self.jeu = jeu
        self._x, self._y = self.depart.get("x", 0), self.depart.get("y", 0)
        self._visible = self.depart.get("visible", True)
        self._taille = self.depart.get("taille", 100)
        self._direction = self.depart.get("direction", 90)
        self._costume = self.depart.get("costume", 1) - 1

    # --- mouvement
    @property
    def x(self): return self._x

    @x.setter
    def x(self, v): self.aller_a(v, self._y)

    @property
    def y(self): return self._y

    @y.setter
    def y(self, v): self.aller_a(self._x, v)

    def aller_a(self, x, y):
        if self.jeu.cloture:
            x, y = self._cloturer(x, y)
        self._x, self._y = x, y
        self._bouge()

    def _cloturer(self, x, y):
        """Comme Scratch, garde un bout du sprite à l'écran."""
        r = self._rect(x, y)
        marge = min(15, min(r.w, r.h) // 2)
        large, haut = self.jeu.largeur, self.jeu.hauteur
        x += max(0, marge - r.right) - max(0, r.left - (large - marge))
        y -= max(0, marge - r.bottom) - max(0, r.top - (haut - marge))
        return x, y

    def _bouge(self):
        if self._visible:
            self.jeu.a_redessiner = True

    # --- apparence
    def montrer(self):
        self._visible = self.jeu.a_redessiner = True

    def cacher(self):
        self._visible = False
        self.jeu.a_redessiner = True

    @property
    def costume(self): return self._costume + 1

    @costume.setter
    def costume(self, v):
        """Un nombre choisit par position (1 = premier), un texte choisit par nom."""
        if not isinstance(v, (int, float)):
            noms = [c.nom for c in self.costumes]
            if v in noms:
                self._costume = noms.index(v)
                return self._bouge()
            try:
                v = float(v)
            except ValueError:
                return None
        if math.isfinite(v):
            self._costume = (arrondir(v) - 1) % len(self.costumes)
        self._bouge()

    def _pret(self):
        return self.costumes[self._costume].pret(self._taille, self._direction)

    def _rect(self, x=None, y=None):
        image, cx, cy, _ = self._pret()
        x = self._x if x is None else x
        y = self._y if y is None else y
        return image.get_rect(topleft=(
            math.floor(self.jeu.largeur / 2 + arrondir(x) - cx + 0.5),
            math.floor(self.jeu.hauteur / 2 - arrondir(y) - cy + 0.5)))

    def _zone(self):
        """(forme, x, y) pour les collisions, y vers le bas."""
        masque, x0, y0 = self._pret()[3]
        return masque, arrondir(self._x) + x0, y0 - arrondir(self._y)

    # --- capteurs
    def touche(self, nom):
        """Est-ce que je touche ce sprite ? Rectangles d'abord, pixels ensuite."""
        if not self._visible:
            return False
        masque, x, y = self._zone()
        large, haut = masque.get_size()
        for autre in self.jeu.sprites:
            if autre is self or autre.nom != nom or not autre._visible:
                continue
            m, ax, ay = autre._zone()
            dx, dy = ax - x, ay - y
            w, h = m.get_size()
            if -w < dx < large and -h < dy < haut and masque.overlap(m, (dx, dy)):
                return True
        return False

    # --- sons
    def jouer_son(self, nom):
        son = self.jeu.sons.get((self.nom, nom))
        if son:
            son.play()


class Scene(Sprite):
    """L'arrière-plan. Ses costumes sont les fonds."""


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


def _boutons_quitter(appareil):
    """Select et Start, tels que configurés dans EmulationStation."""
    import xml.etree.ElementTree as ET
    chemin = "/opt/retropie/configs/all/emulationstation/es_input.cfg"
    try:
        for c in ET.parse(chemin).getroot().iter("inputConfig"):
            if c.get("deviceName", "").split() == appareil.get_name().split():
                b = {i.get("name"): int(i.get("id")) for i in c if i.get("type") == "button"}
                return b["select"], b["start"]
    except (OSError, ET.ParseError, KeyError, ValueError):
        pass
    return 8, 9


# --------------------------------------------------------------------------- jeu
class Jeu:
    """Le jeu : ses variables globales, ses sprites et sa boucle."""

    def __init__(self, titre="Jeu", largeur=480, hauteur=360, images_par_seconde=30, cloture=True):
        self.titre, self.largeur, self.hauteur = titre, largeur, hauteur
        self.images_par_seconde, self.cloture = images_par_seconde, cloture
        self.horloge = time.perf_counter
        self.a_redessiner = True
        self.sprites, self.sons, self._fils = [], {}, []
        self._appareils = []

    # --- ce que les scripts utilisent
    def envoyer(self, message):
        self._demarrer("message", message.lower())

    def clavier(self, touche):
        code = TOUCHES.get(touche)
        if touche == "toutes":
            return any(self._touches)
        if code is None:
            code = pygame.key.key_code(touche)
        return bool(self._touches[code])

    def manette(self, numero):
        if numero == "toutes":
            return Manette(self._appareils)
        return Manette(self._appareils[numero - 1:numero])

    def tout_arreter(self):
        for fil in self._fils:
            fil.fini = True

    # --- scripts
    def _demarrer(self, genre, valeur):
        # Scratch part du sprite de devant vers la scène.
        for sprite in reversed(self.sprites):
            for methode in sprite._scripts:
                if methode.declencheur != (genre, valeur):
                    continue
                nouveau = _Fil(sprite, methode)
                for i, fil in enumerate(self._fils):
                    if fil.sprite is sprite and fil.methode is methode and not fil.fini:
                        if fil.etapes is not None and not fil.etapes.gi_running:
                            fil.etapes.close()
                        fil.fini = True
                        self._fils[i] = nouveau  # le script recommence à sa place
                        break
                else:
                    self._fils.append(nouveau)

    def _avancer_scripts(self):
        """Une image de jeu, avec la même règle que Scratch : les scripts
        tournent en boucle jusqu'à ce que quelque chose change à l'écran, ou
        jusqu'à 75 % du temps de l'image."""
        limite = self.horloge() + 0.75 / self.images_par_seconde
        self.a_redessiner = False
        actifs = True
        while actifs and not self.a_redessiner and self.horloge() < limite:
            actifs = False
            i = 0
            while i < len(self._fils):
                fil = self._fils[i]
                if not fil.fini and fil.avancer(self.horloge()):
                    actifs = True
                i += 1
            self._fils = [f for f in self._fils if not f.fini]

    # --- boucle
    def preparer(self, classes, dossier):
        pygame.mixer.pre_init(44100, -16, 2, 512)
        pygame.init()
        self.ecran = pygame.display.set_mode(
            (self.largeur, self.hauteur), pygame.SCALED | pygame.RESIZABLE)
        pygame.display.set_caption(self.titre)
        pygame.mouse.set_visible(False)
        for classe in classes:
            for costume in classe.costumes:
                costume.charger(dossier, opaque=issubclass(classe, Scene))
            if pygame.mixer.get_init():
                for nom, fichier in classe.sons.items():
                    self.sons[classe.nom, nom] = pygame.mixer.Sound(os.path.join(dossier, fichier))
            sprite = classe(self)
            sprite._scripts = [m for m in vars(classe).values() if hasattr(m, "declencheur")]
            self.sprites.append(sprite)
        self._touches = pygame.key.get_pressed()
        self._trouver_manettes()
        self._demarrer("drapeau", None)

    def _trouver_manettes(self):
        self._appareils = [pygame.joystick.Joystick(i) for i in range(pygame.joystick.get_count())]
        for a in self._appareils:
            a.init()
        self._quitter = [(a,) + _boutons_quitter(a) for a in self._appareils]

    def _evenements(self):
        """Renvoie False quand il faut quitter."""
        for e in pygame.event.get():
            if e.type == pygame.QUIT or e.type == pygame.KEYDOWN and e.key == pygame.K_ESCAPE:
                return False
            if e.type in (pygame.JOYDEVICEADDED, pygame.JOYDEVICEREMOVED):
                self._trouver_manettes()
        self._touches = pygame.key.get_pressed()
        for a, select, start in self._quitter:
            if max(select, start) < a.get_numbuttons() and a.get_button(select) and a.get_button(start):
                return False
        return True

    def dessiner(self):
        for sprite in self.sprites:
            if sprite._visible:
                self.ecran.blit(sprite._pret()[0], sprite._rect())

    def lancer(self, classes, fichier):
        """Joue jusqu'à Échap, ou Select + Start sur une manette."""
        dossier = os.path.dirname(os.path.abspath(fichier))
        mesure = _Mesure(self) if "--mesure" in sys.argv else None
        try:
            self.preparer(classes, dossier)
            montre = pygame.time.Clock()
            while self._evenements():
                t0 = time.perf_counter()
                self._avancer_scripts()
                t1 = time.perf_counter()
                self.dessiner()
                t2 = time.perf_counter()
                pygame.display.flip()
                t3 = time.perf_counter()
                montre.tick(self.images_par_seconde)
                if mesure:
                    mesure.noter(t1 - t0, t2 - t1, t3 - t2, time.perf_counter() - t0)
        except Exception:
            traceback.print_exc()
            sys.exit(1)
        finally:
            if mesure:
                mesure.ecrire(os.path.join(dossier, "mesure.txt"))
            pygame.quit()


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
