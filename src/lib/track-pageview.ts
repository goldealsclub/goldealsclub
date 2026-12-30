import { envoyerEvenement } from "@/lib/track-click";
import { hasAnalyticsConsent } from "@/lib/cookie-consent";

const LAST_PATH_KEY = "goldeals_last_tracked_path";
const LAST_TIME_KEY = "goldeals_last_tracked_time";
const VISITE_KEY = "goldeals_visite";
const DEDUP_MS = 1500;

/**
 * Mesure d'audience anonyme : envoie une page vue à /api/evt, qui ne conserve que des
 * totaux par jour (pages vues, visites, source, type d'appareil). Aucun cookie ni
 * identifiant : la première page d'un onglet compte comme une visite (marqueur de
 * session local, jamais transmis). Seulement si le visiteur a accepté la mesure d'audience.
 */
export function trackPageView(path: string) {
  if (!hasAnalyticsConsent()) return;
  // Les pages d'administration ne sont pas de l'audience : elles faussaient les statistiques.
  if (path === "/admin" || path.startsWith("/admin/")) return;
  let nouvelle = false;
  try {
    const lastPath = sessionStorage.getItem(LAST_PATH_KEY);
    const lastTime = Number(sessionStorage.getItem(LAST_TIME_KEY) || 0);
    const now = Date.now();
    if (lastPath === path && now - lastTime < DEDUP_MS) return;
    sessionStorage.setItem(LAST_PATH_KEY, path);
    sessionStorage.setItem(LAST_TIME_KEY, String(now));
    if (!sessionStorage.getItem(VISITE_KEY)) {
      nouvelle = true;
      sessionStorage.setItem(VISITE_KEY, "1");
    }
  } catch {
    // stockage indisponible : la page est comptée, pas la visite
  }
  const src = (() => { try { return new URLSearchParams(window.location.search).get("utm_source"); } catch { return null; } })();
  envoyerEvenement({ type: "pv", path, ref: nouvelle ? document.referrer || null : null, src: nouvelle ? src : null, nouvelle });
}

/**
 * Accord donné sur la page d'arrivée (bandeau cookies) : la page en cours n'avait pas pu être comptée.
 * On la compte une fois, avec sa source (utm_source), sans doublon si elle l'a déjà été.
 */
export function trackPageViewApresAccord(path: string) {
  if (!hasAnalyticsConsent()) return;
  try { if (sessionStorage.getItem(LAST_PATH_KEY) === path) return; } catch { /* rien */ }
  trackPageView(path);
}
