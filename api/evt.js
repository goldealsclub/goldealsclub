// Collecte des clics sortants et des événements du site (favoris, partages…).
// Appelée par src/lib/track-click.ts et src/lib/track-event.ts, uniquement si
// le visiteur a accepté les cookies de mesure d'audience.
import { base, noterCollecte } from "./_lib/db.js";

const TYPES = new Set(["deal_view", "favorite_add", "favorite_remove", "share_open", "share_action", "merchant_redirect", "promo_code_copy", "compare_add", "search_query"]);
const court = (v, n) => (typeof v === "string" ? v.slice(0, n) : null);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { return res.status(400).end(); } }
  if (!b || typeof b !== "object") return res.status(400).end();
  const sql = base();
  if (!sql) return res.status(202).json({ enregistre: false });
  const deal = court(b.deal_id, 160);
  try {
    await noterCollecte(sql);
    if (b.type === "click") {
      if (!deal) return res.status(400).end();
      await sql`insert into public.outbound_clicks (deal_id, destination_url, referrer) values (${deal}, ${court(b.url, 600)}, ${court(b.path, 300)})`;
    } else if (TYPES.has(b.type)) {
      const meta = b.metadata && typeof b.metadata === "object" ? JSON.stringify(b.metadata).slice(0, 2000) : "{}";
      await sql`insert into public.events (event_type, deal_id, metadata, session_id, path) values (${b.type}, ${deal}, ${meta}::jsonb, ${court(b.session_id, 80)}, ${court(b.path, 300)})`;
    } else return res.status(400).end();
    return res.status(204).end();
  } catch (e) {
    console.error("evt", e.message);
    return res.status(500).json({ enregistre: false });
  }
}
