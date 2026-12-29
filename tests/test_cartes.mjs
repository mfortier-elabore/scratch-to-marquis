// node tests/test_cartes.mjs : les cartes de murs dans le code Python.
import {trouverCartes,appels,arrierePlans,changements} from '../outils/editeur-python/src/cartes.js';
import assert from 'node:assert';
const appliquer=(c,b)=>b.sort((x,y)=>y.debut-x.debut).reduce((s,{debut,fin,texte})=>s.slice(0,debut)+texte+s.slice(fin),c);
const est=r=>r.length>2;
const code=`from marquis import *\n\njeu = Jeu("x")\njeu.a = 0\njeu.prix = Liste([1, 2.5, 3])\njeu.niveau_été = Liste([\n    "111",  # haut\n    '1 1',\n    111,\n])\n\n\nclass Fond(Scene):\n    nom = "Stage"\n    costumes = [\n        Costume("fond", "images/f.png", centre=(1, 2)),\n    ]\n\n    @quand_drapeau\n    def x(self):\n        jeu.vue3d.murs(jeu.niveau_été, 32)\n\n\njeu.jouer()\n`;
const c=trouverCartes(code,est);assert.deepEqual(c.map(x=>[x.nom,x.rangees,x.ligne]),[['niveau_été',['111','1 1','111'],6]]);
assert.deepEqual(appels(code),[{nom:'niveau_été',taille:32,ligne:21}]);
const res=appliquer(code,changements(code,c,{cartes:{'niveau_été':['22'],carte_2:['3','4']}},[{nom:'mur 2 bois',fichier:'images/b.png',largeur:64,hauteur:64}]));
assert.match(res, /jeu.niveau_été = Liste\(\[\n    "22",\n\]\)\njeu.carte_2 = Liste\(\[\n    "3",\n    "4",\n\]\)/);
assert.match(res, /\n        Costume\("mur 2 bois", "images\/b.png", centre=\(32, 32\)\),\n    \]/);
