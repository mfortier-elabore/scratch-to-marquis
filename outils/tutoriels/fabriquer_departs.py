"""Fabrique les projets de départ des tutoriels et leurs vignettes.

Un départ contient les sprites, les sons et les variables d'une leçon, presque
sans blocs : c'est à la personne de les poser. Les images sont vectorielles,
donc faciles à modifier dans l'éditeur de costumes.

    python outils/tutoriels/fabriquer_departs.py
"""

import math
import os
import random
import re
import struct
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))
sys.path.insert(0, os.path.join(RACINE, "exemples"))
from blocs import *

SORTIE = os.path.join(RACINE, "web", "tutoriels")


# ---------------------------------------------------------------- dessins
def dessin(l, h, contenu, cx=None, cy=None):
    svg = '<svg xmlns="http://www.w3.org/2000/svg" width="%g" height="%g" viewBox="0 0 %g %g">%s</svg>' % (l, h, l, h, contenu)
    return svg, l / 2 if cx is None else cx, h / 2 if cy is None else cy


def rect(x, y, l, h, c, r=0, plus=""):
    return '<rect x="%g" y="%g" width="%g" height="%g" rx="%g" fill="%s" %s/>' % (x, y, l, h, r, c, plus)


def rond(x, y, r, c, ry=None, plus=""):
    return '<ellipse cx="%g" cy="%g" rx="%g" ry="%g" fill="%s" %s/>' % (x, y, r, r if ry is None else ry, c, plus)


def forme(d, c, plus=""):
    return '<path d="%s" fill="%s" %s/>' % (d, c, plus)


def trait(d, c, e=3):
    return '<path d="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linecap="round" stroke-linejoin="round"/>' % (d, c, e)


def fond(*contenu):
    return dessin(480, 360, "".join(contenu))


def nuage(x, y, k=1):
    return "".join(rond(x + a * k, y + b * k, r * k, "#ffffff", plus='opacity="0.9"') for a, b, r in ((0, 0, 18), (22, -8, 22), (46, 0, 18), (23, 6, 26)))


def fleur(x, y, c):
    return trait("M%g %g v14" % (x, y), "#3f8f45", 2) + "".join(
        rond(x + 4 * math.cos(a), y + 4 * math.sin(a), 3, c) for a in (0, 1.26, 2.51, 3.77, 5.03)) + rond(x, y, 2.5, "#ffd84d")


JARDIN = fond(rect(0, 0, 480, 360, "#a9defa"), rond(410, 60, 30, "#ffe066"), nuage(70, 70), nuage(250, 45, 0.8),
              rond(110, 300, 190, "#8fd07f", 90), rond(390, 310, 200, "#7cc46e", 100), rect(0, 268, 480, 92, "#69b85c"),
              *[fleur(x, y, c) for x, y, c in ((40, 300, "#ff7aa8"), (120, 330, "#b58cff"), (205, 305, "#ff9f59"), (330, 325, "#ff7aa8"), (440, 300, "#b58cff"))])
VERGER = fond(rect(0, 0, 480, 360, "#bfe8ff"), nuage(60, 60), nuage(330, 40, 0.8), rect(0, 300, 480, 60, "#7cc46e"),
              *[rect(x - 8, 210, 16, 95, "#8a5a36") + rond(x, 190, 52, "#4fa257", 46) + rond(x - 18, 180, 6, "#e5484d") + rond(x + 20, 200, 6, "#e5484d") for x in (60, 420)])
NUIT = fond(rect(0, 0, 480, 360, "#2b2750"), *[rond(17 + i * 53 % 470, 15 + i * 37 % 170, 1.6, "#fff7c2") for i in range(26)],
            rond(400, 62, 30, "#fff3b0"), forme("M150 300 V170 L195 120 L240 170 V130 h40 V170 L300 150 L330 180 V300 Z", "#191634"),
            *[rect(x, y, 16, 22, "#ffcf5a", 3) for x, y in ((172, 190), (212, 190), (262, 190), (300, 205), (190, 240), (280, 245))],
            rect(0, 298, 480, 62, "#1f3b34"))
SCENE = fond(rect(0, 0, 480, 360, "#40256b"), forme("M90 0 L30 300 H190 Z", "#7c4fc4", 'opacity="0.55"'), forme("M390 0 L290 300 H450 Z", "#c44f9c", 'opacity="0.55"'),
             rect(0, 290, 480, 70, "#251443"), *[rect(i * 60, 290 + j * 35, 30, 35, "#5b3a96") for i in range(8) for j in range(2) if (i + j) % 2],
             *[rond(30 + i * 60, 16, 8, c) for i, c in enumerate(("#ff6b6b", "#ffd93d", "#6bcb77", "#4d96ff") * 2)])
