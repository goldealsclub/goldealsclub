// Catalogue réellement publié sur le site (public/deals.json, reconstruit chaque nuit).
// Les tests le lisent sur disque : plus d'appel réseau à une fonction Supabase pendant le build
// (ces appels coûtaient du quota et étaient ignorés en silence quand le backend était bloqué).
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

// Boutiques retirées volontairement par les contrôles de la nuit (boutique verrouillée,
// images illisibles), notées par scripts/verification-boutiques.py et verification-images.py
// dans public/catalogue-retraits.json : { date, boutiques: { "Sport Outlet FR": "raison" } }.
export function chargerRetraitsDeLaNuit(): Record<string, string> {
  const chemin = resolve(process.cwd(), "public/catalogue-retraits.json");
  if (!existsSync(chemin)) return {};
  try {
    return JSON.parse(readFileSync(chemin, "utf-8")).boutiques ?? {};
  } catch {
    return {};
  }
}

export function chargerCataloguePublie<T = Record<string, unknown>>(): T[] | null {
  const chemin = resolve(process.cwd(), "public/deals.json");
  if (!existsSync(chemin)) return null;
  const brut = JSON.parse(readFileSync(chemin, "utf-8"));
  return Array.isArray(brut) ? brut : brut.deals ?? null;
}
