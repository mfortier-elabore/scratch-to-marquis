// node tests/test_cartes.mjs : les cartes de murs dans le code Python.
import {trouverCartes,trouverSprites,ecranDe,appels,arrierePlans,changements} from '../outils/editeur-python/src/cartes.js';
import assert from 'node:assert';
const appliquer=(c,b)=>b.sort((x,y)=>y.debut-x.debut).reduce((s,{debut,fin,texte})=>s.slice(0,debut)+texte+s.slice(fin),c);
const est=r=>r.length>2;
const code=`from marquis import *\n\njeu = Jeu("x")\njeu.a = 0\njeu.prix = Liste([1, 2.5, 3])\njeu.niveau_été = Liste([\n    "111",  # haut\n    '1 1',\n    111,\n])\n\n\nclass Fond(Scene):\n    nom = "Stage"\n    costumes = [\n        Costume("fond", "images/f.png", centre=(1, 2)),\n    ]\n\n    @quand_drapeau\n    def x(self):\n        jeu.vue3d.murs(jeu.niveau_été, 32)\n\n\njeu.jouer()\n`;
const c=trouverCartes(code,est);assert.deepEqual(c.map(x=>[x.nom,x.rangees,x.ligne]),[['niveau_été',['111','1 1','111'],6]]);
assert.deepEqual(appels(code),[{nom:'niveau_été',niveau:false,taille:32,ligne:21}]);
const res=appliquer(code,changements(code,c,{cartes:{'niveau_été':['22'],carte_2:['3','4']}},[{nom:'mur 2 bois',fichier:'images/b.png',largeur:64,hauteur:64}]));
assert.match(res, /jeu.niveau_été = Liste\(\[\n    "22",\n\]\)\njeu.carte_2 = Liste\(\[\n    "3",\n    "4",\n\]\)/);
assert.match(res, /\n        Costume\("mur 2 bois", "images\/b.png", centre=\(32, 32\)\),\n    \]/);

// Un niveau en tuiles, un genre changé et un sprite déplacé.
const jeu=`from marquis import *\n\njeu = Jeu("n", largeur=320, hauteur=240, images_par_seconde=30)\njeu.sol = Liste([\n    "  1",\n    "111",\n    "111",\n])\n\n\nclass Fond(Scene):\n    nom = "Stage"\n    costumes = [\n        Costume("tuile 1 solide herbe", "images/h.png", centre=(20, 20)),\n    ]\n\n\nclass Chat(Sprite):\n    nom = "Le chat"\n    costumes = [\n        Costume("a", "images/a.png", centre=(10, 12.5), echelle=2),\n        Costume("b", "images/b.png", centre=(5, 6)),\n    ]\n    depart = {"x": 3, "y": 4, "taille": 50, "costume": 2}\n\n    @quand_drapeau\n    def au_drapeau(self):\n        jeu.decor.poser(jeu.sol, 40)\n        self.aller_a(-100, 20.5)\n        self.aller_a(0, 0)\n        while True:\n            if jeu.decor.est_tombe(self):\n                self.aller_a(-100, 20.5)\n            yield\n\n\nclass Autre(Sprite):\n    nom = "Autre"\n    costumes = [\n        Costume("a", "images/a.png", centre=(1, 1)),\n    ]\n\n\njeu.jouer()\n`;
assert.deepEqual(ecranDe(jeu),[320,240]);
const sprites=trouverSprites(jeu);
assert.deepEqual(sprites.map(({debut,corps,...s})=>s),[
  {id:'Chat',nom:'Le chat',x:-100,y:20.5,fichier:'images/b.png',centre:[5,6],echelle:1,taille:50},
  {id:'Autre',nom:'Autre',x:0,y:0,fichier:'images/a.png',centre:[1,1],echelle:1,taille:100}]);
const niveaux=trouverCartes(jeu,est,true);
assert.deepEqual(niveaux.map(n=>[n.nom,n.niveau]),[['sol',true]]);
assert.deepEqual(trouverCartes(jeu,est),[]);
const neuf=appliquer(jeu,changements(jeu,niveaux,{cartes:{sol:['1']},renoms:[{nom:'tuile 1 solide herbe',nouveau:'tuile 1 plateforme herbe'}],sprites:[{id:'Chat',x:7,y:-8}]},[],sprites));
assert.match(neuf,/Costume\("tuile 1 plateforme herbe", "images\/h.png"/);
assert.equal(neuf.match(/self\.aller_a\(7, -8\)/g).length,2);
assert.match(neuf,/self\.aller_a\(0, 0\)/);
assert.match(neuf,/depart = \{"x": 7, "y": -8, "taille": 50, "costume": 2\}/);
