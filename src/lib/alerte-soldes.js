// « Alerte soldes » : un e-mail le 6 janvier, dès que les prix soldés sont en ligne, avec
// les meilleures promos dans la taille, le genre et les marques de chaque inscrit.
// Partagé par le formulaire (src/components/AlerteSoldes.tsx) et l'envoi (api/alerte-soldes.js).
import { marquePhare, scoreOffre } from "./selections.js";
import { valeurPointure, POINTURES_FORMULAIRE } from "./pointures.js";

/** Les inscriptions ferment quand l'e-mail est parti (6 janvier 2027, fin de matinée). */
export const FIN_INSCRIPTION_SOLDES = Date.parse("2027-01-06T11:00:00Z");
export const JOUR_SOLDES = "2027-01-06";
/** Ouverture des soldes : mercredi 6 janvier 2027, 8 h à Paris (7 h UTC). */
export const OUVERTURE_SOLDES = Date.parse("2027-01-06T07:00:00Z");
/** Les envois de rattrapage (échecs passagers, catalogue en retard) s'arrêtent le 7 janvier au soir. */
export const FIN_ENVOIS_SOLDES = Date.parse("2027-01-07T22:59:00Z");

export const GENRES = [
  { id: "homme", libelle: "Homme" },
  { id: "femme", libelle: "Femme" },
  { id: "tous", libelle: "Les deux" },
];
// 35 → 50, demi-pointures comprises (le catalogue va au-delà de 47 : 47½, 48, 49⅓…).
export const POINTURES = POINTURES_FORMULAIRE;
export const TAILLES = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"];
export const MARQUES_ALERTE = [
  "Nike", "Jordan", "adidas", "New Balance", "Puma", "ASICS", "Vans", "Converse", "Salomon",
  "Carhartt WIP", "The North Face", "Lacoste", "Ralph Lauren", "Timberland", "UGG", "New Era",
];

const cle = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const ALIAS_MARQUES = { "carhartt wip": ["carhartt wip", "carhartt"], "ralph lauren": ["ralph lauren", "polo ralph lauren"], adidas: ["adidas", "adidas originals"] };

/** Profil propre à partir de ce qu'envoie le formulaire (ou des attributs Brevo). */
export function profilPropre(p = {}) {
  const genre = GENRES.some((g) => g.id === p.genre) ? p.genre : "tous";
  const pointure = POINTURES.includes(String(p.pointure || "")) ? String(p.pointure) : "";
  const taille = TAILLES.includes(String(p.taille || "").toUpperCase()) ? String(p.taille).toUpperCase() : "";
  const brutes = Array.isArray(p.marques) ? p.marques : String(p.marques || "").split(",");
  const marques = [...new Set(brutes.map((m) => MARQUES_ALERTE.find((x) => cle(x) === cle(m))).filter(Boolean))];
  return { genre, pointure, taille, marques };
}

/** Pointures et tailles de vêtement d'une offre (même logique que src/lib/sizes.ts). */
export function taillesOffre(d) {
  const out = new Set();
  const brutes = (d.sizes || []).flatMap((x) => (String(x).includes(",") && !/^(EU |FR )?\d{2},\d+$/i.test(String(x).trim()) ? String(x).split(",") : [x]));
  for (const brut of brutes) {
    const s = String(brut || "").trim().toUpperCase().replace(/\s+/g, " ");
    const morceaux = s.split(/\s*[/-]\s*/).map((m) => ({ "2XL": "XXL", XXXL: "3XL", XXXXL: "4XL" }[m] || m));
    if (morceaux.every((m) => TAILLES.includes(m) || m === "XXS")) { morceaux.forEach((m) => out.add(`t:${m}`)); continue; }
    const v = d.category === "sneakers" ? valeurPointure(s) : null;
    if (v !== null) out.add(`p:${v}`);
  }
  return out;
}