PAPIER = fond(rect(0, 0, 480, 360, "#fffdf6"), *[rect(0, y, 480, 1, "#e4eef7") for y in range(30, 360, 30)], rect(42, 0, 1.5, 360, "#f6c1c1"))
DESERT = fond(rect(0, 0, 480, 360, "#ffe3b3"), rond(90, 70, 32, "#ffb74d"), forme("M0 260 L90 170 L170 260 Z", "#e5a868"), forme("M230 260 L340 140 L470 260 Z", "#dd9a58"),
              rect(0, 256, 480, 104, "#e8c07d"), rect(0, 300, 480, 5, "#b98445"), *[rect(20 + i * 67, 318 + i * 23 % 30, 18, 3, "#cfa05f", 1.5) for i in range(7)])
COLLINES = fond(rect(0, 0, 480, 360, "#b5e3f7"), nuage(90, 60), nuage(320, 80, 0.9), rond(90, 330, 170, "#a4d8a0", 110), rond(360, 340, 220, "#8fcb8b", 130),
                rect(0, 308, 480, 52, "#8a5f3c"), rect(0, 308, 480, 12, "#5cae52"))
CIEL = fond(rect(0, 0, 480, 360, "#b5e3f7"), nuage(60, 70), nuage(300, 50, 0.9), nuage(190, 130, 0.7), rond(110, 390, 200, "#c5e8c2", 120), rond(400, 400, 220, "#b4ddb0", 130))
ESPACE = fond(rect(0, 0, 480, 360, "#0d1030"), *[rond(11 + i * 79 % 470, 9 + i * 47 % 345, 1 + i % 3 * 0.6, "#ffffff", plus='opacity="0.8"') for i in range(60)],
              rond(395, 75, 34, "#6a5acd"), rond(384, 66, 8, "#8677e0"), rond(405, 88, 5, "#5546b5"))
DONJON = fond(rect(0, 0, 480, 360, "#3b3444"), *[rect((i * 60 - 30 * (j % 2)), j * 36, 57, 33, "#4a4256", 3) for i in range(9) for j in range(9)],
              rect(0, 318, 480, 42, "#2a2430"), *[rect(x - 3, 90, 6, 34, "#7a5230") + forme("M%d 90 q-14 -16 0 -34 q14 18 0 34" % x, "#ffab40") for x in (60, 420)])
CLASSE = fond(rect(0, 0, 480, 360, "#f7ead3"), rect(60, 30, 360, 170, "#8a5a36", 6), rect(70, 40, 340, 150, "#2f6b52", 3), rect(0, 290, 480, 70, "#c99a66"),
              rect(120, 194, 50, 6, "#ffffff", 2), trait("M95 70 h70 M95 90 h40", "#cfe8dc", 3))
PISTE = fond(rect(0, 0, 480, 360, "#6fbf6a"), '<rect x="40" y="40" width="400" height="280" rx="110" fill="none" stroke="#ffffff" stroke-width="86"/>',
             '<rect x="40" y="40" width="400" height="280" rx="110" fill="none" stroke="#5a5d68" stroke-width="78"/>',
             '<rect x="40" y="40" width="400" height="280" rx="110" fill="none" stroke="#e9e9ef" stroke-width="2" stroke-dasharray="14 14"/>',
             *[rect(200 + i % 2 * 8, 281 + i * 8, 8, 8, "#ffffff") + rect(208 - i % 2 * 8, 281 + i * 8, 8, 8, "#222222") for i in range(10)])
OCEAN = fond(rect(0, 0, 480, 360, "#3fa7d6"), rect(0, 0, 480, 120, "#5bbbe4"), *[trait("M%d %d q10 -8 20 0 q10 8 20 0" % (20 + i * 97 % 430, 40 + i * 61 % 220), "#8fd3ef", 3) for i in range(12)],
             rond(120, 372, 170, "#f2d59b", 50), rond(380, 380, 200, "#ecc987", 56), trait("M60 325 q-10 -20 0 -40 q10 -18 0 -36", "#2f8f5b", 6), trait("M430 325 q10 -18 0 -36 q-8 -14 2 -30", "#2f8f5b", 6))


