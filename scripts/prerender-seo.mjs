#!/usr/bin/env node
/**
 * Pages pré-générées pour Google, Bing et les aperçus de liens.
 *
 * Le site est une application React : sans ce script, chaque adresse renvoie la
 * même page vide « GOLDEALS CLUB », et les moteurs doivent exécuter tout le
 * JavaScript pour voir le contenu. Après `vite build`, on écrit une vraie page
 * HTML (titre, description, aperçu, données structurées, liste de produits) pour :
 *   - l'accueil, les catégories, les marques (≥ 5 offres), les sélections « Idées cadeaux »
 *     et « Soldes » (src/lib/selections.js),
 *   - les meilleures offres (MAX_DEAL_PAGES) et celles listées sur l'accueil et les catégories ;
 *     les autres offres restent servies par la page générique, comme avant.
 * React remplace ce contenu au chargement : rien ne change pour les visiteurs.
 *
 * dist/spa.html garde la page générique, servie pour toutes les autres adresses
 * (voir vercel.json). dist/seo-pages.json liste les pages (utilisé par IndexNow).
 * dist/pinterest/*.xml : flux RSS lus chaque jour par Pinterest, qui en fait des épingles.
 * En cas de problème, le script prévient et laisse le site tel quel (jamais d'échec du build).
 */
import fs from "fs";
import { lienSortant } from "../src/lib/affiliation.js";
import { sansReferenceIncertaine } from "../src/lib/reference-prix.js";
import path from "path";
import crypto from "crypto";
import {
  SITE, CATEGORY_LABELS, categoryLabel, categorySeoTitle, categorySeoDescription,
  brandSeoTitle, brandSeoDescription, brandPath, dealName, dealSeoTitle, dealSeoDescription,
  dealJsonLd, formatPrice, merchantName, listStats,
} from "../src/lib/seo-text.js";
import {
  SELECTIONS, offresSelection, nomSelection, titreSelection, descriptionSelection, introSelection, marquePhare,
} from "../src/lib/selections.js";
import { faqSoldes, faqJsonLd } from "../src/lib/guide-soldes.js";

const DIST = process.argv[2] || "dist";
const MAX_DEAL_PAGES = Number(process.env.SEO_MAX_DEAL_PAGES || 1500);
const LIST_SIZE = 48;
const MIN_BRAND = 5;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jsonForHtml = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta\\s+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s+content="[^"]*"\\s*/?>`);
  const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
  // remplacement par fonction : une adresse contenant « $& » (Dr. Martens : …$medium$&bg=…) était
  // interprétée comme motif de remplacement et recopiait l'ancienne balise dans la page (02/01/2027)
  return re.test(html) ? html.replace(re, () => tag) : html.replace("</head>", () => `  ${tag}\n</head>`);
}

