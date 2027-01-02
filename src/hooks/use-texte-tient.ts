import { useLayoutEffect, useRef, useState } from "react";

// Un seul observateur pour toutes les cartes (48 par page) : moins coûteux qu'un par carte.
const rappels = new Map<Element, () => void>();
let obs: ResizeObserver | null = null;
const observateur = () => {
  if (!obs && typeof ResizeObserver !== "undefined") {
    obs = new ResizeObserver((entrees) => { for (const e of entrees) rappels.get(e.target)?.(); });
  }
  return obs;
};

/**
 * Le texte long tient-il dans son bouton ? (02/01/2027) « Voir l'offre chez Atmosfera Sport »
 * était tronqué sur téléphone (48 boutons sur 48 à 320-390 px) : le bouton affiche alors
 * « Voir l'offre » ; le nom de la boutique reste visible au-dessus (« NIKE · chez … »).
 * On mesure le texte long (caché en dehors du flux) contre la largeur disponible.
 */
export function useTexteTient<T extends HTMLElement, M extends HTMLElement>(cle: string) {
  const conteneur = useRef<T>(null);
  const mesure = useRef<M>(null);
  const [tient, setTient] = useState(true);
  useLayoutEffect(() => {
    const c = conteneur.current;
    const m = mesure.current;
    if (!c || !m) return;
    const verifier = () => {
      const st = getComputedStyle(c);
      const dispo = c.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - 22; // flèche + espace
      setTient(m.scrollWidth <= dispo);
    };
    verifier();
    const o = observateur();
    if (!o) return;
    rappels.set(c, verifier);
    o.observe(c);
    return () => { o.unobserve(c); rappels.delete(c); };
  }, [cle]);
  return { conteneur, mesure, tient };
}
