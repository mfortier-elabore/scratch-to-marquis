"""Fabrique musique.sb3 : le rythme des blocs Musique, comparé à TurboWarp."""

from fabriquer_temoins import *


def fabriquer(chemin):
    pygame.init()
    p = Projet()
    chrono = lambda: note(B("sensing_timer"))
    p.cible("Stage", [p.costume("fond", rectangle(480, 360, (255, 255, 255)))], variables={"i": 0}, listes=["notes"]).script(
        40, 40, drapeau(), liste("deletealloflist", "notes"), attends(0.3), tempo(9999), note(B("music_getTempo")),
        B("music_changeTempo", TEMPO=-300), note(B("music_getTempo")), tempo("abc"), note(B("music_getTempo")), tempo(150))
    a = p.cible("Mélodie", [p.costume("a", rectangle(20, 20, (0, 0, 200)))])
    a.script(40, 40, drapeau(), instrument(1), *[note_musique(n, 0.5) for n in (60, 62, 64)], chrono(),
             attends(1), note_musique(67, 1), chrono(), note_musique(plus(60, 12), 0), chrono(),
             instrument(plus(20, 3)), note_musique(200, 0.25), chrono(), note_musique(60, -5), silence(0.5), chrono(),
             repeter(5, note_musique(61, 0.01)), chrono(), B("motion_movesteps", STEPS=10), silence(0), chrono(), repeter(3, silence(0)), chrono())
    b = p.cible("Batterie", [p.costume("b", rectangle(20, 20, (200, 0, 0)))], x=100)
    b.script(40, 40, drapeau(), mettre("i", 0), repeter(12, ajouter("i", 1), tambour(var("i"), 0.25), chrono()),
             tambour(2, 0), chrono(), tambour(40, 0.3), B("music_midiPlayDrumForBeats", DRUM=38, BEATS=0.5), chrono(),
             B("music_midiSetInstrument", INSTRUMENT=57), note_musique(48, 0.2), chrono())
    p.enregistrer(chemin, 480, 360, cadence=30, extensions=("music", "marquis"))


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "musique.sb3"))
