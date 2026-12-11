// Mesure d'audience du site : pages vues, visites, sources, clics vers les marchands,
// favoris. Compteurs agrégés par jour dans Upstash Redis (voir api/_lib/trafic.js) :
// aucune donnée personnelle, aucun cookie, aucun identifiant n'est enregistré.
// Appelée par src/lib/track-pageview.ts, track-click.ts et track-event.ts.
import { redisDisponible, pipeline } from "./_lib/redis.js";
import { source, appareil, robot, page, heureParis } from "./_lib/trafic.js";
import { jourParis } from "./_lib/periodes.js";

const TYPES = new Set(["deal_view", "favorite_add", "favorite_remove", "share_open", "share_action", "merchant_redirect", "promo_code_copy", "compare_add", "search_query", "social_follow"]);
const ID = /^[\w.:-]{1,160}$/;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { return res.status(400).end(); } }
  if (!b || typeof b !== "object") return res.status(400).end();
  if (!redisDisponible()) return res.status(202).json({ enregistre: false });
  const ua = String(req.headers["user-agent"] || "");
  if (robot(ua)) return res.status(204).end();

  const j = jourParis(Date.now());
  const hh = heureParis(Date.now());
  const cmds = [];
  const incr = (prefixe, champ) => cmds.push(["HINCRBY", `${prefixe}:${j}`, champ, 1]);

  if (b.type === "pv") {
    incr("t", "pv");
    incr("h", `p:${hh}`);
    incr("p", page(b.path));
    if (b.nouvelle) {
      cmds.push(["SET", "trafic:debut", new Date().toISOString(), "NX"]);
      incr("t", "visites");
      incr("h", `v:${hh}`);
      incr("s", source(b.src, b.ref));
      incr("d", appareil(ua));
    }
  } else if (b.type === "click") {
    if (!ID.test(String(b.deal_id || ""))) return res.status(400).end();
    incr("t", "clics");
    incr("h", `c:${hh}`);
    incr("c", b.deal_id);
  } else if (TYPES.has(b.type)) {
    if (b.type === "favorite_add" && ID.test(String(b.deal_id || ""))) { incr("t", "favoris"); incr("f", b.deal_id); }
    else incr("e", b.type);
  } else return res.status(400).end();

  try {
    await pipeline(cmds);
    return res.status(204).end();
  } catch (e) {
    console.error("evt", e.message);
    return res.status(500).json({ enregistre: false });
  }
}
