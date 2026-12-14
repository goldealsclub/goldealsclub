// Newsletter du vendredi (Brevo) : « Les 10 meilleurs bons plans de la semaine ».
// Lancée par la tâche programmée Vercel (vercel.json → crons) le vendredi à 6 h 30 UTC.
//  - GET ?apercu=1 : renvoie le HTML de l'e-mail, sans rien envoyer (vérification).
//  - lancement programmé : crée la campagne Brevo et l'envoie à la liste « Newsletter
//    Goldeals Club ». Une seule campagne par semaine (nom « Goldeals - semaine AAAA-Snn »),
//    rien n'est envoyé si la liste est vide.
import { expandDeals } from "../src/lib/catalogue-compact.js";
import { scoreOffre, marquePhare } from "../src/lib/selections.js";

const BREVO = "https://api.brevo.com/v3";
const SITE = "https://www.goldealsclub.com";
const NOM_LISTE = "Newsletter Goldeals Club";
const cle = () => String(process.env.BREVO_API_KEY || "").trim();
const appel = (chemin, init = {}) =>
  fetch(BREVO + chemin, {
    ...init,
    headers: { "api-key": cle(), accept: "application/json", "content-type": "application/json" },
    signal: AbortSignal.timeout(10000),
  });

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const prix = (n) => `${Number(n).toFixed(2).replace(".", ",").replace(",00", "")} €`;

function semaineIso(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const j = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - j);
  const debut = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-S${String(Math.ceil(((t - debut) / 86400000 + 1) / 7)).padStart(2, "0")}`;
}

/**
 * Les 10 meilleures offres du moment, sur le modèle de ce que les visiteurs regardent :
 * grandes marques, -30 % et plus, entre 25 et 200 €, 5 paires de sneakers et 5 vêtements
 * ou accessoires, une seule offre par marque et par moitié.
 */
const HORS_SUJET = /maillot|jersey|singlet|lutte|wrestling|tank top|débardeur|chaussettes|socks|slip|boxer/i;
export function choisir(deals) {
  const ok = deals.filter((d) => d && d.id && d.image_url && marquePhare(d) && d.category !== "autres" && !HORS_SUJET.test(d.title || "")
    && Number(d.sale_price) >= 25 && Number(d.sale_price) <= 200 && Number(d.discount_percent) >= 30);
  ok.sort((a, b) => scoreOffre(b) - scoreOffre(a));
  const prendre = (liste, n) => {
    const vues = new Set();
    const out = [];
    for (const d of liste) {
      const m = String(d.brand || "").toLowerCase();
      if (vues.has(m)) continue;
      vues.add(m);
      out.push(d);
      if (out.length === n) break;
    }
    return out;
  };
  const sneakers = prendre(ok.filter((d) => d.category === "sneakers"), 5);
  const autres = prendre(ok.filter((d) => d.category !== "sneakers"), 10 - sneakers.length);
  // Alternance sneakers / vêtements pour un e-mail varié.
  const out = [];
  for (let i = 0; i < 10; i++) { if (sneakers[i]) out.push(sneakers[i]); if (autres[i]) out.push(autres[i]); }
  return out.slice(0, 10);
}

export function html(offres, semaine) {
  const utm = `utm_source=newsletter&utm_medium=email&utm_campaign=hebdo_${semaine}`;
  const cartes = offres.map((d) => `
  <tr><td style="padding:12px 0;border-bottom:1px solid #eee">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td width="120" valign="top"><a href="${SITE}/deal/${encodeURIComponent(d.id)}?${utm}"><img src="${esc(d.image_url)}" width="110" alt="${esc(d.title)}" style="display:block;width:110px;height:auto;border:0;background:#f4f4f4"></a></td>
      <td valign="top" style="padding-left:14px;font-family:Helvetica,Arial,sans-serif">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#888">${esc(d.brand)} · ${esc(String(d.merchant || "").replace(/\s+(FR|EU)$/i, ""))}</div>
        <div style="font-size:15px;color:#111;margin:4px 0 6px">${esc(d.title)}</div>
        <div style="font-size:16px;color:#111"><b>${prix(d.sale_price)}</b>${Number(d.original_price) > Number(d.sale_price) ? ` <s style="color:#999;font-size:13px">${prix(d.original_price)}</s>` : ""} <span style="background:#111;color:#fff;font-size:11px;padding:2px 6px">-${Math.round(d.discount_percent)} %</span></div>
        <a href="${SITE}/deal/${encodeURIComponent(d.id)}?${utm}" style="display:inline-block;margin-top:10px;background:#111;color:#fff;text-decoration:none;font-size:11px;letter-spacing:2px;text-transform:uppercase;padding:9px 14px">Voir l'offre</a>
      </td></tr></table>
  </td></tr>`).join("");
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Les 10 meilleurs bons plans de la semaine</title></head>
<body style="margin:0;background:#f6f5f2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;padding:24px">
  <tr><td style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding-bottom:16px">
    <a href="${SITE}/?${utm}" style="font-size:20px;letter-spacing:4px;color:#111;text-decoration:none;font-weight:bold">GOLDEALS CLUB</a>
    <div style="font-size:22px;color:#111;margin-top:18px">Les 10 meilleurs bons plans de la semaine</div>
    <div style="font-size:13px;color:#666;margin-top:6px">Sneakers et streetwear de grandes marques, repérés chez nos boutiques partenaires. Les prix et les tailles peuvent changer vite.</div>
  </td></tr>
  ${cartes}
  <tr><td style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:22px 0 6px">
    <a href="${SITE}/cadeaux?${utm}" style="display:inline-block;border:1px solid #111;color:#111;text-decoration:none;font-size:11px;letter-spacing:2px;text-transform:uppercase;padding:10px 16px">Toutes les promos</a>
    <div style="font-size:12px;color:#666;margin-top:16px">Les bons plans en direct chaque jour : <a href="https://t.me/goldealsclub" style="color:#111">Telegram</a> · <a href="https://www.instagram.com/goldeals.club/" style="color:#111">Instagram</a> · <a href="https://www.tiktok.com/@goldealsclub" style="color:#111">TikTok</a></div>
  </td></tr>
  <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:10px;color:#999;text-align:center;padding-top:18px;line-height:1.5">
    Liens affiliés : nous touchons une petite commission si tu achètes, sans surcoût pour toi.<br>
    GOLDY CONSULTING SAS · 25 rue de la Gaîté, 94170 Le Perreux-sur-Marne · <a href="${SITE}/mentions-legales" style="color:#999">Mentions légales</a><br>
    <a href="{{ unsubscribe }}" style="color:#999">Se désinscrire</a>
  </td></tr>
</table></td></tr></table></body></html>`;
}

