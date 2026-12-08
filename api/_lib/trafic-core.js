// Calculs de la section « Trafic du site » (fonctions pures, testées dans
// src/test/admin-trafic.test.ts). Entrée : compteurs par jour (voir trafic.js).
import { ajoute, resoudre, tranches, granulariteAuto, duree } from "./periodes.js";

/** Additionne les compteurs d'une liste de jours. */
function cumul(jours, donnees, prefixe) {
  const o = {};
  for (const j of jours) for (const [k, v] of Object.entries(donnees[j]?.[prefixe] || {})) o[k] = (o[k] || 0) + v;
  return o;
}
const classement = (o, n = 10) => Object.entries(o).map(([nom, v]) => ({ nom, n: v })).sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom)).slice(0, n);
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
  const serie = tranches(P.debut, P.fin, gran).map((tr) => {
    const t = cumul(listeJours(tr.debut, tr.fin), donnees, "t");
    const m = etat(tr.debut, tr.fin);
    return { debut: tr.debut, fin: tr.fin, mesure: m, visites: m === "aucune" ? null : t.visites || 0, pagesVues: m === "aucune" ? null : t.pv || 0, clics: m === "aucune" ? null : t.clics || 0 };
  });

  const clicsParOffre = cumul(jours, donnees, "c");
  const favParOffre = cumul(jours, donnees, "f");
  const offresCliquees = classement(clicsParOffre, 15).map(({ nom, n }) => ({ id: nom, clics: n, favoris: favParOffre[nom] || 0, ...(offres.get(nom) || {}) }));
  // Clics par marchand (offres connues seulement ; le reste est regroupé).
  const parMarchand = {};
  for (const [id, n] of Object.entries(clicsParOffre)) { const m = offres.get(id)?.marchand || "autre / inconnu"; parMarchand[m] = (parMarchand[m] || 0) + n; }

  return {
    periode: { debut: P.debut, fin: P.fin, precedente: P.precedente, granularite: gran, jours: duree(P.debut, P.fin) },
    mesure: { debut, mesureDepuis },
    kpi: cur,
    precedent: comparable ? prec : null,
    serie,
    sources: classement(cumul(jours, donnees, "s"), 12),
    appareils: classement(cumul(jours, donnees, "d"), 5),
    pages: classement(cumul(jours, donnees, "p"), 12),
    offresCliquees,
    marchands: classement(parMarchand, 10),
  };
}
