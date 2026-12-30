/**
 * Préférences « Personnaliser mes bons plans » (facultatives, gardées sur l'appareil).
 * Les tailles sont partagées avec le filtre « Mes tailles », « Dans votre taille » et l'alerte soldes.
 */
import type { Category, Deal } from "@/lib/data";
import { correspondance, mesTaillesEnregistrees, taillesDe } from "@/lib/sizes";

export interface Preferences {
  brands: string[];
  merchants: string[];
  categories: Category[];
  sizes: string[];
  budgetMax: number | null;
  remiseMin: number | null;
}

const CLE = "goldeals_user_prefs";
const CLE_TAILLES = "gdc:mes-tailles";
export const EVT_PREFERENCES = "gdc:preferences";
export const EVT_OUVRIR = "gdc:personnaliser";

export const prefsVides: Preferences = { brands: [], merchants: [], categories: [], sizes: [], budgetMax: null, remiseMin: null };

export function lirePreferences(): Preferences {
  let p: Partial<Preferences> = {};
  try { p = JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch { /* stockage indisponible */ }
  return {
    brands: Array.isArray(p.brands) ? p.brands : [],
    merchants: Array.isArray(p.merchants) ? p.merchants : [],
    categories: Array.isArray(p.categories) ? p.categories : [],
    sizes: mesTaillesEnregistrees(),
    budgetMax: typeof p.budgetMax === "number" ? p.budgetMax : null,
    remiseMin: typeof p.remiseMin === "number" ? p.remiseMin : null,
  };
}

export function enregistrerPreferences(p: Preferences) {
  try {
    const { sizes, ...reste } = p;
    localStorage.setItem(CLE, JSON.stringify(reste));
    localStorage.setItem(CLE_TAILLES, JSON.stringify(sizes));
    localStorage.setItem("goldeals_onboarding_done", "true");
  } catch { /* stockage indisponible */ }
  window.dispatchEvent(new CustomEvent(EVT_PREFERENCES));
}

export const preferencesActives = (p: Preferences) =>
  p.brands.length + p.merchants.length + p.categories.length + p.sizes.length + (p.budgetMax ? 1 : 0) + (p.remiseMin ? 1 : 0) > 0;

/** Même logique que le catalogue (DealFilters) : le compteur de l'accueil et la page ouverte concordent. */
export function correspond(d: Deal, p: Preferences): boolean {
  if (p.brands.length && !p.brands.includes(d.brand)) return false;
  if (p.merchants.length && !p.merchants.includes(d.merchant)) return false;
  if (p.categories.length && !p.categories.includes(d.category)) return false;
  if (p.sizes.length && !correspondance(taillesDe(d), p.sizes).exactes.length) return false;
  if (p.budgetMax !== null && (d.sale_price ?? 0) > p.budgetMax) return false;
  if (p.remiseMin !== null && (d.discount_percent ?? 0) < p.remiseMin) return false;
  return true;
}

/** Adresse du catalogue avec les mêmes critères. */
export function lienPreferences(p: Preferences): string {
  const u = new URLSearchParams();
  if (p.brands.length) u.set("marque", p.brands.join("~"));
  if (p.merchants.length) u.set("vendeur", p.merchants.join("~"));
  if (p.categories.length) u.set("cat", p.categories.join("~"));
  if (p.sizes.length) u.set("taille", p.sizes.join("~"));
  if (p.budgetMax !== null) u.set("prixmax", String(p.budgetMax));
  if (p.remiseMin !== null) u.set("remise", String(p.remiseMin));
  return `/category/all?${u.toString()}`;
}

export const ouvrirPersonnalisation = () => window.dispatchEvent(new CustomEvent(EVT_OUVRIR));
