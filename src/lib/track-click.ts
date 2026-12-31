import { hasAnalyticsConsent } from "@/lib/cookie-consent";
import { metaClicBoutique } from "@/lib/meta-pixel";

/**
 * Generate a unique click reference for Awin conversion tracking.
 * Format: dealId__timestamp to correlate conversions in Awin dashboard.
 */
function generateClickRef(dealId: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${dealId}__${ts}_${rand}`;
}

/**
 * Append clickref parameter to Awin affiliate URLs for conversion tracking.
 * This allows correlating Awin conversions back to specific deals and clicks.
 */
const SOURCE_KEY = "goldeals_source";

/**
 * Source de la visite (utm_source de la page d'arrivée : pub_meta, pub_tiktok, instagram…),
 * gardée le temps de la session. Elle accompagne les clics vers Awin (clickref2) pour que
 * les ventes soient rattachées au réseau ou à la pub qui a amené le visiteur.
 */
export function sourceVisite(): string {
  try {
    const brut = new URLSearchParams(window.location.search).get("utm_source");
    const s = (brut || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);
    if (s) {
      sessionStorage.setItem(SOURCE_KEY, s);
      return s;
    }
    return sessionStorage.getItem(SOURCE_KEY) || "";
  } catch {
    return "";
  }
}

const CAMPAGNE_KEY = "gdc-utm-campaign";
/** Campagne de la visite (utm_campaign, ex. soldes_hiver_2027), gardée le temps de la session. */
export function campagneVisite(): string {
  try {
    const brut = new URLSearchParams(window.location.search).get("utm_campaign");
    const c = (brut || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
    if (c) { sessionStorage.setItem(CAMPAGNE_KEY, c); return c; }
    return sessionStorage.getItem(CAMPAGNE_KEY) || "";
  } catch {
    return "";
  }
}

export function buildAwinUrl(url: string, dealId: string): string {
  if (!url) return url;

  const clickRef = generateClickRef(dealId);
  const source = sourceVisite();

  try {
    const u = new URL(url);
    // Awin URLs support clickref parameter
    if (u.hostname.includes("awin1.com") || u.hostname.includes("awin.com")) {
      u.searchParams.set("clickref", clickRef);
      if (source) u.searchParams.set("clickref2", source);
      return u.toString();
    }
  } catch {
    // If URL parsing fails, try simple append
    if (url.includes("awin1.com") || url.includes("awin.com")) {
      const separator = url.includes("?") ? "&" : "?";
      return `${url}${separator}clickref=${encodeURIComponent(clickRef)}${source ? `&clickref2=${encodeURIComponent(source)}` : ""}`;
    }
  }

  return url;
}

/** Envoie un événement à /api/evt sans bloquer la navigation. */
export function envoyerEvenement(payload: Record<string, unknown>) {
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      if (navigator.sendBeacon("/api/evt", new Blob([body], { type: "application/json" }))) return;
    }
    fetch("/api/evt", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    /* la mesure ne doit jamais gêner la navigation */
  }
}

// Clic vers un marchand : compteur anonyme par offre et par jour (aucun identifiant),
// seulement si le visiteur a accepté la mesure d'audience. Le pixel Meta, lui, dépend
// du choix « publicité » (il ne fait rien sans cet accord).
export function trackOutboundClick(dealId: string, _destinationUrl: string) {
  metaClicBoutique(dealId);
  if (!hasAnalyticsConsent()) return;
  envoyerEvenement({ type: "click", deal_id: dealId, src: sourceVisite() || null });
}
