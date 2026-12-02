#!/usr/bin/env node
/**
 * Vidéo de présentation de Goldeals Club (9:16, 1080×1920, 30 i/s, ~25 s).
 *
 *   node scripts/promo/build.mjs --stills=1.6,7,11,18.6,23 --out=out   # images de contrôle
 *   node scripts/promo/build.mjs --video --out=out                      # vidéo finale
 *
 * Options : --site (capture le vrai site en version mobile), --offline (images factices,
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
fs.mkdirSync(OUT, { recursive: true });

// ---------- Catalogue et choix des offres ----------
async function loadDeals() {
  const src = arg("deals", "https://www.goldealsclub.com/deals.json");
  if (/^https?:/.test(src) && !OFFLINE) {
    const r = await fetch(src, { cache: "no-store" });
    if (!r.ok) throw new Error(`catalogue ${src} → HTTP ${r.status}`);
    return r.json();
  }
  const file = /^https?:/.test(src) ? path.join(root, "public/deals.json") : src;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const TOP = ["nike", "jordan", "adidas", "new balance", "asics", "puma", "the north face", "carhartt", "karl kani", "lacoste", "new era", "vans", "converse"];
const brandRank = (b) => { const i = TOP.indexOf((b || "").toLowerCase()); return i < 0 ? 99 : i; };
const cleanTitle = (d) => {
  let t = (d.title || "").replace(/\s+/g, " ").trim();
  if (t.length < 12 && !t.toLowerCase().includes((d.brand || "").toLowerCase())) t = `${d.brand} ${t}`;
  return t.length > 70 ? t.slice(0, 67).trim() + "…" : t;
};

// Pour chaque emplacement (sneakers, vêtements, accessoires, enfant), une liste de candidats :
// si l'image d'une offre ne se télécharge pas, on prend la suivante.
function pickSlots(all) {
  const ok = all.filter((d) => d.image_url && d.sale_price > 0 && d.original_price > d.sale_price && brandRank(d.brand) < 99);
  const score = (d) => (d.discount_percent || 0) - brandRank(d.brand) * 3 + (/productserve/.test(d.image_url) ? 5 : 0);
  const best = (f) => ok.filter(f).sort((a, b) => score(b) - score(a)).slice(0, 12);
  const toCard = (d) => ({
    brand: d.brand, title: cleanTitle(d), price: d.sale_price, was: d.original_price,
    pct: Math.round(d.discount_percent || (100 * (1 - d.sale_price / d.original_price))), image_url: d.image_url,
  });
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
// Écrite « à la française » pour la synthèse vocale : sinon les mots anglais sont lus avec des sons
// anglais que la voix française prononce mal (Goldeals → « Golde Dilz », streetwear → « stritwèr »).
const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf", "vingt"];
const PCT = { 30: "trente", 35: "trente-cinq", 40: "quarante", 45: "quarante-cinq", 50: "cinquante", 55: "cinquante-cinq", 60: "soixante", 65: "soixante-cinq", 70: "soixante-dix", 75: "soixante-quinze", 80: "quatre-vingts", 85: "quatre-vingt-cinq", 90: "quatre-vingt-dix" };
function voiceLines({ offers, maxPct }) {
  const k = Math.floor(offers / 1000);
  const offersTxt = k >= 1 && k <= 20 ? `Plus de ${k === 1 ? "mille" : UNITS[k] + " mille"} offres` : "Des milliers d'offres";
  const p = Math.min(90, Math.floor(maxPct / 5) * 5);
  const pctTxt = p >= 30 ? `jusqu'à moins ${PCT[p]} pour cent sur les grandes marques` : "des prix cassés sur les grandes marques";
  return [
    { id: "s1", text: "Les meilleures promos sniqueurz et stritwèr, ça te dit ?" },
    { id: "s2", text: "Golde Dilz Kleub rassemble chaque jour les bons plans de boutiques fiables, au même endroit." },
    { id: "s3", text: `Sniqueurz, vestes, accessoires, et même pour les enfants : ${pctTxt}.` },
    { id: "s4", text: `${offersTxt}, mises à jour chaque nuit.` },
    { id: "s5", text: "Rendez-vous sur Golde Dilz Kleub point com. Le lien est dans la bio !" },
  ];
}

async function buildVoice(scenes) {
  const model = arg("voice");
  if (!model) return null;
  const dir = path.join(OUT, "voix");
  const lines = voiceLines({ offers, maxPct: Math.max(...deals.map((d) => d.pct)) });
  const durs = JSON.parse(execFileSync("python3", [path.join(here, "tts.py"), model, dir, "0.95"], { input: JSON.stringify(lines) }).toString());
  const parts = [], inputs = [];
  lines.forEach((l, i) => {
    const sc = scenes.find((x) => x.id === l.id);
    const slot = sc.end - sc.start - 0.55;
    const d = durs[l.id];
    const tempo = d > slot ? Math.min(1.25, d / slot) : 1;
    if (d / tempo > slot + 0.05) console.warn(`⚠️  voix ${l.id} trop longue (${d.toFixed(2)} s pour ${slot.toFixed(2)} s)`);
    console.log(`Voix ${l.id} : ${d.toFixed(2)} s${tempo > 1 ? ` (accélérée ×${tempo.toFixed(2)})` : ""} — « ${l.text} »`);
    inputs.push("-i", path.join(dir, `${l.id}.wav`));
    parts.push(`[${i}:a]aresample=44100,${tempo > 1 ? `atempo=${tempo.toFixed(3)},` : ""}adelay=${Math.round((sc.start + 0.25) * 1000)}:all=1[l${i}]`);
  });
  const total = scenes[scenes.length - 1].end;
  parts.push(`${lines.map((_, i) => `[l${i}]`).join("")}amix=inputs=${lines.length}:normalize=0,apad=whole_dur=${total},atrim=0:${total},loudnorm=I=-15:TP=-1.5:LRA=7,aformat=channel_layouts=stereo[v]`);
  const out = path.join(OUT, "voix-off.wav");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", parts.join(";"), "-map", "[v]", "-ar", "44100", out]);
  fs.writeFileSync(path.join(OUT, "voix-off.txt"), lines.map((l) => `${l.id} : ${l.text}`).join("\n"));
  return out;
}

// ---------- Rendu ----------
const all = await loadDeals();
const slots = pickSlots(all);
const merchants = new Set(all.map((d) => (d.merchant || "").replace(/\s+(FR|EU|France)$/i, "").trim()).filter(Boolean)).size;
const offers = Math.floor(all.length / 100) * 100;

const browser = await chromium.launch({ executablePath: CHROME || undefined, args: ["--disable-web-security"] });
const siteFrames = arg("site") && !OFFLINE ? await captureSite(browser) : [placeholder("site", 780, 1688)];
const deals = [];
const usedBrands = new Set();
for (const list of slots) {
  // D'abord une marque pas encore montrée ; sinon, n'importe quelle offre du thème.
  const ordered = [...list.filter((d) => !usedBrands.has(d.brand.toLowerCase())), ...list.filter((d) => usedBrands.has(d.brand.toLowerCase()))];
  for (const d of ordered) {
    let img;
    try { img = OFFLINE ? placeholder(d.brand) : await fetchImage(d.image_url); }
    catch (e) { console.warn(`⚠️  image ${d.brand} indisponible (${e.message}) : offre suivante`); continue; }
    deals.push({ ...d, img });
    usedBrands.add(d.brand.toLowerCase());
    break;
  }
}
if (deals.length < 4) console.warn(`⚠️  ${deals.length} offres seulement pour la vidéo`);
const now = new Date();
const P = {
  logo: dataUrl(fs.readFileSync(path.join(root, "remotion/public/logo.png")), "image/png"),
  siteFrames, deals, merchants, offers,
  offersLabel: offers.toLocaleString("fr-FR") + "+",
  dateLabel: now.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }),
};
fs.writeFileSync(path.join(OUT, "promo-data.json"), JSON.stringify({ ...P, logo: "(png)", siteFrames: `(${siteFrames.length} images)`, deals: deals.map(({ img, ...d }) => d) }, null, 2));
console.log(`Offres : ${offers} · boutiques : ${merchants} · cartes : ${deals.map((d) => d.brand).join(", ")}`);

const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.goto("file://" + path.join(here, "promo.html"));
await page.evaluate((css) => { document.getElementById("fonts").textContent = css; }, fontsCss());
// Polices chargées AVANT la mise en place : les textes larges sont ajustés avec la vraie police.
await page.evaluate(async () => { await Promise.all(["700 100px Syne", "800 100px Syne", "400 40px Sora", "600 40px Sora"].map((f) => document.fonts.load(f))); });
await page.evaluate((p) => window.setup(p), P);
await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
const scenes = await page.evaluate(() => window.SCENES);

const stills = arg("stills");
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

  // Voix off (une phrase par scène) + musique en fond + « whoosh » aux changements.
  const audio = path.join(root, "remotion/public/audio");
  const total = scenes[scenes.length - 1].end;
  const voice = await buildVoice(scenes);
  const s3 = scenes.find((x) => x.id === "s3");
  const per = (s3.end - s3.start) / Math.max(1, deals.length);
  const cuts = [...scenes.slice(1).map((x) => x.start), ...deals.slice(1).map((_, i) => s3.start + (i + 1) * per)].sort((a, b) => a - b);
  const inputs = ["-i", silent, "-i", path.join(audio, "lofi-bg.mp3")];
  const musicVol = voice ? 0.22 : 0.6;
  const parts = [`[1:a]atrim=9.3:${(9.3 + total).toFixed(2)},asetpts=PTS-STARTPTS,volume=${musicVol},afade=t=in:st=0:d=0.4,afade=t=out:st=${(total - 2.2).toFixed(2)}:d=2.2[m]`];
  cuts.forEach((c, i) => {
    inputs.push("-i", path.join(audio, "whoosh.mp3"));
    parts.push(`[${i + 2}:a]volume=${voice ? 0.25 : 0.45},adelay=${Math.round((c - 0.12) * 1000)}:all=1[w${i}]`);
  });
  const labels = ["[m]", ...cuts.map((_, i) => `[w${i}]`)];
  if (voice) {
    inputs.push("-i", voice);
    parts.push(`[${cuts.length + 2}:a]volume=1.0[v]`);
    labels.push("[v]");
  }
  parts.push(`${labels.join("")}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.95[a]`);
  const final = path.join(OUT, "goldeals-club-presentation.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", parts.join(";"),
    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", final]);
  console.log(`Vidéo : ${final}`);
}
await browser.close();
