import { useEffect, useState } from "react";

export type Populaire = { id: string; clics: number; favoris: number };

let cache: Promise<Map<string, Populaire>> | null = null;

function charger(): Promise<Map<string, Populaire>> {
  if (!cache) {
    cache = fetch("/api/populaires")
      .then((r) => (r.ok ? r.json() : { offres: [] }))
      .then((j) => new Map<string, Populaire>((j.offres || []).map((o: Populaire) => [o.id, o])))
      .catch(() => new Map());
  }
  return cache;
}

/**
 * Intérêt réel des visiteurs sur 7 jours (clics vers la boutique, favoris), par offre.
 * Carte vide tant que rien n'est chargé ou si la mesure est indisponible.
 */
export function usePopulaires(): Map<string, Populaire> {
  const [m, setM] = useState<Map<string, Populaire>>(new Map());
  useEffect(() => {
    let actif = true;
    charger().then((x) => actif && setM(x));
    return () => { actif = false; };
  }, []);
  return m;
}

/** Libellé honnête du compteur, ou null en dessous du seuil (un chiffre de 1 n'aide personne). */
export function libelleInteret(p: Populaire | undefined, seuil = 2): string | null {
  if (!p || p.clics < seuil) return null;
  return `${p.clics} clics vers la boutique cette semaine`;
}
