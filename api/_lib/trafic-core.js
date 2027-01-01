// Calculs de la section « Trafic du site » (fonctions pures, testées dans
// src/test/admin-trafic.test.ts). Entrée : compteurs par jour (voir trafic.js).
import { ajoute, resoudre, tranches, granulariteAuto, duree } from "./periodes.js";

/** Additionne les compteurs d'une liste de jours. */
function cumul(jours, donnees, prefixe) {
  const o = {};
  for (const j of jours) for (const [k, v] of Object.entries(donnees[j]?.[prefixe] || {})) o[k] = (o[k] || 0) + v;
  return o;
}
const trie = (o) => Object.entries(o).filter(([, v]) => v > 0).map(([nom, v]) => ({ nom, n: v })).sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom));
/** Les n premiers + une ligne « autres » qui regroupe le reste : la somme des lignes = le total. */
const classement = (o, n = 10) => {
  const t = trie(o);
  if (t.length <= n) return t;
  const reste = t.slice(n - 1).reduce((a, l) => a + l.n, 0);
  return [...t.slice(0, n - 1), { nom: "autres", n: reste, autres: t.length - n + 1 }];
};
const listeJours = (a, b) => tranches(a, b, "jour").map((t) => t.debut);

/** Jours (période + période précédente) dont il faut lire les compteurs. */
export function joursNecessaires(code, aujourdhui) {
  const P = resoudre(code, aujourdhui);
  if (!P) return null;
  return { P, jours: [...listeJours(P.precedente.debut, P.precedente.fin), ...listeJours(P.debut, P.fin)] };
}

/**
 * donnees : { [jour]: { t:{pv,visites,clics,favoris}, p:{}, s:{}, d:{}, c:{}, f:{} } }
 * debut   : jour de mise en service de la mesure (AAAA-MM-JJ) ou null
 * offres  : Map id -> { titre, marque, marchand, lien } pour nommer les offres cliquées
 */
export function calculer(donnees, P, granularite, debut, offres = new Map()) {
  const gran = granularite === "auto" ? granulariteAuto(P.debut, P.fin) : granularite;
  // Le jour de mise en service n'est mesuré qu'en partie.
  const mesureDepuis = debut ? ajoute(debut, 1) : null;
  const etat = (a, b) => (!debut || b < debut ? "aucune" : a < mesureDepuis ? "partielle" : "complete");

  const indic = (a, b) => {
    const t = cumul(listeJours(a, b), donnees, "t");
    const m = etat(a, b);
    const v = (x) => (m === "aucune" ? null : x || 0);
    const visites = v(t.visites), pv = v(t.pv), clics = v(t.clics);
    return {
      mesure: m, visites, pagesVues: pv, clics, favoris: v(t.favoris),
      pagesParVisite: visites ? Math.round((pv / visites) * 10) / 10 : null,
      tauxClic: visites ? Math.round((clics / visites) * 1000) / 10 : null,
    };
  };
  const cur = indic(P.debut, P.fin);
  const prec = indic(P.precedente.debut, P.precedente.fin);
  const comparable = prec.mesure === "complete";

  const jours = listeJours(P.debut, P.fin);
  // Période d'un seul jour : courbe heure par heure.
  const serieHoraire = P.debut === P.fin && etat(P.debut, P.fin) !== "aucune";
  const h = donnees[P.debut]?.h || {};
  const serie = serieHoraire ? Array.from({ length: 24 }, (_, i) => {
    const hh = String(i).padStart(2, "0");
    return { debut: P.debut, fin: P.fin, heure: hh, mesure: etat(P.debut, P.fin), visites: h[`v:${hh}`] || 0, pagesVues: h[`p:${hh}`] || 0, clics: h[`c:${hh}`] || 0 };
  }) : tranches(P.debut, P.fin, gran).map((tr) => {
    const t = cumul(listeJours(tr.debut, tr.fin), donnees, "t");
    const m = etat(tr.debut, tr.fin);
    return { debut: tr.debut, fin: tr.fin, mesure: m, visites: m === "aucune" ? null : t.visites || 0, pagesVues: m === "aucune" ? null : t.pv || 0, clics: m === "aucune" ? null : t.clics || 0 };
  });

  const clicsParOffre = cumul(jours, donnees, "c");
  const favParOffre = cumul(jours, donnees, "f");
  const offresCliquees = trie(clicsParOffre).slice(0, 15).map(({ nom, n }) => ({ id: nom, clics: n, favoris: favParOffre[nom] || 0, ...(offres.get(nom) || {}) }));
  // Clics par marchand (offres connues seulement ; le reste est regroupé).
  const parMarchand = {};
  for (const [id, n] of Object.entries(clicsParOffre)) { const m = offres.get(id)?.marchand || "autre / inconnu"; parMarchand[m] = (parMarchand[m] || 0) + n; }

  // Clics vers les boutiques par réseau d'affiliation, zone de la carte, emplacement, appareil et
  // campagne (événements « merchant_redirect » enrichis le 02/01/2027, avec consentement).
  const ev = cumul(jours, donnees, "e");
  const sous = (prefixe) => {
    const o = {};
    for (const [k, n] of Object.entries(ev)) if (k.startsWith(prefixe)) o[k.slice(prefixe.length)] = n;
    return o;
  };
  const clicsDetail = {
    reseaux: classement(sous("clic_reseau:"), 8),
    zones: classement(sous("clic_zone:"), 8),
    emplacements: classement(sous("clic_emplacement:"), 10),
    appareils: classement(sous("clic_appareil:"), 5),
    campagnes: classement(sous("clic_campagne:"), 8),
    sources: classement(sous("clic_source:"), 10),
  };

  // Partages et acquisition organique (02/01/2027). Une copie échouée est comptée à part
  // (« erreurs »), jamais comme un partage.
  const num = (o) => Object.values(o).reduce((a, n) => a + n, 0);
  const partageParOffre = cumul(jours, donnees, "g");
  const partages = {
    ouvertures: num(sous("partage_ouverture@")),
    reussis: num(sous("partage:")),
    erreurs: num(sous("partage_erreur:")),
    visites: num(sous("visite_partage:")),
    clics: ev["clic_source:partage"] || 0,
    canaux: classement(sous("partage:"), 12),
    actions: classement(sous("partage_action:"), 6),
    emplacements: classement(sous("partage@"), 8),
    erreursParCanal: classement(sous("partage_erreur:"), 6),
    visitesParCanal: classement(sous("visite_partage:"), 10),
    offres: trie(partageParOffre).slice(0, 10).map(({ nom, n }) => ({ id: nom, partages: n, clics: clicsParOffre[nom] || 0, ...(offres.get(nom) || {}) })),
  };

  return {
    clicsDetail,
    partages,
    periode: { debut: P.debut, fin: P.fin, precedente: P.precedente, granularite: serieHoraire ? "heure" : gran, jours: duree(P.debut, P.fin) },
    mesure: { debut, mesureDepuis },
    kpi: cur,
    precedent: comparable ? prec : null,
    serie,
    sources: classement(cumul(jours, donnees, "s"), 12),
    liensReseaux: classement(cumul(jours, donnees, "l"), 8),
    appareils: classement(cumul(jours, donnees, "d"), 5),
    pages: classement(cumul(jours, donnees, "p"), 12),
    offresCliquees,
    offresCliqueesTotal: Object.keys(clicsParOffre).length,
    marchands: classement(parMarchand, 10),
  };
}
