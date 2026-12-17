#!/usr/bin/env node
/**
 * Publie la vidéo du jour sur TikTok via Zernio (service déjà validé par TikTok :
 * les vidéos sortent en public, ce que notre propre appli non auditée ne permet pas).
 *
 * Secrets GitHub :
 *   ZERNIO_API_KEY            — clé API Zernio (Settings → API Keys)
 *   ZERNIO_TIKTOK_ACCOUNT_ID  — (facultatif) compte TikTok ; sinon le premier compte TikTok connecté
 * Sans ZERNIO_API_KEY, le script ne fait rien (sortie 0).
 *
 * Usage : node remotion/scripts/publish-tiktok.mjs <video.mp4> --style=adidas
 */
import { coverPublicUrl } from "./lib/cover-url.mjs";
import fs from "fs";
import path from "path";

const API = "https://zernio.com/api/v1";
const KEY = process.env.ZERNIO_API_KEY;
const args = process.argv.slice(2);
const video = args.find((a) => !a.startsWith("--"));
const style = (args.find((a) => a.startsWith("--style=")) || "--style=").slice(8);
const warn = (title, msg) => console.log(`::warning title=${title}::${msg}`);

if (!KEY) {
  console.log("ℹ️  ZERNIO_API_KEY absent : publication TikTok désactivée.");
  process.exit(0);
}
if (!video || !fs.existsSync(video)) {
  console.error(`❌ Vidéo introuvable : ${video}`);
  process.exit(1);
}

// Légende : celle de la vidéo du jour. Les liens ne sont pas cliquables sur TikTok :
// liens d'articles retirés, lien du site → « lien en bio ».
const captionPath = video.replace(/\.mp4$/, ".txt");
const raw = fs.existsSync(captionPath)
  ? fs.readFileSync(captionPath, "utf8")
  : "🔥 La sélection du jour Goldeals Club";
const caption = raw
  .replace(/\s*(?:👉\s*)?https?:\/\/(www\.)?goldealsclub\.com\/deal\/\S+/gu, "")
  .replace(/^.*goldealsclub\.com\/video\/.*\n?/m, "")
  .replace(/^.*Sur Instagram les liens ne sont pas cliquables.*$/m, "🔗 Tous les articles de cette vidéo : lien en bio (goldealsclub.com/tiktok)")
  // Pas de lien cliquable sur TikTok : adresse à taper, qui rattache la visite à TikTok.
  .replace(/https?:\/\/(www\.)?goldealsclub\.com\/?\S*/g, "goldealsclub.com/tiktok")
  .replace(/\n{3,}/g, "\n\n")
  .trim()
  .slice(0, 2200);

const api = async (method, p, body) => {
  const r = await fetch(`${API}${p}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(data.error || data).slice(0, 300)}`);
  return data;
};

try {
  // 1. Compte TikTok connecté dans Zernio
  let accountId = process.env.ZERNIO_TIKTOK_ACCOUNT_ID;
  let profileId;
  const { accounts = [] } = await api("GET", "/accounts");
  const tiktok = accounts.find((a) => a.platform === "tiktok" && (!accountId || a._id === accountId));
  if (!tiktok) throw new Error("aucun compte TikTok connecté dans Zernio");
  accountId = tiktok._id;
  profileId = tiktok.profileId?._id || tiktok.profileId;

  // 2. Envoi de la vidéo (URL d'envoi signée)
  const { uploadUrl, publicUrl } = await api("POST", "/media/presign", {
    filename: path.basename(video),
    contentType: "video/mp4",
  });
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: fs.readFileSync(video) });
  if (!put.ok) throw new Error(`envoi vidéo → ${put.status}`);

  // 3. Couverture personnalisée (même gabarit que sur Instagram), si disponible
  const coverUrl = await coverPublicUrl(video);

  // 4. Publication immédiate, en public
  const body = {
    content: caption,
    ...(profileId ? { profileId } : {}),
    publishNow: true,
    mediaItems: [{ type: "video", url: publicUrl }],
    platforms: [{ platform: "tiktok", accountId }],
    tiktokSettings: {
      privacy_level: "PUBLIC_TO_EVERYONE",
      allow_comment: true,
      allow_duet: true,
      allow_stitch: true,
      // Liens affiliés (commission sur les ventes de marques tierces) : contenu de marque déclaré.
      commercialContentType: process.env.TIKTOK_COMMERCIAL || "brand_content",
      content_preview_confirmed: true,
      express_consent_given: true,
      media_type: "video",
      video_made_with_ai: false,
      ...(coverUrl ? { video_cover_image_url: coverUrl } : {}),
    },
  };
  let post;
  try {
    post = await api("POST", "/posts", body);
  } catch (e) {
    // Couverture refusée : on republie sans (TikTok choisit l'image).
    if (!coverUrl || !/cover/i.test(e.message)) throw e;
    warn("TikTok", `couverture refusée (${e.message.slice(0, 160)}) : publication sans couverture`);
    delete body.tiktokSettings.video_cover_image_url;
    post = await api("POST", "/posts", body);
  }
  const id = post.post?._id || post._id || "?";
  console.log(`✅ TikTok : vidéo envoyée via Zernio (${style}, post ${id}).`);
} catch (e) {
  warn("TikTok", `Publication TikTok échouée : ${e.message}`);
}
