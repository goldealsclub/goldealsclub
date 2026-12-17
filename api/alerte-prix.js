// « Alerte baisse de prix » sur les fiches produit (17/12/2026), sans compte.
//  - GET                        → { actif } : le bouton ne s'affiche que si Brevo et Redis sont installés.
//  - POST { email, id, prix }   → alerte enregistrée dans Redis (prix de référence = prix affiché).
//  - GET ?stop=<email>&t=<sig>  → toutes les alertes de cette adresse supprimées (lien de l'e-mail).
//  - tâche programmée Vercel (vercel.json → crons, chaque matin après le catalogue) : un e-mail
//    par adresse quand un article suivi a baissé d'au moins 5 % ; le nouveau prix devient la
//    référence (une nouvelle baisse sera aussi annoncée, jamais deux fois la même).
// Données Redis : ap:o:<offre> (hash e-mail → {p, t}), ap:e:<e-mail> (offres suivies),
// ap:ids (offres ayant au moins une alerte). Aucune autre donnée personnelle.
import crypto from "crypto";
import { expandDeals } from "../src/lib/catalogue-compact.js";
import { baisses, htmlAlertePrix, sujetAlertePrix, MAX_ALERTES_PAR_EMAIL } from "../src/lib/alerte-prix.js";
import { redisDisponible, pipeline } from "./_lib/redis.js";

const BREVO = "https://api.brevo.com/v3";
const SITE = "https://www.goldealsclub.com";
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const ID = /^[\w.:-]{1,160}$/;

const cle = () => String(process.env.BREVO_API_KEY || "").trim();
const actif = () => !!cle() && redisDisponible();

export const signature = (email) =>
  crypto.createHmac("sha256", String(process.env.CRON_SECRET || cle() || "goldeals") + ":prix").update(String(email).toLowerCase()).digest("hex").slice(0, 24);
const lienStop = (email) => `${SITE}/api/alerte-prix?stop=${encodeURIComponent(email)}&t=${signature(email)}`;

