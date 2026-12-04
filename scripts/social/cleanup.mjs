#!/usr/bin/env node
/**
 * Inventaire (et, sur demande explicite, suppression) des vidéos publiées sur la page
 * Facebook et le compte Instagram, pour ne garder que celles publiées avec une couverture
 * personnalisée (à partir de CUTOFF). TikTok : liste des vidéos envoyées via Zernio
 * (l'API de TikTok ne permet pas de les supprimer).
 *
 * Par défaut : liste seulement, rien n'est supprimé.
 * Suppression : MODE=supprimer ET CONFIRM=SUPPRIMER.
 *
 * Env : FB_PAGE_ID, FB_PAGE_TOKEN, IG_USER_ID (facultatif), ZERNIO_API_KEY (facultatif),
 *       CUTOFF (ISO, défaut 2026-12-04T02:30:00Z), MODE, CONFIRM, GITHUB_STEP_SUMMARY
 */
import fs from "fs";

const GRAPH = "v23.0";
const PAGE_ID = process.env.FB_PAGE_ID;
const TOKEN = process.env.FB_PAGE_TOKEN;
const CUTOFF = new Date(process.env.CUTOFF || "2026-12-04T02:30:00Z");
const DELETE = process.env.MODE === "supprimer" && process.env.CONFIRM === "SUPPRIMER";
// Légendes à garder quoi qu'il arrive (par défaut : la vidéo de présentation).
const KEEP = new RegExp(process.env.KEEP_REGEX || "Toutes les promos sneakers & streetwear au même endroit", "i");
// Vidéos Facebook sans texte de moins de 48 h : ce sont les stories du jour, on n'y touche pas.
const storyWindow = Date.now() - 48 * 3600 * 1000;
const short = (t) => (t || "(sans texte)").replace(/\s+/g, " ").slice(0, 60);
const listing = [];
const summary = [];
const say = (l = "") => { console.log(l); summary.push(l); };

const graph = async (pathQ, method = "GET") => {
  const url = `https://graph.facebook.com/${GRAPH}/${pathQ}${pathQ.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(TOKEN)}`;
  const r = await fetch(url, { method });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(JSON.stringify(d.error || d).slice(0, 300));
  return d;
};
const pageAll = async (first) => {
  const out = [];
  let d = await graph(first);
  for (;;) {
    out.push(...(d.data || []));
    const next = d.paging?.next;
    if (!next || out.length > 2000) break;
    const r = await fetch(next);
    d = await r.json();
    if (d.error) throw new Error(JSON.stringify(d.error).slice(0, 300));
  }
  return out;
};
const day = (iso) => (iso || "").slice(0, 10);
const range = (items, key) => items.length ? `${day(items[items.length - 1][key])} → ${day(items[0][key])}` : "—";

say(`## Vidéos sur les réseaux (couvertures à partir du ${CUTOFF.toISOString()})`);
say(DELETE ? "**Mode : SUPPRESSION**" : "Mode : inventaire seulement (rien n'est supprimé)");
say();

// ---------- Facebook ----------
let fbToDelete = [];
try {
  const reels = await pageAll(`${PAGE_ID}/video_reels?fields=id,created_time,description&limit=100`);
  const videos = await pageAll(`${PAGE_ID}/videos?fields=id,created_time,description&limit=100`);
  const all = new Map();
  for (const v of [...reels, ...videos]) all.set(v.id, v);
  const items = [...all.values()].sort((a, b) => b.created_time.localeCompare(a.created_time));
  const keep = items.filter((v) => new Date(v.created_time) >= CUTOFF);
  const older = items.filter((v) => new Date(v.created_time) < CUTOFF);
  const kept = older.filter((v) => KEEP.test(v.description || "") || (!v.description && new Date(v.created_time) >= storyWindow));
  fbToDelete = older.filter((v) => !kept.includes(v));
  say(`### Facebook : ${items.length} vidéos`);
  say(`- à garder (avec couverture) : ${keep.length} (${range(keep, "created_time")})`);
  say(`- gardées aussi (présentation, stories du jour) : ${kept.length}`);
  say(`- à supprimer : ${fbToDelete.length} (${range(fbToDelete, "created_time")})`);
  for (const v of fbToDelete) listing.push(`| Facebook | ${v.created_time.slice(0, 16)} | ${short(v.description)} | ${v.id} |`);
} catch (e) { say(`### Facebook : lecture impossible — ${e.message}`); }

