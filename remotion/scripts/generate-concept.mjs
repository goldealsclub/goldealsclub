#!/usr/bin/env node
/**
 * Vidéo « concept » des soldes (composition concept-soldes, src/ConceptSoldes.tsx).
 *
 *   node scripts/generate-concept.mjs [--mode=avant|pendant] [--out=/mnt/documents/concept]
 *
 * Une offre par boutique partenaire, choisie dans le catalogue du jour (public/deals.json) :
 * grande marque, vraie remise (25 à 75 %), prix confirmé sur la page de la boutique au moment
 * du rendu (même contrôle que les vidéos quotidiennes), photo détourée par l'IA.
 * Logos : logos officiels des boutiques déjà utilisés par le site (src/assets/partner-*).
 *
 * Sorties : concept-soldes.mp4 (avec musique), planche.jpg (une image par scène, pour la
 * validation par Goldy avant toute publication) et offres.json (liens et prix montrés).
 * Rien n'est publié par ce script.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync } from "child_process";
import { imageSize } from "image-size";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { loadDeals } from "./lib/load-deals.mjs";
import { checkLiveOffer } from "./lib/live-offer.mjs";
import { fetchStudioImage } from "./lib/studio-image.mjs";
import { clearBorder, trimToContent } from "./lib/studio-cutout.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const repo = path.resolve(root, "..");
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || "").split("=")[1] || d;
const MODE = arg("mode", "avant") === "pendant" ? "pendant" : "avant";
const OUT = arg("out", "/mnt/documents/concept");
const NB = 5;
fs.mkdirSync(OUT, { recursive: true });

// Garder en phase avec CONCEPT dans src/ConceptSoldes.tsx (images à 30 i/s).
const CONCEPT = { hook: 78, concept: 96, deal: 84, trust: 84, outro: 102 };
const FPS = 30;

// Boutiques mises en avant, dans l'ordre de préférence (logo officiel lisible sur fond clair).
const BOUTIQUES = [
  ["JD Sports FR", "JD Sports", "partner-jdsports.png"],
  ["Snipes EU", "Snipes", "partner-snipes.svg"],
  ["Atmosfera Sport FR", "Atmosfera Sport", "partner-atmosferasport.png"],
  ["Blue Tomato FR", "Blue Tomato", "partner-bluetomato.svg", 1.3], // logo vectoriel officiel (blue-tomato.com)
  ["DressInn FR", "DressInn", "partner-dressinn.svg"],
  ["Direct Running FR", "Direct Running", "partner-directrunning.svg"],
  ["Superdry FR", "Superdry", "partner-superdry.svg"],
  ["Sneakin FR", "Sneakin", "partner-sneakin.svg"],
  ["Basket Center FR", "Basket Center", "partner-basketcenter.svg"],
  ["PlanetFoot", "Planet Foot", "partner-planetfoot.png"],
  ["Geographical Norway FR", "Geographical Norway", "partner-geographicalnorway.png"],
  ["Puma FR", "PUMA", "partner-puma.svg"],
  ["Wilson FR", "Wilson", "partner-wilson.svg"],
];
// Mur des partenaires (scène 2).
const MUR = ["JD Sports FR", "Snipes EU", "DressInn FR", "Blue Tomato FR", "Atmosfera Sport FR", "Superdry FR", "Puma FR", "Wilson FR", "Geographical Norway FR"];

// Grandes marques reconnues en un coup d'œil (ordre = priorité).
const MARQUES = ["adidas", "nike", "jordan", "new balance", "asics", "the north face", "carhartt wip", "puma", "salomon",
  "converse", "vans", "patagonia", "columbia", "timberland", "reebok", "napapijri", "helly hansen", "hoka", "on", "superdry",
  "geographical norway", "wilson", "dickies", "levi's"];
const HORS = /enfant|kids|b[ée]b[ée]s?|babies|baby|infant|junior|fille|gar[çc]on|toddler|\b(TD|PS|GS)\b|crampons?|\bFG\b|\bSG\b|\bAG\b|futsal|football|rugby|chaussettes?|maillot de bain/i;
// Répartition voulue : 3 paires de baskets, une veste, un sweat.
const VOULUES = ["sneakers", "sneakers", "vestes", "sneakers", "hoodies"];

const nom = (m) => (BOUTIQUES.find((b) => b[0] === m) || [m, m.replace(/\s+(FR|EU)$/, "")])[1];
const assets = path.join(repo, "src/assets");
const publicDir = path.join(root, "public/concept");
fs.rmSync(publicDir, { recursive: true, force: true });
fs.mkdirSync(publicDir, { recursive: true });

/** Copie un logo dans public/concept et dit s'il est presque carré. */
function logo(fichier, echelle) {
  const src = path.join(assets, fichier);
  fs.copyFileSync(src, path.join(publicDir, fichier));
  let carre = false;
  try { const d = imageSize(fs.readFileSync(src)); carre = d.width && d.height ? d.width / d.height < 1.6 : false; } catch {}
  return { src: `concept/${fichier}`, carre, ...(echelle ? { echelle } : {}) };
}

