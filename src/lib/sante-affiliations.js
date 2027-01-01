// Santé des affiliations : calculs communs au contrôle quotidien du catalogue
// (scripts/controle-affiliations.mjs, avant publication), aux alertes e-mail (api/affiliations.js)
// et au tableau de bord /admin (vérification en direct des offres réellement servies).
//
// Ne confond jamais un lien techniquement valide avec une commission : ce rapport dit seulement si
// chaque offre proposée renvoie vers la boutique avec un lien d'affiliation Goldeals Club correct.

import { analyserLien, RESEAUX, nomReseau, STATUTS } from "./affiliation.js";
import { awinLinkFromId } from "./catalogue-compact.js";

/** Seuils des alertes (variations normales du catalogue tolérées). */
export const SEUILS = {
  // Part d'offres écartées au-delà de laquelle le catalogue du jour n'est PAS publié (le
  // précédent reste en ligne) : une règle trop stricte ou un flux cassé ne vide pas le site.
  exclusionMaxPart: 0.08,
  exclusionMaxNombre: 800,
  // Baisse inhabituelle d'une boutique par rapport au contrôle précédent.
  baisseBoutiquePart: 0.5,
  baisseBoutiqueMin: 40,
  // Baisse inhabituelle du catalogue entier.
  baisseCataloguePart: 0.2,
  // Un contrôle plus ancien que ce délai est considéré comme non exécuté.
  delaiControleHeures: 30,
};

const HISTORIQUE_MAX = 60;
const ANOMALIES_MAX = 3000;

/** Lien lisible sans ses jetons : domaine, chemin et nom des paramètres (valeurs raccourcies). */
export function lienMasque(url) {
  try {
    const u = new URL(url);
    const p = [...u.searchParams.entries()].map(([k, v]) => `${k}=${v.length > 8 ? `${v.slice(0, 4)}…` : v}`).join("&");
    return `${u.host}${u.pathname}${p ? `?${p}` : u.search ? "?…" : ""}`;
  } catch {
    return String(url || "").slice(0, 40);
  }
}

/** Réparation officiellement possible : lien produit Awin standard déduit de l'identifiant. */
function reparer(o) {
  if (o.affiliate_url) return null;
  if (String(o.source || "awin") !== "awin") return null;
  return awinLinkFromId(o.id);
}

/**
 * Analyse un catalogue. Ne modifie pas les offres passées ; renvoie la liste des offres gardées.
 * @param {object[]} offres catalogue complet (public/deals.json) ou premium
 * @returns {{ gardees: object[], ecartees: object[], reparees: number, lignes: Map }}
 */
export function analyserCatalogue(offres, { espace = "catalogue", pub = new Set(), populaires = new Set() } = {}) {
  const gardees = [];
  const ecartees = [];
  const anomalies = [];
  let reparees = 0;
  const lignes = new Map(); // « réseau|boutique » → compteurs
  for (const brute of offres || []) {
    let o = brute;
    const lien = reparer(o);
    if (lien) {
      o = { ...o, affiliate_url: lien };
      reparees++;
    }
    const a = analyserLien(o);
    const reseau = a.reseau || String(o.source || "") || "inconnu";
    const cle = `${reseau}|${o.merchant || "?"}`;
    const l = lignes.get(cle) || { reseau, marchand: o.merchant || "?", espace, importees: 0, valides: 0, invalides: 0, non_verifiables: 0, ecartees: 0, reparees: 0 };
    l.importees++;
    if (lien) l.reparees++;
    if (a.statut === "valide") {
      l.valides++;
      gardees.push(o);
    } else {
      if (a.statut === "a_verifier") l.non_verifiables++;
      else l.invalides++;
      l.ecartees++;
      ecartees.push(o);
      anomalies.push({
        id: o.id, titre: o.title || "", marque: o.brand || "", marchand: o.merchant || "", reseau, espace,
        statut: a.statut, raison: a.raison, critique: !!a.critique, lien: lienMasque(a.url),
        pub: pub.has(o.id), populaire: populaires.has(o.id),
      });
    }
    lignes.set(cle, l);
  }
  return { gardees, ecartees, anomalies, reparees, lignes };
}

const pct = (n, d) => (d > 0 ? Math.round((n / d) * 10000) / 100 : null);

