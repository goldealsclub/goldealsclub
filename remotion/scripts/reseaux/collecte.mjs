#!/usr/bin/env node
/**
 * Collecte des statistiques des réseaux sociaux pour le tableau de bord /admin.
 *
 *   node remotion/scripts/reseaux/collecte.mjs <reseaux.json>
 *
 * Met à jour le fichier (créé s'il n'existe pas) avec :
 *  - abonnes : un relevé par collecte (Facebook, Instagram, TikTok, YouTube, Telegram) ;
 *  - publications : chaque vidéo publiée, avec ses compteurs à jour (vues, j'aime,
 *    commentaires, partages, enregistrements) ;
 *  - sante : état des accès (jeton Meta, comptes Zernio, bot Telegram) et permissions manquantes.
 *
 * Seuls des chiffres publics sont conservés (abonnés, vues, j'aime…) : le fichier est
 * rangé dans la branche publique « data-reseaux ». Aucune donnée privée (portée,
 * audience, revenus) n'y figure.
 *
 * Sources :
 *  - Facebook, Instagram : API Graph de Meta (FB_PAGE_ID, FB_PAGE_TOKEN). Les vues ne sont
 *    pas lisibles sans les permissions read_insights / instagram_manage_insights.
 *  - TikTok, YouTube : API Zernio (ZERNIO_API_KEY), qui publie ces vidéos.
 *  - Telegram : bot (abonnés) et page publique t.me/s/goldealsclub (vues par message).
 */
import fs from "fs";

const GRAPH = "https://graph.facebook.com/v23.0";
const { FB_PAGE_ID, FB_PAGE_TOKEN, ZERNIO_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
const CANAL_TELEGRAM = "goldealsclub";
const RETENTION_JOURS = 420;
const chemin = process.argv[2];
if (!chemin) { console.error("usage : collecte.mjs <reseaux.json>"); process.exit(1); }

const maintenant = new Date();
const doc = fs.existsSync(chemin) ? JSON.parse(fs.readFileSync(chemin, "utf8")) : { version: 1, abonnes: [], publications: [] };
const erreurs = [];
const sante = { collecte: maintenant.toISOString(), meta: null, zernio: [], telegram: null, permissionsManquantes: [] };

/** Thème de la vidéo, lu dans la première ligne de la légende. */
function theme(texte) {
  if (/p[ée]pite du jour/i.test(texte || "")) return "pepite";
  const m = /s[ée]lection\s+(sneakers|v[êe]tements|accessoires|enfants)\s+du jour/i.exec(texte || "");
  return m ? m[1].toLowerCase().replace("ê", "e") : null;
}
const premiereLigne = (t) => (t || "").split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("🔗")) || "";

