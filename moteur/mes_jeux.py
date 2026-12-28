"""Mes jeux : le menu commun des jeux du dossier ports du RetroPie.

Il montre les jeux de Marquis et les autres jeux en Python, avec une image de la
dernière partie. A ou Start lance un jeu, et le menu revient quand il finit.
"""

import glob
import json
import os
import re
import subprocess
import sys

import marquis
import pygame

ICI = os.path.dirname(os.path.abspath(__file__))
PORTS = os.path.dirname(ICI)
MEMOIRE = os.path.join(ICI, "dernier.json")
LARGEUR, HAUTEUR, COLONNES = 640, 360, 3
CASE, VIGNETTE = (196, 150), (180, 118)
FOND, PALE, ACCENT = (38, 26, 52), (232, 224, 240), (255, 170, 60)


def surface(png):
    """Le nombre de pixels d'une image, lu dans son en-tête."""
    with open(png, "rb") as f:
        debut = f.read(24)
    return int.from_bytes(debut[16:20], "big") * int.from_bytes(debut[20:24], "big")


class Entree:
    """Un jeu : son lanceur .sh et, si c'en est un de Marquis, son dossier."""

    def __init__(self, lanceur):
        self.lanceur, self.nom = lanceur, os.path.basename(lanceur)[:-3]
        self.dossier = os.path.join(PORTS, self.nom)
        # GalacticPongLauncher devient « Galactic Pong ».
        self.titre = re.sub(r"[_-]+|(?<=[a-z])(?=[A-Z])", " ", self.nom).strip()
        self.titre = re.sub(r"(?i) launcher$", "", self.titre)
        self.titre = self.titre[:1].upper() + self.titre[1:]
        self._image = None

    def image(self):
        """La dernière partie, sinon l'arrière-plan du jeu, sinon son initiale."""
        if self._image is None:
            fond = pygame.Surface(VIGNETTE)
            for chemin in [os.path.join(self.dossier, "vignette.png")] + sorted(
                    glob.glob(os.path.join(self.dossier, "images", "*.png")), key=surface, reverse=True)[:1]:
                try:
                    source = pygame.image.load(chemin).convert_alpha()
                except (OSError, pygame.error):
                    continue
                k = min(VIGNETTE[0] / source.get_width(), VIGNETTE[1] / source.get_height())
                source = pygame.transform.smoothscale(source, [max(1, round(t * k)) for t in source.get_size()])
                fond.blit(source, source.get_rect(center=fond.get_rect().center))
                break
            else:
                couleur = pygame.Color(0)
                couleur.hsva = sum(map(ord, self.nom)) * 47 % 360, 55, 60, 100
                fond.fill(couleur)
                lettre = marquis._police(90).render(self.titre[:1], True, PALE)
                fond.blit(lettre, lettre.get_rect(center=fond.get_rect().center))
            self._image = fond
        return self._image


def trouver_jeux():
    """Les lanceurs qui démarrent du Python, sans celui de ce menu."""
    jeux = []
    for lanceur in glob.glob(os.path.join(PORTS, "*.sh")):
        nom = os.path.basename(lanceur)[:-3]
        if nom == os.path.basename(ICI):
            continue
        try:
            with open(lanceur, encoding="utf-8", errors="replace") as f:
                contenu = f.read(5000)
        except OSError:
            continue
        if "# Lanceur RetroPie. En cas" in contenu or re.search(r"^[^#\n]*(python|\.py\b)", contenu, re.M):
            jeux.append(Entree(lanceur))
    return sorted(jeux, key=lambda j: j.titre.lower())


