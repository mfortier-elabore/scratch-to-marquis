"""Prépare l'environnement, traduit un projet .sb3 et le joue.

    python tester.py [mon_jeu.sb3]

Sans projet, joue le Pong d'exemple. Au premier lancement, crée un
environnement Python privé dans .venv et y installe requirements.txt.
Ce fichier n'utilise que la bibliothèque standard : il tourne avant pygame.
"""

import os
import subprocess
import sys

RACINE = os.path.dirname(os.path.abspath(__file__))
VENV = os.path.join(RACINE, ".venv")
PYTHON = os.path.join(VENV, "Scripts", "python.exe") if os.name == "nt" else os.path.join(VENV, "bin", "python")
EXEMPLE = os.path.join(RACINE, "exemples", "pong", "pong.sb3")


def pret():
    """Vrai si l'environnement existe et que pygame s'y charge."""
    if not os.path.exists(PYTHON):
        return False
    return subprocess.call([PYTHON, "-c", "import pygame"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) == 0


def preparer():
    print("Premier lancement : préparation de Python et de pygame.")
    print("Il faut Internet, une seule fois.\n", flush=True)
    # --clear répare aussi un environnement incomplet, ou dont le Python a été désinstallé.
    if subprocess.call([sys.executable, "-m", "venv", "--clear", VENV]):
        sys.exit("\nERREUR : impossible de créer l'environnement Python dans\n" + VENV)
    if subprocess.call([PYTHON, "-m", "pip", "install", "--disable-pip-version-check",
                        "--only-binary", ":all:", "-r", os.path.join(RACINE, "requirements.txt")]):
        sys.exit("\nERREUR : l'installation de pygame a échoué (voir ci-dessus).\n"
                 "Vérifie la connexion Internet, puis relance. Python utilisé : "
                 + sys.version.split()[0])
    if not pret():
        subprocess.call([PYTHON, "-c", "import pygame"])
        sys.exit("\nERREUR : pygame est installé, mais ne se charge pas (voir ci-dessus).")
    print("\nPrêt.\n", flush=True)


def main():
    projet = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else EXEMPLE
    if not projet.lower().endswith(".sb3") or not os.path.isfile(projet):
        sys.exit("ERREUR : ce n'est pas un projet .sb3 :\n" + projet)
    if len(sys.argv) == 1:
        print("Aucun projet reçu : voici le Pong d'exemple.")
        print("Pour jouer un autre projet, glisse son fichier .sb3 sur tester.bat.\n", flush=True)
    if not pret():
        preparer()
    code = subprocess.call([PYTHON, os.path.join(RACINE, "traducteur", "traduire.py"), projet,
                            os.path.join(RACINE, "a-copier-sur-le-pi"), "--jouer"])
    if code:
        sys.exit("\nERREUR : la traduction ou le jeu s'est arrêté (code %d, voir ci-dessus)." % code)


if __name__ == "__main__":
    main()
