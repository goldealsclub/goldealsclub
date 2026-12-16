import { useEffect, useState } from "react";
import config from "./premium.json";

/**
 * Marques premium (src/lib/premium.json) : offres hors du catalogue de tous les jours,
 * présentées seulement sur leur page de marque, sobrement (pas de pourcentage de remise
 * en gros, pas de badges, pas de comptes à rebours), comme promis à chaque marque.
 * Les offres sont dans /premium.json, fabriqué chaque nuit par scripts/separer-premium.py.
 */
export interface MarquePremium {
  slug: string;
  nom: string;
  boutiques: string[];
  site: string;
  /** Page et tuile invisibles tant que la marque n'a pas validé l'aperçu (lien ?apercu=1). */
  masquee?: boolean;
}

export interface OffrePremium {
  id: string;
  title: string;
  brand: string;
  category: string;
  gender_label?: string;
  sale_price: number | null;
  original_price: number | null;
  image_url: string;
  product_url: string;
  affiliate_url: string | null;
  merchant: string;
  currency?: string;
  premium: string;
}

export const MARQUES_PREMIUM: MarquePremium[] = config.marques;

const normaliser = (v: string) => decodeURIComponent(v || "").toLowerCase().replace(/[\s_-]+/g, " ").trim();

/** Marques premium affichées dans la barre des partenaires (pas les pages encore masquées). */
export const MARQUES_PREMIUM_VISIBLES: MarquePremium[] = MARQUES_PREMIUM.filter((m) => !m.masquee);

/**
 * Marque premium correspondant à l'adresse /brand/:brand (« hugo-boss », « HUGO BOSS »…).
 * Une marque masquée (aperçu pas encore validé) n'est trouvée qu'avec apercu = true.
 */
export function marquePremium(slugOuNom: string, apercu = false): MarquePremium | null {
  const n = normaliser(slugOuNom);
  const m = MARQUES_PREMIUM.find((x) => normaliser(x.slug) === n || normaliser(x.nom) === n) || null;
  return m && m.masquee && !apercu ? null : m;
}

let cache: Promise<OffrePremium[]> | null = null;

function chargerOffresPremium(): Promise<OffrePremium[]> {
  if (!cache) {
    cache = fetch("/premium.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : []))
      .then((liste) => (Array.isArray(liste) ? liste : []))
      .catch(() => {
        cache = null;
        return [];
      });
  }
  return cache;
}

/** Offres premium (toutes marques), chargées une seule fois par visite. */
export function useOffresPremium(): { offres: OffrePremium[]; chargement: boolean } {
  const [offres, setOffres] = useState<OffrePremium[]>([]);
  const [chargement, setChargement] = useState(true);
  useEffect(() => {
    let actif = true;
    chargerOffresPremium().then((liste) => {
      if (!actif) return;
      setOffres(liste);
      setChargement(false);
    });
    return () => {
      actif = false;
    };
  }, []);
  return { offres, chargement };
}
