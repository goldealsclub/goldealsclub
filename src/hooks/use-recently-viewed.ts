import { useState, useCallback } from "react";

const STORAGE_KEY = "goldeals_recently_viewed";
const MAX_ITEMS = 12;

const lire = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

/**
 * Ajoute une offre en tête des « Vus récemment » (sans doublon, 12 au plus). Utilisable hors
 * React : un clic direct vers la boutique (carte produit) compte comme une consultation.
 */
export function ajouterVu(dealId: string): string[] {
  const next = [dealId, ...lire().filter((id) => id !== dealId)].slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* stockage plein ou refusé */
  }
  return next;
}

export function useRecentlyViewed() {
  const [viewedIds, setViewedIds] = useState<string[]>(lire);

  const addViewed = useCallback((dealId: string) => {
    setViewedIds(ajouterVu(dealId));
  }, []);

  return { viewedIds, addViewed };
}
