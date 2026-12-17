#!/usr/bin/env node
/**
 * Génère une vidéo TikTok variant selon un preset:
 *   - top      : top 5 plus grosses réductions toutes marques premium (défaut)
 *   - nike     : 5 deals Nike/Jordan uniquement
 *   - budget   : 5 deals sneakers les moins chers (sale_price asc, ≥40%)
 *   - adidas   : 5 deals adidas uniquement
 *
 * Usage:
 *   cd remotion && node scripts/generate-variant.mjs <preset>
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync, execSync } from "child_process";
import { mixAudio, mixPepite, INTRO_ACCROCHE } from "./lib/audio-mix.mjs";
import { checkLiveOffer } from "./lib/live-offer.mjs";
import { rankTrendingDeals, loadRecentKeys, saveHistory, themeForStyle, THEMES, displayCategory, modelKey } from "./lib/select-deals.mjs";
import { imageSize } from "image-size";
import { AI_CUTOUT, fetchStudioImage as preparerPhoto } from "./lib/studio-image.mjs";
import { clearBorder, trimToContent } from "./lib/studio-cutout.mjs";

if (!AI_CUTOUT) {
  console.error("❌ Détourage IA indisponible (rembg/scipy) : aucune photo ne peut être vérifiée, vidéo non générée.");
  process.exit(1);
}
console.log("✂️  Détourage IA (IS-Net, vérifié par u2net et par le contour) actif");
import { loadDeals } from "./lib/load-deals.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

console.log("🛡️  Contrôle anti-régression du détourage...");
execFileSync(process.execPath, [path.join(__dirname, "qa-cutout.mjs")], { cwd: rootDir, stdio: "inherit" });

// CLI : 1er arg positionnel = preset deals, --style=<id> = direction artistique
const positional = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const styleArg = process.argv.find((a) => a.startsWith("--style="));
const preset = (positional[0] || "top").toLowerCase();
const STYLE_ID = (styleArg ? styleArg.split("=")[1] : "zara").toLowerCase();
const validPresets = ["top", "nike", "budget", "adidas"];
const validStyles = ["adidas", "zara", "nike"];
if (!validPresets.includes(preset)) {
  console.error(`Preset invalide. Utiliser: ${validPresets.join(", ")}`);
  process.exit(1);
}
if (!validStyles.includes(STYLE_ID)) {
  console.error(`Style invalide. Utiliser: ${validStyles.join(", ")}`);
  process.exit(1);
}

console.log(`🎬 Génération vidéo variant: ${preset.toUpperCase()} — style ${STYLE_ID}`);

const envPath = path.resolve(rootDir, "../.env");
const envContent = fs.readFileSync(envPath, "utf-8");
const env = {};
for (const line of envContent.split("\n")) {
  const m = line.match(/^(\w+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const SUPABASE_URL = env.VITE_SUPABASE_URL;
// La clé publique peut venir de l'environnement (secret GitHub SUPABASE_ANON_KEY) ou du .env.
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;

const localDealsPath = path.resolve(rootDir, "../public/deals.json");
const allDeals = await loadDeals({ supabaseUrl: SUPABASE_URL, supabaseKey: SUPABASE_KEY, localPath: localDealsPath });

// Comparaison insensible à la casse : les flux mélangent "Adidas"/"adidas", "PUMA"/"Puma"…
const brandKey = (b) => (b || "").trim().toLowerCase();
const allowedBrands = new Set(["Nike", "adidas", "Jordan", "New Balance", "Puma", "Reebok", "Asics", "Converse", "Vans", "Salomon", "Mizuno", "Saucony", "Hoka", "Under Armour"].map(brandKey));
// Nom de marque canonique (pour les logos et l'affichage)
const CANONICAL_BRAND = { nike: "Nike", adidas: "adidas", jordan: "Jordan", "new balance": "New Balance", puma: "Puma", reebok: "Reebok" };

let rawDeals = allDeals.map((d) => ({ ...d, brand: CANONICAL_BRAND[brandKey(d.brand)] ?? d.brand })).filter((d) => {
  const cat = (d.category || "").toLowerCase();
  return cat === "sneakers" && d.image_url && d.sale_price;
});

const today = new Date().toISOString().slice(0, 10);
const HISTORY_DIR = process.env.VIDEO_HISTORY_DIR;
// Thème de la vidéo (sneakers, vêtements, accessoires… ) ; forçable via --theme=…
const themeArg = process.argv.find((a) => a.startsWith("--theme="))?.slice(8) || process.env.VIDEO_THEME;
// Un thème par vidéo : les 3 vidéos du jour couvrent sneakers, vêtements et accessoires.
const THEME = themeArg && THEMES[themeArg] ? themeArg : themeForStyle(today, validStyles.indexOf(STYLE_ID));
console.log(`🗓️  Thème du jour : ${THEMES[THEME].label}`);
// Pépite du jour (17/12/2026) : une vidéo d'un seul produit ; les sélections en ont 5.
const PEPITE = THEME === "pepite";
const NB = PEPITE ? 1 : 5;
// Intro « accroche » : toujours pour la pépite, sinon selon VIDEO_ACCROCHE (workflow).
const ACCROCHE = PEPITE || process.env.VIDEO_ACCROCHE === "1";
if (preset === "top") {
  // Modèles tendance uniquement, sélection différente chaque jour et pour chaque style.
  const recentKeys = loadRecentKeys(HISTORY_DIR, today);
  rawDeals = rankTrendingDeals({
    deals: allDeals.map((d) => ({ ...d, brand: CANONICAL_BRAND[brandKey(d.brand)] ?? d.brand })),
    date: today,
    styleIndex: 0,
    styles: 1, // chaque vidéo a son propre thème : pas de partage de candidats
    recentKeys,
    theme: THEME,
  });
  console.log(`🔥 ${rawDeals.length} produits tendance candidats (${recentKeys.size} déjà montrés ces 3 derniers jours, écartés)`);
  if (PEPITE) {
    // Pas le même modèle que dans la vidéo sneakers du même jour (même tirage, fait en parallèle).
    const sneakers = rankTrendingDeals({ deals: allDeals.map((d) => ({ ...d, brand: CANONICAL_BRAND[brandKey(d.brand)] ?? d.brand })), date: today, styleIndex: 0, styles: 1, recentKeys, theme: "sneakers" });
    const pris = new Set(sneakers.slice(0, 12).map(modelKey));
    rawDeals = rawDeals.filter((d) => !pris.has(modelKey(d)));
    console.log(`💎 Pépite : ${rawDeals.length} candidats hors des sneakers du jour`);
  }
} else if (preset === "nike") {
  rawDeals = rawDeals
    .filter((d) => (d.discount_percent ?? 0) >= 25 && (brandKey(d.brand) === "nike" || brandKey(d.brand) === "jordan"))
    .sort((a, b) => (b.discount_percent || 0) - (a.discount_percent || 0));
} else if (preset === "adidas") {
  rawDeals = rawDeals
    .filter((d) => (d.discount_percent ?? 0) >= 25 && brandKey(d.brand) === "adidas")
    .sort((a, b) => (b.discount_percent || 0) - (a.discount_percent || 0));
} else if (preset === "budget") {
  rawDeals = rawDeals
    .filter((d) => (d.discount_percent ?? 0) >= 40 && allowedBrands.has(brandKey(d.brand)) && d.sale_price <= 80)
    .sort((a, b) => (a.sale_price || 999) - (b.sale_price || 999));
}

rawDeals = rawDeals.slice(0, 250);
console.log(`✅ ${rawDeals.length} deals candidats`);

if (rawDeals.length < NB) {
  console.error(`❌ Pas assez de deals pour preset ${preset} (${rawDeals.length})`);
  process.exit(1);
}

const makeBrandLogo = (label) => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 60'><text x='50%' y='50%' dominant-baseline='central' text-anchor='middle' font-family='Helvetica,Arial,sans-serif' font-size='42' font-weight='800' letter-spacing='2' fill='%23111'>${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${svg}`;
};
const brandLogos = {
  Nike: makeBrandLogo("NIKE"),
  adidas: makeBrandLogo("adidas"),
  Jordan: makeBrandLogo("JORDAN"),
  "New Balance": makeBrandLogo("NB"),
  Puma: makeBrandLogo("PUMA"),
  Reebok: makeBrandLogo("Reebok"),
};

console.log("🖼️  Téléchargement images HD...");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
function extractDirectImageUrl(u) {
  try {
    const url = new URL(u);
    const inner = url.searchParams.get("url");
    if (!inner) return null;
    const decoded = decodeURIComponent(inner).replace(/^ssl:/, "https://");
    return decoded.startsWith("http") ? decoded : `https://${decoded.replace(/^\/+/, "")}`;
  } catch { return null; }
}
const MIN_IMG_SIZE = 600;
async function fetchImage(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/*,*/*", Referer: "https://www.google.com/" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  const ct = r.headers.get("content-type") || "image/jpeg";
  if (!ct.startsWith("image/")) throw new Error(`bad type ${ct}`);
  let dims;
  try { dims = imageSize(buf); } catch { throw new Error("undecodable"); }
  const minDim = Math.min(dims.width || 0, dims.height || 0);
  if (minDim < MIN_IMG_SIZE) throw new Error(`too small ${dims.width}x${dims.height}`);
  return { dataUri: `data:${ct};base64,${buf.toString("base64")}`, dims };
}