function renderPage(template, { title, description, canonical, image, imageAlt, prix, type = "website", jsonLd, body }) {
  let html = template.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`);
  html = setMeta(html, "name", "description", description);
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", description);
  html = setMeta(html, "property", "og:type", type);
  html = setMeta(html, "property", "og:url", canonical);
  html = setMeta(html, "name", "twitter:title", title);
  html = setMeta(html, "name", "twitter:description", description);
  if (image) {
    html = setMeta(html, "property", "og:image", image);
    html = setMeta(html, "name", "twitter:image", image);
    if (imageAlt) { html = setMeta(html, "property", "og:image:alt", imageAlt); html = setMeta(html, "name", "twitter:image:alt", imageAlt); }
  }
  // Aperçus des liens partagés (WhatsApp, Messenger, iMessage…) : lus dans le HTML, sans JavaScript.
  html = setMeta(html, "property", "og:site_name", "Goldeals Club");
  html = setMeta(html, "property", "og:locale", "fr_FR");
  if (prix) { html = setMeta(html, "property", "product:price:amount", prix.montant); html = setMeta(html, "property", "product:price:currency", prix.devise); }
  const extra = [`<link rel="canonical" href="${esc(canonical)}" />`];
  if (jsonLd) extra.push(`<script type="application/ld+json" id="seo-jsonld">${jsonForHtml(jsonLd)}</script>`);
  html = html.replace("</head>", () => `  ${extra.join("\n  ")}\n</head>`);
  return html.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}

// ---------- briques de contenu ----------

const dealUrl = (d) => `/deal/${encodeURIComponent(d.id)}`;

function dealItem(d) {
  const orig = Number(d.original_price) > Number(d.sale_price)
    ? ` <span class="line-through text-foreground/40">${esc(formatPrice(d.original_price, d.currency))}</span>` : "";
  const pct = Number(d.discount_percent) > 0 ? ` <strong class="text-primary">-${Math.round(d.discount_percent)} %</strong>` : "";
  const shop = merchantName(d.merchant);
  return `<li class="border border-foreground/10 px-3 py-2"><a href="${dealUrl(d)}" class="hover:underline">${esc(dealName(d))}</a><br><span class="font-body text-xs">${esc(formatPrice(d.sale_price, d.currency))}${orig}${pct}${shop ? ` · ${esc(shop)}` : ""}</span></li>`;
}

const dealList = (deals) =>
  `<ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-body text-sm">${deals.map(dealItem).join("")}</ul>`;

function chips(links) {
  return `<p class="flex flex-wrap gap-2 mb-8">${links
    .map(([href, label]) => `<a href="${esc(href)}" class="text-[10px] font-display uppercase tracking-wider px-3 py-1 border border-foreground/10 hover:text-foreground">${esc(label)}</a>`)
    .join("")}</p>`;
}

function layout(categoryCounts, main) {
  const nav = Object.keys(CATEGORY_LABELS)
    .filter((c) => categoryCounts[c])
    .map((c) => `<a href="/category/${c}" class="hover:underline">${esc(categoryLabel(c))}</a>`)
    .join(" · ");
  return `<div class="min-h-screen bg-background">
<header class="container mx-auto px-4 py-6"><a href="/" class="font-display text-xl tracking-wider">GOLDEALS CLUB</a>
<nav class="font-body text-xs text-foreground/60 mt-2">${nav} · <a href="/cadeaux" class="hover:underline">Idées cadeaux</a> · <a href="/soldes" class="hover:underline">Soldes</a> · <a href="/sellers" class="hover:underline">Boutiques</a></nav></header>
<main class="container mx-auto px-4 py-12">${main}</main>
<footer class="container mx-auto px-4 py-6 font-body text-xs text-foreground/50">Goldeals Club regroupe les promos de boutiques en ligne fiables et peut percevoir une commission sur les achats faits via ses liens, sans surcoût pour toi. <a href="https://t.me/goldealsclub" class="hover:underline" rel="noopener">Canal Telegram</a> · <a href="/about" class="hover:underline">À propos</a> · <a href="/privacy" class="hover:underline">Confidentialité</a> · <a href="/mentions-legales" class="hover:underline">Mentions légales</a></footer>
</div>`;
}

const intro = (text) => `<p class="font-body text-sm text-foreground/60 mb-6 max-w-2xl leading-relaxed">${esc(text)}</p>`;
const h1 = (text) => `<h1 class="font-display text-3xl md:text-4xl tracking-wider mb-2">${esc(text)}</h1>`;

function itemListLd(name, url, deals) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    url,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: deals.length,
      itemListElement: deals.slice(0, 20).map((d, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + dealUrl(d), name: dealName(d) })),
    },
  };
}

// ---------- génération ----------

function score(d) {
  const level = d.deal_level === "hot-deal" ? 3 : d.deal_level === "bon-deal" ? 2 : 1;
  return level * 1000 + (Number(d.flame_count) || 0) * 100 + (Number(d.discount_percent) || 0);
}

