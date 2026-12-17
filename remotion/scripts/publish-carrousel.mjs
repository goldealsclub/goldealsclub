#!/usr/bin/env node
/**
 * Carrousel photo de la vidéo du jour (ajouté le 17/12/2026, gratuit : publications normales,
 * pas de publicité).
 *
 *  - Facebook : publication « multi-liens » de la page (5 cartes au plus) : les articles 1 à 4,
 *    chacun ouvrant sa fiche sur goldealsclub.com, puis la carte « le principe » qui ouvre la page
 *    de toute la sélection (l'article 5 y est).
 *  - Instagram : carrousel de 5 photos 4:5. Les liens n'y sont pas cliquables : chaque photo
 *    renvoie à la page « Vu en vidéo » (lien en bio).
 *
 * Images produites par generate-variant.mjs (VIDEO_CARROUSEL=1) à côté de la vidéo :
 *   <video>.carrousel-1..5.jpg (4:5) et <video>.carrousel-carre-1..5.jpg (1:1).
 * Mises en ligne sur le stockage de Zernio (comme les couvertures) pour obtenir une URL publique.
 *
 * Secrets : FB_PAGE_ID, FB_PAGE_TOKEN (mêmes que publish-social.mjs), ZERNIO_API_KEY, IG_USER_ID (facultatif).
 * Usage : node remotion/scripts/publish-carrousel.mjs <video.mp4> [--dry-run] [--only=facebook|instagram]
 */
import fs from "fs";
import path from "path";
import { publicFileUrl } from "./lib/cover-url.mjs";

const GRAPH = "v23.0";
const args = process.argv.slice(2);
const video = args.find((a) => !a.startsWith("--"));
const dryRun = args.includes("--dry-run");
const only = (args.find((a) => a.startsWith("--only=")) || "").slice(7);
const PAGE_ID = process.env.FB_PAGE_ID;
const TOKEN = process.env.FB_PAGE_TOKEN;
const warn = (title, msg) => console.log(`::warning title=${title}::${msg}`);

if (!video) { console.error("Usage : publish-carrousel.mjs <video.mp4> [--dry-run]"); process.exit(1); }
if (!dryRun && (!PAGE_ID || !TOKEN)) {
  console.log("ℹ️  FB_PAGE_ID / FB_PAGE_TOKEN absents : carrousel non publié.");
  process.exit(0);
}

// goldeals-tiktok-<thème>-<style>-<date>.mp4
const theme = (path.basename(video).match(/^goldeals-tiktok-([a-z]+)-/) || [])[1] || "sneakers";
const images = (suffixe) => [1, 2, 3, 4, 5, 6]
  .map((i) => video.replace(/\.mp4$/, `.${suffixe}-${i}.jpg`))
  .filter((f) => fs.existsSync(f));
const photos = images("carrousel");
// Facebook affiche 5 cartes au plus : 4 articles + « le principe » (dernière image, n° 6).
const cartesCarrees = images("carrousel-carre");
const cartePrincipe = cartesCarrees.length >= 6 ? cartesCarrees[5] : null;
const cartes = cartePrincipe ? cartesCarrees.slice(0, 4) : cartesCarrees.slice(0, 5);
const manifestPath = video.replace(/\.mp4$/, ".deals.json");
const offres = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : [];
if (photos.length < 2 || offres.length < Math.min(photos.length, 5)) {
  console.log(`ℹ️  Carrousel : images ou liste d'articles absentes (${photos.length} images, ${offres.length} articles), rien à publier.`);
  process.exit(0);
}

const legende = fs.existsSync(video.replace(/\.mp4$/, ".txt")) ? fs.readFileSync(video.replace(/\.mp4$/, ".txt"), "utf8") : "";
const lignes = legende.split("\n");
const accroche = lignes.slice(0, 2).filter(Boolean);
const hashtags = [...lignes].reverse().find((l) => l.trim().startsWith("#")) || "";
const prix = (n) => `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const remise = (o) => o.originalPrice > o.salePrice ? Math.round((1 - o.salePrice / o.originalPrice) * 100) : 0;
const boutique = (o) => String(o.merchant || "").replace(/\s+(FR|EU|BE)$/i, "");
const utm = "utm_source=facebook&utm_medium=social&utm_campaign=carrousel";
const MARQUEUR_FB = "Touche une photo";
// Le principe du site, en une ligne (Facebook n'affiche que 5 cartes : pas de place pour une 6e image).
const CONFIANCE = "✅ Boutiques officielles uniquement · prix vérifiés chaque nuit · même prix qu'en direct";

// 2e ligne adaptée : sur Facebook, 4 articles en cartes et le reste de la sélection derrière la dernière carte.
const messageFacebook = [
  accroche[0], `La sélection ${((accroche[1] || "").match(/sélection (.+?) du jour/) || [])[1] || "du jour"} du jour Goldeals Club 👇`.replace("du jour du jour", "du jour"), "",
  `👉 ${MARQUEUR_FB} pour voir l'article et son prix du jour.`,
  CONFIANCE,
  "", hashtags,
].join("\n").trim();

const legendeInstagram = [
  ...accroche, "",
  "➡️ Fais défiler jusqu'à la dernière photo",
  "🔗 Tous les articles : lien en bio (goldealsclub.com)",
  CONFIANCE,
  `💬 Tu prends laquelle : ${offres.slice(0, 5).map((_, i) => i + 1).join(", ")} ? Dis-le en commentaire`,
  "📌 Enregistre ce post pour retrouver ces prix",
  "", hashtags,
].join("\n").trim();

