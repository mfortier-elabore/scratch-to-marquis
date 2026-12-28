"""Fabrique camera.sb3 : la caméra, les sprites fixés, les bords du monde, le
stylo, la souris et les couleurs quand le monde défile. Comme temoins.sb3, il
est joué par TurboWarp et par la version pygame."""

from fabriquer_temoins import *


def vers(but): return B("motion_goto", TO=menu("motion_goto_menu", "TO", but))
def distance(but): return B("sensing_distanceto", DISTANCETOMENU=menu("sensing_distancetomenu", "DISTANCETOMENU", but))
def couleur(c): return B("sensing_touchingcolor", COLOR=c)
def souris(axe): return B("sensing_mouse" + axe)


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    fond = pygame.Surface((320, 240), pygame.SRCALPHA)
    fond.fill((200, 220, 255))
    fond.fill((40, 160, 60), (0, 200, 160, 40))
    p.cible("Stage", [p.costume("ciel", (png(fond), 160, 120))], variables={"images": 0}, listes=["notes"]).script(
        40, 40, drapeau(), liste("deletealloflist", "notes"), monde(1000, 400), toujours(ajouter("images", 1)))

    # Il traverse le monde et y laisse un trait; la caméra le suit.
    h = p.cible("Héros", [p.costume("h", rectangle(20, 24, (220, 60, 60)))], x=0, y=-60)
    h.script(40, 40, drapeau(), aller(0, -60), B("motion_pointindirection", DIRECTION=90), suivre(), B("pen_clear"),
             B("pen_setPenColorToColor", COLOR="#8000ff"), B("pen_setPenSizeTo", SIZE=4), B("pen_penDown"),
             repeter(40, avance(9)), B("pen_penUp"), note(camera_x()), note(couleur("#28a03c")),
             B("looks_say", MESSAGE="ici"), repeter(40, avance(9)), note(x_de()), note(touche("_edge_")),
             B("pen_stamp"), B("looks_say", MESSAGE=""),
             repeter(60, avance(-15), B("motion_ifonedgebounce")), note(x_de()), note(camera_x()),
             placer_camera(-1000, 70), note(camera_x()), note(camera_y()), attends(0.3),
             aller(-900, 400), note(x_de()), note(y_de()), monde(10, 10), note(camera_x()), attends(0.2), monde(1000, 400), suivre())
    # Des bornes un peu partout, touchées en passant.
    b = p.cible("Borne", [p.costume("b", rectangle(12, 60, (30, 90, 200)))], variables={"n": 0}, visible=False)
    b.script(40, 40, drapeau(), mettre("n", 0), repeter(9, aller(fois(moins(var("n"), 4), 110), -60), clone(), ajouter("n", 1)))
    b.script(40, 400, B("control_start_as_clone"), B("looks_show"),
             toujours(si(touche("Héros"), note(var("n")), B("looks_seteffectto", {"EFFECT": "GHOST"}, VALUE=50), attends(0.5))))
    b.script(40, 700, B("event_whenthisspriteclicked"), note(colle("borne ", var("n"))))

    # Le score reste à l'écran; le viseur suit la souris, à l'écran lui aussi.
    s = p.cible("Score", [p.costume("s", rectangle(40, 16, (250, 210, 40)))], x=-130, y=100)
    s.script(40, 40, drapeau(), aller(-130, 100), fixer(), attends(1), note(touche("Héros")), note(couleur("#28a03c")),
             aller(-130, -90), note(couleur("#28a03c")), aller(-150, 0), note(touche("_edge_")), aller(500, 0), note(x_de()),
             aller(-130, 100), attends(4), fixer("au monde"), attends(0.2), fixer())
    s.script(400, 40, B("event_whenthisspriteclicked"), note("score cliqué"))
    v = p.cible("Viseur", [p.costume("v", rectangle(6, 6, (0, 0, 0)))])
    v.script(40, 40, drapeau(), fixer(), toujours(vers("_mouse_")))
    v.script(400, 40, drapeau(), attends(0.6), clone(), attends(0.6), B("pen_setPenColorToColor", COLOR="#ff0080"),
             B("pen_setPenSizeTo", SIZE=3), B("pen_penDown"), attends(0.6), B("pen_penUp"))
    v.script(400, 400, B("control_start_as_clone"), aller(100, 50), attends(1), aller(120, 60))
    # Lui vit dans le monde et lit la souris du monde.
    m = p.cible("Mouche", [p.costume("m", rectangle(8, 8, (10, 10, 10)))])
    m.script(40, 40, drapeau(), toujours(vers("_mouse_"), attends(0.4), note(souris("x")), note(touche("_mouse_")), note(distance("Héros"))))
    p.enregistrer(chemin, 320, 240, cadence=30, extensions=("marquis", "pen"), options={"maxClones": 300, "miscLimits": True, "fencing": True})


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "camera.sb3"))
