"""Rejoue un projet traduit avec le même scénario que jouer_turbowarp.mjs.

    python tests/comparer.py projet.sb3 scenario.json resultat.json [dossier d'images]

Affiche la première différence avec TurboWarp, s'il y en a une.
"""

import gzip
import importlib.util
import json
import math
import os
import random
import sys
import tempfile

os.environ["SDL_VIDEODRIVER"] = "dummy"
os.environ["SDL_AUDIODRIVER"] = "dummy"
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RACINE, "traducteur"))
import traduire
import marquis
import pygame


def ouvrir(fichier):
    """Charge un jeu traduit sans le lancer. Renvoie (jeu, classes)."""
    spec = importlib.util.spec_from_file_location("jeu_traduit", fichier)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    classes = [c for c in vars(m).values() if isinstance(c, type) and issubclass(c, marquis.Sprite)
               and c not in (marquis.Sprite, marquis.Scene)]
    return m.jeu, classes


def jouer(projet, scenario, photos=None):
    """La liste des états, une image à la fois, dans le format de TurboWarp."""
    ancien = random.random
    with tempfile.TemporaryDirectory() as dossier:
        p = traduire.Projet(projet)
        fichier = p.exporter(dossier)
        jeu, classes = ouvrir(fichier)
        temps, touches, graine = [1000.0, 0], set(), [12345]

        def horloge():
            temps[1] += 1
            temps[0] += 1e-7 if temps[1] < 200 else 0.005
            return temps[0]

        def hasard():
            graine[0] = graine[0] * 16807 % 2147483647
            return graine[0] / 2147483647

        jeu.horloge = horloge
        jeu.clavier = lambda t: bool(touches) if t == "toutes" else t in touches
        random.random = hasard
        try:
            jeu.preparer(classes, os.path.dirname(fichier))
            for c, s in zip(p.cibles, jeu.sprites):
                for x, costume in zip(c.json["costumes"], s.costumes):
                    k = x.get("bitmapResolution", 1) or 1  # sans les arrondis du code traduit
                    costume.centre = x["rotationCenterX"] / k, x["rotationCenterY"] / k
                    if x["dataFormat"] == "svg":
                        costume.taille = traduire.taille_svg(p.zip.read(x["md5ext"]))
                if not c.scene:
                    s._x, s._y, s._direction = c.json["x"], c.json["y"], c.json["direction"]
            duree = 1 / jeu.images_par_seconde + 0.00007
            etats = []
            for i in range(scenario["images"]):
                voulues = {t for a, b, t in scenario.get("touches", []) if a <= i < b}
                nouvelles, touches = voulues - touches, voulues
                for t in sorted(nouvelles):
                    jeu._appuyer(marquis._code_touche(t))
                for quand, x, y, bas in scenario.get("souris", []):
                    if quand == i:
                        genre = (pygame.MOUSEMOTION if bas == jeu.souris_enfoncee else
                                 pygame.MOUSEBUTTONDOWN if bas else pygame.MOUSEBUTTONUP)
                        jeu._bouger_souris(pygame.event.Event(
                            genre, pos=(x + jeu.largeur / 2, jeu.hauteur / 2 - y), button=1))
                debut = temps[0]
                temps[1] = 0
                jeu._avancer_scripts()
                temps[0] = debut + duree
                etats.append(etat(p, jeu))
                jeu.dessiner()
                if photos and i in scenario.get("photos", []):
                    pygame.image.save(jeu.ecran, os.path.join(photos, "pygame_%d.png" % i))
            return etats
        finally:
            random.random = ancien
            marquis.fermer()


def etat(p, jeu):
    sprites = {n: [[s.x, s.y, s.direction, s.taille, s._costume, int(s._visible)] for s in l]
               for n, l in jeu._par_nom.items()}
    valeurs = {}
    for c in p.cibles:
        objet = jeu if c.scene else jeu.sprite(c.nom)
        for genre in ("variables", "lists"):
            for i, v in c.json.get(genre, {}).items():
                x = getattr(objet, p.variables[c.classe, genre, i].split(".")[1])
                valeurs["%s/%s" % (c.nom, v[0])] = list(x) if isinstance(x, list) else x
    return [sprites, valeurs, [s.nom for s in jeu.sprites]]


def pareil(a, b):
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(pareil(a[k], b[k]) for k in a)
    if isinstance(a, list):
        return len(a) == len(b) and all(map(pareil, a, b))
    if a is None:  # l'infini et NaN n'existent pas en JSON
        return b in (0, math.inf, -math.inf)
    x, y = marquis._lire(a), marquis._lire(b)
    if x is None or y is None:
        return marquis.texte(a) == marquis.texte(b)
    return x == y or math.isclose(x, y, abs_tol=1e-3)


def differences(attendu, obtenu, combien=1):
    """Des phrases qui décrivent les premières images différentes."""
    phrases = []
    for i, (a, o) in enumerate(zip(attendu, obtenu)):
        ici = []
        for partie, (x, y) in enumerate(zip(a, o)):
            if partie == 2:
                if x != y:
                    ici.append("plans : %s au lieu de %s" % (y, x))
                continue
            ici += ["%s : %s au lieu de %s" % (k, y.get(k), x[k]) for k in x if not pareil(x[k], y.get(k))]
        if ici:
            phrases.append("image %d\n  " % i + "\n  ".join(ici))
            if len(phrases) == combien:
                break
    return phrases


if __name__ == "__main__":
    with open(sys.argv[2], encoding="utf-8") as f:
        sc = json.load(f)
    with (gzip.open if sys.argv[3].endswith(".gz") else open)(sys.argv[3], "rt", encoding="utf-8") as f:
        ref = json.load(f)["images"]
    d = differences(ref, jouer(sys.argv[1], sc, sys.argv[4] if len(sys.argv) > 4 else None))
    print("\n".join(d) or "%d images identiques" % len(ref))
