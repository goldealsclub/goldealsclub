// Rapport hebdomadaire (17/12/2026) : chaque lundi matin, le point chiffré de la semaine
// écoulée (lundi → dimanche) est envoyé par e-mail à contact@goldealsclub.com.
//
//   GET /api/rapport-hebdo?envoi=1   tâche Vercel (CRON_SECRET), une seule fois par semaine (verrou Redis)
//   GET /api/rapport-hebdo?apercu=1  aperçu HTML sans envoi (mot de passe du tableau de bord /admin)
//
// Sources, toutes déjà utilisées par /admin : compteurs du site (Redis), API Awin (AWIN_API_TOKEN),
// statistiques des réseaux (branche data-reseaux), listes Brevo (BREVO_API_KEY), stats.json.
import { autorise } from "./_lib/auth.js";
import { awinData } from "./_lib/awin.js";
import { lireTrafic } from "./_lib/trafic-lecture.js";
import { joursNecessaires, calculer as calculerTrafic } from "./_lib/trafic-core.js";
import { calculer as calculerReseaux } from "./_lib/reseaux-core.js";
import { historique } from "./_lib/historique.js";
import { jourParis, ajoute, lundi, resoudre } from "./_lib/periodes.js";
import { redisDisponible, pipeline } from "./_lib/redis.js";
import { construireRapport } from "./_lib/rapport-core.js";

const SITE = "https://www.goldealsclub.com";
const RESEAUX = "https://raw.githubusercontent.com/goldealsclub/goldealsclub/data-reseaux/reseaux.json";
const BREVO = "https://api.brevo.com/v3";
const DESTINATAIRE = process.env.RAPPORT_EMAIL || "contact@goldealsclub.com";

/** Semaine complète précédente (lundi → dimanche, heure de Paris). */
export function semainePrecedente(maintenant = Date.now()) {
  const dimanche = ajoute(lundi(jourParis(maintenant)), -1);
  return { debut: ajoute(dimanche, -6), fin: dimanche, midi: Date.parse(`${dimanche}T12:00:00+01:00`) };
}

async function trafic(dimanche) {
  try {
    const plan = joursNecessaires("semaine", dimanche);
    const lu = await lireTrafic(plan.jours, true);
    if (!lu.disponible) return { disponible: false, raison: lu.raison };
    let offres = new Map();
    try {
      const h = await historique(false);
      const canon = (id) => h.parId.get(id)?.id || id;
      for (const v of Object.values(lu.donnees)) for (const pre of ["c", "f"]) {
        const o = {};
        for (const [id, n] of Object.entries(v[pre] || {})) o[canon(id)] = (o[canon(id)] || 0) + n;
        v[pre] = o;
      }
      offres = new Map(h.offres.map((o) => [o.id, { titre: o.titre, marque: o.marque, marchand: o.marchand }]));
    } catch { /* noms des offres indisponibles : les identifiants restent */ }
    return { disponible: true, ...calculerTrafic(lu.donnees, plan.P, "jour", lu.debut, offres) };
  } catch (e) {
    return { disponible: false, raison: e.message };
  }
}

async function reseaux(midi) {
  try {
    const r = await fetch(`${RESEAUX}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const out = calculerReseaux(await r.json(), { periode: "semaine", granularite: "jour", reseau: "", theme: "", tri: "vues", page: 1 }, midi);
    if (out.erreur) throw new Error(out.erreur);
    return { disponible: true, parReseau: out.parReseau, top: (out.publications?.lignes || []).filter((p) => p.vues) };
  } catch (e) {
    return { disponible: false, raison: e.message };
  }
}

async function audience() {
  const out = { alerteSoldes: null, newsletter: null, alertesPrix: null };
  const cle = process.env.BREVO_API_KEY;
  if (cle) try {
    const r = await fetch(`${BREVO}/contacts/lists?limit=50`, { headers: { "api-key": cle, accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    const listes = (await r.json()).lists || [];
    const n = (nom) => { const l = listes.find((x) => x.name === nom); return l ? (l.uniqueSubscribers ?? l.totalSubscribers ?? null) : 0; };
    out.alerteSoldes = n("Alerte soldes");
    out.newsletter = n("Newsletter Goldeals Club");
  } catch { /* Brevo injoignable */ }
  if (redisDisponible()) try { [out.alertesPrix] = await pipeline([["SCARD", "ap:ids"]]); } catch { /* Redis injoignable */ }
  return out;
}

async function catalogue() {
  try { return await (await fetch(`${SITE}/stats.json?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) })).json(); }
  catch { return null; }
}

export async function donneesRapport(maintenant = Date.now()) {
  const s = semainePrecedente(maintenant);
  const P = resoudre("semaine", s.fin);
  const [t, a, r, au, cat] = await Promise.all([
    trafic(s.fin), awinData(process.env.AWIN_API_TOKEN, P), reseaux(s.midi), audience(), catalogue(),
  ]);
  return { semaine: { debut: s.debut, fin: s.fin }, trafic: t, awin: a, reseaux: r, audience: au, catalogue: cat };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const q = req.query || {};

  if (q.apercu === "1") {
    if (!autorise(req, res)) return;
    const { html } = construireRapport(await donneesRapport());
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html);
  }

  if (q.envoi !== "1") return res.status(400).json({ ok: false });
  const secret = process.env.CRON_SECRET;
  const ok = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
  if (!ok) return res.status(401).json({ ok: false });
  if (!process.env.BREVO_API_KEY) return res.status(200).json({ ok: false, raison: "BREVO_API_KEY absente" });

  const d = await donneesRapport();
  // Une seule fois par semaine, même si la tâche est relancée.
  if (redisDisponible()) {
    const [pris] = await pipeline([["SET", `rapport-hebdo:${d.semaine.debut}`, new Date().toISOString(), "NX", "EX", 8 * 86400]]);
    if (pris !== "OK") return res.status(200).json({ ok: true, raison: "déjà envoyé" });
  }
  const { sujet, html } = construireRapport(d);
  const r = await fetch(`${BREVO}/smtp/email`, {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "Goldeals Club", email: "contact@goldealsclub.com" }, to: [{ email: DESTINATAIRE }], subject: sujet, htmlContent: html }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) {
    if (redisDisponible()) await pipeline([["DEL", `rapport-hebdo:${d.semaine.debut}`]]).catch(() => {});
    return res.status(502).json({ ok: false, erreur: `brevo ${r.status}` });
  }
  return res.status(200).json({ ok: true, semaine: d.semaine });
}
