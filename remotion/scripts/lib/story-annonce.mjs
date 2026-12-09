/**
 * Story « Nouveau réel » : image <video>.story.jpg (rendue avec la vidéo, composition
 * Remotion « story-annonce »), publiée en story sur Facebook et Instagram juste après
 * le réel, pour inviter les abonnés à aller le voir.
 *
 * Ce sont des stories PHOTO : la story vidéo de présentation (scripts/promo/publish-story.mjs)
 * ne compte que les stories vidéo pour savoir si elle est déjà passée dans la journée.
 *
 * Un échec ne fait jamais échouer la publication du réel : simple avertissement.
 */
import fs from "fs";
import { publicFileUrl } from "./cover-url.mjs";

const GRAPH = "v23.0";

export const storyPath = (video) => {
  const p = video.replace(/\.mp4$/, ".story.jpg");
  return fs.existsSync(p) ? p : null;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function graph(method, chemin, params, token) {
  const url = `https://graph.facebook.com/${GRAPH}/${chemin}`;
  const r = method === "GET"
    ? await fetch(`${url}${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`)
    : await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...params, access_token: token }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(`${chemin.split("?")[0]} → ${JSON.stringify(data.error || data).slice(0, 300)}`);
  return data;
}

/** Story photo sur la page Facebook : photo envoyée sans publication, puis story. */
export async function storyFacebook(video, { pageId, token }) {
  const image = storyPath(video);
  if (!image) { console.log("ℹ️  Facebook : pas d'image de story pour cette vidéo."); return false; }
  const form = new FormData();
  form.append("access_token", token);
  form.append("published", "false");
  form.append("source", new Blob([fs.readFileSync(image)], { type: "image/jpeg" }), "story.jpg");
  const r = await fetch(`https://graph.facebook.com/${GRAPH}/${pageId}/photos`, { method: "POST", body: form });
  const photo = await r.json().catch(() => ({}));
  if (!r.ok || photo.error || !photo.id) throw new Error(`photos → ${JSON.stringify(photo.error || photo).slice(0, 300)}`);
  const done = await graph("POST", `${pageId}/photo_stories`, { photo_id: photo.id }, token);
  console.log(`📣 Facebook : story « Nouveau réel » publiée${done.post_id ? ` (${done.post_id})` : ""}.`);
  return true;
}

/** Story photo sur Instagram (l'API demande une URL publique pour l'image). */
export async function storyInstagram(video, { igId, token }) {
  const image = storyPath(video);
  if (!image) { console.log("ℹ️  Instagram : pas d'image de story pour cette vidéo."); return false; }
  const url = await publicFileUrl(image);
  if (!url) throw new Error("image de story non mise en ligne (ZERNIO_API_KEY absente ou envoi refusé)");
  const { id } = await graph("POST", `${igId}/media`, { media_type: "STORIES", image_url: url }, token);
  // Une image est prête en quelques secondes ; on attend au plus ~1 min.
  for (let i = 0; i < 12; i++) {
    const { status_code } = await graph("GET", `${id}?fields=status_code`, null, token);
    if (status_code === "FINISHED") break;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`traitement Instagram : ${status_code}`);
    await sleep(5000);
  }
  await graph("POST", `${igId}/media_publish`, { creation_id: id }, token);
  console.log("📣 Instagram : story « Nouveau réel » publiée.");
  return true;
}
