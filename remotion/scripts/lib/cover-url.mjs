/**
 * Couverture d'une vidéo : <video>.cover.jpg à côté du .mp4.
 *
 * Instagram et TikTok demandent une URL publique pour la couverture : on l'envoie une
 * fois sur le stockage de Zernio (déjà utilisé pour les vidéos TikTok) et on garde
 * l'adresse dans <video>.cover.jpg.url pour les étapes suivantes du même job.
 * Sans couverture ou sans ZERNIO_API_KEY : null (la plateforme choisit l'image).
 */
import fs from "fs";
import path from "path";

export const coverPath = (video) => {
  const p = video.replace(/\.mp4$/, ".cover.jpg");
  return fs.existsSync(p) ? p : null;
};

export async function coverPublicUrl(video) {
  const cover = coverPath(video);
  return cover ? publicFileUrl(cover) : null;
}

/** Met une image en ligne (stockage Zernio) et renvoie son URL publique ; null en cas d'échec. */
export async function publicFileUrl(file, contentType = "image/jpeg") {
  const cache = `${file}.url`;
  if (fs.existsSync(cache)) return fs.readFileSync(cache, "utf8").trim() || null;
  const KEY = process.env.ZERNIO_API_KEY;
  if (!KEY) return null;
  try {
    const r = await fetch("https://zernio.com/api/v1/media/presign", {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ filename: path.basename(file), contentType }),
    });
    const { uploadUrl, publicUrl } = await r.json();
    if (!r.ok || !uploadUrl || !publicUrl) throw new Error(`presign → ${r.status}`);
    const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: fs.readFileSync(file) });
    if (!put.ok) throw new Error(`envoi → ${put.status}`);
    fs.writeFileSync(cache, publicUrl);
    console.log(`   🖼️  Image en ligne : ${publicUrl}`);
    return publicUrl;
  } catch (e) {
    console.log(`::warning title=Image::${path.basename(file)} non mise en ligne (${e.message})`);
    return null;
  }
}
