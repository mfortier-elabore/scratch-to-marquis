// De quoi juger une partie dans `quand(p, memoire)`. Chaque fonction rend vrai
// quand c'est réussi, ou la phrase qui dit ce qui manque. En pygame, `p.jeu` est
// le dernier témoin envoyé par web/jeu.html, dix fois par seconde au plus.

export const loin = (a, z) => Math.hypot(...a.map((v, i) => v - z[i]));
export const objet = (p, nom) => p.jeu.objets.find(o => o.nom === nom && !o.clone) || {position: [0, 0, 0], rotation: [0, 0, 0], ecran: [0, 0], vitesse: [0, 0, 0]};
export const clones = (p, nom) => p.jeu.objets.filter(o => o.nom === nom && o.clone);
export const essaye = (p, vue) => p.jeu.vues.some(v => v.startsWith(vue));
export const touche = (p, t) => p.jeu.touches.some(v => v.toLowerCase() === t);

// Il suffit que le jeu roule assez longtemps pour qu'on ait vu quelque chose.
export const regarde = (secondes = 2) => p => p.jeu.temps >= secondes || 'Regarde bien…';

// Le plus loin que ce point est allé de son départ.
export const parcouru = (m, cle, point) => {
    const t = m[cle] = m[cle] || {depart: point, max: 0};
    return t.max = Math.max(t.max, loin(point, t.depart));
};

// Deux allures bien différentes, tenues chacune un moment, dans la même partie.
export const deuxAllures = (m, vitesse, facteur, plancher, tenue = 3) => {
    m.tenue = Math.abs(vitesse - m.avant) <= 0.05 * vitesse ? m.tenue + 1 : 0;
    m.avant = vitesse;
    if (vitesse > plancher && m.tenue >= tenue) {
        m.lente = Math.min(m.lente ?? vitesse, vitesse);
        m.rapide = Math.max(m.rapide ?? vitesse, vitesse);
    }
    return m.rapide >= facteur * m.lente || (m.lente ? 'Tu avances. Maintenant, change de vitesse.' : false);
};

// Une valeur écrite dans un bloc. Un bloc rond compte pour « peut-être bon ».
export const ecrit = (v, test) => (v && typeof v === 'object') || v !== null && test(Number(v));
export const rvb = c => (/^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : null);

// La hauteur calculée par « position.y += …; » à l'origine, ou null si la
// formule sort de ce qu'on sait lire.
export const hauteurAuCentre = code => {
    const m = /position\.y\s*\+=([^;]*);/.exec(code);
    if (!m) return null;
    const f = m[1].replace(/position\.[xz]/g, '0.0').replace(/\btemps\b/g, 't');
    if (!/^(?:\s|[\d.]+|[-+*/()]|\bt\b|\b(?:sin|cos)\b)+$/.test(f)) return null;
    try {
        const calcul = new Function('t', 'sin', 'cos', `return ${f};`);
        return t => calcul(t, Math.sin, Math.cos);
    } catch (e) { return null; }
};