class Menu:
    def __init__(self):
        self.jeux, self.choix, self.haut = trouver_jeux(), 0, 0
        self.jeu = marquis.Jeu()  # seulement pour lire les manettes comme dans les jeux
        self.tenus, self.reveil, self.pret = set(), 0, False
        try:
            with open(MEMOIRE, encoding="utf-8") as f:
                dernier = json.load(f)
            self.choix = [j.nom for j in self.jeux].index(dernier)
        except (OSError, ValueError):
            pass

    def ouvrir(self):
        pygame.init()
        self.ecran = pygame.display.set_mode((LARGEUR, HAUTEUR), pygame.SCALED | pygame.RESIZABLE)
        pygame.display.set_caption("Mes jeux")
        pygame.mouse.set_visible(False)
        self.montre, self.pret = pygame.time.Clock(), False  # attend que les boutons soient relâchés

    def appuis(self):
        """Ce qui vient d'être enfoncé, avec répétition des directions."""
        self.jeu._touches = pygame.key.get_pressed()
        noms = ("haut", "bas", "gauche", "droite", "A", "Start", "Select", "B")
        joueurs = [self.jeu.joueur(i + 1) for i in range(max(1, len(self.jeu._appareils)))]
        tenus = {n for n in noms if any(j.manette_appuie(n) for j in joueurs) or joueurs[0].appuie(n)}
        if self.jeu.clavier("espace"):
            tenus.add("A")
        if not self.pret:
            self.pret = not tenus
            self.tenus = tenus
            return set()
        maintenant, nouveaux = pygame.time.get_ticks(), tenus - self.tenus
        if {"Select", "Start"} <= tenus:
            return {"quitter"}
        if nouveaux:
            self.reveil = maintenant + 400
        elif tenus and maintenant >= self.reveil:
            nouveaux, self.reveil = tenus & {"haut", "bas", "gauche", "droite"}, maintenant + 130
        self.tenus = tenus
        return nouveaux

    def choisir(self):
        """Laisse choisir un jeu. Renvoie None pour quitter."""
        a_dessiner, depuis = True, None
        while True:
            for e in pygame.event.get():
                if e.type == pygame.QUIT or e.type == pygame.KEYDOWN and e.key == pygame.K_ESCAPE:
                    return None
                if e.type in (pygame.JOYDEVICEADDED, pygame.JOYDEVICEREMOVED):
                    self.jeu._trouver_manettes()
                a_dessiner = a_dessiner or e.type in (pygame.WINDOWEXPOSED if hasattr(pygame, "WINDOWEXPOSED") else -1,
                                                      pygame.VIDEOEXPOSE)
            appuis = self.appuis()
            if "quitter" in appuis:
                return None
            pas = ("droite" in appuis) - ("gauche" in appuis) + COLONNES * (("bas" in appuis) - ("haut" in appuis))
            if pas and self.jeux:
                suivant = self.choix + pas
                if abs(pas) == COLONNES and suivant >= len(self.jeux) and self.choix // COLONNES < (len(self.jeux) - 1) // COLONNES:
                    suivant = len(self.jeux) - 1  # la dernière rangée n'est pas pleine
                if 0 <= suivant < len(self.jeux):
                    self.choix, a_dessiner = suivant, True
            # Start est lu quand on le relâche, pour laisser le temps d'ajouter Select.
            if "Start" in appuis:
                depuis = True
            if self.jeux and ("A" in appuis or depuis and "Start" not in self.tenus):
                return self.jeux[self.choix]
            if a_dessiner:
                self.dessiner()
                a_dessiner = False
            self.montre.tick(30)

    def dessiner(self):
        e = self.ecran
        e.fill(FOND)
        titre = marquis._police(38).render("Mes jeux", True, PALE)
        e.blit(titre, (26, 12))
        aide = marquis._police(18).render("A : jouer     Select + Start : quitter", True, (165, 150, 185))
        e.blit(aide, (LARGEUR - aide.get_width() - 26, 22))
        if not self.jeux:
            vide = marquis._police(26).render("Aucun jeu pour l'instant.", True, PALE)
            e.blit(vide, vide.get_rect(center=(LARGEUR // 2, HAUTEUR // 2)))
        rangee = self.choix // COLONNES
        self.haut = min(max(self.haut, rangee - 1), rangee)
        for i, j in enumerate(self.jeux):
            x = 26 + i % COLONNES * CASE[0]
            y = 52 + (i // COLONNES - self.haut) * CASE[1]
            if not 0 <= y - 52 < 2 * CASE[1]:
                continue
            if i == self.choix:
                pygame.draw.rect(e, ACCENT, (x - 4, y - 4, VIGNETTE[0] + 8, VIGNETTE[1] + 28), border_radius=6)
            e.blit(j.image(), (x, y))
            nom, police = j.titre, marquis._police(20)
            while police.size(nom)[0] > VIGNETTE[0] and len(nom) > 4:
                nom = nom[:-2].rstrip() + "…"
            t = police.render(nom, True, FOND if i == self.choix else PALE)
            e.blit(t, (x + (VIGNETTE[0] - t.get_width()) // 2, y + VIGNETTE[1] + 5))
        for bas, sens in ((False, -1), (True, 1)):  # d'autres jeux plus haut ou plus bas
            reste = (len(self.jeux) - 1) // COLONNES - self.haut - 1 if bas else self.haut
            if reste > 0:
                y = HAUTEUR - 6 if bas else 44
                pygame.draw.polygon(e, ACCENT, [(LARGEUR - 16, y), (LARGEUR - 23, y - 7 * sens), (LARGEUR - 9, y - 7 * sens)])
        pygame.display.flip()

    def jouer(self, entree):
        """Ferme l'écran, laisse la place au jeu, puis revient."""
        try:
            with open(MEMOIRE, "w", encoding="utf-8") as f:
                json.dump(entree.nom, f)
        except OSError:
            pass
        self.ecran.fill(FOND)
        t = marquis._police(30).render(entree.titre + "…", True, PALE)
        self.ecran.blit(t, t.get_rect(center=(LARGEUR // 2, HAUTEUR // 2)))
        pygame.display.flip()
        self.jeu._appareils = []
        marquis.fermer()
        print("Jeu :", entree.nom, flush=True)
        try:
            terminal = open("/dev/tty", "r+b", buffering=0)  # un jeu qui échoue y montre pourquoi
        except OSError:
            terminal = None
        code = subprocess.call(["bash", entree.lanceur], cwd=PORTS, stdin=terminal, stdout=terminal, stderr=terminal)
        print("Fin :", entree.nom, code, flush=True)
        if terminal:
            terminal.close()
        entree._image = None  # la partie a pu changer sa vignette


def main():
    menu = Menu()
    menu.ouvrir()
    menu.jeu._trouver_manettes()
    while True:
        entree = menu.choisir()
        if entree is None:
            break
        menu.jouer(entree)
        menu.ouvrir()
        menu.jeu._trouver_manettes()
    marquis.fermer()


if __name__ == "__main__":
    sys.exit(main())
