/**
 * Awin MasterTag (dwin1.com) : chargé seulement après l'accord « mesure d'audience » du bandeau
 * cookies (qui annonce la mesure des clics vers les boutiques via Awin). Avant le 31/12/2026, il était
 * chargé pour tout le monde dans index.html, avant tout choix.
 * Les commissions ne dépendent pas de ce script : chaque lien d'offre passe déjà par awin1.com.
 */
import { CONSENT_EVENT, hasAnalyticsConsent } from "@/lib/cookie-consent";

export const AWIN_MASTERTAG = "https://www.dwin1.com/2806680.js";
let charge = false;

export function chargerMasterTagSiAccord(): boolean {
  if (charge || typeof document === "undefined" || !hasAnalyticsConsent()) return charge;
  // déjà présent (autre écouteur, rechargement à chaud) : pas de second chargement
  if (document.querySelector(`script[src="${AWIN_MASTERTAG}"]`)) return (charge = true);
  const s = document.createElement("script");
  s.defer = true;
  s.src = AWIN_MASTERTAG;
  document.body.appendChild(s);
  charge = true;
  return true;
}

export function installerMasterTag() {
  if (typeof window === "undefined") return;
  chargerMasterTagSiAccord();
  window.addEventListener(CONSENT_EVENT, () => chargerMasterTagSiAccord());
}
