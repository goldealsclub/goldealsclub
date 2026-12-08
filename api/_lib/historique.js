// Historique des offres (branche git « data », mis à jour chaque nuit), partagé par
// les tableaux de bord « Bons plans » et « Trafic du site ».
import { gunzipSync } from "node:zlib";
import { decoderHistorique } from "./deals-core.js";

const HISTORIQUE = "https://raw.githubusercontent.com/goldealsclub/goldealsclub/data/deals-history.json.gz";
let cache = { at: 0, h: null };

export async function historique(forcer) {
  if (!forcer && cache.h && Date.now() - cache.at < 10 * 60 * 1000) return cache.h;
  const r = await fetch(HISTORIQUE, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`historique HTTP ${r.status}`);
  const doc = JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"));
  cache = { at: Date.now(), h: decoderHistorique(doc) };
  return cache.h;
}
