// Ventes Awin (API éditeur), partagées par le tableau de bord /admin et le rapport hebdomadaire.
// Jeton : variable Vercel AWIN_API_TOKEN (jamais dans le dépôt, qui est public).
import { tranches, duree } from "./periodes.js";

const PUBLISHER = process.env.AWIN_PUBLISHER_ID || "2806680";

async function getJson(url, opts = {}, timeoutMs = 20000) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// ---------- Awin ----------
// Les dates sont des jours de Paris "AAAA-MM-JJ" ; Awin découpe les journées dans le même fuseau.
async function awinReport(token, start, end) {
  const u = `https://api.awin.com/publishers/${PUBLISHER}/reports/advertiser?startDate=${start}&endDate=${end}&region=FR&timezone=Europe/Paris&dateType=transaction`;
  const rows = await getJson(u, { headers: { Authorization: `Bearer ${token}` } });
  return Array.isArray(rows) ? rows : [];
}

export function sumAwin(rows) {
  const t = { clics: 0, ventes: 0, ventesEnAttente: 0, ventesValidees: 0, ventesRefusees: 0, ca: 0, commissions: 0, commissionsValidees: 0, commissionsEnAttente: 0 };
  for (const r of rows) {
    t.clics += r.clicks || 0;
    t.ventes += r.totalNo || 0;
    t.ventesEnAttente += r.pendingNo || 0;
    t.ventesValidees += r.confirmedNo || 0;
    t.ventesRefusees += r.declinedNo || 0;
    t.ca += r.totalValue || 0;
    t.commissions += r.totalComm || 0;
    t.commissionsValidees += r.confirmedComm || 0;
    t.commissionsEnAttente += r.pendingComm || 0;
  }
  return t;
}

// Awin limite l'API à 20 appels par minute : le détail jour par jour n'est
// demandé que pour les périodes de 14 jours au plus.
const JOURS_MAX_DETAIL = 14;

export async function awinData(token, P) {
  if (!token) return { disponible: false, raison: "Jeton Awin non configuré (variable AWIN_API_TOKEN sur Vercel)." };
  try {
    const [courant, precedent] = await Promise.all([awinReport(token, P.debut, P.fin), awinReport(token, P.precedente.debut, P.precedente.fin)]);
    let parJour = null;
    if (duree(P.debut, P.fin) <= JOURS_MAX_DETAIL) {
      parJour = [];
      for (const { debut: j } of tranches(P.debut, P.fin, "jour")) {
        try {
          const s = sumAwin(await awinReport(token, j, j));
          parJour.push({ date: j, clics: s.clics, ventes: s.ventes, commissions: Math.round(s.commissions * 100) / 100 });
        } catch { parJour.push({ date: j, clics: null, ventes: null, commissions: null }); }
      }
    }
    const partenaires = courant
      .map((r) => ({
        nom: (r.advertiserName || "").replace(/\s+(FR|EU)$/i, ""),
        clics: r.clicks || 0,
        ventes: r.totalNo || 0,
        ca: Math.round((r.totalValue || 0) * 100) / 100,
        commissions: Math.round((r.totalComm || 0) * 100) / 100,
      }))
      .filter((p) => p.clics || p.ventes)
      .sort((a, b) => b.commissions - a.commissions || b.clics - a.clics);
    return { disponible: true, periode: { debut: P.debut, fin: P.fin, precedente: P.precedente, enCours: P.enCours }, courant: sumAwin(courant), precedent: sumAwin(precedent), parJour, joursMaxDetail: JOURS_MAX_DETAIL, partenaires };
  } catch (e) {
    return { disponible: false, raison: `API Awin injoignable (${e.message}). Vérifier le jeton AWIN_API_TOKEN.` };
  }
}

