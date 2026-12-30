/**
 * Campagne « Soldes » (identité affiche imprimée 1955, validée le 27/12/2026).
 *
 * Les dates viennent du calendrier légal (calendrier-promos.js) : rien à saisir à la main.
 * Phases :
 *   - « avant »   : teasing, compte à rebours jusqu'au lancement (mercredi 8 h, heure de Paris) ;
 *   - « pendant » : offres soldées, démarques ;
 *   - « fin »     : dernière chance, compte à rebours jusqu'à la clôture ;
 *   - null        : campagne terminée ou désactivée → thème habituel, automatiquement.
 *
 * Aperçu : ?campagne=avant|pendant|fin|off dans l'adresse (gardé pour la visite en cours) ;
 * ?campagne=ouverture rejoue l'animation d'ouverture du 6 janvier 8 h puis affiche « pendant ».
 */
import { useEffect, useState } from "react";
import { prochainesSoldes } from "./calendrier-promos";

export type PhaseCampagne = "avant" | "pendant" | "fin";

export const CAMPAGNE = {
  /** Interrupteur général : false = thème habituel partout, immédiatement. */
  actif: true,
  /** Nombre de jours de teasing avant le lancement. */
  avantJours: 21,
  /** Nombre de derniers jours affichés en « dernière chance ». */
  finJours: 4,
};

export type EtatCampagne = {
  phase: PhaseCampagne;
  saison: "hiver" | "ete";
  annee: number;
  /** Lancement : mercredi 8 h, heure de Paris. */
  debut: Date;
  /** Clôture : mardi 23 h 59, heure de Paris. */
  fin: Date;
  apercu: boolean;
};

/** « 2027-01-06 » + heure de Paris → instant exact (hiver UTC+1, été UTC+2). */
function heureParis(jour: string, h: number, m = 0): Date {
  const [y, mo, d] = jour.split("-").map(Number);
  const ete = mo >= 4 && mo <= 10;
  return new Date(Date.UTC(y, mo - 1, d, h - (ete ? 2 : 1), m));
}

const CLE = "gdc-campagne-apercu";
const CLE_ATTENTE = "gdc-campagne-apercu-attente";
/** Aperçu forcé de l'écran d'attente du catalogue (?campagne=attente ou ?campagne=retard). */
export function apercuAttente(): "attente" | "retard" | null {
  if (typeof window === "undefined") return null;
  try { const v = sessionStorage.getItem(CLE_ATTENTE); return v === "attente" || v === "retard" ? v : null; } catch { return null; }
}

/** Aperçu de l'animation d'ouverture (?campagne=ouverture), lu une seule fois par chargement. */
let ouvertureDemandee = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("campagne") === "ouverture";
export function prendreApercuOuverture(): boolean {
  const v = ouvertureDemandee;
  ouvertureDemandee = false;
  return v;
}

function lireApercu(): PhaseCampagne | "off" | null {
  if (typeof window === "undefined") return null;
  try {
    let q = new URLSearchParams(window.location.search).get("campagne");
    // ?campagne=attente : aperçu de l'écran « Les offres arrivent… » (catalogue des soldes pas encore prêt)
    if (q === "attente" || q === "retard") { sessionStorage.setItem(CLE_ATTENTE, q); q = "pendant"; }
    else if (q) sessionStorage.removeItem(CLE_ATTENTE);
    if (q === "ouverture") q = "pendant";
    if (q && ["avant", "pendant", "fin", "off"].includes(q)) {
      sessionStorage.setItem(CLE, q);
      return q as PhaseCampagne | "off";
    }
    const s = sessionStorage.getItem(CLE);
    return s && ["avant", "pendant", "fin", "off"].includes(s) ? (s as PhaseCampagne | "off") : null;
  } catch {
    return null;
  }
}

export function etatCampagne(maintenant = new Date()): EtatCampagne | null {
  const apercu = lireApercu();
  if (apercu === "off") return null;
  const p = prochainesSoldes(maintenant);
  if (!p) return null;
  const debut = heureParis(p.debut, 8);
  const fin = heureParis(p.fin, 23, 59);
  const base = { saison: p.saison, annee: p.annee, debut, fin };
  if (apercu) return { ...base, phase: apercu, apercu: true };
  if (!CAMPAGNE.actif) return null;
  const t = maintenant.getTime();
  const jour = 86400000;
  if (t < debut.getTime() - CAMPAGNE.avantJours * jour) return null;
  if (t < debut.getTime()) return { ...base, phase: "avant", apercu: false };
  // dernier jour inclus jusqu'à minuit : retour au site habituel le lendemain à 0 h 00 pile (heure de Paris)
  if (t >= fin.getTime() + 60000) return null;
  if (t > fin.getTime() - CAMPAGNE.finJours * jour) return { ...base, phase: "fin", apercu: false };
  return { ...base, phase: "pendant", apercu: false };
}

/** État de la campagne, recalculé chaque minute (passage automatique d'une phase à l'autre). */
export function useCampagne(): EtatCampagne | null {
  const [etat, setEtat] = useState(() => etatCampagne());
  useEffect(() => {
    const id = window.setInterval(() => setEtat(etatCampagne()), 60000);
    return () => window.clearInterval(id);
  }, []);
  // page restée ouverte : bascule à la seconde près (8 h 00 le jour du lancement, minuit après le dernier jour)
  useEffect(() => {
    const prochaine = prochaineBascule(etat);
    if (prochaine === null) return;
    const delai = prochaine - Date.now() + 250;
    if (delai <= 0 || delai > 2147483000) return;
    const id = window.setTimeout(() => setEtat(etatCampagne()), delai);
    return () => window.clearTimeout(id);
  }, [etat]);
  return etat;
}

/** Instant du prochain changement de phase (lancement, « dernière chance », fin), ou null. */
export function prochaineBascule(etat: EtatCampagne | null, maintenant = new Date()): number | null {
  if (!etat || etat.apercu) return null;
  const t = maintenant.getTime();
  const jour = 86400000;
  const bornes = [etat.debut.getTime(), etat.fin.getTime() - CAMPAGNE.finJours * jour, etat.fin.getTime() + 60000];
  return bornes.find((b) => b > t) ?? null;
}

const fmtJour = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
/** « mercredi 6 janvier » */
export function jourLong(d: Date): string {
  return fmtJour.format(d);
}
