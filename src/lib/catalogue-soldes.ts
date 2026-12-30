/**
 * Le 6 janvier 2027 à partir de 8 h : la vitrine des soldes (offres, prix, rubrique « Vues dans notre
 * pub ») ne s'affiche qu'une fois le catalogue d'après l'ouverture publié et chargé dans la page.
 * Même contrôle que l'envoi de l'alerte e-mail (src/lib/fraicheur-catalogue.js) :
 *  - flux partenaires lus après 8 h (stats.json → « debut ») ;
 *  - catalogue complet ;
 *  - le fichier des offres chargé dans la page est bien celui-là (sinon il est rechargé, sans
 *    recharger la page : utile au visiteur arrivé avant 8 h).
 * En attendant : écran « C'est parti pour les soldes ! … Les offres arrivent dans quelques instants »,
 * vérification toutes les 60 s (et au retour sur l'onglet), puis bascule automatique.
 * Hors de la fenêtre (avant l'ouverture, ou à partir du 9 janvier) : rien à vérifier.
 */
import { useEffect, useState } from "react";
import { controleCatalogue } from "@/lib/fraicheur-catalogue.js";
import { OUVERTURE_SOLDES } from "@/lib/alerte-soldes.js";
import { etatCatalogueCharge, rechargerCatalogue } from "@/lib/data";
import { apercuAttente } from "@/lib/campagne";

/** Vérification active du 6 janvier 8 h au 9 janvier 0 h (les catalogues de nuit suivants sont tous postérieurs à l'ouverture). */
export const FIN_VERIFICATION_SOLDES = Date.parse("2027-01-08T23:00:00Z");
/** Au-delà de 2 h 30 d'attente (10 h 30 à Paris), le message devient celui du retard prolongé. */
export const RETARD_PROLONGE_MS = 150 * 60 * 1000;
export const PERIODE_VERIFICATION_MS = 60 * 1000;

export type EtatCatalogueSoldes = "hors" | "verification" | "attente" | "retard" | "pret";

interface Stats { debut?: string; maj?: string; offres?: number; offres_servies?: number }

/**
 * Décision pure (testée) : le catalogue chargé dans la page peut-il servir de vitrine des soldes ?
 * Renvoie aussi s'il faut recharger le fichier des offres (catalogue publié, mais la page a l'ancien).
 */
export function decider(stats: Stats | null, charge: { offres: number; lu: number; version?: string }, maintenant: number):
  { etat: Exclude<EtatCatalogueSoldes, "verification">; recharger: boolean; raison: string } {
  if (maintenant < OUVERTURE_SOLDES || maintenant >= FIN_VERIFICATION_SOLDES) return { etat: "hors", recharger: false, raison: "" };
  const attente = maintenant - OUVERTURE_SOLDES > RETARD_PROLONGE_MS ? "retard" : "attente";
  if (!stats) return { etat: attente, recharger: false, raison: "chiffres du catalogue illisibles" };
  const publie = controleCatalogue(stats, { ouverture: OUVERTURE_SOLDES });
  if (!publie.ok) return { etat: attente, recharger: false, raison: publie.raison };
  // Le fichier chargé dans la page est-il celui-là ? Exactement le même nombre d'offres, lu après sa publication.
  const maj = Date.parse(String(stats.maj || "").replace(/\+00:00$/, "Z"));
  const attendu = Number(stats.offres_servies) || Number(stats.offres);
  const memeVersion = !!charge.version && charge.version === String(stats.maj);
  if (charge.offres === attendu && (memeVersion || (Number.isFinite(maj) && charge.lu >= maj))) return { etat: "pret", recharger: false, raison: "" };
  return { etat: attente, recharger: true, raison: "catalogue publié, page à mettre à jour" };
}

const lireStats = (): Promise<Stats | null> =>
  fetch(`/stats.json?v=${Date.now()}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

/** État partagé par tous les composants de la page (une seule vérification à la fois). */
let etatPartage: EtatCatalogueSoldes = "verification";
const abonnes = new Set<(e: EtatCatalogueSoldes) => void>();
let minuterie: number | null = null;
let enCours = false;

async function verifier() {
  if (enCours) return;
  enCours = true;
  try {
    const stats = await lireStats();
    let d = decider(stats, etatCatalogueCharge(), Date.now());
    if (d.recharger && stats) {
      try {
        await rechargerCatalogue(String(stats.maj || Date.now()));
        d = decider(stats, etatCatalogueCharge(), Date.now());
      } catch { /* fichier pas encore servi par le site : nouvel essai à la prochaine vérification */ }
    }
    publier(d.etat);
  } finally {
    enCours = false;
  }
}

function publier(e: EtatCatalogueSoldes) {
  etatPartage = e;
  abonnes.forEach((f) => f(e));
  if ((e === "attente" || e === "retard") && minuterie === null && typeof window !== "undefined") {
    minuterie = window.setInterval(() => { void verifier(); }, PERIODE_VERIFICATION_MS);
    document.addEventListener("visibilitychange", surRetour);
  }
  if ((e === "pret" || e === "hors") && minuterie !== null) {
    window.clearInterval(minuterie);
    minuterie = null;
    document.removeEventListener("visibilitychange", surRetour);
  }
}
const surRetour = () => { if (document.visibilityState === "visible") void verifier(); };

/**
 * État de la vitrine des soldes. `actif` : la page est dans une phase où des offres soldées
 * seraient montrées (pendant / fin de campagne). Avant l'ouverture, toujours « hors ».
 * `loading` : le catalogue initial de la page est encore en cours de chargement.
 */
export function useCatalogueSoldes(actif: boolean, loading: boolean): EtatCatalogueSoldes {
  const apercu = apercuAttente();
  const dansFenetre = () => Date.now() >= OUVERTURE_SOLDES && Date.now() < FIN_VERIFICATION_SOLDES;
  const [etat, setEtat] = useState<EtatCatalogueSoldes>(() => (actif && dansFenetre() ? etatPartage : "hors"));
  useEffect(() => {
    if (!actif || !dansFenetre()) { setEtat("hors"); return; }
    abonnes.add(setEtat);
    setEtat(etatPartage);
    // Première vérification une fois le catalogue de la page chargé (on compare avec lui).
    if (!loading && (etatPartage === "verification" || etatPartage === "hors")) { etatPartage = "verification"; void verifier(); }
    return () => { abonnes.delete(setEtat); };
  }, [actif, loading]);
  return actif && apercu ? apercu : etat;
}

/** Pour les tests. */
export function _reinitialiser() { etatPartage = "verification"; abonnes.clear(); if (minuterie !== null) { clearInterval(minuterie); minuterie = null; } }