/** Titre lisible : la marque devant si le titre ne la cite pas (« 1906 » → « New Balance 1906 »), sans « Chaussures ». */
function titreVideo(d) {
  let t = String(d.title || "").replace(/\s+/g, " ").trim();
  const marque = String(d.brand || "").toLowerCase();
  if (marque && t.toLowerCase().startsWith(`chaussures ${marque}`)) t = t.slice("chaussures ".length);
  if (marque && !t.toLowerCase().includes(marque)) t = `${d.brand} ${t}`;
  return t;
}

// ── 1. Catalogue du jour et candidats ─────────────────────────────
const tous = await loadDeals({ localPath: path.join(repo, "public/deals.json") });
const rangMarque = (b) => { const i = MARQUES.indexOf(String(b || "").toLowerCase()); return i < 0 ? 99 : i; };
const candidats = tous.filter((d) =>
  BOUTIQUES.some((b) => b[0] === d.merchant) && rangMarque(d.brand) < 99 && d.image_url && d.product_url &&
  Number(d.sale_price) >= 20 && d.original_price > d.sale_price &&
  d.discount_percent >= 25 && d.discount_percent <= 75 &&
  ["sneakers", "vestes", "hoodies"].includes(d.category) && !HORS.test(d.title || ""));
console.log(`🛍️  ${candidats.length} offres candidates dans ${new Set(candidats.map((d) => d.merchant)).size} boutiques`);

// Modèles que tout le monde reconnaît : mis en avant avant les autres.
const ICONES = /samba|gazelle|campus|spezial|superstar|stan smith|forum|handball|\b(530|9060|2002r|1906r?|550|327|990|574)\b|air force|\baf ?1\b|dunk|air max|jordan 1|\bretro\b|gel-?(nyc|kayano|1130|lyte)|speedcat|palermo|suede|chuck|old skool|xt-6|nuptse|denali|retro x|better sweater/i;
const score = (d) => d.discount_percent - rangMarque(d.brand) * 2 + (ICONES.test(d.title || "") ? 45 : 0) + (d.popularity || 0) * 0.1;

// ── 2. Une offre par boutique : prix confirmé sur la page, photo détourée ──
const retenues = [];
const audit = [];
const restantes = [...VOULUES];
const modeles = new Set();
const marques = new Set(); // une marque différente par offre, pour varier
for (const [merchant, , fichierLogo, echelle] of BOUTIQUES) {
  if (retenues.length >= NB) break;
  const parBoutique = candidats.filter((d) => d.merchant === merchant).sort((a, b) => score(b) - score(a));
  const libre = (d) => !marques.has(String(d.brand).toLowerCase());
  const voulues = parBoutique.filter((d) => restantes.includes(d.category) && libre(d));
  const ordre = [...voulues, ...parBoutique.filter((d) => libre(d) && !voulues.includes(d)), ...parBoutique.filter((d) => !libre(d))];
  for (const d of ordre.slice(0, 12)) {
    const cle = `${String(d.brand).toLowerCase()}|${String(d.title).toLowerCase().replace(/\s+/g, " ").slice(0, 28)}`;
    if (modeles.has(cle)) continue;
    const live = await checkLiveOffer({ productUrl: d.product_url, salePrice: Number(d.sale_price) });
    audit.push({ merchant, title: d.title, prixFlux: d.sale_price, ...live });
    if (live.status !== "ok") { console.log(`   ⏭️  ${nom(merchant)} — ${d.title.slice(0, 45)} — ${live.status} (${live.detail})`); continue; }
    if (live.livePrice && Math.abs(live.livePrice - Number(d.sale_price)) >= 0.01) {
      d.sale_price = live.livePrice;
      d.discount_percent = Math.round((1 - d.sale_price / d.original_price) * 100);
      if (d.discount_percent < 20) continue;
    }
    let photo;
    try {
      const { buf } = await fetchStudioImage(d.image_url);
      let propre = buf;
      try { propre = trimToContent(clearBorder(buf)); } catch {}
      photo = `concept/offre-${retenues.length + 1}.png`;
      fs.writeFileSync(path.join(root, "public", photo), propre);
    } catch (e) {
      console.log(`   ⏭️  ${nom(merchant)} — ${d.title.slice(0, 45)} — photo refusée (${e.message})`);
      continue;
    }
    const l = logo(fichierLogo, echelle);
    retenues.push({ title: titreVideo(d), brand: d.brand, merchant: nom(merchant), merchantLogo: l.src, logoCarre: l.carre, logoEchelle: l.echelle, imageUrl: photo,
      salePrice: Number(d.sale_price), originalPrice: Number(d.original_price), discountPercent: Number(d.discount_percent),
      lien: d.product_url, id: d.id, categorie: d.category });
    modeles.add(cle);
    marques.add(String(d.brand).toLowerCase());
    const i = restantes.indexOf(d.category);
    if (i >= 0) restantes.splice(i, 1);
    console.log(`   ✔︎ ${nom(merchant)} — ${d.brand} — ${d.title.slice(0, 50)} — ${d.sale_price} € au lieu de ${d.original_price} € (${live.detail})`);
    break;
  }
}
if (retenues.length < NB) {
  fs.writeFileSync(path.join(OUT, "offres.json"), JSON.stringify({ retenues, audit }, null, 2));
  throw new Error(`seulement ${retenues.length} offre(s) confirmée(s) sur ${NB} : vidéo non fabriquée (voir offres.json)`);
}

