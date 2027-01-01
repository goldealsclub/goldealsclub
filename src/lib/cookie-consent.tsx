/**
 * Consentement aux cookies : stockage + hook React.
 *
 * Trois catégories :
 *  - « nécessaires » : toujours actifs (connexion, préférences). Jamais soumis au choix.
 *  - « analytics »  : mesure d'audience interne (pages vues, clics vers les marchands, attribution par les réseaux d'affiliation : Awin, Daisycon, Kwanko).
 *  - « marketing »  : pixel Meta (mesure et ciblage des publicités Facebook / Instagram).
 *
 * Chaque catégorie est refusée tant que le visiteur n'a pas choisi. Le choix est gardé
 * 6 mois (recommandation CNIL), puis le bandeau réapparaît. Stocké dans localStorage.
 * Les composants s'abonnent via `useCookieConsent()` ; le code hors React lit
 * `hasAnalyticsConsent()` / `hasMarketingConsent()` ou écoute `CONSENT_EVENT`.
 */

import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from "react";

const STORAGE_KEY = "goldealsclub.cookie-consent.v1";
/** Durée de validité d'un choix : 6 mois. */
export const CONSENT_MAX_AGE_MS = 182 * 24 * 60 * 60 * 1000;

export type ConsentStatus = "unset" | "accepted" | "rejected";

export interface ConsentState {
  analytics: ConsentStatus;
  marketing: ConsentStatus;
  /** Date ISO du dernier choix */
  decidedAt: string | null;
}

export type ConsentChoice = { analytics: boolean; marketing: boolean };

const DEFAULT_STATE: ConsentState = { analytics: "unset", marketing: "unset", decidedAt: null };

export const CONSENT_EVENT = "goldealsclub:consent-changed";

const statut = (v: unknown): ConsentStatus => (v === "accepted" || v === "rejected" ? v : "unset");

export function readConsent(now: number = Date.now()): ConsentState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<ConsentState>;
    const decidedAt = parsed.decidedAt ?? null;
    const t = decidedAt ? Date.parse(decidedAt) : NaN;
    // Choix trop ancien (ou sans date) : on redemande.
    if (!Number.isFinite(t) || now - t > CONSENT_MAX_AGE_MS) return DEFAULT_STATE;
    return { analytics: statut(parsed.analytics), marketing: statut(parsed.marketing), decidedAt };
  } catch {
    return DEFAULT_STATE;
  }
}

function write(next: ConsentState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* stockage indisponible : le choix vaut pour la page en cours */
  }
  try {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: next }));
  } catch {
    /* ignore */
  }
}

/** Le bandeau doit-il s'afficher ? (au moins une catégorie sans choix) */
export function consentPending(state: ConsentState): boolean {
  return state.analytics === "unset" || state.marketing === "unset";
}

/** Lecture synchrone pour le code hors React (ex. trackOutboundClick). */
export function hasAnalyticsConsent(): boolean {
  return readConsent().analytics === "accepted";
}

/** Le visiteur a-t-il accepté le pixel Meta (publicité) ? */
export function hasMarketingConsent(): boolean {
  return readConsent().marketing === "accepted";
}

/** Enregistre un choix complet (bandeau, page Confidentialité). */
export function saveConsent(choice: ConsentChoice) {
  write({
    analytics: choice.analytics ? "accepted" : "rejected",
    marketing: choice.marketing ? "accepted" : "rejected",
    decidedAt: new Date().toISOString(),
  });
}

/** Compatibilité : change seulement la mesure d'audience, garde le choix publicité. */
export function setAnalyticsConsent(value: "accepted" | "rejected") {
  const cur = readConsent();
  write({ ...cur, analytics: value, decidedAt: new Date().toISOString() });
}

/** Remet tout à « non choisi » : le bandeau réapparaît. */
export function resetConsent() {
  write({ ...DEFAULT_STATE });
}

/* ─── Couche React ─── */

interface ConsentContextValue {
  state: ConsentState;
  /** Tout accepter */
  accept: () => void;
  /** Tout refuser */
  reject: () => void;
  /** Choix détaillé */
  save: (choice: ConsentChoice) => void;
  reset: () => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConsentState>(() => readConsent());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<ConsentState>).detail;
      if (detail) setState(detail);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setState(readConsent());
    };
    window.addEventListener(CONSENT_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CONSENT_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const accept = useCallback(() => saveConsent({ analytics: true, marketing: true }), []);
  const reject = useCallback(() => saveConsent({ analytics: false, marketing: false }), []);
  const save = useCallback((choice: ConsentChoice) => saveConsent(choice), []);
  const reset = useCallback(() => resetConsent(), []);

  return (
    <ConsentContext.Provider value={{ state, accept, reject, save, reset }}>
      {children}
    </ConsentContext.Provider>
  );
}

export function useCookieConsent() {
  const ctx = useContext(ConsentContext);
  if (!ctx) throw new Error("useCookieConsent must be used within ConsentProvider");
  return ctx;
}
