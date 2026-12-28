"""Fabrique temoins.sb3 : un projet qui passe par tous les blocs de base et
note leurs résultats dans des variables et des listes.

La même partie est jouée par TurboWarp (jouer_turbowarp.mjs) et par la version
pygame : voir test_blocs.py.
"""

import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(ICI), "exemples"))
from blocs import *


def menu(opcode, champ, v): return Menu(opcode, {champ: v})
def note(v): return B("data_addtolist", {"LIST": "notes"}, ITEM=v)
def maths(op, v): return B("operator_mathop", {"OPERATOR": op}, NUM=v)
def colle(a, b): return B("operator_join", STRING1=a, STRING2=b)
def attends(s): return B("control_wait", DURATION=s)
def tourne(n): return B("motion_turnright", DEGREES=n)
def avance(n): return B("motion_movesteps", STEPS=n)
def clone(nom="_myself_"): return B("control_create_clone_of", CLONE_OPTION=menu("control_create_clone_of_menu", "CLONE_OPTION", nom))
def stop(quoi): return B("control_stop", {"STOP_OPTION": quoi}, mutation={"tagName": "mutation", "children": [], "hasnext": "true" if "other" in quoi else "false"})
def effet(nom, v): return B("looks_seteffectto", {"EFFECT": nom}, VALUE=v)
def liste(op, nom="valeurs", **e): return B("data_" + op, {"LIST": nom}, **e)
def de(quoi, nom): return B("sensing_of", {"PROPERTY": quoi}, OBJECT=menu("sensing_of_object_menu", "OBJECT", nom))
def param_stylo(op, nom, v): return B("pen_%s" % op, COLOR_PARAM=menu("pen_menu_colorParam", "colorParam", nom), VALUE=v)


