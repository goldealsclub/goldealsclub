#!/usr/bin/env node
/**
 * Vidéo de présentation de Goldeals Club (9:16, 1080×1920, 30 i/s, ~25 s).
 *
 *   node scripts/promo/build.mjs --stills=1.6,7,11,18.6,23 --out=out   # images de contrôle
 *   node scripts/promo/build.mjs --video --out=out                      # vidéo finale
 *
 * Options : --theme=noel (pub « Idées cadeaux de Noël », promo-noel.html, ~19 s, sans le site filmé),
 * --site (capture le vrai site en version mobile), --offline (images factices,
 * pour tester la mise en page sans réseau), --chrome=<chemin> (navigateur à utiliser),
 * --deals=<url ou fichier> (catalogue ; par défaut celui du site).
 *
 * Une vidéo par scène (même taille, cadence et réglages), assemblées sans réencodage,
 * puis musique et bruitages ajoutés sans toucher à l'image.
 */
import fs from "fs";
import path from "path";
import { spawn, execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { expandDeals } from "../../src/lib/catalogue-compact.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const arg = (k, d = null) => {
  const a = process.argv.find((x) => x === `--${k}` || x.startsWith(`--${k}=`));
  if (!a) return d;
  return a.includes("=") ? a.slice(a.indexOf("=") + 1) : true;
};
const OUT = path.resolve(arg("out", "promo-out"));
const OFFLINE = !!arg("offline");
const CHROME = arg("chrome");
const FPS = 30;
// Thème : « presentation » (vidéo de présentation, stories du jour) ou « noel » (pub des fêtes).
const NOEL = arg("theme", "presentation") === "noel";
const CARDS = NOEL ? "n2" : "s3"; // scène des cartes d'offres
fs.mkdirSync(OUT, { recursive: true });

