import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { trackPageView, trackPageViewApresAccord } from "@/lib/track-pageview";
import { CONSENT_EVENT } from "@/lib/cookie-consent";
import { metaPageView } from "@/lib/meta-pixel";

/** Position de défilement de chaque page visitée (clé de l'entrée d'historique). */
const CLE = "gdc:defilement";
const lire = (): Record<string, number> => { try { return JSON.parse(sessionStorage.getItem(CLE) || "{}"); } catch { return {}; } };
const noter = (cle: string, y: number) => { try { const p = lire(); p[cle] = y; sessionStorage.setItem(CLE, JSON.stringify(p)); } catch { /* stockage indisponible */ } };

/**
 * - Nouvelle page : retour en haut.
 * - Bouton « retour » du navigateur : on retrouve la position dans la liste (le catalogue se
 *   recharge en quelques centaines de millisecondes, d'où les essais successifs).
 * - Filtres ou tri qui changent l'adresse (remplacement) : la page ne bouge pas.
 * Une seule mesure d'audience par page vue (pas à chaque filtre).
 */
const ScrollToTop = () => {
  const loc = useLocation();
  const type = useNavigationType();
  const cle = useRef(loc.key);
  const calme = useRef(0);
  const cheminPrecedent = useRef<string | null>(null);
  const restauration = useRef(0);

  // Changement de page : la position de la page quittée est lue AVANT que la nouvelle page ne
  // remplace l'ancienne (pendant le rendu), sinon le navigateur l'a déjà ramenée vers le haut.
  if (cle.current !== loc.key) {
    noter(cle.current, window.scrollY);
    cle.current = loc.key;
    calme.current = performance.now() + 600;
  }

  // Mémorise la position de la page en cours pendant le défilement (sauf juste après un changement de page).
  useEffect(() => {
    const surDefilement = () => { if (performance.now() > calme.current) noter(cle.current, window.scrollY); };
    // le visiteur fait défiler lui-même : on arrête de le replacer
    const stop = () => { restauration.current++; };
    window.addEventListener("scroll", surDefilement, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    return () => { window.removeEventListener("scroll", surDefilement); window.removeEventListener("wheel", stop); window.removeEventListener("touchstart", stop); };
  }, []);

  useEffect(() => {
    const memeChemin = cheminPrecedent.current === loc.pathname;
    cheminPrecedent.current = loc.pathname;
    if (type === "REPLACE" && memeChemin) return; // filtres, tri, page de résultats : rien ne bouge
    const id = ++restauration.current;
    if (type === "POP") {
      const y = lire()[loc.key];
      if (y) {
        // la liste se reconstruit : on réessaie jusqu'à ce que la page soit assez haute (5 s au plus)
        // (et pendant 1,5 s au moins : l'en-tête se replie au défilement et décale la page de ~200 px)
        let essais = 0;
        const debut = performance.now();
        const retenter = () => {
          if (id !== restauration.current) return;
          calme.current = performance.now() + 300;
          window.scrollTo(0, y);
          if ((Math.abs(window.scrollY - y) > 4 || performance.now() - debut < 1500) && essais++ < 100) window.setTimeout(retenter, 50);
        };
        retenter();
      }
    } else {
      window.scrollTo(0, 0);
    }
    trackPageView(loc.pathname + loc.search);
    metaPageView(loc.pathname);
  }, [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // visiteur qui accepte la mesure sur sa page d'arrivée (cas des visiteurs des pubs) : sa visite et sa source sont comptées
  useEffect(() => {
    const compter = () => trackPageViewApresAccord(loc.pathname + loc.search);
    window.addEventListener(CONSENT_EVENT, compter);
    return () => window.removeEventListener(CONSENT_EVENT, compter);
  }, [loc.pathname, loc.search]);
  return null;
};

export default ScrollToTop;
