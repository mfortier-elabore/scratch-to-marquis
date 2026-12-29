"""Fabrique labyrinthe.sb3 : un labyrinthe en faux 3D, vu par les yeux du joueur.

Le labyrinthe est une liste de lignes de texte. Il faut trouver les cristaux
sans toucher les fantômes. Tout est en blocs.

    python exemples/labyrinthe/fabriquer_labyrinthe.py
"""

import os
import random
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from blocs import *

LARGEUR, HAUTEUR, CASE = 320, 240, 40
# 1 et 2 : les deux sortes de murs. J, C et F disent où placer le joueur, les
# cristaux et les fantômes; ces lettres ne sont pas dans la liste du projet.
PLAN = ["1111111111111111",
        "1J  1     1   C1",
        "1 1 1 111 1 1  1",
        "1 1   1C  1 1  1",
        "1 11111 111 11 1",
        "1      F       1",
        "111 2222 222 111",
        "1C  2      2   1",
        "1 1 2 C  F 2 1 1",
        "1 1 2      2 1C1",
        "1 1 222  222 1 1",
        "1 1    F     1 1",
        "1 111111 11111 1",
        "1C     1      C1",
        "1111111111111111"]


def element(liste, i): return B("data_itemoflist", {"LIST": liste}, INDEX=i)
def attends(s): return B("control_wait", DURATION=s)
def montrer(): return B("looks_show")
def cacher(): return B("looks_hide")
def tourner(d): return B("motion_turnright", DEGREES=d)
def hasard(a, b): return B("operator_random", FROM=a, TO=b)
def cloner(): return B("control_create_clone_of", CLONE_OPTION=Menu("control_create_clone_of_menu", {"CLONE_OPTION": "_myself_"}))


def places(lettre):
    """Le centre des cases marquées de cette lettre."""
    return [(int((c + 0.5 - len(PLAN[0]) / 2) * CASE), int((len(PLAN) / 2 - l - 0.5) * CASE))
            for l, ligne in enumerate(PLAN) for c, x in enumerate(ligne) if x == lettre]


