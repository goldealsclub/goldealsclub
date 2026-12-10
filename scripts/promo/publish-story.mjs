#!/usr/bin/env node
/**
 * Publie la vidéo de présentation en STORY sur la page Facebook et sur le compte
 * Instagram professionnel relié (API Graph de Meta). Une story dure 24 h : le workflow
 * « Vidéo de présentation » la refait et la republie chaque jour avec les offres du jour.
 *
 * Secrets (les mêmes que pour les Reels) : FB_PAGE_ID, FB_PAGE_TOKEN, IG_USER_ID (facultatif).
 * TikTok n'est pas concerné : son API ne permet pas de publier des stories.
 *
 * Usage : node scripts/promo/publish-story.mjs <video.mp4> [--only=facebook|instagram]
 */
import fs from "fs";

const GRAPH = "v23.0";
const PAGE_ID = process.env.FB_PAGE_ID;
const TOKEN = process.env.FB_PAGE_TOKEN;
const args = process.argv.slice(2);
const video = args.find((a) => !a.startsWith("--"));
const only = (args.find((a) => a.startsWith("--only=")) || "").slice(7);
const checkOnly = args.includes("--check");
const RECENT_HOURS = Number(process.env.RECENT_HOURS || 20);

if (!PAGE_ID || !TOKEN) {
  console.log("::warning title=Stories::FB_PAGE_ID / FB_PAGE_TOKEN absents : stories non publiées.");
  process.exit(0);
}
// --check : quels réseaux n'ont pas encore de story récente (moins de RECENT_HOURS) ?
// Sert à ne publier qu'une story par jour malgré plusieurs déclenchements (sécurité).
// En cas de doute (lecture impossible), on considère qu'il faut publier.
if (checkOnly) {
  const since = Date.now() - RECENT_HOURS * 3600 * 1000;
  const needed = [];
  // Seules les stories VIDÉO comptent : les stories photo « Nouveau réel », publiées après
  // chaque réel, ne doivent pas empêcher la story de présentation du jour.
  const estVideo = (st) => !st.media_type || String(st.media_type).toLowerCase() === "video";
  // Résumé lisible dans le journal : nombre de stories par type et âge de la dernière vidéo.
  const resume = (liste, quand) => {
    const types = {};
    for (const st of liste) { const t = String(st.media_type || "?").toLowerCase(); types[t] = (types[t] || 0) + 1; }
    const videos = liste.filter(estVideo).map(quand).filter(Number.isFinite);
    const age = videos.length ? `${((Date.now() - Math.max(...videos)) / 3600000).toFixed(1)} h` : "aucune";
    return `${liste.length} stories (${Object.entries(types).map(([t, n]) => `${t} ×${n}`).join(", ") || "aucune"}), dernière vidéo il y a ${age}`;
  };
  const graphGet = async (q) => {
    const r = await fetch(`https://graph.facebook.com/${GRAPH}/${q}${q.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(TOKEN)}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.error) throw new Error(JSON.stringify(d.error || d).slice(0, 200));
    return d;
  };
  try {
    const d = await graphGet(`${PAGE_ID}/stories?fields=creation_time,status,media_type&limit=25`);
    const quand = (st) => (/^\d+$/.test(String(st.creation_time)) ? Number(st.creation_time) * 1000 : Date.parse(st.creation_time));
    const recent = (d.data || []).filter(estVideo).some((st) => quand(st) >= since);
    console.log(`Facebook : ${resume(d.data || [], quand)} → story vidéo récente ${recent ? "oui" : "non"}`);
    if (!recent) needed.push("facebook");
  } catch (e) { console.log(`Facebook : vérification impossible (${e.message}) → on publie`); needed.push("facebook"); }
  try {
    let igId = process.env.IG_USER_ID;
    if (!igId) igId = (await graphGet(`${PAGE_ID}?fields=instagram_business_account`)).instagram_business_account?.id;
    const d = await graphGet(`${igId}/stories?fields=id,timestamp,media_type&limit=25`);
    const recent = (d.data || []).filter(estVideo).some((st) => Date.parse(st.timestamp) >= since);
    console.log(`Instagram : ${resume(d.data || [], (st) => Date.parse(st.timestamp))} → story vidéo récente ${recent ? "oui" : "non"}`);
    if (!recent) needed.push("instagram");
  } catch (e) { console.log(`Instagram : vérification impossible (${e.message}) → on publie`); needed.push("instagram"); }
  console.log(`À publier : ${needed.join(", ") || "rien (stories du jour déjà en ligne)"}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `networks=${needed.join(",")}\n`);
  process.exit(0);
}

if (!video || !fs.existsSync(video)) {
  console.error(`❌ Vidéo introuvable : ${video}`);
  process.exit(1);
}
const buf = fs.readFileSync(video);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

// Envoi direct du fichier vers les serveurs d'envoi de Meta.
async function upload(uri) {
  const up = await fetch(uri, {
    method: "POST",
    headers: { Authorization: `OAuth ${TOKEN}`, offset: "0", file_size: String(buf.length) },
    body: buf,
  });
  const data = await up.json().catch(() => ({}));
  if (!up.ok || data.success === false || data.error) throw new Error(`envoi → ${JSON.stringify(data)}`);
}

async function storyFacebook() {
  const start = await api("POST", `${PAGE_ID}/video_stories`, { upload_phase: "start" });
  await upload(start.upload_url || `https://rupload.facebook.com/video-upload/${GRAPH}/${start.video_id}`);
  const done = await api("POST", `${PAGE_ID}/video_stories`, { upload_phase: "finish", video_id: start.video_id });
  console.log(`✅ Facebook : story publiée${done.post_id ? ` (${done.post_id})` : ""}.`);
}

async function storyInstagram() {
  let igId = process.env.IG_USER_ID;
  if (!igId) igId = (await api("GET", `${PAGE_ID}?fields=instagram_business_account`)).instagram_business_account?.id;
  if (!igId) throw new Error("aucun compte Instagram professionnel relié à la page Facebook");
  const created = await api("POST", `${igId}/media`, { media_type: "STORIES", upload_type: "resumable" });
  await upload(created.uri || `https://rupload.facebook.com/ig-api-upload/${GRAPH}/${created.id}`);
  // Instagram encode la vidéo : on attend qu'elle soit prête (max ~6 min).
  for (let i = 0; i < 36; i++) {
    await sleep(10000);
    const { status_code } = await api("GET", `${created.id}?fields=status_code`);
    if (status_code === "FINISHED") {
      await api("POST", `${igId}/media_publish`, { creation_id: created.id });
      console.log("✅ Instagram : story publiée.");
      return;
    }
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`traitement Instagram : ${status_code}`);
  }
  throw new Error("traitement Instagram trop long (> 6 min)");
}

const failures = [];
for (const [name, fn] of [["Facebook", storyFacebook], ["Instagram", storyInstagram]]) {
  if (only && !only.split(",").includes(name.toLowerCase())) continue;
  try {
    await fn();
  } catch (e) {
    failures.push(name);
    const expired = /expired|code":190|OAuthException/i.test(e.message);
    console.log(`::error title=Story ${name}::Story ${name} non publiée${expired ? " — JETON META EXPIRÉ : régénérer FB_PAGE_TOKEN" : ""} : ${e.message}`);
  }
}
if (failures.length) process.exit(1);
