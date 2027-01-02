// Fiche offre (/deal/<id>) pour les offres sans page pré-générée.
// scripts/prerender-seo.mjs ne génère qu'environ 1 650 fiches (les meilleures) ; les autres
// passaient par la page vide du site : titre générique jusqu'au chargement du JavaScript.
// Cette fonction sert la même page que le site, avec dès le HTML le titre, la description,
// l'image et le contenu de l'offre (comme les pages pré-générées). Le site React prend
// ensuite la main normalement. Les fiches pré-générées restent servies en fichiers statiques.
// Appelée via les réécritures de vercel.json (après les fichiers statiques).
import { lienSortant } from "../src/lib/affiliation.js";
import {
  SITE, dealName, dealSeoTitle, dealSeoDescription, dealJsonLd, formatPrice, merchantName,
} from "../src/lib/seo-text.js";
import { expandDeal } from "../src/lib/catalogue-compact.js";
import { sansReferenceIncertaine } from "../src/lib/reference-prix.js";

const DUREE_CACHE = 10 * 60 * 1000; // catalogue et modèle gardés 10 min par instance
let cache = { t: 0, offres: null, modele: null };

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jsonForHtml = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta\\s+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s+content="[^"]*"\\s*/?>`);
  const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
  // remplacement par fonction : une adresse contenant « $& » (Dr. Martens : …$medium$&bg=…) était
  // interprétée comme motif de remplacement et recopiait l'ancienne balise dans la page (02/01/2027)
  return re.test(html) ? html.replace(re, () => tag) : html.replace("</head>", () => `  ${tag}\n</head>`);
}

async function charger() {
  if (cache.offres && Date.now() - cache.t < DUREE_CACHE) return cache;
  const [offres, modele] = await Promise.all([
    fetch(`${SITE}/deals.json`).then((r) => (r.ok ? r.json() : [])),
    fetch(`${SITE}/spa.html`).then((r) => (r.ok ? r.text() : "")),
  ]);
  const parId = new Map();
  for (const d of Array.isArray(offres) ? offres : []) if (d && d.id) parId.set(String(d.id), d);
  cache = { t: Date.now(), offres: parId, modele };
  return cache;
}

export function pageOffre(modele, d) {
  const url = `/deal/${encodeURIComponent(d.id)}`;
  const titre = dealSeoTitle(d);
  const description = dealSeoDescription(d);
  let html = modele.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(titre)}</title>`);
  html = setMeta(html, "name", "description", description);
  html = setMeta(html, "property", "og:title", titre);
  html = setMeta(html, "property", "og:description", description);
  html = setMeta(html, "property", "og:type", "product");
  html = setMeta(html, "property", "og:url", SITE + url);
  html = setMeta(html, "name", "twitter:title", titre);
  html = setMeta(html, "name", "twitter:description", description);
  if (d.image_url) {
    html = setMeta(html, "property", "og:image", d.image_url);
    html = setMeta(html, "name", "twitter:image", d.image_url);
    html = setMeta(html, "property", "og:image:alt", dealName(d));
    html = setMeta(html, "name", "twitter:image:alt", dealName(d));
  }
  html = setMeta(html, "property", "og:site_name", "Goldeals Club");
  html = setMeta(html, "property", "og:locale", "fr_FR");
  if (Number(d.sale_price) > 0) {
    html = setMeta(html, "property", "product:price:amount", Number(d.sale_price).toFixed(2));
    html = setMeta(html, "property", "product:price:currency", d.currency || "EUR");
  }
  html = html.replace("</head>", () => `  <link rel="canonical" href="${esc(SITE + url)}" />\n  <script type="application/ld+json" id="seo-jsonld">${jsonForHtml(dealJsonLd(d))}</script>\n</head>`);
  const orig = Number(d.original_price) > Number(d.sale_price)
    ? ` <span class="line-through">${esc(formatPrice(d.original_price, d.currency))}</span>` : "";
  const pct = Number(d.discount_percent) > 0 ? ` <strong>-${Math.round(d.discount_percent)} %</strong>` : "";
  const boutique = merchantName(d.merchant);
  // Lien affilié vérifié seulement (jamais de lien marchand non affilié en secours).
  const lien = lienSortant(d, { emplacement: "fiche_serveur" });
  const corps = `<main class="container mx-auto px-4 py-12"><h1 class="font-display text-3xl tracking-wider mb-2">${esc(dealName(d))}</h1>`
    + `<p class="font-body text-lg mb-4">${esc(formatPrice(d.sale_price, d.currency))}${orig}${pct}</p>`
    + `<p class="font-body text-sm mb-6">${esc(description)}</p>`
    + (lien ? `<p><a href="${esc(lien)}" rel="sponsored nofollow noopener" target="_blank">Voir l'offre${boutique ? ` chez ${esc(boutique)}` : ""}</a></p>` : "")
    + `</main>`;
  return html.replace('<div id="root"></div>', () => `<div id="root">${corps}</div>`);
}

export default async function handler(req, res) {
  const id = String(req.query?.id || "");
  let c;
  try {
    c = await charger();
  } catch {
    c = cache;
  }
  const brute = c.offres?.get(id);
  if (!c.modele) {
    res.setHeader("Location", "/");
    return res.status(302).end();
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!brute) {
    // Offre retirée du catalogue : la page du site s'affiche, mais n'est plus indexée.
    res.setHeader("Cache-Control", "public, s-maxage=600");
    return res.status(404).send(c.modele.replace("</head>", '  <meta name="robots" content="noindex" />\n</head>'));
  }
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(pageOffre(c.modele, sansReferenceIncertaine(expandDeal(brute))));
}
