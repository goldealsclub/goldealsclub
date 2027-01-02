// Clic vers la boutique partenaire : un seul point d'entrée pour tout le site (cartes, fiche offre,
// comparateur, vitrine des soldes, pages premium, « Vus dans notre pub »…).
//   - lien : le lien affilié vérifié (src/lib/affiliation.js), avec les sous-identifiants officiels
//     du réseau (référence du clic, source de la visite, emplacement) ; null si le lien n'est pas
//     vérifié : aucune redirection marchande n'est alors proposée ;
//   - mesure : un seul événement par clic (compteur de clics + « merchant_redirect » enrichi), sans
//     jamais retarder l'ouverture de la boutique, et seulement avec le consentement du visiteur ;
//   - historique : l'article rejoint « Vus récemment », comme s'il avait ouvert la fiche.
import { lienSortant, analyserLien } from "@/lib/affiliation.js";
import { trackOutboundClick, sourceVisite, campagneVisite } from "@/lib/track-click";
import { trackEvent } from "@/lib/track-event";
import { hasAnalyticsConsent } from "@/lib/cookie-consent";
import { ajouterVu } from "@/hooks/use-recently-viewed";

/** Offre minimale pour un clic marchand (Deal du catalogue ou offre premium). */
export interface OffreCliquable {
  id: string;
  merchant?: string | null;
  brand?: string | null;
  affiliate_url?: string | null;
  source?: string | null;
  sale_price?: number | null;
  discount_percent?: number | null;
}

/** Zone cliquée dans la carte : photo, titre, prix, bouton… (analyse des emplacements efficaces). */
export type ZoneClic = "photo" | "titre" | "prix" | "bouton" | "badge" | "carte";

/** Référence du clic pour le réseau (Awin clickref) : offre + instant, sans donnée personnelle. */
function referenceClic(id: string): string {
  return `${id}__${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Lien affilié à ouvrir, ou null si l'offre n'a pas de lien affilié vérifié. Les sous-identifiants
 * (référence du clic, source, emplacement) ne sont ajoutés qu'avec l'accord du visiteur pour la
 * mesure d'audience ; sans cet accord, le lien affilié reste intact (la vente est attribuée quand même).
 */
export function lienOffre(offre: OffreCliquable, emplacement: string): string | null {
  if (!hasAnalyticsConsent()) return lienSortant(offre, {});
  return lienSortant(offre, { ref: referenceClic(offre.id), source: sourceVisite(), emplacement });
}

const appareil = () => {
  if (typeof window === "undefined") return "";
  const w = window.innerWidth;
  return w < 640 ? "mobile" : w < 1024 ? "tablette" : "ordinateur";
};

/**
 * À appeler dans le onClick du lien vers la boutique. Met à jour le lien (référence de clic
 * fraîche) juste avant la navigation, enregistre le clic, ajoute l'offre aux « Vus récemment ».
 */
// Double clic / double tap (02/01/2027) : un seul onglet ouvert et un seul clic compté par offre
// dans un intervalle de 1,5 s.
let dernier: { id: string; t: number } | null = null;
export const DELAI_DOUBLE_CLIC_MS = 1500;
export function estDoubleClic(id: string, maintenant = Date.now()): boolean {
  const doublon = !!dernier && dernier.id === id && maintenant - dernier.t < DELAI_DOUBLE_CLIC_MS;
  if (!doublon) dernier = { id, t: maintenant };
  return doublon;
}

/** false : second clic rapproché sur la même offre, à ignorer (l'appelant annule la navigation). */
export function clicOffre(offre: OffreCliquable, emplacement: string, zone: ZoneClic, cible?: HTMLAnchorElement | null): boolean {
  if (estDoubleClic(offre.id)) return false;
  const frais = lienOffre(offre, emplacement);
  if (cible && frais) cible.href = frais;
  try {
    ajouterVu(offre.id);
  } catch {
    /* stockage local indisponible : sans effet sur la redirection */
  }
  trackOutboundClick(offre.id, frais || "");
  trackEvent("merchant_redirect", {
    dealId: offre.id,
    metadata: {
      merchant: offre.merchant || "",
      source: emplacement, // nom historique de l'emplacement (tableau de bord, « vus dans notre pub »)
      zone,
      reseau: analyserLien(offre).reseau || "",
      marque: offre.brand || "",
      prix: offre.sale_price ?? null,
      remise: offre.discount_percent ?? null,
      campagne: campagneVisite() || null,
      appareil: appareil(),
    },
  });
  return true;
}