// Vitrines (accueil, catégories, marques) : les marques recherchées d'abord, un seul article
// par modèle, et un plafond par boutique et par marque pour éviter les listes répétitives
// (audit du 14/12/2026 : l'accueil affichait 4 fois le même sac et des maillots de rugby).
const MARQUES_VITRINE = new Set([
  "nike", "adidas", "adidas originals", "jordan", "new balance", "asics", "salomon", "the north face", "carhartt",
  "carhartt wip", "puma", "on", "hoka", "vans", "converse", "lacoste", "ugg", "timberland", "napapijri", "reebok",
  "dr. martens", "new era", "polo ralph lauren", "alpha industries", "karl kani", "columbia", "helly hansen",
]);
function scoreVitrine(d) {
  const m = String(d.brand || "").trim().toLowerCase();
  const enfant = /enfant|junior|kids|b[ée]b[ée]|tout-petits|\((gs|ps|td)\)/i.test(`${d.title} ${d.gender_label || ""}`);
  // Chaussures de foot à crampons : en catalogue, mais pas en vitrine d'un site sneakers / streetwear.
  const crampons = /chaussures? de (foot|football)\b|\b(fg|ag|sg|mg)\b|crampons?/i.test(String(d.title || ""));
  return (MARQUES_VITRINE.has(m) ? 30 : 0) + (d.category === "sneakers" ? 10 : 0) - (enfant ? 15 : 0) - (crampons ? 35 : 0)
    + Math.min(Number(d.discount_percent) || 0, 60) / 2 + (Number(d.flame_count) || 0) * 3;
}
function modeleVitrine(d) {
  const t = String(d.title || "").toLowerCase()
    .replace(/\b(hommes?|femmes?|enfants?|unisexe|junior|chaussures?|de|du|pour|sneakers|baskets?|trainers)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ").slice(0, 4).join(" ");
  return `${String(d.brand || "").trim().toLowerCase()}|${t}`;
}
function vitrine(list, n, { parBoutique = 4, parMarque = 3 } = {}) {
  const titres = new Set(), boutiques = new Map(), marques = new Map(), res = [];
  for (const d of [...list].sort((a, b) => scoreVitrine(b) - scoreVitrine(a))) {
    const t = modeleVitrine(d);
    const b = String(d.merchant || ""), m = String(d.brand || "").trim().toLowerCase();
    if (titres.has(t) || (boutiques.get(b) || 0) >= parBoutique || (marques.get(m) || 0) >= parMarque) continue;
    titres.add(t); boutiques.set(b, (boutiques.get(b) || 0) + 1); marques.set(m, (marques.get(m) || 0) + 1);
    res.push(d);
    if (res.length >= n) break;
  }
  // Repli si les plafonds laissent la liste trop courte : on complète sans plafond, sans doublon de titre.
  for (const d of list) {
    if (res.length >= n) break;
    const t = modeleVitrine(d);
    if (!titres.has(t)) { titres.add(t); res.push(d); }
  }
  return res;
}

function writePage(urlPath, html) {
  const rel = urlPath === "/" ? "index.html" : path.join(...urlPath.split("/").filter(Boolean).map(decodeURIComponent), "index.html");
  const file = path.join(DIST, rel);
  if (!path.resolve(file).startsWith(path.resolve(DIST) + path.sep)) throw new Error(`chemin refusé : ${urlPath}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

// ---------- flux Pinterest ----------

// Un flux par tableau Pinterest. Pinterest lit chaque flux une fois par jour et fait une
// épingle de chaque nouvel article (200 par jour au plus), avec un lien cliquable vers l'offre.
const FLUX_PINTEREST = [
  { fichier: "idees-cadeaux", titre: "Idées cadeaux en promo", selection: "/cadeaux", motCle: "Idée cadeau" },
  { fichier: "sneakers", titre: "Sneakers en promo", filtre: (d) => d.category === "sneakers", motCle: "Sneakers en promo" },
  { fichier: "mode", titre: "Streetwear en promo", filtre: (d) => ["hoodies", "vestes", "t-shirts", "pantalons", "accessoires"].includes(d.category), motCle: "Streetwear en promo" },
];
const ARTICLES_PAR_FLUX = 40;
// Images d'origine que Pinterest n'arrive pas à charger (le 12/12, les images Sport Outlet,
// hébergées sur sportspar.de, ne se chargeaient plus) : Pinterest rejette alors tout le flux.
const IMAGES_REFUSEES_PINTEREST = [/sportspar\.de/i];
const imagePinterestOk = (u) => {
  if (!/^https:\/\//.test(u || "")) return false;
  let clair = u;
  try { clair = decodeURIComponent(u); } catch { /* URL mal encodée : on teste telle quelle */ }
  return !IMAGES_REFUSEES_PINTEREST.some((re) => re.test(clair));
};

// 25/12/2026 : Pinterest a rejeté le flux sneakers (« ne trouve pas d'images ») alors que ses 40 images
// se chargeaient dans un navigateur. Les images Tradeinn sont en WebP alors que le flux annonce
// image/jpeg : on les fait convertir en JPEG par wsrv.nl (le proxy déjà utilisé par le site).
const imagePinterest = (u) => /\.webp\b/i.test((() => { try { return decodeURIComponent(String(u || "")); } catch { return String(u || ""); } })())
  ? `https://wsrv.nl/?url=${encodeURIComponent(String(u).replace(/^https?:\/\//, ""))}&w=1000&output=jpg&q=90`
  : u;

function articlePinterest(d, flux) {
  const lien = `${SITE}${dealUrl(d)}?utm_source=pinterest&utm_medium=social&utm_campaign=${flux.fichier}&cat=${encodeURIComponent(d.category || "")}`;
  const prix = `${formatPrice(d.sale_price, d.currency)}${Number(d.discount_percent) > 0 ? ` (-${Math.round(d.discount_percent)} %)` : ""}`;
  const shop = merchantName(d.merchant);
  const avant = Number(d.original_price) > Number(d.sale_price) ? ` au lieu de ${formatPrice(d.original_price, d.currency)}` : "";
  const genre = d.gender === "homme" ? " homme" : d.gender === "femme" ? " femme" : d.gender === "enfant" ? " enfant" : "";
  const description = `${flux.motCle}${genre} : ${dealName(d)} à ${formatPrice(d.sale_price, d.currency)}${avant}${shop ? ` chez ${shop}` : ""}. Toutes les promos sneakers et streetwear du jour sur goldealsclub.com`;
  const date = new Date(d.detected_at || Date.now());
  return `<item>
<title>${esc(`${dealName(d)} à ${prix}`)}</title>
<link>${esc(lien)}</link>
<guid isPermaLink="false">goldeals-${esc(d.id)}</guid>
<pubDate>${(Number.isNaN(date.getTime()) ? new Date() : date).toUTCString()}</pubDate>
<description>${esc(description.slice(0, 480))}</description>
<enclosure url="${esc(imagePinterest(d.image_url))}" type="image/jpeg" length="0" />
<media:content url="${esc(imagePinterest(d.image_url))}" medium="image" type="image/jpeg" />
</item>`;
}

// 17/12/2026 : 38 offres sur 120 étaient dans deux flux à la fois (« Idées cadeaux » reprenait
// des articles de « Sneakers » et « Mode ») : Pinterest les épinglait deux fois. Il y avait aussi
// des chaussures de foot à crampons (écartées de la vitrine du site) et beaucoup de lunettes de soleil.
// Désormais : une offre (et un modèle) dans un seul flux, pas de crampons, 3 lunettes au plus par flux,
// et un plafond par boutique et par marque, comme la vitrine du site.
const ORDRE_FLUX_PINTEREST = ["sneakers", "mode", "idees-cadeaux"]; // flux précis d'abord, cadeaux ensuite
const CRAMPONS_PINTEREST = /chaussures? de (foot|football)\b|\b(fg|ag|sg|mg)\b|crampons?/i;
const LUNETTES_PINTEREST = /lunettes? de soleil|sunglasses/i;
const LUNETTES_PAR_FLUX = 3;

function ecrireFluxPinterest(deals) {
  const dossier = path.join(DIST, "pinterest");
  fs.mkdirSync(dossier, { recursive: true });
  const bilan = [];
  const dejaPris = new Set(); // id et modèle des offres déjà placées dans un autre flux
  const fluxOrdonnes = [...FLUX_PINTEREST].sort((a, b) => ORDRE_FLUX_PINTEREST.indexOf(a.fichier) - ORDRE_FLUX_PINTEREST.indexOf(b.fichier));
  for (const flux of fluxOrdonnes) {
    const sel = flux.selection && SELECTIONS.find((s) => s.chemin === flux.selection);
    const source = sel
      ? offresSelection(sel, deals)
      : offresSelection({ filtre: (d) => flux.filtre(d) && Number(d.discount_percent) >= 15 && !!d.image_url }, deals);
    const candidats = source.filter((d) => imagePinterestOk(d.image_url) && !CRAMPONS_PINTEREST.test(String(d.title || ""))
      && !dejaPris.has(`id:${d.id}`) && !dejaPris.has(modeleVitrine(d)));
    const choisis = [];
    let lunettes = 0;
    for (const d of vitrine(candidats, candidats.length, { parBoutique: 10, parMarque: 6 })) {
      if (choisis.length >= ARTICLES_PAR_FLUX) break;
      if (LUNETTES_PINTEREST.test(String(d.title || ""))) { if (lunettes >= LUNETTES_PAR_FLUX) continue; lunettes++; }
      choisis.push(d);
      dejaPris.add(`id:${d.id}`); dejaPris.add(modeleVitrine(d));
    }
    // Les plus anciennes d'abord : Pinterest publie les articles dans l'ordre du flux.
    const articles = choisis.sort((a, b) => String(a.detected_at || "").localeCompare(String(b.detected_at || "")));
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
<channel>
<title>${esc(`Goldeals Club — ${flux.titre}`)}</title>
<link>${SITE}/</link>
<description>${esc(`${flux.titre} : les meilleures promos du jour repérées par Goldeals Club.`)}</description>
<language>fr-fr</language>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${articles.map((d) => articlePinterest(d, flux)).join("\n")}
</channel>
</rss>
`;
    fs.writeFileSync(path.join(dossier, `${flux.fichier}.xml`), xml);
    bilan.push(`${flux.fichier} (${articles.length})`);
  }
  console.log(`📌 Flux Pinterest : ${bilan.join(", ")}.`);
}

// ---------- catalogue produits Meta ----------

// Fichier lu chaque jour par le catalogue Meta (Commerce Manager) : il alimente les pubs
// « catalogue » qui montrent les vraies promos du jour, et le reciblage des visiteurs
// (les identifiants sont ceux envoyés par le pixel dans ViewContent / ClicBoutique).
export const CATALOGUE_META_MAX = 3000;

const csvCellule = (v) => {
  const t = String(v ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const prixMeta = (n, cur) => `${Number(n).toFixed(2)} ${cur || "EUR"}`;
const GENRE_META = { homme: "male", femme: "female", enfant: "unisex", mixte: "unisex", unisexe: "unisex" };

export function ligneCatalogueMeta(d) {
  const vente = Number(d.sale_price);
  const origine = Number(d.original_price);
  if (!d.id || !/^https:\/\//.test(d.image_url || "") || !(vente > 0)) return null;
  const promo = origine > vente;
  const shop = merchantName(d.merchant);
  const remise = Math.round(Number(d.discount_percent) || (promo ? (1 - vente / origine) * 100 : 0));
  const titre = dealName(d).slice(0, 200);
  const description = `${titre} à ${formatPrice(vente, d.currency)}${promo ? ` au lieu de ${formatPrice(origine, d.currency)} (-${remise} %)` : ""}${shop ? ` chez ${shop}` : ""}. Promo vérifiée par Goldeals Club : toutes les promos sneakers et streetwear du jour sur goldealsclub.com.`;
  const lien = `${SITE}${dealUrl(d)}?utm_source=meta&utm_medium=paid&utm_campaign=catalogue`;
  return {
    id: d.id,
    title: titre,
    description: description.slice(0, 5000),
    availability: "in stock",
    condition: "new",
    price: prixMeta(promo ? origine : vente, d.currency),
    sale_price: promo ? prixMeta(vente, d.currency) : "",
    link: lien,
    image_link: d.image_url,
    brand: String(d.brand || shop || "Goldeals Club").slice(0, 100),
    product_type: categoryLabel(d.category) || d.category || "",
    gender: GENRE_META[String(d.gender || "").toLowerCase()] || "unisex",
    age_group: String(d.gender || "").toLowerCase() === "enfant" ? "kids" : "adult",
    custom_label_0: shop || "",
    custom_label_1: d.category || "",
    custom_label_2: remise >= 50 ? "-50 % et plus" : remise >= 30 ? "-30 à -49 %" : remise >= 15 ? "-15 à -29 %" : "moins de -15 %",
    custom_label_3: vente < 30 ? "moins de 30 €" : vente < 70 ? "30 à 70 €" : vente < 100 ? "70 à 100 €" : "100 € et plus",
  };
}

// Boutiques qui n'autorisent pas la pub payante sans leur accord écrit : leurs produits
// restent sur le site mais n'entrent jamais dans le catalogue des pubs Meta.
// Blue Tomato : engagement pris par email le 16/12/2026 (programme Awin 13316).
// Retirer une boutique de cette liste seulement après son accord écrit.
export const BOUTIQUES_SANS_PUB = ["blue tomato", "bluetomato"];

export function boutiqueSansPub(merchant) {
  const n = String(merchant || "").toLowerCase().replace(/\s+(fr|eu|france)$/, "").trim();
  return BOUTIQUES_SANS_PUB.some((b) => n === b || n.startsWith(`${b} `));
}

export function catalogueMetaCsv(deals, max = CATALOGUE_META_MAX) {
  // Seulement de vraies promos de mode (pas la catégorie « autres »), les grandes marques
  // d'abord, puis la remise. Meta choisit ensuite les produits à montrer à chaque personne.
  const remiseOk = (d) => { const r = Number(d.discount_percent) || 0; return r >= 15 && r <= 85; };
  const tries = deals
    .filter((d) => d.category && d.category !== "autres" && remiseOk(d) && Number(d.sale_price) >= 10)
    .filter((d) => !boutiqueSansPub(d.merchant))
    .sort((a, b) =>
      (marquePhare(b) ? 1 : 0) - (marquePhare(a) ? 1 : 0) ||
      (Number(b.popularity) || 0) - (Number(a.popularity) || 0) ||
      (Number(b.discount_percent) || 0) - (Number(a.discount_percent) || 0));
  const lignes = [];
  const vus = new Set();
  for (const d of tries) {
    if (lignes.length >= max) break;
    if (vus.has(d.id)) continue;
    const l = ligneCatalogueMeta(d);
    if (!l) continue;
    vus.add(d.id);
    lignes.push(l);
  }
  const colonnes = Object.keys(lignes[0] || ligneCatalogueMeta({ id: "x", image_url: "https://x", sale_price: 1 }));
  const csv = [colonnes.join(","), ...lignes.map((l) => colonnes.map((c) => csvCellule(l[c])).join(","))].join("\n") + "\n";
  return { csv, n: lignes.length };
}

function ecrireCatalogueMeta(deals) {
  const dossier = path.join(DIST, "meta");
  fs.mkdirSync(dossier, { recursive: true });
  const { csv, n } = catalogueMetaCsv(deals);
  fs.writeFileSync(path.join(dossier, "catalogue.csv"), csv);
  console.log(`🛍️  Catalogue Meta : ${n} offres (meta/catalogue.csv).`);
}

function main() {
  const templatePath = path.join(DIST, "index.html");
  const dealsPath = path.join(DIST, "deals.json");
  if (!fs.existsSync(templatePath) || !fs.existsSync(dealsPath)) {
    console.log("⚠️  Pages SEO : index.html ou deals.json absent, rien à faire.");
    return;
  }
  const template = fs.readFileSync(templatePath, "utf8");
  if (!template.includes('<div id="root"></div>') || !template.includes("</head>")) {
    console.log("⚠️  Pages SEO : modèle index.html inattendu, rien à faire.");
    return;
  }
  const raw = fs.readFileSync(dealsPath);
  const all = JSON.parse(raw);
  const deals = (Array.isArray(all) ? all : [])
    .filter((d) => d && d.id && Number(d.sale_price) > 0 && !/[/\\]/.test(String(d.id)))
    .map(sansReferenceIncertaine)
    .sort((a, b) => score(b) - score(a));
  if (deals.length === 0) {
    console.log("⚠️  Pages SEO : catalogue vide, rien à faire.");
    return;
  }

  const byCategory = {};
  const byBrand = new Map();
  for (const d of deals) {
    (byCategory[d.category] ||= []).push(d);
    const b = String(d.brand || "").trim();
    if (b && !/[/\\]/.test(b)) {
      if (!byBrand.has(b)) byBrand.set(b, []);
      byBrand.get(b).push(d);
    }
  }
  const categoryCounts = Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, v.length]));
  const brands = [...byBrand.entries()].filter(([, v]) => v.length >= MIN_BRAND).sort((a, b) => b[1].length - a[1].length);

  const dealPages = new Map(deals.slice(0, MAX_DEAL_PAGES).map((d) => [d.id, d]));
  const listed = (list) => { for (const d of list) dealPages.set(d.id, d); return list; };
  const urls = [];

  // Accueil
  {
    const top = listed(vitrine(deals, 24));
    const s = listStats(deals);
    const body = layout(categoryCounts,
      h1("Les meilleures promos sneakers et streetwear") +
      intro(`Goldeals Club regroupe sur un seul site ${deals.length} promos de boutiques en ligne fiables (${s.shops.join(", ")}…), jusqu'à -${s.max} %. Sneakers, vêtements, accessoires et enfants : la sélection est mise à jour chaque nuit, et tu commandes directement chez le vendeur.`) +
      chips(Object.keys(CATEGORY_LABELS).filter((c) => categoryCounts[c]).map((c) => [`/category/${c}`, `${categoryLabel(c)} (${categoryCounts[c]})`])) +
      `<h2 class="font-display text-lg tracking-wider mb-4">Les bons plans du moment</h2>` + dealList(top) +
      `<h2 class="font-display text-lg tracking-wider mt-12 mb-4">Idées cadeaux et soldes</h2>` +
      chips(SELECTIONS.map((sel) => [sel.chemin, nomSelection(sel)])) +
      `<h2 class="font-display text-lg tracking-wider mt-12 mb-4">Marques en promo</h2>` +
      chips(brands.slice(0, 40).map(([b, v]) => [brandPath(b), `${b} (${v.length})`])));
    writePage("/", renderPage(template, {
      title: "GOLDEALS CLUB — Les meilleures promos mode & sneakers",
      description: "Découvrez les meilleures promos mode, streetwear et sneakers sélectionnées chez des vendeurs fiables. Jusqu'à -70% sur Nike, Adidas, New Balance et plus.",
      canonical: `${SITE}/`,
      jsonLd: { "@context": "https://schema.org", "@type": "WebSite", name: "GOLDEALS CLUB", url: SITE, description: "Les meilleures promos mode, streetwear et sneakers" },
      body,
    }));
    urls.push("/");
  }

  // Pages fixes : titre et description dès le HTML, avant le chargement du site (audit du 14/12/2026).
  for (const [url, title, description] of [
    ["/sellers", "Vendeurs fiables : nos boutiques partenaires", "Les boutiques en ligne partenaires de Goldeals Club : JD Sports, Snipes, Sneakin, Atmosfera Sport… Des vendeurs officiels, vérifiés avant d'apparaître sur le site."],
    ["/trends", "Tendances sneakers et streetwear en promo", "Les modèles les plus recherchés du moment, en promo chez des boutiques en ligne fiables."],
    ["/about", "À propos de Goldeals Club", "Goldeals Club repère chaque nuit les promos sneakers et streetwear des boutiques en ligne fiables, et les relaie sur le site et en vidéo sur les réseaux."],
    ["/media-kit", "Media kit", "Goldeals Club en chiffres : offres suivies, boutiques partenaires, audience et formats de mise en avant pour les marques."],
    ["/contact", "Contact", "Une question, une remarque ou un partenariat ? Écrivez à l'équipe Goldeals Club."],
    ["/mentions-legales", "Mentions légales", "Éditeur du site goldealsclub.com (Goldy Consulting SASU), hébergement et contact."],
    ["/privacy", "Politique de confidentialité et cookies", "Comment Goldeals Club traite tes données et utilise les cookies, et comment modifier tes choix."],
    ["/terms", "Conditions d'utilisation", "Conditions d'utilisation du site goldealsclub.com."],
  ]) {
    writePage(url, renderPage(template, {
      title: `${title} | GOLDEALS CLUB`, description, canonical: `${SITE}${url}`,
      body: layout(categoryCounts, h1(title) + intro(description)),
    }));
  }

  // Catégories
  for (const [slug, list] of Object.entries(byCategory)) {
    if (!CATEGORY_LABELS[slug]) continue;
    const url = `/category/${slug}`;
    const title = categorySeoTitle(slug);
    const s = listStats(list);
    const body = layout(categoryCounts,
      h1(`${categoryLabel(slug)} en promo`) +
      intro(categorySeoDescription(slug, list) + (s.brands.length ? ` Marques du moment : ${s.brands.join(", ")}.` : "")) +
      dealList(listed(vitrine(list, LIST_SIZE, { parBoutique: 12, parMarque: 8 }))) +
      `<h2 class="font-display text-lg tracking-wider mt-12 mb-4">Marques</h2>` +
      chips(s.brands.filter((b) => byBrand.get(b)?.length >= MIN_BRAND).map((b) => [brandPath(b), b])));
    writePage(url, renderPage(template, {
      title, description: categorySeoDescription(slug, list), canonical: SITE + url,
      image: list[0]?.image_url, jsonLd: itemListLd(title, SITE + url, list), body,
    }));
    urls.push(url);
  }

  // Marques
  for (const [brand, list] of brands) {
    const url = brandPath(brand);
    const title = brandSeoTitle(brand);
    const cats = [...new Set(list.map((d) => d.category))].filter((c) => CATEGORY_LABELS[c]);
    const body = layout(categoryCounts,
      h1(`Promos ${brand}`) +
      intro(brandSeoDescription(brand, list)) +
      chips(cats.map((c) => [`/category/${c}`, categoryLabel(c)])) +
      dealList(vitrine(list, LIST_SIZE, { parBoutique: 16, parMarque: LIST_SIZE })));
    writePage(url, renderPage(template, {
      title, description: brandSeoDescription(brand, list), canonical: SITE + url,
      image: list[0]?.image_url, jsonLd: itemListLd(title, SITE + url, list), body,
    }));
    urls.push(url);
  }

  // Guide des soldes (questions fréquentes) : seulement sur /soldes.
  const guideSoldesHtml = () =>
    `<h2 class="font-display text-lg tracking-wider mt-12 mb-4">Guide des soldes</h2>` +
    faqSoldes().map((x) => `<h3 class="font-display text-sm tracking-wide mt-6 mb-2">${esc(x.q)}</h3><p class="font-body text-sm mb-2">${esc(x.r)}</p>`).join("");

  // Sélections « Idées cadeaux » et « Soldes »
  for (const sel of SELECTIONS) {
    const list = offresSelection(sel, deals);
    if (list.length === 0) continue;
    const title = titreSelection(sel);
    const voisines = SELECTIONS.filter((x) => x.groupe === sel.groupe && x.chemin !== sel.chemin);
    const body = layout(categoryCounts,
      h1(nomSelection(sel)) +
      intro(introSelection(sel, list)) +
      chips(voisines.map((x) => [x.chemin, nomSelection(x)])) +
      dealList(listed(vitrine(list, LIST_SIZE, { parBoutique: 12, parMarque: 8 }))) +
      `<h2 class="font-display text-lg tracking-wider mt-12 mb-4">Par catégorie</h2>` +
      chips(Object.keys(CATEGORY_LABELS).filter((c) => categoryCounts[c]).map((c) => [`/category/${c}`, categoryLabel(c)])) +
      (sel.chemin === "/soldes" ? guideSoldesHtml() : ""));
    const ld = itemListLd(title, SITE + sel.chemin, list);
    writePage(sel.chemin, renderPage(template, {
      title, description: descriptionSelection(sel, list), canonical: SITE + sel.chemin,
      image: list[0]?.image_url, jsonLd: sel.chemin === "/soldes" ? [ld, faqJsonLd(faqSoldes())] : ld, body,
    }));
    urls.push(sel.chemin);
  }

  // Offres. Titres uniques (02/01/2027) : les coloris d'un même modèle au même prix avaient le même
  // titre (23 doublons) ; on ajoute la boutique, puis une référence courte si le doublon persiste.
  const titresVus = new Map();
  for (const d of dealPages.values()) { const t = dealSeoTitle(d); titresVus.set(t, (titresVus.get(t) || 0) + 1); }
  const titreUnique = (d) => {
    const t = dealSeoTitle(d);
    if (titresVus.get(t) < 2) return t;
    const suffixe = " | GOLDEALS CLUB";
    const base = t.endsWith(suffixe) ? t.slice(0, -suffixe.length) : t;
    return `${base} chez ${merchantName(d.merchant)} · réf. ${String(d.id).split("-").pop().slice(-6)}${t.endsWith(suffixe) ? suffixe : ""}`;
  };
  for (const d of dealPages.values()) {
    const url = dealUrl(d);
    const shop = merchantName(d.merchant);
    const brand = String(d.brand || "").trim();
    const similar = (byCategory[d.category] || []).filter((x) => x.id !== d.id && (!brand || x.brand === brand)).slice(0, 6);
    const orig = Number(d.original_price) > Number(d.sale_price)
      ? ` <span class="line-through text-foreground/40">${esc(formatPrice(d.original_price, d.currency))}</span>` : "";
    const pct = Number(d.discount_percent) > 0 ? ` <strong class="text-primary">-${Math.round(d.discount_percent)} %</strong>` : "";
    const links = [];
    if (brand && byBrand.get(brand)?.length >= MIN_BRAND) links.push([brandPath(brand), `Toutes les promos ${brand}`]);
    if (CATEGORY_LABELS[d.category]) links.push([`/category/${d.category}`, `${categoryLabel(d.category)} en promo`]);
    // Lien affilié vérifié seulement (02/01/2027) : plus jamais de lien marchand direct en secours,
    // qui ferait perdre la commission. Sans lien publiable, pas de bouton (la fiche reste lisible).
    const href = lienSortant(d, { emplacement: "fiche_statique" });
    const body = layout(categoryCounts,
      h1(dealName(d)) +
      `<p class="font-body text-lg mb-4">${esc(formatPrice(d.sale_price, d.currency))}${orig}${pct}</p>` +
      intro(dealSeoDescription(d)) +
      (href ? `<p class="mb-8"><a href="${esc(href)}" rel="sponsored nofollow noopener" target="_blank" class="font-display uppercase tracking-wider border border-foreground/10 px-3 py-2">Voir l'offre${shop ? ` chez ${esc(shop)}` : ""}</a></p>` : "") +
      chips(links) +
      (similar.length ? `<h2 class="font-display text-lg tracking-wider mb-4">Dans le même genre</h2>` + dealList(similar) : ""));
    writePage(url, renderPage(template, {
      title: titreUnique(d), description: dealSeoDescription(d), canonical: SITE + url,
      image: d.image_url, imageAlt: dealName(d), type: "product", jsonLd: dealJsonLd(d), body,
      prix: Number(d.sale_price) > 0 ? { montant: Number(d.sale_price).toFixed(2), devise: d.currency || "EUR" } : null,
    }));
    urls.push(url);
  }

  const catalogue = crypto.createHash("sha1").update(raw).digest("hex");
  fs.writeFileSync(path.join(DIST, "seo-pages.json"), JSON.stringify({ generated: new Date().toISOString(), catalogue, urls }));
  console.log(`✅ Pages SEO : accueil, ${Object.keys(byCategory).filter((c) => CATEGORY_LABELS[c]).length} catégories, ${brands.length} marques, ${SELECTIONS.length} sélections, ${dealPages.size} offres.`);

  try {
    ecrireFluxPinterest(deals);
  } catch (e) {
    console.log(`⚠️  Flux Pinterest non générés (${e.message}).`);
  }
  try {
    ecrireCatalogueMeta(deals);
  } catch (e) {
    console.log(`⚠️  Catalogue Meta non généré (${e.message}).`);
  }
}

// Page générique servie pour toutes les autres adresses (vercel.json) : toujours
// écrite en premier, avant toute autre étape, pour que le site reste servi.
const spa = path.join(DIST, "spa.html");
if (fs.existsSync(path.join(DIST, "index.html")) && !fs.existsSync(spa)) {
  fs.copyFileSync(path.join(DIST, "index.html"), spa);
}

try {
  main();
} catch (e) {
  console.log(`⚠️  Pages SEO non générées (${e.message}) : le site reste servi normalement.`);
}
