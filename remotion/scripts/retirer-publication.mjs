#!/usr/bin/env node
/**
 * Lister ou retirer des publications vidéo (incident qualité).
 *   node scripts/retirer-publication.mjs --lister=AAAA-MM-JJ
 *   node scripts/retirer-publication.mjs --supprimer=fb:ID,ig:ID,zernio:ID,tg:NUMERO
 * Variables : FB_PAGE_ID, FB_PAGE_TOKEN, IG_USER_ID, ZERNIO_API_KEY.
 * La suppression est définitive : elle n'est lancée qu'à la demande explicite du propriétaire.
 */
const GRAPH = "https://graph.facebook.com/v23.0";
const { FB_PAGE_ID, FB_PAGE_TOKEN, ZERNIO_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
let IG_USER_ID = process.env.IG_USER_ID;
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || "").split("=").slice(1).join("=");
const note = (m) => console.log(`::notice::${m.replace(/\n/g, " ").slice(0, 900)}`);

async function graph(method, chemin, params = {}) {
  const u = new URL(`${GRAPH}/${chemin}`);
  u.searchParams.set("access_token", FB_PAGE_TOKEN);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { method });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}
async function zernio(method, chemin, corps) {
  const r = await fetch(`https://zernio.com/api/v1${chemin}`, { method, headers: { Authorization: `Bearer ${ZERNIO_API_KEY}`, ...(corps ? { "Content-Type": "application/json" } : {}) }, ...(corps ? { body: JSON.stringify(corps) } : {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || j.message || `HTTP ${r.status}`);
  return j;
}

const jour = arg("lister");
if (jour) {
  const depuis = Math.floor(Date.parse(`${jour}T00:00:00+01:00`) / 1000);
  try {
    const v = await graph("GET", `${FB_PAGE_ID}/videos`, { fields: "id,created_time,description,permalink_url", since: String(depuis), limit: "50" });
    for (const x of v.data || []) note(`FB ${x.id} ${x.created_time} ${(x.description || "").slice(0, 70)} https://facebook.com${x.permalink_url || ""}`);
  } catch (e) { note(`FB liste impossible : ${e.message}`); }
  try {
    if (!IG_USER_ID) IG_USER_ID = (await graph("GET", FB_PAGE_ID, { fields: "instagram_business_account" })).instagram_business_account?.id;
    const m = await graph("GET", `${IG_USER_ID}/media`, { fields: "id,timestamp,caption,permalink,media_type,media_product_type", limit: "50" });
    note(`IG : ${(m.data || []).length} publications lues, la plus récente ${m.data?.[0]?.timestamp}`);
    for (const x of (m.data || []).filter((x) => Date.parse(x.timestamp) / 1000 >= depuis)) note(`IG ${x.id} ${x.timestamp} ${x.media_product_type} ${(x.caption || "").slice(0, 60)} ${x.permalink}`);
  } catch (e) { note(`IG liste impossible : ${e.message}`); }
  if (ZERNIO_API_KEY) {
    try {
      const p = await zernio("GET", "/posts?limit=40");
      const posts = p.posts || p.data || p.items || p;
      note(`Zernio : réponse ${Array.isArray(posts) ? posts.length + " publications" : "clés " + Object.keys(p).join(",")}`);
      for (const x of (Array.isArray(posts) ? posts : []).filter((x) => Date.parse(x.createdAt || x.publishedAt || x.scheduledFor || 0) / 1000 >= depuis))
        note(`ZERNIO ${x._id} ${x.createdAt} ${(x.platforms || []).map((y) => `${y.platform}:${y.status}${y.platformPostUrl ? " " + y.platformPostUrl : ""}`).join(" ")} ${(x.content || "").slice(0, 50)}`);
    } catch (e) { note(`Zernio liste impossible : ${e.message}`); }
  }
}

const sup = arg("supprimer");
if (sup) {
  for (const item of sup.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [res, id] = item.split(":");
    try {
      if (res === "fb" || res === "ig") await graph("DELETE", id);
      else if (res === "zernio") note(`Zernio ${id} : ${JSON.stringify(await zernio("DELETE", `/posts/${id}`)).slice(0, 300)}`);
      else if (res === "depublier") note(`Zernio ${id} dépublié : ${JSON.stringify(await zernio("POST", `/posts/${id}/unpublish`, { platform: "youtube" })).slice(0, 300)}`);
      else if (res === "tg") {
        const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/deleteMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, message_id: Number(id) }) });
        const j = await r.json(); if (!j.ok) throw new Error(j.description || "refus Telegram");
      }
      else throw new Error("réseau inconnu");
      note(`Supprimé : ${item}`);
    } catch (e) { note(`Échec suppression ${item} : ${e.message}`); }
  }
}
