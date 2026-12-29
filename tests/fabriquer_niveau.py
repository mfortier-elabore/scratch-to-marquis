"""Fabrique niveau.sb3 : un niveau en tuiles avec des murs, un trou, un plafond,
des plateformes, les bords du monde et le stylo. Comme temoins.sb3, il est joué
par TurboWarp et par la version pygame."""

from fabriquer_temoins import *
from blocs import tomber

NIVEAU = ["                        f     ",
          "                              ",
          "        ##         ###        ",
          "  c              #            ",
          "        ===      #   c        ",
          "    f       #    #     ==     ",
          "###########m##  ###########99#",
          "###########m##  #############  "]


def tuile(couleur, haut=32, cote=32):
    s = pygame.Surface((cote, cote), pygame.SRCALPHA)
    s.fill(couleur, (0, 0, cote, haut))
    return png(s), cote / 2, cote / 2


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    fond = pygame.Surface((320, 240), pygame.SRCALPHA)
    fond.fill((200, 220, 255))
    p.cible("Stage", [p.costume("ciel", (png(fond), 160, 120)), p.costume("tuile # solide herbe", tuile((40, 160, 60))),
                      p.costume("tuile = plateforme planche", (rectangle(32, 8, (150, 100, 50))[0], 16, 16)),  # rognée, comme après une retouche
                      p.costume("tuile m", tuile((90, 90, 90), 64, 64)),
                      p.costume("tuile f décor fleur", tuile((250, 120, 180), 16)),
                      p.costume("tuile c décor", tuile((255, 255, 255, 128)))],
            variables={"images": 0}, listes={"notes": [], "niveau": NIVEAU}).script(
        40, 40, drapeau(), liste("deletealloflist", "notes"), poser_niveau("niveau", 32), toujours(ajouter("images", 1)))

    h = p.cible("Héros", [p.costume("marche 1", rectangle(20, 24, (220, 60, 60))), p.costume("marche 2", rectangle(26, 28, (220, 90, 60)))],
                x=-140, y=0, variables={"sauts": 0})
    h.script(40, 40, drapeau(), aller(-140, 0), vitesse(0, 0), suivre(), B("pen_clear"), B("pen_setPenColorToColor", COLOR="#8000ff"),
             B("pen_setPenSizeTo", SIZE=3), B("pen_penDown"), toujours(
        si(appuie(1, "gauche"), aller_vers("la gauche", 3.5)),
        si(appuie(1, "droite"), aller_vers("la droite", 3.5)),
        si(ou(appuie(1, "gauche"), appuie(1, "droite")), animer("marche", 10)),
        si(et(appuie(1, "haut"), au_sol()), sauter(10.5), ajouter("sauts", 1)),
        tomber(0.7),
        si(touche("_edge_"), note(colle("bord ", x_de()))),
        si(est_tombe(), note(colle("trou ", x_de())), aller(-140, 0), vitesse(0, 0))))
    h.script(500, 40, drapeau(), toujours(attends(0.5), note(tuile_a(x_de(), moins(y_de(), 20))),
                                          note(B("sensing_touchingcolor", COLOR="#fa78b4")), note(au_sol()), note(camera_x()), note(camera_y())))
    # Vue d'en haut : il rebondit entre les murs, sans gravité.
    m = p.cible("Mouche", [p.costume("m", rectangle(10, 10, (20, 20, 20)))], x=0, y=60)
    m.script(40, 40, drapeau(), aller(100, 100), repeter(70, aller_vers("la droite", 9), aller_vers("le haut", 3)),
             note(x_de()), note(y_de()), repeter(60, aller_vers("la gauche", 50), aller_vers("le bas", 45)), note(x_de()), note(y_de()),
             aller(5000, 5000), note(x_de()), note(y_de()), aller(-5000, -5000), note(x_de()), note(y_de()),
             B("motion_pointindirection", DIRECTION=70), aller(700, 80), repeter(40, avance(14), B("motion_ifonedgebounce")), note(x_de()), note(y_de()),
             B("motion_goto", TO=menu("motion_goto_menu", "TO", "Héros")))
    # Celui-ci part vers le bout du monde avant que le niveau soit posé.
    e = p.cible("Ennemi", [p.costume("e", rectangle(16, 16, (90, 20, 120)))])
    e.script(40, 40, drapeau(), aller(600, 40), toujours(tomber(0.5)))
    p.enregistrer(chemin, 320, 240, cadence=30, extensions=("marquis", "pen"), options={"maxClones": 300, "miscLimits": True, "fencing": True})


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "niveau.sb3"))
