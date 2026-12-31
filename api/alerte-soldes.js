// « Alerte soldes » (Brevo) : inscription, aperçu, désinscription et envoi du 6 janvier.
//  - GET                    → { actif, ouvert } : le formulaire ne s'affiche que si Brevo est
//                             installé et tant que les inscriptions sont ouvertes.
//  - POST { email, genre, pointure, taille, marques, hebdo, source }
//                           → contact ajouté à la liste Brevo « Alerte soldes » avec son profil
//                             (et à la newsletter du vendredi seulement si « hebdo » est coché).
//  - GET ?apercu=1&genre=homme&pointure=42&taille=M&marques=Nike,adidas
//                           → l'e-mail tel qu'il partirait, avec le catalogue du moment.
//  - GET ?stop=<email>&t=<signature> → désinscription en un clic (lien de l'e-mail).
//  - GET ?envoi=1 (tâches programmées Vercel, vercel.json → crons, 6 et 7 janvier) : un passage
//    d'envoi. Chaque inscrit a son état (api/_lib/alerte-envoi.js) : un e-mail par personne, jamais
//    deux, les inscrits arrivés après un premier passage sont servis au suivant, les erreurs
//    passagères sont réessayées. Rien ne part tant que le catalogue publié n'est pas celui des
//    soldes (flux téléchargés après 8 h, complet, réellement en ligne).
//  - Administration (en-tête x-admin-password) :
//      GET  ?suivi=1                → état de la campagne (inscrits, envois, échecs, catalogue…)
//      POST ?action=simulation      → passage complet SANS aucun envoi ni écriture (contrôle)
//      POST ?action=relance         → nouveau passage, échecs définitifs compris
//      POST ?action=catalogue       → relance la fabrication du catalogue (GitHub)
import crypto from "crypto";
import { expandDeals } from "../src/lib/catalogue-compact.js";
import { choisirPour, htmlAlerte, profilPropre, FIN_INSCRIPTION_SOLDES, OUVERTURE_SOLDES, FIN_ENVOIS_SOLDES } from "../src/lib/alerte-soldes.js";
import { redisDisponible, pipeline } from "./_lib/redis.js";
import { autorise as adminAutorise } from "./_lib/auth.js";
import { lancerWorkflow } from "./_lib/github.js";
import { passageEnvoi, controleCatalogue, compterEtats, ETATS, ecrireEtat } from "./_lib/alerte-envoi.js";
import { controlerOffresPub } from "./_lib/controle-pub.js";

// Un passage d'envoi peut traiter plusieurs milliers d'inscrits : 5 minutes au plus.
export const config = { maxDuration: 300 };

