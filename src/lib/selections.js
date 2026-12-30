// Sélections thématiques : « Idées cadeaux » et « Soldes ».
// Pages pensées pour les recherches Google et Bing (« idée cadeau sneakers moins de 50 € »,
// « soldes nike »…), remplies chaque nuit avec les offres du catalogue.
// Fichier en JavaScript simple, partagé par le site (React), les pages pré-générées
// (scripts/prerender-seo.mjs), le sitemap (api/sitemap.js) et les flux Pinterest.

import { BRAND_SUFFIX, formatPrice, listStats } from "./seo-text.js";
import { soldesEnCours, prochainesSoldes, saisonNoel, dateLongue } from "./calendrier-promos.js";

export { periodeSoldes, soldesEnCours, prochainesSoldes, saisonNoel, dateLongue, jourParis } from "./calendrier-promos.js";


const nomSoldes = (p) => `soldes d'${p.saison === "hiver" ? "hiver" : "été"} ${p.annee}`;

// ---------- sélections ----------

const prix = (d) => Number(d.sale_price) || 0;
const remise = (d) => Number(d.discount_percent) || 0;
const pourGenre = (g) => (d) => d.gender === g || d.gender === "unisexe";
const marque = (d) => String(d.brand || "").trim().toLowerCase().replace(/\s+/g, " ");

const CADEAU = (d) => remise(d) >= 10 && prix(d) >= 8 && !!d.image_url;
const SOLDE = (d) => remise(d) >= 20 && !!d.image_url;

export const SELECTIONS = [
  { chemin: "/cadeaux", groupe: "cadeaux", court: "Toutes les idées", nom: "Idées cadeaux", filtre: CADEAU },
  { chemin: "/cadeaux/moins-de-30-euros", groupe: "cadeaux", court: "Moins de 30 €", nom: "Idées cadeaux à moins de 30 €", filtre: (d) => CADEAU(d) && prix(d) <= 30 },
  { chemin: "/cadeaux/moins-de-50-euros", groupe: "cadeaux", court: "Moins de 50 €", nom: "Idées cadeaux à moins de 50 €", filtre: (d) => CADEAU(d) && prix(d) <= 50 },
  { chemin: "/cadeaux/moins-de-100-euros", groupe: "cadeaux", court: "Moins de 100 €", nom: "Idées cadeaux à moins de 100 €", filtre: (d) => CADEAU(d) && prix(d) <= 100 },
  { chemin: "/cadeaux/homme", groupe: "cadeaux", court: "Homme", nom: "Idées cadeaux pour homme", filtre: (d) => CADEAU(d) && pourGenre("homme")(d) },
  { chemin: "/cadeaux/femme", groupe: "cadeaux", court: "Femme", nom: "Idées cadeaux pour femme", filtre: (d) => CADEAU(d) && pourGenre("femme")(d) },
  { chemin: "/cadeaux/enfant", groupe: "cadeaux", court: "Enfant", nom: "Idées cadeaux pour enfant", filtre: (d) => CADEAU(d) && d.gender === "enfant" },
  { chemin: "/cadeaux/sneakers", groupe: "cadeaux", court: "Sneakers", nom: "Idées cadeaux sneakers", filtre: (d) => CADEAU(d) && d.category === "sneakers" },
  { chemin: "/soldes", groupe: "soldes", court: "Tous les soldes", nom: "Soldes sneakers et streetwear", filtre: SOLDE },
  { chemin: "/soldes/sneakers", groupe: "soldes", court: "Sneakers", nom: "Soldes sneakers", filtre: (d) => SOLDE(d) && d.category === "sneakers" },
  { chemin: "/soldes/homme", groupe: "soldes", court: "Homme", nom: "Soldes homme", filtre: (d) => SOLDE(d) && pourGenre("homme")(d) },
  { chemin: "/soldes/femme", groupe: "soldes", court: "Femme", nom: "Soldes femme", filtre: (d) => SOLDE(d) && pourGenre("femme")(d) },
  { chemin: "/soldes/enfant", groupe: "soldes", court: "Enfant", nom: "Soldes enfant", filtre: (d) => SOLDE(d) && d.gender === "enfant" },
  // Ajoutées le 17/12/2026 pour les recherches des soldes (« sneakers soldes moins de 100 € », « soldes nike »…).
  { chemin: "/soldes/sneakers-moins-de-100-euros", groupe: "soldes", court: "Sneakers -100 €", nom: "Sneakers en soldes à moins de 100 €", filtre: (d) => SOLDE(d) && d.category === "sneakers" && prix(d) <= 100 },
  { chemin: "/soldes/sneakers-moins-de-50-euros", groupe: "soldes", court: "Sneakers -50 €", nom: "Sneakers en soldes à moins de 50 €", filtre: (d) => SOLDE(d) && d.category === "sneakers" && prix(d) <= 50 },
  { chemin: "/soldes/vestes-doudounes", groupe: "soldes", court: "Vestes et doudounes", nom: "Vestes et doudounes en soldes", filtre: (d) => SOLDE(d) && d.category === "vestes" },
  { chemin: "/soldes/sweats-hoodies", groupe: "soldes", court: "Sweats et hoodies", nom: "Sweats et hoodies en soldes", filtre: (d) => SOLDE(d) && d.category === "hoodies" },
  { chemin: "/soldes/nike", groupe: "soldes", court: "Nike", nom: "Soldes Nike", filtre: (d) => SOLDE(d) && marque(d) === "nike" },
  { chemin: "/soldes/jordan", groupe: "soldes", court: "Jordan", nom: "Soldes Jordan", filtre: (d) => SOLDE(d) && marque(d) === "jordan" },
  { chemin: "/soldes/adidas", groupe: "soldes", court: "adidas", nom: "Soldes adidas", filtre: (d) => SOLDE(d) && ["adidas", "adidas originals"].includes(marque(d)) },
  { chemin: "/soldes/new-balance", groupe: "soldes", court: "New Balance", nom: "Soldes New Balance", filtre: (d) => SOLDE(d) && marque(d) === "new balance" },
];