def forme(l, h, points, couleur):
    s = pygame.Surface((l, h), pygame.SRCALPHA)
    pygame.draw.polygon(s, couleur, points)
    return png(s), l / 2, h / 2


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    fleche = forme(40, 30, [(0, 0), (39, 15), (0, 29), (10, 15)], (255, 140, 26))
    boite = forme(24, 24, [(0, 0), (23, 0), (23, 23), (0, 23)], (76, 151, 255))
    scene = p.cible("Stage", [p.costume("clair", rectangle(480, 360, (255, 255, 255))),
                              p.costume("bleu", rectangle(480, 360, (120, 200, 255)))],
                    [p.son("bip", son(440, 0.1))],
                    {"compte": 0, "i": 0, "total": 0, "reçu": 0, "zéro": 0, "mot": "Bonjour"}, ["notes", "valeurs"])
    scene.script(0, 0, B("event_whenbackdropswitchesto", {"BACKDROP": "bleu"}),
                 note("fond bleu"), attends(0.2), note("fin du fond"))
    scene.script(0, 200, B("event_whengreaterthan", {"WHENGREATERTHANMENU": "TIMER"}, VALUE=1.5), note("chrono"))

    # --- calculs, textes et listes : tout est noté dès la première image
    calcul = p.cible("Calcul", [p.costume("boite", boite)], variables={"local": 7}, x=-200, y=-150)
    calculs = [maths(op, v) for op, v in (
        ("abs", -3.5), ("floor", -2.5), ("ceiling", -2.5), ("sqrt", 2), ("sin", 30), ("cos", 60), ("tan", 45),
        ("tan", 90), ("asin", 0.5), ("acos", 0.5), ("atan", 1), ("ln", 10), ("log", 1000), ("e ^", 2), ("10 ^", 3))]
    calculs += [
        divise(1, 0), divise(-1, var("zéro")), divise(0, 0), reste(-7, 3), reste(7, -3), reste(5.5, 2),
        fois(3, divise(1, 3)), fois(7, reste(9, 4)), moins(1, moins(2, 3)), plus("abc", 4), plus("0x10", 1),
        plus(" 12 ", ".5"), plus(0.1, 0.2), fois(1000000, 1000000000000000000), divise(1, 10000000),
        B("operator_round", NUM=2.5), B("operator_round", NUM=-2.5), B("operator_round", NUM=-0.4),
        colle("a", divise(1, 3)), colle(1.0, 2.5), colle(egal("A", "a"), sup("10", "9")),
        egal("abc", "ABD"), inf("abc", "abd"), egal("1.0", 1), egal("", 0), sup("a", 5), egal(" ", 0),
        B("operator_letter_of", LETTER=2, STRING=var("mot")), B("operator_letter_of", LETTER=99, STRING="abc"),
        B("operator_length", STRING=colle(var("mot"), " toi")), B("operator_contains", STRING1="Pomme", STRING2="MM"),
        non(ou(egal(1, 2), et(egal(1, 1), egal(2, 3)))),
        B("operator_random", FROM=1, TO=6), B("operator_random", FROM=1, TO="2.0"), B("operator_random", FROM=5, TO=-5),
        de("x position", "Mobile"), de("costume name", "Mobile"), de("local", "Calcul"), de("backdrop name", "_stage_"),
        de("compte", "_stage_"), de("size", "Mobile")]
    tete, somme = definir("somme jusqu'à %s", "n")
    calcul.script(0, 0, tete, si(sup(parametre("n"), 0), ajouter("total", parametre("n")), somme(moins(parametre("n"), 1))))
    tete, vite = definir("vite %s", "class", rapide=True)
    calcul.script(0, 200, tete,
                  repeter(parametre("class"), ajouter("compte", 1), B("motion_changexby", DX=1)),
                  jusqua(sup(var("compte"), 49), ajouter("compte", 1)), somme(10))
    calcul.script(300, 0, drapeau(), liste("deletealloflist", "notes"), liste("deletealloflist"),
                  mettre("compte", 0), mettre("total", 0), *[note(c) for c in calculs])
    calcul.script(300, 900, drapeau(), attends(0.1),
                  *[liste("addtolist", ITEM=v) for v in ("un", 2, "trois", "quatre", 5)],
                  liste("insertatlist", ITEM="zéro", INDEX=1), liste("insertatlist", ITEM="fin", INDEX="last"),
                  liste("insertatlist", ITEM="rien", INDEX=99), liste("replaceitemoflist", ITEM="TROIS", INDEX=4),
                  liste("deleteoflist", INDEX=2), liste("deleteoflist", INDEX="last"), liste("deleteoflist", INDEX=0),
                  note(liste("itemoflist", INDEX="last")), note(liste("itemoflist", INDEX=77)),
                  note(liste("itemoflist", INDEX="random")), note(liste("itemnumoflist", ITEM="trois")),
                  note(liste("lengthoflist")), si(liste("listcontainsitem", ITEM="QUATRE"), note("trouvé")),
                  note(B("liste", {"nom": "valeurs"})),
                  vite(20), note(var("compte")), note(var("total")), somme(4), note(var("total")),
                  B("control_for_each", {"VARIABLE": "i"}, VALUE=3, SUBSTACK=[note(var("i"))]),
                  B("control_while", CONDITION=inf(var("i"), 6), SUBSTACK=[ajouter("i", 1)]), note(var("i")),
                  B("event_broadcastandwait", BROADCAST_INPUT="va"), note("va fini"),
                  B("looks_switchbackdroptoandwait", BACKDROP=menu("looks_backdrops", "BACKDROP", "bleu")),
                  note("fond fini"), B("looks_nextbackdrop"), note(de("backdrop #", "_stage_")),
                  B("looks_switchbackdropto", BACKDROP=menu("looks_backdrops", "BACKDROP", "previous backdrop")),
                  note(B("looks_backdropnumbername", {"NUMBER_NAME": "name"})), B("sensing_resettimer"),
                  note(sup(0.01, B("sensing_timer"))), stop("other scripts in sprite"), note("encore là"), stop("this script"))
    calcul.script(700, 0, drapeau(), toujours(ajouter("local", 1)))

    # --- mouvement, bords et direction
    mobile = p.cible("Mobile", [p.costume("fleche", fleche), p.costume("boite", boite)], size=80, x=30, y=20)
    mobile.script(0, 0, drapeau(), aller(30, 20), B("motion_pointindirection", DIRECTION=70), B("looks_setsizeto", SIZE=80),
                  repeter(150, avance(9), B("motion_ifonedgebounce")),
                  B("motion_setrotationstyle", {"STYLE": "left-right"}),
                  repeter(60, avance(9), B("motion_ifonedgebounce"), si(touche("_edge_"), ajouter("reçu", 1))),
                  B("motion_setrotationstyle", {"STYLE": "don't rotate"}),
                  B("motion_glidesecstoxy", SECS=0.5, X=-100, Y=50),
                  B("motion_pointtowards", TOWARDS=menu("motion_pointtowards_menu", "TOWARDS", "Calcul")),
                  B("motion_glideto", SECS=0.3, TO=menu("motion_glideto_menu", "TO", "Calcul")),
                  B("motion_turnleft", DEGREES=400), aller(1000, 1000), note(x_de()), note(y_de()),
                  B("motion_goto", TO=menu("motion_goto_menu", "TO", "_random_")),
                  B("motion_pointtowards", TOWARDS=menu("motion_pointtowards_menu", "TOWARDS", "_mouse_")),
                  B("looks_setsizeto", SIZE=1), note(B("looks_size")), B("looks_setsizeto", SIZE=100000), note(B("looks_size")),
                  B("looks_setsizeto", SIZE=100), costume("boite"), B("looks_nextcostume"), B("looks_nextcostume"),
                  note(B("looks_costumenumbername", {"NUMBER_NAME": "number"})), costume(plus(0, 4)), costume("3"),
                  costume("inconnu"), note(B("sensing_distanceto", DISTANCETOMENU=menu("sensing_distancetomenu", "DISTANCETOMENU", "Calcul"))))
    mobile.script(0, 900, recoit("va"), attends(0.15), note("message reçu"))
    mobile.script(300, 900, B("event_whenthisspriteclicked"), note("clic"))
    mobile.script(300, 1100, B("event_whenkeypressed", {"KEY_OPTION": "space"}), note("espace"), attends(0.2), note("espace fini"))
    mobile.script(300, 1300, B("event_whenkeypressed", {"KEY_OPTION": "any"}), note("touche"))

    # --- clones, plans et contacts
    p.cible("Repère", [p.costume("fleche", forme(40, 30, [(0, 0), (39, 15), (0, 29), (10, 15)], (30, 180, 60)))], x=-72, y=-50)
    grappe = p.cible("Grappe", [p.costume("boite", boite)], variables={"rang": 0}, x=-150, y=100)
    grappe.script(0, 0, drapeau(), B("looks_show"), mettre("rang", 0), attends(0.3),
                  repeter(6, ajouter("rang", 1), B("motion_changexby", DX=30), clone()),
                  B("looks_gotofrontback", {"FRONT_BACK": "front"}), attends(0.2),
                  B("looks_goforwardbackwardlayers", {"FORWARD_BACKWARD": "backward"}, NUM=3), attends(1), clone("Calcul"))
    grappe.script(300, 0, B("control_start_as_clone"),
                  # droits pendant les mesures : au bord d'une forme tournée, un pixel peut différer
                  repeter(20, B("motion_changeyby", DY=-5), tourne(plus(10, var("rang")))),
                  B("motion_pointindirection", DIRECTION=90),
                  repeter(20, B("motion_changeyby", DY=-5),
                          si(touche("Mobile"), ajouter("compte", 1)),
                          si(B("sensing_touchingcolor", COLOR="#1eb43c"), ajouter("reçu", 1)),
                          si(B("sensing_coloristouchingcolor", COLOR="#4c97ff", COLOR2="#1eb43c"), ajouter("total", 1))),
                  sinon(egal(reste(var("rang"), 2), 0), [B("control_delete_this_clone")],
                        [B("looks_gotofrontback", {"FRONT_BACK": "back"})]))
    calcul.script(700, 300, B("control_start_as_clone"), aller(0, 0), note("clone de Calcul"), note(var("local")))

    # --- stylo, effets et bulles : à regarder sur les photos
    dessin = p.cible("Dessin", [p.costume("fleche", fleche)], x=-200, y=0)
    crayon = lambda c, t: [B("pen_setPenColorToColor", COLOR=c), B("pen_setPenSizeTo", SIZE=t)]
    dessin.script(0, 0, drapeau(), B("pen_penUp"), B("pen_clear"), aller(-220, 150),
                  *crayon("#ff0000", 1), B("pen_penDown"), aller(-120, 150), aller(-120, 120), B("pen_penUp"),
                  *crayon("#00aa00", 6), aller(-220, 100), B("pen_penDown"), aller(-150, 130), B("pen_penUp"),
                  *crayon("#0000ff", 30), param_stylo("setPenColorParamTo", "transparency", 50),
                  aller(-200, 60), B("pen_penDown"), aller(-130, 60), B("pen_penUp"),
                  *crayon("#ff0000", 5), aller(-220, 20), B("pen_penDown"),
                  repeter(20, B("motion_changexby", DX=5), param_stylo("changePenColorParamBy", "color", 5),
                          B("pen_changePenSizeBy", SIZE=1)), B("pen_penUp"),
                  *[b for i, (e, v) in enumerate((("COLOR", 50), ("BRIGHTNESS", 40), ("GHOST", 50), ("PIXELATE", 60),
                                                  ("MOSAIC", 20), ("WHIRL", 200), ("FISHEYE", 80)))
                    for b in (aller(-210 + 50 * i, -60), B("looks_cleargraphiceffects"), effet(e, v), B("pen_stamp"))],
                  B("looks_cleargraphiceffects"), tourne(45), aller(-200, -110), B("pen_stamp"),
                  B("looks_say", MESSAGE=divise(10, 3)), attends(0.5),
                  B("looks_sayforsecs", MESSAGE="Une longue phrase qui prend plus d'une ligne dans la bulle.", SECS=0.5),
                  B("looks_think", MESSAGE="hmm"), attends(0.3), B("looks_say", MESSAGE=""))
    p.enregistrer(chemin, 480, 360, 30, extensions=["pen"], options=None)


if __name__ == "__main__":
    fabriquer(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ICI, "temoins.sb3"))
