"""Fabrique ile.sb3 : une île de cubes à faire sauter, en vraie 3D.

On marche, on saute et on tire des roquettes. Elles creusent l'île pour vrai :
les morceaux volent et tombent dans la lave. Il faut y envoyer tous les gluants
sans tomber soi-même. Tout est en blocs.

    python exemples/ile/fabriquer_ile.py
"""

import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from blocs import *

COTE, ETAGES = 9, 2       # l'île : 9 par 9 cubes, sur 2 étages
CUBE = 2                  # le côté d'un cube, en mètres
GLUANTS = 6
GELEE = """// de la gélatine qui brille quand on la frappe
float vague = bruit(position.xy * 4.0 + temps * 2.0);
couleur = mix(couleur, vec3(0.05, 0.5, 0.05), vague * 0.7);
lumiere = couleur * (0.05 + 0.5 * pow(bord, 2.0) + choc);
opacite = 0.85;"""
TREMBLE = "position += normale * (0.05 + choc * 0.2) * sin(position.y * 8.0 + temps * 9.0);"
HOULE = "position.y += 0.35 * sin(position.x * 0.5 + temps) * cos(position.z * 0.4 + temps * 0.7);"
TERRE = """// de l'herbe dessus, de la terre dessous, un éclair au choc
float grain = nuage(monde.xz * 3.0 + monde.y * 5.0);
vec3 terre = vec3(0.42, 0.26, 0.15);
couleur = mix(terre, couleur, step(0.5, normale.y)) * (0.7 + 0.5 * grain);
lumiere = vec3(1.0, 0.5, 0.1) * choc;"""


def attends(s): return B("control_wait", DURATION=s)
def montrer(): return B("looks_show")
def cacher(): return B("looks_hide")
def hasard(a, b): return B("operator_random", FROM=a, TO=b)
def supprimer(): return B("control_delete_this_clone")
def clone(): return B("control_start_as_clone")
def tout_arreter(): return B("control_stop", {"STOP_OPTION": "all"}, mutation={"tagName": "mutation", "children": [], "hasnext": "false"})
def cloner(nom="_myself_"): return B("control_create_clone_of", CLONE_OPTION=Menu("control_create_clone_of_menu", {"CLONE_OPTION": nom}))
def math_(op, v): return B("operator_mathop", {"OPERATOR": op}, NUM=v)
def carton(couleur):
    """Le costume ne sert que dans l'éditeur : le jeu montre l'objet 3D."""
    s = pygame.Surface((48, 48), pygame.SRCALPHA)
    pygame.draw.rect(s, couleur, (2, 2, 44, 44), border_radius=10)
    return png(s), 24, 24


