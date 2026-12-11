// Catalogue réellement publié sur le site (public/deals.json, reconstruit chaque nuit).
// Les tests le lisent sur disque : plus d'appel réseau à une fonction Supabase pendant le build
// (ces appels coûtaient du quota et étaient ignorés en silence quand le backend était bloqué).
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

export function chargerCataloguePublie<T = Record<string, unknown>>(): T[] | null {
  const chemin = resolve(process.cwd(), "public/deals.json");
  if (!existsSync(chemin)) return null;
  const brut = JSON.parse(readFileSync(chemin, "utf-8"));
  return Array.isArray(brut) ? brut : brut.deals ?? null;
}
