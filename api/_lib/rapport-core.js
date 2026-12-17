// Rapport hebdomadaire envoyé chaque lundi à Goldy (api/rapport-hebdo.js).
// Fonctions pures : elles mettent en forme des données déjà lues (trafic, Awin, réseaux,
// audience, catalogue). Testées dans src/test/rapport-hebdo.test.ts.

const nf = (n) => (n == null ? "—" : Number(n).toLocaleString("fr-FR"));
const euros = (n) => (n == null ? "—" : `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
const pct = (n) => (n == null ? "—" : `${String(n).replace(".", ",")} %`);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const jourCourt = (j) => { const [, m, d] = String(j).split("-"); return `${Number(d)}/${m}`; };

/** Évolution d'une semaine sur l'autre : « +12 % », « −30 % », « = » ou « » si pas de comparaison. */
export function evolution(courant, precedent) {
  if (courant == null || precedent == null) return "";
  if (precedent === 0) return courant > 0 ? "nouveau" : "=";
  const v = Math.round(((courant - precedent) / precedent) * 100);
  return v === 0 ? "=" : `${v > 0 ? "+" : "−"}${Math.abs(v)} %`;
}

const NOMS_RESEAUX = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", telegram: "Telegram" };
const nomReseau = (r) => NOMS_RESEAUX[r] || r;

/** Les points à retenir de la semaine, calculés à partir des chiffres (pas d'avis inventé). */
export function aRetenir(d) {
  const out = [];
  const t = d.trafic?.disponible ? d.trafic : null;
  if (t?.kpi?.visites != null) {
    const ev = evolution(t.kpi.visites, t.precedent?.visites);
    out.push(`${nf(t.kpi.visites)} visites sur le site${ev ? ` (${ev} par rapport à la semaine d'avant)` : ""}, dont ${nf(t.kpi.clics)} clics vers les boutiques (taux de clic ${pct(t.kpi.tauxClic)}).`);
    const src = (t.sources || []).filter((s) => s.nom !== "autres")[0];
    if (src) out.push(`Première source de visites : ${src.nom} (${nf(src.n)} visites).`);
  }
  const a = d.awin?.disponible ? d.awin.courant : null;
  if (a) out.push(a.ventes > 0
    ? `${nf(a.ventes)} vente${a.ventes > 1 ? "s" : ""} Awin pour ${euros(a.commissions)} de commissions.`
    : `Aucune vente Awin cette semaine (${nf(a.clics)} clics enregistrés par Awin).`);
  const rs = (d.reseaux?.parReseau || []).filter((r) => r.vues != null).sort((x, y) => (y.vues || 0) - (x.vues || 0));
  if (rs[0]?.vues) out.push(`Réseau qui a fait le plus de vues : ${nomReseau(rs[0].reseau)} (${nf(rs[0].vues)} vues sur ${nf(rs[0].publications)} publications).`);
  const top = d.reseaux?.top?.[0];
  if (top?.vues) out.push(`Meilleure publication : « ${top.titre} » sur ${nomReseau(top.reseau)} (${nf(top.vues)} vues).`);
  const au = d.audience || {};
  if (au.alerteSoldes != null) out.push(`${nf(au.alerteSoldes)} inscrit${au.alerteSoldes > 1 ? "s" : ""} à l'alerte soldes, ${nf(au.newsletter)} à la newsletter.`);
  return out;
}

const tableau = (entetes, lignes) => !lignes.length ? "<p style=\"color:#777;margin:4px 0 0\">Rien à signaler.</p>" : `
<table style="border-collapse:collapse;width:100%;font-size:14px;margin-top:6px">
  <tr>${entetes.map((e, i) => `<th style="text-align:${i ? "right" : "left"};border-bottom:1px solid #ddd;padding:6px 4px;font-weight:600">${esc(e)}</th>`).join("")}</tr>
  ${lignes.map((l) => `<tr>${l.map((c, i) => `<td style="text-align:${i ? "right" : "left"};border-bottom:1px solid #f0f0f0;padding:6px 4px">${c}</td>`).join("")}</tr>`).join("")}
</table>`;

const section = (titre, corps) => `<h2 style="font-size:17px;margin:28px 0 6px;font-family:Georgia,serif">${esc(titre)}</h2>${corps}`;

