"""Ce que l'éditeur de code sait du Python qu'on écrit : le contexte d'un bloc,
l'auto-complétion, les couleurs et les erreurs. Roule dans web/analyse.mjs.

Les positions reçues et rendues sont celles de l'éditeur : lignes et colonnes
à partir de 1.
"""

import ast
import builtins
import copy
import inspect
import io
import json
import os
import re
import sys
import zipfile

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(ICI, "traducteur"), os.path.join(ICI, "moteur")]
import jedi
import marquis
import parso
import traduire
from pyflakes import checker, messages

# Sans autre Python à lancer : dans le navigateur, il n'y en a qu'un.
ENVIRONNEMENT = jedi.InterpreterEnvironment()
PROJET = jedi.Project(os.path.join(ICI, "moteur"), sys_path=list(sys.path), smart_sys_path=False)

MARQUE = "ici_le_code_du_bloc"

# Le moteur, expliqué en une ligne : (écrire, expliquer). $1, $2… : à remplir.
AIDE = {
    "Bouger": [
        ("self.x", "position de gauche à droite, 0 au centre"),
        ("self.y", "position de bas en haut, 0 au centre"),
        ("self.aller_a(${1:0}, ${2:0})", "va à cet endroit"),
        ("self.avancer(${1:10})", "avance dans sa direction"),
        ("self.direction", "90 = vers la droite, 0 = vers le haut"),
        ("self.regarder(${1:SOURIS})", "se tourne vers un sprite ou SOURIS"),
        ("yield from self.glisser(${1:1}, ${2:0}, ${3:0})", "glisse en tant de secondes jusqu'à x, y"),
        ("self.rebondir_si_bord()", "rebondit au bord de l'écran"),
        ("self.vx", "vitesse vers la droite, en pixels par image"),
        ("self.vy", "vitesse vers le haut, en pixels par image"),
        ("self.bouger()", "avance de vx et vy"),
        ("self.propulser(${1:10}, ${2:45})", "règle la vitesse et la direction de départ"),
        ("self.rebondir(\"${1:haut}\", ${2:100})", "repart vers haut, bas, gauche ou droite en gardant ce % de vitesse"),
    ],
    "Apparence": [
        ("self.montrer()", "devient visible"),
        ("self.cacher()", "devient invisible"),
        ("self.costume", "numéro du costume, à partir de 1 (accepte aussi un nom)"),
        ("self.nom_costume", "nom du costume porté"),
        ("self.taille", "taille en %"),
        ("self.animer(\"${1:marche}\", ${2:10})", "enchaîne marche1, marche2… à tant de costumes par seconde"),
        ("yield from self.animer_une_fois(\"${1:saute}\", ${2:10})", "joue l'animation une fois et attend la fin"),
        ("self.dire(\"${1:Bonjour!}\")", "montre une bulle"),
        ("yield from self.dire_pendant(\"${1:Bonjour!}\", ${2:2})", "montre une bulle tant de secondes"),
        ("self.mettre_effet(\"${1:fantôme}\", ${2:50})", "couleur, fisheye, tournoyer, pixelisation, mosaïque, luminosité ou fantôme"),
        ("self.changer_effet(\"${1:couleur}\", ${2:25})", "ajoute à un effet"),
        ("self.annuler_effets()", "enlève tous les effets"),
        ("self.premier_plan()", "passe devant tout le monde"),
    ],
    "Détecter": [
        ("self.touche(\"${1:autre sprite}\")", "vrai s'il touche ce sprite, BORD ou SOURIS"),
        ("self.touche_couleur((${1:255}, ${2:0}, ${3:0}))", "vrai s'il touche cette couleur (rouge, vert, bleu)"),
        ("self.distance(\"${1:autre sprite}\")", "distance en pixels"),
        ("jeu.joueur(${1:1}).appuie(\"${2:A}\")", "manette ou clavier : gauche, droite, haut, bas, A, B, X, Y, Start, Select"),
        ("jeu.clavier(\"${1:espace}\")", "vrai si cette touche est enfoncée"),
        ("jeu.souris_x", "position de la souris"),
        ("jeu.souris_y", "position de la souris"),
        ("jeu.souris_enfoncee", "vrai pendant un clic"),
        ("jeu.chrono", "secondes depuis le départ du chrono"),
        ("jeu.remettre_chrono()", "remet le chrono à zéro"),
    ],
    "Temps et messages": [
        ("yield", "laisse passer une image : à mettre dans chaque boucle qui bouge"),
        ("yield attendre(${1:1})", "attend tant de secondes"),
        ("jeu.envoyer(\"${1:message}\")", "envoie un message à tous les sprites"),
        ("yield from jeu.envoyer_et_attendre(\"${1:message}\")", "envoie un message et attend que tous aient fini"),
        ("jeu.tout_arreter()", "arrête la partie"),
        ("while True:\n    ${1:self.x += 1}\n    yield", "répéter indéfiniment"),
        ("for i in range(${1:10}):\n    ${2:self.x += 1}\n    yield", "répéter tant de fois"),
    ],
    "Caméra": [
        ("jeu.camera.monde(${1:1600}, ${2:360})", "agrandit la scène; la caméra n'en sort pas"),
        ("jeu.camera.suivre(self)", "garde ce sprite au centre de l'écran"),
        ("jeu.camera.placer(${1:0}, ${2:0})", "montre cet endroit"),
        ("jeu.camera.fixer(self)", "ce sprite reste à sa place à l'écran : score, vies"),
        ("jeu.camera.x", "le point du monde au centre de l'écran"),
    ],
    "Niveau en tuiles": [
        ("jeu.decor.poser(${1:jeu.niveau}, ${2:40})", "pose le niveau; clique sur « Dessiner le niveau » au-dessus pour le peindre"),
        ("jeu.decor.aller(self, ${1:4}, \"${2:droite}\")", "va vers la droite, la gauche, le haut ou le bas sans traverser le solide"),
        ("jeu.decor.tomber(self, ${1:0.8})", "applique la gravité, une fois par image; le solide et les plateformes l'arrêtent"),
        ("jeu.decor.sauter(self, ${1:12})", "saute, s'il est debout sur le décor"),
        ("jeu.decor.au_sol(self)", "vrai s'il est debout sur le décor"),
        ("jeu.decor.est_tombe(self)", "vrai s'il est tombé sous le niveau"),
        ("jeu.decor.tuile_a(${1:self.x}, ${2:self.y})", "le nom de la tuile à cet endroit, ou \"\""),
        ("jeu.decor.enlever()", "retire le niveau"),
    ],
    "Vue en 3D": [
        ("jeu.vue3d.murs(${1:jeu.labyrinthe}, ${2:40})", "bâtit les murs d'une carte; clique sur « Dessiner la carte » au-dessus pour la peindre"),
        ("jeu.vue3d.voir(self)", "montre le jeu par les yeux de ce sprite"),
        ("jeu.vue3d.arreter()", "revient à la vue d'en haut"),
        ("jeu.vue3d.marcher(self, ${1:3})", "avance sans traverser les murs; ajoute \"arrière\", \"gauche\" ou \"droite\" pour l'autre côté"),
        ("jeu.vue3d.distance_du_mur(self)", "distance du mur droit devant"),
        ("jeu.vue3d.mur_a(${1:self.x}, ${2:self.y})", "le mur à cet endroit, ou \"\" si c'est libre"),
    ],
    "Vraie 3D : scène et lumières": [
        ("jeu.scene3d.fond(\"${1:#8fc7ea}\")", "couleur du fond"),
        ("jeu.scene3d.brouillard(\"${1:#8fc7ea}\", ${2:20}, ${3:60})", "les objets s'effacent entre ces deux distances"),
        ("jeu.scene3d.lumiere_ambiante(\"${1:#ffffff}\", ${2:0.8})", "lumière égale partout, sans ombre"),
        ("jeu.scene3d.lumiere_directionnelle(\"${1:#ffffff}\", ${2:2.5}, ${3:18}, ${4:40}, ${5:22})", "le soleil : couleur, intensité et d'où il vient, avec des ombres"),
        ("self.objet3d.lumiere(\"${1:#ffd9a0}\", ${2:30}, ${3:10})", "lumière ponctuelle portée par ce sprite : intensité, portée"),
        ("jeu.scene3d.gravite = ${1:-9.81}", "en m/s² vers le haut : -9.81 sur la Terre"),
        ("jeu.scene3d.placer_camera(${1:0}, ${2:5}, ${3:12}, vers=(${4:0}, ${5:0}, ${6:0}))", "place la caméra et choisit ce qu'elle vise"),
        ("jeu.scene3d.suivre(self, ${1:10}, ${2:5}, \"${3:loin}\")", "la caméra suit ce sprite : loin, derrière ou yeux"),
        ("jeu.scene3d.champ_de_vision = ${1:60}", "angle de la caméra, en degrés : petit pour zoomer"),
        ("jeu.scene3d.duree_image", "durée d'une image, en secondes"),
    ],
    "Vraie 3D : objet et place": [
        ("self.objet3d.geometrie(\"${1:cube}\", ${2:1}, ${3:1}, ${4:1})", "cube, boule, cylindre, cône, capsule, anneau, plan ou vide; largeur, hauteur, profondeur en mètres"),
        ("self.objet3d.modele(\"${1:nom}\")", "prend la forme d'un modèle .glb du dossier modeles"),
        ("self.objet3d.position = ${1:0}, ${2:2}, ${3:0}", "x vers la droite, y vers le haut, z vers toi; aussi .x .y .z"),
        ("self.objet3d.deplacer(${1:0}, ${2:0}, ${3:-0.1}, \"${4:local}\")", "ajoute à sa position; local : son avant est -z, monde : les axes de la scène"),
        ("self.objet3d.rotation = ${1:0}, ${2:90}, ${3:0}", "angles en degrés autour de x, y et z"),
        ("self.objet3d.tourner(\"${1:y}\", ${2:5}, \"${3:local}\")", "ajoute une rotation autour d'un axe"),
        ("self.objet3d.echelle = ${1:1}, ${2:1}, ${3:1}", "1 est la grandeur normale"),
        ("self.objet3d.regarder(\"${1:autre sprite}\", \"${2:à plat}\")", "tourne son avant vers un sprite; à plat ou en 3D"),
        ("self.objet3d.se_placer_comme(\"${1:autre sprite}\")", "prend sa position et sa rotation"),
        ("self.objet3d.attacher(\"${1:parent}\")", "devient son enfant : il bouge et tourne avec lui"),
        ("self.objet3d.detacher()", "redevient libre, à la même place"),
        ("self.objet3d.distance(\"${1:autre sprite}\")", "distance en mètres"),
    ],
    "Vraie 3D : matériau et shaders": [
        ("self.objet3d.couleur(\"${1:#ff8800}\")", "sa couleur"),
        ("self.objet3d.materiau(rugosite=${1:0.6}, metal=${2:0}, opacite=${3:1})", "de 0 à 1 : miroir ou mat, plastique ou métal, invisible ou plein"),
        ("self.objet3d.emission(\"${1:#ffcc00}\", ${2:1})", "la lumière que sa surface émet"),
        ("self.objet3d.shader(\"${1:lave}\")", "lave, eau, néon, hologramme, arc-en-ciel, dessin animé, pierre ou aucun"),
        ("self.objet3d.shader(\"\"\"\n${1:couleur = vec3(uv, sin(temps));}\n\"\"\")", "ton shader de fragments : change couleur, lumiere et opacite avec temps, uv, position, monde, normale, bord et choc"),
        ("self.objet3d.shader_sommets(\"\"\"\n${1:position.y += 0.2 * sin(position.x * 4.0 + temps);}\n\"\"\")", "ton shader de sommets : déforme l'objet en changeant position"),
    ],
    "Vraie 3D : physique": [
        ("self.objet3d.corps_rigide(\"${1:dynamique}\", masse=${2:1}, rotation=\"${3:libre}\")", "dynamique, cinématique, statique, capteur ou aucun; rotation libre ou bloquée"),
        ("self.objet3d.collisionneur(\"${1:capsule}\")", "automatique, boîte, boule, capsule, cylindre, cône ou enveloppe"),
        ("self.objet3d.surface(rebond=${1:0.2}, friction=${2:0.6})", "comment il rebondit et glisse"),
        ("self.objet3d.vitesse", "(x, y, z) en m/s"),
        ("self.objet3d.rapidite", "sa vitesse en un seul nombre"),
        ("self.objet3d.avancer(${1:5})", "marche vers son avant, en m/s; à répéter à chaque image"),
        ("self.objet3d.sauter(${1:6})", "saute, s'il est posé sur quelque chose"),
        ("self.objet3d.impulsion(${1:0}, ${2:2}, ${3:-5}, \"${4:local}\")", "un coup d'un instant : change la vitesse de impulsion ÷ masse"),
        ("self.objet3d.force(${1:0}, ${2:12}, ${3:0}, \"${4:monde}\")", "une poussée en newtons, à répéter à chaque image"),
        ("self.objet3d.au_sol()", "vrai s'il est posé sur quelque chose"),
        ("self.objet3d.touche(\"${1:autre sprite}\")", "vrai s'il touche ce sprite ou un de ses clones"),
        ("self.objet3d.choc", "la force du coup qu'il vient de recevoir, ou 0"),
        ("self.objet3d.obstacle_devant()", "lance un rayon : distance du premier obstacle devant"),
        ("self.objet3d.exploser(${1:12}, ${2:4})", "repousse tout ce qui est dynamique autour : force, rayon"),
    ],
    "Vraie 3D : animation": [
        ("yield from self.objet3d.animer(\"${1:rotation}\", ${2:0}, ${3:90}, ${4:0}, ${5:0.5}, \"${6:douce}\")", "va à cette image clé : position, rotation ou echelle; linéaire, douce, accélère, freine, élastique ou rebondit"),
        ("self.objet3d.animation(\"${1:marche}\", \"${2:en boucle}\", ${3:0.2})", "joue une animation du modèle .glb; en boucle ou une fois; fondu en secondes"),
    ],
    "Vraie 3D : particules et son": [
        ("self.objet3d.particules(${1:20}, \"${2:#ffb347}\", taille=${3:0.3}, vitesse=${4:4}, duree=${5:1})", "lance des particules; à chaque image, un jet continu"),
        ("self.objet3d.jet(${1:0}, ${2:1}, ${3:0}, ouverture=${4:40}, gravite=${5:0}, melange=\"${6:additif}\")", "règle les prochaines particules : direction, cône en degrés, gravité; additif (feu) ou normal (fumée)"),
        ("self.objet3d.portee_du_son = ${1:20}", "ses sons viennent de sa place et s'éteignent à cette distance, en mètres"),
    ],
    "Clones et sons": [
        ("self.creer_clone()", "crée une copie de ce sprite"),
        ("self.supprimer_ce_clone()", "retire ce clone"),
        ("self.est_clone", "vrai pour un clone"),
        ("jeu.sprite(\"${1:nom}\")", "un autre sprite, pour lire ou changer ses variables"),
        ("self.jouer_son(\"${1:nom}\")", "joue un son du sprite"),
        ("self.volume", "volume en %"),
    ],
    "Musique et piano": [
        ("yield from self.note(${1:60}, ${2:0.5})", "joue une note pendant tant de temps; 60 est le do du milieu"),
        ("yield from self.tambour(${1:1}, ${2:0.25})", "frappe un tambour, de 1 à 18"),
        ("yield from self.silence(${1:0.25})", "attend tant de temps"),
        ("self.instrument", "de 1 (piano) à 21, comme dans Scratch"),
        ("jeu.tempo", "vitesse de la musique, en temps par minute"),
        ("jeu.piano.jouer_avec(self)", "fait entendre le piano MIDI avec l'instrument de ce sprite"),
        ("jeu.piano.note", "la dernière note jouée au piano MIDI; @quand_piano démarre un script à chaque note"),
        ("jeu.piano.force", "force de la dernière note, de 1 à 100"),
        ("jeu.piano.enfoncee(${1:60})", "vrai si cette touche du piano est enfoncée"),
    ],
    "Calculs": [
        ("hasard(${1:1}, ${2:10})", "nombre au hasard entre les deux"),
        ("arrondir(${1:n})", "au plus proche entier"),
        ("sinus(${1:angle})", "d'un angle en degrés"),
        ("cosinus(${1:angle})", "d'un angle en degrés"),
        ("nombre(${1:v})", "convertit en nombre, comme Scratch"),
        ("texte(${1:v})", "convertit en texte, comme Scratch"),
    ],
}
EXPLIQUE = {}
for _outils in AIDE.values():
    for _code, _aide in _outils:
        _m = re.match(r"(?:yield (?:from )?)?((?:\w+\.)*\w+)", _code)
        EXPLIQUE.setdefault(_m.group(1), _aide)
