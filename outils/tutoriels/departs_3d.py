"""Fabrique les projets de départ des leçons de vraie 3D.

Leurs vignettes sont des photos des jeux terminés : elles ne se refont pas ici.

    python outils/tutoriels/departs_3d.py
"""

import json
import math
import os
import struct

from fabriquer_departs import *

FOND = fond(rect(0, 0, 480, 360, "#e9f0f7"), *[trait("M%d 0 V360" % x, "#d3deea", 1) for x in range(0, 481, 40)], *[trait("M0 %d H480" % y, "#d3deea", 1) for y in range(20, 361, 40)])


def icone(genre, c="#8a94a6"):
    """Le costume ne sert que dans l'éditeur : le jeu montre l'objet 3D."""
    return dessin(48, 48, {
        "cube": forme("M24 4 L43 14 L24 24 L5 14 Z", c, 'opacity="0.65"') + forme("M5 14 L24 24 V45 L5 34 Z", c) + forme("M43 14 L24 24 V45 L43 34 Z", c, 'opacity="0.82"'),
        "boule": rond(24, 24, 20, c) + rond(17, 16, 5, "#ffffff", plus='opacity="0.6"'),
        "plan": forme("M24 14 L46 25 L24 36 L2 25 Z", c),
        "caméra": rect(5, 15, 26, 20, c, 4) + forme("M31 22 L43 15 V35 L31 28 Z", c),
        "soleil": rond(24, 24, 10, c) + "".join(trait("M%g %g L%g %g" % (24 + 14 * math.cos(a), 24 + 14 * math.sin(a), 24 + 20 * math.cos(a), 24 + 20 * math.sin(a)), c) for a in [i * math.pi / 4 for i in range(8)]),
        "pivot": trait("M24 24 H44", "#e5484d") + trait("M24 24 V4", "#46a758") + trait("M24 24 L10 38", "#3e63dd") + rond(24, 24, 4, "#4a4a55"),
        "capsule": rect(14, 4, 20, 40, c, 10),
        "pièce": rond(24, 24, 18, c) + rond(24, 24, 12, "#ffffff", plus='opacity="0.35"'),
        "robot": rect(12, 6, 24, 16, c, 4) + rond(19, 14, 2.5, "#ffffff") + rond(29, 14, 2.5, "#ffffff") + rect(14, 24, 20, 12, c, 3) + rect(15, 37, 6, 8, c) + rect(27, 37, 6, 8, c),
    }[genre])