const api = async (method, pathAndQuery, params) => {
  const url = `https://graph.facebook.com/${GRAPH}/${pathAndQuery}`;
  const init = method === "GET"
    ? { method }
    : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...params, access_token: TOKEN }) };
  const full = method === "GET" ? `${url}${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(TOKEN)}` : url;
  const r = await fetch(full, init);
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(`${pathAndQuery.split("?")[0]} → ${JSON.stringify(data.error || data)}`);
  return data;
};
const jourParis = (d) => new Date(d).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
const premiereLigne = (t) => (t || "").split("\n")[0].trim();
const enLigne = async (fichier) => {
  if (dryRun) return `(${path.basename(fichier)})`;
  const url = await publicFileUrl(fichier);
  if (!url) throw new Error(`${path.basename(fichier)} : mise en ligne impossible`);
  return url;
};

async function facebook() {
  if (cartes.length < 2) throw new Error("cartes carrées absentes");
  if (!dryRun) {
    const recents = await api("GET", `${PAGE_ID}/posts?fields=message,created_time&limit=15`);
    const deja = (recents.data || []).find((p) => (p.message || "").includes(MARQUEUR_FB)
      && premiereLigne(p.message) === premiereLigne(messageFacebook) && jourParis(p.created_time) === jourParis(Date.now()));
    if (deja) { console.log("ℹ️ Facebook : carrousel déjà publié aujourd'hui, pas de doublon."); return; }
  }
  const child_attachments = [];
  for (let i = 0; i < cartes.length; i++) {
    const o = offres[i];
    const r = remise(o);
    child_attachments.push({
      link: `https://www.goldealsclub.com/deal/${encodeURIComponent(o.id)}?${utm}`,
      picture: await enLigne(cartes[i]),
      name: `${o.title}`.slice(0, 70),
      description: `${prix(o.salePrice)}${r ? ` au lieu de ${prix(o.originalPrice)} (-${r} %)` : ""} chez ${boutique(o)}`,
    });
  }
  if (cartePrincipe) {
    child_attachments.push({
      link: `https://www.goldealsclub.com/video/${theme}?${utm}`,
      picture: await enLigne(cartePrincipe),
      name: "Goldeals Club : toute la sélection du jour",
      description: "Boutiques officielles, prix vérifiés chaque nuit, même prix qu'en direct",
    });
  }
  const corps = {
    message: messageFacebook,
    link: `https://www.goldealsclub.com/video/${theme}?${utm}`,
    child_attachments,
    multi_share_optimized: false, // garder l'ordre 1 → 5 (celui de la vidéo)
    multi_share_end_card: false,
  };
  if (dryRun) { console.log("— Facebook (simulation) —\n" + JSON.stringify(corps, null, 2)); return; }
  const { id } = await api("POST", `${PAGE_ID}/feed`, corps);
  console.log(`✅ Facebook : carrousel publié (${id}), ${child_attachments.length} cartes avec leur lien${cartePrincipe ? " (dont « le principe »)" : ""}.`);
}

async function instagram() {
  let igId = process.env.IG_USER_ID;
  if (!igId && !dryRun) igId = (await api("GET", `${PAGE_ID}?fields=instagram_business_account`)).instagram_business_account?.id;
  if (!igId && !dryRun) throw new Error("aucun compte Instagram professionnel relié à la page Facebook");
  if (!dryRun) {
    const recents = await api("GET", `${igId}/media?fields=caption,timestamp,media_type&limit=15`);
    const deja = (recents.data || []).find((m) => m.media_type === "CAROUSEL_ALBUM"
      && premiereLigne(m.caption) === premiereLigne(legendeInstagram) && jourParis(m.timestamp) === jourParis(Date.now()));
    if (deja) { console.log("ℹ️ Instagram : carrousel déjà publié aujourd'hui, pas de doublon."); return; }
  }
  const urls = [];
  for (const f of photos) urls.push(await enLigne(f));
  if (dryRun) {
    console.log("— Instagram (simulation) —\n" + JSON.stringify({ photos: urls, caption: legendeInstagram }, null, 2));
    return;
  }
  const enfants = [];
  for (const image_url of urls) enfants.push((await api("POST", `${igId}/media`, { image_url, is_carousel_item: true })).id);
  const { id: creationId } = await api("POST", `${igId}/media`, { media_type: "CAROUSEL", children: enfants.join(","), caption: legendeInstagram });
  for (let i = 0; i < 24; i++) {
    const { status_code } = await api("GET", `${creationId}?fields=status_code`);
    if (status_code === "FINISHED") {
      await api("POST", `${igId}/media_publish`, { creation_id: creationId });
      console.log(`✅ Instagram : carrousel de ${enfants.length} photos publié.`);
      return;
    }
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`traitement Instagram : ${status_code}`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error("traitement Instagram trop long (> 2 min)");
}

// Un échec du carrousel ne bloque jamais le reste (la vidéo est déjà publiée) : simple avertissement.
for (const [nom, fn] of [["Facebook", facebook], ["Instagram", instagram]]) {
  if (only && only !== "all" && !only.split(",").includes(nom.toLowerCase())) continue;
  try { await fn(); } catch (e) { warn(`Carrousel ${nom}`, `carrousel non publié : ${e.message}`); }
}