def chat(pas=0, c="#f39a3d", f="#d97f22"):
    return dessin(96, 84, trait("M18 52 q-14 -6 -8 -26", c, 8)
                  + "".join(rect(x + d, 58, 9, 20, f, 4) for x, d in ((26, pas), (38, -pas), (52, pas), (62, -pas)))
                  + rond(44, 52, 30, c, 17) + rond(68, 32, 21, c, 19) + forme("M52 20 L54 3 L67 14 Z M70 14 L84 4 L86 21 Z", c)
                  + rond(62, 30, 5, "#ffffff") + rond(78, 30, 5, "#ffffff") + rond(63.5, 31, 2.4, "#2a2130") + rond(79, 31, 2.4, "#2a2130")
                  + forme("M68 37 h6 l-3 3.5 Z", "#e5686d") + trait("M71 41 q-4 5 -8 1 M71 41 q4 5 8 1", "#2a2130", 1.6) + trait("M34 38 v8 M44 36 v9", f, 4))


def pomme():
    return dessin(44, 48, trait("M22 14 q0 -8 5 -12", "#7a4a26", 3.5) + forme("M25 9 q8 -8 15 -3 q-6 8 -15 3", "#57a65a")
                  + forme("M22 15 C10 6 2 16 3 27 C4 39 13 47 22 44 C31 47 40 39 41 27 C42 16 34 6 22 15 Z", "#e5484d") + rond(13, 23, 4, "#ff8f8f", 6))


def panier():
    return dessin(96, 58, trait("M14 24 Q48 -14 82 24", "#8a5a36", 5) + forme("M6 22 H90 L80 56 H16 Z", "#c98d4f")
                  + trait("M10 34 H86 M13 45 H83", "#a56f38", 3) + trait("M30 24 L34 55 M48 24 V55 M66 24 L62 55", "#a56f38", 3) + rect(3, 18, 90, 8, "#a56f38", 4))


def fantome(bouche=0):
    return dessin(76, 88, forme("M6 82 V38 C6 14 20 3 38 3 C56 3 70 14 70 38 V82 L59 72 L48 83 L38 72 L28 83 L17 72 Z", "#f7f5ff")
                  + rond(27, 36, 5.5, "#2a2130", 8) + rond(49, 36, 5.5, "#2a2130", 8) + rond(18, 48, 5, "#ffc2d4", 3.5) + rond(58, 48, 5, "#ffc2d4", 3.5)
                  + (rond(38, 54, 7, "#2a2130", 9) if bouche else trait("M30 51 q8 8 16 0", "#2a2130", 3)))


def lune():
    return dessin(70, 70, rond(35, 35, 32, "#fff3b0") + rond(24, 25, 6, "#efdd8c") + rond(46, 46, 8, "#efdd8c") + rond(27, 38, 2.5, "#2a2130")
                  + rond(45, 34, 2.5, "#2a2130") + trait("M30 46 q6 6 12 1", "#2a2130", 2.5))


def robot(g, d, haut=0, c="#6fb1e0", f="#3f7fb0"):
    y = 14 - haut
    return dessin(110, 130, rect(37, y + 84, 12, 28 + haut * .4, f, 4) + rect(61, y + 84, 12, 28 + haut * .4, f, 4) + rect(30, y + 109, 22, 8, "#2a2130", 4) + rect(58, y + 109, 22, 8, "#2a2130", 4)
                  + trait("M30 %g L%g %g" % (y + 50, 10, y + g), f, 9) + trait("M80 %g L%g %g" % (y + 50, 100, y + d), f, 9)
                  + rect(28, y + 40, 54, 48, c, 9) + rect(40, y + 52, 30, 20, "#ffffff", 4) + rond(48, y + 62, 4, "#ff6b6b") + rond(62, y + 62, 4, "#6bcb77")
                  + rect(32, y + 6, 46, 32, c, 9) + rond(45, y + 20, 5.5, "#fff") + rond(65, y + 20, 5.5, "#fff") + rond(45, y + 20, 2.5, "#2a2130") + rond(65, y + 20, 2.5, "#2a2130")
                  + trait("M47 %g h16" % (y + 31), "#2a2130", 2.5) + trait("M55 %g v-8" % (y + 6), f, 3) + rond(55, y - 4, 4, "#ffd93d"))


