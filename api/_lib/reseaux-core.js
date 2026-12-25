// Calculs de la section « Réseaux sociaux » du tableau de bord (fonctions pures,
// testées dans src/test/admin-reseaux.test.ts).
//
// Source : reseaux.json (workflow « Statistiques réseaux »), avec
//  - abonnes : relevés successifs { t, facebook, instagram, tiktok, youtube, telegram } ;
//  - publications : { reseau, id, date, theme, titre, lien, vues, likes, commentaires,
//    partages, enregistrements, enLigne } ;
//  - sante : état des accès.
//
// Règles :
//  - une publication appartient à la période selon sa date de publication (jour de Paris) ;
//  - ses compteurs sont les derniers relevés (cumul depuis sa mise en ligne) : une vidéo
//    récente a eu moins de temps pour faire des vues, ce qui pèse sur les comparaisons ;
//  - null = non disponible (ex. vues Facebook/Instagram sans permission), 0 = mesuré.

import { jourParis, ajoute, resoudre, tranches, granulariteAuto, min, max } from "./periodes.js";

export const RESEAUX = ["facebook", "instagram", "tiktok", "youtube", "telegram"];
export const THEMES = ["sneakers", "vetements", "accessoires", "enfants"];
const COMPTEURS = ["vues", "likes", "commentaires", "partages", "enregistrements"];
export const TAILLE_PAGE = 20;

/** Carrousel photos Instagram (lien /p/), publié en plus de la vidéo du jour. */
export const estCarrousel = (p) => p.reseau === "instagram" && /instagram\.com\/p\//.test(String(p.lien || ""));

const somme = (liste, cle) => {
  let s = null;
  for (const p of liste) if (typeof p[cle] === "number") s = (s ?? 0) + p[cle];
  return s;
};
// Un compteur est « disponible » pour un réseau si au moins une publication l'a déjà renseigné.
const disponible = (pubs, reseau, cle) => pubs.some((p) => p.reseau === reseau && typeof p[cle] === "number");

export function lireRequete(q) {
  return {
    periode: q.periode || "j30",
    granularite: ["jour", "semaine", "mois"].includes(q.granularite) ? q.granularite : "auto",
    reseau: RESEAUX.includes(q.rs_reseau) ? q.rs_reseau : "",
    theme: THEMES.includes(q.rs_theme) ? q.rs_theme : "",
    tri: ["vues", "likes", "recence", "engagement"].includes(q.rs_tri) ? q.rs_tri : "vues",
    page: Math.max(1, parseInt(q.rs_page) || 1),
  };
}

/** Abonnés au plus proche d'un instant : dernier relevé antérieur, sinon null. */
function abonnesA(releves, iso, reseau) {
  let v = null;
  for (const r of releves) { if (r.t > iso) break; if (typeof r[reseau] === "number") v = r[reseau]; }
  return v;
}