// Fond blanc normalisé (wsrv.nl) puis détourage : voir lib/studio-image.mjs.
async function fetchStudioImage(rawUrl) {
  const { buf, methode } = await preparerPhoto(rawUrl);
  let dims;
  try { dims = imageSize(buf); } catch { throw new Error("wsrv undecodable"); }
  return { dataUri: `data:image/png;base64,${buf.toString("base64")}`, dims, methode, buf };
}

function sansLisere(result) {
  try { return `data:image/png;base64,${trimToContent(clearBorder(result.buf)).toString("base64")}`; } catch { return result.dataUri; }
}

async function imageToDataUri(url) {
  const candidates = [url];
  const direct = extractDirectImageUrl(url);
  if (direct) candidates.push(direct);

  // Version studio détourée uniquement (contrôle qualité strict conservé).
  // Les motifs de rejet sont journalisés : avant, ils étaient avalés et le job
  // échouait sans explication.
  const reasons = [];
  for (const c of candidates) {
    try {
      // qualité source minimale d'abord (évite d'upscaler un thumbnail)
      await fetchImage(c);
    } catch (e) {
      reasons.push(`source: ${e.message}`);
      continue;
    }
    try {
      const studio = await fetchStudioImage(c);
      return { dataUri: studio.dataUri, dims: studio.dims, source: "studio", methode: studio.methode, buf: studio.buf };
    } catch (e) {
      reasons.push(`détourage: ${e.message}`);
    }
  }
  return { rejected: reasons.join(" | ") || "aucune source" };
}