// ---------- Catalogue et choix des offres ----------
async function loadDeals() {
  // Par défaut, le catalogue complet du dépôt (le workflow part de main, qui a celui du
  // jour) : le /deals.json du site est compact (images finales, liens déduits) et chaque
  // téléchargement compte dans le quota de transfert Vercel.
  const local = path.join(root, "public/deals.json");
  const src = arg("deals", fs.existsSync(local) ? local : "https://www.goldealsclub.com/deals.json");
  if (/^https?:/.test(src) && !OFFLINE) {
    const r = await fetch(src, { cache: "no-store" });
    if (!r.ok) throw new Error(`catalogue ${src} → HTTP ${r.status}`);
    return expandDeals(await r.json());
  }
  const file = /^https?:/.test(src) ? path.join(root, "public/deals.json") : src;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const TOP = ["nike", "jordan", "adidas", "new balance", "asics", "puma", "the north face", "carhartt", "karl kani", "lacoste", "new era", "vans", "converse"];
const brandRank = (b) => { const i = TOP.indexOf((b || "").toLowerCase()); return i < 0 ? 99 : i; };
const cleanTitle = (d) => {
  // « ASICS GEL-NYC - Marron, Marron » (titres JD Sports) → « ASICS GEL-NYC - Marron ».
  let t = (d.title || "").replace(/\s+/g, " ").trim().replace(/ - ([^,]+), \1$/i, " - $1");
  if (t.length < 12 && !t.toLowerCase().includes((d.brand || "").toLowerCase())) t = `${d.brand} ${t}`;
  return t.length > 70 ? t.slice(0, 67).trim() + "…" : t;
};

// Pour chaque emplacement (sneakers, vêtements, accessoires, enfant), une liste de candidats :
// si l'image d'une offre ne se télécharge pas, on prend la suivante.
function pickSlots(all) {
  const ok = all.filter((d) => d.image_url && d.sale_price > 0 && d.original_price > d.sale_price && brandRank(d.brand) < 99);
  const score = (d) => (d.discount_percent || 0) - brandRank(d.brand) * 3 + (/productserve/.test(d.image_url) ? 5 : 0);
  const best = (f) => ok.filter(f).sort((a, b) => score(b) - score(a)).slice(0, NOEL ? 40 : 12);
  const toCard = (d, band) => ({
    brand: d.brand, title: cleanTitle(d), price: d.sale_price, was: d.original_price, band,
    pct: Math.round(d.discount_percent || (100 * (1 - d.sale_price / d.original_price))), image_url: d.image_url, merchant: d.merchant,
  });
  if (NOEL) {
    // Une idée cadeau par budget, adulte : un accessoire de marque sous 30 €, puis deux paires de
    // sneakers très demandées (Goldy, 11/12 : New Balance et Asics en tête) sous 70 € et sous 100 €.
    const SPORT = /soccer|jersey|chaussures de foot|\bfg\b|\bsg\b|\bag\b|futsal|indoor|hyperace|volley|running|trail|spikes|pointes|nigeria|bayern|munich|psg|paris saint|madrid|juventus|arsenal|chelsea|liverpool|manchester|milan|marseille|barcelon|baseball|crampon|viss[ée]|moul[ée]|football|rugby|handball|volley|padel|tennis|golf|natation|gardien|prot[èe]ge|chaussette|maillot|compression/i;
    const ENFANT = /enfant|junior|kids?\b|gar[çc]on|fille|b[ée]b[ée]|\b(gs|ps|td)\b/i;
    const adulte = (d) => d.gender !== "enfant" && d.discount_percent >= 30 && !SPORT.test(d.title || "") && !ENFANT.test(d.title || "");
    // Modèles les plus recherchés : New Balance et Asics d'abord, puis les autres modèles lifestyle tendance.
    const STAR = (d) => /^(new balance|asics)$/i.test(d.brand || "")
      && /\b(1906r?|9060|530|2002r|550|740|1000)\b|gel-?(nyc|1130|kayano 14)|gt-?2160/i.test(d.title || "");
    const TENDANCE = /dunk|air max|air force|jordan|samba|gazelle|campus|spezial|handball|superstar|stan smith|forum|\b(550|530|9060|2002r|1906r?|327|574|480|740)\b|gel-?(nyc|1130|kayano 14)|gt-?2160|club c|classic leather|old skool|chuck|suede|speedcat|palermo|cortez|p-?6000|killshot|blazer|court/i;
    // Accessoires : Jordan, Nike, The North Face, Carhartt d'abord, puis adidas et New Era.
    const ACCESSOIRE_TENDANCE = /^(jordan|nike|the north face|carhartt( wip)?|adidas|new era)$/i;
    const ACCESSOIRE_VEDETTE = /^(jordan|nike|the north face|carhartt( wip)?)$/i;
    const rang = (d) => (d.category === "accessoires" ? (ACCESSOIRE_VEDETTE.test(d.brand || "") ? 0 : 1)
      : STAR(d) ? 0 : TENDANCE.test(d.title || "") ? 1 : 2);
    return [
      // Sous 30 € : un accessoire d'une marque très demandée (Goldy, 11/12 : pas de Karl Kani), photographié
      // seul, sans mannequin ; pas de New Balance ni d'Asics, gardées pour les deux paires de sneakers.
      ["Moins de 30 €", (d) => d.sale_price < 30 && d.category === "accessoires" && ACCESSOIRE_TENDANCE.test(d.brand || "")
        && /bonnet|beanie|casquette|\bcap\b|\bbob\b|bucket|sac à dos|sacoche|banane|tote|écharpe|tour de cou|portefeuille|gants?\b(?! de)/i.test(d.title || "")],
      ["Moins de 70 €", (d) => d.sale_price >= 40 && d.sale_price < 70 && d.category === "sneakers"],
      ["Moins de 100 €", (d) => d.sale_price >= 70 && d.sale_price < 100 && d.category === "sneakers"],
    ].map(([band, f]) => {
      // Le rang (vedette, tendance, reste) passe avant le score, AVANT de garder les 40 premières.
      const liste = ok.filter((d) => adulte(d) && f(d)).sort((a, b) => rang(a) - rang(b) || score(b) - score(a)).slice(0, 40);
      return liste.map((d) => ({ ...toCard(d, band), rang: rang(d) }));
    });
  }
  return [
    best((d) => d.category === "sneakers" && d.gender !== "enfant" && d.discount_percent >= 40 && d.sale_price <= 130),
    best((d) => ["vestes", "hoodies"].includes(d.category) && d.gender !== "enfant" && d.discount_percent >= 35),
    best((d) => d.category === "accessoires" && d.discount_percent >= 30),
    best((d) => d.gender === "enfant" && d.category === "sneakers" && d.discount_percent >= 30),
  ].map((list) => list.map(toCard));
}

// ---------- Images ----------
const dataUrl = (buf, mime) => `data:${mime};base64,${buf.toString("base64")}`;
function placeholder(label, w = 800, h = 800) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#eee"/><text x="50%" y="50%" font-size="48" text-anchor="middle" fill="#999" font-family="sans-serif">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
async function fetchImage(url) {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 GoldealsClubPromo" } });
  if (!r.ok) throw new Error(`image → HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!arg("cutout")) return dataUrl(buf, r.headers.get("content-type") || "image/jpeg");
  // Détourage IA (même outil que les vidéos du jour) : plus de fond gris ou beige autour du produit.
  let png;
  try {
    png = execFileSync("python3", [path.join(root, "remotion/scripts/lib/ai_cutout.py")], { input: buf, maxBuffer: 64 << 20, stdio: ["pipe", "pipe", "pipe"] });
  } catch (e) { throw new Error(`détourage impossible (${String(e.stderr || e.message).trim().slice(0, 80)})`); }
  // Contrôle : le produit doit occuper une part raisonnable de l'image détourée.
  const cover = Number(execFileSync("python3", ["-c",
    "import sys,io;from PIL import Image;im=Image.open(io.BytesIO(sys.stdin.buffer.read())).getchannel('A');h=im.histogram();print(sum(h[32:])/(im.width*im.height))"],
    { input: png }).toString().trim());
  if (!(cover > 0.18 && cover < 0.95)) throw new Error(`détourage douteux (produit = ${(cover * 100).toFixed(0)} % de l'image)`);
  return dataUrl(png, "image/png");
}

// Filme le vrai site en version mobile : une capture d'écran par image pendant un défilement
// régulier (les animations d'apparition du site se jouent comme pour un vrai visiteur).
async function captureSite(browser, frames = 150) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  // Ni fenêtre « Personnalisez votre feed », ni « Installer l'app », ni bandeau cookies (refusés : aucune mesure d'audience
  // pendant le tournage) : ils masqueraient le site.
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("goldeals_onboarding_done", "true");
      sessionStorage.setItem("pwa-banner-dismissed", "1"); // pas d'invitation « Installer l'app »
      localStorage.setItem("goldealsclub.cookie-consent.v1", JSON.stringify({ analytics: "rejected", decidedAt: new Date().toISOString() }));
    } catch {}
  });
  // Version figée : pas de bandeau « Mise à jour disponible » si le site est redéployé pendant le tournage.
  await ctx.route("**/build-meta.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"version":"tournage"}' }));
  // Les images produits passent par le proxy wsrv.nl, dont les réponses sont inutilisables depuis
  // les machines GitHub (les cartes disparaissent alors du site filmé, ce que ne voit pas un vrai
  // visiteur) : pendant le tournage, on sert directement l'image d'origine du marchand.
  let proxied = 0, rescued = 0;
  await ctx.route(/wsrv\.nl/, async (route) => {
    proxied++;
    try {
      const raw = new URL(route.request().url()).searchParams.get("url") || "";
      const orig = /^https?:/.test(raw) ? raw : raw.startsWith("ssl:") ? "https://" + raw.slice(4) : "https://" + raw;
      const r = await route.fetch({ url: orig, headers: { "User-Agent": "Mozilla/5.0" } });
      if (r.ok()) { rescued++; return route.fulfill({ response: r }); }
    } catch {}
    try { return route.fulfill({ response: await route.fetch() }); } catch { return route.abort(); }
  });
  const page = await ctx.newPage();
  await page.goto("https://www.goldealsclub.com/", { waitUntil: "networkidle", timeout: 90000 });
  await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  await page.waitForTimeout(2500);
  // Premier passage pour charger les images paresseuses, puis retour en haut.
  for (let y = 0; y < 3000; y += 300) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(250); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(2000);
  const max = Math.min(2400, await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight));
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const shots = [];
  for (let i = 0; i < frames; i++) {
    await page.evaluate((v) => window.scrollTo(0, v), Math.round(ease(i / (frames - 1)) * max));
    await page.waitForTimeout(70);
    const buf = await page.screenshot({ type: "jpeg", quality: 85 });
    if (i === 0 || i === Math.floor(frames / 2) || i === frames - 1) fs.writeFileSync(path.join(OUT, `site-${String(i).padStart(3, "0")}.jpg`), buf);
    shots.push(dataUrl(buf, "image/jpeg"));
  }
  console.log(`Site filmé : ${shots.length} images · images produits ${proxied}, servies depuis le marchand ${rescued}`);
  await ctx.close();
  return shots;
}