EXPLIQUE["jeu.joueur"] = "un joueur : jeu.joueur(1).appuie(\"A\")"
SPRITE = {n for n in dir(marquis.Sprite(marquis.Jeu())) if not n.startswith("_")} | {"nom"}
JEU = {n for n in dir(marquis.Jeu()) if not n.startswith("_")}


# ---------------------------------------------------------------- le contexte
def contexte(projet, bloc, genre):
    """Traduit le projet (project.json) autour du bloc. Rend ce qui l'entoure
    dans le fichier Python et ce qui est disponible à cet endroit."""
    p = json.loads(projet) if isinstance(projet, str) else projet
    cible = next(c for c in p["targets"] if bloc in c["blocks"])
    valeur = genre != "python"
    for c in p["targets"]:
        for x in c["costumes"]:
            x["dataFormat"] = "png"  # les images ne sont pas envoyées ici
    cible["blocks"][bloc]["inputs"]["CODE"] = [1, [10, MARQUE]]
    texte = _traduire(p)
    if texte is None or MARQUE not in texte:
        _rattacher(cible, bloc, valeur)
        texte = _traduire(p)
    if texte is None or MARQUE not in texte:
        texte = _secours(cible, valeur)
    if valeur:
        avant, apres = texte.split(MARQUE, 1)
        return {"avant": avant, "apres": apres, "retrait": None, "sprite": cible["name"]}
    lignes = texte.split("\n")
    i = next(i for i, l in enumerate(lignes) if l.strip() == MARQUE)
    retrait = len(lignes[i]) - len(lignes[i].lstrip())
    return {"avant": "".join(l + "\n" for l in lignes[:i]), "apres": "\n" + "\n".join(lignes[i + 1:]),
            "retrait": retrait, "sprite": cible["name"]}


