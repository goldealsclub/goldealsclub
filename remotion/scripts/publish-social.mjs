#!/usr/bin/env node
/**
 * Publie la vidéo du jour en Reel sur la page Facebook ET sur le compte
 * Instagram professionnel relié à cette page (API Graph de Meta).
 *
 * Secrets GitHub :
 *   FB_PAGE_ID     — identifiant numérique de la page Facebook
 *   FB_PAGE_TOKEN  — jeton d'accès de PAGE, autorisations :
 *                    pages_manage_posts, pages_read_engagement, pages_show_list,
 *                    instagram_basic, instagram_content_publish
 *   IG_USER_ID     — (facultatif) compte Instagram ; sinon lu depuis la page.
 * Sans FB_PAGE_ID / FB_PAGE_TOKEN, le script ne fait rien (sortie 0).
 *
 * Une vidéo par thème et par jour, toutes avec le style zara depuis le 12/12/2026.
 * Un échec sur un réseau n'empêche ni l'autre réseau ni la publication sur le site.
 * Après chaque réel publié : story « Nouveau réel » sur le même réseau (lib/story-annonce.mjs).
 *
 * Usage : node remotion/scripts/publish-social.mjs <video.mp4> --style=adidas [--force] [--only=facebook|instagram]
 */
import fs from "fs";
import { coverPath, coverPublicUrl } from "./lib/cover-url.mjs";
import { storyFacebook, storyInstagram } from "./lib/story-annonce.mjs";

const GRAPH = "v23.0";
const PAGE_ID = process.env.FB_PAGE_ID;
const TOKEN = process.env.FB_PAGE_TOKEN;
const args = process.argv.slice(2);
const video = args.find((a) => !a.startsWith("--"));
const style = (args.find((a) => a.startsWith("--style=")) || "--style=adidas").slice(8);
const only = (args.find((a) => a.startsWith("--only=")) || "").slice(7);
const force = args.includes("--force");

const warn = (title, msg) => console.log(`::warning title=${title}::${msg}`);

if (!PAGE_ID || !TOKEN) {
  console.log("ℹ️  FB_PAGE_ID / FB_PAGE_TOKEN absents : publication Facebook/Instagram désactivée.");
  process.exit(0);
}
if (!video || !fs.existsSync(video)) {
  console.error(`❌ Vidéo introuvable : ${video}`);
  process.exit(1);
}

// Les 3 vidéos du jour (sneakers, vêtements, accessoires) sont toutes publiées.
void force;

const captionPath = video.replace(/\.mp4$/, ".txt");
const caption = (fs.existsSync(captionPath)
  ? fs.readFileSync(captionPath, "utf8")
  : "🔥 La sélection du jour Goldeals Club 👉 https://www.goldealsclub.com")
  // Facebook : lien cliquable vers la page « Vu en vidéo », marqué pour le tableau de bord.
  .replace(/(https?:\/\/www\.goldealsclub\.com\/video\/[a-z]+)(?![?\w])/g, "$1?utm_source=facebook&utm_medium=social&utm_campaign=video");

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

async function publishFacebook() {
  const { video_id } = await api("POST", `${PAGE_ID}/video_reels`, { upload_phase: "start" });
  const buf = fs.readFileSync(video);
  const up = await fetch(`https://rupload.facebook.com/video-upload/${GRAPH}/${video_id}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${TOKEN}`, offset: "0", file_size: String(buf.length) },
    body: buf,
  });
  const upData = await up.json().catch(() => ({}));
  if (!up.ok || !upData.success) throw new Error(`upload → ${JSON.stringify(upData)}`);
  await api("POST", `${PAGE_ID}/video_reels`, { upload_phase: "finish", video_id, video_state: "PUBLISHED", description: caption.replace(/^.*Sur Instagram les liens ne sont pas cliquables.*\n?/m, "") });
  console.log(`✅ Facebook : Reel publié (${style}).`);
  // Couverture personnalisée (facultatif : en cas de refus, Facebook garde son image).
  const cover = coverPath(video);
  if (cover) {
    try {
      const form = new FormData();
      form.append("access_token", TOKEN);
      form.append("is_preferred", "true");
      form.append("source", new Blob([fs.readFileSync(cover)], { type: "image/jpeg" }), "cover.jpg");
      const r = await fetch(`https://graph.facebook.com/${GRAPH}/${video_id}/thumbnails`, { method: "POST", body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) throw new Error(JSON.stringify(d.error || d).slice(0, 200));
      console.log("   🖼️  Facebook : couverture appliquée");
    } catch (e) {
      warn("Couverture Facebook", `couverture non appliquée (${e.message})`);
    }
  }
  // Story « Nouveau réel » pour envoyer les abonnés voir le réel (un échec n'annule pas le réel).
  try { await storyFacebook(video, { pageId: PAGE_ID, token: TOKEN }); }
  catch (e) { warn("Story Facebook", `story « Nouveau réel » non publiée (${e.message})`); }
}