/**
 * Rapport complet du contrôle quotidien.
 * @param {object} p
 * @param {object[]} p.catalogue catalogue du jour, complet (avant exclusion)
 * @param {object[]} p.premium offres premium (espace Luxe / pages de marque)
 * @param {object[]} p.servies offres effectivement servies (catalogue compacté remis en forme), après exclusion
 * @param {object|null} p.precedent rapport précédent (historique, comparaisons)
 * @param {string[]} p.idsPub offres des publicités en cours
 */
export function construireRapport({ catalogue, premium = [], servies = null, precedent = null, idsPub = [], pubAbsentes = [], maj = null, maintenant = new Date() }) {
  const pub = new Set(idsPub);
  const cat = analyserCatalogue(catalogue, { espace: "catalogue", pub });
  const pre = analyserCatalogue(premium, { espace: "premium", pub });
  // Offres servies : le catalogue compacté, remis en forme comme le fait le site. Vérifie aussi
  // que la compaction n'a cassé aucun lien (reconstruction du lien Awin depuis l'identifiant).
  const serv = servies ? analyserCatalogue(servies, { espace: "servi", pub }) : null;

  const lignes = [...cat.lignes.values(), ...pre.lignes.values()].map((l) => ({
    ...l,
    publiees: l.valides,
    couverture: pct(l.valides, l.importees),
  }));
  const importees = cat.gardees.length + cat.ecartees.length + pre.gardees.length + pre.ecartees.length;
  const valides = cat.gardees.length + pre.gardees.length;
  const publiees = serv ? serv.gardees.length + serv.ecartees.length + pre.gardees.length : valides;
  const publieesValides = serv ? serv.gardees.length + pre.gardees.length : valides;
  const anomalies = [...cat.anomalies, ...pre.anomalies];
  const compte = (s) => anomalies.filter((a) => a.statut === s).length;

  // Comparaison avec le contrôle précédent (boutiques disparues ou en forte baisse).
  const avant = new Map((precedent?.lignes || []).map((l) => [`${l.reseau}|${l.marchand}`, l]));
  const variations = [];
  for (const [cle, l0] of avant) {
    const l1 = lignes.find((l) => `${l.reseau}|${l.marchand}` === cle);
    const n0 = l0.publiees ?? l0.valides ?? 0;
    const n1 = l1 ? l1.publiees : 0;
    if (!l1 && n0 > 0) variations.push({ reseau: l0.reseau, marchand: l0.marchand, avant: n0, apres: 0, type: "disparue" });
    else if (n0 >= SEUILS.baisseBoutiqueMin && n1 < n0 * (1 - SEUILS.baisseBoutiquePart)) variations.push({ reseau: l0.reseau, marchand: l0.marchand, avant: n0, apres: n1, type: "baisse" });
  }
  const totalAvant = precedent?.resume?.publiees ?? null;
  const baisseCatalogue = totalAvant ? publiees < totalAvant * (1 - SEUILS.baisseCataloguePart) : false;

  // Réseaux : actifs (offres au catalogue), en préparation, reconnus sans partenariat.
  const reseauxPresents = [...new Set(lignes.filter((l) => l.importees > 0).map((l) => l.reseau))];
  const reseauxEnPanne = reseauxPresents.filter((r) => {
    const ls = lignes.filter((l) => l.reseau === r);
    const imp = ls.reduce((t, l) => t + l.importees, 0);
    return imp >= 20 && ls.reduce((t, l) => t + l.valides, 0) === 0;
  });
  const reseauxAttendus = Object.entries(RESEAUX).filter(([, r]) => r.etat === "actif").map(([k]) => k);
  const reseauxAbsents = reseauxAttendus.filter((r) => !reseauxPresents.includes(r) && (precedent?.reseaux?.presents || []).includes(r));

  const servieInvalides = serv ? serv.anomalies.length : 0;
  const critiques = anomalies.filter((a) => a.critique).length;
  const pubAnomalies = anomalies.filter((a) => a.pub);

  let niveau = "vert";
  const motifs = [];
  if (servieInvalides > 0) motifs.push({ niveau: "rouge", texte: `${servieInvalides} offre(s) publiée(s) sans lien affilié valide` });
  if (critiques > 0) motifs.push({ niveau: "rouge", texte: `${critiques} lien(s) avec un identifiant éditeur incorrect ou non affilié (écartés)` });
  if (reseauxEnPanne.length) motifs.push({ niveau: "rouge", texte: `réseau entier sans lien valide : ${reseauxEnPanne.map(nomReseau).join(", ")}` });
  if (pubAnomalies.length) motifs.push({ niveau: "rouge", texte: `${pubAnomalies.length} offre(s) de la publicité sans lien affilié valide` });
  if (pubAbsentes.length) motifs.push({ niveau: "orange", texte: `offre(s) de la publicité absente(s) du catalogue : ${pubAbsentes.join(", ")}` });
  if (anomalies.length > 0) motifs.push({ niveau: "orange", texte: `${anomalies.length} offre(s) écartée(s) de la publication` });
  if (compte("a_verifier") > 0) motifs.push({ niveau: "orange", texte: `${compte("a_verifier")} lien(s) non vérifiable(s)` });
  for (const v of variations) motifs.push({ niveau: "orange", texte: v.type === "disparue" ? `${v.marchand} a disparu du catalogue (${v.avant} offres la veille)` : `${v.marchand} : ${v.avant} → ${v.apres} offres` });
  if (baisseCatalogue) motifs.push({ niveau: "orange", texte: `baisse du catalogue : ${totalAvant} → ${publiees} offres` });
  if (reseauxAbsents.length) motifs.push({ niveau: "orange", texte: `aucune offre ${reseauxAbsents.map(nomReseau).join(", ")} aujourd'hui` });
  if (motifs.some((m) => m.niveau === "rouge")) niveau = "rouge";
  else if (motifs.length) niveau = "orange";

  const resume = {
    couverture: pct(publieesValides, publiees),
    couvertureAvantExclusion: pct(valides, importees),
    importees,
    publiees,
    valides: publieesValides,
    manquants: compte("manquant"),
    nonAffilies: compte("non_affilie"),
    invalides: compte("invalide"),
    nonVerifiables: compte("a_verifier"),
    ecartees: anomalies.length,
    reparees: cat.reparees + pre.reparees,
    marchandsEnAnomalie: new Set(anomalies.map((a) => a.marchand)).size,
    reseauxActifs: reseauxPresents.length,
    serviesInvalides: servieInvalides,
  };
  const date = maintenant.toISOString();
  const entree = { date, couverture: resume.couverture, couvertureAvantExclusion: resume.couvertureAvantExclusion, publiees, ecartees: resume.ecartees, niveau };
  const historique = [...(precedent?.historique || []).filter((h) => h.date.slice(0, 10) !== date.slice(0, 10)), entree].slice(-HISTORIQUE_MAX);

  return {
    version: 1,
    date,
    catalogueMaj: maj,
    niveau,
    motifs,
    resume,
    lignes: lignes.sort((a, b) => a.reseau.localeCompare(b.reseau) || a.marchand.localeCompare(b.marchand)),
    reseaux: {
      presents: reseauxPresents,
      configures: Object.fromEntries(Object.entries(RESEAUX).map(([k, r]) => [k, { nom: r.nom, etat: r.etat, editeur: Array.isArray(r.editeur) ? r.editeur.join(", ") : r.editeur || null }])),
    },
    variations,
    pub: { ids: [...pub], anomalies: pubAnomalies.length, absentes: pubAbsentes },
    anomalies: anomalies.sort((a, b) => Number(b.pub) - Number(a.pub) || Number(b.critique) - Number(a.critique)).slice(0, ANOMALIES_MAX),
    historique,
    seuils: SEUILS,
  };
}