const deals = [];
const manifest = []; // offres retenues, avec liens et prix source (contrôle avant publication)
const seenTitles = new Set();
const offerAudit = []; // contrôle des offres sur les sites marchands (écrit à côté de la vidéo)
let rejectedCount = 0;
for (const d of rawDeals) {
  if (deals.length >= NB) break;
  // Évite doublons exacts pour varier les modèles
  const key = `${d.brand}|${(d.title || "").slice(0, 40)}`;
  if (seenTitles.has(key)) continue;
  // Prix barré peu crédible (> 80 % de remise) : écarté d'office.
  if ((d.discount_percent ?? 0) > 80) {
    console.log(`   ⏭️  ${d.brand} ${d.title.slice(0, 40)} — remise de ${d.discount_percent} % jugée peu crédible`);
    offerAudit.push({ id: d.id, merchant: d.merchant, title: d.title, status: "remise-suspecte" });
    continue;
  }
  // Offre confirmée sur la page du marchand (prix identique, en stock) avant d'entrer dans la vidéo.
  const live = await checkLiveOffer({ productUrl: d.product_url, salePrice: Number(d.sale_price) });
  offerAudit.push({ id: d.id, merchant: d.merchant, title: d.title, feedPrice: d.sale_price, ...live });
  if (live.status !== "ok") {
    rejectedCount++;
    console.log(`   ⏭️  ${d.merchant} — ${d.title.slice(0, 40)} — ${live.status} (${live.detail})`);
    continue;
  }
  console.log(`   ✔︎ ${d.merchant} — ${d.title.slice(0, 40)} — ${live.detail}`);
  // Petit écart toléré (arrondis, variante de taille) : on affiche le prix de la page marchand.
  if (live.livePrice && Math.abs(live.livePrice - Number(d.sale_price)) >= 0.01) {
    d.sale_price = live.livePrice;
    if (d.original_price > d.sale_price) d.discount_percent = Math.round((1 - d.sale_price / d.original_price) * 100);
  }
  const result = await imageToDataUri(d.image_url);
  if (!result || result.rejected) {
    rejectedCount++;
    console.log(`   ⏭️  ${d.brand} — rejeté (${result?.rejected ?? "inconnu"})`);
    continue;
  }
  seenTitles.add(key);
  // Trace des détourages utilisés (joints à l'archive de la vidéo, pour contrôle).
  try {
    const dir = `/mnt/documents/detourages-${STYLE_ID}`;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${String(deals.length + 1).padStart(2, "0")}-${result.methode}.png`), result.buf);
  } catch { /* trace facultative */ }
  manifest.push({
    detourage: result.methode,
    id: d.id, title: d.title, brand: d.brand, merchant: d.merchant, category: d.category,
    salePrice: d.sale_price, originalPrice: d.original_price, discountPercent: d.discount_percent,
    productUrl: d.product_url, affiliateUrl: d.affiliate_url,
  });
  deals.push({
    title: d.title,
    brand: d.brand,
    originalPrice: d.original_price,
    salePrice: d.sale_price,
    discountPercent: d.discount_percent,
    // Pépite (fond noir) : sans le liseré du détourage, recadrée au plus près du produit. Sélections : inchangé.
    imageUrl: PEPITE && result.buf ? sansLisere(result) : result.dataUri,
    category: displayCategory(d),
    currency: d.currency || "EUR",
    merchant: d.merchant,
    productUrl: "goldealsclub.com",
  });
  console.log(`   ✅ ${d.brand} — ${result.dims.width}×${result.dims.height} — ${d.title.slice(0, 45)} → ${d.sale_price}€ (-${d.discount_percent}%)`);
}

if (deals.length < NB) {
  console.error(`❌ Seulement ${deals.length} deals avec images HD (${rejectedCount} images rejetées sur ${rawDeals.length} candidats)`);
  process.exit(1);
}

const dataTs = `export interface Deal {
  title: string;
  brand: string;
  originalPrice: number;
  salePrice: number;
  discountPercent: number;
  imageUrl: string;
  category: string;
  currency: string;
  merchant: string;
  productUrl: string;
}

export const deals: Deal[] = ${JSON.stringify(deals, null, 2)};

export const brandLogos: Record<string, string> = ${JSON.stringify(brandLogos, null, 2)};

export const edition = ${JSON.stringify(THEMES[THEME].label)};

// Intro « accroche » (17/12/2026) : produit, remise et prix visibles dès la 1re image.
// Toujours pour la pépite du jour ; pour les sélections, selon VIDEO_ACCROCHE (workflow).
export const accroche = ${ACCROCHE};

// Nombre d'offres du catalogue du jour (pépite : « Repérée parmi … promos vérifiées »).
export const nbPromos = ${allDeals.length};
`;
fs.writeFileSync(path.join(rootDir, "src/data.ts"), dataTs);
console.log("📝 src/data.ts mis à jour");

console.log("🎬 Rendu...");
const { bundle } = await import("@remotion/bundler");
const { renderMedia, renderStill, selectComposition, openBrowser } = await import("@remotion/renderer");

const bundled = await bundle({
  entryPoint: path.resolve(rootDir, "src/index.ts"),
  webpackOverride: (config) => config,
});
const browser = await openBrowser("chrome", {
  browserExecutable: process.env.PUPPETEER_EXECUTABLE_PATH ?? "/bin/chromium",
  chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] },
  chromeMode: "chrome-for-testing",
});
// Pépite du jour : sa propre composition (noir et or, src/Pepite.tsx), pas l'habillage des sélections.
const composition = await selectComposition({ serveUrl: bundled, id: PEPITE ? "pepite" : `main-${STYLE_ID}`, puppeteerInstance: browser });

const date = new Date().toISOString().slice(0, 10);
const rawVideoPath = `/tmp/goldeals-${THEME}-${STYLE_ID}-raw-${date}.mp4`;
const outputPath = `/mnt/documents/goldeals-tiktok-${THEME}-${STYLE_ID}-${date}.mp4`;

// Légende prête à publier (Facebook automatique, copier-coller pour TikTok/Instagram).
{
  const fmt = (n) => (Number(n) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const lines = deals.map((d, i) => {
    const was = d.originalPrice && d.originalPrice > d.salePrice ? ` au lieu de ${fmt(d.originalPrice)}` : "";
    const pct = d.discountPercent ? ` (-${d.discountPercent} %)` : "";
    const name = d.title.toLowerCase().includes(String(d.brand || "").toLowerCase()) ? d.title : `${d.brand} ${d.title}`;
    const link = manifest[i]?.id ? `\n   👉 https://www.goldealsclub.com/deal/${encodeURIComponent(manifest[i].id)}` : "";
    return `${i + 1}. ${name} — ${fmt(d.salePrice)}${was}${pct}${link}`;
  });
  const tag = (b) => "#" + String(b || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const brandTags = [...new Set(deals.map((d) => tag(d.brand)).filter((t) => t.length > 2))];
  // Accroche (17/12/2026) : les vidéos « produit précis + prix » font ~20 fois plus de vues que
  // « La sélection du jour » ; la 1re ligne (titre YouTube, aperçu TikTok/Instagram/Telegram)
  // nomme donc le premier article de la vidéo et son prix. « sélection <thème> du jour » reste
  // dans la 2e ligne : remotion/scripts/reseaux/collecte.mjs y lit le thème de la vidéo.
  const nomDe = (d) => (d.title.toLowerCase().includes(String(d.brand || "").toLowerCase()) ? d.title : `${d.brand} ${d.title}`);
  const h = deals[0];
  const accroche = h
    ? `🔥 ${nomDe(h)} à ${fmt(h.salePrice)}${h.originalPrice > h.salePrice ? ` au lieu de ${fmt(h.originalPrice)} (-${h.discountPercent} %)` : ""}`
    : `🔥 La sélection ${THEMES[THEME].label.toLowerCase()} du jour Goldeals Club`;
  const lienArticle = manifest[0]?.id ? `https://www.goldealsclub.com/deal/${encodeURIComponent(manifest[0].id)}` : "https://www.goldealsclub.com";
  const caption = PEPITE ? [
    accroche,
    "La pépite du jour Goldeals Club 💎",
    "",
    `👉 ${lienArticle}`,
    "",
    "💬 Tu la prends ? Dis-le en commentaire",
    "📌 Enregistre la vidéo pour retrouver ce prix",
    "",
    "📲 Sur Instagram les liens ne sont pas cliquables : tous les articles de cette vidéo sont sur goldealsclub.com (lien en bio)",
    "📲 Les bons plans en direct sur Telegram : t.me/goldealsclub",
    "",
    [...new Set([...THEMES[THEME].hashtags, "#soldes", ...brandTags])].join(" "),
  ].join("\n") : [
    accroche,
    `Et ${deals.length - 1} autres bons plans dans la sélection ${THEMES[THEME].label.toLowerCase()} du jour Goldeals Club 👇`,
    "",
    ...lines,
    "",
    // Engagement : une question simple (commentaires) et une invitation à enregistrer.
    `💬 Tu prends laquelle : ${deals.map((_, i) => i + 1).join(", ").replace(/, (\d+)$/, " ou $1")} ? Dis-le en commentaire`,
    "📌 Enregistre la vidéo pour retrouver ces prix",
    "",
    "📲 Sur Instagram les liens ne sont pas cliquables : tous les articles de cette vidéo sont sur goldealsclub.com (lien en bio)",
    // Page « Vu en vidéo » : les articles de cette vidéo, au prix du jour (src/pages/VideoPage.tsx).
    `👉 Tous les articles de cette vidéo : https://www.goldealsclub.com/video/${THEME}`,
    "📲 Les bons plans en direct sur Telegram : t.me/goldealsclub",
    "",
    [...new Set([...THEMES[THEME].hashtags, "#soldes", ...brandTags])].join(" "),
  ].join("\n");
  fs.writeFileSync(outputPath.replace(/\.mp4$/, ".txt"), caption);
  console.log("📝 Légende écrite :\n" + caption);
}