async function publishInstagramUneFois() {
  // URL publique (hébergement du site) si disponible ; sinon envoi direct du fichier
  // à Instagram (upload « resumable »), sans hébergement intermédiaire.
  const urlFile = `${video}.url`;
  const videoUrl = fs.existsSync(urlFile) ? fs.readFileSync(urlFile, "utf8").trim() : null;

  let igId = process.env.IG_USER_ID;
  if (!igId) {
    const page = await api("GET", `${PAGE_ID}?fields=instagram_business_account`);
    igId = page.instagram_business_account?.id;
  }
  if (!igId) throw new Error("aucun compte Instagram professionnel relié à la page Facebook");

  // Les liens ne sont pas cliquables dans une légende Instagram.
  // Instagram : liens non cliquables. Liens d'articles raccourcis, lien du site → « lien en bio ».
const igCaption = caption
  .replace(/^.*goldealsclub\.com\/video\/.*\n?/m, "")
  .replace(/https?:\/\/www\.goldealsclub\.com\/deal\//g, "goldealsclub.com/deal/")
  .replace(/https?:\/\/www\.goldealsclub\.com(?![\w/])/g, "goldealsclub.com (lien en bio)");
  // Déjà publiée aujourd'hui (même première ligne de légende, même jour à Paris) ?
  // Évite les doubles publications lors d'une reprise (06/12/2026 : Meta avait renvoyé une
  // erreur alors que la vidéo accessoires était publiée, et la reprise l'a republiée).
  const premiereLigne = (t) => (t || "").split("\n")[0].trim();
  const jourParis = (d) => new Date(d).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const dejaPubliee = async () => {
    const recents = await api("GET", `${igId}/media?fields=id,caption,timestamp,permalink&limit=15`);
    return (recents.data || []).find((m) => premiereLigne(m.caption) === premiereLigne(igCaption) && jourParis(m.timestamp) === jourParis(Date.now()));
  };
  const existante = await dejaPubliee();
  if (existante) {
    console.log(`ℹ️ Instagram : vidéo déjà publiée aujourd'hui (${existante.permalink}), pas de doublon.`);
    return;
  }
  const coverUrl = await coverPublicUrl(video);
  const cover = coverUrl ? { cover_url: coverUrl } : {};
  // Si Instagram refuse la couverture, on publie quand même avec l'image qu'il choisit.
  const createContainer = async (params) => {
    try {
      return await api("POST", `${igId}/media`, { ...params, ...cover });
    } catch (e) {
      if (!coverUrl) throw e;
      warn("Couverture Instagram", `couverture refusée (${e.message.slice(0, 160)}) : publication sans couverture`);
      return api("POST", `${igId}/media`, params);
    }
  };
  let creationId;
  if (videoUrl) {
    ({ id: creationId } = await createContainer({
      media_type: "REELS", video_url: videoUrl, caption: igCaption, share_to_feed: true,
    }));
  } else {
    const created = await createContainer({
      media_type: "REELS", upload_type: "resumable", caption: igCaption, share_to_feed: true,
    });
    creationId = created.id;
    const buf = fs.readFileSync(video);
    const up = await fetch(created.uri || `https://rupload.facebook.com/ig-api-upload/${GRAPH}/${creationId}`, {
      method: "POST",
      headers: { Authorization: `OAuth ${TOKEN}`, offset: "0", file_size: String(buf.length) },
      body: buf,
    });
    const upData = await up.json().catch(() => ({}));
    if (!up.ok || upData.success === false || upData.error) throw new Error(`envoi direct Instagram → ${JSON.stringify(upData)}`);
    console.log("   📤 Instagram : vidéo envoyée directement (sans URL publique)");
  }

  // Instagram télécharge et encode la vidéo : on attend qu'elle soit prête (max ~6 min).
  for (let i = 0; i < 36; i++) {
    await new Promise((r) => setTimeout(r, 10000));
    const { status_code } = await api("GET", `${creationId}?fields=status_code`);
    if (status_code === "FINISHED") {
      // Erreurs passagères de Meta (« is_transient », code 2) : nouvel essai, jusqu'à 4 fois
      // (06/12/2026 : la vidéo accessoires a échoué sur une erreur passagère).
      for (let essai = 1; ; essai++) {
        try { await api("POST", `${igId}/media_publish`, { creation_id: creationId }); break; }
        catch (e) {
          // Meta peut répondre « erreur » alors que la vidéo est bien publiée : on vérifie avant de réessayer.
          await new Promise((r) => setTimeout(r, 15000));
          const etat = await api("GET", `${creationId}?fields=status_code`).catch(() => ({}));
          if (etat.status_code === "PUBLISHED" || await dejaPubliee().catch(() => null)) break;
          if (essai >= 4 || !/is_transient":true|"code":(1|2|4|-2)\b/.test(e.message)) throw e;
          console.log(`   ⏳ Instagram : erreur passagère de Meta, nouvel essai dans 30 s (${essai}/3)`);
          await new Promise((r) => setTimeout(r, 30000));
        }
      }
      console.log(`✅ Instagram : Reel publié (${style})${coverUrl ? " avec sa couverture" : ""}.`);
      // Story « Nouveau réel » pour envoyer les abonnés voir le réel (un échec n'annule pas le réel).
      try { await storyInstagram(video, { igId, token: TOKEN }); }
      catch (e) { warn("Story Instagram", `story « Nouveau réel » non publiée (${e.message})`); }
      return;
    }
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`traitement Instagram : ${status_code}`);
  }
  throw new Error("traitement Instagram trop long (> 6 min)");
}

// Instagram refuse parfois de traiter la vidéo à l'envoi direct (« ProcessingFailedError »,
// statut ERROR) alors que le même fichier passe au deuxième essai : 17/12 (sneakers),
// 19/12 (vêtements, accessoires) et 20/12 (sneakers) ; republication réussie le 17/12.
// Nouvel essai complet, jusqu'à 3 fois, avec un nouveau conteneur. Chaque essai vérifie
// d'abord que la vidéo n'est pas déjà publiée, donc pas de doublon.
async function publishInstagram() {
  for (let essai = 1; ; essai++) {
    try { return await publishInstagramUneFois(); }
    catch (e) {
      if (essai >= 3 || !/ProcessingFailedError|traitement Instagram : ERROR/.test(e.message)) throw e;
      console.log(`   ⏳ Instagram : vidéo refusée au traitement (${e.message.slice(0, 120)}), nouvel essai dans 60 s (${essai}/2)`);
      await new Promise((r) => setTimeout(r, 60000));
    }
  }
}

const failures = [];
for (const [name, fn] of [["Facebook", publishFacebook], ["Instagram", publishInstagram]]) {
  // --only=instagram, ou une liste : --only=tiktok,instagram (TikTok et Telegram ont leurs propres étapes).
  if (only && only !== "all" && !only.split(",").includes(name.toLowerCase())) continue;
  try {
    await fn();
  } catch (e) {
    failures.push(name);
    // Seul le code 190 (ou « expired ») signale un jeton expiré ; une erreur passagère
    // (is_transient) est aussi de type OAuthException mais n'a rien à voir.
    const expired = /code":190|expired/i.test(e.message) && !/is_transient":true/.test(e.message);
    console.log(`::error title=${name}::Publication ${name} échouée${expired ? " — JETON META EXPIRÉ : régénérer FB_PAGE_TOKEN (jeton de page permanent)" : ""} : ${e.message}`);
  }
}
// Échec visible (croix rouge + e-mail GitHub) au lieu d'un simple avertissement.
if (failures.length) process.exit(1);