export const CHEMINS_SELECTIONS = SELECTIONS.map((s) => s.chemin);

export function selectionParChemin(chemin) {
  const propre = String(chemin || "").replace(/\/+$/, "") || "/";
  return SELECTIONS.find((s) => s.chemin === propre) || null;
}

/** Score de mise en avant (même règle que les pages pré-générées). */
export function scoreOffre(d) {
  const level = d.deal_level === "hot-deal" ? 3 : d.deal_level === "bon-deal" ? 2 : 1;
  return level * 1000 + (Number(d.flame_count) || 0) * 100 + remise(d);
}

// Marques recherchées (repris de src/lib/brand-popularity.ts, tiers S à B) : elles passent
// en tête des sélections, un cadeau ou une affaire de soldes se cherche d'abord par marque.
const MARQUES_PHARES = new Set([
  "nike", "jordan", "adidas", "adidas originals", "new balance", "puma", "asics", "on", "hoka", "salomon", "vans",
  "converse", "ugg", "the north face", "carhartt", "carhartt wip", "dr. martens", "timberland", "birkenstock", "crocs",
  "reebok", "lacoste", "saucony", "ralph lauren", "polo ralph lauren", "tommy hilfiger", "calvin klein", "levi's",
  "stussy", "stüssy", "patagonia", "arc'teryx", "champion", "fila", "ellesse", "kappa", "karl kani", "new era",
]);
export const marquePhare = (d) => MARQUES_PHARES.has(String(d.brand || "").trim().toLowerCase().replace(/\s+/g, " "));