const VETEMENTS = new Set(["t-shirts", "pantalons", "vestes", "hoodies"]);
const enfant = (d) => /enfant|kid/i.test(d.gender || "") || /\b(junior|kids|enfant|bébé|bebe)\b|\b(gs|ps|td)\b/i.test(d.title || "");
// Hors sujet pour une sélection mode (comme la newsletter du vendredi) et matériel de sport technique.
export const HORS_SUJET = /maillot|jersey|goalie|soccer|stadium|pre-?match|prematch|anthem|singlet|lutte|wrestling|tank top|débardeur|chaussettes|socks|slip|boxer|football|crampon|\b(fg|ag|sg|tf|mg)\b|rugby|golf|baseball|volley|chaussures de tennis|basketball|spikes|pointes|track|cyclisme|randonn/i;
const deLaMarque = (d, marques) => marques.some((m) => (ALIAS_MARQUES[cle(m)] || [cle(m)]).includes(cle(d.brand)));

/**
 * Les offres d'un inscrit : jusqu'à 5 paires dans sa pointure et 5 vêtements dans sa taille,
 * ses marques d'abord, puis les grandes marques ; une seule offre par marque et par moitié
 * tant que c'est possible. Seules les offres dont le marchand confirme la taille sont
 * gardées quand une taille est donnée.
 */
