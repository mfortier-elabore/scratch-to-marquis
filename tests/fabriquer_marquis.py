"""Fabrique marquis.sb3 : tous les blocs Marquis, y compris les valeurs bizarres.
Comme temoins.sb3, il est joué par TurboWarp et par la version pygame."""

from fabriquer_temoins import *


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    couleurs = [(220, 60, 60), (60, 180, 60), (60, 60, 220), (220, 200, 40)]
    cases = [("%s %d" % (nom, i + 1), rectangle(12 + 2 * i, 10, couleurs[i])) for nom, n in (("marche", 4), ("saute", 3)) for i in range(n)]
    p.cible("Stage", [p.costume("ciel %d" % (i + 1), rectangle(320, 240, c)) for i, c in enumerate(((200, 220, 255), (180, 200, 240)))],
            variables={"images": 0}, listes=["notes"]).script(
        40, 40, drapeau(), liste("deletealloflist", "notes"), animer("ciel", 3), vitesse(4, 4), bouger(), attends(2), animer("rien", 3))

    # Une balle qui rebondit partout, en perdant de l'élan en bas.
    b = p.cible("Balle", [p.costume(n, i) for n, i in cases], x=-100, y=80)
    b.script(40, 40, drapeau(), aller(-100, 80), vitesse(3, 0), animer("marche", 8),
             toujours(gravite(0.4), bouger(),
                      si(inf(y_de(), -100), B("motion_sety", Y=-100), rebondir("haut", 90)),
                      si(sup(y_de(), 100), rebondir("bas")),
                      si(sup(x_de(), 140), rebondir("gauche", 100), note(vitesse_x())),
                      si(inf(x_de(), -140), rebondir("droite", 50), note(vitesse_y()))))
    b.script(420, 40, drapeau(), attends(1), animer_une_fois("saute", 6), note("sauté"), attends(0.5),
             animer("marche", 200), attends(0.5), animer("marche", 0), attends(0.3), animer("saute", "abc"), attends(0.3),
             animer("pas là", 5), animer_une_fois("pas là", 5), animer_une_fois("marche", 0), note(B("looks_costumenumbername", {"NUMBER_NAME": "name"})),
             animer("marche", 5), attends(0.4), animer("marche", 5), attends(0.4), animer("marche", 10), attends(1),
             animer_une_fois("saute 2", 5), note("fin"))
    b.script(420, 500, recoit("autre"), animer_une_fois("marche", 4), note("autre fini"))
    b.script(420, 700, drapeau(), attends(1.2), envoie("autre"))

    # Des clones qui partent en éventail avec la vitesse reçue de l'original.
    e = p.cible("Étincelle", [p.costume(n, i) for n, i in cases], variables={"n": 0}, x=0, y=0, visible=False)
    e.script(40, 40, drapeau(), aller(0, 0), mettre("n", 0), attends(0.5), animer("saute", 7),
             repeter(12, propulser(4, fois(var("n"), 30)), accelerer("0.5", "1"), clone(), ajouter("n", 1), attends(0.1)),
             vitesse("x", ""), note(vitesse_x()), note(vitesse_y()), note(plus(vitesse_x(), 1)),
             propulser("5", "90"), note(vitesse_x()), note(vitesse_y()))
    e.script(40, 500, B("control_start_as_clone"), B("looks_show"),
             repeter(25, bouger(), accelerer(0, "-0.2")), si(sup(vitesse_x(), 0), note(vitesse_y())),
             B("control_delete_this_clone"))

    # Deux joueurs aux manettes (ici, le clavier).
    for j, x in ((1, -60), (2, 60)):
        s = p.cible("Joueur %d" % j, [p.costume("j", rectangle(10, 10, couleurs[j]))], variables={"appuis": 0}, x=x)
        s.script(40, 40, drapeau(), aller(x, 0), mettre("appuis", 0), toujours(
            vitesse(0, 0),
            *[si(appuie(j, sens), accelerer(dx, dy)) for sens, dx, dy in (("gauche", -2, 0), ("droite", 2, 0), ("haut", 0, 2), ("bas", 0, -2))],
            *[si(appuie(j, bt), ajouter("appuis", 10 ** i)) for i, bt in enumerate(("A", "B", "X", "Y", "L", "R", "Start", "Select"))],
            si(appuie(3, "A"), note("trois")),
            bouger()))
    p.enregistrer(chemin, 320, 240, cadence=30, extensions=("marquis",))


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "marquis.sb3"))