// ---------- Polices ----------
function fontsCss() {
  const nm = (p) => path.join(here, "node_modules", p);
  const faces = [
    ["Syne", 700, "@fontsource/syne/files/syne-latin-700-normal.woff2"],
    ["Syne", 800, "@fontsource/syne/files/syne-latin-800-normal.woff2"],
    ["Sora", 400, "@fontsource/sora/files/sora-latin-400-normal.woff2"],
    ["Sora", 600, "@fontsource/sora/files/sora-latin-600-normal.woff2"],
  ];
  return faces.map(([f, w, p]) => {
    const b = fs.readFileSync(nm(p));
    return `@font-face{font-family:"${f}";font-weight:${w};font-style:normal;font-display:block;src:url(data:font/woff2;base64,${b.toString("base64")}) format("woff2");}`;
  }).join("\n");
}

// ---------- Voix off ----------
// Une phrase par scène. Gemini (voix naturelle) lit l'orthographe normale ; la voix de secours
// Piper a besoin d'une écriture « à la française » des mots anglais.
const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf", "vingt"];
const PCT = { 30: "trente", 35: "trente-cinq", 40: "quarante", 45: "quarante-cinq", 50: "cinquante", 55: "cinquante-cinq", 60: "soixante", 65: "soixante-cinq", 70: "soixante-dix", 75: "soixante-quinze", 80: "quatre-vingts", 85: "quatre-vingt-cinq", 90: "quatre-vingt-dix" };
const KNOWN_SHOPS = ["Snipes", "Kappa", "Sneakin", "Sport Outlet", "Sport Is Good", "PlanetFoot", "JD Sports", "Foot Store", "Training Fit", "Direct Running", "Atmosfera Sport", "Basket Center", "Sneakids", "Puma", "Superdry", "Blue Tomato"];

