// Calculs du tableau de bord « Bons plans » (fonctions pures, testées dans
// src/test/admin-deals.test.ts).
//
// Définitions :
//  - Nouvelle offre : première détection (vu_1) dans la période, jour de Paris.
//    Une offre revue plusieurs fois n'est comptée qu'une fois ; une offre est
//    identifiée par marchand + produit, donc le même produit chez deux
//    marchands = deux offres.
//  - Offre en ligne sur la période : détectée au plus tard le dernier jour et
//    encore vue au moins le premier jour.
//  - Clics / favoris : date de l'événement (jour de Paris), indépendamment de
//    la date de détection de l'offre.
//  - Une valeur `null` veut dire « non mesuré » (avant le début du suivi ou
//    collecte absente) ; 0 veut dire « mesuré, aucune activité ».

import { jourParis, ajoute, resoudre, tranches, granulariteAuto, historiqueDisponible, min, max } from "./periodes.js";

export const TAILLE_PAGE = 50;

/**
 * Décode l'historique compressé (scripts/deals-history.py, version 3).
 * Une offre = un produit (une couleur) chez un marchand ; `ids` contient tous
 * ses identifiants Awin (une par taille), pour rattacher les clics.
 * Les marques écrites avec des casses différentes (ADIDAS, adidas, Adidas)
 * sont regroupées sous l'écriture la plus fréquente.
 */
export function decoderHistorique(doc) {
  const c = doc.colonnes;
  const ix = Object.fromEntries(c.map((n, i) => [n, i]));
  const compteMarque = new Map();
  for (const r of doc.offres) { const m = doc.marques[r[ix.marque]]; compteMarque.set(m, (compteMarque.get(m) || 0) + 1); }
  const canon = new Map();
  for (const [m, n] of [...compteMarque].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const k = m.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    if (!canon.has(k)) canon.set(k, m);
    canon.set(m, canon.get(k));
  }
  const offres = doc.offres.map((r) => ({
    id: r[ix.id],
    ids: ix.ids != null ? String(r[ix.ids]).split(" ") : [r[ix.id]],
    titre: r[ix.titre],
    marque: canon.get(doc.marques[r[ix.marque]]),
    marchand: doc.marchands[r[ix.marchand]],
    categorie: doc.categories[r[ix.categorie]],
    prixInitial: r[ix.prix_initial],
    prix: r[ix.prix],
    remise: r[ix.remise],
    lien: r[ix.lien],
    j1: jourParis(r[ix.vu_1] * 60000),
    jn: jourParis(r[ix.vu_n] * 60000),
    ini: r[ix.ini] === 1,
  }));
  const parId = new Map();
  for (const o of offres) for (const i of o.ids) parId.set(i, o);
  for (const o of offres) parId.set(o.id, o);
  return {
    offres,
    parId,
    premierJour: jourParis(doc.debut * 60000),
    dernierJour: jourParis(doc.maj * 60000),
    maj: new Date(doc.maj * 60000).toISOString(),
  };
}

/**
 * Événements agrégés : lignes { deal_id, jour, n }. Renvoie un index
 * id -> [[jour, n], …] et le total par jour.
 */
export function indexerEvenements(lignes) {
  const parId = new Map();
  for (const { deal_id, jour, n } of lignes) {
    if (!parId.has(deal_id)) parId.set(deal_id, []);
    parId.get(deal_id).push([jour, Number(n)]);
  }
  return parId;
}

const somme = (liste, a, b) => {
  let s = 0;
  if (liste) for (const [j, n] of liste) if (j >= a && j <= b) s += n;
  return s;
};