/** Le catalogue du jour peut-il être publié malgré les offres écartées ? */
export function exclusionAcceptable(rapport) {
  const r = rapport.resume;
  const part = r.importees ? r.ecartees / r.importees : 1;
  if (r.importees === 0) return { ok: false, raison: "catalogue vide" };
  if (r.ecartees > SEUILS.exclusionMaxNombre || part > SEUILS.exclusionMaxPart) {
    return { ok: false, raison: `${r.ecartees} offres sans lien affilié valide (${Math.round(part * 1000) / 10} %) : au-delà du seuil, le catalogue précédent reste en ligne` };
  }
  return { ok: true, raison: "" };
}

/**
 * Vérification en direct des offres servies (tableau de bord, alertes). Même analyse, sur le
 * catalogue compacté remis en forme.
 */
export function verifierServies(servies, premium = []) {
  const s = analyserCatalogue(servies, { espace: "servi" });
  const p = analyserCatalogue(premium, { espace: "premium" });
  const total = servies.length + premium.length;
  const valides = s.gardees.length + p.gardees.length;
  return { total, valides, couverture: pct(valides, total), anomalies: [...s.anomalies, ...p.anomalies] };
}

/**
 * Incidents ouverts (clé stable → description), pour les alertes sans répétition : une alerte
 * à l'ouverture d'un incident, une notification à sa résolution.
 */