function voiceLines({ offers, maxPct, shops, piper, cartes = [] }) {
  const k = Math.floor(offers / 1000);
  const p = Math.min(90, Math.floor(maxPct / 5) * 5);
  const list = shops.length >= 2 ? `${shops.slice(0, -1).join(", ")} ou ${shops[shops.length - 1]}` : "";
  if (NOEL) {
    // « 30, 70 ou 100 euros » et « les New Balance et les Asics », d'après les cartes retenues.
    const montants = cartes.map((c) => Number((String(c.band).match(/\d+/) || [])[0])).filter(Boolean);
    const budgets = montants.length >= 2 ? `${montants.slice(0, -1).join(", ")} ou ${montants.at(-1)} euros` : "30, 70 ou 100 euros";
    const nomMarque = (b) => (/^asics$/i.test(b) ? "Asics" : b);
    const marques = [...new Set(cartes.filter((c) => c.rang === 0 && !/^moins de 30/i.test(c.band)).map((c) => nomMarque(c.brand)))];
    const vedettes = marques.length ? marques.map((m) => `les ${m}`).join(" et ") : "";
    // Goldy (11/12) : préciser qu'il n'y a pas que ces enseignes.
    const et = shops.length >= 2 ? `${shops.join(", ")} et bien d'autres` : "grandes enseignes";
    if (piper) return [
      { id: "n1", text: "Tu cherches un cadeau de Noël ? Des sniqueurz et du stritwèr, à prix cassés !" },
      { id: "n2", text: `Des idées cadeaux à moins de ${budgets}${vedettes ? `, comme ${vedettes}` : ""}${p >= 30 ? `, jusqu'à moins ${PCT[p]} pour cent` : ""} !` },
      { id: "n3", text: `Les promos de ${et.replace(/Sneakin/g, "Sniquine")}, vérifiées chaque matin.` },
      { id: "n4", text: "Rendez-vous sur Golde Dilz Kleub point com, et commande tôt pour recevoir tes cadeaux à temps !" },
    ];
    return [
      { id: "n1", text: "Tu cherches un cadeau de Noël ? Des sneakers et du streetwear, à prix cassés !" },
      { id: "n2", text: `Des idées cadeaux à moins de ${budgets}${vedettes ? `, comme ${vedettes}` : ""}${p >= 30 ? `, jusqu'à moins ${p} %` : ""} !` },
      { id: "n3", text: `Les promos de ${et}, vérifiées chaque matin.` },
      { id: "n4", text: "Rendez-vous sur Gold Deals Club point com, et commande tôt pour recevoir tes cadeaux à temps !" },
    ];
  }
  if (piper) {
    const offersTxt = k >= 1 && k <= 20 ? `Plus de ${k === 1 ? "mille" : UNITS[k] + " mille"} offres` : "Des milliers d'offres";
    return [
      { id: "s1", text: "Tu cherches les meilleures promos stritwèr et sniqueurz ?" },
      { id: "s2", text: `Golde Dilz Kleub regroupe sur un seul site les promos de boutiques en ligne fiables${list ? ", comme " + list : ""}.` },
      { id: "s3", text: `Chaque jour, les meilleures réductions : sniqueurz, vêtements, accessoires et même pour les enfants. ${p >= 30 ? `Jusqu'à moins ${PCT[p]} pour cent !` : ""}` },
      { id: "s4", text: `${offersTxt}, mises à jour chaque nuit. Tu choisis, et tu commandes directement chez le vendeur.` },
      { id: "s5", text: "Golde Dilz Kleub point com : toutes les promos au même endroit. Le lien est en bio !" },
    ];
  }
  const offersTxt = k >= 1 ? `Plus de ${(k * 1000).toLocaleString("fr-FR")} offres` : "Des milliers d'offres";
  // « Gold Deals » en deux mots : la voix détache bien le « D » (sinon on entend « Gold Hills »).
  return [
    { id: "s1", text: "Tu cherches les meilleures promos sneakers et streetwear ?" },
    { id: "s2", text: `Gold Deals Club regroupe sur un seul site les promos de boutiques en ligne fiables${list ? ", comme " + list : ""}.` },
    { id: "s3", text: `Chaque jour, on sélectionne les meilleures réductions : sneakers, vêtements, accessoires, et même pour les enfants. ${p >= 30 ? `Jusqu'à moins ${p} % !` : ""}` },
    { id: "s4", text: `${offersTxt}, mises à jour chaque nuit. Tu choisis, et tu commandes directement chez le vendeur.` },
    { id: "s5", text: "Gold Deals Club point com : toutes les promos au même endroit. Le lien est en bio !" },
  ];
}

const ffDuration = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Gemini : renvoie du PCM 16 bits mono (24 kHz). On enlève les silences de début et de fin.
const GEMINI_MODELS = (process.env.GEMINI_TTS_MODEL || "gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts").split(",");
async function geminiSpeak(text, wav) {
  const KEY = process.env.GEMINI_API_KEY;
  const voiceName = process.env.GEMINI_VOICE || "Puck";
  const body = {
    contents: [{ parts: [{ text: "Voix off d'une publicité TikTok en français. Ton naturel, souriant et dynamique, "
      + "comme un jeune créateur de contenu qui recommande un bon plan à ses amis. Lis uniquement la phrase suivante :\n" + text }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } },
  };
  let last = "";
  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 6; attempt++) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      last = `${model} → ${r.status} ${(j.error && j.error.message || "").slice(0, 160)}`;
      if (r.status === 404 || r.status === 400) break;               // modèle inconnu : modèle suivant
      if (r.status === 401 || r.status === 403) throw new Error(last); // clé refusée
      if (r.status === 429 || r.status >= 500) { await sleep(Math.min(60, 15 * attempt) * 1000); continue; }
      const part = (j.candidates?.[0]?.content?.parts || []).find((x) => x.inlineData);
      if (!part) { last = `${model} : pas d'audio`; await sleep(3000); continue; }
      const rate = Number((part.inlineData.mimeType.match(/rate=(\d+)/) || [])[1] || 24000);
      const raw = wav.replace(/\.wav$/, ".pcm");
      fs.writeFileSync(raw, Buffer.from(part.inlineData.data, "base64"));
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "s16le", "-ar", String(rate), "-ac", "1", "-i", raw,
        "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse", wav]);
      const d = ffDuration(wav);
      if (d < 0.8 || d > 14) { last = `${model} : durée anormale (${d.toFixed(1)} s)`; continue; }
      return d;
    }
  }
  throw new Error(last || "Gemini : échec");
}