const layoutQA = []; // rempli par <LayoutQA /> pendant le rendu
await renderMedia({
  composition,
  serveUrl: bundled,
  codec: "h264",
  outputLocation: rawVideoPath,
  puppeteerInstance: browser,
  muted: true,
  concurrency: 1,
  onBrowserLog: (log) => {
    if (log.text.startsWith("QA_LAYOUT ")) {
      try { layoutQA.push(JSON.parse(log.text.slice(10))); } catch { /* ligne illisible */ }
    }
  },
  onProgress: ({ progress }) => {
    const pct = Math.round(progress * 100);
    if (pct % 10 === 0) process.stdout.write(`\r🎞️  ${pct}%`);
  },
});
// Couverture (miniature) : même gabarit pour toutes les vidéos, aux couleurs du site.
try {
  const coverProps = { themeLabel: THEMES[THEME].label, heroIndex: 0 };
  // Pépite : la couverture est une image de la vidéo elle-même (noir et or), pour la distinguer sur le profil.
  const coverComp = PEPITE ? composition : await selectComposition({ serveUrl: bundled, id: "cover", inputProps: coverProps, puppeteerInstance: browser });
  const coverPath = outputPath.replace(/\.mp4$/, ".cover.jpg");
  await renderStill({ composition: coverComp, serveUrl: bundled, output: coverPath, inputProps: PEPITE ? {} : coverProps, ...(PEPITE ? { frame: 110 } : {}),
    imageFormat: "jpeg", jpegQuality: 92, puppeteerInstance: browser });
  console.log(`\n🖼️  Couverture : ${coverPath}`);
} catch (e) {
  console.log(`\n::warning title=Couverture::Couverture non générée (${e.message}) : la plateforme choisira l'image`);
}
// Story « Nouveau réel » (publiée sur Facebook et Instagram juste après le réel).
try {
  const storyProps = { themeLabel: THEMES[THEME].label, heroIndex: 0 };
  const storyComp = await selectComposition({ serveUrl: bundled, id: "story-annonce", inputProps: storyProps, puppeteerInstance: browser });
  const storyPath = outputPath.replace(/\.mp4$/, ".story.jpg");
  await renderStill({ composition: storyComp, serveUrl: bundled, output: storyPath, inputProps: storyProps,
    imageFormat: "jpeg", jpegQuality: 90, puppeteerInstance: browser });
  console.log(`🖼️  Story « Nouveau réel » : ${storyPath}`);
} catch (e) {
  console.log(`::warning title=Story::Image de story non générée (${e.message}) : pas de story « Nouveau réel » pour cette vidéo`);
}
// Carrousel photo (17/12/2026) : une image par article, 4:5 pour Instagram et carrée pour les
// cartes Facebook (chaque carte a son lien). Activé seulement avec VIDEO_CARROUSEL=1.
if (process.env.VIDEO_CARROUSEL === "1" && !PEPITE) {
  try {
    // Chiffres réels du catalogue du jour pour la dernière image (« le principe »).
    const stats = {
      offres: allDeals.length,
      boutiques: new Set(allDeals.map((d) => d.merchant).filter(Boolean)).size,
      marques: new Set(allDeals.map((d) => brandKey(d.brand)).filter(Boolean)).size,
    };
    for (const [id, suffixe] of [["carrousel", "carrousel"], ["carrousel-carre", "carrousel-carre"]]) {
      // Les articles + une dernière image sur le principe du site (n° 6), dans les deux formats.
      // Facebook n'affiche que 5 cartes : publish-carrousel.mjs y met les articles 1 à 4 + le principe.
      const nb = deals.length + 1;
      for (let i = 0; i < nb; i++) {
        const inputProps = { index: i, lien: `goldealsclub.com/video/${THEME}`, carre: id === "carrousel-carre", stats };
        const comp = await selectComposition({ serveUrl: bundled, id, inputProps, puppeteerInstance: browser });
        await renderStill({ composition: comp, serveUrl: bundled, output: outputPath.replace(/\.mp4$/, `.${suffixe}-${i + 1}.jpg`),
          inputProps, imageFormat: "jpeg", jpegQuality: 92, puppeteerInstance: browser });
      }
    }
    console.log(`🖼️  Carrousel : ${deals.length + 1} images 4:5 et ${deals.length + 1} cartes carrées (dont « le principe »)`);
  } catch (e) {
    console.log(`::warning title=Carrousel::Images du carrousel non générées (${e.message}) : pas de carrousel pour cette vidéo`);
  }
}
await browser.close({ silent: false });
console.log("\n✅ Vidéo rendue");