def bouton():
    return dessin(120, 50, rect(2, 6, 116, 42, "#a33b7c", 21) + rect(2, 2, 116, 40, "#e0569f", 20) + forme("M52 12 L74 22 L52 32 Z", "#ffffff"))


def crayon():
    return dessin(70, 70, forme("M2 68 L9 47 L23 61 Z", "#f4d3a5") + forme("M2 68 L4.500 60 L10 65.5 Z", "#2a2130") + forme("M9 47 L49 7 L63 21 L23 61 Z", "#ffb52e")
                  + trait("M16 54 L56 14", "#e0951b", 3) + forme("M49 7 L54 2 Q60 0 65 5 Q70 10 68 16 L63 21 Z", "#ee6f8e"), 2, 68)


def etoile(l=40):
    p = [(l / 2 + l / 2 * (1 if i % 2 == 0 else .45) * math.sin(i * math.pi / 5), l / 2 - l / 2 * (1 if i % 2 == 0 else .45) * math.cos(i * math.pi / 5)) for i in range(10)]
    return dessin(l, l, forme("M" + " L".join("%.1f %.1f" % q for q in p) + " Z", "#8a5cf6"))


def dino(pas=0):
    v = "#4f9d69"
    return dessin(80, 84, forme("M4 34 Q6 56 26 62 L50 62 Q58 52 56 38 L34 44 Q14 48 4 34 Z", v) + rect(38, 4, 38, 26, v, 8) + rect(40, 20, 18, 34, v, 6)
                  + rect(28, 58, 10, 20 - (4 if pas > 0 else 0), "#3c7d52", 3) + rect(44, 58, 10, 20 - (4 if pas < 0 else 0), "#3c7d52", 3)
                  + trait("M58 40 h9 v5", "#3c7d52", 4) + rond(58, 13, 4, "#fff") + rond(59, 13, 2, "#2a2130") + trait("M62 23 h13", "#2a2130", 2)
                  + forme("M38 8 l-6 5 6 3 Z M40 24 l-8 4 8 5 Z M36 38 l-9 2 7 6 Z", "#f2b84b"))


def cactus():
    v = "#3b8f5a"
    return dessin(46, 66, rect(16, 2, 14, 64, v, 7) + trait("M8 22 v14 q0 6 6 6 h6 M38 14 v14 q0 6 -6 6 h-6", v, 9) + "".join(trait("M%d %d h3" % q, "#d9f2d9", 1.5) for q in ((20, 12), (24, 24), (19, 36), (24, 50))) + rond(23, 4, 4, "#ff7aa8"))


def renard(pas=0):
    r, f = "#e2732b", "#5a3420"
    return dessin(56, 42, forme("M2 14 Q0 30 18 30 L22 22 Q10 24 2 14 Z", r) + forme("M2 14 Q1 21 6 25 L10 21 Q5 19 2 14 Z", "#fff3e0")
                  + rect(18 + pas, 30, 5, 12, f, 2) + rect(32 - pas, 30, 5, 12, f, 2) + rond(27, 26, 13, r, 8)
                  + forme("M31 6 L34 0 L39 5 L46 5 L50 0 L52 8 Q56 18 45 23 Q33 23 31 12 Z", r) + forme("M45 23 Q52 20 53 14 Q46 14 43 22 Z", "#fff3e0") + rond(43, 11, 2, "#2a2130") + rond(53, 14, 1.8, "#2a2130"))


def ballon():
    return dessin(40, 40, rond(20, 20, 19, "#ef5da8") + forme("M20 1 Q34 20 20 39 Q6 20 20 1 Z", "#ffffff") + rond(12, 11, 3, "#ffc4e1"))


def vaisseau():
    return dessin(60, 60, forme("M24 50 Q30 70 36 50 Z", "#ffab40") + forme("M4 48 L22 24 V50 Z M56 48 L38 24 V50 Z", "#d64f6b") + forme("M30 1 Q44 16 42 50 H18 Q16 16 30 1 Z", "#e9ecf5") + rond(30, 24, 7, "#4db6e8") + rect(18, 44, 24, 6, "#9aa3ba", 2), 30, 28)


def laser():
    return dessin(8, 26, rect(0, 0, 8, 26, "#7dffb2", 4) + rect(2.5, 3, 3, 20, "#ffffff", 1.5))


def asteroide():
    return dessin(52, 50, forme("M12 5 L30 1 L46 11 L51 28 L41 45 L22 49 L5 39 L1 20 Z", "#9b8b7d") + rond(18, 18, 6, "#7f7166") + rond(35, 31, 7, "#7f7166") + rond(33, 13, 3, "#7f7166"))


