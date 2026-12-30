// Pure pipeline logic for deals-json, extracted to be unit-testable
// without hitting the live database. Reproduces the merchant starvation
// guarantees: PROTECTED_MERCHANTS are always queried, per-merchant
// pagination caps individual feeds, and dedup preserves color variants.

export const PROTECTED_MERCHANTS = [
  "Snipes EU",
  "Sneakin FR",
  "Sport Outlet FR",
  "Sport Is Good FR",
  "Kappa FR",
  "Training Fit FR",
  "PlanetFoot",
  "JD Sports FR",
  "Direct Running FR",
  "Atmosfera Sport FR",
  "Basket Center FR",
  "Sneakids FR",
  "Foot Store FR",
  "Puma FR",
  "Superdry FR",
  "DressInn FR",
  "RunnerInn FR",
  "GoalInn FR",
  "TrainInn FR",
  "KidInn FR",
  "TrekkInn FR",
  "XtremeInn FR",
  "SnowInn FR",
  "Place des Tendances FR",
  "Blue Tomato FR",
  "Zadig&Voltaire FR",
  "Stella McCartney FR",
  "Giglio FR",
  "Citadium FR",
  // Wilson (Daisycon, acceptée le 23/12/2026) : chaussures et vêtements seulement.
  "Wilson FR",
  // Awin (acceptés le 28/12/2026) : importés mais jamais repérés, faute de figurer dans les
  // 5 000 dernières lignes : toute nouvelle boutique doit être listée ici.
  "Handball Store FR",
  "Direct Volley FR",
  // Daisycon (acceptée le 29/12/2026).
  "Dr. Martens FR",
  "AllSaints FR",
  // Kwanko (acceptés le 17/12/2026)
  "Kaporal FR",
  "Geographical Norway FR",
  "Deeluxe FR",
  "Sarenza FR",
  "Salomon FR",
  "i-Run FR",
];

export const PER_MERCHANT_CAP = 2500;

/**
 * Plafonds spécifiques. Snipes EU réimporte plusieurs fois le même produit
 * par jour : sur les 2500 lignes les plus récentes, seules ~17 % portent un
 * prix barré (40 % sur l'ensemble du flux) et la dédup n'en garde que ~510
 * produits uniques. On élargit donc sa fenêtre pour retrouver le catalogue
 * réel et les prix barrés.
 */
export const MERCHANT_CAPS: Record<string, number> = {
  "Snipes EU": 6000,
  // Une ligne par taille : 2500 lignes ne donnent parfois que ~750 produits distincts.
  "Training Fit FR": 9000,
  "Sport Is Good FR": 6000,
  // ~27 000 lignes (une par taille) pour ~7 500 produits après filtrage des marques.
  "Direct Running FR": 9000,
  "Atmosfera Sport FR": 9000,
  "Basket Center FR": 9000,
  // Enfant : une ligne par taille, ~115 000 lignes en promo avant filtrage des marques.
  "Sneakids FR": 9000,
  // Football : ~150 000 lignes avant filtrage des marques, une ligne par taille.
  "Foot Store FR": 9000,
  // Daisycon (campagnes de marque) : une ligne par taille.
  "Puma FR": 9000,
  "Superdry FR": 6000,
  // Tradeinn (Daisycon) : marques sport / streetwear seulement, une ligne par taille.
  "DressInn FR": 12000,
  "RunnerInn FR": 9000,
  "GoalInn FR": 6000,
  "TrainInn FR": 6000,
  // Place des Tendances (Daisycon) : marques sport / streetwear seulement, une ligne par taille.
  "Place des Tendances FR": 9000,
  // Citadium (Daisycon) : concept store streetwear, ~14 000 lignes en promo (une par taille) pour ~5 900 modèles.
  "Citadium FR": 15000,
  // Blue Tomato (Awin, flux « Model Feed ») : une ligne par modèle, rayon streetwear et chaussures seulement.
  "Blue Tomato FR": 6000,
  // Kwanko (flux Shopify) : une ligne par taille.
  "Kaporal FR": 6000,
  "Geographical Norway FR": 9000,
  "Deeluxe FR": 9000,
  "Sarenza FR": 9000,
  "Salomon FR": 9000,
  "i-Run FR": 9000,
  // Handball Store / Direct Volley (même plateforme que Basket Center) : une ligne par taille.
  "Handball Store FR": 9000,
  "Direct Volley FR": 9000,
  // Dr. Martens (Daisycon) : ~3 700 lignes dont ~950 en promo.
  "Dr. Martens FR": 6000,
  "AllSaints FR": 6000,
};
export const PAGE = 1000;
export const RECENT_DISCOVERY_LIMIT = 5000;

export interface DealRow {
  id: string;
  title?: string;
  brand?: string;
  merchant: string;
  image_url?: string | null;
  // Other fields are not used by the pipeline logic itself.
  [k: string]: unknown;
}

/**
 * Minimal interface the pipeline needs from the DB layer. Keeps the
 * implementation independent from `@supabase/supabase-js` so we can
 * swap in a deterministic in-memory store for tests.
 */