/** Construit le sujet et le HTML du rapport. */
export function construireRapport(d) {
  const { debut, fin } = d.semaine;
  const sujet = `Goldeals Club : le point de la semaine du ${jourCourt(debut)} au ${jourCourt(fin)}`;
  const points = aRetenir(d);
  const parts = [];

  parts.push(`<p style="margin:0 0 4px;color:#777;font-size:13px">Semaine du lundi ${jourCourt(debut)} au dimanche ${jourCourt(fin)}, comparée à la semaine d'avant.</p>`);
  parts.push(section("À retenir", points.length
    ? `<ul style="padding-left:18px;margin:6px 0">${points.map((p) => `<li style="margin:4px 0">${esc(p)}</li>`).join("")}</ul>`
    : "<p>Pas encore de données cette semaine.</p>"));

  // Site
  const t = d.trafic;
  if (t?.disponible) {
    const k = t.kpi || {}, p = t.precedent || {};
    parts.push(section("Le site", tableau(["", "Cette semaine", "Semaine d'avant", "Évolution"], [
      ["Visites", nf(k.visites), nf(p.visites), evolution(k.visites, p.visites)],
      ["Pages vues", nf(k.pagesVues), nf(p.pagesVues), evolution(k.pagesVues, p.pagesVues)],
      ["Clics vers les boutiques", nf(k.clics), nf(p.clics), evolution(k.clics, p.clics)],
      ["Taux de clic", pct(k.tauxClic), pct(p.tauxClic), ""],
    ].map((l) => l.map(esc)))));
    parts.push(section("D'où viennent les visites", tableau(["Source", "Visites"],
      (t.sources || []).slice(0, 8).map((s) => [esc(s.nom), nf(s.n)]))));
    if ((t.liensReseaux || []).length) parts.push(section("Clics sur le lien en bio, par réseau", tableau(["Réseau", "Clics"],
      t.liensReseaux.map((s) => [esc(nomReseau(s.nom)), nf(s.n)]))));
    parts.push(section("Offres les plus cliquées", tableau(["Offre", "Clics"],
      (t.offresCliquees || []).slice(0, 5).map((o) => [esc(`${o.titre || o.id}${o.marchand ? ` (${o.marchand})` : ""}`), nf(o.clics)]))));
    parts.push(section("Clics par boutique", tableau(["Boutique", "Clics"],
      (t.marchands || []).slice(0, 8).map((m) => [esc(m.nom), nf(m.n)]))));
  } else {
    parts.push(section("Le site", `<p>Chiffres du site indisponibles (${esc(t?.raison || "inconnu")}).</p>`));
  }

  // Ventes
  const a = d.awin;
  if (a?.disponible) {
    const c = a.courant, p = a.precedent;
    parts.push(section("Ventes Awin", tableau(["", "Cette semaine", "Semaine d'avant"], [
      ["Clics (Awin)", nf(c.clics), nf(p.clics)],
      ["Ventes", nf(c.ventes), nf(p.ventes)],
      ["Chiffre d'affaires des boutiques", euros(c.ca), euros(p.ca)],
      ["Commissions", euros(c.commissions), euros(p.commissions)],
    ].map((l) => l.map(esc))) + (a.partenaires?.length ? tableau(["Boutique", "Clics", "Ventes", "Commissions"],
      a.partenaires.slice(0, 8).map((x) => [esc(x.nom), nf(x.clics), nf(x.ventes), esc(euros(x.commissions))])) : "")));
  } else {
    parts.push(section("Ventes Awin", `<p>Ventes Awin indisponibles (${esc(a?.raison || "inconnu")}).</p>`));
  }
  parts.push(`<p style="color:#777;font-size:13px;margin:6px 0 0">Les ventes Daisycon, Kwanko, Partnerize et Rakuten ne sont pas encore reprises ici : elles se voient dans l'espace de chaque réseau.</p>`);

  // Réseaux sociaux
  const r = d.reseaux;
  if (r?.disponible) {
    parts.push(section("Réseaux sociaux", tableau(["Réseau", "Publications", "Vues", "Évolution", "Interactions", "Abonnés"],
      (r.parReseau || []).filter((x) => x.publications || x.abonnes != null).map((x) => [
        esc(nomReseau(x.reseau)), nf(x.publications), nf(x.vues), esc(evolution(x.vues, x.precedent?.vues)), nf(x.interactions),
        esc(`${nf(x.abonnes)}${x.variationAbonnes ? ` (${x.variationAbonnes > 0 ? "+" : "−"}${Math.abs(x.variationAbonnes)})` : ""}`),
      ]))));
    if ((r.top || []).length) parts.push(section("Publications qui ont le mieux marché", tableau(["Publication", "Vues"],
      r.top.slice(0, 5).map((p) => [`${esc(nomReseau(p.reseau))} : ${p.lien ? `<a href="${esc(p.lien)}" style="color:#111">${esc(p.titre)}</a>` : esc(p.titre)}`, nf(p.vues)]))));
  } else {
    parts.push(section("Réseaux sociaux", `<p>Statistiques des réseaux indisponibles (${esc(r?.raison || "inconnu")}).</p>`));
  }

  // Audience propre et catalogue
  const au = d.audience || {};
  parts.push(section("Votre audience à vous", tableau(["", "Total"], [
    ["Inscrits à l'alerte soldes", nf(au.alerteSoldes)],
    ["Inscrits à la newsletter", nf(au.newsletter)],
    ["Articles suivis par l'alerte prix", nf(au.alertesPrix)],
  ].map((l) => l.map(esc)))));
  const cat = d.catalogue;
  if (cat?.offres) parts.push(section("Catalogue", `<p style="margin:6px 0">${nf(cat.offres)} offres, ${nf(cat.partenaires)} boutiques, ${nf(cat.marques)} marques, remise moyenne ${pct(cat.remise_moyenne)}.</p>`));

  const html = `<!DOCTYPE html><html lang="fr"><body style="margin:0;background:#f4f1ea">
<div style="max-width:640px;margin:0 auto;padding:28px 22px;background:#ffffff;color:#111;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;line-height:1.45">
<h1 style="font-size:22px;margin:0 0 6px;font-family:Georgia,serif">Le point de la semaine</h1>
${parts.join("\n")}
<p style="color:#777;font-size:12px;margin-top:28px">Rapport automatique de goldealsclub.com, envoyé chaque lundi. Détail jour par jour : tableau de bord /admin.</p>
</div></body></html>`;
  return { sujet, html, points };
}