export function choisirPour(profil, deals, n = 10) {
  const p = profilPropre(profil);
  const ok = (deals || []).filter((d) => d && d.id && d.image_url && Number(d.sale_price) >= 15 && !HORS_SUJET.test(d.title || "")
    && Number(d.discount_percent) >= 20 && Number(d.discount_percent) <= 80 && !enfant(d)
    && (p.genre === "tous" || [p.genre, "unisexe"].includes(d.gender)));
  const rang = (d) => (p.marques.length && deLaMarque(d, p.marques) ? 2 : 0) + (marquePhare(d) ? 1 : 0);
  const trier = (l) => l.sort((a, b) => rang(b) - rang(a) || scoreOffre(b) - scoreOffre(a));
  const prendre = (liste, max) => {
    const out = [];
    const vues = new Set();
    for (const d of liste) {
      const m = cle(d.brand);
      if (vues.has(m)) continue;
      vues.add(m);
      out.push(d);
      if (out.length === max) return out;
    }
    for (const d of liste) { if (out.length === max) break; if (!out.includes(d)) out.push(d); }
    return out;
  };
  const sneakers = trier(ok.filter((d) => d.category === "sneakers" && (!p.pointure || taillesOffre(d).has(`p:${p.pointure}`))));
  const habits = trier(ok.filter((d) => VETEMENTS.has(d.category) && (!p.taille || taillesOffre(d).has(`t:${p.taille}`))));
  const moitie = Math.ceil(n / 2);
  const a = prendre(sneakers, p.pointure || !p.taille ? moitie : 2);
  const b = prendre(habits, n - a.length);
  const out = [];
  for (let i = 0; i < n; i++) { if (a[i]) out.push(a[i]); if (b[i]) out.push(b[i]); }
  return out.slice(0, n);
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const prix = (x) => `${Number(x).toFixed(2).replace(".", ",").replace(",00", "")} €`;

/** Phrase qui rappelle à l'inscrit ce qu'il a demandé. */
export function resumeProfil(profil) {
  const p = profilPropre(profil);
  const morceaux = [];
  if (p.genre !== "tous") morceaux.push(p.genre === "homme" ? "homme" : "femme");
  if (p.pointure) morceaux.push(`pointure ${p.pointure}`);
  if (p.taille) morceaux.push(`taille ${p.taille}`);
  if (p.marques.length) morceaux.push(p.marques.join(", "));
  return morceaux.join(" · ");
}

/** E-mail de l'alerte, prêt à envoyer (`desinscription` : adresse du lien de désinscription). */
/** Phrase honnête quand la sélection a dû être élargie (peu d'offres soldées pour ce profil). */
export const PHRASES_REPLI = {
  1: "Peu d'offres soldées dans vos marques ce matin : nous avons complété avec d'autres grandes marques, dans votre taille.",
  2: "Peu d'offres soldées dans votre taille ce matin : nous avons complété avec les meilleures offres du moment, toutes tailles. Vérifiez la disponibilité de votre taille sur le site de la boutique.",
  3: "Peu d'offres soldées correspondent à votre profil ce matin : voici les meilleures offres du moment, toutes tailles et tous styles confondus.",
};

/** E-mail de l'alerte, prêt à envoyer (`desinscription` : adresse du lien de désinscription ; `repli` : niveau d'élargissement). */
export function htmlAlerte(offres, profil, { site = "https://www.goldealsclub.com", desinscription = "#", repli = 0 } = {}) {
  const utm = "utm_source=alerte_soldes&utm_medium=email&utm_campaign=soldes_hiver_2027";
  const resume = resumeProfil(profil);
  const noteRepli = PHRASES_REPLI[repli] ? `<div style="font-size:13px;color:#7a2a20;background:#fbf3e6;margin-top:12px;padding:10px 12px">${esc(PHRASES_REPLI[repli])}</div>` : "";
  const cartes = offres.map((d) => `
  <tr><td style="padding:12px 0;border-bottom:1px solid #eee">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td width="120" valign="top"><a href="${site}/deal/${encodeURIComponent(d.id)}?${utm}"><img src="${esc(d.image_url)}" width="110" alt="${esc(d.title)}" style="display:block;width:110px;height:auto;border:0;background:#f4f4f4"></a></td>
      <td valign="top" style="padding-left:14px;font-family:Helvetica,Arial,sans-serif">
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#888">${esc(d.brand)} · ${esc(String(d.merchant || "").replace(/\s+(FR|EU)$/i, ""))}</div>
        <div style="font-size:15px;color:#111;margin:4px 0 6px">${esc(d.title)}</div>
        <div style="font-size:16px;color:#111"><b>${prix(d.sale_price)}</b>${Number(d.original_price) > Number(d.sale_price) ? ` <s style="color:#999;font-size:13px">${prix(d.original_price)}</s>` : ""} <span style="background:#111;color:#fff;font-size:11px;padding:2px 6px">-${Math.round(d.discount_percent)} %</span></div>
        <a href="${site}/deal/${encodeURIComponent(d.id)}?${utm}" style="display:inline-block;margin-top:10px;background:#111;color:#fff;text-decoration:none;font-size:11px;letter-spacing:2px;text-transform:uppercase;padding:9px 14px">Voir l'offre</a>
      </td></tr></table>
  </td></tr>`).join("");
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Les soldes sont ouvertes</title></head>
<body style="margin:0;background:#f6f5f2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;padding:24px">
  <tr><td style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding-bottom:16px">
    <a href="${site}/?${utm}" style="font-size:20px;letter-spacing:4px;color:#111;text-decoration:none;font-weight:bold">GOLDEALS CLUB</a>
    <div style="font-size:22px;color:#111;margin-top:18px">Les soldes sont ouverts : votre sélection</div>
    <div style="font-size:13px;color:#666;margin-top:6px">Les meilleures promos du jour${resume ? ` pour vous (${esc(resume)})` : ""}, vérifiées ce matin chez nos boutiques partenaires. Les tailles partent vite : vérifiez la vôtre sur le site de la boutique.</div>
    ${noteRepli}
  </td></tr>
  ${cartes}
  <tr><td style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:22px 0 6px">
    <a href="${site}/soldes?${utm}" style="display:inline-block;border:1px solid #111;color:#111;text-decoration:none;font-size:11px;letter-spacing:2px;text-transform:uppercase;padding:10px 16px">Toutes les promos des soldes</a>
    <div style="font-size:12px;color:#666;margin-top:16px">Les bons plans en direct chaque jour : <a href="https://t.me/goldealsclub" style="color:#111">Telegram</a> · <a href="https://www.instagram.com/goldeals.club/" style="color:#111">Instagram</a> · <a href="https://www.tiktok.com/@goldealsclub" style="color:#111">TikTok</a></div>
  </td></tr>
  <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:10px;color:#999;text-align:center;padding-top:18px;line-height:1.5">
    Vous recevez cet e-mail car vous avez demandé l'alerte soldes sur goldealsclub.com. C'est le seul e-mail de cette alerte.<br>
    Liens affiliés : nous touchons une petite commission si vous achetez, sans surcoût pour vous.<br>
    GOLDY CONSULTING SAS · 25 rue de la Gaîté, 94170 Le Perreux-sur-Marne · <a href="${site}/mentions-legales" style="color:#999">Mentions légales</a><br>
    <a href="${esc(desinscription)}" style="color:#999">Se désinscrire</a>
  </td></tr>
</table></td></tr></table></body></html>`;
}
