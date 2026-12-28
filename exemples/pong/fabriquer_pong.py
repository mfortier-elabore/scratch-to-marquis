"""Fabrique pong.sb3, un petit Pong à deux joueurs entièrement en blocs.

Le fichier produit s'ouvre et se modifie dans TurboWarp comme n'importe quel
projet. Ce script ne sert qu'à le recréer à partir de zéro.

    python exemples/pong/fabriquer_pong.py
"""

import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from blocs import *

LARGEUR, HAUTEUR = 320, 240


def fabriquer(chemin, points=10):
    pygame.init()
    p = Projet()
    globales = {"score 1": 0, "score 2": 0, "gagnant": 0}
    locales = {"vitesse x": 3, "vitesse y": 2}
    gris, blanc = (150, 150, 150), (255, 255, 255)

    scene = p.cible("Stage", [p.costume("fond", rectangle(LARGEUR, HAUTEUR, (20, 20, 40)))], variables=globales)
    scene.script(40, 40, B("event_whenflagclicked"), envoie("nouvelle partie"))

    balle = p.cible("Balle", [p.costume("balle", rectangle(5, 5, blanc))],
                  [p.son("rebond", son(440, 0.1)), p.son("point", son(220, 0.2))], locales)
    ids, noms = '["dir"]', '["direction"]'
    prototype = B("procedures_prototype", mutation={
        "tagName": "mutation", "children": [], "proccode": "servir %s", "argumentids": ids,
        "argumentnames": noms, "argumentdefaults": '["1"]', "warp": "false"},
        dir=Menu("argument_reporter_string_number", {"VALUE": "direction"}))

    def servir(d):
        return B("procedures_call", mutation={
            "tagName": "mutation", "children": [], "proccode": "servir %s",
            "argumentids": ids, "warp": "false"}, dir=d)

    balle.script(40, 40, B("procedures_definition", custom_block=prototype),
                 aller(0, 0),
                 mettre("vitesse x", fois(3, B("argument_reporter_string_number", {"VALUE": "direction"}))),
                 envoie("point"))

    def renvoyer(raquette, sens, x):
        return si(et(touche(raquette), sens(var("vitesse x"), 0)),
                  mettre("vitesse x", moins(0, var("vitesse x"))),
                  B("motion_setx", X=x), jouer("rebond"))

    def marquer(condition, joueur, direction):
        return si(condition, ajouter("score %d" % joueur, 1), jouer("point"), servir(direction),
                  si(egal(var("score %d" % joueur), points), mettre("gagnant", joueur)))

    balle.script(40, 320, recoit("nouvelle partie"),
                 mettre("gagnant", 0), mettre("score 1", 0), mettre("score 2", 0),
                 mettre("vitesse y", 2), B("looks_show"), servir(1),
                 jusqua(sup(var("gagnant"), 0),
                        B("motion_changexby", DX=var("vitesse x")),
                        B("motion_changeyby", DY=var("vitesse y")),
                        si(ou(sup(y_de(), 117), inf(y_de(), -117)),
                           mettre("vitesse y", moins(0, var("vitesse y")))),
                        renvoyer("Raquette 1", inf, -144.5),
                        renvoyer("Raquette 2", sup, 144.5),
                        marquer(inf(x_de(), -160), 2, 1),
                        marquer(sup(x_de(), 160), 1, -1)),
                 B("looks_hide"), envoie("fin"))

    for n, x, couleur, haut, bas in ((1, -152, (255, 100, 100), "up arrow", "down arrow"),
                                     (2, 152, (100, 100, 255), "w", "s")):
        r = p.cible("Raquette %d" % n, [p.costume("raquette", rectangle(10, 30, couleur))], x=x)
        r.script(40, 40, recoit("nouvelle partie"), aller(x, 0), toujours(
            si(ou(ou(clavier(haut), bouton("13", str(n))), inf(axe("2", str(n)), -0.2)), B("motion_changeyby", DY=3)),
            si(ou(ou(clavier(bas), bouton("14", str(n))), sup(axe("2", str(n)), 0.2)), B("motion_changeyby", DY=-3)),
            si(sup(y_de(), 102), B("motion_sety", Y=102)),
            si(inf(y_de(), -102), B("motion_sety", Y=-102))))

    for n, x in ((1, -20), (2, 20)):
        s = p.cible("Score %d" % n, [p.costume(str(i), texte([(str(i), 32, gris)])) for i in range(points + 1)], x=x, y=100)
        s.script(40, 40, recoit("point"), costume(plus(var("score %d" % n), 1)))

    m = p.cible("Message", [p.costume("joueur %d" % n, texte([
        ("Joueur %d gagne !" % n, 32, blanc),
        ("(Joueur %d est mauvais.)" % (3 - n), 16, (200, 50, 50)),
        ("ESPACE ou un bouton pour rejouer", 16, gris)])) for n in (1, 2)], visible=False)
    m.script(40, 40, recoit("nouvelle partie"), B("looks_hide"))
    m.script(40, 200, recoit("fin"), costume(var("gagnant")), B("looks_show"),
             B("control_wait", DURATION=1),
             B("control_wait_until", CONDITION=ou(clavier("space"), bouton("any", "any"))),
             envoie("nouvelle partie"))

    p.enregistrer(chemin, LARGEUR, HAUTEUR)


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "pong.sb3"))
    print("pong.sb3 créé")
