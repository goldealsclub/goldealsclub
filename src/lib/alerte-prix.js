// « Alerte baisse de prix » (17/12/2026) : un visiteur laisse son e-mail sur une fiche
// produit ; chaque matin, après le catalogue de la nuit, il reçoit un e-mail si le prix a
// baissé d'au moins 5 % (api/alerte-prix.js). Partagé par l'API et les tests.

export const BAISSE_MINI = 0.05; // 5 %
export const MAX_ALERTES_PAR_EMAIL = 30;
export const DUREE_MAX_JOURS = 120; // alerte oubliée au-delà

/**
 * Baisses à annoncer. `alertes` : [{ id, email, p (prix de référence), t (date ms) }] ;
 * `catalogue` : Map id → offre. Renvoie { parEmail: Map email → [{ deal, ancien }], majs, supprimees }.
 *  - majs : nouvelles références de prix (le prix annoncé devient la référence suivante) ;
 *  - supprimees : alertes trop anciennes (offre disparue ou alerte oubliée).
 */
export function baisses(alertes, catalogue, maintenant = Date.now()) {
  const parEmail = new Map();
  const majs = [];
  const supprimees = [];
  for (const a of alertes) {
    const age = (maintenant - Number(a.t || 0)) / 86400000;
    const d = catalogue.get(a.id);
    if (age > DUREE_MAX_JOURS) { supprimees.push(a); continue; }
    if (!d) continue; // absente cette nuit : on attend son retour
    const prix = Number(d.sale_price);
    const ref = Number(a.p);
    if (!(prix > 0)) continue;
    if (!(ref > 0)) { majs.push({ ...a, p: prix }); continue; }
    if (prix <= ref * (1 - BAISSE_MINI)) {
      if (!parEmail.has(a.email)) parEmail.set(a.email, []);
      parEmail.get(a.email).push({ deal: d, ancien: ref });
      majs.push({ ...a, p: prix });
    }
  }
  return { parEmail, majs, supprimees };
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const prixTxt = (x) => `${Number(x).toFixed(2).replace(".", ",").replace(",00", "")} €`;

export function sujetAlertePrix(items) {
  if (items.length === 1) {
    const { deal } = items[0];
    return `Baisse de prix : ${deal.brand ? `${deal.brand} ` : ""}${deal.title} à ${prixTxt(deal.sale_price)}`.slice(0, 140);
  }
  return `${items.length} articles que vous suivez ont baissé de prix`;
}

export function htmlAlertePrix(items, { site = "https://www.goldealsclub.com", desinscription = "#" } = {}) {
  const utm = "utm_source=alerte_prix&utm_medium=email&utm_campaign=baisse_prix";
  const cartes = items.slice(0, 10).map(({ deal: d, ancien }) => `
  <tr><td style="padding:12px 0;border-bottom:1px solid #eee">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td width="120" valign="top"><a href="${site}/deal/${encodeURIComponent(d.id)}?${utm}"><img src="${esc(d.image_url)}" width="110" alt="${esc(d.title)}" style="display:block;width:110px;height:auto;border:0;background:#f4f4f4"></a></td>
      <td valign="top" style="padding-left:14px;font-family:Helvetica,Arial,sans-serif">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#888">${esc(d.brand)} · ${esc(String(d.merchant || "").replace(/\s+(FR|EU)$/i, ""))}</div>
        <div style="font-size:15px;color:#111;margin:4px 0 6px">${esc(d.title)}</div>
        <div style="font-size:16px;color:#111"><b>${prixTxt(d.sale_price)}</b> <span style="color:#999;font-size:13px">au lieu de ${prixTxt(ancien)} quand vous avez activé l'alerte</span></div>
        ${Number(d.original_price) > Number(d.sale_price) ? `<div style="font-size:12px;color:#666;margin-top:2px">Prix de référence ${prixTxt(d.original_price)} · -${Math.round(d.discount_percent || 0)} %</div>` : ""}
        <a href="${site}/deal/${encodeURIComponent(d.id)}?${utm}" style="display:inline-block;margin-top:10px;background:#111;color:#fff;text-decoration:none;font-size:11px;letter-spacing:2px;text-transform:uppercase;padding:9px 14px">Voir l'offre</a>
      </td></tr></table>
  </td></tr>`).join("");
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Baisse de prix</title></head>
<body style="margin:0;background:#f6f5f2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;padding:24px">
  <tr><td style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding-bottom:16px">
    <a href="${site}/?${utm}" style="font-size:20px;letter-spacing:4px;color:#111;text-decoration:none;font-weight:bold">GOLDEALS CLUB</a>
    <div style="font-size:22px;color:#111;margin-top:18px">${items.length > 1 ? "Le prix a baissé sur vos articles" : "Le prix a baissé"}</div>
    <div style="font-size:13px;color:#666;margin-top:6px">Prix relevé ce matin chez la boutique. Les promos et les tailles partent vite : vérifie la tienne sur le site de la boutique.</div>
  </td></tr>
  ${cartes}
  <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:10px;color:#999;text-align:center;padding-top:18px;line-height:1.5">
    Vous recevez cet e-mail car vous avez demandé à être prévenu(e) d'une baisse de prix sur goldealsclub.com. Votre alerte reste active : vous serez de nouveau prévenu(e) si le prix baisse encore.<br>
    Liens affiliés : nous touchons une petite commission si vous achetez, sans surcoût pour vous.<br>
    GOLDY CONSULTING SAS · 25 rue de la Gaîté, 94170 Le Perreux-sur-Marne · <a href="${site}/mentions-legales" style="color:#999">Mentions légales</a><br>
    <a href="${esc(desinscription)}" style="color:#999">Arrêter toutes mes alertes de prix</a>
  </td></tr>
</table></td></tr></table></body></html>`;
}
