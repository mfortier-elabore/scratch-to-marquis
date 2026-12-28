"""Fabrique pong.sb3, un petit Pong à deux joueurs entièrement en blocs.

Le fichier produit s'ouvre et se modifie dans TurboWarp comme n'importe quel
projet. Ce script ne sert qu'à le recréer à partir de zéro.

    python exemples/pong/fabriquer_pong.py
"""

import hashlib
import io
import json
import math
import os
import struct
import wave
import zipfile

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame

ICI = os.path.dirname(os.path.abspath(__file__))
LARGEUR, HAUTEUR = 320, 240
MANETTE = "https://extensions.turbowarp.org/gamepad.js"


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


BOOLEENS = {"operator_gt", "operator_lt", "operator_equals", "operator_and", "operator_or",
            "operator_not", "sensing_touchingobject", "sensing_keypressed",
            "Gamepad_buttonDown"}


class Cible:
    def __init__(self, projet):
        self.projet, self.blocs, self.n = projet, {}, 0

    def _id(self):
        self.n += 1
        return "b%d" % self.n

    def script(self, x, y, *blocs):
        premier = self._pile(blocs, None)
        self.blocs[premier].update(topLevel=True, x=x, y=y)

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
        if nom == "BROADCAST_OPTION":
            return [v, self.projet.message(v)]
        return [v, None]

    def _entree(self, nom, v, i):
        if isinstance(v, (list, tuple)):
            return [2, self._pile(v, i)]
        if isinstance(v, Menu) or isinstance(v, B) and v.opcode == "procedures_prototype":
            return [1, self._bloc(v, i)]
        if isinstance(v, B):
            if v.opcode == "variable":
                return [3, [12, v.champs["nom"], self.projet.variables[v.champs["nom"]]], [10, ""]]
            if v.opcode in BOOLEENS:
                return [2, self._bloc(v, i)]
            return [3, self._bloc(v, i), [10, ""]]
        if nom == "BROADCAST_INPUT":
            return [1, [11, v, self.projet.message(v)]]
        return [1, [10 if isinstance(v, str) else 4, str(v)]]


class Projet:
    def __init__(self):
        self.fichiers, self.cibles = {}, []
        self.variables, self.messages = {}, {}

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


# ------------------------------------------------------------ blocs en français
def var(nom): return B("variable", {"nom": nom})
def mettre(nom, v): return B("data_setvariableto", {"VARIABLE": nom}, VALUE=v)
def ajouter(nom, v): return B("data_changevariableby", {"VARIABLE": nom}, VALUE=v)
def plus(a, b): return B("operator_add", NUM1=a, NUM2=b)
def moins(a, b): return B("operator_subtract", NUM1=a, NUM2=b)
def fois(a, b): return B("operator_multiply", NUM1=a, NUM2=b)
def sup(a, b): return B("operator_gt", OPERAND1=a, OPERAND2=b)
def inf(a, b): return B("operator_lt", OPERAND1=a, OPERAND2=b)
def egal(a, b): return B("operator_equals", OPERAND1=a, OPERAND2=b)
def ou(a, b): return B("operator_or", OPERAND1=a, OPERAND2=b)
def et(a, b): return B("operator_and", OPERAND1=a, OPERAND2=b)
def si(c, *blocs): return B("control_if", CONDITION=c, SUBSTACK=blocs)
def toujours(*blocs): return B("control_forever", SUBSTACK=blocs)
def jusqua(c, *blocs): return B("control_repeat_until", CONDITION=c, SUBSTACK=blocs)
def recoit(m): return B("event_whenbroadcastreceived", {"BROADCAST_OPTION": m})
def envoie(m): return B("event_broadcast", BROADCAST_INPUT=m)
def aller(x, y): return B("motion_gotoxy", X=x, Y=y)
def x_de(): return B("motion_xposition")
def y_de(): return B("motion_yposition")
def touche(nom): return B("sensing_touchingobject", TOUCHINGOBJECTMENU=Menu("sensing_touchingobjectmenu", {"TOUCHINGOBJECTMENU": nom}))
def clavier(t): return B("sensing_keypressed", KEY_OPTION=Menu("sensing_keyoptions", {"KEY_OPTION": t}))
def jouer(nom): return B("sound_play", SOUND_MENU=Menu("sound_sounds_menu", {"SOUND_MENU": nom}))
def costume(v): return B("looks_switchcostumeto", COSTUME=v)
def bouton(b, m): return B("Gamepad_buttonDown", b=Menu("Gamepad_menu_buttonMenu", {"buttonMenu": b}), i=Menu("Gamepad_menu_padMenu", {"padMenu": m}))
def axe(a, m): return B("Gamepad_axisValue", b=Menu("Gamepad_menu_axisMenu", {"axisMenu": a}), i=Menu("Gamepad_menu_padMenu", {"padMenu": m}))