def _traduire(p):
    """Le jeu en Python, même s'il contient des blocs inconnus ou du Python à corriger."""
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w") as z:
        z.writestr("project.json", json.dumps(p))
    tampon.name = "jeu.sb3"
    try:
        return traduire.Projet(tampon, analyse=True).python()
    except Exception:
        return None


def _rattacher(cible, bloc, valeur):
    """Un bloc sous aucun drapeau n'est pas traduit : on lui en met un."""
    blocs, i = cible["blocks"], bloc
    while blocs[i].get("parent") and blocs[i]["parent"] in blocs:
        i = blocs[i]["parent"]
    haut = blocs[i]
    tete = {"opcode": "event_whenflagclicked", "next": "marquis-suite", "parent": None, "inputs": {}, "fields": {},
            "shadow": False, "topLevel": True, "x": 0, "y": 0}
    suite = {"opcode": "looks_say", "next": None, "parent": "marquis-tete", "fields": {}, "shadow": False, "topLevel": False,
             "inputs": {"MESSAGE": [3, i, [10, ""]]}}
    if haut["opcode"].startswith(("event_", "procedures_definition", "control_start_as")):
        return
    haut.update(topLevel=False)
    if not valeur or i != bloc:
        tete["next"] = i  # un bloc à empiler, ou un bloc qui contient la valeur
        if haut["opcode"].startswith(("operator_", "sensing_", "data_item", "data_length")):
            tete["next"] = "marquis-suite"
    blocs["marquis-tete"] = tete
    if tete["next"] == "marquis-suite":
        blocs["marquis-suite"] = suite


