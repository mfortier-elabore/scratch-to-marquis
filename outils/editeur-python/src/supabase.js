// Les projets en ligne dans Supabase, par son API web (voir web/enligne/base.sql).
// Le projet, qui est un .zip, est rangé fichier par fichier sous le nom de son contenu :
// seul ce qui a changé est envoyé. La table garde le plan pour refaire le .zip.
import {unzipSync, zipSync, deflateSync, inflateSync} from 'fflate';

const MORCEAU = 5000000, RANGEMENT = 'marquis:enligne';

export class Erreur extends Error {}
// Le projet en ligne n'est plus celui qu'on connaît.
export class Conflit extends Erreur { constructor() { super('Ce projet vient de changer en ligne. Recommence.'); } }

const hexa = octets => [...octets].map(n => n.toString(16).padStart(2, '0')).join('');
const empreinte = async octets => hexa(new Uint8Array(await crypto.subtle.digest('SHA-256', octets)));
const nouvelId = () => [...crypto.getRandomValues(new Uint8Array(20))].map(n => (n % 36).toString(36)).join('');
const parSix = async (liste, action) => {
  const reste = [...liste];
  await Promise.all(Array.from({length: 6}, async () => { while (reste.length) await action(reste.shift()); }));
};

// Le plan : [[chemin dans le zip, empreinte, taille comprimée]]
const morceaux = ([, sha, taille]) => Array.from({length: Math.max(1, Math.ceil(taille / MORCEAU))}, (_, i) =>
  [`${sha}-${i}`, Math.max(0, Math.min(MORCEAU, taille - i * MORCEAU))]);
const morceauxDe = plan => new Map(plan.flatMap(morceaux));

export class Supabase {
  constructor({adresse, cle}) {
    this.adresse = adresse.replace(/\/+$/, '');
    this.cle = cle;
  }
  // Relu chaque fois : l'éditeur de blocs et l'éditeur Python partagent la même connexion.
  get compte() { try { return JSON.parse(localStorage.getItem(RANGEMENT)); } catch (e) { return null; } }
  garder(d) {
    const compte = {courriel: d.user.email, id: d.user.id, jeton: d.access_token, suite: d.refresh_token, fin: Date.now() + d.expires_in * 1000};
    localStorage.setItem(RANGEMENT, JSON.stringify(compte));
    return compte;
  }

  async appel(chemin, {methode = 'GET', corps, entetes = {}, jeton} = {}) {
    const octets = corps instanceof Uint8Array;
    let r;
    try {
      r = await fetch(this.adresse + chemin, {
        method: methode, signal: AbortSignal.timeout(180000), cache: 'no-store',
        headers: {apikey: this.cle, ...(jeton && {authorization: `Bearer ${jeton}`}),
          ...(corps && {'content-type': octets ? 'application/octet-stream' : 'application/json'}), ...entetes},
        body: octets ? corps : corps && JSON.stringify(corps)
      });
    } catch (e) {
      throw new Erreur(navigator.onLine === false ? 'Pas d\'Internet pour le moment.'
        : 'La base en ligne ne répond pas. Après une semaine sans visite, elle s\'endort : la personne qui l\'a créée peut la réveiller sur supabase.com (Resume project).');
    }
    if (r.ok) return r;
    const texte = await r.text();
    let d = {};
    try { d = JSON.parse(texte); } catch (e) { /* pas du JSON */ }
    const e = new Erreur(r.status === 429 ? 'Trop de demandes en peu de temps. Réessaie dans une minute.'
      : r.status === 540 || r.status >= 520 ? 'La base en ligne dort ou ne répond pas. La personne qui l\'a créée peut la réveiller sur supabase.com (Resume project).'
        : `Le service en ligne a refusé (${r.status}${d.message || d.msg ? ` : ${d.message || d.msg}` : ''}).`);
    e.statut = r.status;
    e.code = String(d.statusCode || d.error_code || d.code || '');
    throw e;
  }

  // ------------------------------------------------------------------ connexion
  async brancher(courriel, motDePasse) {
    try {
      const r = await this.appel('/auth/v1/token?grant_type=password', {methode: 'POST', corps: {email: courriel.trim(), password: motDePasse}});
      this.garder(await r.json());
    } catch (e) {
      throw e.statut === 400 ? new Erreur('Le courriel ou le mot de passe n\'est pas le bon.') : e;
    }
  }
  debrancher() {
    const c = this.compte;
    localStorage.removeItem(RANGEMENT);
    if (c) this.appel('/auth/v1/logout?scope=local', {methode: 'POST', jeton: c.jeton}).catch(() => {});
  }
  // Un jeton de suite sert une seule fois : une page à la fois le renouvelle.
  async session() {
    let c = this.compte;
    if (c && c.fin > Date.now() + 60000) return c;
    return navigator.locks.request(RANGEMENT, async () => {
      c = this.compte;
      if (!c) throw new Erreur('Il faut se connecter de nouveau.');
      if (c.fin > Date.now() + 60000) return c;
      try {
        return this.garder(await (await this.appel('/auth/v1/token?grant_type=refresh_token', {methode: 'POST', corps: {refresh_token: c.suite}})).json());
      } catch (e) {
        if (!(e.statut >= 400 && e.statut < 500 && e.statut !== 429)) throw e;
        localStorage.removeItem(RANGEMENT);
        throw new Erreur('Il faut se connecter de nouveau.');
      }
    });
  }
  async demander(chemin, options = {}) { return this.appel(chemin, {...options, jeton: (await this.session()).jeton}); }
  async table(suite, options) { return (await this.demander(`/rest/v1/projets?${suite}`, options)).json(); }

