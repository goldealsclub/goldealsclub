// Tableau de bord — section « Trafic du site » (fonction Vercel protégée par mot de passe).
// Source : compteurs anonymes par jour dans Upstash Redis, alimentés par /api/evt.
// Calculs : api/_lib/trafic-core.js.
import { autorise } from "./_lib/auth.js";
import { lireTrafic } from "./_lib/trafic-lecture.js";
import { joursNecessaires, calculer } from "./_lib/trafic-core.js";
import { historique } from "./_lib/historique.js";
import { jourParis } from "./_lib/periodes.js";

const GRAN = new Set(["auto", "jour", "semaine", "mois"]);

export default async function handler(req, res) {
  if (!autorise(req, res)) return;
  const q = req.query || {};
  const forcer = q.refresh === "1";
  const plan = joursNecessaires(String(q.periode || "j30"), jourParis(Date.now()));
  if (!plan) return res.status(400).json({ erreur: "periode_invalide" });
  const gran = GRAN.has(q.granularite) ? q.granularite : "auto";
  const lu = await lireTrafic(plan.jours, forcer);
  if (!lu.disponible) return res.status(200).json({ disponible: false, raison: lu.raison });

  // Clics et favoris rattachés à l'offre (toutes tailles confondues), avec son nom.
  let offres = new Map();
  try {
    const h = await historique(forcer);
    const canon = (id) => h.parId.get(id)?.id || id;
    for (const v of Object.values(lu.donnees)) for (const pre of ["c", "f", "g"]) {
      const o = {};
      for (const [id, n] of Object.entries(v[pre] || {})) o[canon(id)] = (o[canon(id)] || 0) + n;
      v[pre] = o;
    }
    offres = new Map(h.offres.map((o) => [o.id, { titre: o.titre, marque: o.marque, marchand: o.marchand, lien: o.lien }]));
  } catch (e) {
    console.error("admin-trafic historique", e.message);
  }
  const out = calculer(lu.donnees, plan.P, gran, lu.debut, offres);
  out.disponible = true;
  out.mesure.misEnService = lu.misEnService;
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json(out);
}
