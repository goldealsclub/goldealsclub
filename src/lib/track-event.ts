import { sourceVisite } from "@/lib/track-click";
import { envoyerEvenement } from "@/lib/track-click";
import { hasAnalyticsConsent } from "@/lib/cookie-consent";

const SESSION_KEY = "goldeals_session_id";

export type EventType =
  | "deal_view"
  | "favorite_add"
  | "favorite_remove"
  | "share_open"
  | "share_action"
  | "merchant_redirect"
  | "promo_code_copy"
  | "compare_add"
  | "search_query"
  | "search_no_result"
  | "filter_use"
  | "social_follow"
  | "soldes_tout_voir"
  | "alerte_inscription"
  | "alerte_cta"
  | "alerte_formulaire"
  | "alerte_personnaliser"
  | "alerte_erreur"
  | "offres_moment_cta";

function getSessionId(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "no-session";
  }
}

/**
 * Fire-and-forget event tracking. Respects cookie consent.
 */
export function trackEvent(
  eventType: EventType,
  options: { dealId?: string; metadata?: Record<string, unknown> } = {}
) {
  if (!hasAnalyticsConsent()) return;

  envoyerEvenement({
    type: eventType,
    deal_id: options.dealId ?? null,
    // source de la pub (utm_source gardé pour la session) : performances par source dans le tableau de bord
    metadata: { src: sourceVisite() || null, ...(options.metadata ?? {}) },
    session_id: getSessionId(),
    path: typeof window !== "undefined" ? window.location.pathname : null,
  });
}
