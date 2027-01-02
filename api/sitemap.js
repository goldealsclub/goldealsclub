import { expandDeal } from "../src/lib/catalogue-compact.js";
import { lienPubliable } from "../src/lib/affiliation.js";
// Sitemap dynamique : pages fixes + catégories + marques + offres du jour.
// Servi sur /sitemap.xml (voir vercel.json), mis en cache 6 h par le CDN Vercel.
import { CHEMINS_SELECTIONS } from "../src/lib/selections.js";

const SITE = "https://www.goldealsclub.com";
const MAX_FICHES = 5000;

const STATIC = ["/", "/media-kit", "/trends", "/sellers", "/coupe-du-monde-2026", "/about", "/contact", "/mentions-legales", "/privacy", "/terms"];
const CATEGORIES = ["sneakers", "vestes", "hoodies", "t-shirts", "pantalons", "accessoires"];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const url = (loc, lastmod, changefreq, priority) =>
  `<url><loc>${esc(SITE + loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}<changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`;

export default async function handler(req, res) {
  const today = new Date().toISOString().slice(0, 10);
  const entries = [
    ...STATIC.map((p) => url(p, today, p === "/" ? "daily" : "weekly", p === "/" ? "1.0" : "0.5")),
    ...CATEGORIES.map((c) => url(`/category/${c}`, today, "daily", "0.9")),
    // Idées cadeaux et soldes : pages thématiques remplies chaque nuit.
    ...CHEMINS_SELECTIONS.map((p) => url(p, today, "daily", "0.8")),
  ];

  try {
    // Catalogue du jour fabriqué sur GitHub (Supabase en ligne n'est plus utilisé).
    const r = await fetch(`${SITE}/deals.json`);
    const deals = r.ok ? await r.json() : [];
    if (Array.isArray(deals)) {
      const brandCounts = new Map();
      for (const d of deals) {
        const b = (d.brand || "").trim();
        if (b) brandCounts.set(b, (brandCounts.get(b) || 0) + 1);
      }
      for (const [b, n] of brandCounts) {
        if (n >= 5) entries.push(url(`/brand/${encodeURIComponent(b)}`, today, "daily", "0.7"));
      }
      // Boutiques partenaires : toutes leurs offres, toutes marques (même slug que src/lib/boutiques.ts)
      const slugs = new Set();
      for (const d of deals) {
        const slug = String(d.merchant || "").replace(/\s+(FR|EU|UK|DE|France)$/i, "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        if (slug) slugs.add(slug);
      }
      for (const s of slugs) entries.push(url(`/boutique/${s}`, today, "daily", "0.8"));
      // Fiches d'offres (02/01/2027) : seulement celles que le site affiche (vraie remise, lien affilié
      // vérifié), les plus intéressantes d'abord, 5 000 au plus : plus de 16 000 fiches dont beaucoup
      // d'autres tailles ou d'offres non listées, c'était indexer des pages pauvres ou en double.
      const seen = new Set();
      const fiches = [];
      for (const brut of deals) {
        const d = expandDeal(brut);
        if (!d.id || seen.has(d.id) || !(Number(d.sale_price) > 0)) continue;
        seen.add(d.id);
        const remise = Number(d.original_price) > Number(d.sale_price) ? Math.round((1 - d.sale_price / d.original_price) * 100) : 0;
        if (remise < 10 || !lienPubliable(d)) continue;
        fiches.push([remise, d]);
      }
      fiches.sort((a, b) => b[0] - a[0]);
      for (const [, d] of fiches.slice(0, MAX_FICHES)) {
        entries.push(url(`/deal/${encodeURIComponent(d.id)}`, (d.detected_at || "").slice(0, 10) || today, "daily", "0.6"));
      }
    }
  } catch {
    // En cas d'indisponibilité des offres, on sert au moins les pages fixes.
  }

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=86400");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join("")}</urlset>`);
}