const BREVO = "https://api.brevo.com/v3";
const SITE = "https://www.goldealsclub.com";
const LISTE_ALERTE = "Alerte soldes";
const LISTE_HEBDO = "Newsletter Goldeals Club";
const ATTRIBUTS = ["ALERTE_GENRE", "ALERTE_POINTURE", "ALERTE_TAILLE", "ALERTE_MARQUES"];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const RAPPORT = process.env.RAPPORT_EMAIL || "contact@goldealsclub.com";
const K = { etat: "as27:etat", campagne: "as27:campagne", verrou: "as27:verrou", notif: "as27:notif:" };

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
  // Contourne le cache : le fichier servi doit être celui qui vient d'être publié.
  const r = await fetch(`${SITE}/deals.json?v=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`catalogue ${r.status}`);
  return expandDeals(await r.json());
}
const statsSite = () => fetch(`${SITE}/stats.json?v=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));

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
    if (r.ok || r.status === 204) {
      // Après l'ouverture : l'e-mail part au prochain passage (toutes les 30 à 60 min jusqu'à 13 h 30).
      if (Date.now() >= OUVERTURE_SOLDES && redisDisponible()) {
        await pipeline([["HSETNX", K.etat, email, ecrireEtat(ETATS.ATTENTE, 0, new Date().toISOString(), "inscrit après l'ouverture")]]).catch(() => null);
      }
      return res.status(200).json({ ok: true, apresOuverture: Date.now() >= OUVERTURE_SOLDES });
    }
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
    return res.status(400).send(page("Lien invalide", "Ce lien de désinscription n'est pas valable. Écrivez-nous à contact@goldealsclub.com et nous vous retirons de la liste."));
  }
  try {
    const id = await idListe(LISTE_ALERTE, false);
    if (id) await appel(`/contacts/lists/${id}/contacts/remove`, { method: "POST", body: JSON.stringify({ emails: [email] }) });
    return res.status(200).send(page("Désinscription confirmée", "Vous ne recevrez plus l'alerte soldes de Goldeals Club."));
  } catch (e) {
    console.error("alerte-soldes désinscription", e.message);
    return res.status(502).send(page("Désinscription impossible pour le moment", "Réessayez dans quelques minutes, ou écrivez-nous à contact@goldealsclub.com."));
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

/** E-mail à l'administrateur, une seule fois par sujet et par 6 h (jamais en simulation). */
async function notifier(type, sujet, texte) {
  try {
    if (redisDisponible()) {
      const [ok] = await pipeline([["SET", K.notif + type, new Date().toISOString(), "NX", "EX", 21600]]);
      if (ok !== "OK") return;
    }
    await appel("/smtp/email", { method: "POST", body: JSON.stringify({
      sender: { name: "Goldeals Club", email: "contact@goldealsclub.com" }, to: [{ email: RAPPORT }],
      subject: `[Alerte soldes] ${sujet}`,
      htmlContent: `<p style="font-family:Helvetica,Arial,sans-serif">${texte}</p><p style="font-family:Helvetica,Arial,sans-serif"><a href="${SITE}/admin">Tableau de bord → Alerte soldes</a> (relance du catalogue ou des envois échoués).</p>`,
    }) });
  } catch (e) { console.error("alerte-soldes notification", e.message); }
}

const sujetEmail = (offres, repli) => {
  const remiseMax = Math.max(...offres.map((d) => Math.round(Number(d.discount_percent) || 0)));
  return repli >= 2 ? `C'est parti : les meilleures offres des soldes, jusqu'à -${remiseMax} %` : `C'est parti : les soldes dans votre taille, jusqu'à -${remiseMax} %`;
};
const construire = (c, profil, sel) => ({
  to: [{ email: c.email }],
  subject: sujetEmail(sel.offres, sel.repli),
  htmlContent: htmlAlerte(sel.offres, profil, { site: SITE, desinscription: lienStop(c.email), repli: sel.repli }),
});
async function envoyerLotBrevo(versions) {
  try {
    const r = await appel("/smtp/email", { method: "POST", body: JSON.stringify({
      sender: { name: "GOLDEALS CLUB", email: "contact@goldealsclub.com" }, replyTo: { email: "contact@goldealsclub.com" },
      subject: versions[0].subject, htmlContent: versions[0].htmlContent, tags: ["alerte-soldes"], messageVersions: versions,
    }) });
    if (r.ok) return { ok: true, statut: r.status };
    return { ok: false, statut: r.status, detail: (await r.text()).slice(0, 120) };
  } catch (e) { return { ok: false, statut: 0, detail: e.message }; }
}
const lireEtats = async () => {
  const [l] = await pipeline([["HGETALL", K.etat]]);
  const m = new Map();
  for (let i = 0; i < (l || []).length; i += 2) m.set(l[i], l[i + 1]);
  return m;
};
const enregistrerEtats = async (maj) => {
  if (!maj.size) return;
  await pipeline([["HSET", K.etat, ...[...maj].flat()]]);
};
const noter = (champs) => pipeline([["HSET", K.campagne, ...Object.entries(champs).flatMap(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])]]).catch(() => null);

/**
 * Un passage d'envoi. mode : "cron" (programmé), "relance" (administration, échecs définitifs
 * compris), "simulation" (administration : tout est calculé, rien n'est envoyé ni écrit).
 */