// Durées de base des scènes (s) ; chaque scène s'allonge si sa phrase est plus longue.
const MIN = NOEL ? { n1: 3.4, n2: 8.4, n3: 3.8, n4: 3.8 } : { s1: 3.2, s2: 6.0, s3: 7.2, s4: 4.4, s5: 4.0 };
const LEAD = 0.3, TAIL = 0.55;

async function buildVoice() {
  const dir = path.join(OUT, "voix");
  fs.mkdirSync(dir, { recursive: true });
  const ids = Object.keys(MIN);
  const maxPct = Math.max(...deals.map((d) => d.pct));
  let engine = null, durs = {}, lines = null;
  if (process.env.GEMINI_API_KEY && !arg("no-gemini")) {
    try {
      lines = voiceLines({ offers, maxPct, shops, piper: false, cartes: deals });
      for (const l of lines) durs[l.id] = await geminiSpeak(l.text, path.join(dir, `${l.id}.wav`));
      engine = `Gemini (${process.env.GEMINI_VOICE || "Puck"})`;
    } catch (e) {
      if (arg("require-gemini")) throw new Error(`voix Gemini indisponible : ${e.message}`);
      console.warn(`⚠️  voix Gemini indisponible (${e.message}) : voix de secours`);
    }
  } else if (arg("require-gemini")) throw new Error("GEMINI_API_KEY manquant : ajoute la clé Gemini dans les secrets GitHub");
  if (!engine && arg("voice")) {
    lines = voiceLines({ offers, maxPct, shops, piper: true, cartes: deals });
    durs = JSON.parse(execFileSync("python3", [path.join(here, "tts.py"), arg("voice"), dir, "0.95"], { input: JSON.stringify(lines) }).toString());
    engine = "Piper (siwis)";
  }
  // Découpage des scènes calé sur la voix.
  let t = 0;
  const scenes = ids.map((id) => {
    const d = Math.max(MIN[id], engine ? LEAD + durs[id] + TAIL : 0);
    const sc = { id, start: +t.toFixed(3), end: +(t + d).toFixed(3) }; t += d; return sc;
  });
  if (!engine) return { scenes, wav: null };
  lines.forEach((l) => console.log(`Voix ${l.id} : ${durs[l.id].toFixed(2)} s — « ${l.text} »`));
  const total = scenes[scenes.length - 1].end;
  const inputs = [], parts = [];
  lines.forEach((l, i) => {
    const sc = scenes.find((x) => x.id === l.id);
    inputs.push("-i", path.join(dir, `${l.id}.wav`));
    parts.push(`[${i}:a]aresample=44100,adelay=${Math.round((sc.start + LEAD) * 1000)}:all=1[l${i}]`);
  });
  parts.push(`${lines.map((_, i) => `[l${i}]`).join("")}amix=inputs=${lines.length}:normalize=0,apad=whole_dur=${total},atrim=0:${total},loudnorm=I=-15:TP=-1.5:LRA=7,aformat=channel_layouts=stereo[v]`);
  const wav = path.join(OUT, "voix-off.wav");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", parts.join(";"), "-map", "[v]", "-ar", "44100", wav]);
  fs.writeFileSync(path.join(OUT, "voix-off.txt"), `Voix : ${engine}\n` + lines.map((l) => `${l.id} : ${l.text}`).join("\n"));
  console.log(`Voix off : ${engine}`);
  return { scenes, wav };
}

