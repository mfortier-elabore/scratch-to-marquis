"""Fabrique grimpette.sb3 : un jeu de plateformes plus grand que l'écran.

La caméra suit le renard dans un monde de 1600 par 480. Le compteur de pièces
est fixé à l'écran. Tout est en blocs.

    python exemples/grimpette/fabriquer_grimpette.py
"""

import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from blocs import *

LARGEUR, HAUTEUR = 320, 240
MONDE = 1600, 480
# x, y du dessus, morceaux de 40 pas
PLATEFORMES = [(-800, -200, 11), (-300, -200, 8), (80, -200, 7), (420, -200, 10),
               (-480, -145, 2), (-330, -95, 3), (-150, -45, 2), (0, -100, 3), (160, -50, 2), (290, 0, 3),
               (110, 50, 2), (-60, 95, 3), (460, 50, 2), (590, 100, 3), (-240, 60, 2), (380, -135, 2)]
PIECES = [(-600, -180), (-440, -125), (-270, -75), (-110, -25), (60, -80), (200, -30), (350, 20),
          (150, 70), (0, 115), (500, 70), (-200, 80), (260, -180), (420, -115), (560, -180)]


def element(liste, i): return B("data_itemoflist", {"LIST": liste}, INDEX=i)
def attends(s): return B("control_wait", DURATION=s)
def montrer(): return B("looks_show")
def cacher(): return B("looks_hide")
def direction(d): return B("motion_pointindirection", DIRECTION=d)
def changer_x(v): return B("motion_changexby", DX=v)
def changer_y(v): return B("motion_changeyby", DY=v)
def cloner(): return B("control_create_clone_of", CLONE_OPTION=Menu("control_create_clone_of_menu", {"CLONE_OPTION": "_myself_"}))
def clone_commence(): return B("control_start_as_clone")