export interface DealsRepo {
  /** Returns the most-recent N merchant labels (with duplicates allowed). */
  recentMerchants(limit: number): Promise<string[]>;
  /** Page rows for a single merchant, ordered by detected_at desc. */
  pageForMerchant(merchant: string, from: number, to: number): Promise<DealRow[]>;
}

/**
 * Builds the ordered list of merchants to query. PROTECTED_MERCHANTS
 * always come first and are never dropped, regardless of what the
 * recent-discovery scan returns.
 */
export function buildMerchantList(
  protectedMerchants: string[],
  recentMerchants: string[],
): string[] {
  return Array.from(
    new Set([
      ...protectedMerchants,
      ...recentMerchants.filter(Boolean),
    ]),
  );
}

/**
 * Dedup that preserves color variants: same merchant + same image = dup.
 * Falls back to (brand, title) when image is missing.
 *
 * IMPORTANT: when several rows share the same dedup key, we KEEP the one
 * that has a real strikethrough price (original_price > sale_price).
 * Without this, Snipes (which re-imports the same product several times
 * per day, sometimes losing the RRP on the freshest re-import) was
 * dropping ~96 % of its strikethrough prices because `detected_at DESC`
 * surfaced the RRP-less variant first. See site-audit "Snipes RRP ≥ 20 %".
 */
export function dedupePreservingColors(rows: DealRow[]): DealRow[] {
  const norm = (s: string | null | undefined) =>
    (s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const hasRrp = (r: DealRow): boolean => {
    const o = Number((r as any).original_price);
    const s = Number((r as any).sale_price);
    return Number.isFinite(o) && Number.isFinite(s) && o > s;
  };

  const indexByKey = new Map<string, number>();
  const out: DealRow[] = [];
  // Tailles : chaque ligne du flux est une taille d'un coloris → on les réunit par coloris.
  const taillesParCle = new Map<string, Set<string>>();
  const cleDe: string[] = [];
  for (const r of rows) {
    const merchant = norm(r.merchant);
    const img = (r.image_url || "").toString().trim();
    const k = img
      ? `${merchant}|img:${img}`
      : `${merchant}|t:${norm(r.brand)}|${norm(r.title)}`;
    const taille = ((r as any).size ?? "").toString().trim();
    if (taille) {
      if (!taillesParCle.has(k)) taillesParCle.set(k, new Set());
      taillesParCle.get(k)!.add(taille);
    }
    const existingIdx = indexByKey.get(k);
    if (existingIdx === undefined) {
      indexByKey.set(k, out.length);
      cleDe.push(k);
      out.push(r);
      continue;
    }
    // Prefer the variant with a real RRP over the one without.
    const existing = out[existingIdx];
    if (!hasRrp(existing) && hasRrp(r)) {
      out[existingIdx] = r;
    }
  }
  return out.map((r, i) => {
    const { size: _taille, ...reste } = r as any;
    const tailles = taillesParCle.get(cleDe[i]);
    return (tailles && tailles.size ? { ...reste, sizes: [...tailles].slice(0, 60) } : reste) as DealRow;
  });
}

/**
 * Full pipeline: discover merchants → fetch per-merchant pages capped at
 * PER_MERCHANT_CAP → dedupe by id → dedupe preserving color variants.
 *
 * `queriedMerchants` is exposed for tests to assert that PROTECTED_MERCHANTS
 * were actually queried even when the recent-discovery scan misses them.
 */
export async function runPipeline(
  repo: DealsRepo,
  opts: {
    protectedMerchants?: string[];
    perMerchantCap?: number;
    page?: number;
    recentDiscoveryLimit?: number;
  } = {},
): Promise<{ deals: DealRow[]; queriedMerchants: string[] }> {
  const protectedM = opts.protectedMerchants ?? PROTECTED_MERCHANTS;
  const cap = opts.perMerchantCap ?? PER_MERCHANT_CAP;
  const page = opts.page ?? PAGE;
  const discoveryLimit = opts.recentDiscoveryLimit ?? RECENT_DISCOVERY_LIMIT;

  const recent = await repo.recentMerchants(discoveryLimit);
  const merchants = buildMerchantList(protectedM, recent);

  const collected: DealRow[] = [];
  const seenIds = new Set<string>();

  for (const merchant of merchants) {
    const merchantCap = MERCHANT_CAPS[merchant] ?? cap;
    for (let from = 0; from < merchantCap; from += page) {
      const to = Math.min(from + page, merchantCap) - 1;
      const rows = await repo.pageForMerchant(merchant, from, to);
      if (!rows || rows.length === 0) break;
      for (const r of rows) {
        if (r?.id && !seenIds.has(r.id)) {
          seenIds.add(r.id);
          collected.push(r);
        }
      }
      if (rows.length < to - from + 1) break;
    }
  }

  return {
    deals: dedupePreservingColors(collected),
    queriedMerchants: merchants,
  };
}
