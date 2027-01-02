// Affiliation : module central, commun au site (cartes, fiche offre, comparateur, vitrine des
// soldes, pages premium), aux fonctions serveur (api/) et au contrôle quotidien du catalogue
// (scripts/controle-affiliations.mjs).
//
// Principe : une offre n'est proposée aux visiteurs que si son lien vers la boutique est un lien
// d'affiliation Goldeals Club vérifié. Aucun lien marchand « nu » n'est utilisé en secours
// (l'ancienne logique `affiliate_url || product_url` pouvait le faire).
//
// Le réseau d'une offre se lit dans son lien (domaine, chemin, paramètres), recoupé avec le champ
// `source` du flux. Jamais d'après le préfixe de l'identifiant : les offres Daisycon (« awin-D… »)
// et Kwanko (« awin-K… ») ont aussi un identifiant en « awin- » (héritage de l'import).
//
// Ajouter un réseau : une entrée dans RESEAUX (détection, vérification, sous-identifiant). Tout le
// reste (cartes, contrôle quotidien, tableau de bord, alertes) en profite sans autre modification.
//
// Les vérifications sont faites sur le texte du lien, sans jamais le suivre : aucun clic
// artificiel n'est envoyé aux réseaux.

/** Statuts d'un lien. Seul « valide » permet de proposer l'offre. */
export const STATUTS = {
  valide: "Lien affilié vérifié",
  a_verifier: "Réseau reconnu, identifiant éditeur non vérifiable",
  invalide: "Lien affilié invalide",
  non_affilie: "Lien marchand non affilié",
  manquant: "Lien affilié absent",
};

const hote = (u) => u.hostname.toLowerCase().replace(/^www\./, "");
const param = (u, ...noms) => {
  for (const n of noms) {
    const v = u.searchParams.get(n);
    if (v !== null && v !== "") return v;
  }
  return "";
};
const propre = (v, max) => String(v || "").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, max);
/**
 * Ajoute ou remplace des paramètres dans un lien SANS réécrire le reste de l'adresse : les
 * paramètres encodés et les signatures des réseaux restent octet pour octet ceux du flux.
 * Les valeurs sont déjà réduites à [A-Za-z0-9_.-] (aucun encodage nécessaire).
 */
export function poserParams(url, params) {
  let out = url;
  for (const [k, v] of Object.entries(params)) {
    if (!v) continue;
    const [base, ancre = ""] = out.split("#");
    const re = new RegExp(`([?&])${k}=[^&#]*`);
    const suite = re.test(base) ? base.replace(re, `$1${k}=${v}`) : `${base}${base.includes("?") ? "&" : "?"}${k}=${v}`;
    out = ancre ? `${suite}#${ancre}` : suite;
  }
  return out;
}

const AFFILIATIONS_CONNUES = /awin1\.com|\/c\/\?si=|metaffiliation\.com|prf\.hn|tradedoubler\.com|linksynergy\.com|anrdoezrs|jdoqocy|tkqlhce|dpbolvw|kqzyfj|sjv\.io|pxf\.io/i;

const decode = (v) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