def mots(t, taille, c, contour="#2a2130"):
    l = len(t) * taille * .62 + 20
    return dessin(l, taille * 1.5, rect(0, 0, l, taille * 1.5, contour, 12) + '<text x="%g" y="%g" font-family="Sans Serif" font-size="%g" font-weight="bold" text-anchor="middle" fill="%s">%s</text>' % (l / 2, taille * 1.1, taille, c, t))


def dragon(ouvert):
    v, f = "#8e4ec6", "#6b35a0"
    return dessin(130, 104, forme("M40 50 Q8 4 2 40 Q14 38 18 52 Q26 48 34 62 Z M90 50 Q122 4 128 40 Q116 38 112 52 Q104 48 96 62 Z", f) + rond(65, 66, 30, v, 32) + rond(65, 74, 18, "#e6c9ff", 22)
                  + rond(65, 32, 26, v, 22) + forme("M46 16 L40 0 L56 11 Z M84 16 L90 0 L74 11 Z", "#ffd166") + rond(55, 27, 6, "#fff") + rond(75, 27, 6, "#fff") + rond(56, 29, 3, "#c1121f") + rond(74, 29, 3, "#c1121f")
                  + (rond(65, 45, 11, "#40104f", 7) + forme("M57 40 l3 5 3 -5 Z M67 40 l3 5 3 -5 Z", "#fff") if ouvert else trait("M54 43 q11 7 22 0", "#40104f", 3)))


def chevalier():
    return dessin(52, 62, rect(12, 26, 28, 26, "#b9c2d4", 7) + rect(14, 50, 9, 11, "#6b7488", 3) + rect(29, 50, 9, 11, "#6b7488", 3) + rect(12, 6, 28, 24, "#d7deec", 10) + rect(16, 15, 20, 6, "#2a2130", 3)
                  + forme("M26 7 Q22 -4 34 1 Q30 4 28 8 Z", "#e5484d") + forme("M2 28 h14 v12 q-7 8 -14 0 Z", "#4d7fd1") + rect(44, 14, 4, 30, "#eef2fa", 2) + rect(40, 40, 12, 4, "#8a5a36", 2))


def fleche():
    return dessin(12, 30, rect(5, 6, 2.5, 22, "#c98d4f") + forme("M6 0 L12 10 H0 Z", "#eef2fa") + forme("M1 30 L6 23 L11 30 Z", "#e5484d"))


def feu():
    return dessin(30, 26, forme("M2 13 Q10 0 20 2 Q30 6 29 14 Q27 25 17 25 Q8 25 2 13 Z", "#ff7b2e") + forme("M10 13 Q16 5 22 9 Q26 14 22 19 Q15 22 10 13 Z", "#ffe066"))


def hibou(bec=0):
    return dessin(100, 116, forme("M18 30 L12 4 L38 16 Z M82 30 L88 4 L62 16 Z", "#8a5a36") + rond(50, 62, 40, "#a9713f", 50) + rond(50, 76, 25, "#f0d9b5", 32) + rond(34, 42, 16, "#fff") + rond(66, 42, 16, "#fff")
                  + rond(36, 43, 7, "#2a2130") + rond(64, 43, 7, "#2a2130") + rond(38, 40, 2, "#fff") + rond(66, 40, 2, "#fff") + forme("M44 52 H56 L50 %g Z" % (66 + bec), "#ffb52e")
                  + forme("M10 60 Q2 90 22 104 Q26 80 18 58 Z M90 60 Q98 90 78 104 Q74 80 82 58 Z", "#8a5a36") + trait("M38 112 h8 M54 112 h8", "#ffb52e", 5))


def tortue(pas=0):
    return dessin(84, 52, "".join(rond(x, 40 + d, 8, "#7fc27b", 10) for x, d in ((24, pas), (54, -pas))) + forme("M10 34 l-9 5 10 3 Z", "#7fc27b") + rond(74, 28, 10, "#7fc27b", 9) + rond(77, 25, 2, "#2a2130")
                  + forme("M8 38 Q10 6 38 6 Q66 6 68 38 Z", "#3f8f5f") + trait("M24 36 L28 18 L46 18 L52 36 M28 18 L22 12 M46 18 L54 12", "#2f6d48", 3))