/** Offres d'une sélection, les meilleures d'abord, sans qu'une marque n'écrase les autres en tête. */
export function offresSelection(selection, deals, { parMarque = 4 } = {}) {
  const tries = (deals || []).filter((d) => d && d.id && prix(d) > 0 && selection.filtre(d))
    .sort((a, b) => (marquePhare(b) - marquePhare(a)) || (scoreOffre(b) - scoreOffre(a)));
  const tete = [];
  const reste = [];
  const vus = new Map();
  for (const d of tries) {
    const b = String(d.brand || "").trim().toLowerCase();
    const n = vus.get(b) || 0;
    if (n < parMarque) { tete.push(d); vus.set(b, n + 1); } else reste.push(d);
  }
  return [...tete, ...reste];
}

/** Nom affiché, avec « de Noël » pendant la saison des cadeaux. */
export function nomSelection(selection, date = new Date()) {
  if (selection.groupe === "cadeaux" && saisonNoel(date)) return selection.nom.replace("Idées cadeaux", "Idées cadeaux de Noël");
  return selection.nom;
}

export function titreSelection(selection, date = new Date()) {
  const nom = nomSelection(selection, date);
  if (selection.groupe === "cadeaux") return `${nom} : sneakers et streetwear en promo${BRAND_SUFFIX}`;
  const enCours = soldesEnCours(date);
  if (enCours) return `${nom} : les meilleures réductions des ${nomSoldes(enCours)}${BRAND_SUFFIX}`;
  const p = prochainesSoldes(date);
  return `${nom} : ${nomSoldes(p)}, dates et meilleures promos${BRAND_SUFFIX}`;
}

export function descriptionSelection(selection, deals, date = new Date()) {
  const { count, max, shops } = listStats(deals);
  const upTo = max > 0 ? ` jusqu'à -${max} %` : "";
  const where = shops.length ? ` chez ${shops.join(", ")}` : "";
  const moinsCher = deals?.length ? Math.min(...deals.map(prix)) : 0;
  const des = moinsCher > 0 ? ` dès ${formatPrice(moinsCher)}` : "";
  if (selection.groupe === "cadeaux") {
    return `${nomSelection(selection, date)} : ${count} offres en promo${des}${upTo}${where}. Sneakers et streetwear de grandes marques, mis à jour chaque nuit par Goldeals Club.`;
  }
  const enCours = soldesEnCours(date);
  const p = enCours || prochainesSoldes(date);
  const quand = enCours
    ? `Les ${nomSoldes(p)} durent jusqu'au ${dateLongue(p.fin)}.`
    : `Les ${nomSoldes(p)} commencent le ${dateLongue(p.debut)}.`;
  return `${quand} ${count} offres${upTo}${where}, mises à jour chaque nuit par Goldeals Club.`;
}

/** Paragraphe d'introduction de la page. */
export function introSelection(selection, deals, date = new Date()) {
  const { count, max, shops } = listStats(deals);
  const upTo = max > 0 ? `, jusqu'à -${max} %` : "";
  const where = shops.length ? ` chez ${shops.join(", ")}` : "";
  if (selection.groupe === "cadeaux") {
    const noel = saisonNoel(date)
      ? " Pensez à vérifier le délai de livraison de la boutique pour recevoir votre cadeau avant Noël."
      : "";
    return `${count} idées en promo aujourd'hui${upTo}${where} : sneakers, sweats, vestes et accessoires de grandes marques. La sélection est mise à jour chaque nuit et vous commandez directement chez la boutique.${noel}`;
  }
  const enCours = soldesEnCours(date);
  if (enCours) {
    return `Les ${nomSoldes(enCours)} ont commencé le ${dateLongue(enCours.debut)} et se terminent le ${dateLongue(enCours.fin)}. Voici les ${count} plus grosses réductions repérées${upTo}${where}, mises à jour chaque nuit.`;
  }
  const p = prochainesSoldes(date);
  return `Les ${nomSoldes(p)} commencent le ${dateLongue(p.debut)} à 8 h et se terminent le ${dateLongue(p.fin)} (dates de la France métropolitaine). En attendant, voici ${count} grosses réductions déjà disponibles${upTo}${where}. Cette page affichera les meilleures offres des soldes dès leur ouverture.`;
}
