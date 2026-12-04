#!/usr/bin/env node
/**
 * Pages pré-générées pour Google, Bing et les aperçus de liens.
 *
 * Le site est une application React : sans ce script, chaque adresse renvoie la
 * même page vide « GOLDEALS CLUB », et les moteurs doivent exécuter tout le
 * JavaScript pour voir le contenu. Après `vite build`, on écrit une vraie page
 * HTML (titre, description, aperçu, données structurées, liste de produits) pour :
 *   - l'accueil, les catégories, les marques (≥ 5 offres),
 *   - les meilleures offres (MAX_DEAL_PAGES) et celles listées sur l'accueil et les catégories ;
 *     les autres offres restent servies par la page générique, comme avant.
 * React remplace ce contenu au chargement : rien ne change pour les visiteurs.
 *
 * dist/spa.html garde la page générique, servie pour toutes les autres adresses
 * (voir vercel.json). dist/seo-pages.json liste les pages (utilisé par IndexNow).
 * En cas de problème, le script prévient et laisse le site tel quel (jamais d'échec du build).
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import {
  SITE, CATEGORY_LABELS, categoryLabel, categorySeoTitle, categorySeoDescription,
  brandSeoTitle, brandSeoDescription, brandPath, dealName, dealSeoTitle, dealSeoDescription,
  dealJsonLd, formatPrice, merchantName, listStats,
} from "../src/lib/seo-text.js";

const DIST = process.argv[2] || "dist";
const MAX_DEAL_PAGES = Number(process.env.SEO_MAX_DEAL_PAGES || 1500);
const LIST_SIZE = 48;
const MIN_BRAND = 5;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jsonForHtml = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta\\s+${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\s+content="[^"]*"\\s*/?>`);
  const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
  return re.test(html) ? html.replace(re, tag) : html.replace("</head>", `  ${tag}\n</head>`);
}

function renderPage(template, { title, description, canonical, image, type = "website", jsonLd, body }) {
  let html = template.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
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
  }
  const extra = [`<link rel="canonical" href="${esc(canonical)}" />`];
  if (jsonLd) extra.push(`<script type="application/ld+json" id="seo-jsonld">${jsonForHtml(jsonLd)}</script>`);
  html = html.replace("</head>", `  ${extra.join("\n  ")}\n</head>`);
  return html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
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
<nav class="font-body text-xs text-foreground/60 mt-2">${nav} · <a href="/sellers" class="hover:underline">Boutiques</a></nav></header>
<main class="container mx-auto px-4 py-12">${main}</main>
<footer class="container mx-auto px-4 py-6 font-body text-xs text-foreground/50">Goldeals Club regroupe les promos de boutiques en ligne fiables et peut percevoir une commission sur les achats faits via ses liens, sans surcoût pour toi. <a href="https://t.me/goldealsclub" class="hover:underline" rel="noopener">Canal Telegram</a> · <a href="/about" class="hover:underline">À propos</a> · <a href="/privacy" class="hover:underline">Confidentialité</a></footer>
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

function writePage(urlPath, html) {
  const rel = urlPath === "/" ? "index.html" : path.join(...urlPath.split("/").filter(Boolean).map(decodeURIComponent), "index.html");
  const file = path.join(DIST, rel);
  if (!path.resolve(file).startsWith(path.resolve(DIST) + path.sep)) throw new Error(`chemin refusé : ${urlPath}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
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
    const top = listed(deals.slice(0, 24));
    const s = listStats(deals);
    const body = layout(categoryCounts,
      h1("Les meilleures promos sneakers et streetwear") +
      intro(`Goldeals Club regroupe sur un seul site ${deals.length} promos de boutiques en ligne fiables (${s.shops.join(", ")}…), jusqu'à -${s.max} %. Sneakers, vêtements, accessoires et enfants : la sélection est mise à jour chaque nuit, et tu commandes directement chez le vendeur.`) +
      chips(Object.keys(CATEGORY_LABELS).filter((c) => categoryCounts[c]).map((c) => [`/category/${c}`, `${categoryLabel(c)} (${categoryCounts[c]})`])) +
      `<h2 class="font-display text-lg tracking-wider mb-4">Les bons plans du moment</h2>` + dealList(top) +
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

  // Catégories
  for (const [slug, list] of Object.entries(byCategory)) {
    if (!CATEGORY_LABELS[slug]) continue;
    const url = `/category/${slug}`;
    const title = categorySeoTitle(slug);
    const s = listStats(list);
    const body = layout(categoryCounts,
      h1(`${categoryLabel(slug)} en promo`) +
      intro(categorySeoDescription(slug, list) + (s.brands.length ? ` Marques du moment : ${s.brands.join(", ")}.` : "")) +
      dealList(listed(list.slice(0, LIST_SIZE))) +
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
      dealList(list.slice(0, LIST_SIZE)));
    writePage(url, renderPage(template, {
      title, description: brandSeoDescription(brand, list), canonical: SITE + url,
      image: list[0]?.image_url, jsonLd: itemListLd(title, SITE + url, list), body,
    }));
    urls.push(url);
  }

  // Offres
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
    const href = d.affiliate_url || d.product_url;
    const body = layout(categoryCounts,
      h1(dealName(d)) +
      `<p class="font-body text-lg mb-4">${esc(formatPrice(d.sale_price, d.currency))}${orig}${pct}</p>` +
      intro(dealSeoDescription(d)) +
      (href ? `<p class="mb-8"><a href="${esc(href)}" rel="sponsored nofollow noopener" target="_blank" class="font-display uppercase tracking-wider border border-foreground/10 px-3 py-2">Voir l'offre${shop ? ` chez ${esc(shop)}` : ""}</a></p>` : "") +
      chips(links) +
      (similar.length ? `<h2 class="font-display text-lg tracking-wider mb-4">Dans le même genre</h2>` + dealList(similar) : ""));
    writePage(url, renderPage(template, {
      title: dealSeoTitle(d), description: dealSeoDescription(d), canonical: SITE + url,
      image: d.image_url, type: "product", jsonLd: dealJsonLd(d), body,
    }));
    urls.push(url);
  }

  const catalogue = crypto.createHash("sha1").update(raw).digest("hex");
  fs.writeFileSync(path.join(DIST, "seo-pages.json"), JSON.stringify({ generated: new Date().toISOString(), catalogue, urls }));
  console.log(`✅ Pages SEO : accueil, ${Object.keys(byCategory).filter((c) => CATEGORY_LABELS[c]).length} catégories, ${brands.length} marques, ${dealPages.size} offres.`);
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