def viseur():
    s = pygame.Surface((25, 25), pygame.SRCALPHA)
    pygame.draw.circle(s, (255, 255, 255, 220), (12, 12), 9, 2)
    pygame.draw.circle(s, (255, 255, 255, 220), (12, 12), 2)
    return png(s), 12, 12


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    blanc, jaune = (255, 255, 255), (255, 225, 120)
    scene = p.cible("Stage", [p.costume("ciel", rectangle(480, 360, (40, 30, 60)))],
                    variables={"gluants": 0, "fini": 0, "boum x": 0, "boum y": 0, "boum z": 0})
    scene.script(40, 40, drapeau(), fond3d("#ff9d6b"), brouillard3d("#ff9d6b", 30, 90),
                 ambiante3d("#ffd9c4", 0.7), soleil3d("#fff0d8", 2.6, 18, 30, 22), gravite3d(-20),
                 mettre("gluants", GLUANTS), mettre("fini", 0), envoie("bâtir"))

    # --- la lave, sous tout le reste
    l = p.cible("Lave", [p.costume("lave", carton((230, 80, 20)))])
    l.script(40, 40, recoit("bâtir"), geometrie3d("plan", 160, 1, 160), position3d(0, -8.5, 0), sommets3d(HOULE), shader3d("lave"),
             corps3d("capteur", 1, "libre"))

    # --- l'île : un clone par cube
    moitie = (COTE - 1) / 2
    t = p.cible("Terrain", [p.costume("terrain", carton((90, 200, 60)))], variables={"numéro": 0}, visible=False)
    tete, batir = definir("bâtir l'île", rapide=True)
    t.script(40, 40, recoit("bâtir"), geometrie3d("cube", CUBE, CUBE, CUBE), couleur3d("#5cc83c"), fragments3d(TERRE),
             corps3d("statique", 1, "libre"), batir(), envoie("prêt"))
    # Un bloc « sans rafraîchir l'écran » : toute l'île apparaît dans la même image.
    t.script(40, 200, tete, mettre("numéro", 0),
             repeter(COTE * COTE * ETAGES,
                     position3d(fois(CUBE, moins(reste(var("numéro"), COTE), moitie)),
                                fois(-CUBE, math_("floor", divise(var("numéro"), COTE * COTE))),
                                fois(CUBE, moins(reste(math_("floor", divise(var("numéro"), COTE)), COTE), moitie))),
                     cloner(), ajouter("numéro", 1)))
    # Le souffle d'une roquette arrache le cube : la physique fait le reste.
    t.script(40, 400, clone(), montrer(), attendre_que(touche3d("Souffle")),
             echelle3d(0.85, 0.85, 0.85), corps3d("dynamique", 3, "libre"),
             vitesse3d(hasard(-7, 7), hasard(6, 13), hasard(-7, 7)),
             attendre_que(touche3d("Lave")), supprimer())

    # --- le joueur
    j = p.cible("Joueur", [p.costume("joueur", carton((250, 150, 40)))], [p.son("saut", son(520, 0.08))], variables={"sonné": 0})
    j.script(40, 40, recoit("prêt"), geometrie3d("capsule", 1, 1.8, 1), couleur3d("#ff9a2e"), shader3d("dessin animé"),
             position3d(0, 3, 6), corps3d("dynamique", 1, "bloquée"), mettre("sonné", 0), suivre3d("derrière", 8, 4.5), toujours(
                 si(appuie(1, "gauche"), tourner3d("y", 3, "local")), si(appuie(1, "droite"), tourner3d("y", -3, "local")),
                 si(egal(var("sonné"), 0),
                    sinon(appuie(1, "haut"), [avancer3d(7)], [sinon(appuie(1, "bas"), [avancer3d(-5)], [avancer3d(0)])]),
                    si(et(appuie(1, "B"), au_sol3d()), jouer("saut"), sauter3d(9.5))),
                 si(touche3d("Lave"), envoie("perdu"))))
    j.script(40, 500, recoit("prêt"), toujours(
        si(appuie(1, "A"), cloner("Roquette"), attends(0.5))))
    j.script(40, 700, recoit("prêt"), toujours(
        si(touche3d("Gluant"), mettre("sonné", 1), impulsion3d(0, 5, 8, "local"), attends(0.4), mettre("sonné", 0), attends(0.4))))

    # --- les roquettes : une bille qui file, puis un souffle
    r = p.cible("Roquette", [p.costume("roquette", carton((120, 120, 130)))], [p.son("tir", son(180, 0.12))], visible=False)
    r.script(40, 40, clone(), geometrie3d("boule", 0.6, 0.6, 0.6), couleur3d("#ffe08a"), shader3d("néon"), lampe3d("#ffb347", 40, 9),
             comme_lui3d("Joueur"), deplacer3d(0, 0.5, -1.3, "local"), corps3d("dynamique", 1, "libre"),
             montrer(), jouer("tir"), impulsion3d(0, 2, -26, "local"),
             attendre_que(ou(touche3d("Terrain"), ou(touche3d("Gluant"), touche3d("Lave")))),
             mettre("boum x", valeur3d("position x")), mettre("boum y", valeur3d("position y")), mettre("boum z", valeur3d("position z")),
             envoie("boum"), exploser3d(16, 5), supprimer())

    # --- le souffle : un capteur en forme de boule, là pendant un instant
    s = p.cible("Souffle", [p.costume("souffle", carton((255, 200, 80)))], [p.son("boum", son(70, 0.3))], visible=False)
    s.script(40, 40, recoit("bâtir"), geometrie3d("boule", 4.4, 4.4, 4.4), couleur3d("#ffb347"), shader3d("hologramme"), corps3d("capteur", 1, "libre"))
    s.script(40, 260, recoit("boum"), position3d(var("boum x"), var("boum y"), var("boum z")), jouer("boum"), montrer(), attends(0.08), cacher())

    # --- les gluants : ils foncent sur le joueur en sautillant
    g = p.cible("Gluant", [p.costume("gluant", carton((120, 230, 60)))], [p.son("plouf", son(240, 0.2))], visible=False)
    g.script(40, 40, recoit("prêt"), geometrie3d("boule", 1.5, 1.5, 1.5), couleur3d("#52e03a"), fragments3d(GELEE), sommets3d(TREMBLE),
             corps3d("dynamique", 1, "bloquée"), surface3d(0.5, 0.8),
             repeter(GLUANTS, position3d(hasard(-7, 7), 4, hasard(-8, 0)), cloner(), attends(0.2)))
    g.script(40, 300, clone(), montrer(), jusqua(touche3d("Lave"),
             attends(hasard("0.6", "1.6")), regarder3d("Joueur", "à plat"),
             si(au_sol3d(), avancer3d(4.5), sauter3d(6))),
             jouer("plouf"), ajouter("gluants", -1), si(egal(var("gluants"), 0), envoie("gagné")), supprimer())

    # --- à plat, devant la 3D
    m = p.cible("Message", [
        p.costume("gagné", texte([("Bravo !", 48, blanc), ("Tous les gluants sont cuits.", 24, blanc), ("Entrée pour rejouer", 20, jaune)])),
        p.costume("perdu", texte([("Dans la lave !", 48, blanc), ("Entrée pour rejouer", 20, jaune)]))], visible=False)
    m.script(40, 40, drapeau(), cacher(), aller(0, 40))
    for nom in ("gagné", "perdu"):
        m.script(40, 200, recoit(nom), si(egal(var("fini"), 0), mettre("fini", 1), costume(nom), montrer(), attends(1.5), tout_arreter()))
    p.enregistrer(chemin, 480, 360, cadence=60, extensions=("marquis",), moniteurs=[{
        "id": "var-gluants", "mode": "default", "opcode": "data_variable", "params": {"VARIABLE": "gluants"}, "spriteName": None,
        "value": 0, "width": 0, "height": 0, "x": 8, "y": 8, "visible": True, "sliderMin": 0, "sliderMax": 100, "isDiscrete": True}])


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "ile.sb3"))
    print("ile.sb3 créé")