const page = (titre, texte) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titre}</title></head><body style="font-family:Helvetica,Arial,sans-serif;max-width:520px;margin:60px auto;padding:0 20px;color:#111"><p style="letter-spacing:4px;font-weight:bold">GOLDEALS CLUB</p><h1 style="font-size:22px;font-weight:normal">${titre}</h1><p style="color:#555">${texte}</p><p><a href="${SITE}" style="color:#111">Retour au site</a></p></body></html>`;

async function enregistrer(req, res) {
  if (!actif()) return res.status(503).json({ ok: false, erreur: "indisponible" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  const email = String(b?.email || "").trim().toLowerCase();
  const id = String(b?.id || "");
  const prix = Math.round(Number(b?.prix) * 100) / 100;
  if (!EMAIL.test(email)) return res.status(400).json({ ok: false, erreur: "email" });
  if (!ID.test(id)) return res.status(400).json({ ok: false, erreur: "offre" });
  if (b?.site) return res.status(200).json({ ok: true }); // champ piège rempli : robot
  try {
    const [n] = await pipeline([["SCARD", `ap:e:${email}`]]);
    if (Number(n) >= MAX_ALERTES_PAR_EMAIL) return res.status(429).json({ ok: false, erreur: "trop" });
    await pipeline([
      ["HSET", `ap:o:${id}`, email, JSON.stringify({ p: prix > 0 && prix < 100000 ? prix : null, t: Date.now() })],
      ["SADD", `ap:e:${email}`, id],
      ["SADD", "ap:ids", id],
    ]);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("alerte-prix", e.message);
    return res.status(502).json({ ok: false });
  }
}

async function arreter(req, res) {
  const email = String(req.query.stop || "").trim().toLowerCase();
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!EMAIL.test(email) || String(req.query.t || "") !== signature(email)) {
    return res.status(400).send(page("Lien invalide", "Ce lien n'est pas valable. Écris-nous à contact@goldealsclub.com et nous supprimons tes alertes."));
  }
  try {
    const [ids] = await pipeline([["SMEMBERS", `ap:e:${email}`]]);
    await pipeline([...(ids || []).map((id) => ["HDEL", `ap:o:${id}`, email]), ["DEL", `ap:e:${email}`]]);
    return res.status(200).send(page("Alertes supprimées", "Tu ne recevras plus d'alerte de baisse de prix de Goldeals Club."));
  } catch (e) {
    console.error("alerte-prix arrêt", e.message);
    return res.status(502).send(page("Suppression impossible pour le moment", "Réessaie dans quelques minutes, ou écris-nous à contact@goldealsclub.com."));
  }
}

async function envoyer(req, res) {
  const secret = process.env.CRON_SECRET;
  const autorise = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
  if (!autorise) return res.status(401).json({ ok: false });
  if (!actif()) return res.status(200).json({ ok: false, raison: "Brevo ou Redis absent" });
  try {
    const [ids] = await pipeline([["SMEMBERS", "ap:ids"]]);
    if (!ids?.length) return res.status(200).json({ ok: true, alertes: 0 });
    const hashes = await pipeline(ids.map((id) => ["HGETALL", `ap:o:${id}`]));
    const alertes = [];
    const vides = [];
    ids.forEach((id, i) => {
      const h = hashes[i] || [];
      if (!h.length) vides.push(id);
      for (let k = 0; k < h.length; k += 2) {
        try { alertes.push({ id, email: h[k], ...JSON.parse(h[k + 1]) }); } catch { /* entrée illisible */ }
      }
    });
    const r = await fetch(`${SITE}/deals.json`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`catalogue ${r.status}`);
    const catalogue = new Map(expandDeals(await r.json()).map((d) => [d.id, d]));
    const { parEmail, majs, supprimees } = baisses(alertes, catalogue);

    let envoyes = 0;
    const versions = [...parEmail.entries()].map(([email, items]) => ({
      to: [{ email }],
      subject: sujetAlertePrix(items),
      htmlContent: htmlAlertePrix(items, { site: SITE, desinscription: lienStop(email) }),
    }));
    for (let i = 0; i < versions.length; i += 50) {
      const lot = versions.slice(i, i + 50);
      const e = await fetch(`${BREVO}/smtp/email`, {
        method: "POST",
        headers: { "api-key": cle(), accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({
          sender: { name: "GOLDEALS CLUB", email: "contact@goldealsclub.com" },
          replyTo: { email: "contact@goldealsclub.com" },
          subject: lot[0].subject,
          htmlContent: lot[0].htmlContent,
          tags: ["alerte-prix"],
          messageVersions: lot,
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!e.ok) throw new Error(`envoi ${e.status} ${(await e.text()).slice(0, 200)}`);
      envoyes += lot.length;
    }
    // Références mises à jour seulement après l'envoi (pas de baisse perdue en cas d'échec).
    const cmds = [
      ...majs.map((a) => ["HSET", `ap:o:${a.id}`, a.email, JSON.stringify({ p: a.p, t: a.t })]),
      ...supprimees.flatMap((a) => [["HDEL", `ap:o:${a.id}`, a.email], ["SREM", `ap:e:${a.email}`, a.id]]),
      ...vides.map((id) => ["SREM", "ap:ids", id]),
    ];
    if (cmds.length) await pipeline(cmds);
    return res.status(200).json({ ok: true, alertes: alertes.length, emails: envoyes, majs: majs.length, supprimees: supprimees.length });
  } catch (err) {
    console.error("alerte-prix envoi", err.message);
    return res.status(500).json({ ok: false, erreur: err.message });
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "POST") return enregistrer(req, res);
  if (req.method !== "GET") return res.status(405).end();
  if (req.query?.stop) return arreter(req, res);
  if (req.query?.envoi) return envoyer(req, res);
  return res.status(200).json({ actif: actif() });
}