def voiture(c, f):
    return dessin(48, 28, "".join(rect(x, y, 10, 6, "#22242c", 2) for x in (6, 32) for y in (0, 22)) + rect(1, 3, 46, 22, c, 8) + rect(12, 6, 20, 16, f, 5) + rect(27, 7, 5, 14, "#cfe9ff", 2) + rect(43, 6, 4, 4, "#fff3a0") + rect(43, 18, 4, 4, "#fff3a0"))


def damier():
    return dessin(40, 82, "".join(rect(i * 10, j * 10, 10, 10, "#ffffff" if (i + j) % 2 else "#222222") for i in range(4) for j in range(8)))


def tuile(nom):
    return dessin(40, 40, {
        "herbe": rect(0, 0, 40, 40, "#8a5f3c") + rect(0, 0, 40, 11, "#5cae52") + "".join(forme("M%d 10 h8 l-4 7 Z" % x, "#5cae52") for x in (0, 8, 16, 24, 32)) + rect(9, 25, 6, 4, "#734d2f", 2) + rect(25, 31, 7, 4, "#734d2f", 2),
        "terre": rect(0, 0, 40, 40, "#8a5f3c") + rect(6, 8, 7, 4, "#734d2f", 2) + rect(24, 15, 6, 4, "#734d2f", 2) + rect(12, 29, 7, 4, "#734d2f", 2),
        "planche": rect(0, 0, 40, 40, "#ffffff", plus='opacity="0"') + rect(0, 0, 40, 12, "#c98d4f", 3) + trait("M4 6 h32", "#a56f38", 2),
        "lave": rect(0, 6, 40, 34, "#ff6b2c") + forme("M0 12 Q5 2 10 12 Q15 2 20 12 Q25 2 30 12 Q35 2 40 12 V16 H0 Z", "#ffd24d") + rond(12, 28, 3, "#ffd24d") + rond(29, 24, 2.5, "#ffd24d"),
        "drapeau": rect(0, 0, 40, 40, "#ffffff", plus='opacity="0"') + rect(9, 2, 3, 38, "#6b6072") + forme("M12 3 L36 11 L12 20 Z", "#e5484d"),
    }[nom])


