// Tableau de bord — section « Réseaux sociaux » (fonction Vercel protégée par mot de passe).
// Source : reseaux.json, branche « data-reseaux », relevé plusieurs fois par jour par le
// workflow « Statistiques réseaux ». Calculs : api/_lib/reseaux-core.js.
import { autorise } from "./_lib/auth.js";
import { calculer, lireRequete } from "./_lib/reseaux-core.js";

const SOURCE = "https://raw.githubusercontent.com/goldealsclub/goldealsclub/data-reseaux/reseaux.json";
let cache = { at: 0, doc: null };

export default async function handler(req, res) {
  if (!autorise(req, res)) return;
  try {
    if (!cache.doc || req.query?.refresh === "1" || Date.now() - cache.at > 5 * 60 * 1000) {
      const r = await fetch(`${SOURCE}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      cache = { at: Date.now(), doc: await r.json() };
    }
    const out = calculer(cache.doc, lireRequete(req.query || {}));
    if (out.erreur) return res.status(400).json(out);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(out);
  } catch (e) {
    console.error("admin-reseaux", e.message);
    return res.status(502).json({ erreur: "statistiques_indisponibles", detail: e.message });
  }
}
