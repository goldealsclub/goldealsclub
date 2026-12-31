/**
 * Clic sur « Voir les offres du moment » / « Toutes les offres » (vers /category/all) : événement
 * offres_moment_cta, envoyé seulement avec l'accord « mesure d'audience » (track-event), jamais bloquant.
 * Emplacements : devanture_accueil, devanture_page, menu, menu_mobile, confirmation_alerte, bons_plans,
 * soldes_page, accueil, attente_catalogue…
 */
import { trackEvent } from "@/lib/track-event";
import { campagneVisite, sourceVisite } from "@/lib/track-click";
import { etatCampagne } from "@/lib/campagne";

export const appareil = (): "mobile" | "tablette" | "ordinateur" => {
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;
  return w < 768 ? "mobile" : w < 1024 ? "tablette" : "ordinateur";
};

export function suivreOffresMoment(emplacement: string) {
  try {
    trackEvent("offres_moment_cta", {
      metadata: {
        emplacement,
        page: window.location.pathname,
        src: sourceVisite() || null,
        campagne: campagneVisite() || null,
        appareil: appareil(),
        phase: etatCampagne()?.phase || "hors_campagne",
      },
    });
  } catch { /* la mesure ne bloque jamais la navigation */ }
}