// ---------- Musique ----------
// --music=lyria : musique originale générée par Lyria (Gemini API, facturation requise) ;
// --music=<fichier> : fichier fourni ; sinon la musique habituelle du projet.
// Pub de Noël : « Jingle Bells » (domaine public) arrangé et synthétisé par musique-noel.py,
// sans enregistrement tiers ; ou, avec --music=lyria, un morceau de Noël original généré par Lyria.
function noelSynth(total) {
  const file = path.join(OUT, "musique-noel.wav");
  execFileSync("python3", [path.join(here, "musique-noel.py"), file, `--duree=${Math.ceil(total + 1)}`], { stdio: "inherit" });
  return { file, start: 0, name: "Jingle Bells (arrangement original synthétisé)" };
}

// Début du morceau : là où il « démarre » vraiment (première fenêtre de 0,25 s qui atteint
// 55 % du niveau habituel du morceau), pour ne pas ouvrir la pub sur une intro trop calme.
function autoStart(file, total) {
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { maxBuffer: 256 << 20 });
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  const win = 2000, rms = [];
  for (let i = 0; i + win <= samples.length; i += win) {
    let s = 0; for (let j = i; j < i + win; j++) s += samples[j] * samples[j];
    rms.push(Math.sqrt(s / win) / 32768);
  }
  const dur = samples.length / 8000;
  const p80 = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * 0.8)] || 0;
  let start = Math.max(0, rms.findIndex((r) => r >= 0.55 * p80) * 0.25 - 0.05);
  if (start + total > dur - 0.3) start = Math.max(0, dur - total - 0.3);
  const db = (r) => (r > 0 ? Math.round(20 * Math.log10(r)) : -99);
  const perSec = [];
  for (let s = 0; s < Math.min(dur, 40); s++) perSec.push(db(Math.max(...rms.slice(s * 4, s * 4 + 4))));
  console.log(`Musique : ${dur.toFixed(1)} s, début retenu ${start.toFixed(2)} s ; niveau par seconde (dB) : ${perSec.join(" ")}`);
  return start;
}

