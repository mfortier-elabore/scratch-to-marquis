"""Fabrique canons.sb3 : deux canons, un terrain au hasard, de la gravité.

Le terrain est tamponné une seule fois au début de la partie. Il se retrouve
donc fondu dans l'image du ciel, et chaque image de jeu n'a plus que quelques
petits sprites à dessiner.

    python exemples/canons/fabriquer_canons.py
"""

import os
import random
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from blocs import *

LARGEUR, HAUTEUR = 320, 240
HERBE = [(34, 139, 34), (28, 120, 28), (40, 150, 40), (25, 100, 25)]
TERRE = [(139, 69, 19), (120, 60, 15), (150, 80, 25), (110, 55, 10)]
PIERRE = [(100, 100, 100), (90, 90, 90), (110, 110, 110), (80, 80, 80)]


def element(liste, i): return B("data_itemoflist", {"LIST": liste}, INDEX=i)
def ajouter_a(liste, v): return B("data_addtolist", {"LIST": liste}, ITEM=v)
def vider(liste): return B("data_deletealloflist", {"LIST": liste})
def au_hasard(a, b): return B("operator_random", FROM=a, TO=b)
def maths(quoi, v): return B("operator_mathop", {"OPERATOR": quoi}, NUM=v)
def de(quoi, nom): return B("sensing_of", {"PROPERTY": quoi}, OBJECT=Menu("sensing_of_object_menu", {"OBJECT": nom}))
def direction(): return B("motion_direction")
def tourner_vers(d): return B("motion_pointindirection", DIRECTION=d)
def montrer(): return B("looks_show")
def cacher(): return B("looks_hide")
def sol_sous(x): return element("sol", plus(maths("floor", divise(plus(x, LARGEUR // 2), 2)), 1))
def pause(s): return B("control_wait", DURATION=s)


def dessin_canon(couleur):
    s = pygame.Surface((26, 19), pygame.SRCALPHA)
    pygame.draw.circle(s, couleur, (13, 8), 8)
    pygame.draw.rect(s, tuple(c * 3 // 4 for c in couleur), (2, 9, 22, 6))
    for x in (5, 13, 21):
        pygame.draw.circle(s, (45, 45, 50), (x, 15), 4)
        s.set_at((x, 15), (150, 150, 150))
    return png(s), 13, 9.5


def dessin_tube(couleur):
    s = pygame.Surface((17, 4), pygame.SRCALPHA)
    s.fill(tuple(c * 2 // 3 for c in couleur))
    pygame.draw.rect(s, (40, 40, 45), (14, 0, 3, 4))
    return png(s), 0, 2


def dessin_explosion(rayon):
    s = pygame.Surface((21, 21), pygame.SRCALPHA)
    pygame.draw.circle(s, (150, 30, 0), (10, 10), rayon)
    pygame.draw.circle(s, (255, 170, 40), (10, 10), rayon // 2)
    return png(s), 10.5, 10.5


def dessin_jauge(n):
    s = pygame.Surface((33, 4), pygame.SRCALPHA)
    s.fill((60 + 19 * n, 50, 50), (0, 0, n * 33 // 10, 4))
    return png(s), 16.5, 2


def boum():
    tirage, taux, n = random.Random(1), 22050, 9000
    tampon = io.BytesIO()
    with wave.open(tampon, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(taux)
        v, octets = 0, b""
        for i in range(n):
            v = 0.85 * v + 0.15 * tirage.uniform(-1, 1)
            octets += struct.pack("<h", int(60000 * v * (1 - i / n) ** 2) // 2)
        f.writeframes(octets)
    return tampon.getvalue(), taux


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    blanc = (255, 255, 255)
    scene = p.cible("Stage", [p.costume("ciel", rectangle(LARGEUR, HAUTEUR, (135, 206, 235)))],
                    variables={"force 1": 0, "force 2": 0, "gagnant": 0}, listes=["sol"])
    scene.script(40, 40, drapeau(), envoie("nouvelle partie"))

    # --- le terrain : des carrés de 2 pixels, tamponnés une seule fois
    carres = [p.costume("%s %d" % (nom, i + 1), rectangle(2, 2, c))
              for nom, couleurs in (("herbe", HERBE), ("terre", TERRE), ("pierre", PIERRE)) for i, c in enumerate(couleurs)]
    t = p.cible("Terrain", carres, variables={"colonne": 0, "haut": 0, "y du carré": 0, "avance": 0},
                listes=["collines"], visible=False)
    tete, generer = definir("générer le terrain", rapide=True)
    gauche = element("collines", plus(maths("floor", divise(var("colonne"), 20)), 1))
    droite = element("collines", plus(maths("floor", divise(var("colonne"), 20)), 2))
    t.script(40, 40, tete,
             vider("collines"), repeter(10, ajouter_a("collines", au_hasard("-17.0", "17.0"))),
             vider("sol"), B("pen_clear"), mettre("colonne", 0),
             repeter(LARGEUR // 2,
                     # Une courbe douce entre deux hauteurs tirées au hasard.
                     mettre("avance", divise(moins(1, maths("cos", fois(reste(var("colonne"), 20), 9))), 2)),
                     mettre("haut", moins(fois(2, maths("floor", plus(
                         fois(gauche, moins(1, var("avance"))), fois(droite, var("avance"))))), 70)),
                     ajouter_a("sol", var("haut")),
                     mettre("y du carré", moins(var("haut"), 1)),
                     costume(au_hasard(1, 4)),
                     jusqua(inf(var("y du carré"), -HAUTEUR // 2),
                            aller(plus(-LARGEUR // 2 + 1, fois(2, var("colonne"))), var("y du carré")),
                            B("pen_stamp"),
                            ajouter("y du carré", -2),
                            sinon(sup(var("y du carré"), moins(var("haut"), 6)),
                                  [costume(au_hasard(5, 8))], [costume(au_hasard(9, 12))])),
                     ajouter("colonne", 1)))
    t.script(40, 900, recoit("nouvelle partie"), generer(), envoie("en place"))

    # --- les obus : chaque tir est un clone qui garde la vitesse donnée ici
    o = p.cible("Obus", [p.costume("obus", rectangle(5, 5, (70, 70, 70)))]
                + [p.costume("explosion %d" % (i + 1), dessin_explosion(r)) for i, r in enumerate((4, 7, 10, 10, 8, 4))],
                [p.son("boum", boum())], {"original": 1, "touché": 0}, visible=False)
    tete, voler = definir("voler une image", rapide=True)
    dehors = ou(sup(x_de(), 159), inf(x_de(), -160))
    o.script(40, 40, tete,
             # Deux petits pas par image : l'obus ne saute pas par-dessus un canon.
             repeter(2, si(egal(var("touché"), 0),
                           gravite(0.5), bouger(),
                           si(ou(ou(touche("Canon 1"), touche("Canon 2")),
                                 et(non(dehors), inf(y_de(), sol_sous(x_de())))),
                              mettre("touché", 1)))))
    for j in "12":
        o.script(420, 40 + 330 * int(j), recoit("tir " + j),
                 si(egal(var("original"), 1),
                    aller(de("x position", "Tube " + j), de("y position", "Tube " + j)),
                    tourner_vers(de("direction", "Tube " + j)), B("motion_movesteps", STEPS=20), tourner_vers(90),
                    propulser(fois(var("force " + j), 0.15), de("direction", "Tube " + j)),
                    mettre("original", 0),
                    B("control_create_clone_of", CLONE_OPTION=Menu(
                        "control_create_clone_of_menu", {"CLONE_OPTION": "_myself_"})),
                    mettre("original", 1)))
    o.script(40, 420, B("control_start_as_clone"),
             mettre("touché", 0), montrer(),
             jusqua(ou(egal(var("touché"), 1), inf(y_de(), -130)), voler()),
             si(egal(var("touché"), 1), jouer("boum"), animer_une_fois("explosion", 6)),
             B("control_delete_this_clone"))
    o.script(40, 820, recoit("nouvelle partie"), mettre("original", 1))

    # --- les deux joueurs
    for j, x, depart, couleur in (("1", -137, 90, (190, 70, 60)), ("2", 137, -90, (70, 100, 190))):
        autre, canon, tube, force = "2" if j == "1" else "1", "Canon " + j, "Tube " + j, "force " + j
        s = p.cible(tube, [p.costume("tube", dessin_tube(couleur))], x=x, y=103, direction=depart)
        s.script(40, 40, recoit("nouvelle partie"), tourner_vers(depart))
        s.script(40, 200, drapeau(), toujours(aller(de("x position", canon), plus(de("y position", canon), 3))))
        s.script(420, 40, recoit("en place"),
                 jusqua(sup(var("gagnant"), 0),
                        si(appuie(j, "gauche"), tourner_vers(moins(direction(), 3))),
                        si(appuie(j, "droite"), tourner_vers(plus(direction(), 3))),
                        si(inf(direction(), -90), tourner_vers(-90)),
                        si(sup(direction(), 90), tourner_vers(90))))

        c = p.cible(canon, [p.costume("canon", dessin_canon(couleur))], [p.son("tir", son(90, 0.12))], x=x, y=100)
        c.script(40, 40, recoit("nouvelle partie"), aller(x, 100), vitesse(0, 0), mettre("gagnant", 0), mettre(force, 0))
        c.script(40, 260, recoit("en place"),
                 # Le canon tombe du ciel jusqu'au sol.
                 jusqua(inf(moins(y_de(), 9.5), sol_sous(x_de())), gravite(0.5), bouger()),
                 aller(x, plus(sol_sous(x_de()), 9.5)))
        c.script(420, 40, recoit("en place"),
                 jusqua(sup(var("gagnant"), 0),
                        sinon(appuie(j, "A"),
                              [si(inf(var(force), 100), ajouter(force, 1))],
                              [si(sup(var(force), 0), jouer("tir"), B("event_broadcastandwait", BROADCAST_INPUT="tir " + j),
                                  mettre(force, 0))]),
                        si(touche("Obus"), mettre("gagnant", autre), envoie("fin"))))

        g = p.cible("Jauge " + j, [p.costume("jauge %d" % n, dessin_jauge(n)) for n in range(11)], x=x, y=80)
        g.script(40, 40, drapeau(), toujours(
            aller(de("x position", canon), moins(de("y position", canon), 14)),
            costume(plus(maths("floor", divise(var(force), 10)), 1))))

    # --- la fin
    m = p.cible("Message", [p.costume("joueur %d" % j, texte([
        ("Joueur %d gagne !" % j, 32, blanc), ("Bouton A pour rejouer", 18, blanc)])) for j in (1, 2)], visible=False, y=60)
    m.script(40, 40, recoit("nouvelle partie"), cacher())
    m.script(40, 200, recoit("fin"), costume(var("gagnant")), montrer(), pause(1),
             attendre_que(ou(appuie(1, "A"), appuie(2, "A"))), envoie("nouvelle partie"))
    p.enregistrer(chemin, LARGEUR, HAUTEUR, cadence=30, extensions=("marquis", "pen"))


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "canons.sb3"))
    print("canons.sb3 créé")