export function incidents(rapport, { servi = null, maintenant = Date.now() } = {}) {
  const out = new Map();
  if (!rapport) {
    out.set("controle-absent", { gravite: "rouge", plateforme: "toutes", marchand: "—", nombre: 0, nature: "Rapport de contrôle des affiliations introuvable", action: "aucune", reste: "Vérifier le workflow « Catalogue quotidien » sur GitHub." });
    return out;
  }
  const age = (maintenant - Date.parse(rapport.date)) / 3600e3;
  if (age > SEUILS.delaiControleHeures) {
    out.set("controle-en-retard", { gravite: "rouge", plateforme: "toutes", marchand: "—", nombre: 0, nature: `Aucun contrôle depuis ${Math.round(age)} h (import quotidien échoué ou non lancé)`, action: "le dernier catalogue sain reste en ligne", reste: "Vérifier le workflow « Catalogue quotidien » sur GitHub." });
  }
  if (servi && servi.anomalies.length) {
    const parMarchand = new Map();
    for (const a of servi.anomalies) parMarchand.set(`${a.reseau}|${a.marchand}`, [...(parMarchand.get(`${a.reseau}|${a.marchand}`) || []), a]);
    for (const [cle, as] of parMarchand) {
      out.set(`servi|${cle}`, { gravite: "rouge", plateforme: nomReseau(as[0].reseau), marchand: as[0].marchand, nombre: as.length, nature: `Offres en ligne sans lien affilié valide (${STATUTS[as[0].statut] || as[0].statut} : ${as[0].raison})`, action: "aucune (offres déjà servies)", reste: "Relancer le catalogue ; corriger le flux ou la règle du réseau." });
    }
  }
  const parCle = new Map();
  for (const a of rapport.anomalies || []) {
    const cle = `${a.critique ? "critique" : a.statut}|${a.reseau}|${a.marchand}`;
    parCle.set(cle, [...(parCle.get(cle) || []), a]);
  }
  for (const [cle, as] of parCle) {
    const a = as[0];
    const pub = as.some((x) => x.pub);
    out.set(`ecart|${cle}`, {
      gravite: a.critique || pub ? "rouge" : "orange",
      plateforme: nomReseau(a.reseau), marchand: a.marchand, nombre: as.length,
      nature: `${STATUTS[a.statut] || a.statut} : ${a.raison}${pub ? " (offre de la publicité en cours)" : ""}`,
      action: "offres écartées de la publication (réintégrées automatiquement dès que le lien redevient valide)",
      reste: pub ? "Vérifier la publicité avant de dépenser du budget." : "Vérifier le flux du partenaire.",
    });
  }
  for (const nom of rapport.pub?.absentes || []) {
    out.set(`pub-absente|${nom}`, { gravite: "orange", plateforme: "—", marchand: nom, nombre: 1, nature: "Offre de la publicité absente du catalogue (épuisée ou retirée par la boutique)", action: "la rubrique « Vus dans notre pub » propose des alternatives", reste: "Vérifier la publicité avant de dépenser du budget." });
  }
  for (const v of rapport.variations || []) {
    out.set(`variation|${v.reseau}|${v.marchand}`, { gravite: "orange", plateforme: nomReseau(v.reseau), marchand: v.marchand, nombre: v.avant - v.apres, nature: v.type === "disparue" ? `Boutique absente du catalogue (${v.avant} offres au contrôle précédent)` : `Baisse inhabituelle : ${v.avant} → ${v.apres} offres`, action: "aucune", reste: "Vérifier le flux et le statut du programme sur le réseau." });
  }
  for (const m of rapport.motifs || []) {
    if (/réseau entier/.test(m.texte)) out.set(`reseau-panne|${m.texte}`, { gravite: "rouge", plateforme: m.texte.split(": ").pop(), marchand: "toutes", nombre: 0, nature: m.texte, action: "offres du réseau écartées", reste: "Vérifier le compte éditeur et les flux du réseau." });
  }
  return out;
}
