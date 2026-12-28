"""Fabrique casse_briques.sb3, un casse-briques entièrement en blocs.

Les 48 briques sont des clones d'un seul sprite. Une brique cassée se cache et
attend que son numéro sorte de la liste « cassées » pour revenir.

    python exemples/casse-briques/fabriquer_casse_briques.py
"""

import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from blocs import *

LARGEUR, HAUTEUR = 320, 240
COLONNES, RANGEES = 6, 8


def dessin_brique():
    s = pygame.Surface((50, 20), pygame.SRCALPHA)
    s.fill((190, 70, 50))
    pygame.draw.lines(s, (235, 130, 100), False, [(0, 19), (0, 0), (49, 0)])
    pygame.draw.lines(s, (110, 35, 25), False, [(1, 19), (49, 19), (49, 1)])
    return png(s), 25, 10


def taille(liste): return B("data_lengthoflist", {"LIST": liste})
def x_du_sprite(nom): return B("sensing_of", {"PROPERTY": "x position"}, OBJECT=Menu("sensing_of_object_menu", {"OBJECT": nom}))


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    blanc, gris = (255, 255, 255), (150, 150, 150)
    total = COLONNES * RANGEES

    scene = p.cible("Stage", [p.costume("fond", rectangle(LARGEUR, HAUTEUR, (20, 20, 40)))],
                    variables={"vitesse x": 0, "vitesse y": -2, "briques restantes": total}, listes=["cassées"])
    scene.script(40, 40, drapeau(), envoie("nouvelle partie"))

    # --- les briques
    brique = p.cible("Brique", [p.costume("brique", dessin_brique())], [p.son("point", son(220, 0.2))],
                     {"numéro": 0}, visible=False)
    tete, placer = definir("placer les briques", rapide=True)
    brique.script(40, 40, tete,
                  mettre("numéro", 0),
                  repeter(total, B("control_create_clone_of", CLONE_OPTION=Menu(
                      "control_create_clone_of_menu", {"CLONE_OPTION": "_myself_"})), ajouter("numéro", 1)))
    brique.script(40, 260, recoit("nouvelle partie"),
                  B("data_deletealloflist", {"LIST": "cassées"}), mettre("briques restantes", total), placer())
    colonne = B("operator_mathop", {"OPERATOR": "floor"}, NUM=divise(var("numéro"), RANGEES))
    rangee = reste(var("numéro"), RANGEES)
    x = B("operator_mathop", {"OPERATOR": "floor"}, NUM=fois(colonne, divise(LARGEUR, COLONNES)))
    brique.script(400, 40, B("control_start_as_clone"),
                  aller(moins(x, LARGEUR // 2 - 25), moins(HAUTEUR // 2 - 10, fois(rangee, 20))),
                  B("looks_seteffectto", {"EFFECT": "COLOR"}, VALUE=fois(rangee, 25)),
                  B("looks_show"),
                  toujours(si(touche("Balle"),
                              mettre("vitesse y", moins(0, var("vitesse y"))), jouer("point"),
                              ajouter("briques restantes", -1),
                              B("data_addtolist", {"LIST": "cassées"}, ITEM=var("numéro")),
                              B("looks_hide"),
                              attendre_que(non(B("data_listcontainsitem", {"LIST": "cassées"}, ITEM=var("numéro")))),
                              B("looks_show"))))
    brique.script(400, 520, recoit("fin"), B("control_delete_this_clone"))

    # --- la raquette
    r = p.cible("Raquette", [p.costume("raquette", rectangle(30, 10, (255, 100, 100)))], x=15, y=-114)

    def direction(touche_clavier, bouton_croix, stick, sens, bloc):
        return si(ou(ou(clavier(touche_clavier), bouton(bouton_croix, "1")), sens(axe(stick, "1"), 0.2 if sens is sup else -0.2)), bloc)

    droite, gauche = B("motion_changexby", DX=2), B("motion_changexby", DX=-2)
    haut, bas = B("motion_changeyby", DY=2), B("motion_changeyby", DY=-2)
    r.script(40, 40, recoit("nouvelle partie"), aller(15, -114), toujours(
        direction("up arrow", "13", "2", inf, haut),
        direction("down arrow", "14", "2", sup, bas),
        direction("left arrow", "15", "1", inf, gauche),
        direction("right arrow", "16", "1", sup, droite),
        si(inf(x_de(), -144), B("motion_setx", X=-144)),
        si(sup(x_de(), 144), B("motion_setx", X=144)),
        si(sup(y_de(), -46), B("motion_sety", Y=-46)),
        si(inf(y_de(), -114), B("motion_sety", Y=-114))))

    # --- la balle
    balle = p.cible("Balle", [p.costume("balle", rectangle(5, 5, blanc))], [p.son("rebond", son(440, 0.1))],
                    x=-2.5, y=-2.5)
    tete, lancer = definir("lancer la balle à %s", "hauteur")
    balle.script(40, 40, tete, aller(-2.5, parametre("hauteur")), mettre("vitesse x", 0), mettre("vitesse y", -2))
    balle.script(40, 260, recoit("nouvelle partie"), B("looks_show"), lancer(-2.5),
                 jusqua(egal(var("briques restantes"), 0),
                        B("motion_changexby", DX=var("vitesse x")),
                        B("motion_changeyby", DY=var("vitesse y")),
                        si(sup(y_de(), 117), mettre("vitesse y", moins(0, var("vitesse y")))),
                        si(ou(sup(x_de(), 157), inf(x_de(), -157)),
                           sinon(egal(var("vitesse x"), 0), [mettre("vitesse x", 3)],
                                 [mettre("vitesse x", moins(0, var("vitesse x")))])),
                        si(touche("Raquette"),
                           mettre("vitesse y", moins(0, var("vitesse y"))),
                           mettre("vitesse x", fois(divise(moins(x_de(), x_du_sprite("Raquette")), 15), 2)),
                           jouer("rebond")),
                        # Balle perdue : une brique cassée, au hasard, revient.
                        si(inf(y_de(), -117),
                           si(sup(taille("cassées"), 0),
                              B("data_deleteoflist", {"LIST": "cassées"}, INDEX=B(
                                  "operator_random", FROM=1, TO=taille("cassées"))),
                              ajouter("briques restantes", 1)),
                           lancer(117.5))),
                 B("looks_hide"), envoie("fin"))

    # --- le message de la fin
    m = p.cible("Message", [p.costume("bravo", texte([
        ("Bravo !", 32, blanc), ("ESPACE ou un bouton pour rejouer", 16, gris)]))], visible=False)
    m.script(40, 40, recoit("nouvelle partie"), B("looks_hide"))
    m.script(40, 200, recoit("fin"), B("looks_show"), B("control_wait", DURATION=1),
             attendre_que(ou(clavier("space"), bouton("any", "any"))), envoie("nouvelle partie"))
    p.enregistrer(chemin, LARGEUR, HAUTEUR)


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "casse_briques.sb3"))
    print("casse_briques.sb3 créé")