async function buildMusic(total) {
  const choice = arg("music", "");
  if (NOEL && choice && choice !== "lyria" && fs.existsSync(choice)) {
    // Pub de Noël : morceau Pixabay choisi par Goldy (voir MUSIQUE.md), sinon la version synthétisée.
    const start = arg("music-start", "auto") === "auto" ? autoStart(choice, total) : Number(arg("music-start", 0));
    return { file: path.resolve(choice), start, name: path.basename(choice), ducking: true };
  }
  const fallback = NOEL ? noelSynth(total) : { file: path.join(root, "remotion/public/audio/lofi-bg.mp3"), start: 9.3, name: "lofi du projet" };
  if (NOEL && choice !== "lyria") return fallback;
  if (choice === "lyria" && process.env.GEMINI_API_KEY) {
    try {
      const prompt = NOEL
        ? "Instrumental only, no vocals. Festive Christmas hip-hop beat for a streetwear and sneakers holiday advert: "
          + "around 90 BPM half-time groove, sleigh bells, glockenspiel and celesta melody, warm bass, soft Rhodes chords, "
          + "joyful, cosy and premium mood, clean mix that leaves room for a voice-over, energetic from the first second, 30 seconds."
        : "Instrumental only, no vocals. Modern upbeat urban beat for a stylish streetwear and sneakers advert: "
        + "around 100 BPM, punchy hip-hop drums, deep warm bass, catchy minimal synth hook, confident, fresh and premium mood, "
        + "clean mix that leaves room for a voice-over, energetic from the first second, 30 seconds.";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.LYRIA_MODEL || "lyria-3-clip-preview"}:generateContent`, {
        method: "POST", headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`Lyria ${r.status} : ${(j.error && j.error.message || "").slice(0, 160)}`);
      const part = (j.candidates?.[0]?.content?.parts || []).find((x) => x.inlineData && /audio/.test(x.inlineData.mimeType || ""));
      if (!part) throw new Error("Lyria : pas d'audio dans la réponse");
      const ext = /wav/.test(part.inlineData.mimeType) ? "wav" : "mp3";
      const file = path.join(OUT, `musique-lyria.${ext}`);
      fs.writeFileSync(file, Buffer.from(part.inlineData.data, "base64"));
      if (ffDuration(file) < total - 4) throw new Error("Lyria : morceau trop court");
      return { file, start: 0, name: "Lyria (originale)" };
    } catch (e) { console.warn(`⚠️  musique Lyria indisponible (${e.message}) : musique habituelle`); }
  } else if (choice && choice !== "lyria" && fs.existsSync(choice)) {
    return { file: path.resolve(choice), start: Number(arg("music-start", 0)), name: path.basename(choice) };
  }
  return fallback;
}

// ---------- Rendu ----------
const all = await loadDeals();
const slots = pickSlots(all);
const shortName = (m) => (m || "").replace(/\s+(FR|EU|France)$/i, "").trim();
const merchantSet = new Set(all.map((d) => shortName(d.merchant)).filter(Boolean));
const merchants = merchantSet.size;
const SHOP_ORDER = NOEL ? ["JD Sports", "Snipes", "Basket Center", "PlanetFoot", "Sneakin", "Atmosfera Sport"] : KNOWN_SHOPS;
const shops = SHOP_ORDER.filter((n) => [...merchantSet].some((m) => m.toLowerCase() === n.toLowerCase())).slice(0, 4);
const offers = Math.floor(all.length / 100) * 100;

const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ["--disable-web-security"] });
const siteFrames = arg("site") && !OFFLINE && !NOEL ? await captureSite(browser) : [placeholder("site", 780, 1688)];
const deals = [];
const usedBrands = new Set(), usedShops = new Set();
for (const list of slots) {
  // D'abord une marque pas encore montrée (et, pour la pub de Noël, une autre boutique) ;
  // sinon, n'importe quelle offre du thème.
  const fresh = (d) => !usedBrands.has(d.brand.toLowerCase()) && (!NOEL || !usedShops.has(d.merchant));
  let ordered = [...list.filter(fresh), ...list.filter((d) => !fresh(d) && !usedBrands.has(d.brand.toLowerCase())), ...list.filter((d) => usedBrands.has(d.brand.toLowerCase()))];
  // Pub de Noël : les modèles vedettes (New Balance, Asics) d'abord, jamais deux fois la même marque
  // si une autre est disponible ; une autre boutique vaut 10 points de réduction, pas davantage
  // (une New Balance 1906 à -62 % chez Snipes passe avant une Asics à -35 % ailleurs).
  if (NOEL) {
    const note = (d) => (d.pct || 0) + (fresh(d) ? 10 : 0);
    ordered = list.filter((d) => !usedBrands.has(d.brand.toLowerCase())).sort((a, b) => a.rang - b.rang || note(b) - note(a))
      .concat(list.filter((d) => usedBrands.has(d.brand.toLowerCase())));
  }
  for (const d of ordered) {
    let img;
    try { img = OFFLINE ? placeholder(d.brand) : await fetchImage(d.image_url); }
    catch (e) { console.warn(`⚠️  image ${d.brand} indisponible (${e.message}) : offre suivante`); continue; }
    deals.push({ ...d, img });
    usedBrands.add(d.brand.toLowerCase()); usedShops.add(d.merchant);
    break;
  }
}
if (deals.length < (NOEL ? 3 : 4)) console.warn(`⚠️  ${deals.length} offres seulement pour la vidéo`);

const { scenes: plannedScenes, wav: voiceWav } = arg("video") ? await buildVoice() : await (async () => {
  let t = 0; return { scenes: Object.entries(MIN).map(([id, d]) => { const s = { id, start: t, end: t + d }; t += d; return s; }), wav: null };
})();

const now = new Date();
const P = {
  logo: dataUrl(fs.readFileSync(path.join(root, "remotion/public/logo.png")), "image/png"),
  siteFrames, deals, merchants, offers, shops,
  offersLabel: offers.toLocaleString("fr-FR") + "+",
  dateLabel: now.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }),
};
fs.writeFileSync(path.join(OUT, "promo-data.json"), JSON.stringify({ ...P, logo: "(png)", siteFrames: `(${siteFrames.length} images)`, deals: deals.map(({ img, ...d }) => d), scenes: plannedScenes }, null, 2));
console.log(`Offres : ${offers} · boutiques : ${merchants} (${shops.join(", ")}) · cartes : ${deals.map((d) => d.brand).join(", ")}`);

const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.goto("file://" + path.join(here, NOEL ? "promo-noel.html" : "promo.html"));
await page.evaluate((css) => { document.getElementById("fonts").textContent = css; }, fontsCss());
// Polices chargées AVANT la mise en place : les textes larges sont ajustés avec la vraie police.
await page.evaluate(async () => { await Promise.all(["700 100px Syne", "800 100px Syne", "400 40px Sora", "600 40px Sora"].map((f) => document.fonts.load(f))); });
await page.evaluate((sc) => window.setScenes(sc), plannedScenes);
await page.evaluate((p) => window.setup(p), P);
await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
const scenes = await page.evaluate(() => window.SCENES);

let stills = arg("stills");
if (stills === "auto") {
  // Deux images par scène, et une par carte dans la scène des offres.
  const ts = [];
  for (const sc of scenes) {
    const d = sc.end - sc.start;
    if (sc.id === CARDS) P.deals.forEach((_, i) => ts.push(sc.start + (i + 0.6) * d / Math.max(1, P.deals.length)));
    else ts.push(sc.start + d * 0.45, sc.end - 0.15);
  }
  stills = ts.map((t) => t.toFixed(1)).join(",");
}
if (stills) {
  for (const t of String(stills).split(",").map(Number)) {
    await page.evaluate(async (x) => { await window.prepare(x); window.render(x); }, t);
    await page.screenshot({ path: path.join(OUT, `still-${t.toFixed(1)}.png`) });
  }
  console.log(`Images de contrôle : ${OUT}`);
}

if (arg("video")) {
  const files = [];
  for (const s of scenes) {
    const frames = Math.round((s.end - s.start) * FPS);
    const tmp = path.join(OUT, `scene-${s.id}.part.mp4`);
    const fin = path.join(OUT, `scene-${s.id}.mp4`);
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
      "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", String(FPS), "-movflags", "+faststart", tmp],
      { stdio: ["pipe", "inherit", "inherit"] });
    const done = new Promise((res, rej) => ff.on("exit", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${s.id} → ${c}`)))));
    for (let i = 0; i < frames; i++) {
      await page.evaluate(async (x) => { await window.prepare(x); window.render(x); }, s.start + i / FPS);
      const buf = await page.screenshot({ type: "jpeg", quality: 92 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end();
    await done;
    fs.renameSync(tmp, fin);
    files.push(fin);
    console.log(`Scène ${s.id} : ${frames} images`);
  }
  const list = path.join(OUT, "scenes.txt");
  fs.writeFileSync(list, files.map((f) => `file '${f}'`).join("\n"));
  const silent = path.join(OUT, "promo-muette.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent]);

  // Voix off + musique en fond + « whoosh » aux changements de scène et de carte.
  const audio = path.join(root, "remotion/public/audio");
  const total = scenes[scenes.length - 1].end;
  const music = await buildMusic(total);
  console.log(`Musique : ${music.name}`);
  const s3 = scenes.find((x) => x.id === CARDS);
  const per = (s3.end - s3.start) / Math.max(1, deals.length);
  const cuts = [...scenes.slice(1).map((x) => x.start), ...deals.slice(1).map((_, i) => s3.start + (i + 1) * per)].sort((a, b) => a - b);
  const inputs = ["-i", silent, "-i", music.file];
  // Morceau du commerce (Noël) : ramené à un niveau fixe, plus présent entre les phrases et
  // baissé automatiquement sous la voix (compression déclenchée par la voix off).
  const duck = !!(music.ducking && voiceWav);
  const musicVol = voiceWav ? (duck ? 1 : NOEL ? 0.24 : 0.19) : 0.6;
  const level = duck ? "loudnorm=I=-20:TP=-2:LRA=11,aresample=44100," : "";
  const parts = [`[1:a]aformat=channel_layouts=stereo,atrim=${music.start}:${(music.start + total).toFixed(2)},asetpts=PTS-STARTPTS,${level}volume=${musicVol},afade=t=in:st=0:d=0.3,afade=t=out:st=${(total - 2.2).toFixed(2)}:d=2.2[m${duck ? "0" : ""}]`];
  cuts.forEach((c, i) => {
    inputs.push("-i", path.join(audio, "whoosh.mp3"));
    parts.push(`[${i + 2}:a]volume=${voiceWav ? 0.22 : 0.45},adelay=${Math.round((c - 0.12) * 1000)}:all=1[w${i}]`);
  });
  const labels = ["[m]", ...cuts.map((_, i) => `[w${i}]`)];
  if (voiceWav) {
    inputs.push("-i", voiceWav);
    if (duck) {
      parts.push(`[${cuts.length + 2}:a]volume=1.0,asplit=2[v][vk]`);
      parts.push(`[m0][vk]sidechaincompress=threshold=0.04:ratio=3:attack=20:release=500:knee=4[m]`);
    } else parts.push(`[${cuts.length + 2}:a]volume=1.0[v]`);
    labels.push("[v]");
  }
  parts.push(`${labels.join("")}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.95[a]`);
  const final = path.join(OUT, NOEL ? "goldeals-club-noel.mp4" : "goldeals-club-presentation.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", parts.join(";"),
    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", final]);
  console.log(`Vidéo : ${final} (${total.toFixed(1)} s)`);
}
await browser.close();