def fabriquer(chemin, points=10):
    pygame.init()
    p = Projet()
    globales = {"score 1": 0, "score 2": 0, "gagnant": 0}
    locales = {"vitesse x": 3, "vitesse y": 2}
    p.variables = {n: "var-" + n for n in list(globales) + list(locales)}
    gris, blanc = (150, 150, 150), (255, 255, 255)

    def cible(nom, costumes, sons=(), variables=None, **options):
        c = Cible(p)
        p.cibles.append((nom, costumes, list(sons), variables or {}, options, c))
        return c

    scene = cible("Stage", [p.costume("fond", rectangle(LARGEUR, HAUTEUR, (20, 20, 40)))], variables=globales)
    scene.script(40, 40, B("event_whenflagclicked"), envoie("nouvelle partie"))

    balle = cible("Balle", [p.costume("balle", rectangle(5, 5, blanc))],
                  [p.son("rebond", son(440, 0.1)), p.son("point", son(220, 0.2))], locales)
    ids, noms = '["dir"]', '["direction"]'
    prototype = B("procedures_prototype", mutation={
        "tagName": "mutation", "children": [], "proccode": "servir %s", "argumentids": ids,
        "argumentnames": noms, "argumentdefaults": '["1"]', "warp": "false"},
        dir=Menu("argument_reporter_string_number", {"VALUE": "direction"}))

    def servir(d):
        return B("procedures_call", mutation={
            "tagName": "mutation", "children": [], "proccode": "servir %s",
            "argumentids": ids, "warp": "false"}, dir=d)

    balle.script(40, 40, B("procedures_definition", custom_block=prototype),
                 aller(0, 0),
                 mettre("vitesse x", fois(3, B("argument_reporter_string_number", {"VALUE": "direction"}))),
                 envoie("point"))

    def renvoyer(raquette, sens, x):
        return si(et(touche(raquette), sens(var("vitesse x"), 0)),
                  mettre("vitesse x", moins(0, var("vitesse x"))),
                  B("motion_setx", X=x), jouer("rebond"))

    def marquer(condition, joueur, direction):
        return si(condition, ajouter("score %d" % joueur, 1), jouer("point"), servir(direction),
                  si(egal(var("score %d" % joueur), points), mettre("gagnant", joueur)))

    balle.script(40, 320, recoit("nouvelle partie"),
                 mettre("gagnant", 0), mettre("score 1", 0), mettre("score 2", 0),
                 mettre("vitesse y", 2), B("looks_show"), servir(1),
                 jusqua(sup(var("gagnant"), 0),
                        B("motion_changexby", DX=var("vitesse x")),
                        B("motion_changeyby", DY=var("vitesse y")),
                        si(ou(sup(y_de(), 117), inf(y_de(), -117)),
                           mettre("vitesse y", moins(0, var("vitesse y")))),
                        renvoyer("Raquette 1", inf, -144.5),
                        renvoyer("Raquette 2", sup, 144.5),
                        marquer(inf(x_de(), -160), 2, 1),
                        marquer(sup(x_de(), 160), 1, -1)),
                 B("looks_hide"), envoie("fin"))

    for n, x, couleur, haut, bas in ((1, -152, (255, 100, 100), "up arrow", "down arrow"),
                                     (2, 152, (100, 100, 255), "w", "s")):
        r = cible("Raquette %d" % n, [p.costume("raquette", rectangle(10, 30, couleur))], x=x)
        r.script(40, 40, recoit("nouvelle partie"), aller(x, 0), toujours(
            si(ou(ou(clavier(haut), bouton("13", str(n))), inf(axe("2", str(n)), -0.2)), B("motion_changeyby", DY=3)),
            si(ou(ou(clavier(bas), bouton("14", str(n))), sup(axe("2", str(n)), 0.2)), B("motion_changeyby", DY=-3)),
            si(sup(y_de(), 102), B("motion_sety", Y=102)),
            si(inf(y_de(), -102), B("motion_sety", Y=-102))))

    for n, x in ((1, -20), (2, 20)):
        s = cible("Score %d" % n, [p.costume(str(i), texte([(str(i), 32, gris)])) for i in range(points + 1)], x=x, y=100)
        s.script(40, 40, recoit("point"), costume(plus(var("score %d" % n), 1)))

    m = cible("Message", [p.costume("joueur %d" % n, texte([
        ("Joueur %d gagne !" % n, 32, blanc),
        ("(Joueur %d est mauvais.)" % (3 - n), 16, (200, 50, 50)),
        ("ESPACE ou un bouton pour rejouer", 16, gris)])) for n in (1, 2)], visible=False)
    m.script(40, 40, recoit("nouvelle partie"), B("looks_hide"))
    m.script(40, 200, recoit("fin"), costume(var("gagnant")), B("looks_show"),
             B("control_wait", DURATION=1),
             B("control_wait_until", CONDITION=ou(clavier("space"), bouton("any", "any"))),
             envoie("nouvelle partie"))

    reglages = {"framerate": 60, "runtimeOptions": {"maxClones": 1e9, "miscLimits": False, "fencing": False},
                "width": LARGEUR, "height": HAUTEUR}
    note = ("Configuration for https://turbowarp.org/\nYou can move, resize, and minimize this comment, "
            "but don't edit it by hand. This comment can be deleted to remove the stored settings.\n"
            + json.dumps(reglages) + " // _twconfig_")
    cibles = []
    for i, (nom, costumes, sons, variables, o, c) in enumerate(p.cibles):
        d = {"isStage": i == 0, "name": nom,
             "variables": {p.variables[n]: [n, v] for n, v in variables.items()},
             "lists": {}, "broadcasts": {} if i else {v: k for k, v in p.messages.items()},
             "blocks": c.blocs, "comments": {}, "currentCostume": 0, "costumes": costumes,
             "sounds": sons, "volume": 100, "layerOrder": i}
        if i == 0:
            d["comments"] = {"reglages": {"blockId": None, "x": 400, "y": 40, "width": 350, "height": 170,
                                          "minimized": False, "text": note}}
            d.update(tempo=60, videoTransparency=50, videoState="on", textToSpeechLanguage=None)
        else:
            d.update(visible=o.get("visible", True), x=o.get("x", 0), y=o.get("y", 0), size=100,
                     direction=90, draggable=False, rotationStyle="all around")
        cibles.append(d)
    projet = {"targets": cibles, "monitors": [], "extensions": ["Gamepad"],
              "extensionURLs": {"Gamepad": MANETTE},
              "meta": {"semver": "3.0.0", "vm": "0.2.0", "agent": ""}}
    with zipfile.ZipFile(chemin, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("project.json", json.dumps(projet, ensure_ascii=False))
        for nom, donnees in p.fichiers.items():
            z.writestr(nom, donnees)


if __name__ == "__main__":
    fabriquer(os.path.join(ICI, "pong.sb3"))
    print("pong.sb3 créé")