  // ------------------------------------------------------------------- projets
  async lister() {
    const lignes = await this.table('select=id,nom,genre,taille,jete,version,maj&order=maj.desc&limit=500');
    return lignes.map(({maj, ...p}) => ({...p, date: Date.parse(maj)}));
  }
  async fiche(id) {
    const [f] = await this.table(`id=eq.${id}&select=nom,plan,version`);
    if (!f) throw new Erreur('Ce projet n\'est plus en ligne.');
    return f;
  }
  async changer(id, version, champs) {
    const [f] = await this.table(`id=eq.${id}&version=eq.${version}&select=version`, {methode: 'PATCH', corps: champs, entetes: {prefer: 'return=representation'}});
    if (!f) throw new Conflit();
    return f.version;
  }
  async retirer(id, liste) {
    const {id: compte} = await this.session(), tous = [...liste];
    for (let i = 0; i < tous.length; i += 500) {
      await this.demander('/storage/v1/object/projets', {methode: 'DELETE', corps: {prefixes: tous.slice(i, i + 500).map(m => `${compte}/${id}/${m}`)}});
    }
  }

  // lien : {id, version} du projet remplacé, ou null pour un nouveau.
  async enregistrer({nom, genre, octets, lien, surProgres = () => {}}) {
    const {id: compte} = await this.session();
    const avant = lien ? await this.fiche(lien.id) : null;
    if (avant && avant.version !== lien.version) throw new Conflit();
    const id = lien ? lien.id : nouvelId(), deja = morceauxDe(avant ? avant.plan : []);
    const connus = new Map((avant ? avant.plan : []).map(p => [p[1], p[2]]));
    const plan = [], envois = [];
    for (const [chemin, contenu] of Object.entries(unzipSync(octets))) {
      if (chemin.endsWith('/')) continue;
      const sha = await empreinte(contenu);
      if (!connus.has(sha)) {
        const donnees = deflateSync(contenu, {level: 6});
        connus.set(sha, donnees.length);
        morceaux([chemin, sha, donnees.length]).forEach(([m, n], i) => envois.push([m, donnees.subarray(i * MORCEAU, i * MORCEAU + n)]));
      }
      plan.push([chemin, sha, connus.get(sha)]);
    }
    const total = envois.reduce((s, [, d]) => s + d.length, 0);
    let fait = 0;
    surProgres(0, total);
    try {
      await parSix(envois, async ([m, d]) => {
        try {
          await this.demander(`/storage/v1/object/projets/${compte}/${id}/${m}`, {methode: 'POST', corps: d});
        } catch (e) {
          if (e.code !== '409' && e.statut !== 409) throw e; // déjà là, avec le même contenu
        }
        surProgres(fait += d.length, total);
      });
      const garde = morceauxDe(plan), taille = [...garde.values()].reduce((s, n) => s + n, 0);
      const champs = {nom: nom.slice(0, 100), genre, taille, plan, jete: false};
      const version = avant ? await this.changer(id, avant.version, champs)
        : (await this.table('select=version', {methode: 'POST', corps: {id, ...champs}, entetes: {prefer: 'return=representation'}}))[0].version;
      // La nouvelle version est en place : ce qui ne sert plus peut partir. Un échec ici ne perd rien.
      await this.retirer(id, [...deja.keys()].filter(m => !garde.has(m))).catch(() => {});
      return {id, version};
    } catch (e) {
      // Un nouveau projet inachevé ne doit pas garder de place.
      if (!avant) await this.retirer(id, envois.map(([m]) => m)).catch(() => {});
      throw e;
    }
  }

  async lire(id, surProgres = () => {}) {
    const {id: compte} = await this.session();
    // Si un autre appareil enregistre pendant la lecture, on relit la nouvelle version.
    for (let essai = 0; ; essai++) {
      const {plan, version, nom} = await this.fiche(id);
      const liste = morceauxDe(plan), recus = new Map();
      const total = [...liste.values()].reduce((s, n) => s + n, 0);
      let fait = 0;
      surProgres(0, total);
      try {
        await parSix(liste, async ([m, n]) => {
          recus.set(m, new Uint8Array(await (await this.demander(`/storage/v1/object/authenticated/projets/${compte}/${id}/${m}`)).arrayBuffer()));
          surProgres(fait += n, total);
        });
      } catch (e) {
        if (essai < 2 && (await this.fiche(id)).version !== version) continue;
        throw e;
      }
      const contenu = {};
      for (const p of plan) {
        const donnees = new Uint8Array(p[2]);
        morceaux(p).forEach(([m], i) => donnees.set(recus.get(m), i * MORCEAU));
        contenu[p[0]] = inflateSync(donnees);
        if (await empreinte(contenu[p[0]]) !== p[1]) throw new Erreur('Ce projet est abîmé en ligne.');
      }
      return {octets: zipSync(contenu, {level: 6}), nom, lien: {id, version}};
    }
  }

  async jeter(id, version, jete) { await this.changer(id, version, {jete}); }
  async effacer(id, version) {
    const {plan} = await this.fiche(id);
    const [f] = await this.table(`id=eq.${id}&version=eq.${version}&select=id`, {methode: 'DELETE', entetes: {prefer: 'return=representation'}});
    if (!f) throw new Conflit();
    await this.retirer(id, morceauxDe(plan).keys()).catch(() => {});
  }
}