// ---------- Instagram ----------
let igToDelete = [];
let igId = process.env.IG_USER_ID;
try {
  if (!igId) igId = (await graph(`${PAGE_ID}?fields=instagram_business_account`)).instagram_business_account?.id;
  const media = await pageAll(`${igId}/media?fields=id,timestamp,media_type,media_product_type,permalink,caption&limit=100`);
  media.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const videos = media.filter((m) => m.media_type === "VIDEO");
  const keep = videos.filter((m) => new Date(m.timestamp) >= CUTOFF);
  const older = videos.filter((m) => new Date(m.timestamp) < CUTOFF);
  const kept = older.filter((m) => KEEP.test(m.caption || ""));
  igToDelete = older.filter((m) => !kept.includes(m));
  say();
  say(`### Instagram : ${media.length} publications dont ${videos.length} vidéos`);
  say(`- à garder (avec couverture) : ${keep.length} (${range(keep, "timestamp")})`);
  say(`- gardées aussi (présentation) : ${kept.length}`);
  say(`- à supprimer : ${igToDelete.length} (${range(igToDelete, "timestamp")})`);
  for (const m of igToDelete) listing.push(`| Instagram | ${m.timestamp.slice(0, 16)} | ${short(m.caption)} | ${m.permalink} |`);
  const others = media.length - videos.length;
  if (others) say(`- autres publications (photos, carrousels) non concernées : ${others}`);
} catch (e) { say(`### Instagram : lecture impossible — ${e.message}`); }

// Droits du jeton (la suppression Instagram demande instagram_manage_contents)
let igCanDelete = false;
try {
  const dbg = await graph(`debug_token?input_token=${encodeURIComponent(TOKEN)}`);
  const scopes = dbg.data?.scopes || [];
  say();
  say(`Droits du jeton Meta : ${scopes.join(", ") || "inconnus"}`);
  igCanDelete = scopes.includes("instagram_manage_contents");
  say(`- suppression Instagram possible : ${igCanDelete ? "oui" : "NON (droit instagram_manage_contents manquant)"}`);
} catch (e) { say(`Droits du jeton : non lisibles (${e.message.slice(0, 120)})`); }

// ---------- TikTok (via Zernio) ----------
if (process.env.ZERNIO_API_KEY) {
  try {
    const r = await fetch("https://zernio.com/api/v1/posts?platform=tiktok&limit=100", { headers: { Authorization: `Bearer ${process.env.ZERNIO_API_KEY}` } });
    const d = await r.json();
    const posts = (d.posts || d.data || []).map((p) => ({ id: p._id || p.id, at: p.publishedAt || p.createdAt, status: p.status }))
      .sort((a, b) => (b.at || "").localeCompare(a.at || ""));
    const keep = posts.filter((p) => new Date(p.at) >= CUTOFF);
    const old = posts.filter((p) => new Date(p.at) < CUTOFF);
    say();
    say(`### TikTok (vidéos envoyées par Zernio) : ${posts.length}`);
    say(`- avec couverture : ${keep.length} (${range(keep, "at")})`);
    say(`- sans couverture : ${old.length} (${range(old, "at")}) — à supprimer à la main ou via le navigateur (pas d'API)`);
  } catch (e) { say(`### TikTok : lecture impossible — ${e.message}`); }
}

// ---------- Suppression ----------
if (DELETE) {
  say();
  say("### Suppression");
  let ok = 0, ko = 0;
  for (const v of fbToDelete) {
    try { await graph(v.id, "DELETE"); ok++; } catch (e) { ko++; if (ko <= 3) say(`- Facebook ${v.id} : ${e.message.slice(0, 160)}`); }
    await new Promise((r) => setTimeout(r, 400));
  }
  say(`- Facebook : ${ok} supprimées, ${ko} échecs`);
  ok = 0; ko = 0;
  if (!igCanDelete && igToDelete.length) say(`- Instagram : non supprimées par l'API (droit manquant) — ${igToDelete.length} à supprimer dans l'appli ou le navigateur`);
  for (const m of igCanDelete ? igToDelete : []) {
    try { await graph(m.id, "DELETE"); ok++; } catch (e) { ko++; if (ko <= 3) say(`- Instagram ${m.id} : ${e.message.slice(0, 160)}`); }
    await new Promise((r) => setTimeout(r, 400));
  }
  if (igCanDelete) say(`- Instagram : ${ok} supprimées, ${ko} échecs`);
}

if (listing.length) {
  say();
  say("### Détail de ce qui serait supprimé");
  say("| Réseau | Date (UTC) | Texte | Identifiant / lien |");
  say("|---|---|---|---|");
  listing.forEach((l) => say(l));
}
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