/** Lit l'adresse de destination emballée dans un lien (ued, dl, murl, url, u), décodée. */
function destinationDe(u) {
  let brut = param(u, "ued", "murl", "url", "u", "destination");
  if (!brut) {
    const dl = param(u, "dl");
    if (dl) {
      const m = dl.match(/(?:^|[?&])(?:murl|url|u)=([^&]+)/);
      brut = m ? decode(m[1]) : "";
      if (!brut && /^[a-z]+\//i.test(dl)) brut = dl; // TradeInn : chemin relatif (« dressinn/fr/… »)
    }
  }
  return brut;
}

// ---------------------------------------------------------------------------------------------
// Registre des réseaux
// ---------------------------------------------------------------------------------------------
// actif     : partenariat en place, offres au catalogue.
// preparation : compte éditeur ouvert, intégration au catalogue pas encore faite.
// editeur   : identifiant(s) Goldeals Club sur le réseau (public : il figure dans chaque lien).
// detecter  : le lien (URL analysée) appartient-il à ce réseau ?
// verifier  : { statut, raison, editeur, annonceur } pour un lien du réseau.
// sousId    : (lien, contexte) → lien avec les sous-identifiants officiels du réseau (jamais de
//             donnée personnelle), posés sans réécrire le reste du lien (poserParams).

export const RESEAUX = {
  awin: {
    nom: "Awin",
    etat: "actif",
    editeur: "2806680",
    // pclick.php?p=&a=&m= (lien produit), cread.php?awinmid=&awinaffid=&ued= (lien profond),
    // awclick.php?mid=&id= (ancien format).
    detecter: (u) => /(^|\.)awin1\.com$/.test(u.hostname) || /(^|\.)awin\.com$/.test(u.hostname),
    verifier(u, offre) {
      const chemin = u.pathname.toLowerCase();
      const editeur = param(u, "a", "awinaffid", "id");
      const annonceur = param(u, "m", "awinmid", "mid");
      if (!/\/(pclick|cread|awclick)\.php$/.test(chemin)) return { statut: "invalide", raison: `format Awin inconnu (${chemin})` };
      if (!editeur) return { statut: "invalide", raison: "identifiant éditeur Awin absent" };
      if (editeur !== this.editeur) return { statut: "invalide", raison: `identifiant éditeur Awin incorrect (${editeur})`, editeur, annonceur, critique: true };
      if (!annonceur) return { statut: "invalide", raison: "identifiant annonceur Awin absent", editeur };
      if (chemin.endsWith("pclick.php") && !param(u, "p")) return { statut: "invalide", raison: "identifiant produit Awin absent", editeur, annonceur };
      if (chemin.endsWith("cread.php") && !param(u, "ued", "p")) return { statut: "invalide", raison: "destination Awin (ued) absente", editeur, annonceur };
      const m = /^awin-(\d+)-(.+)$/.exec(offre?.id || "");
      if (m && offre?.source !== "daisycon" && offre?.source !== "kwanko" && m[1] !== annonceur) {
        return { statut: "invalide", raison: `lien d'une autre boutique Awin (${annonceur} au lieu de ${m[1]})`, editeur, annonceur };
      }
      if (m && chemin.endsWith("pclick.php") && param(u, "p") !== m[2]) {
        return { statut: "invalide", raison: "le lien Awin vise un autre produit", editeur, annonceur };
      }
      return { statut: "valide", raison: "", editeur, annonceur };
    },
    sousId: (url, { ref, source, emplacement }) =>
      poserParams(url, { clickref: propre(ref, 50), clickref2: propre(source, 50), clickref3: propre(emplacement, 50) }),
  },

  daisycon: {
    nom: "Daisycon",
    etat: "actif",
    editeur: "460459", // média Goldeals Club
    // Lien Daisycon : https://<domaine de suivi>/c/?si=<campagne>&li=<lien>&wi=<média>&pid=…&dl=…
    // Domaines de suivi variables (fr135.net, jf79.net, rkn3.net, glp8.net…) et domaines propres
    // aux annonceurs (partners.tradeinn.com) : on reconnaît la structure, pas le domaine.
    detecter: (u) => u.pathname === "/c/" && u.searchParams.has("si") && u.searchParams.has("wi"),
    verifier(u, offre) {
      const editeur = param(u, "wi");
      const annonceur = param(u, "si");
      if (editeur !== this.editeur) return { statut: "invalide", raison: `média Daisycon incorrect (${editeur || "absent"})`, editeur, annonceur, critique: true };
      if (!/^\d+$/.test(annonceur)) return { statut: "invalide", raison: "campagne Daisycon (si) absente", editeur };
      if (!param(u, "li")) return { statut: "invalide", raison: "lien Daisycon (li) absent", editeur, annonceur };
      const m = /^awin-D(\d+)-/.exec(offre?.id || "");
      if (m && m[1] !== annonceur) return { statut: "invalide", raison: `lien d'une autre campagne Daisycon (${annonceur} au lieu de ${m[1]})`, editeur, annonceur };
      return { statut: "valide", raison: "", editeur, annonceur };
    },
    // « ws » : sous-identifiant officiel Daisycon (hors du paramètre dl, qui reste intact).
    sousId: (url, { source, emplacement }) =>
      emplacement || source ? poserParams(url, { ws: propre([source || "site", emplacement].filter(Boolean).join("-"), 60) }) : url,
  },

  kwanko: {
    nom: "Kwanko",
    etat: "actif",
    // Jeton de suivi Kwanko (« P…F0C917S1U…V4 ») : il contient l'identifiant du site éditeur.
    // Deux emplacements Goldeals Club, lus dans nos propres flux (31/12/2026).
    editeur: ["F0C917", "F0C91D"],
    // action.metaffiliation.com/trk.php?mclic=<jeton>, ou domaine de suivi propre à l'annonceur
    // (nou.deeluxe.fr/?<jeton>, izx.geographicalnorway.com/?<jeton>).
    detecter: (u) => /(^|\.)metaffiliation\.com$/.test(u.hostname) || /^\??P[0-9A-F]{6,}S\d+U[0-9A-Za-z]+V\d$/.test(u.search.replace(/^\?/, "")),
    jeton(u) {
      return u.searchParams.get("mclic") || u.search.replace(/^\?/, "");
    },
    verifier(u) {
      const jeton = this.jeton(u);
      const m = /^P([0-9A-F]+?)(F0C9[0-9A-F]{2})S\d+U[0-9A-Za-z]+V\d$/.exec(jeton);
      if (!/^P[0-9A-F]{6,}S\d+U[0-9A-Za-z]+V\d$/.test(jeton)) return { statut: "invalide", raison: "jeton de suivi Kwanko mal formé" };
      if (!m) return { statut: "a_verifier", raison: "jeton Kwanko d'un emplacement éditeur inconnu" };
      if (!this.editeur.includes(m[2])) return { statut: "invalide", raison: `emplacement éditeur Kwanko inconnu (${m[2]})`, editeur: m[2], critique: true };
      return { statut: "valide", raison: "", editeur: m[2], annonceur: m[1] };
    },
    // Pas de sous-identifiant ajouté : le jeton est signé, tout paramètre en plus risque de casser
    // l'attribution (aucune spécification Kwanko publique pour ce format).
    sousId: (url) => url,
  },

  partnerize: {
    nom: "Partnerize",
    etat: "preparation", // LN-CC, Off-White… acceptés ; flux attendus (The Level Group, 4/01/2027)
    editeur: "1011l447538",
    // https://prf.hn/click/camref:<réf>/pubref:<sous-id>/destination:<url>
    detecter: (u) => /(^|\.)prf\.hn$/.test(u.hostname),
    verifier(u) {
      if (!/\/click\/camref:[^/]+/.test(u.pathname)) return { statut: "invalide", raison: "lien Partnerize sans camref" };
      // Le camref est propre à chaque couple éditeur-campagne : l'éditeur ne s'y lit pas.
      return { statut: "a_verifier", raison: "camref Partnerize à rapprocher des campagnes du compte" };
    },
    sousId(url, { source, emplacement }) {
      if (!emplacement && !source) return url;
      const ref = propre([source || "site", emplacement].filter(Boolean).join("-"), 60);
      return ref && !/\/pubref:/.test(url) ? url.replace(/(\/click\/camref:[^/?#]+)/, `$1/pubref:${ref}`) : url;
    },
  },

  // Réseaux reconnus mais sans partenariat configuré : leurs liens ne sont jamais proposés tant
  // que l'identifiant éditeur Goldeals Club n'est pas renseigné ici.
  tradedoubler: { nom: "Tradedoubler", etat: "inactif", editeur: null, detecter: (u) => /(^|\.)tradedoubler\.com$/.test(u.hostname) },
  rakuten: { nom: "Rakuten Advertising", etat: "inactif", editeur: null, detecter: (u) => /(^|\.)linksynergy\.com$/.test(u.hostname) },
  cj: { nom: "CJ Affiliate", etat: "inactif", editeur: null, detecter: (u) => /(^|\.)(anrdoezrs\.net|jdoqocy\.com|tkqlhce\.com|dpbolvw\.net|kqzyfj\.com)$/.test(u.hostname) },
  impact: { nom: "Impact", etat: "inactif", editeur: null, detecter: (u) => /(\.sjv\.io|\.pxf\.io|\.evyy\.net)$/.test(u.hostname) },
  affilae: { nom: "Affilae", etat: "inactif", editeur: null, detecter: (u) => /(^|\.)affilae\.com$/.test(u.hostname) || u.searchParams.has("aff") && u.searchParams.has("affilae") },
};

/** Réseau d'un lien (clé de RESEAUX) ou "" s'il n'est reconnu par aucun. */
export function reseauDuLien(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "";
  }
  for (const [cle, r] of Object.entries(RESEAUX)) if (r.detecter(u)) return cle;
  return "";
}

/**
 * Analyse le lien affilié d'une offre, sans le suivre.
 * @returns {{ statut: string, reseau: string, raison: string, editeur?: string, annonceur?: string,
 *   destination?: string, repare?: boolean, critique?: boolean, url: string }}
 */
export function analyserLien(offre) {
  const brut = String(offre?.affiliate_url || "").trim();
  const declare = String(offre?.source || "").toLowerCase();
  if (!brut) return { statut: "manquant", reseau: declare, raison: "aucun lien affilié dans le flux", url: "" };
  let u;
  try {
    u = new URL(brut);
  } catch {
    return { statut: "invalide", reseau: declare, raison: "lien illisible", url: brut };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { statut: "invalide", reseau: declare, raison: `protocole ${u.protocol}`, url: brut };
  const reseau = reseauDuLien(brut);
  if (!reseau) return { statut: "non_affilie", reseau: declare, raison: `domaine ${hote(u)} : aucun réseau d'affiliation reconnu`, url: brut, critique: true };
  const r = RESEAUX[reseau];
  if (declare && RESEAUX[declare] && declare !== reseau) {
    return { statut: "invalide", reseau, raison: `flux ${RESEAUX[declare].nom} mais lien ${r.nom}`, url: brut, critique: true };
  }
  if (!r.verifier || !r.editeur) return { statut: "a_verifier", reseau, raison: `${r.nom} : aucun partenariat configuré`, url: brut };
  const destination = destinationDe(u);
  if (destination && AFFILIATIONS_CONNUES.test(destination)) {
    return { statut: "invalide", reseau, raison: "double affiliation (un lien affilié dans un autre)", url: brut, destination };
  }
  const v = r.verifier(u, offre);
  return { ...v, reseau, url: brut, destination };
}

// Forme la plus fréquente (lien produit Awin standard, ~60 % du catalogue) : vérifiée sans analyser
// l'adresse, pour que le tri du catalogue reste instantané sur téléphone. Mêmes règles que verifier().
const AWIN_PCLICK = /^https:\/\/www\.awin1\.com\/pclick\.php\?p=([^&#]+)&a=2806680&m=(\d+)$/;

// Deuxième forme fréquente (Daisycon, ~40 % du catalogue, 02/01/2027) : /c/?si=<campagne>&li=<lien>&wi=460459&…
// Mêmes règles que RESEAUX.daisycon.verifier, plus le contrôle de double affiliation sur la destination.
const DAISYCON_LIEN = /^https:\/\/[a-z0-9.-]+\/c\/\?si=(\d+)&li=\d+&wi=460459(?:&|$)/;

/** L'offre peut-elle être proposée aux visiteurs (lien affilié vérifié) ? */
export function lienPubliable(offre) {
  const url = offre?.affiliate_url || "";
  const m = AWIN_PCLICK.exec(url);
  const src = offre?.source || "";
  if (m && (src === "awin" || src === "") && `awin-${m[2]}-${m[1]}` === offre?.id) return true;
  const dc = DAISYCON_LIEN.exec(url);
  if (dc && (src === "daisycon" || src === "")) {
    const id = /^awin-D(\d+)-/.exec(offre?.id || "");
    const reste = url.slice(dc[0].length);
    // destination (paramètre dl) sans autre lien affilié, même encodée deux fois
    if ((!id || id[1] === dc[1]) && !AFFILIATIONS_CONNUES.test(decode(decode(reste)))) return true;
  }
  return analyserLien(offre).statut === "valide";
}

/**
 * Lien à ouvrir au clic vers la boutique : le lien affilié vérifié, avec les sous-identifiants
 * officiels du réseau (source de la visite, emplacement, référence du clic). null si le lien
 * n'est pas vérifié : aucune redirection marchande n'est alors proposée.
 */
export function lienSortant(offre, contexte = {}) {
  const a = analyserLien(offre);
  if (a.statut !== "valide") return null;
  const r = RESEAUX[a.reseau];
  return r.sousId ? r.sousId(a.url, contexte) : a.url;
}

/** Nom lisible d'un réseau. */
export const nomReseau = (cle) => RESEAUX[cle]?.nom || (cle ? cle : "inconnu");
