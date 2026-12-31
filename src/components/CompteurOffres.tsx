import { useEffect, useRef, useState } from "react";
import { nombreFr, useCompteurCatalogue } from "@/lib/compteur-catalogue";
import { useI18n } from "@/lib/i18n";

const TEXTES = {
  fr: { offres: "offres", dispo: " disponibles", boutiques: "boutiques partenaires", lecteur: (o: string, b: number) => `${o} offres disponibles dans ${b} boutiques partenaires` },
  en: { offres: "deals", dispo: " available", boutiques: "partner stores", lecteur: (o: string, b: number) => `${o} deals available from ${b} partner stores` },
  es: { offres: "ofertas", dispo: " disponibles", boutiques: "tiendas asociadas", lecteur: (o: string, b: number) => `${o} ofertas disponibles en ${b} tiendas asociadas` },
};

/**
 * « 16 412 offres · 30 boutiques partenaires » — chiffres réels du catalogue chargé (voir
 * src/lib/compteur-catalogue.ts). Place réservée tant qu'ils ne sont pas connus (aucun décalage,
 * jamais « 0 offre ») ; masqué si le catalogue est indisponible. Petit défilement mécanique des
 * chiffres à l'arrivée (désactivé si le visiteur réduit les animations).
 */
function useDefilement(cible: number | null): number | null {
  const [v, setV] = useState<number | null>(cible);
  const precedent = useRef<number | null>(null);
  useEffect(() => {
    if (cible === null) { setV(null); return; }
    const reduit = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const depart = precedent.current ?? Math.round(cible * 0.94);
    precedent.current = cible;
    if (reduit || depart === cible) { setV(cible); return; }
    let raf = 0;
    const t0 = performance.now();
    const pas = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      const e = 1 - Math.pow(1 - k, 3);
      setV(Math.round(depart + (cible - depart) * e));
      if (k < 1) raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [cible]);
  return v;
}

export default function CompteurOffres({ className = "", court = false }: { className?: string; court?: boolean }) {
  const c = useCompteurCatalogue();
  const { lang } = useI18n();
  const T = TEXTES[lang as keyof typeof TEXTES] || TEXTES.fr;
  const offres = useDefilement(c?.offres ?? null);
  // Place réservée (même hauteur) pendant le chargement : rien ne bouge quand les chiffres arrivent.
  if (!c || offres === null) return <p className={`compteur-offres compteur-offres--vide ${className}`} aria-hidden="true">&nbsp;</p>;
  return (
    <p className={`compteur-offres ${className}`}>
      {/* lecteurs d'écran : la valeur finale, pas le défilement */}
      <span className="sr-only">{T.lecteur(nombreFr(c.offres, lang), c.boutiques)}</span>
      <span aria-hidden="true">
        <b className="compteur-offres-n">{nombreFr(offres, lang)}</b> {T.offres}{court ? "" : T.dispo} <span className="compteur-offres-sep">·</span>{" "}
        <b className="compteur-offres-n">{c.boutiques}</b> {T.boutiques}
      </span>
    </p>
  );
}
