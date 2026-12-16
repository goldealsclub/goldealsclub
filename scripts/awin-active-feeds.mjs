#!/usr/bin/env node
/**
 * Trouve les flux produits des partenaires Awin acceptés (« active ») en France
 * qui ne sont pas encore importés, pour que chaque nouvel annonceur qui accepte
 * Goldeals Club arrive tout seul dans le catalogue de la nuit.
 *
 * Sortie (stdout) : liste d'identifiants de flux séparés par des virgules.
 * Le détail part sur stderr (journal du workflow). La clé n'est jamais affichée.
 *
 * Variables :
 *   AWIN_API_KEY   — clé des flux produits
 *   KNOWN_FIDS     — flux déjà importés (séparés par des virgules)
 *   EXCLUDED_ADVERTISERS — annonceurs à ne pas importer (ids séparés par des virgules)
 */
const KEY = process.env.AWIN_API_KEY;
const known = new Set((process.env.KNOWN_FIDS || "").split(",").map((s) => s.trim()).filter(Boolean));
const excluded = new Set((process.env.EXCLUDED_ADVERTISERS || "").split(",").map((s) => s.trim()).filter(Boolean));
const log = (...a) => console.error(...a);

if (!KEY) { log("AWIN_API_KEY manquant : aucun nouveau flux."); process.exit(0); }

// Liste « darwin » d'abord : elle contient aussi les flux au nouveau format Google
// (identifiants « F1234 », ex. PlanetFoot), absents de l'ancienne liste.
const PUBLISHER = process.env.AWIN_PUBLISHER_ID || "2806680";
let text = "";
for (const url of [
  `https://ui.awin.com/productdata-darwin-download/publisher/${PUBLISHER}/${KEY}/1/feedList`,
  `https://productdata.awin.com/datafeed/list/apikey/${KEY}`,
]) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    text = await r.text();
    if (text.includes("Feed ID")) break;
  } catch (e) {
    log(`Liste des flux Awin indisponible (${e.message})`);
  }
}
if (!text) { log("Aucune liste de flux : aucun nouveau flux."); process.exit(0); }

// CSV avec guillemets
const rows = [];
let row = [], cur = "", q = false;
for (let i = 0; i < text.length; i++) {
  const c = text[i];
  if (q) {
    if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
    else if (c === '"') q = false;
    else cur += c;
  } else if (c === '"') q = true;
  else if (c === ",") { row.push(cur); cur = ""; }
  else if (c === "\n" || c === "\r") {
    if (c === "\r" && text[i + 1] === "\n") i++;
    row.push(cur); cur = "";
    if (row.length > 1) rows.push(row);
    row = [];
  } else cur += c;
}
if (cur || row.length) { row.push(cur); if (row.length > 1) rows.push(row); }

const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
const col = (n) => head.findIndex((h) => h.includes(n));
const I = {
  adv: col("advertiser id"), name: col("advertiser name"), region: col("primary region"),
  status: col("membership"), fid: col("feed id"), lang: col("language"), products: col("no of products"),
  fname: col("feed name"),
};
if (I.fid < 0 || I.status < 0) { log("Format de la liste Awin inattendu : aucun nouveau flux."); process.exit(0); }

// Un flux par annonceur : de préférence en français, sinon celui qui a le plus de produits.
const best = new Map();
for (const r of rows) {
  if ((r[I.status] || "").trim().toLowerCase() !== "active") continue;
  const adv = (r[I.adv] || "").trim();
  if (excluded.has(adv)) continue;
  const lang = (r[I.lang] || "").trim().toLowerCase();
  const region = (r[I.region] || "").trim().toUpperCase();
  if (!lang.startsWith("fr") && region !== "FR") continue;
  // Un flux « Variants » répète chaque produit taille par taille : on lui préfère le flux par
  // modèle du même annonceur (ex. Blue Tomato : « Model Feed » 32857 plutôt que « Variants Feed » 32859).
  const variantes = I.fname >= 0 && /variant/i.test(r[I.fname] || "");
  const cand = { fid: (r[I.fid] || "").trim(), name: r[I.name], fr: lang.startsWith("fr"), modele: !variantes, products: Number(r[I.products]) || 0 };
  const prev = best.get(adv);
  if (!prev || (cand.fr && !prev.fr) || (cand.fr === prev.fr && cand.modele && !prev.modele)
    || (cand.fr === prev.fr && cand.modele === prev.modele && cand.products > prev.products)) best.set(adv, cand);
}

// Annonceurs déjà importés via un flux connu (ex. Sport Is Good a plusieurs flux) : on ne les double pas.
const knownAdvertisers = new Set(rows.filter((r) => known.has((r[I.fid] || "").trim())).map((r) => (r[I.adv] || "").trim()));
const fresh = [];
for (const [adv, f] of best) {
  if (known.has(f.fid) || knownAdvertisers.has(adv)) continue;
  if (!f.fid || f.products === 0) continue;
  fresh.push(f.fid);
  log(`Nouveau partenaire à importer : ${f.name} (annonceur ${adv}, flux ${f.fid}, ${f.products} produits)`);
}
if (!fresh.length) log("Aucun nouveau partenaire à importer.");
console.log(fresh.join(","));