def ciel():
    s = pygame.Surface((LARGEUR, HAUTEUR), pygame.SRCALPHA)
    for y in range(HAUTEUR):
        s.fill((110 + y // 3, 175 + y // 5, 235), (0, y, LARGEUR, 1))
    for x, h, l, c in ((40, 90, 130, (140, 175, 205)), (250, 120, 170, (140, 175, 205)), (150, 60, 200, (120, 160, 185))):
        pygame.draw.polygon(s, c, [(x - l, HAUTEUR), (x, HAUTEUR - h), (x + l, HAUTEUR)])
    return png(s), LARGEUR / 2, HAUTEUR / 2


def plateforme(morceaux):
    l = morceaux * 40
    s = pygame.Surface((l, 20), pygame.SRCALPHA)
    s.fill((130, 85, 50))
    for x in range(6, l, 17):
        s.fill((105, 65, 38), (x, 10 + x * 7 % 6, 5, 3))
    s.fill((70, 165, 70), (0, 0, l, 6))
    for x in range(0, l, 8):
        s.fill((70, 165, 70), (x, 6, 4, 2))
    return png(s), 0, 0


def renard(pas):
    s = pygame.Surface((26, 24), pygame.SRCALPHA)
    roux, blanc, brun = (225, 115, 40), (250, 240, 225), (80, 45, 30)
    pygame.draw.polygon(s, roux, [(0, 8), (8, 13), (7, 18), (2, 15)])
    s.fill(blanc, (0, 8, 3, 3))
    s.fill(roux, (6, 11, 13, 8))
    pygame.draw.polygon(s, roux, [(14, 4), (15, 0), (18, 3), (21, 0), (23, 4), (25, 9), (20, 13), (14, 11)])
    s.fill(blanc, (20, 9, 4, 3))
    s.fill(brun, (20, 6, 2, 2))
    for x, d in ((8, pas), (15, -pas)):
        s.fill(brun, (x + d, 19, 3, 5 if pas == 0 or d < 0 else 4))
    return png(s), 13, 12


def piece(largeur):
    s = pygame.Surface((14, 14), pygame.SRCALPHA)
    pygame.draw.ellipse(s, (200, 140, 20), (7 - largeur // 2, 0, largeur, 14))
    if largeur > 4:
        pygame.draw.ellipse(s, (255, 215, 70), (8 - largeur // 2, 1, largeur - 2, 12))
    return png(s), 7, 7


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    remplir = lambda nom, valeurs: [B("data_addtolist", {"LIST": nom}, ITEM=v) for v in valeurs]
    scene = p.cible("Stage", [p.costume("ciel", ciel())], variables={"pièces": 0},
                    listes={"sol x": [v[0] for v in PLATEFORMES], "sol y": [v[1] for v in PLATEFORMES],
                            "sol morceaux": [v[2] for v in PLATEFORMES],
                            "pièce x": [v[0] for v in PIECES], "pièce y": [v[1] for v in PIECES]})
    scene.script(40, 40, drapeau(), monde(*MONDE), mettre("pièces", 0), envoie("placer"))

    # --- le sol : un clone par plateforme
    tailles = sorted({v[2] for v in PLATEFORMES})
    sol = p.cible("Sol", [p.costume("sol %d" % n, plateforme(n)) for n in tailles], variables={"numéro": 0}, visible=False)
    sol.script(40, 40, recoit("placer"), mettre("numéro", 0),
               repeter(len(PLATEFORMES), ajouter("numéro", 1), cloner()))
    sol.script(40, 260, clone_commence(),
               costume(B("operator_join", STRING1="sol ", STRING2=element("sol morceaux", var("numéro")))),
               aller(element("sol x", var("numéro")), element("sol y", var("numéro"))), montrer())

    # --- les pièces
    pieces = p.cible("Pièce", [p.costume("tourne %d" % (i + 1), piece(l)) for i, l in enumerate((14, 9, 3, 9))],
                     [p.son("ding", son(880, 0.12))], {"numéro": 0}, visible=False)
    pieces.script(40, 40, recoit("placer"), mettre("numéro", 0),
                  repeter(len(PIECES), ajouter("numéro", 1), cloner()))
    pieces.script(40, 260, clone_commence(),
                  aller(element("pièce x", var("numéro")), element("pièce y", var("numéro"))), montrer(),
                  jusqua(touche("Renard"), animer("tourne", 8)),
                  jouer("ding"), ajouter("pièces", 1), cacher(), attends(0.5), B("control_delete_this_clone"))

    # --- le renard
    r = p.cible("Renard", [p.costume("debout", renard(0)), p.costume("marche 1", renard(2)), p.costume("marche 2", renard(0)),
                           p.costume("marche 3", renard(-2)), p.costume("marche 4", renard(0))],
                [p.son("saut", son(330, 0.1))], {"au sol": 0}, x=-700, y=-150, rotationStyle="left-right")
    tete, marcher = definir("marcher de %s", "pas", rapide=True)
    r.script(500, 40, tete, changer_x(parametre("pas")), direction(fois(90, divise(parametre("pas"), 3))),
             si(touche("Sol"), changer_x(moins(0, parametre("pas")))),
             animer("marche", 10))
    tete, tomber = definir("tomber", rapide=True)
    r.script(500, 330, tete, gravite(0.5), si(inf(vitesse_y(), -8), vitesse(0, -8)),
             bouger(), mettre("au sol", 0),
             si(touche("Sol"),
                sinon(sup(vitesse_y(), 0), [jusqua(non(touche("Sol")), changer_y(-1))],
                      [jusqua(non(touche("Sol")), changer_y(1)), mettre("au sol", 1)]),
                vitesse(0, 0)))
    r.script(40, 40, recoit("placer"), aller(-700, -150), direction(90), vitesse(0, 0), suivre(), attends(0.1), toujours(
        si(appuie(1, "gauche"), marcher(-3)),
        si(appuie(1, "droite"), marcher(3)),
        si(non(ou(appuie(1, "gauche"), appuie(1, "droite"))), costume("debout")),
        si(et(egal(var("au sol"), 1), ou(appuie(1, "A"), appuie(1, "haut"))), vitesse(0, 9), jouer("saut")),
        tomber(),
        # Tombé dans un trou : retour au début.
        si(inf(y_de(), -225), aller(-700, -150), vitesse(0, 0))))

    # --- le compteur, fixé à l'écran
    c = p.cible("Compteur", [p.costume("piece", piece(14))], x=-146, y=106)
    c.script(40, 40, drapeau(), fixer(), aller(-146, 106))
    blanc = (255, 255, 255)
    m = p.cible("Message", [p.costume("bravo", texte([("Bravo !", 32, blanc), ("Toutes les pièces sont à vous.", 16, blanc)]))],
                visible=False)
    m.script(40, 40, drapeau(), cacher(), fixer(), aller(0, 40), attendre_que(egal(var("pièces"), len(PIECES))), montrer())
    p.enregistrer(chemin, LARGEUR, HAUTEUR, extensions=("marquis",), moniteurs=[{
        "id": "var-pièces", "mode": "large", "opcode": "data_variable", "params": {"VARIABLE": "pièces"}, "spriteName": None,
        "value": 0, "width": 0, "height": 0, "x": 24, "y": 4, "visible": True, "sliderMin": 0, "sliderMax": 100, "isDiscrete": True}])


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "grimpette.sb3"))
    print("grimpette.sb3 créé")