async function catalogue() {
  const r = await fetch(`${SITE}/deals.json`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`catalogue ${r.status}`);
  return expandDeals(await r.json());
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const semaine = semaineIso();

  if (req.query?.apercu) {
    const offres = choisir(await catalogue());
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html(offres, semaine));
  }

  // Envoi : seulement la tâche programmée de Vercel.
  const secret = process.env.CRON_SECRET;
  const autorise = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
  if (!autorise) return res.status(401).json({ ok: false });
  if (!cle()) return res.status(200).json({ ok: false, raison: "BREVO_API_KEY absente" });

  try {
    const nom = `Goldeals - semaine ${semaine}`;
    const deja = await appel("/emailCampaigns?type=classic&limit=50&sort=desc");
    if (deja.ok && ((await deja.json()).campaigns || []).some((c) => c.name === nom)) {
      return res.status(200).json({ ok: true, raison: "déjà envoyée cette semaine" });
    }
    const listes = await appel("/contacts/lists?limit=50");
    const liste = ((await listes.json()).lists || []).find((l) => l.name === NOM_LISTE);
    const id = Number(process.env.BREVO_LIST_ID) || liste?.id;
    const abonnes = liste?.uniqueSubscribers ?? liste?.totalSubscribers ?? 0;
    if (!id || !abonnes) return res.status(200).json({ ok: true, raison: "aucun abonné" });

    const offres = choisir(await catalogue());
    if (offres.length < 5) return res.status(200).json({ ok: false, raison: "pas assez d'offres" });
    const remiseMax = Math.max(...offres.map((d) => Math.round(d.discount_percent)));
    const c = await appel("/emailCampaigns", {
      method: "POST",
      body: JSON.stringify({
        name: nom,
        subject: `Les 10 meilleurs bons plans de la semaine (jusqu'à -${remiseMax} %)`,
        previewText: `${offres.slice(0, 3).map((d) => d.brand).join(", ")}… repérés pour toi cette semaine.`,
        sender: { name: "GOLDEALS CLUB", email: "contact@goldealsclub.com" },
        replyTo: "contact@goldealsclub.com",
        htmlContent: html(offres, semaine),
        recipients: { listIds: [id] },
      }),
    });
    if (!c.ok) throw new Error(`création campagne ${c.status} ${(await c.text()).slice(0, 200)}`);
    const { id: idCampagne } = await c.json();
    const e = await appel(`/emailCampaigns/${idCampagne}/sendNow`, { method: "POST" });
    if (!e.ok && e.status !== 204) throw new Error(`envoi ${e.status} ${(await e.text()).slice(0, 200)}`);
    return res.status(200).json({ ok: true, campagne: idCampagne, abonnes, offres: offres.length });
  } catch (err) {
    console.error("newsletter-hebdo", err.message);
    return res.status(500).json({ ok: false, erreur: err.message });
  }
}