# ------------------------------------------------------------------- sons
def melodie(notes, taux=22050, forme="rond", volume=9000):
    """notes : (fréquence de départ, fréquence de fin, durée)."""
    hasard = random.Random(1)
    valeurs, phase = [], 0
    for a, b, duree in notes:
        n = int(duree * taux)
        for i in range(n):
            t = i / n
            phase += 2 * math.pi * (a + (b - a) * t) / taux
            v = hasard.uniform(-1, 1) if forme == "bruit" else math.sin(phase) + (0.3 * math.sin(2 * phase) if forme == "rond" else 0.3 * math.sin(3 * phase))
            valeurs.append(int(v * volume * min(1, i / 60, (n - i) / 200) * (1 - 0.7 * t)))
    tampon = io.BytesIO()
    with wave.open(tampon, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(taux)
        f.writeframes(b"".join(struct.pack("<h", v) for v in valeurs))
    return tampon.getvalue(), taux


DO, RE, MI, FA, SOL, LA, SI, DO2 = 262, 294, 330, 349, 392, 440, 494, 523
SONS = {
    "miaou": [(500, 900, .16), (900, 420, .34)], "pop": [(420, 900, .09)], "ding": [(880, 880, .09), (1320, 1320, .2)], "saut": [(300, 700, .16)],
    "aïe": [(520, 160, .35)], "laser": [(1500, 300, .16)], "hou": [(330, 440, .25), (440, 260, .4)], "bravo": [(DO, DO, .12), (MI, MI, .12), (SOL, SOL, .12), (DO2, DO2, .35)],
    "musique": [(n, n, .2) for n in (DO, MI, SOL, MI, FA, LA, DO2, LA, SOL, SI, RE * 2, SI, DO2, SOL, MI, DO)],
}


class Depart(Projet):
    """Un projet de 480 sur 360, avec des costumes vectoriels."""

    def costume(self, nom, image):
        if isinstance(image[0], bytes):
            return super().costume(nom, image)
        svg, cx, cy = image
        self.dessins[nom] = image
        return dict(self._fichier(svg.encode(), "svg"), name=nom, bitmapResolution=1, rotationCenterX=cx, rotationCenterY=cy)

    def __init__(self, nom, image, variables=(), listes=None, messages=(), sons=(), costumes=(), nom_fond="fond"):
        super().__init__()
        self.nom, self.dessins, self.vues, self.montrees = nom, {}, [], []
        self.vues.append((image, 0, 0, 100))
        self.sons_ = lambda noms: [self.son(n, melodie([(200, 60, .25)], forme="bruit") if n == "boum" else melodie(SONS[n])) for n in noms]
        self.variables_ = variables
        self.cible("Stage", [self.costume(nom_fond, image)] + [self.costume(n, i) for n, i in costumes], self.sons_(sons), {v: 0 for v in variables}, listes or {})
        for m in messages:
            self.message(m)

    def sprite(self, nom, costumes, sons=(), vue=True, **options):
        if vue and options.get("visible", True):
            self.vues.append((costumes[0][1], options.get("x", 0), options.get("y", 0), options.get("size", 100)))
        return self.cible(nom, [self.costume(n, i) for n, i in costumes], self.sons_(sons), **options)

    def finir(self, extensions=("marquis",)):
        self.enregistrer(os.path.join(SORTIE, "departs", self.nom + ".sb3"), 480, 360, cadence=30, extensions=extensions, options=None, moniteurs=[{
            "id": "var-" + v, "mode": "default", "opcode": "data_variable", "params": {"VARIABLE": v}, "spriteName": None, "value": 0,
            "width": 0, "height": 0, "x": 6, "y": 6 + 27 * i, "visible": True, "sliderMin": 0, "sliderMax": 100, "isDiscrete": True} for i, v in enumerate(self.variables_) if v != "vitesse"])
        # La vignette : la scène telle qu'elle s'ouvre.
        vue = "".join('<svg x="%g" y="%g" width="%g" height="%g" viewBox="0 0 %s"%s' % (
            240 + x - cx * k / 100, 180 - y - cy * k / 100, l * k / 100, h * k / 100, "%g %g" % (l, h), svg[svg.index(">"):])
            for (svg, cx, cy), x, y, k in self.vues for l, h in [[float(n) for n in re.findall(r'(?:width|height)="([\d.]+)"', svg)[:2]]])
        with open(os.path.join(SORTIE, "images", self.nom + ".svg"), "w", encoding="utf-8") as f:
            f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">%s</svg>' % vue)


def fabriquer():
    pygame.init()

    p = Depart("chat", JARDIN)
    p.sprite("Chat", [("marche 1", chat(5)), ("marche 2", chat(-5))], ["miaou", "pop"], x=-60, y=-95, rotationStyle="left-right")
    p.finir()

    p = Depart("pommes", VERGER, ["points"])
    p.sprite("Panier", [("panier", panier())], ["pop"], x=0, y=-130)
    p.sprite("Pomme", [("pomme", pomme())], ["pop", "ding"], x=40, y=100)
    p.finir()

    p = Depart("fantome", NUIT, ["points"])
    p.sprite("Lune", [("lune", lune())], ["bravo"], x=160, y=118)
    p.sprite("Fantôme", [("sourire", fantome()), ("bouh", fantome(1))], ["hou", "pop"], x=0, y=-20)
    p.finir()

    p = Depart("danse", SCENE, messages=["danse"])
    p.sprite("Robot", [("debout", robot(76, 76)), ("bras gauche", robot(20, 76)), ("bras droit", robot(76, 20)), ("saut", robot(14, 14, 12))], ["pop"], x=-70, y=-60, size=130)
    p.sprite("Mini", [("debout", robot(76, 76, 0, "#ffb86b", "#d98a34")), ("bras en l'air", robot(14, 14, 12, "#ffb86b", "#d98a34"))], ["pop"], x=110, y=-85, size=80)
    p.sprite("Bouton", [("bouton", bouton())], ["musique"], x=0, y=-152, size=90)
    p.finir()

    p = Depart("crayon", PAPIER)
    p.sprite("Étoile", [("étoile", etoile())], x=130, y=60, vue=True)
    p.sprite("Crayon", [("crayon", crayon())], ["pop"], x=-60, y=-40)
    p.finir(("marquis", "pen"))

    p = Depart("dino", DESERT, ["points", "vitesse"])
    p.sprite("Cactus", [("cactus", cactus())], x=120, y=-102, size=70)
    p.sprite("Dino", [("court 1", dino(1)), ("court 2", dino(-1))], ["saut", "aïe"], x=-150, y=-84)
    p.finir()

    p = Depart("gravite", COLLINES)
    p.sprite("Ballon", [("ballon", ballon())], ["pop"], x=110, y=120)
    p.sprite("Renard", [("marche 1", renard(3)), ("marche 2", renard(-3))], ["saut"], x=-100, y=60, size=120, rotationStyle="left-right")
    p.finir()

    p = Depart("espace", ESPACE, ["points"], messages=["perdu"])
    p.sprite("Laser", [("laser", laser())], ["laser"], x=0, y=-60, visible=False)
    p.sprite("Astéroïde", [("astéroïde", asteroide())], ["boum"], x=80, y=90)
    p.sprite("Vaisseau", [("vaisseau", vaisseau())], ["aïe"], x=0, y=-130)
    p.sprite("Fin", [("fin", mots("Partie finie", 34, "#ffffff", "#d64f6b"))], ["aïe"], visible=False)
    p.finir()

    niveau = ["                        ", "                        ", "                        ", "                        ", "            ==          ",
              "       ==         11    ", "               1        ", "11111111  11111111111111", "222222222222222222222222"]
    p = Depart("niveau", CIEL, listes={"niveau": niveau}, nom_fond="ciel", costumes=[
        ("tuile 1 solide herbe", tuile("herbe")), ("tuile 2 solide terre", tuile("terre")), ("tuile = plateforme planche", tuile("planche")),
        ("tuile 3 décor lave", tuile("lave")), ("tuile 4 décor drapeau", tuile("drapeau"))])
    p.vues += [(tuile("herbe"), x, -120, 100) for x in range(-220, 240, 40)] + [(tuile("terre"), x, -160, 100) for x in range(-220, 240, 40)] + [
        (tuile("planche"), 20, -20, 100), (tuile("planche"), 60, -20, 100), (tuile("drapeau"), 180, -80, 100)]
    p.sprite("Renard", [("marche 1", renard(3)), ("marche 2", renard(-3))], ["saut", "aïe", "bravo"], x=-180, y=-79, rotationStyle="left-right")
    p.finir()

    p = Depart("dragon", DONJON, ["vies du dragon", "vies"])
    f = p.sprite("Flèche", [("flèche", fleche())], x=0, y=-60, visible=False)
    p.sprite("Feu", [("feu", feu())], visible=False)
    p.sprite("Dragon", [("calme", dragon(0)), ("fâché", dragon(1))], ["hou", "bravo"], x=0, y=95)
    c = p.sprite("Chevalier", [("chevalier", chevalier())], ["aïe"], x=0, y=-130)
    dx = lambda: B("sensing_mousex")
    c.script(40, 40, drapeau(), toujours(B("motion_setx", X=dx())))
    f.script(40, 40, drapeau(), B("looks_hide"), toujours(B("control_wait", DURATION=0.4), B(
        "control_create_clone_of", CLONE_OPTION=Menu("control_create_clone_of_menu", {"CLONE_OPTION": "_myself_"}))))
    f.script(40, 300, B("control_start_as_clone"), B("motion_goto", TO=Menu("motion_goto_menu", {"TO": "Chevalier"})), B("looks_show"),
             jusqua(sup(y_de(), 165), B("motion_changeyby", DY=10),
                    si(touche("Dragon"), ajouter("vies du dragon", -1), B("control_delete_this_clone"))), B("control_delete_this_clone"))
    p.finir()

    p = Depart("quiz", CLASSE, ["points", "numéro"], listes={
        "questions": ["Combien font 7 fois 8 ?", "Quelle planète est la plus proche du Soleil ?", "Combien de pattes a une araignée ?"], "réponses": ["56", "Mercure", "8"]})
    p.sprite("Hibou", [("hibou", hibou()), ("parle", hibou(6))], ["ding", "aïe", "bravo"], x=0, y=-75)
    p.finir()

    p = Depart("python", OCEAN)
    p.sprite("Tortue", [("nage 1", tortue(3)), ("nage 2", tortue(-3))], ["pop"], x=-150, y=20)
    p.finir()

    p = Depart("course", PISTE)
    p.sprite("Arrivée", [("arrivée", damier())], ["bravo"], x=-32, y=-141)
    p.sprite("Voiture bleue", [("bleue", voiture("#3f7fe0", "#9cc2ff"))], ["pop"], x=30, y=-160)
    p.sprite("Voiture rouge", [("rouge", voiture("#e5484d", "#ffb3b5"))], ["pop"], x=30, y=-122)
    p.finir()


if __name__ == "__main__":
    fabriquer()