def _secours(cible, valeur):
    """Le minimum, si le projet ne se laisse pas traduire du tout."""
    noms, pris = [], set()
    for v in list(cible.get("variables", {}).values()) + list(cible.get("lists", {}).values()):
        noms.append("    %s = %s" % (traduire.identifiant(v[0], pris), "Liste()" if isinstance(v[1], list) else traduire.litteral(v[1]).texte))
    return "\n".join(["from marquis import *", 'jeu = Jeu("jeu")', "", "class %s(Sprite):" % traduire.nom_de_classe(cible["name"], set())]
                     + noms + ["    def au_drapeau(self):", "        " + ("x = (%s)" % MARQUE if valeur else MARQUE), ""])


class Texte:
    """Le fichier complet, et le bout qu'on y édite."""

    def __init__(self, code, ctx):
        self.code, self.ctx = code, ctx
        avant, apres, self.retrait = ctx.get("avant", ""), ctx.get("apres", ""), ctx.get("retrait", 0)
        self.haut = avant.count("\n")
        self.lignes = code.split("\n")
        self.valeur = self.retrait is None
        if self.valeur:
            # Le commentaire et l'espace autour d'une valeur ne gênent pas entre parenthèses.
            self.decalages = [len(avant) - avant.rfind("\n") - 1] + [0] * (len(self.lignes) - 1)
            self.tout = avant + code + ("\n" if "#" in self.lignes[-1] else "") + apres
        else:
            colles = _dans_un_texte(code)
            self.decalages = [0 if i in colles else self.retrait for i in range(1, len(self.lignes) + 1)]
            self.tout = avant + "\n".join(" " * d + l for d, l in zip(self.decalages, self.lignes)) + apres

    def vers(self, ligne, colonne):
        """Position de l'éditeur (à partir de 1) -> position de jedi."""
        return ligne + self.haut, colonne - 1 + self.decalages[ligne - 1]

    def depuis(self, ligne, colonne=0):
        """L'inverse, ou None hors du bout édité."""
        l = ligne - self.haut
        if not 1 <= l <= len(self.lignes):
            return None
        c = colonne - self.decalages[l - 1]
        if c < 0 or c > len(self.lignes[l - 1]):
            return None if colonne else (l, 1)
        return l, c + 1

    def script(self):
        return jedi.Script(self.tout, path="/jeu_en_cours.py", environment=ENVIRONNEMENT, project=PROJET)

    def classe(self, ligne):
        """Lignes de la classe (le sprite) qui contient cette ligne du fichier."""
        toutes = self.tout.split("\n")
        debut = next((i for i in range(min(ligne, len(toutes)) - 1, -1, -1) if re.match(r"class \w", toutes[i])), None)
        if debut is None:
            return []
        fin = next((i for i in range(debut + 1, len(toutes)) if re.match(r"[^\s#)]", toutes[i])), len(toutes))
        return toutes[debut:fin]


