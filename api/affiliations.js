// Santé des affiliations : état pour le tableau de bord et alertes e-mail (02/01/2027).
//
//   GET  /api/affiliations?etat=1      tableau de bord /admin (mot de passe) : rapport du contrôle
//                                      quotidien + vérification EN DIRECT des offres réellement
//                                      servies par le site (deals.json et premium.json en ligne).
//   POST /api/affiliations?relancer=1  tableau de bord : relance le workflow « Catalogue quotidien »
//                                      (nouveau contrôle complet avant publication).
//   GET  /api/affiliations?envoi=1     tâche Vercel (CRON_SECRET) : alertes e-mail à l'ouverture
//                                      d'un incident, avis de retour à la normale, résumé quotidien.
//
// Aucune requête vers les liens d'affiliation : les contrôles lisent les liens, ne les suivent pas.
// Les incidents ouverts sont gardés dans Redis (clé aff:incidents) : une même anomalie ne donne
// lieu qu'à une alerte, regroupée par réseau et par boutique.
import { autorise } from "./_lib/auth.js";
import { redisDisponible, pipeline } from "./_lib/redis.js";
import { lancerWorkflow } from "./_lib/github.js";
import { expandDeals } from "../src/lib/catalogue-compact.js";
import { verifierServies, incidents } from "../src/lib/sante-affiliations.js";

const SITE = "https://www.goldealsclub.com";
const BREVO = "https://api.brevo.com/v3";
const DESTINATAIRE = process.env.RAPPORT_EMAIL || "contact@goldealsclub.com";
const CLE = "aff:incidents";

async function lireJson(chemin) {
  const r = await fetch(`${SITE}${chemin}?t=${Date.now()}`, { signal: AbortSignal.timeout(25000), headers: { "cache-control": "no-cache" } });
  if (!r.ok) throw new Error(`${chemin} : HTTP ${r.status}`);
  return r.json();
}

/** Rapport du contrôle quotidien + vérification en direct des offres servies. */
export async function etat() {
  let rapport = null;
  let erreurRapport = "";
  try {
    rapport = await lireJson("/affiliations.json");
  } catch (e) {
    erreurRapport = e.message;
  }
  let servi = null;
  let erreurServi = "";
  try {
    const [deals, premium] = await Promise.all([lireJson("/deals.json"), lireJson("/premium.json").catch(() => [])]);
    const v = verifierServies(expandDeals(deals), Array.isArray(premium) ? premium : []);
    servi = { ...v, date: new Date().toISOString(), anomalies: v.anomalies.slice(0, 500) };
  } catch (e) {
    erreurServi = e.message;
  }
  return { rapport, erreurRapport, servi, erreurServi };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const date = (iso) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const PASTILLE = { rouge: "🔴", orange: "🟠", vert: "🟢" };

function tableau(titre, liste) {
  if (!liste.length) return "";
  const lignes = liste.map(([, i]) => `<tr><td>${PASTILLE[i.gravite] || ""} ${esc(i.gravite)}</td><td>${esc(i.plateforme)}</td><td>${esc(i.marchand)}</td><td style="text-align:right">${esc(i.nombre)}</td><td>${esc(i.nature)}<br><small>Action automatique : ${esc(i.action)}<br>À faire : ${esc(i.reste)}</small></td></tr>`).join("");
  return `<h3 style="font-size:15px">${esc(titre)}</h3><table cellpadding="6" style="border-collapse:collapse;font-size:13px" border="1"><tr><th>Gravité</th><th>Plateforme</th><th>Marchand</th><th>Offres</th><th>Problème</th></tr>${lignes}</table>`;
}

function emailHtml({ nouveaux, resolus, rapport, servi, resume }) {
  const r = rapport?.resume;
  const bloc = r
    ? `<p>Niveau : <b>${PASTILLE[rapport.niveau] || ""} ${esc(rapport.niveau)}</b> · contrôle du ${esc(date(rapport.date))} · catalogue du ${esc(rapport.catalogueMaj || "?")}<br>
Couverture des offres publiées : <b>${r.couverture ?? "indisponible"} %</b> (avant exclusion : ${r.couvertureAvantExclusion ?? "?"} %)<br>
Offres importées ${r.importees} · publiées ${r.publiees} · écartées ${r.ecartees} · réparées ${r.reparees} · réseaux actifs ${r.reseauxActifs}<br>
Vérification des offres servies en ce moment : ${servi ? `${servi.valides}/${servi.total} liens valides (${servi.couverture} %)` : "indisponible"}</p>`
    : "<p>Rapport du contrôle quotidien indisponible.</p>";
  return `<div style="font-family:Arial,sans-serif;color:#111;max-width:760px">
<h2 style="font-size:18px">Santé des affiliations — Goldeals Club</h2>
${bloc}
${tableau("Nouvelles anomalies", nouveaux)}
${tableau("Retour à la normale", resolus.map(([k, i]) => [k, { ...i, gravite: "vert", action: "incident résolu", reste: "rien" }]))}
${resume && !nouveaux.length && !resolus.length ? "<p>Aucune nouvelle anomalie depuis le dernier contrôle.</p>" : ""}
<p><a href="${SITE}/admin#sante-affiliations">Voir le détail dans le tableau de bord</a></p>
<p style="font-size:11px;color:#666">Un lien techniquement valide n'est pas une commission : les ventes et commissions se confirment sur chaque réseau.</p></div>`;
}

async function envoyer(sujet, html) {
  const r = await fetch(`${BREVO}/smtp/email`, {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "Goldeals Club", email: "contact@goldealsclub.com" }, to: [{ email: DESTINATAIRE }], subject: sujet, htmlContent: html }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`brevo ${r.status}`);
}

