// Textes SEO partagés entre le site (React) et les pages pré-générées pour
// Google et Bing (scripts/prerender-seo.mjs). Fichier en JavaScript simple pour
// pouvoir être importé par les deux : garder les deux rendus identiques.

import { soldesEnCours } from "./calendrier-promos.js";

export const SITE = "https://www.goldealsclub.com";
export const BRAND_SUFFIX = " | GOLDEALS CLUB";

export const CATEGORY_LABELS = {
  sneakers: "Sneakers",
  vestes: "Vestes",
  hoodies: "Hoodies",
  "t-shirts": "T-shirts",
  pantalons: "Pantalons",
  accessoires: "Accessoires",
  autres: "Autres",
};

/** « Snipes EU » → « Snipes », « JD Sports FR » → « JD Sports ». */
export function merchantName(merchant) {
  return String(merchant || "").replace(/\s+(FR|EU|UK|DE|ES|IT|BE)$/i, "").trim();
}

export function formatPrice(value, currency = "EUR") {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  try {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: currency || "EUR" }).format(n);
  } catch {
    return `${n.toFixed(2).replace(".", ",")} €`;
  }
}

/** Nom complet du produit, marque comprise une seule fois. */
export function dealName(deal) {
  const title = String(deal?.title || "").trim();
  const brand = String(deal?.brand || "").trim();
  if (!brand || title.toLowerCase().includes(brand.toLowerCase())) return title;
  return `${brand} ${title}`;
}

export function dealSeoTitle(deal) {
  const pct = Number(deal?.discount_percent) > 0 ? ` (-${Math.round(deal.discount_percent)} %)` : "";
  return `${dealName(deal)} à ${formatPrice(deal?.sale_price, deal?.currency)}${pct}${BRAND_SUFFIX}`;
}

export function dealSeoDescription(deal) {
  const shop = merchantName(deal?.merchant);
  const orig = Number(deal?.original_price) > Number(deal?.sale_price)
    ? ` au lieu de ${formatPrice(deal.original_price, deal.currency)}`
    : "";
  const pct = Number(deal?.discount_percent) > 0 ? ` (-${Math.round(deal.discount_percent)} %)` : "";
  return `${dealName(deal)} en promo à ${formatPrice(deal?.sale_price, deal?.currency)}${orig}${pct}${shop ? ` chez ${shop}` : ""}. Bon plan repéré par Goldeals Club, à commander directement chez le vendeur.`;
}

export function dealJsonLd(deal) {
  const offer = {
    "@type": "Offer",
    price: Number(deal?.sale_price),
    priceCurrency: deal?.currency || "EUR",
    availability: "https://schema.org/InStock",
    url: `${SITE}/deal/${encodeURIComponent(deal?.id || "")}`,
    seller: { "@type": "Organization", name: merchantName(deal?.merchant) || deal?.merchant },
  };
  if (deal?.promo_end_date) offer.priceValidUntil = String(deal.promo_end_date).slice(0, 10);
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: dealName(deal),
    offers: offer,
  };
  if (deal?.image_url) ld.image = deal.image_url;
  if (deal?.brand) ld.brand = { "@type": "Brand", name: deal.brand };
  if (deal?.category && CATEGORY_LABELS[deal.category]) ld.category = CATEGORY_LABELS[deal.category];
  return ld;
}

export function categoryLabel(slug) {
  return CATEGORY_LABELS[slug] || slug;
}

export function categorySeoTitle(slug, date = new Date()) {
  // Pendant les soldes, « Soldes … » : c'est ce que tapent les gens à ce moment-là.
  if (soldesEnCours(date)) return `Soldes ${categoryLabel(slug).toLowerCase()} : les meilleures réductions du jour${BRAND_SUFFIX}`;
  return `${categoryLabel(slug)} en promo : les meilleures réductions du jour${BRAND_SUFFIX}`;
}

/** Chiffres utiles à la description d'une liste d'offres. */
export function listStats(deals) {
  let max = 0;
  const shops = new Map();
  const brands = new Map();
  for (const d of deals || []) {
    max = Math.max(max, Math.round(Number(d.discount_percent) || 0));
    const s = merchantName(d.merchant);
    if (s) shops.set(s, (shops.get(s) || 0) + 1);
    const b = String(d.brand || "").trim();
    if (b) brands.set(b, (brands.get(b) || 0) + 1);
  }
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
  return { count: (deals || []).length, max, shops: top(shops, 4), brands: top(brands, 6) };
}

export function categorySeoDescription(slug, deals) {
  const { count, max, shops } = listStats(deals);
  const label = categoryLabel(slug).toLowerCase();
  const upTo = max > 0 ? ` jusqu'à -${max} %` : "";
  const where = shops.length ? ` chez ${shops.join(", ")}` : "";
  return `${count} ${label} en promo aujourd'hui${upTo}${where}. Offres de boutiques fiables, mises à jour chaque nuit par Goldeals Club.`;
}

export function brandSeoTitle(brand, date = new Date()) {
  return `${soldesEnCours(date) ? "Soldes" : "Promo"} ${brand} : les meilleures réductions du jour${BRAND_SUFFIX}`;
}

export function brandSeoDescription(brand, deals) {
  const { count, max, shops } = listStats(deals);
  const upTo = max > 0 ? ` jusqu'à -${max} %` : "";
  const where = shops.length ? ` chez ${shops.join(", ")}` : "";
  return `${count} produit${count > 1 ? "s" : ""} ${brand} en promo aujourd'hui${upTo}${where}. Bons plans mis à jour chaque nuit par Goldeals Club.`;
}

export function brandPath(brand) {
  return `/brand/${encodeURIComponent(brand)}`;
}