def _dans_un_texte(code):
    """Les lignes qui commencent à l'intérieur d'un texte sur plusieurs lignes."""
    lignes = set()
    f = parso.parse(code).get_first_leaf()
    while f:
        if f.type in ("string", "fstring_string"):
            lignes.update(range(f.start_pos[0] + 1, f.end_pos[0] + 1))
        f = f.get_next_leaf()
    return lignes


def _type(valeur):
    v = valeur.strip()
    if v.startswith("Liste"):
        return "liste"
    if v in ("True", "False"):
        return "vrai ou faux"
    if v[:1] in "\"'":
        return "texte"
    return "nombre" if re.match(r"-?[\d.]", v) else ""


def variables_du_jeu(texte):
    return {n: _type(v) for n, v in re.findall(r"^jeu\.(\w+) = (.*)$", texte, re.M)}


def variables_du_sprite(lignes):
    trouvees = {}
    for l in lignes:
        m = re.match(r"    (\w+) = (.*)", l)
        if m and m.group(1) not in ("nom", "costumes", "sons", "depart"):
            trouvees[m.group(1)] = _type(m.group(2))
    for l in lignes:
        for nom in re.findall(r"\bself\.(\w+) = ", l):
            if nom not in SPRITE:
                trouvees.setdefault(nom, "")
    return trouvees


def methodes(lignes):
    """{nom: (paramètres, prend du temps)} des méthodes d'une classe."""
    trouvees, nom = {}, None
    for l in lignes:
        m = re.match(r"    def (\w+)\(self(?:, )?(.*?)\)\s*:", l)
        if m:
            nom = m.group(1)
            trouvees[nom] = (m.group(2), False)
        elif nom and re.search(r"(^|[^\w\"'#])yield\b", l.split("#")[0]) and not re.match(r"    \S", l):
            trouvees[nom] = (trouvees[nom][0], True)
    return trouvees


def disponible(ctx, code, ligne=1):
    """Ce que la colonne « Disponible ici » montre."""
    t = Texte(code, ctx)
    classe = t.classe(t.haut + ligne)
    haut = t.tout.split("\n")[:t.haut + ligne]
    tete = next((l for l in reversed(haut) if re.match(r"    def |class ", l)), "")
    tete = "" if tete.startswith("class ") else tete
    params = [p.strip() for p in re.sub(r".*?\(self,?|\)\s*:.*", "", tete).split(",") if p.strip()] if "(self, " in tete else []
    # Les noms donnés plus haut dans le même script.
    corps = haut[len(haut) - 1 - haut[::-1].index(tete):] if tete else []
    locales = []
    for l in corps[:-1]:
        for m in re.finditer(r"^\s+(?:for )?([A-Za-zÀ-ÿ_]\w*)(?= = | in )", l):
            if m.group(1) not in locales + params:
                locales.append(m.group(1))
    perso = [("yield from " if attend else "") + "self.%s(%s)" % (n, ", ".join(
        "${%d:%s}" % (i, a.strip()) for i, a in enumerate(filter(None, args.split(",")), 1)))
        for n, (args, attend) in methodes(classe).items() if not _est_un_script(classe, n)]
    groupes = [("Reçu par ce bloc", [(p, "") for p in params]),
               ("Dans ce script", [(n, "") for n in locales if n != "_"]),
               ("Variables de ce sprite", [("self." + n, g) for n, g in variables_du_sprite(classe).items()]),
               ("Variables pour tous", [("jeu." + n, g) for n, g in variables_du_jeu(t.tout).items()]),
               ("Mes blocs", [(c, "") for c in perso])]
    aide = [(n, [x for x in l if not t.valeur or not x[0].startswith(("yield", "while", "for"))]) for n, l in AIDE.items()]
    return [{"nom": n, "ouvert": i < len(groupes), "choix": [{"code": c, "aide": a} for c, a in l]}
            for i, (n, l) in enumerate(groupes + aide) if l]


