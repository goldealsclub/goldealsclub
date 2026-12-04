// Tableau de bord « Bons plans » — fonction Vercel protégée par mot de passe.
//
// Sources :
//  - historique des offres : branche git « data » (deals-history.json.gz),
//    mis à jour chaque nuit par le workflow Catalogue quotidien ;
//  - clics sortants et favoris : base Postgres Supabase (SUPABASE_DB_URL),
//    alimentée par /api/evt.
// Les calculs sont faits ici (api/_lib/deals-core.js) ; le navigateur ne
// reçoit que les chiffres et la page de détail demandée.
import { gunzipSync } from "node:zlib";
import { autorise } from "./_lib/auth.js";
import { base, noterCollecte } from "./_lib/db.js";
import { decoderHistorique, indexerEvenements, lireRequete, calculer } from "./_lib/deals-core.js";
import { jourParis } from "./_lib/periodes.js";

const HISTORIQUE = "https://raw.githubusercontent.com/goldealsclub/goldealsclub/data/deals-history.json.gz";
let cacheH = { at: 0, h: null };
let cacheE = { at: 0, ev: null };

async function historique(forcer) {
  if (!forcer && cacheH.h && Date.now() - cacheH.at < 10 * 60 * 1000) return cacheH.h;
  const r = await fetch(HISTORIQUE, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`historique HTTP ${r.status}`);
  const doc = JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"));
  cacheH = { at: Date.now(), h: decoderHistorique(doc) };
  return cacheH.h;
}

async function evenements(forcer) {
  if (!forcer && cacheE.ev && Date.now() - cacheE.at < 5 * 60 * 1000) return cacheE.ev;
  const sql = base();
  let ev;
  if (!sql) {
    ev = { disponible: false, raison: "collecte_non_configuree" };
  } else {
    try {
      await noterCollecte(sql);
      const [{ debut }] = await sql`select debut from public.goldeals_collecte where cle = 'evenements'`;
      // Seuls les événements postérieurs à la mise en service sont comptés.
      const clics = await sql`select deal_id, to_char((clicked_at at time zone 'Europe/Paris')::date, 'YYYY-MM-DD') as jour, count(*)::int as n
        from public.outbound_clicks where clicked_at >= ${debut} group by 1, 2`;
      const favoris = await sql`select deal_id, to_char((created_at at time zone 'Europe/Paris')::date, 'YYYY-MM-DD') as jour, count(*)::int as n
        from public.events where event_type = 'favorite_add' and deal_id is not null and created_at >= ${debut} group by 1, 2`;
      // Le jour de mise en service n'est mesuré qu'en partie : le suivi complet commence le lendemain.
      const j0 = jourParis(debut);
      const lendemain = new Date(Date.parse(j0 + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
      ev = { disponible: true, debut: lendemain, misEnService: new Date(debut).toISOString(), clics: indexerEvenements(clics), favoris: indexerEvenements(favoris) };
    } catch (e) {
      console.error("evenements", e.message);
      ev = { disponible: false, raison: "base_injoignable" };
    }
  }
  cacheE = { at: Date.now(), ev };
  return ev;
}

export default async function handler(req, res) {
  if (!autorise(req, res)) return;
  const forcer = req.query?.refresh === "1";
  try {
    const [h, ev] = await Promise.all([historique(forcer), evenements(forcer)]);
    const out = calculer(h, ev, lireRequete(req.query || {}), jourParis(Date.now()));
    if (out.erreur) return res.status(400).json(out);
    out.mesures.evenements.misEnService = ev.misEnService || null;
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(out);
  } catch (e) {
    console.error("admin-deals", e.message);
    return res.status(502).json({ erreur: "historique_indisponible", detail: e.message });
  }
}
