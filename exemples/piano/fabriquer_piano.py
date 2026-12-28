"""Fabrique piano.sb3 : un piano à l'écran, qui suit un vrai piano MIDI.

On peut aussi cliquer les touches, ou appuyer sur la barre d'espace (A sur une
manette) pour entendre « Au clair de la lune ». Haut et bas changent
d'instrument. Tout est en blocs.

    python exemples/piano/fabriquer_piano.py
"""

import io
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(ICI))
from blocs import *

LARGEUR, HAUTEUR = 320, 240
BLANCHES = [0, 2, 4, 5, 7, 9, 11]
NOTES = [60 + 12 * o + n for o in range(2) for n in range(12)] + [84]
# (note, temps)
CHANSON = [(60, 1), (60, 1), (60, 1), (62, 1), (64, 2), (62, 2), (60, 1), (64, 1), (62, 1), (62, 1), (60, 4)]
INSTRUMENTS = ["piano", "piano électrique", "orgue", "guitare", "guitare électrique", "contrebasse", "pizzicato",
               "violoncelle", "trombone", "clarinette", "saxophone", "flûte", "flûte de bois", "basson", "chorale",
               "vibraphone", "boîte à musique", "tambour d'acier", "marimba", "synthétiseur", "nappe"]


def element(liste, i): return B("data_itemoflist", {"LIST": liste}, INDEX=i)
def attends(s): return B("control_wait", DURATION=s)
def cloner(): return B("control_create_clone_of", CLONE_OPTION=Menu("control_create_clone_of_menu", {"CLONE_OPTION": "_myself_"}))
def montrer(): return B("looks_show")
def note_du_piano(): return B("marquis_noteDuPiano")


def touche_de_piano(l, h, couleur, bord):
    s = pygame.Surface((l, h), pygame.SRCALPHA)
    s.fill(bord)
    s.fill(couleur, (1, 0, l - 2, h - 2))
    return png(s), l / 2, 0


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    fond = pygame.Surface((LARGEUR, HAUTEUR), pygame.SRCALPHA)
    fond.fill((45, 30, 60))
    fond.fill((25, 15, 35), (0, 100, LARGEUR, 140))
    fond.fill((170, 40, 60), (0, 106, LARGEUR, 4))
    aide, _, _ = texte([("Branche ton piano, ou clique les touches.", 14, (230, 220, 240)),
                        ("Espace : une chanson. Haut et bas : l'instrument.", 14, (190, 175, 210))])
    image = pygame.image.load(io.BytesIO(aide))
    fond.blit(image, ((LARGEUR - image.get_width()) // 2, 56))
    x_des = {}
    for i, n in enumerate(n for n in NOTES if n % 12 in BLANCHES):
        x_des[n] = -147 + 21 * i
    for n in NOTES:
        x_des.setdefault(n, x_des.get(n - 1, 0) + 10.5)

    scene = p.cible("Stage", [p.costume("scène", (png(fond), LARGEUR / 2, HAUTEUR / 2))],
                    variables={"instrument": 1, "nom": INSTRUMENTS[0], "chanson": 0},
                    listes={"notes": NOTES, "x des touches": [x_des[n] for n in NOTES], "instruments": INSTRUMENTS,
                            "chanson notes": [c[0] for c in CHANSON], "chanson temps": [c[1] for c in CHANSON]})
    choisir = lambda pas: [mettre("instrument", plus(reste(plus(var("instrument"), pas - 1), 21), 1)),
                           mettre("nom", element("instruments", var("instrument"))),
                           envoie("nouvel instrument"), attends(0.25)]
    scene.script(40, 40, drapeau(), mettre("instrument", 1), mettre("nom", INSTRUMENTS[0]), mettre("chanson", 0), tempo(120), toujours(
        si(appuie(1, "haut"), *choisir(1)), si(appuie(1, "bas"), *choisir(-1))))

    # --- les touches : un clone par note, les noires par-dessus
    noires = B("data_listcontainsitem", {"LIST": "noires"}, ITEM=reste(var("note"), 12))
    t = p.cible("Touche", [p.costume("blanche", touche_de_piano(21, 126, (250, 248, 240), (90, 80, 90))),
                           p.costume("blanche jouée", touche_de_piano(21, 126, (120, 200, 255), (90, 80, 90))),
                           p.costume("noire", touche_de_piano(13, 78, (35, 30, 40), (0, 0, 0))),
                           p.costume("noire jouée", touche_de_piano(13, 78, (50, 130, 220), (0, 0, 0)))],
                variables={"numéro": 0, "note": 0, "genre": "blanche", "clic": 0}, listes={"noires": [1, 3, 6, 8, 10]}, visible=False)
    t.script(40, 40, drapeau(), mettre("numéro", 0),
             repeter(len(NOTES), ajouter("numéro", 1), mettre("note", element("notes", var("numéro"))),
                     sinon(noires, [mettre("genre", "noire")], [mettre("genre", "blanche")]), cloner()))
    t.script(40, 300, B("control_start_as_clone"), aller(element("x des touches", var("numéro")), 8), instrument(1),
             costume(var("genre")),
             si(egal(var("genre"), "noire"), B("looks_gotofrontback", {"FRONT_BACK": "front"})), montrer(),
             toujours(sinon(ou(ou(B("marquis_pianoEnfonce", N=var("note")), egal(var("clic"), 1)), egal(var("chanson"), var("note"))),
                            [costume(B("operator_join", STRING1=var("genre"), STRING2=" jouée"))], [costume(var("genre"))])))
    t.script(40, 600, B("event_whenthisspriteclicked"), mettre("clic", 1), note_musique(var("note"), 0.5), mettre("clic", 0))
    t.script(40, 800, recoit("nouvel instrument"), instrument(var("instrument")))

    # --- celui qui joue : la chanson, et le son du vrai piano
    m = p.cible("Musicien", [p.costume("note", rectangle(2, 2, (45, 30, 60)))], variables={"i": 0}, x=0, y=110)
    m.script(40, 40, drapeau(), instrument(1), B("marquis_pianoJoue"), toujours(
        attendre_que(ou(clavier("space"), appuie(1, "A"))), mettre("i", 0),
        repeter(len(CHANSON), ajouter("i", 1), mettre("chanson", element("chanson notes", var("i"))),
                note_musique(var("chanson"), fois(0.9, element("chanson temps", var("i")))),
                mettre("chanson", 0), silence(fois(0.1, element("chanson temps", var("i"))))) ))
    m.script(40, 500, recoit("nouvel instrument"), instrument(var("instrument")))
    p.enregistrer(chemin, LARGEUR, HAUTEUR, extensions=("music", "marquis"), moniteurs=[{
        "id": "var-nom", "mode": "large", "opcode": "data_variable", "params": {"VARIABLE": "nom"}, "spriteName": None,
        "value": INSTRUMENTS[0], "width": 0, "height": 0, "x": 110, "y": 14, "visible": True, "sliderMin": 0, "sliderMax": 100, "isDiscrete": True}])


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "piano.sb3"))
    print("piano.sb3 créé")
