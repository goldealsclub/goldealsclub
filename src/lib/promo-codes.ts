// Promo codes mapping by merchant (substring, case-insensitive match on deal.merchant)
// Add or update entries here when partners share new codes.
// Offres partenaires sans code (opérations limitées dans le temps) : OFFRES_PARTENAIRES plus bas.

import { buildAwinDeeplink } from "@/lib/awin-deeplink";

export interface PromoCode {
  code: string;
  description: string; // e.g. "-5% sur tout le site"
  discountLabel: string; // short label shown in badge, e.g. "-5%"
  /** Percentage discount applied to sale_price (e.g. 5 for -5%). Used to compute estimated final price. */
  discountPercent?: number;
  conditions?: string;
  expiresAt?: string; // ISO date
  url?: string; // optional landing URL
}

export interface MerchantPromo {
  /** Substring matched against deal.merchant (case-insensitive) */
  merchantMatch: string;
  /** Display name */
  merchantName: string;
  codes: PromoCode[];
}

export const PROMO_CODES: MerchantPromo[] = [
  {
    merchantMatch: "sportisgood",
    merchantName: "Sport Is Good",
    codes: [
      {
        code: "SIG5",
        description: "-5% sur l'ensemble du site",
        discountLabel: "-5%",
        discountPercent: 5,
        conditions: "Cumulable avec les promotions en cours.",
      },
    ],
  },
];

/** Find active promo codes for a given merchant string. */
export function getPromoCodesForMerchant(merchant: string | null | undefined): PromoCode[] {
  if (!merchant) return [];
  const m = merchant.toLowerCase();
  const now = Date.now();
  const matched = PROMO_CODES.find((p) => m.includes(p.merchantMatch.toLowerCase()));
  if (!matched) return [];
  return matched.codes.filter((c) => !c.expiresAt || new Date(c.expiresAt).getTime() > now);
}

/** Get all active promo entries (for the dedicated page). */
export function getAllActivePromos(): MerchantPromo[] {
  const now = Date.now();
  return PROMO_CODES
    .map((p) => ({
      ...p,
      codes: p.codes.filter((c) => !c.expiresAt || new Date(c.expiresAt).getTime() > now),
    }))
    .filter((p) => p.codes.length > 0);
}

/**
 * Returns the best applicable promo code for a merchant (the one with the highest discountPercent).
 * Returns null if no code with a numeric discount is available.
 */
export function getBestPromoForMerchant(merchant: string | null | undefined): PromoCode | null {
  const codes = getPromoCodesForMerchant(merchant).filter((c) => typeof c.discountPercent === "number" && c.discountPercent! > 0);
  if (codes.length === 0) return null;
  return codes.reduce((best, c) => (c.discountPercent! > (best.discountPercent ?? 0) ? c : best));
}

/** Apply a promo code's percentage to a price. Returns null if not applicable. */
export function applyPromoToPrice(price: number | null | undefined, code: PromoCode | null): number | null {
  if (!price || price <= 0 || !code || !code.discountPercent) return null;
  const result = price * (1 - code.discountPercent / 100);
  return Math.round(result * 100) / 100;
}

/* -------------------------------------------------------------------------- */
/* Offres partenaires sans code : opérations datées annoncées par les         */
/* annonceurs (mail Awin). Affichées automatiquement entre debut et fin       */
/* (bandeau de l'accueil, page Codes promo, fiches produit de la boutique).   */
/* Les prix des offres ne sont PAS modifiés : la remise ne vaut que sur une   */
/* sélection choisie par la boutique.                                         */
/* -------------------------------------------------------------------------- */

export interface OffrePartenaire {
  id: string;
  /** Sous-chaîne cherchée dans deal.merchant (sans casse). */
  merchantMatch: string;
  merchantName: string;
  titre: string;
  /** Ex. « -20 % sur une sélection d'articles » */
  description: string;
  /** Libellé court, ex. « -20 % » */
  remise: string;
  /** Début et fin (ISO, avec fuseau). */
  debut: string;
  fin: string;
  /** Lien suivi (Awin) vers la page de l'opération. */
  url: string;
  conditions?: string;
}

export const OFFRES_PARTENAIRES: OffrePartenaire[] = [
  {
    // Mail Awin du 10/12/2026 (Snipes EU, annonceur 122628) : « LAST MINUTE X-MAS DEAL ».
    // Le lien Awin du mail visait snipes.com/de-de/c/sale-660 ; la page française de la
    // même catégorie est /fr-fr/c/promo-660.
    id: "snipes-xmas-2026",
    merchantMatch: "snipes",
    merchantName: "Snipes",
    titre: "Last Minute X-Mas Deal",
    description: "-20 % sur une sélection d'articles",
    remise: "-20 %",
    debut: "2026-12-11T20:00:00+01:00",
    fin: "2026-12-13T10:00:00+01:00",
    url: buildAwinDeeplink("https://www.snipes.com/fr-fr/c/promo-660", "snipes-xmas-2026", "snipes"),
    conditions: "Remise appliquée par Snipes sur les articles signalés de l'opération.",
  },
];

const enCours = (o: OffrePartenaire, now: number) =>
  new Date(o.debut).getTime() <= now && now < new Date(o.fin).getTime();

/** Offres partenaires en cours. */
export function getOffresEnCours(now: number = Date.now()): OffrePartenaire[] {
  return OFFRES_PARTENAIRES.filter((o) => enCours(o, now));
}

/** Offre en cours pour la boutique d'une offre (deal.merchant), sinon null. */
export function getOffrePourMarchand(merchant: string | null | undefined, now: number = Date.now()): OffrePartenaire | null {
  if (!merchant) return null;
  const m = merchant.toLowerCase();
  return getOffresEnCours(now).find((o) => m.includes(o.merchantMatch.toLowerCase())) ?? null;
}

const fmtFin = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit",
});
/** « jusqu'au dimanche 13 décembre à 10 h » (heure de Paris) */
export function finOffre(o: OffrePartenaire): string {
  const parts = Object.fromEntries(fmtFin.formatToParts(new Date(o.fin)).map((p) => [p.type, p.value]));
  const heure = parts.minute && parts.minute !== "00" ? `${parts.hour} h ${parts.minute}` : `${parts.hour} h`;
  return `jusqu'au ${parts.weekday} ${parts.day} ${parts.month} à ${heure}`;
}