const props = {
  mode: MODE,
  deals: retenues,
  logos: MUR.map((m) => { const b = BOUTIQUES.find((x) => x[0] === m); return b ? logo(b[2], b[3]) : null; }).filter(Boolean),
  nbBoutiques: new Set(tous.map((d) => d.merchant)).size,
  nbOffres: tous.length,
};
fs.writeFileSync(path.join(OUT, "offres.json"), JSON.stringify({ mode: MODE, fabriquee: new Date().toISOString(), retenues, audit }, null, 2));

// ── 3. Rendu : planche de validation puis vidéo ───────────────────
console.log("🎬 Préparation du rendu…");
const bundled = await bundle({ entryPoint: path.join(root, "src/index.ts"), webpackOverride: (c) => c });
const browser = await openBrowser("chrome", {
  browserExecutable: process.env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/google-chrome",
  chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] },
});
const composition = await selectComposition({ serveUrl: bundled, id: "concept-soldes", puppeteerInstance: browser, inputProps: props });

const debutOffres = CONCEPT.hook + CONCEPT.concept;
const reperes = [60, CONCEPT.hook + 80, ...retenues.map((_, i) => debutOffres + i * CONCEPT.deal + 60),
  debutOffres + NB * CONCEPT.deal + 70, composition.durationInFrames - 20];
const planche = path.join(OUT, "planche");
fs.mkdirSync(planche, { recursive: true });
for (const [i, f] of reperes.entries()) {
  await renderStill({ composition, serveUrl: bundled, output: path.join(planche, `${String(i).padStart(2, "0")}.png`), frame: f,
    puppeteerInstance: browser, inputProps: props, imageFormat: "png" });
}
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(planche, "%02d.png"),
  "-vf", `scale=432:768,tile=${reperes.length}x1:padding=8:color=white`, "-q:v", "3", path.join(OUT, "planche.jpg")]);
console.log("🖼️  planche.jpg");

const muette = path.join(OUT, "concept-muette.mp4");
await renderMedia({ composition, serveUrl: bundled, codec: "h264", crf: 18, outputLocation: muette, puppeteerInstance: browser,
  inputProps: props, muted: true, concurrency: 2,
  onProgress: ({ progress }) => { if (Math.round(progress * 100) % 20 === 0) process.stdout.write(`\r${Math.round(progress * 100)} %`); } });
await browser.close({ silent: true });
console.log("\n🎞️  vidéo rendue");

// ── 4. Son : la musique des vidéos du jour (passage rythmé), un souffle à chaque scène ──
const audio = path.join(root, "public/audio");
const duree = composition.durationInFrames / FPS;
const coupes = [CONCEPT.hook, debutOffres, ...retenues.map((_, i) => debutOffres + (i + 1) * CONCEPT.deal),
  debutOffres + NB * CONCEPT.deal + CONCEPT.trust].map((f) => f / FPS);
const ms = (t) => Math.max(0, Math.round(t * 1000 - 120));
const DEBUT_MUSIQUE = 9.3; // même passage que les vidéos du jour (scripts/lib/audio-mix.mjs)
const entrees = ["-i", muette, "-i", path.join(audio, "lofi-bg.mp3"), ...coupes.flatMap(() => ["-i", path.join(audio, "whoosh.mp3")])];
const filtre = [
  `[1:a]atrim=${DEBUT_MUSIQUE}:${(DEBUT_MUSIQUE + duree).toFixed(2)},asetpts=PTS-STARTPTS,volume=0.6,afade=t=in:st=0:d=0.4,afade=t=out:st=${(duree - 2.2).toFixed(2)}:d=2.2[m]`,
  ...coupes.map((t, i) => `[${i + 2}:a]atrim=0:1.0,asetpts=PTS-STARTPTS,lowpass=f=3000,volume=0.3,adelay=${ms(t)}|${ms(t)}[w${i}]`),
  `[m]${coupes.map((_, i) => `[w${i}]`).join("")}amix=inputs=${1 + coupes.length}:duration=first:normalize=0,volume=1.6,loudnorm=I=-14:TP=-1:LRA=11[a]`,
].join(";");
const finale = path.join(OUT, `concept-soldes-${MODE}.mp4`);
execFileSync("ffmpeg", ["-v", "error", "-y", ...entrees, "-filter_complex", filtre, "-map", "0:v", "-map", "[a]",
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", duree.toFixed(2), "-movflags", "+faststart", finale]);
fs.rmSync(muette);
console.log(`✅ ${finale} (${duree.toFixed(1)} s)`);