async function passage(mode) {
  const simulation = mode === "simulation";
  const maintenant = Date.now();
  if (!cle()) return { ok: false, statut: "indisponible", raison: "BREVO_API_KEY absente" };
  if (!simulation && (maintenant < OUVERTURE_SOLDES || maintenant > FIN_ENVOIS_SOLDES)) return { ok: true, statut: "hors_fenetre", raison: "envois possibles le 6 janvier à partir de 8 h et jusqu'au 7 janvier" };

  // 1) Catalogue des soldes publié ?
  const stats = await statsSite();
  let deals = null;
  let ctrl = controleCatalogue(stats, { ouverture: OUVERTURE_SOLDES });
  if (ctrl.ok || simulation) {
    try { deals = await catalogue(); ctrl = controleCatalogue(stats, { ouverture: OUVERTURE_SOLDES, nbOffresServies: deals.length }); }
    catch (e) { ctrl = { ...ctrl, ok: false, raison: `catalogue illisible (${e.message})` }; }
  }
  if (!simulation) await noter({ catalogue: ctrl, dernier_passage: new Date().toISOString() });
  if (!ctrl.ok && !simulation) {
    await noter({ statut: "attente_catalogue" });
    // 9 h 30 à Paris sans catalogue des soldes : l'administrateur est prévenu (relance possible depuis le tableau de bord).
    if (maintenant > OUVERTURE_SOLDES + 150 * 60000) await notifier("catalogue", "le catalogue des soldes n'est pas prêt", `Raison : ${ctrl.raison}. Les envois attendent ; ils partiront au premier passage après la publication du nouveau catalogue.`);
    return { ok: true, statut: "attente_catalogue", raison: ctrl.raison, catalogue: ctrl };
  }
  if (!redisDisponible()) {
    if (!simulation) await notifier("redis", "envoi impossible (Redis)", "Sans Redis, impossible de garantir un seul e-mail par inscrit : aucun envoi n'est fait.");
    if (!simulation) return { ok: false, statut: "echec_temporaire", raison: "Redis indisponible : aucun envoi sans protection contre les doublons" };
  }

  // 2) Un seul passage à la fois.
  if (!simulation) {
    const [pris] = await pipeline([["SET", K.verrou, new Date().toISOString(), "NX", "EX", 600]]);
    if (pris !== "OK") return { ok: true, statut: "en_cours", raison: "un autre passage est en cours" };
  }
  try {
    const id = await idListe(LISTE_ALERTE, false);
    const contacts = id ? await contactsDeLaListe(id) : [];
    const etats = redisDisponible() ? await lireEtats() : new Map();
    if (!simulation) await noter({ statut: "en_cours" });
    const echantillon = [];
    const bilan = await passageEnvoi({
      contacts, deals, etats, construire: (c, profil, sel) => { const v = construire(c, profil, sel); if (simulation && echantillon.length < 5) echantillon.push({ sujet: v.subject, offres: sel.offres.length, repli: sel.repli }); return v; },
      envoyerLot: simulation ? async () => ({ ok: true, statut: 200 }) : envoyerLotBrevo,
      enregistrer: simulation ? async () => {} : enregistrerEtats,
      relancerDefinitifs: mode === "relance",
      budgetMs: 230000,
    });
    if (simulation) return { ok: true, statut: "simulation", catalogue: ctrl, bilan, echantillon, note: "Aucun e-mail envoyé, aucun état modifié." };
    const statut = bilan.echecsTemporaires || bilan.reportes ? "partiel" : bilan.echecsDefinitifs ? "termine_avec_echecs" : "envoye";
    await noter({ statut, dernier_bilan: { ...bilan, date: new Date().toISOString(), mode } });
    if (bilan.echecsTemporaires || bilan.sansOffre) await notifier("temporaire", "envois en échec passager", `${bilan.echecsTemporaires} échec(s) passager(s), ${bilan.reportes} envoi(s) reporté(s) (${bilan.arret || "—"}). Nouvel essai automatique au prochain passage.`);
    if (bilan.echecsDefinitifs) await notifier("definitif", "envois en échec définitif", `${bilan.echecsDefinitifs} adresse(s) en échec définitif. Relance possible depuis le tableau de bord.`);
    return { ok: true, statut, bilan };
  } catch (err) {
    console.error("alerte-soldes envoi", err.message);
    if (!simulation) {
      await noter({ statut: "echec_temporaire", derniere_erreur: `${new Date().toISOString()} ${err.message}` });
      await notifier("erreur", "erreur pendant un passage d'envoi", `Erreur : ${err.message}. Les états déjà enregistrés sont conservés ; le prochain passage reprend là où celui-ci s'est arrêté.`);
    }
    return { ok: false, statut: "echec_temporaire", raison: err.message };
  } finally {
    if (!simulation) await pipeline([["DEL", K.verrou]]).catch(() => null);
  }
}

