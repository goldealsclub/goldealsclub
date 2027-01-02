// Formulaire de contact et signalement d'une offre (02/01/2027).
//
// Avant : le formulaire affichait « Message envoyé » sans rien transmettre. Désormais le message
// part réellement vers contact@goldealsclub.com via Brevo (e-mail transactionnel, clé côté
// serveur uniquement) et la confirmation n'est renvoyée qu'après acceptation par Brevo
// (réponse 201 avec messageId). En cas d'échec : erreur explicite, le texte reste dans le
// formulaire, nouvel essai possible.
//
// Protection : champs validés, piège à robots (champ caché « site »), délai minimal de saisie,
// 5 envois par heure et par adresse IP (Redis, IP hachée, jamais stockée en clair).
import crypto from "node:crypto";
import { pipeline, redisDisponible } from "./_lib/redis.js";

const BREVO = "https://api.brevo.com/v3";
const DESTINATAIRE = "contact@goldealsclub.com";
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,24}$/i;
const SUJETS = { contact: "Message du site", signalement: "Offre signalée", partenariat: "Partenariat" };
const MOTIFS = {
  prix: "Prix différent chez la boutique", stock: "Plus disponible / taille épuisée", lien: "Lien cassé ou mauvaise page",
  image: "Photo incorrecte", autre: "Autre",
};
const LIMITE_HEURE = 5;

const echapper = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function valider(b) {
  const type = SUJETS[b?.type] ? b.type : "contact";
  const email = String(b?.email || "").trim();
  const message = String(b?.message || "").trim();
  const erreurs = {};
  if (b?.site) return { robot: true };
  if (type !== "signalement" || email) {
    if (!EMAIL.test(email)) erreurs.email = "Adresse e-mail invalide.";
  }
  if (type === "signalement") {
    if (!MOTIFS[b?.motif]) erreurs.motif = "Choisissez un motif.";
    if (!/^[\w.:-]{1,160}$/.test(String(b?.offre || ""))) erreurs.offre = "Offre inconnue.";
    if (message.length > 2000) erreurs.message = "2 000 caractères au plus.";
  } else if (message.length < 10) erreurs.message = "Votre message est trop court (10 caractères au moins).";
  else if (message.length > 5000) erreurs.message = "5 000 caractères au plus.";
  if (Number(b?.duree) > 0 && Number(b.duree) < 2500) erreurs.message = erreurs.message || "Envoi trop rapide : réessayez.";
  return { type, email, message, erreurs, motif: b?.motif, offre: b?.offre, titre: String(b?.titre || "").slice(0, 200) };
}

async function limiter(req) {
  if (!redisDisponible()) return true;
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "inconnue";
  const h = crypto.createHash("sha256").update(ip + (process.env.KV_REST_API_TOKEN || "")).digest("hex").slice(0, 24);
  const cle = `contact:ip:${h}:${new Date().toISOString().slice(0, 13)}`;
  const [n] = await pipeline([["INCR", cle], ["EXPIRE", cle, 3700]]);
  return Number(n) <= LIMITE_HEURE;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const b = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : req.body || {};
  const v = valider(b);
  // robot : réponse neutre, rien n'est envoyé
  if (v.robot) return res.status(200).json({ ok: true });
  if (Object.keys(v.erreurs).length) return res.status(400).json({ ok: false, erreurs: v.erreurs });
  if (!process.env.BREVO_API_KEY) return res.status(503).json({ ok: false, erreur: "Envoi momentanément indisponible. Écrivez-nous à contact@goldealsclub.com." });
  try {
    if (!(await limiter(req))) return res.status(429).json({ ok: false, erreur: "Trop d'envois depuis cette connexion : réessayez dans une heure." });
  } catch { /* Redis indisponible : on n'empêche pas l'envoi */ }

  const lignes = [
    `<p><b>${echapper(SUJETS[v.type])}</b></p>`,
    v.email ? `<p>De : ${echapper(v.email)}</p>` : "<p>De : (adresse non fournie)</p>",
    v.type === "signalement" ? `<p>Offre : <a href="https://www.goldealsclub.com/deal/${encodeURIComponent(v.offre)}">${echapper(v.titre || v.offre)}</a><br>Motif : ${echapper(MOTIFS[v.motif])}</p>` : "",
    v.message ? `<p style="white-space:pre-wrap">${echapper(v.message)}</p>` : "",
  ];
  try {
    const r = await fetch(`${BREVO}/smtp/email`, {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Goldeals Club — site", email: DESTINATAIRE },
        to: [{ email: DESTINATAIRE }],
        ...(v.email ? { replyTo: { email: v.email } } : {}),
        subject: `${SUJETS[v.type]}${v.type === "signalement" ? ` : ${MOTIFS[v.motif]} — ${v.titre || v.offre}` : ` de ${v.email}`}`.slice(0, 180),
        htmlContent: lignes.join(""),
        tags: [`site-${v.type}`],
      }),
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.messageId) {
      console.error("contact brevo", r.status, JSON.stringify(j).slice(0, 200));
      return res.status(502).json({ ok: false, erreur: "Le message n'a pas pu être envoyé. Réessayez ou écrivez à contact@goldealsclub.com." });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("contact", e.message);
    return res.status(502).json({ ok: false, erreur: "Le message n'a pas pu être envoyé. Réessayez ou écrivez à contact@goldealsclub.com." });
  }
}
