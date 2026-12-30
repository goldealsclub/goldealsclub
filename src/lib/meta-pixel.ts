/**
 * Pixel Meta (Facebook / Instagram), chargé UNIQUEMENT si le visiteur a accepté
 * la catégorie « publicité » du bandeau cookies. Sans accord : aucun script Meta,
 * aucun cookie _fbp, aucun appel à facebook.com.
 *
 * Événements envoyés :
 *  - PageView        : chaque page du site (hors pages d'administration) ;
 *  - ViewContent     : fiche d'une offre (content_ids = id de l'offre, comme dans le catalogue Meta) ;
 *  - ClicBoutique    : clic vers le site du marchand (événement personnalisé, sert de conversion).
 *
 * La configuration automatique de Meta est coupée (pas de collecte des boutons ni des formulaires).
 */

import { CONSENT_EVENT, hasMarketingConsent, type ConsentState } from "@/lib/cookie-consent";

/** Identifiant du pixel « Goldeals Club - site web » (public : il figure dans le code de toute page qui l'utilise). */
const ID_PAR_DEFAUT = "2527237964752417";
export const META_PIXEL_ID: string =
  String(import.meta.env.VITE_META_PIXEL_ID ?? "").trim() || ID_PAR_DEFAUT;

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

let initialise = false;

const estAdmin = (path: string) => path === "/admin" || path.startsWith("/admin/");

function fbq(...args: unknown[]) {
  try {
    window.fbq?.(...args);
  } catch {
    /* le pixel ne doit jamais gêner la navigation */
  }
}

/** Charge le script Meta et initialise le pixel (une seule fois, après accord). */
function charger(): boolean {
  if (typeof window === "undefined" || !META_PIXEL_ID) return false;
  if (initialise) return true;
  if (!window.fbq) {
    const n = function (...args: unknown[]) {
      if (n.callMethod) n.callMethod(...args);
      else n.queue.push(args);
    } as Fbq;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    window.fbq = n;
    if (!window._fbq) window._fbq = n;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
  }
  fbq("set", "autoConfig", false, META_PIXEL_ID);
  fbq("consent", "grant");
  fbq("init", META_PIXEL_ID);
  initialise = true;
  return true;
}

function pret(): boolean {
  if (!hasMarketingConsent()) return false;
  if (typeof window !== "undefined" && estAdmin(window.location.pathname)) return false;
  return charger();
}

/** Page vue (appelée à chaque changement de page). */
export function metaPageView(path: string) {
  if (estAdmin(path) || !pret()) return;
  fbq("track", "PageView");
}

export interface OffrePixel {
  id: string;
  title?: string | null;
  brand?: string | null;
  category?: string | null;
  merchant?: string | null;
  sale_price?: number | string | null;
  currency?: string | null;
}

const prix = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined;
};

/** Fiche d'une offre consultée. */
export function metaViewContent(o: OffrePixel) {
  if (!o?.id || !pret()) return;
  const value = prix(o.sale_price);
  fbq("track", "ViewContent", {
    content_ids: [o.id],
    content_type: "product",
    content_name: o.title || undefined,
    content_category: o.category || undefined,
    ...(value ? { value, currency: o.currency || "EUR" } : {}),
  });
}

/** Clic vers le site d'un marchand (la conversion qui compte pour Goldeals). */
export function metaClicBoutique(dealId: string, o?: Partial<OffrePixel>) {
  if (!dealId || !pret()) return;
  const value = prix(o?.sale_price);
  fbq("trackCustom", "ClicBoutique", {
    content_ids: [dealId],
    content_type: "product",
    ...(o?.merchant ? { marchand: o.merchant } : {}),
    ...(value ? { value, currency: o?.currency || "EUR" } : {}),
  });
}

// Accord donné ou retiré en cours de visite (bandeau, page Confidentialité).
// Un seul écouteur à la fois (rechargement à chaud en développement, tests).
if (typeof window !== "undefined") {
  const w = window as Window & { __goldealsPixelEcoute?: EventListener };
  if (w.__goldealsPixelEcoute) window.removeEventListener(CONSENT_EVENT, w.__goldealsPixelEcoute);
  let avant = hasMarketingConsent();
  w.__goldealsPixelEcoute = (e: Event) => {
    const etat = (e as CustomEvent<ConsentState>).detail;
    const maintenant = etat?.marketing === "accepted";
    if (maintenant && !avant) {
      // Accord donné (ou redonné) : on compte la page en cours.
      if (initialise) fbq("consent", "grant");
      metaPageView(window.location.pathname);
    } else if (!maintenant && avant && initialise) {
      fbq("consent", "revoke");
    }
    avant = maintenant;
  };
  window.addEventListener(CONSENT_EVENT, w.__goldealsPixelEcoute);
}

/** Inscription confirmée à l'alerte soldes (aucune donnée personnelle transmise). */
export function metaLead(emplacement: string) {
  if (!pret()) return;
  fbq("track", "Lead", { content_name: "alerte_soldes", content_category: emplacement });
}
