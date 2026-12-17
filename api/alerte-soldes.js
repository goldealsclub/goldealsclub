// « Alerte soldes » (Brevo) : inscription, aperçu, désinscription et envoi du 6 janvier.
//  - GET                    → { actif, ouvert } : le formulaire ne s'affiche que si Brevo est
//                             installé et tant que les inscriptions sont ouvertes.
//  - POST { email, genre, pointure, taille, marques, hebdo, source }
//                           → contact ajouté à la liste Brevo « Alerte soldes » avec son profil
//                             (et à la newsletter du vendredi seulement si « hebdo » est coché).
//  - GET ?apercu=1&genre=homme&pointure=42&taille=M&marques=Nike,adidas
//                           → l'e-mail tel qu'il partirait, avec le catalogue du moment.
//  - GET ?stop=<email>&t=<signature> → désinscription en un clic (lien de l'e-mail).
//  - tâche programmée Vercel (vercel.json → crons, le 6 janvier) : un e-mail par inscrit avec
//    les meilleures promos dans sa taille et ses marques. Il ne part qu'une fois, le jour des
//    soldes, et seulement quand le catalogue contient les prix soldés (fabriqué après 8 h).
import crypto from "crypto";
import { expandDeals } from "../src/lib/catalogue-compact.js";
import { choisirPour, htmlAlerte, profilPropre, FIN_INSCRIPTION_SOLDES, JOUR_SOLDES } from "../src/lib/alerte-soldes.js";
import { redisDisponible, pipeline } from "./_lib/redis.js";
import { jourParis } from "./_lib/periodes.js";

const BREVO = "https://api.brevo.com/v3";
const SITE = "https://www.goldealsclub.com";
const LISTE_ALERTE = "Alerte soldes";
const LISTE_HEBDO = "Newsletter Goldeals Club";
const ATTRIBUTS = ["ALERTE_GENRE", "ALERTE_POINTURE", "ALERTE_TAILLE", "ALERTE_MARQUES"];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
// Les soldes d'hiver ouvrent à 8 h (Paris) = 7 h UTC : le catalogue doit être plus récent.
const OUVERTURE_SOLDES = Date.parse(`${JOUR_SOLDES}T07:00:00Z`);