/** Alertes : nouveaux incidents, incidents résolus, résumé quotidien (une fois par jour). */
export async function alertes({ maintenant = Date.now() } = {}) {
  const { rapport, servi } = await etat();
  const actuels = incidents(rapport, { servi, maintenant });
  if (!redisDisponible()) return { ok: false, raison: "Redis indisponible (pas de mémoire des alertes)" };
  const [brut] = await pipeline([["HGETALL", CLE]]);
  const avant = new Map();
  for (let i = 0; i < (brut || []).length; i += 2) {
    try {
      avant.set(brut[i], JSON.parse(brut[i + 1]));
    } catch { /* entrée illisible ignorée */ }
  }
  const nouveaux = [...actuels].filter(([k]) => !avant.has(k));
  const resolus = [...avant].filter(([k]) => !actuels.has(k));
  const jour = new Date(maintenant).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const heure = Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(maintenant)).find((x) => x.type === "hour")?.value);
  let resume = false;
  if (heure >= 7) {
    const [pris] = await pipeline([["SET", `aff:resume:${jour}`, "1", "NX", "EX", 3 * 86400]]);
    resume = pris === "OK";
  }
  if (!nouveaux.length && !resolus.length && !resume) return { ok: true, envoye: false, incidents: actuels.size };
  if (!process.env.BREVO_API_KEY) return { ok: false, raison: "BREVO_API_KEY absente" };
  const niveau = [...actuels.values()].some((i) => i.gravite === "rouge") ? "rouge" : actuels.size ? "orange" : "vert";
  const sujet = nouveaux.length
    ? `${PASTILLE[niveau]} Affiliations : ${nouveaux.length} nouvelle(s) anomalie(s)`
    : resolus.length
      ? `🟢 Affiliations : ${resolus.length} anomalie(s) résolue(s)`
      : `${PASTILLE[rapport?.niveau] || "⚪"} Affiliations : résumé du ${jour.split("-").reverse().join("/")} (${rapport?.resume?.couverture ?? "?"} %)`;
  try {
    await envoyer(sujet, emailHtml({ nouveaux, resolus, rapport, servi, resume }));
  } catch (e) {
    if (resume) await pipeline([["DEL", `aff:resume:${jour}`]]).catch(() => {});
    return { ok: false, raison: e.message };
  }
  const cmds = [["DEL", CLE]];
  if (actuels.size) cmds.push(["HSET", CLE, ...[...actuels].flatMap(([k, v]) => [k, JSON.stringify(v)])]);
  cmds.push(["SET", "aff:derniere-alerte", new Date(maintenant).toISOString()]);
  await pipeline(cmds);
  return { ok: true, envoye: true, nouveaux: nouveaux.length, resolus: resolus.length, resume };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const q = req.query || {};
  if (q.envoi === "1") {
    const secret = process.env.CRON_SECRET;
    const ok = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
    if (!ok) return res.status(401).json({ ok: false });
    try {
      return res.status(200).json(await alertes());
    } catch (e) {
      return res.status(500).json({ ok: false, raison: e.message });
    }
  }
  if (!autorise(req, res)) return;
  if (q.relancer === "1") {
    if (req.method !== "POST") return res.status(405).end();
    const r = await lancerWorkflow("catalogue-quotidien.yml", {});
    return res.status(r.ok ? 200 : 502).json(r);
  }
  const e = await etat();
  let incidentsOuverts = [];
  let derniereAlerte = null;
  if (redisDisponible()) {
    try {
      const [h, d] = await pipeline([["HGETALL", CLE], ["GET", "aff:derniere-alerte"]]);
      for (let i = 0; i < (h || []).length; i += 2) incidentsOuverts.push({ cle: h[i], ...JSON.parse(h[i + 1]) });
      derniereAlerte = d;
    } catch { /* sans historique des alertes */ }
  }
  return res.status(200).json({ ...e, incidentsOuverts, derniereAlerte });
}
