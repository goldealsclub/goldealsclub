import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { trackPageView, trackPageViewApresAccord } from "@/lib/track-pageview";
import { CONSENT_EVENT } from "@/lib/cookie-consent";
import { metaPageView } from "@/lib/meta-pixel";

/** Position de défilement de chaque page visitée (clé de l'entrée d'historique). */
const CLE = "gdc:defilement";
const lire = (): Record<string, number> => { try { return JSON.parse(sessionStorage.getItem(CLE) || "{}"); } catch { return {}; } };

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
  const cheminPrecedent = useRef<string | null>(null);

  // Mémorise la position de la page en cours pendant le défilement.
  useEffect(() => {
    cle.current = loc.key;
    let raf = 0;
    const noter = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        try { const p = lire(); p[cle.current] = window.scrollY; sessionStorage.setItem(CLE, JSON.stringify(p)); } catch { /* stockage indisponible */ }
      });
    };
    window.addEventListener("scroll", noter, { passive: true });
    return () => { window.removeEventListener("scroll", noter); cancelAnimationFrame(raf); };
  }, [loc.key]);

  useEffect(() => {
    const memeChemin = cheminPrecedent.current === loc.pathname;
    cheminPrecedent.current = loc.pathname;
    if (type === "REPLACE" && memeChemin) return; // filtres, tri, page de résultats : rien ne bouge
    if (type === "POP") {
      const y = lire()[loc.key];
      if (y) {
        let essais = 0;
        const retenter = () => {
          window.scrollTo(0, y);
          if (Math.abs(window.scrollY - y) > 4 && essais++ < 120) window.setTimeout(retenter, 50);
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