const cle = () => String(process.env.BREVO_API_KEY || "").trim();
const appel = (chemin, init = {}) =>
  fetch(BREVO + chemin, {
    ...init,
    headers: { "api-key": cle(), accept: "application/json", "content-type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(15000),
  });

/** Signature du lien de désinscription (pas de compte ni de mot de passe à retenir). */
export const signature = (email) =>
  crypto.createHmac("sha256", String(process.env.CRON_SECRET || cle() || "goldeals")).update(String(email).toLowerCase()).digest("hex").slice(0, 24);
const lienStop = (email) => `${SITE}/api/alerte-soldes?stop=${encodeURIComponent(email)}&t=${signature(email)}`;

const listes = new Map();
async function idListe(nom, creer = true) {
  if (listes.has(nom)) return listes.get(nom);
  for (let offset = 0; offset < 500; offset += 50) {
    const r = await appel(`/contacts/lists?limit=50&offset=${offset}`);
    if (!r.ok) throw new Error(`listes ${r.status}`);
    const l = ((await r.json()).lists || []);
    const t = l.find((x) => x.name === nom);
    if (t) { listes.set(nom, t.id); return t.id; }
    if (l.length < 50) break;
  }
  if (!creer) return null;
  const d = await appel("/contacts/folders?limit=1");
  const dossier = d.ok ? (await d.json()).folders?.[0]?.id : null;
  const c = await appel("/contacts/lists", { method: "POST", body: JSON.stringify({ name: nom, folderId: dossier || 1 }) });
  if (!c.ok) throw new Error(`création liste ${c.status}`);
  const id = (await c.json()).id;
  listes.set(nom, id);
  return id;
}

let attributsPrets = false;
async function preparerAttributs() {
  if (attributsPrets) return;
  // Création idempotente : Brevo répond 400 si l'attribut existe déjà.
  await Promise.all(ATTRIBUTS.map((a) => appel(`/contacts/attributes/normal/${a}`, { method: "POST", body: JSON.stringify({ type: "text" }) }).catch(() => null)));
  attributsPrets = true;
}

async function catalogue() {
  const r = await fetch(`${SITE}/deals.json`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`catalogue ${r.status}`);
  return expandDeals(await r.json());
}

const page = (titre, texte) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titre}</title></head><body style="font-family:Helvetica,Arial,sans-serif;max-width:520px;margin:60px auto;padding:0 20px;color:#111"><p style="letter-spacing:4px;font-weight:bold">GOLDEALS CLUB</p><h1 style="font-size:22px;font-weight:normal">${titre}</h1><p style="color:#555">${texte}</p><p><a href="${SITE}" style="color:#111">Retour au site</a></p></body></html>`;

async function inscrire(req, res) {
  if (!cle()) return res.status(503).json({ ok: false, erreur: "indisponible" });
  if (Date.now() >= FIN_INSCRIPTION_SOLDES) return res.status(410).json({ ok: false, erreur: "fermé" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  const email = String(b?.email || "").trim().toLowerCase();
  if (!EMAIL.test(email)) return res.status(400).json({ ok: false, erreur: "email" });
  if (b?.site) return res.status(200).json({ ok: true }); // champ piège rempli : robot
  const p = profilPropre(b);
  try {
    await preparerAttributs();
    const ids = [await idListe(LISTE_ALERTE)];
    if (b?.hebdo === true) ids.push(await idListe(LISTE_HEBDO));
    const attributes = {
      ALERTE_GENRE: p.genre, ALERTE_POINTURE: p.pointure, ALERTE_TAILLE: p.taille, ALERTE_MARQUES: p.marques.join(","),
      SOURCE: String(b?.source || "alerte_soldes").replace(/[^\w-]/g, "").slice(0, 40),
    };
    let r = await appel("/contacts", { method: "POST", body: JSON.stringify({ email, listIds: ids, updateEnabled: true, attributes }) });
    if (r.status === 400 && /attribute/i.test(await r.clone().text())) {
      delete attributes.SOURCE; // attribut SOURCE absent du compte Brevo
      r = await appel("/contacts", { method: "POST", body: JSON.stringify({ email, listIds: ids, updateEnabled: true, attributes }) });
    }
    if (r.ok || r.status === 204) return res.status(200).json({ ok: true });
    console.error("alerte-soldes inscription", r.status, (await r.text()).slice(0, 200));
    return res.status(502).json({ ok: false, erreur: "brevo" });
  } catch (e) {
    console.error("alerte-soldes inscription", e.message);
    return res.status(502).json({ ok: false, erreur: "brevo" });
  }
}

async function desinscrire(req, res) {
  const email = String(req.query.stop || "").trim().toLowerCase();
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!EMAIL.test(email) || String(req.query.t || "") !== signature(email)) {
    return res.status(400).send(page("Lien invalide", "Ce lien de désinscription n'est pas valable. Écris-nous à contact@goldealsclub.com et nous te retirons de la liste."));
  }
  try {
    const id = await idListe(LISTE_ALERTE, false);
    if (id) await appel(`/contacts/lists/${id}/contacts/remove`, { method: "POST", body: JSON.stringify({ emails: [email] }) });
    return res.status(200).send(page("Désinscription confirmée", "Tu ne recevras plus l'alerte soldes de Goldeals Club."));
  } catch (e) {
    console.error("alerte-soldes désinscription", e.message);
    return res.status(502).send(page("Désinscription impossible pour le moment", "Réessaie dans quelques minutes, ou écris-nous à contact@goldealsclub.com."));
  }
}

async function contactsDeLaListe(id) {
  const out = [];
  for (let offset = 0; offset < 10000; offset += 500) {
    const r = await appel(`/contacts/lists/${id}/contacts?limit=500&offset=${offset}`);
    if (!r.ok) throw new Error(`contacts ${r.status}`);
    const l = (await r.json()).contacts || [];
    out.push(...l.filter((c) => !c.emailBlacklisted));
    if (l.length < 500) break;
  }
  return out;
}

async function envoyer(req, res) {
  const secret = process.env.CRON_SECRET;
  const autorise = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
  if (!autorise) return res.status(401).json({ ok: false });
  if (!cle()) return res.status(200).json({ ok: false, raison: "BREVO_API_KEY absente" });
  if (jourParis(Date.now()) !== JOUR_SOLDES) return res.status(200).json({ ok: true, raison: "pas le jour des soldes" });

  // Le catalogue doit contenir les prix soldés : fabriqué après l'ouverture (8 h).
  const st = await fetch(`${SITE}/stats.json`, { cache: "no-store", signal: AbortSignal.timeout(10000) }).then((r) => r.json()).catch(() => ({}));
  const maj = Date.parse(String(st.maj || "").replace(/\+00:00$/, "Z"));
  if (!(maj >= OUVERTURE_SOLDES)) return res.status(200).json({ ok: true, raison: `catalogue des soldes pas encore prêt (${st.maj || "?"})` });

  // Une seule fois : verrou dans Redis.
  if (redisDisponible()) {
    const [pris] = await pipeline([["SET", `alerte-soldes:${JOUR_SOLDES}`, new Date().toISOString(), "NX", "EX", 864000]]);
    if (pris !== "OK") return res.status(200).json({ ok: true, raison: "déjà envoyée" });
  }

  try {
    const id = await idListe(LISTE_ALERTE, false);
    if (!id) return res.status(200).json({ ok: true, raison: "aucun inscrit" });
    const contacts = await contactsDeLaListe(id);
    const deals = await catalogue();
    const versions = [];
    for (const c of contacts) {
      const a = c.attributes || {};
      const profil = { genre: a.ALERTE_GENRE, pointure: a.ALERTE_POINTURE, taille: a.ALERTE_TAILLE, marques: a.ALERTE_MARQUES };
      const offres = choisirPour(profil, deals);
      if (offres.length < 4) continue;
      const remiseMax = Math.max(...offres.map((d) => Math.round(d.discount_percent)));
      versions.push({
        to: [{ email: c.email }],
        subject: `C'est parti : les soldes dans ta taille, jusqu'à -${remiseMax} %`,
        htmlContent: htmlAlerte(offres, profil, { site: SITE, desinscription: lienStop(c.email) }),
      });
    }
    let envoyes = 0;
    for (let i = 0; i < versions.length; i += 50) {
      const lot = versions.slice(i, i + 50);
      const r = await appel("/smtp/email", {
        method: "POST",
        body: JSON.stringify({
          sender: { name: "GOLDEALS CLUB", email: "contact@goldealsclub.com" },
          replyTo: { email: "contact@goldealsclub.com" },
          subject: lot[0].subject,
          htmlContent: lot[0].htmlContent,
          tags: ["alerte-soldes"],
          messageVersions: lot,
        }),
      });
      if (!r.ok) throw new Error(`envoi ${r.status} ${(await r.text()).slice(0, 200)}`);
      envoyes += lot.length;
    }
    return res.status(200).json({ ok: true, inscrits: contacts.length, envoyes });
  } catch (err) {
    console.error("alerte-soldes envoi", err.message);
    return res.status(500).json({ ok: false, erreur: err.message });
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "POST") return inscrire(req, res);
  if (req.method !== "GET") return res.status(405).end();
  if (req.query?.stop) return desinscrire(req, res);
  if (req.query?.apercu) {
    const profil = { genre: req.query.genre, pointure: req.query.pointure, taille: req.query.taille, marques: req.query.marques };
    const offres = choisirPour(profil, await catalogue());
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(htmlAlerte(offres, profil, { site: SITE }));
  }
  if (req.query?.envoi) return envoyer(req, res);
  return res.status(200).json({ actif: !!cle(), ouvert: Date.now() < FIN_INSCRIPTION_SOLDES });
}
