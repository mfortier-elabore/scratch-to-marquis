"""De quoi écrire un projet Scratch en Python : images, sons et blocs.

Sert seulement à fabriquer les exemples. Pour jouer ou modifier un exemple,
ouvrir son .sb3 dans TurboWarp.
"""

import base64
import hashlib
import io
import json
import math
import os
import re
import struct
import wave
import zipfile

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame

SANS_LIMITES = {"maxClones": 1e9, "miscLimits": False, "fencing": False}
MANETTE = "https://extensions.turbowarp.org/gamepad.js"
MARQUIS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "extension", "marquis.js")


# ---------------------------------------------------------------- images, sons
def png(surface):
    tampon = io.BytesIO()
    pygame.image.save(surface, tampon, "x.png")
    return tampon.getvalue()


def rectangle(largeur, hauteur, couleur):
    s = pygame.Surface((largeur, hauteur), pygame.SRCALPHA)
    s.fill(couleur)
    return png(s), largeur / 2, hauteur / 2


def texte(lignes):
    """lignes : liste de (texte, taille, couleur)."""
    images = [
        pygame.font.Font(None, taille).render(t, True, couleur)
        for t, taille, couleur in lignes
    ]
    largeur = max(i.get_width() for i in images)
    hauteur = sum(i.get_height() for i in images) + 8 * (len(images) - 1)
    s = pygame.Surface((largeur, hauteur), pygame.SRCALPHA)
    y = 0
    for i in images:
        s.blit(i, ((largeur - i.get_width()) // 2, y))
        y += i.get_height() + 8
    return png(s), largeur / 2, hauteur / 2


def son(frequence, duree, taux=22050):
    tampon = io.BytesIO()
    with wave.open(tampon, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(taux)
        f.writeframes(
            b"".join(
                struct.pack("<h", int(20000 * math.sin(2 * math.pi * frequence * i / taux)))
                for i in range(int(taux * duree))
            )
        )
    return tampon.getvalue(), taux


# ------------------------------------------------------- petit langage de blocs
class B:
    """Un bloc. Les entrées sont des valeurs, d'autres blocs ou des listes de blocs."""

    def __init__(self, opcode, champs=None, mutation=None, **entrees):
        self.opcode, self.champs, self.mutation = opcode, champs or {}, mutation
        self.entrees = entrees


class Menu(B):
    """Un menu déroulant posé dans un bloc."""


BOOLEENS = {"marquis_pythonTest", "operator_gt", "operator_lt", "operator_equals", "operator_and", "operator_or",
            "operator_not", "sensing_touchingobject", "sensing_keypressed",
            "Gamepad_buttonDown", "data_listcontainsitem", "sensing_touchingcolor",
            "sensing_coloristouchingcolor", "sensing_mousedown", "marquis_3dTouche", "marquis_3dAuSol", "operator_contains", "marquis_appuie"}


class Cible:
    def __init__(self, projet):
        self.projet, self.blocs, self.n = projet, {}, 0

    def _id(self):
        self.n += 1
        return "b%d" % self.n

    def script(self, x, y, *blocs):
        premier = self._pile(blocs, None)
        self.blocs[premier].update(topLevel=True, x=x, y=y)

    def ranger(self):
        """Empile les scripts dans une colonne, sans qu'ils se chevauchent."""
        def hauteur(i):
            h = 0
            while i:
                b = self.blocs[i]
                h += 62
                for nom, e in b["inputs"].items():
                    if nom.startswith("SUBSTACK") and isinstance(e[1], str):
                        h += 45 + hauteur(e[1])
                    elif nom == "CONDITION":
                        h += 30
                i = b["next"]
            return h
        y = 40
        for i, b in self.blocs.items():
            if b.get("topLevel"):
                b.update(x=40, y=y)
                y += hauteur(i) + 60

    def _pile(self, blocs, parent):
        ids = []
        for b in blocs:
            i = self._bloc(b, ids[-1] if ids else parent)
            if ids:
                self.blocs[ids[-1]]["next"] = i
            ids.append(i)
        return ids[0]

    def _bloc(self, b, parent):
        i = self._id()
        d = self.blocs[i] = {
            "opcode": b.opcode, "next": None, "parent": parent, "inputs": {},
            "fields": {k: self._champ(k, v) for k, v in b.champs.items()},
            "shadow": isinstance(b, Menu) or b.opcode in (
                "procedures_prototype", "argument_reporter_string_number") and b.mutation is not None,
            "topLevel": False,
        }
        if b.mutation:
            d["mutation"] = b.mutation
        for nom, v in b.entrees.items():
            d["inputs"][nom] = self._entree(nom, v, i)
        return i

    def _champ(self, nom, v):
        if nom == "VARIABLE":
            return [v, self.projet.variables[v]]
        if nom == "LIST":
            return [v, "liste-" + v]
        if nom == "BROADCAST_OPTION":
            return [v, self.projet.message(v)]
        return [v, None]

    def _entree(self, nom, v, i):
        if isinstance(v, (list, tuple)):
            return [2, self._pile(v, i)] if v else [1, None]
        if isinstance(v, Menu) or isinstance(v, B) and v.opcode == "procedures_prototype":
            return [1, self._bloc(v, i)]
        if isinstance(v, B):
            if v.opcode == "variable":
                return [3, [12, v.champs["nom"], self.projet.variables[v.champs["nom"]]], [10, ""]]
            if v.opcode == "liste":
                return [3, [13, v.champs["nom"], "liste-" + v.champs["nom"]], [10, ""]]
            if v.opcode in BOOLEENS:
                return [2, self._bloc(v, i)]
            return [3, self._bloc(v, i), [10, ""]]
        if isinstance(v, str) and re.fullmatch("#[0-9a-f]{6}", v):
            return [1, [9, v]]
        if nom == "BROADCAST_INPUT":
            return [1, [11, v, self.projet.message(v)]]
        return [1, [10 if isinstance(v, str) else 4, str(v)]]


class Projet:
    def __init__(self):
        self.fichiers, self.cibles = {}, []
        self.variables, self.messages = {}, {}

    def cible(self, nom, costumes, sons=(), variables=None, listes=(), **options):
        """La scène d'abord, puis un sprite par appel, de l'arrière vers l'avant.
        listes : des noms, ou {nom: contenu}."""
        self.variables.update({n: "var-" + n for n in variables or {}})
        c = Cible(self)
        self.cibles.append((nom, costumes, list(sons), variables or {}, listes, options, c))
        return c

    def message(self, nom):
        return self.messages.setdefault(nom, "msg-" + nom)

    def _fichier(self, donnees, ext):
        md5 = hashlib.md5(donnees).hexdigest()
        self.fichiers[md5 + "." + ext] = donnees
        return {"assetId": md5, "md5ext": md5 + "." + ext, "dataFormat": ext}

    def costume(self, nom, image):
        donnees, cx, cy = image
        return dict(self._fichier(donnees, "png"), name=nom, bitmapResolution=1,
                    rotationCenterX=cx, rotationCenterY=cy)

    def son(self, nom, donnees):
        octets, taux = donnees
        return dict(self._fichier(octets, "wav"), name=nom, rate=taux,
                    sampleCount=(len(octets) - 44) // 2)

    def enregistrer(self, chemin, largeur, hauteur, cadence=60, extensions=("Gamepad",), moniteurs=(), options=SANS_LIMITES, modeles=None):
        """modeles : {nom: contenu d'un fichier .glb}."""
        reglages = {"framerate": cadence, "runtimeOptions": options or {},
                    "width": largeur, "height": hauteur}
        note = ("Configuration for https://turbowarp.org/\nYou can move, resize, and minimize this comment, "
                "but don't edit it by hand. This comment can be deleted to remove the stored settings.\n"
                + json.dumps(reglages) + " // _twconfig_")
        cibles = []
        if "marquis" in extensions:
            for cible in self.cibles:
                cible[-1].ranger()
        for i, (nom, costumes, sons, variables, listes, o, c) in enumerate(self.cibles):
            d = {"isStage": i == 0, "name": nom,
                 "variables": {self.variables[n]: [n, v] for n, v in variables.items()},
                 "lists": {"liste-" + n: [n, list(listes[n]) if isinstance(listes, dict) else []] for n in listes},
                 "broadcasts": {} if i else {v: k for k, v in self.messages.items()},
                 "blocks": c.blocs, "comments": {}, "currentCostume": 0, "costumes": costumes,
                 "sounds": sons, "volume": 100, "layerOrder": i}
            if i == 0:
                d["comments"] = {"reglages": {"blockId": None, "x": 400, "y": 40, "width": 350, "height": 170,
                                              "minimized": False, "text": note}}
                d.update(tempo=60, videoTransparency=50, videoState="on", textToSpeechLanguage=None)
            else:
                d.update(visible=o.get("visible", True), x=o.get("x", 0), y=o.get("y", 0), size=o.get("size", 100),
                         direction=o.get("direction", 90), draggable=False, rotationStyle=o.get("rotationStyle", "all around"))
            cibles.append(d)
        urls = {"Gamepad": MANETTE} if "Gamepad" in extensions else {}
        if "marquis" in extensions:  # les blocs voyagent avec le projet
            with open(MARQUIS, "rb") as f:
                urls["marquis"] = "data:application/javascript;base64," + base64.b64encode(f.read()).decode()
        projet = {"targets": cibles, "monitors": [
            dict(m, x=m["x"] + (480 - largeur) / 2, y=m["y"] + (360 - hauteur) / 2) for m in moniteurs], "extensions": list(extensions),
                  "extensionURLs": urls,
                  "meta": {"semver": "3.0.0", "vm": "0.2.0", "agent": ""}}
        if modeles:
            projet["extensionStorage"] = {"marquis": {"modeles": {n: base64.b64encode(o).decode() for n, o in modeles.items()}}}
        with zipfile.ZipFile(chemin, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("project.json", json.dumps(projet, ensure_ascii=False))
            for nom, donnees in self.fichiers.items():
                z.writestr(nom, donnees)


# ------------------------------------------------------------ blocs en français
def var(nom): return B("variable", {"nom": nom})
def mettre(nom, v): return B("data_setvariableto", {"VARIABLE": nom}, VALUE=v)
def ajouter(nom, v): return B("data_changevariableby", {"VARIABLE": nom}, VALUE=v)
def plus(a, b): return B("operator_add", NUM1=a, NUM2=b)
def moins(a, b): return B("operator_subtract", NUM1=a, NUM2=b)
def divise(a, b): return B("operator_divide", NUM1=a, NUM2=b)
def reste(a, b): return B("operator_mod", NUM1=a, NUM2=b)
def fois(a, b): return B("operator_multiply", NUM1=a, NUM2=b)
def sup(a, b): return B("operator_gt", OPERAND1=a, OPERAND2=b)
def inf(a, b): return B("operator_lt", OPERAND1=a, OPERAND2=b)
def egal(a, b): return B("operator_equals", OPERAND1=a, OPERAND2=b)
def ou(a, b): return B("operator_or", OPERAND1=a, OPERAND2=b)
def et(a, b): return B("operator_and", OPERAND1=a, OPERAND2=b)
def si(c, *blocs): return B("control_if", CONDITION=c, SUBSTACK=blocs)
def sinon(c, oui, non): return B("control_if_else", CONDITION=c, SUBSTACK=oui, SUBSTACK2=non)
def non(c): return B("operator_not", OPERAND=c)
def repeter(n, *blocs): return B("control_repeat", TIMES=n, SUBSTACK=blocs)
def attendre_que(c): return B("control_wait_until", CONDITION=c)
def toujours(*blocs): return B("control_forever", SUBSTACK=blocs)
def jusqua(c, *blocs): return B("control_repeat_until", CONDITION=c, SUBSTACK=blocs)
def recoit(m): return B("event_whenbroadcastreceived", {"BROADCAST_OPTION": m})
def envoie(m): return B("event_broadcast", BROADCAST_INPUT=m)
def drapeau(): return B("event_whenflagclicked")
def aller(x, y): return B("motion_gotoxy", X=x, Y=y)
def x_de(): return B("motion_xposition")
def y_de(): return B("motion_yposition")
def touche(nom): return B("sensing_touchingobject", TOUCHINGOBJECTMENU=Menu("sensing_touchingobjectmenu", {"TOUCHINGOBJECTMENU": nom}))
def clavier(t): return B("sensing_keypressed", KEY_OPTION=Menu("sensing_keyoptions", {"KEY_OPTION": t}))
def jouer(nom): return B("sound_play", SOUND_MENU=Menu("sound_sounds_menu", {"SOUND_MENU": nom}))
def costume(v): return B("looks_switchcostumeto", COSTUME=v)
def bouton(b, m): return B("Gamepad_buttonDown", b=Menu("Gamepad_menu_buttonMenu", {"buttonMenu": b}), i=Menu("Gamepad_menu_padMenu", {"padMenu": m}))
def axe(a, m): return B("Gamepad_axisValue", b=Menu("Gamepad_menu_axisMenu", {"axisMenu": a}), i=Menu("Gamepad_menu_padMenu", {"padMenu": m}))


# --- blocs Marquis
def vitesse(x, y): return B("marquis_mettreVitesse", X=x, Y=y)
def accelerer(x, y): return B("marquis_ajouterVitesse", X=x, Y=y)
def propulser(v, d): return B("marquis_propulser", V=v, D=d)
def gravite(g): return B("marquis_gravite", G=g)
def bouger(): return B("marquis_bouger")
def rebondir(cote, p=100): return B("marquis_rebondir", {"COTE": cote}, P=p)
def animer(nom, ips): return B("marquis_animer", NOM=nom, IPS=ips)
def animer_une_fois(nom, ips): return B("marquis_animerUneFois", NOM=nom, IPS=ips)
def appuie(joueur, b): return B("marquis_appuie", {"J": str(joueur), "B": b})
def vitesse_x(): return B("marquis_vitesseX")
def vitesse_y(): return B("marquis_vitesseY")
def monde(l, h): return B("marquis_monde", L=l, H=h)
def placer_camera(x, y): return B("marquis_placerCamera", X=x, Y=y)
def suivre(): return B("marquis_suivre")
def fixer(ou="à l'écran"): return B("marquis_fixer", {"OU": ou})
def camera_x(): return B("marquis_cameraX")
def camera_y(): return B("marquis_cameraY")
def temps_de(op, nom, v, temps): return B("music_" + op, **{nom: v, "BEATS": temps})
def note_musique(n, temps): return temps_de("playNoteForBeats", "NOTE", Menu("note", {"NOTE": str(n)}) if isinstance(n, (int, str)) else n, temps)
def tambour(n, temps): return temps_de("playDrumForBeats", "DRUM", Menu("music_menu_DRUM", {"DRUM": str(n)}) if isinstance(n, int) else n, temps)
def silence(temps): return B("music_restForBeats", BEATS=temps)
def instrument(n): return B("music_setInstrument", INSTRUMENT=Menu("music_menu_INSTRUMENT", {"INSTRUMENT": str(n)}) if isinstance(n, int) else n)
def tempo(n): return B("music_setTempo", TEMPO=n)
def poser_niveau(nom, taille): return B("marquis_poserDecor", {"LISTE": nom}, TAILLE=taille)
def aller_vers(cote, pas): return B("marquis_allerDecor", {"COTE": cote}, PAS=pas)
def tomber(g): return B("marquis_tomber", G=g)
def sauter(v): return B("marquis_sauter", V=v)
def au_sol(): return B("marquis_auSol")
def est_tombe(): return B("marquis_estTombe")
def tuile_a(x, y): return B("marquis_tuileA", X=x, Y=y)
def murs(nom, taille): return B("marquis_3dMurs", {"LISTE": nom}, TAILLE=taille)
def voir_en_3d(): return B("marquis_3dVoir")
def marcher(pas, cote="l'avant"): return B("marquis_3dMarcher", {"COTE": cote}, PAS=pas)
def distance_du_mur(): return B("marquis_3dDistance")


# La vraie 3D. Les noms écrits avec « = » sont des menus.
def _bloc3d(opcode, *noms):
    def bloc(*valeurs):
        assert len(valeurs) == len(noms), (opcode, noms, valeurs)
        d = dict(zip(noms, valeurs))
        return B("marquis_3d" + opcode, {n[1:]: v for n, v in d.items() if n[0] == "="}, **{n: v for n, v in d.items() if n[0] != "="})
    return bloc


XYZ = ("X", "Y", "Z")
fond3d = _bloc3d("Fond", "COULEUR")
brouillard3d = _bloc3d("Brouillard", "COULEUR", "D", "F")
ambiante3d = _bloc3d("Ambiante", "COULEUR", "I")
soleil3d = _bloc3d("Soleil", "COULEUR", "I", *XYZ)
lampe3d = _bloc3d("Lampe", "COULEUR", "I", "P")
gravite3d = _bloc3d("Gravite", "G")
duree3d = _bloc3d("Duree")
camera3d = _bloc3d("Camera", *XYZ, "VX", "VY", "VZ")
champ3d = _bloc3d("Champ", "D")
suivre3d = _bloc3d("Suivre", "=MODE", "D", "H")
geometrie3d = _bloc3d("Geometrie", "=FORME", "L", "H", "P")
modele3d = _bloc3d("Modele", "=NOM")
position3d = _bloc3d("Position", *XYZ)
deplacer3d = _bloc3d("Deplacer", *XYZ, "=REPERE")
rotation3d = _bloc3d("Rotation", *XYZ)
tourner3d = _bloc3d("Tourner", "=AXE", "D", "=REPERE")
echelle3d = _bloc3d("Echelle", *XYZ)
regarder3d = _bloc3d("Regarder", "=SPRITE", "=COMMENT")
comme_lui3d = _bloc3d("CommeLui", "=SPRITE")
attacher3d = _bloc3d("Attacher", "=SPRITE")
detacher3d = _bloc3d("Detacher")
valeur3d = _bloc3d("Valeur", "=QUOI")
distance3d = _bloc3d("DistanceVers", "=SPRITE")
couleur3d = _bloc3d("Couleur", "COULEUR")
materiau3d = _bloc3d("Materiau", "R", "M", "O")
emission3d = _bloc3d("Emission", "COULEUR", "I")
shader3d = _bloc3d("Shader", "=NOM")
fragments3d = _bloc3d("ShaderFragments", "CODE")
sommets3d = _bloc3d("ShaderSommets", "CODE")
corps3d = _bloc3d("Corps", "=GENRE", "M", "=ROTATION")
collisionneur3d = _bloc3d("Collisionneur", "=FORME")
surface3d = _bloc3d("Surface", "R", "F")
vitesse3d = _bloc3d("Vitesse", *XYZ)
avancer3d = _bloc3d("Avancer", "V")
sauter3d = _bloc3d("Sauter", "V")
impulsion3d = _bloc3d("Impulsion", *XYZ, "=REPERE")
force3d = _bloc3d("Force", *XYZ, "=REPERE")
exploser3d = _bloc3d("Exploser", "F", "R")
touche3d = _bloc3d("Touche", "=SPRITE")
au_sol3d = _bloc3d("AuSol")
animer3d = _bloc3d("Animer", "=QUOI", *XYZ, "S", "=COURBE")
animation3d = _bloc3d("Animation", "NOM", "=COMMENT", "F")
particules3d = _bloc3d("Particules", "N", "COULEUR", "T", "V", "S")
jet3d = _bloc3d("Jet", *XYZ, "A", "G", "=MELANGE")
son3d = _bloc3d("Son", "P")


def python(code): return B("marquis_python", CODE=code)
def valeur_python(code): return B("marquis_pythonValeur", CODE=code)
def test_python(code): return B("marquis_pythonTest", CODE=code)


def definir(modele, *noms, rapide=False):
    """La tête d'un bloc personnalisé, et la fonction qui l'appelle. `modele`
    contient un %s par nombre ou texte. rapide = sans rafraîchir l'écran."""
    ids = ["arg-" + n for n in noms]
    commun = {"tagName": "mutation", "children": [], "proccode": modele,
              "argumentids": json.dumps(ids), "warp": "true" if rapide else "false"}
    prototype = B("procedures_prototype", mutation=dict(
        commun, argumentnames=json.dumps(noms, ensure_ascii=False), argumentdefaults=json.dumps([""] * len(noms))),
        **{i: Menu("argument_reporter_string_number", {"VALUE": n}) for i, n in zip(ids, noms)})
    return (B("procedures_definition", custom_block=prototype),
            lambda *valeurs: B("procedures_call", mutation=commun, **dict(zip(ids, valeurs))))


def parametre(nom): return B("argument_reporter_string_number", {"VALUE": nom})
