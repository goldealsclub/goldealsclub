/**
 * Nombre d'offres et de boutiques partenaires affiché sur le site (devanture, menu, « Toutes les offres »).
 * Calculé à partir du catalogue réellement chargé dans la page (le même que /category/all, tous genres
 * confondus) : jamais de chiffre écrit en dur, et il suit chaque nouveau catalogue (y compris celui
 * publié pendant la visite le 6 janvier). Tant que le catalogue n'est pas chargé : null (rien n'est affiché,
 * jamais « 0 offre »). En dessous de 100 offres (catalogue manifestement incomplet) : masqué aussi.
 */
import { useMemo } from "react";
import { useGender } from "@/lib/gender-context";
import type { Deal } from "@/lib/data";
import { nomBoutique } from "@/lib/boutiques";

export interface Compteur { offres: number; boutiques: number }

export function compter(deals: Deal[]): Compteur | null {
  if (!deals || deals.length < 100) return null;
  // Même règle que la vitrine des soldes et la barre des partenaires (« Snipes EU » = « Snipes »).
  const boutiques = new Set(deals.map((d) => nomBoutique(d.merchant).toLowerCase()).filter(Boolean));
  return { offres: deals.length, boutiques: boutiques.size };
}

export function useCompteurCatalogue(): Compteur | null {
  const { allDeals, loading } = useGender();
  return useMemo(() => (loading ? null : compter(allDeals)), [allDeals, loading]);
}

/** 16 412 → « 16 412 » (format de la langue du site : français par défaut). */
export const nombreFr = (n: number, lang = "fr") => n.toLocaleString(lang === "en" ? "en-GB" : lang === "es" ? "es-ES" : "fr-FR");
