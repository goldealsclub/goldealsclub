#!/usr/bin/env node
/**
 * Publie la vidéo du jour en YouTube Short via Zernio (service validé par YouTube :
 * nos propres envois par l'API YouTube resteraient bloqués en privé sans audit).
 *
 * S'active tout seul dès qu'une chaîne YouTube est connectée dans Zernio ;
 * sinon ne fait rien (sortie 0). Un échec n'arrête jamais les autres réseaux.
 *
 * Secrets GitHub :
 *   ZERNIO_API_KEY              — clé API Zernio (déjà utilisée pour TikTok)
 *   ZERNIO_YOUTUBE_ACCOUNT_ID   — (facultatif) chaîne à utiliser ; sinon la première chaîne YouTube connectée
 *
 * Usage : node remotion/scripts/publish-youtube.mjs <video.mp4> --style=adidas
 */
import { coverPublicUrl } from "./lib/cover-url.mjs";
import fs from "fs";
import path from "path";

const API = "https://zernio.com/api/v1";
const KEY = process.env.ZERNIO_API_KEY;
const args = process.argv.slice(2);
const video = args.find((a) => !a.startsWith("--"));
const style = (args.find((a) => a.startsWith("--style=")) || "--style=").slice(8);
const warn = (msg) => console.log(`::warning title=YouTube::${msg}`);

if (!KEY) {
  console.log("ℹ️  ZERNIO_API_KEY absent : publication YouTube désactivée.");
  process.exit(0);
}
if (!video || !fs.existsSync(video)) {
  console.error(`❌ Vidéo introuvable : ${video}`);
  process.exit(1);
}

const captionPath = video.replace(/\.mp4$/, ".txt");
const raw = fs.existsSync(captionPath) ? fs.readFileSync(captionPath, "utf8") : "🔥 La sélection du jour Goldeals Club";
const firstLine = raw.split("\n").find((l) => l.trim()) || "La sélection du jour Goldeals Club";
// Titre : première ligne de la légende, sans emoji, ≤ 100 caractères.
const title = (firstLine.replace(/[^\p{L}\p{N}\s'’:,.!?%€&-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 90) + " #shorts").trim();
// Les liens ne sont pas cliquables dans les Shorts (règle YouTube) : on renvoie vers le
// lien cliquable du profil de la chaîne, et on garde les adresses en clair.
const description = ("🔗 Lien cliquable sur la page de la chaîne Goldeals Club → goldealsclub.com/youtube\n\n" + raw)
  .replace(/^.*goldealsclub\.com\/video\/.*\n?/m, "")
  .replace(/^.*Sur Instagram les liens ne sont pas cliquables.*$/m, "🔗 Tous les articles de cette vidéo : goldealsclub.com/youtube (lien sur la page de la chaîne)")
  .concat("\n\nLiens affiliés : Goldeals Club peut toucher une commission sur tes achats, sans surcoût pour toi.")
  .replace(/\n{3,}/g, "\n\n")
  .trim()
  .slice(0, 4900);
const tags = [...new Set((raw.match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.slice(1)))]
  .concat(["goldeals club", "bons plans", "promo"])
  .filter((t) => t.length <= 100)
  .reduce((acc, t) => (acc.join("").length + t.length < 450 ? [...acc, t] : acc), []);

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
  const wanted = process.env.ZERNIO_YOUTUBE_ACCOUNT_ID;
  const { accounts = [] } = await api("GET", "/accounts");
  const yt = accounts.find((a) => a.platform === "youtube" && (!wanted || a._id === wanted));
  if (!yt) {
    console.log("ℹ️  Aucune chaîne YouTube connectée dans Zernio : publication YouTube en attente.");
    process.exit(0);
  }
  const accountId = yt._id;
  const profileId = yt.profileId?._id || yt.profileId;

  const { uploadUrl, publicUrl } = await api("POST", "/media/presign", { filename: path.basename(video), contentType: "video/mp4" });
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: fs.readFileSync(video) });
  if (!put.ok) throw new Error(`envoi vidéo → ${put.status}`);

  const coverUrl = await coverPublicUrl(video);
  const body = {
    content: description,
    tags,
    ...(profileId ? { profileId } : {}),
    publishNow: true,
    mediaItems: [{ type: "video", url: publicUrl, ...(coverUrl ? { thumbnail: coverUrl } : {}) }],
    platforms: [{
      platform: "youtube",
      accountId,
      platformSpecificData: { title, visibility: "public", categoryId: "26", madeForKids: false },
    }],
  };
  let post;
  try {
    post = await api("POST", "/posts", body);
  } catch (e) {
    // Miniature refusée (Shorts, chaîne non vérifiée…) : on republie sans.
    if (!coverUrl || !/thumbnail|cover/i.test(e.message)) throw e;
    warn(`miniature refusée (${e.message.slice(0, 160)}) : publication sans miniature`);
    delete body.mediaItems[0].thumbnail;
    post = await api("POST", "/posts", body);
  }
  const id = post.post?._id || post._id || "?";
  console.log(`✅ YouTube : Short envoyé via Zernio (${style}, post ${id}) — « ${title} ».`);
} catch (e) {
  warn(`Publication YouTube échouée : ${e.message}`);
}