// Musique + bruitages calés sur le découpage réel de ce style.
try {
  if (PEPITE) mixPepite({ rawVideo: rawVideoPath, output: outputPath, audioDir: path.join(rootDir, "public/audio") });
  else mixAudio({ rawVideo: rawVideoPath, output: outputPath, style: STYLE_ID, audioDir: path.join(rootDir, "public/audio"),
    intro: ACCROCHE ? INTRO_ACCROCHE : undefined, n: deals.length });
  console.log("✅ Musique et bruitages ajoutés");
} catch (e) {
  // Sans musique, la vérification bloque la publication (vidéo muette refusée).
  console.error(`⚠️ Mixage audio échoué (${e.message}) : vidéo sans son`);
  fs.copyFileSync(rawVideoPath, outputPath);
}
try { fs.unlinkSync(rawVideoPath); } catch {}

const stats = fs.statSync(outputPath);
console.log(`\n🎉 ${outputPath} (${(stats.size / 1024 / 1024).toFixed(1)} MB)`);
deals.forEach((d, i) => console.log(`   #${i + 1} ${d.brand} — ${d.title.slice(0, 50)} → ${d.salePrice}€ (-${d.discountPercent}%)`));

// Fichiers lus par verify-video.mjs avant toute publication.
fs.writeFileSync(outputPath.replace(/\.mp4$/, ".deals.json"), JSON.stringify(manifest, null, 2));
fs.writeFileSync(outputPath.replace(/\.mp4$/, ".offers-audit.json"), JSON.stringify(offerAudit, null, 2));
// Historique des produits montrés (évite de les remontrer les jours suivants).
// Un fichier par thème (.history/<thème>.json) : c'est ce fichier que le workflow met en cache.
saveHistory(HISTORY_DIR, THEME, today, manifest);
fs.writeFileSync(outputPath.replace(/\.mp4$/, ".layout.json"), JSON.stringify(layoutQA, null, 2));
console.log(`🧪 Contrôle de mise en page : ${layoutQA.length} instants mesurés`);