async function graph(chemin, params = {}) {
  const u = new URL(`${GRAPH}/${chemin}`);
  u.searchParams.set("access_token", FB_PAGE_TOKEN);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j;
}
async function zernio(chemin) {
  const r = await fetch(`https://zernio.com/api/v1${chemin}`, { headers: { Authorization: `Bearer ${ZERNIO_API_KEY}` }, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}
async function etape(nom, fn) {
  try { return await fn(); } catch (e) { erreurs.push(`${nom} : ${e.message}`); console.log(`::warning::${nom} : ${e.message}`); return null; }
}

const abonnes = {};
const publications = [];
const pub = (p) => publications.push({ maj: maintenant.toISOString(), ...p, theme: theme(p.legende), titre: premiereLigne(p.legende).replace(/^🔥\s*/, "").slice(0, 90), legende: undefined });

// ---------------- Meta (Facebook + Instagram) ----------------
if (FB_PAGE_ID && FB_PAGE_TOKEN) {
  await etape("Jeton Meta", async () => {
    const d = (await graph("debug_token", { input_token: FB_PAGE_TOKEN })).data || {};
    sante.meta = {
      valide: !!d.is_valid,
      expire: d.expires_at ? new Date(d.expires_at * 1000).toISOString() : null, // 0 = jeton de page permanent
      accesDonneesJusquau: d.data_access_expires_at ? new Date(d.data_access_expires_at * 1000).toISOString() : null,
      permissions: d.scopes || [],
    };
    if (!sante.meta.permissions.includes("read_insights")) sante.permissionsManquantes.push({ reseau: "facebook", permission: "read_insights", effet: "vues des Reels Facebook" });
    if (!sante.meta.permissions.includes("instagram_manage_insights")) sante.permissionsManquantes.push({ reseau: "instagram", permission: "instagram_manage_insights", effet: "vues des Reels Instagram" });
  });
  const page = await etape("Page Facebook", () => graph(FB_PAGE_ID, { fields: "followers_count,fan_count,instagram_business_account" }));
  if (page) abonnes.facebook = page.followers_count ?? page.fan_count ?? null;
  await etape("Reels Facebook", async () => {
    let url = `${FB_PAGE_ID}/video_reels`, params = { fields: "id,created_time,description,permalink_url,likes.summary(true).limit(0),comments.summary(true).limit(0)", limit: "50" };
    for (let n = 0; n < 6 && url; n++) {
      const r = await graph(url, params);
      for (const v of r.data || []) pub({
        reseau: "facebook", id: v.id, date: new Date(v.created_time).toISOString(), legende: v.description,
        lien: v.permalink_url ? `https://www.facebook.com${v.permalink_url}` : null,
        vues: null, likes: v.likes?.summary?.total_count ?? null, commentaires: v.comments?.summary?.total_count ?? null, partages: null, enregistrements: null,
      });
      const after = r.paging?.cursors?.after;
      if (!r.paging?.next || !after) break;
      params = { ...params, after };
    }
  });
  const igId = page?.instagram_business_account?.id;
  if (igId) {
    const compte = await etape("Compte Instagram", () => graph(igId, { fields: "followers_count,media_count" }));
    if (compte) abonnes.instagram = compte.followers_count ?? null;
    await etape("Reels Instagram", async () => {
      let params = { fields: "id,timestamp,caption,permalink,like_count,comments_count,media_product_type", limit: "50" };
      for (let n = 0; n < 6; n++) {
        const r = await graph(`${igId}/media`, params);
        for (const m of r.data || []) pub({
          reseau: "instagram", id: m.id, date: new Date(m.timestamp).toISOString(), legende: m.caption, lien: m.permalink,
          vues: null, likes: m.like_count ?? null, commentaires: m.comments_count ?? null, partages: null, enregistrements: null,
        });
        const after = r.paging?.cursors?.after;
        if (!r.paging?.next || !after) break;
        params = { ...params, after };
      }
    });
  }
}

// ---------------- TikTok + YouTube (Zernio) ----------------
if (ZERNIO_API_KEY) {
  const comptes = await etape("Comptes Zernio", () => zernio("/accounts"));
  for (const c of comptes?.accounts || []) {
    if (["tiktok", "youtube"].includes(c.platform)) {
      abonnes[c.platform] = c.followersCount ?? null;
      sante.zernio.push({ reseau: c.platform, actif: !!c.isActive, compte: c.username });
    }
  }
  await etape("Statistiques Zernio", async () => {
    // Sans filtre, Zernio ne renvoie qu'un réseau : on interroge chacun.
    for (const reseau of ["tiktok", "youtube"]) for (let page = 1; page <= 20; page++) {
      const r = await zernio(`/analytics?platform=${reseau}&limit=100&page=${page}`);
      for (const p of r.posts || []) {
        const plateformes = p.platforms?.length ? p.platforms : [{ platform: p.platform, platformPostId: p.platformPostId, platformPostUrl: p.platformPostUrl, analytics: p.analytics }];
        for (const pl of plateformes) {
          if (!["tiktok", "youtube"].includes(pl.platform)) continue;
          const a = pl.analytics || {};
          const id = pl.platformPostId || (pl.platformPostUrl || "").match(/video\/(\d+)|v=([\w-]+)/)?.slice(1).find(Boolean) || p._id;
          pub({
            reseau: pl.platform, id: String(id), date: new Date(p.publishedAt || p.scheduledFor).toISOString(), legende: p.content,
            lien: (pl.platformPostUrl || p.platformPostUrl || "").split("?")[0].replace("/***/", "/@goldealsclub/") || null,
            vues: a.views ?? null, likes: a.likes ?? null, commentaires: a.comments ?? null, partages: a.shares ?? null, enregistrements: a.saves ?? null,
          });
        }
      }
      if (page >= (r.pagination?.pages || 1)) break;
    }
  });
}

// ---------------- Telegram ----------------
if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
  await etape("Abonnés Telegram", async () => {
    const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getChatMemberCount?chat_id=${encodeURIComponent(TELEGRAM_CHAT_ID)}`).then((x) => x.json());
    if (!r.ok) throw new Error(r.description || "refus Telegram");
    abonnes.telegram = r.result;
    sante.telegram = { valide: true };
  });
}
await etape("Messages Telegram", async () => {
  // Page publique du canal : 20 messages par page, on remonte jusqu'à 10 pages.
  const nombre = (s) => { const m = /([\d.,]+)\s*([KM])?/i.exec(s || ""); if (!m) return null; const n = parseFloat(m[1].replace(",", ".")); return Math.round(n * (m[2]?.toUpperCase() === "M" ? 1e6 : m[2] ? 1e3 : 1)); };
  let avant = "";
  for (let n = 0; n < 10; n++) {
    const html = await fetch(`https://t.me/s/${CANAL_TELEGRAM}${avant ? `?before=${avant}` : ""}`, { signal: AbortSignal.timeout(30000) }).then((x) => x.text());
    const blocs = html.split('class="tgme_widget_message_wrap').slice(1);
    if (!blocs.length) break;
    let plusPetit = Infinity;
    for (const b of blocs) {
      const num = +((/data-post="[^/]+\/(\d+)"/.exec(b) || [])[1] || 0);
      if (!num) continue;
      plusPetit = Math.min(plusPetit, num);
      if (!/tgme_widget_message_video|message_video_player/.test(b)) continue; // vidéos seulement
      const texte = ((/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/.exec(b) || [])[1] || "").replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
      const date = (/<time[^>]*datetime="([^"]+)"/.exec(b) || [])[1];
      pub({
        reseau: "telegram", id: String(num), date: date ? new Date(date).toISOString() : null, legende: texte, lien: `https://t.me/${CANAL_TELEGRAM}/${num}`,
        vues: nombre((/tgme_widget_message_views">([^<]+)</.exec(b) || [])[1]), likes: null, commentaires: null, partages: null, enregistrements: null,
      });
    }
    if (!isFinite(plusPetit) || plusPetit <= 1) break;
    avant = String(plusPetit);
  }
});

// ---------------- Fusion avec l'historique ----------------
// Abonnés : un relevé par collecte, au plus un par heure.
const heure = maintenant.toISOString().slice(0, 13);
doc.abonnes = (doc.abonnes || []).filter((r) => r.t.slice(0, 13) !== heure);
if (Object.keys(abonnes).length) doc.abonnes.push({ t: maintenant.toISOString(), ...abonnes });

// Publications : dernière valeur connue ; une publication absente du relevé est conservée
// (supprimée du réseau ou hors des pages lues) avec ses derniers chiffres.
const parCle = new Map((doc.publications || []).map((p) => [`${p.reseau}:${p.id}`, p]));
const vuesCeRelevé = new Set();
for (const p of publications) {
  if (!p.date) continue;
  const cle = `${p.reseau}:${p.id}`;
  vuesCeRelevé.add(cle);
  parCle.set(cle, { ...parCle.get(cle), ...p, enLigne: true });
}
// Une publication récente (moins de 7 jours) absente d'une liste complète = retirée du réseau.
const reseauxLus = new Set(publications.map((p) => p.reseau));
for (const [cle, p] of parCle) {
  if (!vuesCeRelevé.has(cle) && reseauxLus.has(p.reseau) && Date.now() - Date.parse(p.date) < 7 * 86400000) p.enLigne = false;
}
const limite = Date.now() - RETENTION_JOURS * 86400000;
doc.publications = [...parCle.values()].filter((p) => Date.parse(p.date) >= limite).sort((a, b) => b.date.localeCompare(a.date));
doc.abonnes = doc.abonnes.filter((r) => Date.parse(r.t) >= limite);
doc.maj = maintenant.toISOString();
doc.sante = { ...sante, erreurs };
fs.writeFileSync(chemin, JSON.stringify(doc));
console.log(`Abonnés : ${JSON.stringify(abonnes)}`);
console.log(`Publications relevées : ${publications.length} (${[...reseauxLus].join(", ")}) ; historique : ${doc.publications.length}`);
if (erreurs.length) console.log(`::warning::${erreurs.length} source(s) en erreur`);
