// Données du tableau de bord /admin — fonction Vercel protégée par mot de passe.
//
// Le dépôt GitHub est public : aucune donnée sensible (commissions, ventes) n'y est
// stockée. Elles sont lues ici, à la demande, dans l'API Awin.
//
// Variables d'environnement Vercel (à créer par le propriétaire du site) :
//   ADMIN_PASSWORD   mot de passe du tableau de bord
//   AWIN_API_TOKEN   jeton API éditeur Awin (Awin > Outils > API Credentials)
//   AWIN_PUBLISHER_ID (facultatif, 2806680 par défaut)
//
// Sources :
//   - Awin : clics, ventes, chiffre d'affaires et commissions par partenaire
//   - GitHub (dépôt public) : publications vidéo et fabrication du catalogue
//   - /stats.json et /deals.json du site : catalogue (recalculés chaque nuit)

import { autorise } from "./_lib/auth.js";
import { resoudre, jourParis } from "./_lib/periodes.js";
import { awinData } from "./_lib/awin.js";

const SITE = "https://www.goldealsclub.com";
const REPO = "goldealsclub/goldealsclub";

let cache = { at: 0, key: "", data: null };
const CACHE_MS = 10 * 60 * 1000;


async function getJson(url, opts = {}, timeoutMs = 20000) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// ---------- Vidéos (GitHub Actions, dépôt public) ----------
// GitHub limite les appels anonymes à 60 par heure : les vidéos sont mises en
// cache 1 h (elles ne changent qu'une fois par jour). GITHUB_TOKEN facultatif.
const GH = { Accept: "application/vnd.github+json", "User-Agent": "goldealsclub-admin", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
let cacheVideos = { at: 0, data: null };

async function videosData() {
  if (cacheVideos.data && Date.now() - cacheVideos.at < 60 * 60 * 1000) return cacheVideos.data;
  const data = await videosDataBrut();
  if (data.disponible) cacheVideos = { at: Date.now(), data };
  return data;
}

async function videosDataBrut() {
  try {
    // Des dizaines de passages par jour (la plupart arrêtés par la garde) : on lit toutes les
    // pages des 7 derniers jours, et pas seulement les derniers passages.
    const depuis = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const runs = [];
    for (let page = 1; page <= 5; page++) {
      const lot = (await getJson(`https://api.github.com/repos/${REPO}/actions/workflows/daily-tiktok-video.yml/runs?per_page=100&page=${page}&created=%3E%3D${depuis}`, {
        headers: GH,
      })).workflow_runs || [];
      runs.push(...lot);
      if (lot.length < 100) break;
    }
    // Plusieurs passages par jour sont possibles, mais la garde n'en laisse
    // publier qu'un : pour chaque jour (heure de Paris), on retient le passage
    // qui a réellement généré des vidéos (le plus de publications réussies).
    const parJour = new Map();
    for (const r of runs) {
      if (r.status !== "completed" || r.conclusion === "cancelled") continue;
      const jour = new Date(r.created_at).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
      if (!parJour.has(jour)) parJour.set(jour, []);
      parJour.get(jour).push(r);
    }
    const detail = [];
    // 100 passages : la plupart sont arrêtés par la garde, il en faut beaucoup pour couvrir 7 jours.
    for (const [jour, liste] of [...parJour.entries()].slice(0, 7)) {
      let meilleur = null;
      // Du plus ancien au plus récent : la publication du jour est en général le premier passage.
      for (const r of [...liste].reverse().slice(0, 6)) {
        const jobs = (await getJson(`https://api.github.com/repos/${REPO}/actions/runs/${r.id}/jobs?per_page=30`, {
          headers: GH,
        })).jobs || [];
        const gen = jobs.filter((j) => /^generate/.test(j.name) && j.conclusion !== "skipped");
        if (!gen.length) continue; // passage arrêté par la garde « une publication par jour »
        const themes = gen.map((j) => {
          const pub = (j.steps || []).find((s) => /Facebook/.test(s.name));
          return { theme: (j.name.match(/\(([^)]+)\)/) || [])[1] || j.name, publiee: pub?.conclusion === "success" };
        });
        const n = themes.filter((t) => t.publiee).length;
        if (!meilleur || n > meilleur.publiees) meilleur = { jour, publiees: n, prevues: themes.length, themes };
        if (n === themes.length) break;
      }
      if (meilleur) detail.push(meilleur);
    }
    return { disponible: true, jours: detail };
  } catch (e) {
    return { disponible: false, raison: `GitHub injoignable (${e.message}).` };
  }
}

// ---------- Catalogue ----------
async function catalogueData() {
  try {
    const stats = await getJson(`${SITE}/stats.json?t=${Date.now()}`);
    return { disponible: true, ...stats };
  } catch (e) {
    return { disponible: false, raison: `stats.json illisible (${e.message}).` };
  }
}

async function catalogueRuns() {
  try {
    const runs = (await getJson(`https://api.github.com/repos/${REPO}/actions/workflows/catalogue-quotidien.yml/runs?per_page=50`, {
      headers: GH,
    })).workflow_runs || [];
    // Seuls les passages de la nuit comptent : les lancements manuels servent
    // souvent de tests (mode test_fids) et n'ont pas vocation à publier.
    const reels = runs.filter((r) => r.event === "schedule");
    const dernier = reels.find((r) => r.status === "completed");
    return { dernier: dernier ? { date: dernier.created_at, resultat: dernier.conclusion } : null };
  } catch { return { dernier: null }; }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!autorise(req, res)) return;
  const P = resoudre(req.query?.periode || "j30", jourParis(Date.now()));
  if (!P) return res.status(400).json({ erreur: "periode_invalide" });
  const cle = `${P.debut}:${P.fin}`;

  const forcer = req.query?.refresh === "1";
  if (!forcer && cache.data && cache.key === cle && Date.now() - cache.at < CACHE_MS) return res.status(200).json({ ...cache.data, cache: true });

  const [awin, videos, catalogue, fabrication] = await Promise.all([
    awinData(process.env.AWIN_API_TOKEN, P),
    videosData(),
    catalogueData(),
    catalogueRuns(),
  ]);
  const data = { genere: new Date().toISOString(), awin, videos, catalogue: { ...catalogue, fabrication } };
  cache = { at: Date.now(), key: cle, data };
  return res.status(200).json(data);
}