async function envoyer(req, res) {
  const secret = process.env.CRON_SECRET;
  const autorise = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
  if (!autorise) return res.status(401).json({ ok: false });
  const r = await passage("cron");
  return res.status(r.ok ? 200 : 500).json(r);
}

/** Suivi de la campagne pour le tableau de bord. */
async function suivi(req, res) {
  if (!adminAutorise(req, res)) return;
  const stats = await statsSite();
  const out = {
    actif: !!cle(), redis: redisDisponible(), inscriptionsOuvertes: Date.now() < FIN_INSCRIPTION_SOLDES,
    ouverture: new Date(OUVERTURE_SOLDES).toISOString(), finInscriptions: new Date(FIN_INSCRIPTION_SOLDES).toISOString(),
    catalogue: controleCatalogue(stats, { ouverture: OUVERTURE_SOLDES }), inscrits: null, campagne: {}, envois: null,
  };
  try {
    const id = cle() ? await idListe(LISTE_ALERTE, false) : null;
    if (id) { const r = await appel(`/contacts/lists/${id}`); if (r.ok) { const j = await r.json(); out.inscrits = j.uniqueSubscribers ?? j.totalSubscribers ?? null; } }
    else if (cle()) out.inscrits = 0;
  } catch (e) { out.erreurBrevo = e.message; }
  if (redisDisponible()) {
    try {
      const etats = await lireEtats();
      out.envois = compterEtats(etats);
      // Inscrits sans état : pas encore traités (en attente du jour J ou du prochain passage).
      if (out.inscrits !== null) out.envois.en_attente_ou_cours = Math.max(out.envois.en_attente_ou_cours, out.inscrits - out.envois.envoye - out.envois.echec_temporaire - out.envois.echec_definitif);
      const [c] = await pipeline([["HGETALL", K.campagne]]);
      for (let i = 0; i < (c || []).length; i += 2) { try { out.campagne[c[i]] = JSON.parse(c[i + 1]); } catch { out.campagne[c[i]] = c[i + 1]; } }
    } catch (e) { out.erreurRedis = e.message; }
  }
  out.campagne.statut = out.campagne.statut || (Date.now() < OUVERTURE_SOLDES ? "en_attente_ouverture" : "en_attente");
  if (redisDisponible()) { try { out.mesure = await mesurePub(); } catch (e) { out.erreurMesure = e.message; } }
  // Les 5 offres de la pub, contrôlées contre le catalogue publié (à regarder avant d'activer la pub payante).
  try {
    const [config, deals] = await Promise.all([
      fetch(`${SITE}/campagne/pub-soldes.json?v=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(10000) }).then((r) => r.json()),
      catalogue(),
    ]);
    const imagesPub = new Map(await Promise.all((config.offres || []).map(async (o) => {
      const ok = await fetch(`${SITE}${o.image}`, { method: "HEAD", signal: AbortSignal.timeout(8000) }).then((r) => r.ok).catch(() => null);
      return [o.image, ok];
    })));
    out.pub = { ...controlerOffresPub(config, deals, { imagesPub }), catalogue: out.catalogue.maj };
  } catch (e) { out.erreurPub = e.message; }
  return res.status(200).json(out);
}

/**
 * Mesure de la campagne (compteurs anonymes de /api/evt, visiteurs ayant accepté la mesure d'audience),
 * du 28 décembre 2026 à aujourd'hui : visites, clics sur l'alerte, formulaires vus, inscriptions, erreurs
 * et clics vers les boutiques, par source (pub_instagram, pub_facebook, pub_tiktok…) ; vues et clics des
 * 5 offres « Vues dans notre pub ». Aucune adresse e-mail n'y figure.
 */
async function mesurePub() {
  const jours = [];
  const fin = Date.now();
  for (let t = Date.parse("2026-12-28T12:00:00Z"); t <= fin + 3600000 && jours.length < 60; t += 86400000) jours.push(new Date(t).toISOString().slice(0, 10));
  const r = await pipeline(jours.flatMap((j) => [["HGETALL", `s:${j}`], ["HGETALL", `e:${j}`]]));
  const parSource = {};
  const offres = {};
  const emplacements = {};
  const ligne = (src) => (parSource[src] ??= { visites: 0, offres_moment_cta: 0, deal_view: 0, favorite_add: 0, alerte_cta: 0, alerte_formulaire: 0, alerte_inscription: 0, alerte_erreur: 0, clics_boutiques: 0 });
  for (let i = 0; i < r.length; i += 2) {
    const s = r[i] || [], e = r[i + 1] || [];
    for (let k = 0; k < s.length; k += 2) ligne(s[k]).visites += Number(s[k + 1]) || 0;
    for (let k = 0; k < e.length; k += 2) {
      const [type, src] = String(e[k]).split(/:(.*)/s);
      const n = Number(e[k + 1]) || 0;
      if (/^(alerte_(cta|formulaire|inscription|erreur)|offres_moment_cta|deal_view|favorite_add)$/.test(type) && src && !/^vus_dans_notre_pub_/.test(src)) ligne(src)[type] += n;
      else if (String(e[k]).startsWith("offres_moment_cta@")) { const ou = String(e[k]).slice(18); emplacements[ou] = (emplacements[ou] || 0) + n; }
      else if (type === "clic_source" && src) ligne(src).clics_boutiques += n;
      else if (/^(deal_view|merchant_redirect)$/.test(type) && /^vus_dans_notre_pub_\d/.test(src || "")) {
        const rang = src.replace("vus_dans_notre_pub_", "");
        (offres[rang] ??= { vues: 0, clics: 0 })[type === "deal_view" ? "vues" : "clics"] += n;
      }
    }
  }
  const sources = Object.entries(parSource)
    .map(([source, v]) => ({ source, ...v,
      taux: v.visites ? Math.round((v.alerte_inscription / v.visites) * 1000) / 10 : null,
      tauxOffres: v.visites ? Math.round((v.offres_moment_cta / v.visites) * 1000) / 10 : null }))
    .filter((x) => x.visites || x.alerte_inscription || x.alerte_cta || x.offres_moment_cta)
    .sort((a, b) => (b.source.startsWith("pub_") - a.source.startsWith("pub_")) || b.visites - a.visites)
    .slice(0, 15);
  return { depuis: jours[0], sources, offres, emplacements };
}

async function action(req, res) {
  if (!adminAutorise(req, res)) return;
  const quoi = String(req.query.action || "");
  if (quoi === "simulation") return res.status(200).json(await passage("simulation"));
  if (quoi === "relance") {
    if (Date.now() < OUVERTURE_SOLDES) return res.status(409).json({ ok: false, raison: "les envois commencent le 6 janvier à 8 h" });
    return res.status(200).json(await passage("relance"));
  }
  if (quoi === "catalogue") {
    const r = await lancerWorkflow("catalogue-quotidien.yml", { auto: "false" });
    return res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true, raison: "fabrication du catalogue lancée (environ 1 h)" } : { ok: false, raison: r.raison || `GitHub ${r.statut}` });
  }
  return res.status(400).json({ ok: false, raison: "action inconnue" });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "POST") return req.query?.action ? action(req, res) : inscrire(req, res);
  if (req.method !== "GET") return res.status(405).end();
  if (req.query?.stop) return desinscrire(req, res);
  if (req.query?.apercu) {
    const profil = { genre: req.query.genre, pointure: req.query.pointure, taille: req.query.taille, marques: req.query.marques };
    const offres = choisirPour(profil, await catalogue());
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(htmlAlerte(offres, profil, { site: SITE }));
  }
  if (req.query?.envoi) return envoyer(req, res);
  if (req.query?.suivi) return suivi(req, res);
  return res.status(200).json({ actif: !!cle(), ouvert: Date.now() < FIN_INSCRIPTION_SOLDES });
}