def depart(nom, sprites, variables=(), sons=None, caches=(), modeles=None):
    """sprites : (nom, dessin, couleur, scripts fournis)."""
    p = Depart(nom, FOND, variables)
    for i, (n, genre, c, *scripts) in enumerate(sprites):
        s = p.sprite(n, [(n.lower(), icone(genre, c))], (sons or {}).get(n, ()), x=-180 + i % 7 * 60, y=100 - i // 7 * 60, visible=n not in caches)
        for k, script in enumerate(scripts):
            s.script(40, 40 + 400 * k, *script)
    p.enregistrer(os.path.join(SORTIE, "departs", nom + ".sb3"), 480, 360, cadence=60, extensions=("marquis",), options=None, modeles=modeles, moniteurs=[{
        "id": "var-" + v, "mode": "default", "opcode": "data_variable", "params": {"VARIABLE": v}, "spriteName": None, "value": 0,
        "width": 0, "height": 0, "x": 6, "y": 6, "visible": True, "sliderMin": 0, "sliderMax": 100, "isDiscrete": True} for v in variables if v == "points"])


# ------------------------------------------------------------ un modèle .glb
def robot_glb():
    """Un petit robot en boîtes, avec deux animations : « repos » et « marche »."""
    octets, vues, acces = bytearray(), [], []

    def ranger(valeurs, genre, composant=5126):
        while len(octets) % 4:
            octets.append(0)
        debut, n = len(octets), {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[genre]
        octets.extend(struct.pack("<%d%s" % (len(valeurs), "f" if composant == 5126 else "H"), *valeurs))
        vues.append({"buffer": 0, "byteOffset": debut, "byteLength": len(octets) - debut})
        rangs = [valeurs[i::n] for i in range(n)]
        acces.append({"bufferView": len(vues) - 1, "componentType": composant, "count": len(valeurs) // n, "type": genre,
                      "min": [min(r) for r in rangs], "max": [max(r) for r in rangs]})
        return len(acces) - 1

    points, normales, coins = [], [], []
    for axe in range(3):
        for sens in (-1, 1):
            base = len(points) // 3
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p, nn = [0, 0, 0], [0, 0, 0]
                p[axe], p[(axe + 1) % 3], p[(axe + 2) % 3], nn[axe] = sens / 2, a / 2, b / 2, sens
                points += p
                normales += nn
            coins += [base + i for i in ((0, 1, 2, 0, 2, 3) if sens > 0 else (0, 2, 1, 0, 3, 2))]
    attributs = {"POSITION": ranger(points, "VEC3"), "NORMAL": ranger(normales, "VEC3")}
    indices = ranger(coins, "SCALAR", 5123)
    couleurs = [(0.12, 0.42, 0.75), (0.9, 0.93, 0.96), (0.05, 0.06, 0.09), (1.0, 0.45, 0.08)]
    matieres = [{"pbrMetallicRoughness": {"baseColorFactor": [*c, 1], "metallicFactor": 0, "roughnessFactor": 0.5}} for c in couleurs]
    mailles = [{"primitives": [{"attributes": attributs, "indices": indices, "material": i}]} for i in range(4)]
    noeuds = [{"name": "robot", "children": []}]

    def noeud(nom, parent=0, place=(0, 0, 0), **plus):
        noeuds.append(dict(name=nom, translation=list(place), **plus))
        noeuds[parent].setdefault("children", []).append(len(noeuds) - 1)
        return len(noeuds) - 1

    # Dans un .glb, l'avant est du côté des z positifs. Les pieds sont à y = 0.
    tronc = noeud("tronc", 0, (0, 0.75, 0))
    noeud("ventre", tronc, (0, 0.05, 0), scale=[0.6, 0.55, 0.4], mesh=0)
    tete = noeud("tete", tronc, (0, 0.6, 0))
    noeud("crane", tete, scale=[0.65, 0.45, 0.5], mesh=1)
    for x in (-0.15, 0.15):
        noeud("oeil", tete, (x, 0.03, 0.25), scale=[0.12, 0.14, 0.04], mesh=2)
    membres = {}
    for cote, x in (("gauche", -1), ("droite", 1)):
        membres["bras " + cote] = b = noeud("bras " + cote, tronc, (0.39 * x, 0.25, 0))
        noeud("avant-bras", b, (0, -0.22, 0), scale=[0.16, 0.5, 0.18], mesh=3)
        membres["jambe " + cote] = j = noeud("jambe " + cote, 0, (0.17 * x, 0.5, 0))
        noeud("pied", j, (0, -0.25, 0), scale=[0.2, 0.5, 0.24], mesh=3)

    def animation(nom, duree, pistes):
        temps = ranger([duree * i / 8 for i in range(9)], "SCALAR")
        echantillons, canaux = [], []
        for cible, chemin, f in pistes:
            valeurs = [v for i in range(9) for v in f(math.sin(2 * math.pi * i / 8))]
            echantillons.append({"input": temps, "output": ranger(valeurs, "VEC4" if chemin == "rotation" else "VEC3")})
            canaux.append({"sampler": len(echantillons) - 1, "target": {"node": cible, "path": chemin}})
        return {"name": nom, "samplers": echantillons, "channels": canaux}

    def balance(degres):
        return lambda s: (math.sin(math.radians(degres * s) / 2), 0, 0, math.cos(math.radians(degres * s) / 2))

    sens = {"bras gauche": 1, "bras droite": -1, "jambe gauche": -1, "jambe droite": 1}
    animations = [
        animation("repos", 2, [(n, "rotation", balance(4 * sens[m])) for m, n in membres.items()] + [(tronc, "translation", lambda s: (0, 0.75 + 0.02 * s, 0))]),
        animation("marche", 0.7, [(n, "rotation", balance(38 * sens[m])) for m, n in membres.items()] + [(tronc, "translation", lambda s: (0, 0.75 + 0.04 * s * s, 0))])]
    while len(octets) % 4:
        octets.append(0)
    texte_ = json.dumps({"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": noeuds, "meshes": mailles, "materials": matieres,
                         "accessors": acces, "bufferViews": vues, "buffers": [{"byteLength": len(octets)}], "animations": animations}).encode()
    texte_ += b" " * (-len(texte_) % 4)
    return struct.pack("<4sII", b"glTF", 2, 28 + len(texte_) + len(octets)) + struct.pack("<I4s", len(texte_), b"JSON") + texte_ + struct.pack("<I4s", len(octets), b"BIN\0") + bytes(octets)


def fabriquer_3d():
    pygame.init()
    camera = lambda *v: ("Caméra", "caméra", "#5b6475", [drapeau(), camera3d(*v)])
    sol = lambda c, cote=40: ("Sol", "plan", c, [drapeau(), geometrie3d("plan", cote, 1, cote), couleur3d(c), position3d(0, 0, 0)])

    depart("3d-espace", [("Caméra", "caméra", "#5b6475"), ("Sol", "plan", "#6fbf73"), ("Cube", "cube", "#ff8a3d")], caches=("Caméra",))
    depart("3d-lumiere", [camera(0, 3, 8, 0, 1, 0), sol("#8d93a5"), ("Soleil", "soleil", "#f2b51d"), ("Boule", "boule", "#c9ced9",
           [drapeau(), geometrie3d("boule", 2, 2, 2), position3d(0, 1, 0)]), ("Lampe", "boule", "#ffb347")], caches=("Caméra", "Soleil"))
    depart("3d-hierarchie", [camera(0, 5.5, 9, 0, 0, 0), ("Soleil", "soleil", "#f2b51d", [drapeau(), fond3d("#080a18"), ambiante3d("#8fa3ff", 0.25), soleil3d("#ffffff", 0, 0, 10, 0),
           geometrie3d("boule", 2.6, 2.6, 2.6), position3d(0, 0, 0), couleur3d("#ffb52e"), emission3d("#ff9a1f", 1.2), lampe3d("#fff1d6", 160, 40)]),
           ("Pivot de la Terre", "pivot", ""), ("Terre", "boule", "#3f8fe0"), ("Pivot de la Lune", "pivot", ""), ("Lune", "boule", "#c9ced9")], caches=("Caméra",))
    depart("3d-animation", [camera(0, 2.6, 8, 0, 1.7, 0), sol("#5a6fb0"), ("Balle", "boule", "#ff5a5f", [drapeau(), geometrie3d("boule", 1, 1, 1), couleur3d("#ff5a5f"), fragments3d(
           "couleur = mix(couleur, vec3(1.0), step(0.5, fract(uv.x * 4.0)));")])], caches=("Caméra",))
    depart("3d-physique", [camera(6, 5, 11, 0, 2.5, 0), ("Sol", "plan", "#7a9b76"), ("Caisse", "cube", "#c98b4a"), ("Boulet", "boule", "#4a4f5c")], ["étage"],
           {"Boulet": ["pop"]}, caches=("Caméra", "Boulet"))
    depart("3d-personnage", [("Sol", "plan", "#79b86a", [drapeau(), brouillard3d("#8fc7ea", 25, 60), geometrie3d("cube", 30, 1, 30), couleur3d("#79b86a"), position3d(0, -0.5, 0), corps3d("statique", 1, "libre")]),
           ("Bloc", "cube", "#b58cff", [drapeau(), geometrie3d("cube", 3, 1, 3), couleur3d("#b58cff"), corps3d("statique", 1, "libre"), repeter(8,
            position3d(B("operator_random", FROM=-12, TO=12), 0.5, B("operator_random", FROM=-12, TO=2)), B("control_create_clone_of", CLONE_OPTION=Menu("control_create_clone_of_menu", {"CLONE_OPTION": "_myself_"})))],
            [B("control_start_as_clone"), B("looks_show")]),
           ("Joueur", "capsule", "#ff8a3d"), ("Pièce", "pièce", "#f2b51d")], ["points"], {"Pièce": ["ding"], "Joueur": ["saut"]}, caches=("Bloc", "Pièce"))
    depart("3d-fragments", [camera(0, 0.8, 4.2, 0, 0, 0), ("Planète", "boule", "#3f8fe0", [drapeau(), fond3d("#0b0e1f"), geometrie3d("boule", 3, 3, 3), toujours(tourner3d("y", 0.4, "local"))])], caches=("Caméra",))
    depart("3d-sommets", [camera(0, 4.5, 10, 0, 0, -1), ("Mer", "plan", "#2f86c9"), ("Bouée", "boule", "#ff5a3c")], ["temps"], caches=("Caméra",))
    depart("3d-particules", [("Caméra", "caméra", "#5b6475", [drapeau(), fond3d("#0d1022"), ambiante3d("#8fa3ff", 0.5), soleil3d("#9db4ff", 0.5, -6, 10, 4), camera3d(0, 1.8, 6, 0, 1.4, 0)]),
           ("Sol", "plan", "#3d5a45", [drapeau(), geometrie3d("plan", 40, 1, 40), couleur3d("#3d5a45"), position3d(0, 0, 0)]), ("Feu", "pivot", ""), ("Fumée", "pivot", ""), ("Étincelles", "pivot", ""),
           ("Radio", "cube", "#e5484d")], sons={"Radio": ["musique"]}, caches=("Caméra", "Étincelles"))
    depart("3d-modele", [sol("#79b86a", 60), ("Robot", "robot", "#2f6fb5")], modeles={"robot": robot_glb()})


if __name__ == "__main__":
    fabriquer_3d()