export function mediane(valeurs) {
  if (!valeurs.length) return null;
  const v = [...valeurs].sort((x, y) => x - y);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

const liste = (x) => (Array.isArray(x) ? x : x ? String(x).split("|").filter(Boolean) : []);

/** Normalise les paramètres reçus (query string). */
export function lireRequete(q) {
  const num = (v) => (v === undefined || v === "" || v === null || isNaN(+v) ? null : +v);
  return {
    periode: q.periode || "j30",
    granularite: ["jour", "semaine", "mois"].includes(q.granularite) ? q.granularite : "auto",
    portee: q.portee === "actives" ? "actives" : "nouvelles",
    marques: liste(q.marques),
    marchands: liste(q.marchands),
    categories: liste(q.categories),
    prixMin: num(q.prixMin),
    prixMax: num(q.prixMax),
    remiseMin: num(q.remiseMin),
    detail: q.detail || "base",
    detailValeur: q.detailValeur || "",
    recherche: (q.recherche || "").trim().toLowerCase(),
    tri: ["remise", "recence", "clics", "prix", "favoris"].includes(q.tri) ? q.tri : "remise",
    page: Math.max(1, parseInt(q.page) || 1),
    classementTri: ["offres", "remise", "clics"].includes(q.classementTri) ? q.classementTri : "offres",
  };
}

/**
 * Calcul complet pour une requête.
 * h  : historique décodé
 * ev : { disponible, raison, debut (jour), clics: Map, favoris: Map }
 */
export function calculer(h, ev, req, aujourdhui) {
  const P = resoudre(req.periode, aujourdhui);
  if (!P) return { erreur: "periode_invalide" };
  const gran = req.granularite === "auto" ? granulariteAuto(P.debut, P.fin) : req.granularite;

  // Début des mesures. Le jour du premier relevé ne compte pas pour les
  // nouvelles offres : tout ce qui était déjà en ligne y apparaît d'un coup.
  const debutNouveaux = ajoute(h.premierJour, 1);
  const debutActives = h.premierJour;
  const debutEv = ev.disponible ? ev.debut : null;

  const fM = new Set(req.marques), fD = new Set(req.marchands), fC = new Set(req.categories);
  const filtresActifs = !!(fM.size || fD.size || fC.size || req.prixMin != null || req.prixMax != null || req.remiseMin != null);
  const passe = (o) =>
    (!fM.size || fM.has(o.marque)) && (!fD.size || fD.has(o.marchand)) && (!fC.size || fC.has(o.categorie)) &&
    (req.prixMin == null || o.prix >= req.prixMin) && (req.prixMax == null || o.prix <= req.prixMax) &&
    (req.remiseMin == null || o.remise >= req.remiseMin);
  const filtrees = filtresActifs ? h.offres.filter(passe) : h.offres;

  const nouvelles = (a, b) => filtrees.filter((o) => !o.ini && o.j1 >= a && o.j1 <= b);
  const actives = (a, b) => filtrees.filter((o) => o.j1 <= b && o.jn >= a);
  const base = (a, b) => (req.portee === "actives" ? actives(a, b) : nouvelles(a, b));

  // Clics/favoris d'une période : offres connues filtrées, plus les offres
  // inconnues de l'historique quand aucun filtre n'est actif.
  const evenementsPeriode = (index, a, b) => {
    const res = new Map();
    if (!index) return res;
    for (const [id, l] of index) {
      const o = h.parId.get(id);
      if (filtresActifs && (!o || !passe(o))) continue;
      const n = somme(l, a, b);
      const cle = o ? o.id : id; // tous les identifiants d'une offre (tailles) rattachés à elle
      if (n) res.set(cle, (res.get(cle) || 0) + n);
    }
    return res;
  };
  const total = (m) => { let s = 0; for (const n of m.values()) s += n; return s; };

  // État de mesure d'une plage pour une famille d'indicateurs.
  const mesure = (a, b, depuis) => (!depuis || b < depuis ? "aucune" : a < depuis ? "partielle" : "complete");

  const indicateurs = (a, b) => {
    const B = base(a, b);
    const mDeals = mesure(a, b, req.portee === "actives" ? debutActives : debutNouveaux);
    const mNouv = mesure(a, b, debutNouveaux);
    const mEv = mesure(a, b, debutEv);
    const clics = mEv === "aucune" ? null : total(evenementsPeriode(ev.clics, a, b));
    const favoris = mEv === "aucune" ? null : total(evenementsPeriode(ev.favoris, a, b));
    const val = (m, v) => (m === "aucune" ? null : v);
    return {
      nouveaux: { valeur: val(mNouv, nouvelles(a, b).length), mesure: mNouv },
      offres: { valeur: val(mDeals, B.length), mesure: mDeals },
      remiseMediane: { valeur: val(mDeals, mediane(B.map((o) => o.remise))), mesure: mDeals },
      remise50: { valeur: val(mDeals, B.filter((o) => o.remise >= 50).length), mesure: mDeals },
      marques: { valeur: val(mDeals, new Set(B.map((o) => o.marque)).size), mesure: mDeals },
      marchands: { valeur: val(mDeals, new Set(B.map((o) => o.marchand)).size), mesure: mDeals },
      clics: { valeur: clics, mesure: mEv },
      favoris: { valeur: favoris, mesure: mEv },
    };
  };

  const kpi = indicateurs(P.debut, P.fin);
  const prec = indicateurs(P.precedente.debut, P.precedente.fin);
  for (const k of Object.keys(kpi)) {
    // Comparaison seulement si la période précédente est entièrement mesurée.
    const ok = prec[k].mesure === "complete" && kpi[k].valeur != null;
    kpi[k].precedente = ok ? prec[k].valeur : null;
    kpi[k].comparable = ok;
  }

  // Évolution par tranche.
  const serie = tranches(P.debut, P.fin, gran).map((t) => {
    const mN = mesure(t.debut, t.fin, debutNouveaux);
    const mE = mesure(t.debut, t.fin, debutEv);
    return {
      ...t,
      nouveaux: mN === "aucune" ? null : nouvelles(t.debut, t.fin).length,
      nouveauxPartiel: mN === "partielle",
      clics: mE === "aucune" ? null : total(evenementsPeriode(ev.clics, t.debut, t.fin)),
      favoris: mE === "aucune" ? null : total(evenementsPeriode(ev.favoris, t.debut, t.fin)),
      evPartiel: mE === "partielle",
    };
  });

  // Classements par marque et par marchand (sur la base de la période).
  const B = base(P.debut, P.fin);
  const clicsP = evenementsPeriode(ev.clics, P.debut, P.fin);
  const favP = evenementsPeriode(ev.favoris, P.debut, P.fin);
  const evOk = kpi.clics.valeur != null;
  const classement = (cle) => {
    const g = new Map();
    for (const o of B) {
      if (!g.has(o[cle])) g.set(o[cle], { nom: o[cle], offres: 0, remises: [], remise50: 0, clics: 0, favoris: 0 });
      const x = g.get(o[cle]);
      x.offres++; x.remises.push(o.remise); if (o.remise >= 50) x.remise50++;
      x.clics += clicsP.get(o.id) || 0; x.favoris += favP.get(o.id) || 0;
    }
    const lignes = [...g.values()].map(({ remises, ...x }) => ({ ...x, remiseMediane: mediane(remises), clics: evOk ? x.clics : null, favoris: evOk ? x.favoris : null }));
    const k = req.classementTri === "remise" ? "remiseMediane" : req.classementTri === "clics" && evOk ? "clics" : "offres";
    lignes.sort((a, b) => (b[k] ?? -1) - (a[k] ?? -1) || b.offres - a.offres || a.nom.localeCompare(b.nom));
    return { total: lignes.length, lignes: lignes.slice(0, 30) };
  };

  // Détail des offres derrière un chiffre.
  let lignes, titreDetail = req.detail;
  const v = req.detailValeur;
  const versLigne = (o, id) => o
    ? { id: o.id, titre: o.titre, marque: o.marque, marchand: o.marchand, categorie: o.categorie, prixInitial: o.prixInitial, prix: o.prix, remise: o.remise, detecte: o.j1, initiale: o.ini, vuLe: o.jn, enLigne: o.jn >= h.dernierJour, lien: o.lien ? (o.lien.startsWith("http") ? o.lien : "https://" + o.lien) : null, clics: evOk ? clicsP.get(o.id) || 0 : null, favoris: evOk ? favP.get(o.id) || 0 : null }
    : { id, titre: null, marque: null, marchand: null, categorie: null, prixInitial: null, prix: null, remise: null, detecte: null, initiale: false, vuLe: null, enLigne: false, lien: null, clics: evOk ? clicsP.get(id) || 0 : null, favoris: evOk ? favP.get(id) || 0 : null };
  const [ta, tb] = v.includes(":") ? v.split(":") : [P.debut, P.fin];
  const dansPeriode = (a, b) => [max(a || P.debut, P.debut), min(b || P.fin, P.fin)];

  switch (req.detail) {
    case "nouveaux": lignes = nouvelles(P.debut, P.fin).map((o) => versLigne(o)); break;
    case "remise50": lignes = B.filter((o) => o.remise >= 50).map((o) => versLigne(o)); break;
    case "marque": lignes = B.filter((o) => o.marque === v).map((o) => versLigne(o)); break;
    case "marchand": lignes = B.filter((o) => o.marchand === v).map((o) => versLigne(o)); break;
    case "tranche": { const [a, b] = dansPeriode(ta, tb); lignes = nouvelles(a, b).map((o) => versLigne(o)); break; }
    case "clics":
    case "favoris": {
      const [a, b] = dansPeriode(ta, tb);
      const m = evenementsPeriode(req.detail === "clics" ? ev.clics : ev.favoris, a, b);
      lignes = [...m.keys()].map((id) => { const l = versLigne(h.parId.get(id), id); l[req.detail] = m.get(id); return l; });
      break;
    }
    default: titreDetail = "base"; lignes = B.map((o) => versLigne(o));
  }
  const totalDetail = lignes.length;
  const sommeDetail = { offres: totalDetail, clics: lignes.reduce((s, l) => s + (l.clics || 0), 0), favoris: lignes.reduce((s, l) => s + (l.favoris || 0), 0) };
  if (req.recherche) lignes = lignes.filter((l) => `${l.titre || l.id} ${l.marque || ""} ${l.marchand || ""}`.toLowerCase().includes(req.recherche));
  const cleTri = { remise: (l) => l.remise ?? -1, recence: (l) => l.detecte || "", clics: (l) => l.clics ?? -1, favoris: (l) => l.favoris ?? -1, prix: (l) => -(l.prix ?? 1e9) }[req.tri];
  lignes.sort((a, b) => { const x = cleTri(a), y = cleTri(b); return x < y ? 1 : x > y ? -1 : (b.remise ?? -1) - (a.remise ?? -1) || String(a.id).localeCompare(String(b.id)); });
  const pages = Math.max(1, Math.ceil(lignes.length / TAILLE_PAGE));
  const page = Math.min(req.page, pages);

  // Listes des filtres (toutes les offres de l'historique, les plus fréquentes d'abord).
  const compte = (cle) => { const m = new Map(); for (const o of h.offres) m.set(o[cle], (m.get(o[cle]) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([nom, n]) => ({ nom, n })); };

  return {
    periode: { code: req.periode, debut: P.debut, fin: P.fin, enCours: P.enCours, regle: P.regle, precedente: P.precedente, granularite: gran },
    mesures: { historiqueDepuis: h.premierJour, nouveauxDepuis: debutNouveaux, majCatalogue: h.maj, evenements: { disponible: ev.disponible, raison: ev.raison || null, depuis: debutEv } },
    historique: historiqueDisponible(h.premierJour, aujourdhui),
    filtresActifs,
    kpi,
    serie,
    classements: { marques: classement("marque"), marchands: classement("marchand") },
    detail: { type: titreDetail, valeur: v, total: totalDetail, apresRecherche: lignes.length, somme: sommeDetail, page, pages, tri: req.tri, lignes: lignes.slice((page - 1) * TAILLE_PAGE, page * TAILLE_PAGE) },
    options: { marques: compte("marque"), marchands: compte("marchand"), categories: compte("categorie") },
  };
}