export function calculer(doc, req, maintenant = Date.now()) {
  const aujourdhui = jourParis(maintenant);
  const P = resoudre(req.periode, aujourdhui);
  if (!P) return { erreur: "periode_invalide" };
  const gran = req.granularite === "auto" ? granulariteAuto(P.debut, P.fin) : req.granularite;

  const toutes = (doc.publications || []).filter((p) => p.date).map((p) => ({ ...p, jour: jourParis(p.date) }));
  // Telegram : la légende ne contient pas « Sélection … du jour », le thème restait vide et la
  // grille affichait « Rien publié » (25/12/2026) alors que les 4 vidéos partaient chaque jour.
  // On reprend le thème de la même vidéo publiée le même jour sur un autre réseau (même titre).
  const cleTitre = (t) => String(t || "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 40);
  const themeParTitre = new Map();
  for (const p of toutes) if (p.theme && p.titre) themeParTitre.set(`${p.jour}|${cleTitre(p.titre)}`, p.theme);
  for (const p of toutes) if (!p.theme && p.titre) p.theme = themeParTitre.get(`${p.jour}|${cleTitre(p.titre)}`) || p.theme;
  const releves = [...(doc.abonnes || [])].sort((a, b) => a.t.localeCompare(b.t));
  const premierReleve = releves[0]?.t || null;
  const debutSuivi = toutes.length ? toutes.reduce((m, p) => min(m, p.jour), "9999") : null;

  const dans = (p, a, b) => p.jour >= a && p.jour <= b;
  const filtre = (p) => (!req.reseau || p.reseau === req.reseau) && (!req.theme || p.theme === req.theme);

  // Fin de journée de Paris en ISO (approximation suffisante pour situer un relevé d'abonnés).
  const finJourISO = (j) => new Date(Date.parse(`${ajoute(j, 1)}T00:00:00+01:00`)).toISOString();
  const debutJourISO = (j) => new Date(Date.parse(`${j}T00:00:00+01:00`)).toISOString();

  const bilan = (a, b, reseaux) => {
    const pubs = toutes.filter((p) => dans(p, a, b) && filtre(p) && reseaux.includes(p.reseau));
    const out = { publications: pubs.length };
    for (const c of COMPTEURS) {
      const avec = reseaux.filter((r) => disponible(toutes, r, c));
      out[c] = avec.length ? somme(pubs.filter((p) => avec.includes(p.reseau)), c) ?? 0 : null;
    }
    const inter = ["likes", "commentaires", "partages", "enregistrements"].map((c) => out[c]).filter((v) => v != null);
    out.interactions = inter.length ? inter.reduce((x, y) => x + y, 0) : null;
    // Taux d'engagement : seulement sur les réseaux où les vues sont connues.
    const avecVues = reseaux.filter((r) => disponible(toutes, r, "vues"));
    const pv = pubs.filter((p) => avecVues.includes(p.reseau));
    const vues = somme(pv, "vues");
    const interV = ["likes", "commentaires", "partages", "enregistrements"].reduce((s, c) => s + (somme(pv, c) || 0), 0);
    out.engagement = vues ? Math.round((interV / vues) * 1000) / 10 : null;
    return out;
  };
  // Une période précédente est comparable si le suivi des publications la couvre entièrement.
  const comparable = debutSuivi != null && P.precedente.debut >= debutSuivi;

  const parReseau = RESEAUX.map((r) => {
    const cur = bilan(P.debut, P.fin, [r]);
    const prec = bilan(P.precedente.debut, P.precedente.fin, [r]);
    const abonnes = abonnesA(releves, finJourISO(P.fin), r);
    const abonnesDebut = premierReleve && premierReleve <= debutJourISO(P.debut) ? abonnesA(releves, debutJourISO(P.debut), r) : null;
    return {
      reseau: r, ...cur, precedent: comparable ? prec : null,
      abonnes, abonnesDebut, variationAbonnes: abonnes != null && abonnesDebut != null ? abonnes - abonnesDebut : null,
      vuesDisponibles: disponible(toutes, r, "vues"),
    };
  });
  const tous = bilan(P.debut, P.fin, RESEAUX);
  const tousPrec = comparable ? bilan(P.precedente.debut, P.precedente.fin, RESEAUX) : null;
  const abonnesTotal = parReseau.every((x) => x.abonnes == null) ? null : parReseau.reduce((s, x) => s + (x.abonnes || 0), 0);
  const abonnesDebutTotal = parReseau.some((x) => x.abonnesDebut == null) ? null : parReseau.reduce((s, x) => s + x.abonnesDebut, 0);

  // Évolution : vues des vidéos publiées dans chaque tranche, par réseau.
  const serie = tranches(P.debut, P.fin, gran).map((t) => {
    const ligne = { debut: t.debut, fin: t.fin, suivi: debutSuivi != null && t.fin >= debutSuivi };
    for (const r of RESEAUX) {
      const pubs = toutes.filter((p) => p.reseau === r && dans(p, t.debut, t.fin) && filtre(p));
      ligne[r] = ligne.suivi && disponible(toutes, r, "vues") ? somme(pubs, "vues") ?? 0 : null;
      ligne[`${r}_pubs`] = pubs.length;
    }
    return ligne;
  });

  // Abonnés : dernier relevé de chaque jour de la période.
  const abonnesSerie = [];
  for (const t of tranches(P.debut, P.fin, "jour")) {
    const fin = finJourISO(t.debut);
    if (!premierReleve || premierReleve > fin) continue;
    const l = { jour: t.debut };
    for (const r of RESEAUX) l[r] = abonnesA(releves, fin, r);
    abonnesSerie.push(l);
  }

  // Publications de la période (classement + détail).
  let liste = toutes.filter((p) => dans(p, P.debut, P.fin) && filtre(p)).map((p) => {
    const inter = ["likes", "commentaires", "partages", "enregistrements"].reduce((s, c) => s + (p[c] || 0), 0);
    return { ...p, engagement: p.vues ? Math.round((inter / p.vues) * 1000) / 10 : null };
  });
  const cle = { vues: (p) => p.vues ?? -1, likes: (p) => p.likes ?? -1, engagement: (p) => p.engagement ?? -1, recence: (p) => p.date }[req.tri];
  liste.sort((a, b) => { const x = cle(a), y = cle(b); return x < y ? 1 : x > y ? -1 : b.date.localeCompare(a.date); });
  const pages = Math.max(1, Math.ceil(liste.length / TAILLE_PAGE));
  const page = Math.min(req.page, pages);

  // Suivi des publications : pour chaque jour (31 derniers jours de la période au plus),
  // nombre de vidéos par thème et par réseau.
  const heureParis = +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", hourCycle: "h23" }).formatToParts(maintenant).find((x) => x.type === "hour").value;
  const jours = tranches(max(P.debut, ajoute(P.fin, -30)), P.fin, "jour").map((t) => t.debut).reverse();
  const suivi = jours.map((j) => {
    const ligne = { jour: j, reseaux: {} };
    for (const r of RESEAUX) {
      // Instagram : le carrousel photos des sneakers (lien /p/, depuis le 18/12/2026) est publié en
      // plus du Reel ; ce n'est pas une vidéo en double.
      const pubs = toutes.filter((p) => p.reseau === r && p.jour === j && p.enLigne !== false && !estCarrousel(p));
      const parTheme = Object.fromEntries(THEMES.map((th) => [th, pubs.filter((p) => p.theme === th).length]));
      const manquants = THEMES.filter((th) => !parTheme[th]);
      const doublons = THEMES.filter((th) => parTheme[th] > 1);
      let etat;
      if (debutSuivi == null || j < debutSuivi) etat = "non_suivi";
      else if (j === aujourdhui && manquants.length && heureParis < 12) etat = pubs.length ? "en_cours" : "en_attente";
      else etat = doublons.length ? "doublon" : manquants.length === 4 ? "absent" : manquants.length ? "incomplet" : "ok";
      ligne.reseaux[r] = { etat, nombre: pubs.length, manquants, doublons };
    }
    return ligne;
  });

  // Alertes (les plus graves d'abord).
  const alertes = [];
  const s = doc.sante || {};
  const ageCollecteH = doc.maj ? (maintenant - Date.parse(doc.maj)) / 3600000 : Infinity;
  if (ageCollecteH > 8) alertes.push({ niveau: "attention", code: "collecte_ancienne", heures: Math.round(ageCollecteH) });
  if (s.meta && !s.meta.valide) alertes.push({ niveau: "critique", code: "jeton_meta_invalide" });
  if (s.meta?.accesDonneesJusquau) {
    const jours = Math.floor((Date.parse(s.meta.accesDonneesJusquau) - maintenant) / 86400000);
    if (jours <= 21) alertes.push({ niveau: jours <= 7 ? "critique" : "attention", code: "acces_meta_expire", jours, date: s.meta.accesDonneesJusquau });
  }
  for (const z of s.zernio || []) if (!z.actif) alertes.push({ niveau: "critique", code: "compte_inactif", reseau: z.reseau });
  for (const e of s.erreurs || []) alertes.push({ niveau: "attention", code: "source_en_erreur", detail: e });
  // Alertes sur les 3 derniers jours ; l'historique complet reste dans la grille de suivi.
  for (const l of suivi.filter((x) => x.jour >= ajoute(aujourdhui, -2))) {
    for (const r of RESEAUX) {
      const c = l.reseaux[r];
      if (c.etat === "absent" && l.jour === aujourdhui) alertes.push({ niveau: "critique", code: "rien_publie_aujourdhui", reseau: r, jour: l.jour });
      else if (c.etat === "absent" || c.etat === "incomplet") alertes.push({ niveau: "attention", code: "publication_manquante", reseau: r, jour: l.jour, themes: c.manquants });
      if (c.etat === "doublon") alertes.push({ niveau: "attention", code: "doublon", reseau: r, jour: l.jour, themes: c.doublons });
    }
  }
  for (const x of parReseau) if (x.variationAbonnes != null && x.variationAbonnes < 0) alertes.push({ niveau: "info", code: "abonnes_en_baisse", reseau: x.reseau, valeur: x.variationAbonnes });
  for (const m of s.permissionsManquantes || []) alertes.push({ niveau: "info", code: "permission_manquante", reseau: m.reseau, permission: m.permission });
  const rang = { critique: 0, attention: 1, info: 2 };
  alertes.sort((a, b) => rang[a.niveau] - rang[b.niveau]);

  return {
    periode: { debut: P.debut, fin: P.fin, enCours: P.enCours, precedente: P.precedente, granularite: gran, comparable },
    mesures: { maj: doc.maj || null, premierReleve, debutSuivi, aujourdhui },
    total: { ...tous, precedent: tousPrec, abonnes: abonnesTotal, variationAbonnes: abonnesTotal != null && abonnesDebutTotal != null ? abonnesTotal - abonnesDebutTotal : null },
    parReseau,
    serie,
    abonnesSerie,
    publications: { total: liste.length, page, pages, tri: req.tri, reseau: req.reseau, theme: req.theme, lignes: liste.slice((page - 1) * TAILLE_PAGE, page * TAILLE_PAGE) },
    suivi,
    alertes,
    sante: { meta: s.meta ? { valide: s.meta.valide, accesDonneesJusquau: s.meta.accesDonneesJusquau } : null, zernio: s.zernio || [], telegram: s.telegram || null, permissionsManquantes: s.permissionsManquantes || [] },
  };
}
