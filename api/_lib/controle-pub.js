// Contrôle des 5 offres de la pub « C'est parti pour les soldes ! » (public/campagne/pub-soldes.json)
// contre le catalogue publié : récapitulatif du tableau de bord (/admin → Alerte soldes), à consulter
// avant d'activer la publicité payante. Sans réseau ici (testable) ; le contrôle approfondi avec la page
// produit de chaque boutique reste fait par la tâche GitHub « Contrôle de la campagne des soldes ».
//
// Niveaux : "ok" conforme · "attention" à surveiller · "bloquant" ne pas diffuser la pub en l'état.

const EDITEUR_AWIN = "2806680";
const MEDIA_DAISYCON = "460459";
const centimes = (n) => Math.round(Number(n) * 100);
const norme = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const boutiqueDe = (m) => norme(m).replace(/\s+(fr|eu|france|de|uk)$/, "");
export const remise = (prix, ancien) => (prix > 0 && ancien > prix ? Math.round((1 - prix / ancien) * 100) : null);

/** Même recherche que le site (src/lib/pub-soldes.ts) : par identifiant, sinon par début d'identifiant stable. */
export const trouverOffre = (pub, deals) => deals.find((d) => d.id === pub.id) || (pub.cle ? deals.find((d) => String(d.id).startsWith(pub.cle)) : null) || null;

/** Le lien d'affiliation est-il bien le nôtre, pour cette boutique et ce produit ? (lu, jamais suivi) */
export function controleLien(deal) {
  const brut = String(deal?.affiliate_url || deal?.url || "");
  let u;
  try { u = new URL(brut); } catch { return { niveau: "bloquant", detail: "lien d'affiliation absent ou illisible" }; }
  const [, reseau, ident] = String(deal.id).match(/^awin-(D?)([^-]+)-/) || [];
  if (/(^|\.)awin1\.com$/.test(u.hostname)) {
    const ok = u.searchParams.get("a") === EDITEUR_AWIN && u.searchParams.get("m") === ident && !reseau;
    return ok ? { niveau: "ok", detail: "lien Awin Goldeals Club, bonne boutique" } : { niveau: "bloquant", detail: `lien Awin incohérent (éditeur ${u.searchParams.get("a")}, boutique ${u.searchParams.get("m")})` };
  }
  if (reseau === "D") {
    const ok = u.searchParams.get("si") === ident && u.searchParams.get("wi") === MEDIA_DAISYCON;
    return ok ? { niveau: "ok", detail: `lien Daisycon Goldeals Club (${u.hostname}), bonne campagne` } : { niveau: "bloquant", detail: `lien Daisycon incohérent (campagne ${u.searchParams.get("si")}, média ${u.searchParams.get("wi")})` };
  }
  return { niveau: "attention", detail: `lien ${u.hostname} : format non vérifiable automatiquement` };
}

/**
 * Une ligne par offre de la pub : référence, boutique, prix, remise, disponibilité, lien, visuel.
 * `imagesPub` : Map image de la pub → true si le fichier est servi par le site.
 */
export function controlerOffresPub(config, deals, { imagesPub = new Map() } = {}) {
  const lignes = (config?.offres || []).map((pub, i) => {
    const d = trouverOffre(pub, deals);
    const points = [];
    const point = (sujet, niveau, detail) => points.push({ sujet, niveau, detail });
    const remisePub = remise(pub.prix, pub.ancien);
    if (!d) {
      point("Disponibilité", "bloquant", "absente du catalogue publié (épuisée ou retirée par la boutique) : le site affiche une carte « indisponible » et des alternatives");
    } else {
      const titre = norme(d.title);
      const modele = norme(pub.nom).split(" ").filter((m) => m.length > 1);
      const refOk = norme(d.brand) === norme(pub.marque) && modele.every((m) => titre.includes(m));
      point("Référence", refOk ? "ok" : "attention", refOk ? `${d.brand} « ${d.title} » (${d.id})` : `vérifier : catalogue « ${d.brand} ${d.title} », pub « ${pub.marque} ${pub.nom} »`);
      const bOk = boutiqueDe(d.merchant) === boutiqueDe(pub.boutique);
      point("Boutique", bOk ? "ok" : "bloquant", bOk ? pub.boutique : `catalogue « ${d.merchant} », pub « ${pub.boutique} »`);
      const ecart = centimes(d.sale_price) - centimes(pub.prix);
      const prixTxt = `${Number(d.sale_price).toFixed(2)} € (pub : ${Number(pub.prix).toFixed(2)} €)`;
      point("Prix remisé", ecart === 0 ? "ok" : ecart < 0 ? "ok" : "bloquant", ecart === 0 ? prixTxt : ecart < 0 ? `moins cher que dans la pub : ${prixTxt}` : `plus cher que dans la pub : ${prixTxt}`);
      const ancienOk = centimes(d.original_price) === centimes(pub.ancien);
      point("Prix initial", ancienOk ? "ok" : "attention", `${d.original_price ? Number(d.original_price).toFixed(2) : "—"} € (pub : ${Number(pub.ancien).toFixed(2)} €)`);
      const r = remise(Number(d.sale_price), Number(d.original_price));
      point("Remise", r !== null && remisePub !== null && r >= remisePub ? "ok" : r === null ? "bloquant" : "attention", `-${r ?? "?"} % (pub : -${remisePub ?? "?"} %)`);
      const tailles = Array.isArray(d.sizes) ? d.sizes.length : 0;
      point("Disponibilité", tailles ? "ok" : "attention", tailles ? `au catalogue, ${tailles} taille(s) indiquée(s) par la boutique` : "au catalogue, tailles non indiquées par la boutique");
      const lien = controleLien(d);
      point("Lien affilié", lien.niveau, lien.detail);
      point("Photo du produit", d.image_url ? "ok" : "attention", d.image_url ? "photo fournie par la boutique" : "aucune photo au catalogue");
    }
    const visuel = imagesPub.get(pub.image);
    point("Visuel de la pub", visuel === false ? "bloquant" : visuel === true ? "ok" : "attention", visuel === false ? `${pub.image} introuvable sur le site` : visuel === true ? pub.image : `${pub.image} (non vérifié)`);
    const niveau = points.some((p) => p.niveau === "bloquant") ? "bloquant" : points.some((p) => p.niveau === "attention") ? "attention" : "ok";
    return { rang: i + 1, role: pub.role, nom: `${pub.marque} ${pub.nom}`, boutique: pub.boutique, niveau, points };
  });
  const niveau = lignes.some((l) => l.niveau === "bloquant") ? "bloquant" : lignes.some((l) => l.niveau === "attention") ? "attention" : "ok";
  return { niveau, pret: niveau !== "bloquant", lignes };
}