def _est_un_script(classe, nom):
    i = next(i for i, l in enumerate(classe) if re.match(r"    def %s\(" % nom, l))
    return classe[i - 1].strip().startswith("@")


# ---------------------------------------------------------------- pendant qu'on écrit
def completer(ctx, code, ligne, colonne):
    t = Texte(code, ctx)
    l, c = t.vers(ligne, colonne)
    debut = t.lignes[ligne - 1][:colonne - 1]
    m = re.search(r"\b(self|jeu)\.(\w*)$", debut)
    vus, sorties = set(), []

    def ajouter(nom, genre, detail="", rang="5", inserer=None, aide=""):
        if nom not in vus:
            vus.add(nom)
            sorties.append({"nom": nom, "genre": genre, "detail": detail, "rang": rang + nom, "inserer": inserer or nom, "aide": aide})

    qui = m.group(1) if m else None
    lignes_classe = t.classe(l)
    if qui:
        miennes = variables_du_sprite(lignes_classe) if qui == "self" else variables_du_jeu(t.tout)
        for n, g in miennes.items():
            ajouter(n, "variable", g or "variable", "1")
        if qui == "self":
            for n, (args, attend) in methodes(lignes_classe).items():
                if not _est_un_script(lignes_classe, n):
                    ajouter(n, "bloc", "mon bloc" + (" (yield from)" if attend else ""), "2", n + "(" + ("$1" if args else "") + ")")
        for complet in EXPLIQUE:
            q, _, n = complet.partition(".")
            if q == qui and "." not in n:
                ajouter(n, *_genre_moteur(q, n), "3", _appel(q, n), EXPLIQUE[complet])
        for n in sorted(SPRITE if qui == "self" else JEU):
            ajouter(n, *_genre_moteur(qui, n), "4", _appel(qui, n))
        return sorties
    if re.search(r"(^|[^\w.])\w*$", debut) and not re.search(r"[\"']\w*$", debut):
        for g in disponible(ctx, code, ligne)[:2]:
            if g["nom"] in ("Reçu par ce bloc", "Dans ce script"):
                for x in g["choix"]:
                    ajouter(x["code"], "variable", g["nom"].lower(), "1")
        for n in ("self", "jeu"):
            ajouter(n, "variable", "ce sprite" if n == "self" else "le jeu", "2")
    try:
        for x in t.script().complete(l, c):
            if x.name.startswith("_") and not debut.endswith("_"):
                continue
            moteur = x.name in marquis.__all__
            if not moteur and hasattr(builtins, x.name) and x.name not in COURANTS and not re.search(r"\.\w*$", debut):
                rang = "9"
            else:
                rang = "3" if moteur else "4"
            genre = {"function": "fonction", "class": "classe", "module": "module", "keyword": "mot", "instance": "variable",
                     "statement": "variable", "param": "variable", "property": "variable"}.get(x.type, "variable")
            appel = genre == "fonction" or x.name == "attendre"
            ajouter(x.name, genre, "", rang, x.name + "($1)" if appel else None, EXPLIQUE.get(x.name, ""))
    except Exception:
        pass  # jedi se perd parfois dans un code à moitié écrit
    return sorties


COURANTS = {"range", "len", "print", "min", "max", "abs", "round", "int", "float", "str", "sum", "sorted", "enumerate", "zip", "list", "dict"}


def _objet(qui, nom):
    return getattr(marquis.Sprite if qui == "self" else marquis.Jeu, nom, None)


def _genre_moteur(qui, nom):
    o = _objet(qui, nom)
    if inspect.isgeneratorfunction(o):
        return "fonction", "yield from"
    return ("fonction", "") if callable(o) else ("propriete", "")


def _appel(qui, nom):
    o = _objet(qui, nom)
    if not callable(o):
        return nom
    return nom + ("($1)" if len(inspect.signature(o).parameters) > 1 else "()")