def horizon():
    s = pygame.Surface((LARGEUR, HAUTEUR), pygame.SRCALPHA)
    for y in range(HAUTEUR // 2):
        s.fill((22 + y // 6, 20 + y // 8, 48 + y // 4), (0, y, LARGEUR, 1))
        s.fill((28 + y // 2, 24 + y * 2 // 5, 26 + y // 3), (0, HAUTEUR // 2 + y, LARGEUR, 1))
    de = random.Random(4)
    for _ in range(45):
        s.fill((200, 200, 220), (de.randrange(LARGEUR), de.randrange(70), 1, 1))
    return png(s), LARGEUR / 2, HAUTEUR / 2


def mur(couleur, joint, mousse=None):
    s, de = pygame.Surface((64, 64), pygame.SRCALPHA), random.Random(7)
    s.fill(joint)
    for l in range(8):
        for c in range(-1, 5):
            n = de.randrange(-14, 15)
            s.fill([max(0, min(255, v + n)) for v in couleur], (c * 16 + l % 2 * 8 + 1, l * 8 + 1, 14, 6))
    for _ in range(90 if mousse else 0):
        x, y = de.randrange(64), 63 - int(abs(de.gauss(0, 12)))
        s.fill(mousse, (x, max(0, y), 2, 2))
    return png(s), 32, 32


def cristal(large):
    s = pygame.Surface((14, 26), pygame.SRCALPHA)
    points = [(7, 2), (7 + large, 9), (7, 17), (7 - large, 9)]
    pygame.draw.polygon(s, (70, 220, 235), points)
    pygame.draw.polygon(s, (200, 255, 255), [(7, 2), (7, 17), (7 - large, 9)])
    return png(s), 7, 13


def fantome(pas):
    s = pygame.Surface((26, 32), pygame.SRCALPHA)
    pygame.draw.ellipse(s, (235, 235, 250), (1, 0, 24, 26))
    s.fill((235, 235, 250), (1, 13, 24, 13))
    for i in range(4):
        pygame.draw.circle(s, (235, 235, 250), (4 + i * 6, 26 + (i + pas) % 2 * 2), 3)
    for x in (8, 17):
        pygame.draw.ellipse(s, (40, 20, 60), (x - 2, 8, 5, 8))
    pygame.draw.ellipse(s, (90, 40, 80), (10, 18, 6, 5))
    return png(s), 13, 16


def fleche():
    s = pygame.Surface((14, 14), pygame.SRCALPHA)
    pygame.draw.polygon(s, (255, 150, 40), [(0, 0), (13, 7), (0, 13), (4, 7)])
    return png(s), 7, 7


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    cristaux, fantomes, (depart,) = places("C"), places("F"), places("J")
    lignes = ["".join(c if c in "12" else " " for c in l) for l in PLAN]
    scene = p.cible("Stage", [p.costume("horizon", horizon()), p.costume("mur 1 brique", mur((150, 82, 66), (70, 48, 44))),
                              p.costume("mur 2 pierre moussue", mur((110, 116, 128), (58, 60, 70), (70, 120, 60)))],
                    variables={"cristaux": 0},
                    listes={"labyrinthe": lignes, "cristal x": [v[0] for v in cristaux], "cristal y": [v[1] for v in cristaux],
                            "fantôme x": [v[0] for v in fantomes], "fantôme y": [v[1] for v in fantomes]})
    scene.script(40, 40, drapeau(), B("looks_switchbackdropto", BACKDROP="horizon"), murs("labyrinthe", CASE),
                 mettre("cristaux", 0), envoie("placer"))

    # --- le joueur : flèches pour tourner et avancer
    j = p.cible("Joueur", [p.costume("fleche", fleche())], [p.son("aïe", son(110, 0.4))], x=depart[0], y=depart[1])
    revenir = lambda: [aller(*depart), B("motion_pointindirection", DIRECTION=180)]
    j.script(40, 40, recoit("placer"), *revenir(), voir_en_3d(), toujours(
        si(appuie(1, "gauche"), tourner(-4)), si(appuie(1, "droite"), tourner(4)),
        si(appuie(1, "haut"), marcher(3)), si(appuie(1, "bas"), marcher(2, "l'arrière")),
        si(touche("Fantôme"), jouer("aïe"), *revenir())))

    # --- les cristaux
    c = p.cible("Cristal", [p.costume("tourne %d" % (i + 1), cristal(l)) for i, l in enumerate((6, 4, 1, 4))],
                [p.son("ding", son(880, 0.15))], {"numéro": 0}, visible=False)
    c.script(40, 40, recoit("placer"), mettre("numéro", 0), repeter(len(cristaux), ajouter("numéro", 1), cloner()))
    c.script(40, 260, B("control_start_as_clone"),
             aller(element("cristal x", var("numéro")), element("cristal y", var("numéro"))), montrer(),
             jusqua(touche("Joueur"), animer("tourne", 6)),
             jouer("ding"), ajouter("cristaux", 1), cacher(), attends(0.5), B("control_delete_this_clone"))

    # --- les fantômes : tout droit, puis une nouvelle direction devant un mur
    f = p.cible("Fantôme", [p.costume("flotte %d" % (i + 1), fantome(i)) for i in range(2)], variables={"numéro": 0}, visible=False)
    f.script(40, 40, recoit("placer"), mettre("numéro", 0), repeter(len(fantomes), ajouter("numéro", 1), cloner()))
    f.script(40, 260, B("control_start_as_clone"), aller(element("fantôme x", var("numéro")), element("fantôme y", var("numéro"))),
             montrer(), toujours(
                 animer("flotte", 4),
                 sinon(inf(distance_du_mur(), 21), [B("motion_pointindirection", DIRECTION=fois(90, hasard(0, 3)))], [marcher(1)])))

    # --- le compteur et la fin, fixés à l'écran
    k = p.cible("Compteur", [p.costume("cristal", cristal(6))], x=-148, y=102)
    k.script(40, 40, drapeau(), fixer(), aller(-148, 102))
    blanc = (255, 255, 255)
    m = p.cible("Message", [p.costume("bravo", texte([("Bravo !", 32, blanc), ("Tous les cristaux sont à vous.", 16, blanc)]))], visible=False)
    m.script(40, 40, drapeau(), cacher(), fixer(), aller(0, 40), attendre_que(egal(var("cristaux"), len(cristaux))), montrer())
    p.enregistrer(chemin, LARGEUR, HAUTEUR, cadence=30, extensions=("marquis",), moniteurs=[{
        "id": "var-cristaux", "mode": "large", "opcode": "data_variable", "params": {"VARIABLE": "cristaux"}, "spriteName": None,
        "value": 0, "width": 0, "height": 0, "x": 24, "y": 4, "visible": True, "sliderMin": 0, "sliderMax": 100, "isDiscrete": True}])


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "labyrinthe.sb3"))
    print("labyrinthe.sb3 créé")