def survoler(ctx, code, ligne, colonne):
    t = Texte(code, ctx)
    m = next((m for m in re.finditer(r"(?:\b(?:self|jeu)\.)?\w+", t.lignes[ligne - 1])
              if m.start() < colonne <= m.end() + 1), None)
    if not m:
        return None
    mot = m.group(0)
    qui, _, nom = mot.rpartition(".")
    l, _c = t.vers(ligne, colonne)
    titre, aide = "", EXPLIQUE.get(mot, "")
    if qui == "self" and nom in variables_du_sprite(t.classe(l)):
        titre, aide = mot, "variable de ce sprite " + _entre(variables_du_sprite(t.classe(l))[nom])
    elif qui == "jeu" and nom in variables_du_jeu(t.tout):
        titre, aide = mot, "variable pour tous les sprites " + _entre(variables_du_jeu(t.tout)[nom])
    elif qui == "self" and nom in methodes(t.classe(l)):
        args, attend = methodes(t.classe(l))[nom]
        titre, aide = "%sself.%s(%s)" % ("yield from " if attend else "", nom, args), "mon bloc"
    else:
        o = _objet(qui, nom) if qui else getattr(marquis, mot, None) if mot in marquis.__all__ else None
        if callable(o):
            params = str(inspect.signature(o)).replace("(self, ", "(").replace("(self)", "()")
            titre = ("yield from " if inspect.isgeneratorfunction(o) else "") + mot + params
            aide = aide or inspect.getdoc(o) or ""
        elif aide:
            titre = mot
        else:
            try:
                x = next(iter(t.script().infer(l, t.vers(ligne, m.end())[1])), None)
            except Exception:
                x = None
            if x is None:
                return None
            titre = x.description if x.type != "module" else "module " + x.name
            aide = (x.docstring(raw=True) or "").split("\n\n")[0]
    return {"titre": titre, "aide": aide.strip()}


def _entre(genre):
    return "(%s)" % genre if genre else ""


def signature(ctx, code, ligne, colonne):
    t = Texte(code, ctx)
    try:
        s = next(iter(t.script().get_signatures(*t.vers(ligne, colonne))), None)
    except Exception:
        return None
    if s is None:
        return None
    return {"nom": s.name, "params": [p.to_string() for p in s.params], "actif": s.index if s.index is not None else 0,
            "aide": next((a for n, a in EXPLIQUE.items() if n.split(".")[-1] == s.name), "")}


# ---------------------------------------------------------------- couleurs
GENRES = ["sprite", "jeu", "parametre", "moteur", "fonction", "mienne", "classe", "constante", "soi"]


def couleurs(ctx, code):
    """Les mots à colorer, au format de Monaco : 5 nombres par mot."""
    t = Texte(code, ctx)
    mots, sortie, precedent = _dans_un_texte(code), [], (1, 0)
    jeu = set(variables_du_jeu(t.tout))
    feuille = parso.parse(code).get_first_leaf()
    classes = {}
    while feuille:
        f, feuille = feuille, feuille.get_next_leaf()
        if f.type != "name":
            continue
        ligne, colonne = f.start_pos
        lignes = t.classe(ligne + t.haut)
        cle = lignes[0] if lignes else ""
        if cle not in classes:
            classes[cle] = set(variables_du_sprite(lignes)), set(methodes(lignes))
        miennes, blocs = classes[cle]
        point, avant = f.get_previous_leaf(), None
        if point is not None and point.value == ".":
            avant = getattr(point.get_previous_leaf(), "value", None)
        genre = None
        if avant is not None:
            if avant == "self":
                genre = "sprite" if f.value in miennes else "mienne" if f.value in blocs else "moteur" if f.value in SPRITE else None
            elif avant == "jeu":
                genre = "jeu" if f.value in jeu else "moteur" if f.value in JEU else None
        elif f.value in ("self", "jeu"):
            genre = "soi"
        elif f.value in ("SOURIS", "BORD", "AU_HASARD", "IMAGE_SUIVANTE"):
            genre = "constante"
        elif f.value in marquis.__all__:
            genre = "classe" if f.value[0].isupper() else "fonction"
        elif _est_un_parametre(f, t):
            genre = "parametre"
        if genre:
            l0, c0 = precedent
            sortie += [ligne - l0, colonne - (c0 if ligne == l0 else 0), len(f.value), GENRES.index(genre), 0]
            precedent = ligne, colonne
    return sortie


def _est_un_parametre(f, t):
    fonction = f.search_ancestor("funcdef")
    if fonction is not None:
        return f.value in [p.name.value for p in fonction.get_params()]
    avant = t.ctx.get("avant", "")
    tete = re.findall(r"^    def \w+\(self, (.*?)\):", avant, re.M)
    derniere = re.findall(r"^    def (.*)", avant, re.M)
    return bool(tete and derniere and "(self, " in derniere[-1] and f.value in tete[-1].split(", "))


# ---------------------------------------------------------------- erreurs
TRADUITS = {
    messages.UndefinedName: lambda m: "« %s » n'existe pas" % m.message_args[0],
    messages.UnusedImport: lambda m: "import inutile : %s" % m.message_args[0],
    messages.UndefinedLocal: lambda m: "« %s » est lu avant d'avoir une valeur" % m.message_args[0],
    messages.UnusedVariable: lambda m: "« %s » ne sert pas" % m.message_args[0],
    messages.RedefinedWhileUnused: lambda m: "« %s » est défini deux fois (ligne %s)" % (m.message_args[0], getattr(m.message_args[1], "lineno", m.message_args[1])),
    messages.IsLiteral: lambda m: "pour comparer des valeurs, écris « == »",
    messages.FStringMissingPlaceholders: lambda m: "ce texte f\"…\" n'a pas de {…}",
}


def erreurs(ctx, code):
    """[(ligne, colonne, fin, grave, message)] dans le bout édité."""
    t = Texte(code, ctx)
    trouvees = []
    syntaxe = _syntaxe(code, t)
    if syntaxe:
        return [syntaxe]
    try:
        arbre = ast.parse(t.tout)
    except (SyntaxError, ValueError):
        return []  # une erreur ailleurs dans le projet

    def noter(ligne, colonne, message, grave=False, longueur=0):
        p = t.depuis(ligne, colonne)
        if p:
            l, c = p
            fin = c + longueur if longueur else len(t.lignes[l - 1]) + 1
            trouvees.append((l, c, max(fin, c + 1), grave, message))

    sans_etoile = t.tout.replace("from marquis import *", "from marquis import " + ", ".join(marquis.__all__), 1)
    try:
        for m in checker.Checker(ast.parse(sans_etoile), filename="jeu").messages:
            if type(m) in TRADUITS and not (type(m) is messages.UnusedImport and "marquis" in str(m.message_args[0])):
                nom = m.message_args[0] if m.message_args and isinstance(m.message_args[0], str) else ""
                noter(m.lineno, _colonne(t, m.lineno, m.col), TRADUITS[type(m)](m), type(m) in (messages.UndefinedName, messages.UndefinedLocal), len(nom))
    except Exception:
        pass
    jeu = JEU | set(variables_du_jeu(t.tout)) | set(re.findall(r"\bjeu\.(\w+) = ", t.tout))
    for classe in [n for n in arbre.body if isinstance(n, ast.ClassDef)]:
        lignes = t.classe(classe.lineno)
        siennes = set(variables_du_sprite(lignes)) | set(methodes(lignes)) | SPRITE
        du_temps = {n: attend for n, (_, attend) in methodes(lignes).items()}
        for n in ast.walk(classe):
            if not (isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name)) or n.attr.startswith("__"):
                continue
            if isinstance(n.ctx, ast.Load) and (n.value.id == "self" and n.attr not in siennes or n.value.id == "jeu" and n.attr not in jeu):
                quoi = "ce sprite n'a pas" if n.value.id == "self" else "le jeu n'a pas"
                noter(n.end_lineno, _colonne(t, n.end_lineno, n.end_col_offset) - len(n.attr),
                      "%s de « %s »%s" % (quoi, n.attr, _proche(n.attr, siennes if n.value.id == "self" else jeu)), False, len(n.attr))
        for ligne, message in traduire.conseils(classe, du_temps.get):
            brute = t.tout.split("\n")[ligne - 1]
            noter(ligne, len(brute) - len(brute.lstrip()), message, True)
    return sorted(set(trouvees))


def _colonne(t, ligne, octets):
    return len(t.tout.split("\n")[ligne - 1].encode()[:octets].decode(errors="ignore"))


def _proche(nom, noms):
    import difflib
    p = difflib.get_close_matches(nom, [n for n in noms if not n.startswith("_")], 1, 0.75)
    return ". Est-ce « %s » ?" % p[0] if p else ""


def _syntaxe(code, t):
    if t.valeur and not re.sub(r"#.*", "", code).strip():
        return 1, 1, 2, True, "écris une valeur, par exemple self.x + 10"
    seul = code if not t.valeur else code.strip() if code.strip()[0] != "#" else code
    try:
        # Jugé dans une fonction : « return » et « yield » y sont permis.
        ast.parse(seul, mode="eval" if t.valeur else "exec", feature_version=(3, 7))
        compile(t.tout, "jeu", "exec", dont_inherit=True)
    except SyntaxError as e:
        if t.ctx.get("provisoire") and "outside" in e.msg:
            return None  # on ne sait pas encore dans quoi ce code va
        ligne, colonne = e.lineno or 1, e.offset or 1
        if not 1 <= ligne <= len(t.lignes) or "outside" in e.msg or e.text and e.text.strip() not in code:
            if "function" not in e.msg and "loop" not in e.msg:
                return None
            p = t.depuis(ligne, max(0, colonne - 1))
            if not p:
                return None
            ligne, colonne = p
        ligne = min(ligne, len(t.lignes))
        longueur = len(t.lignes[ligne - 1])
        colonne = min(max(1, colonne), longueur + 1)
        fin = e.end_offset if e.end_lineno == e.lineno and (e.end_offset or 0) > colonne else longueur + 1
        return ligne, colonne, max(fin, colonne + 1), True, traduire.francais(e.msg)
    except ValueError as e:
        return 1, 1, 2, True, str(e)
    return None


def plan(code):
    """Les sprites et leurs scripts, pour se promener dans le fichier : [(ligne, niveau, nom)]."""
    sorties, decorateur = [], ""
    for i, l in enumerate(code.split("\n"), 1):
        m = re.match(r"class (\w+)\((Sprite|Scene)\)", l)
        if m:
            sorties.append((i, 0, m.group(1)))
        elif re.match(r"    @", l):
            decorateur = l.strip()
        elif re.match(r"    def \w", l):
            nom = re.match(r"    def (\w+)", l).group(1)
            sorties.append((i, 1, _titre(decorateur) or nom))
            decorateur = ""
    return sorties


def _titre(d):
    m = re.match(r'@quand_(\w+)(?:\((.*)\))?', d)
    if not m:
        return ""
    quoi, v = m.group(1), (m.group(2) or "").strip("\"'")
    return {"drapeau": "au départ", "recoit": "reçoit « %s »" % v, "touche": "touche %s" % v, "clique": "quand on clique",
            "clone": "devient un clone", "fond": "fond « %s »" % v, "chrono": "chrono > %s" % v}.get(quoi, quoi)
