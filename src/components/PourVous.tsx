import GrilleCartes from "@/components/GrilleCartes";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
import { useGender } from "@/lib/gender-context";
import DealCard from "@/components/DealCard";
import { EVT_PREFERENCES, correspond, lienPreferences, lirePreferences, ouvrirPersonnalisation, preferencesActives, type Preferences } from "@/lib/preferences";
import { scoreOffre } from "@/lib/selections.js";
import { libelleTaille } from "@/lib/sizes";
import type { Deal } from "@/lib/data";

/**
 * « Pour vous » : les offres qui correspondent aux préférences enregistrées (marques, boutiques,
 * catégories, tailles exactes, budget, remise). Le compteur et « Tout voir » utilisent les mêmes
 * critères que le catalogue. Rien ne s'affiche sans préférences.
 */
const PourVous = ({ exclus }: { exclus?: Set<string> }) => {
  const { filteredDeals } = useGender();
  const [p, setP] = useState<Preferences>(() => lirePreferences());
  useEffect(() => {
    const maj = () => setP(lirePreferences());
    window.addEventListener(EVT_PREFERENCES, maj);
    return () => window.removeEventListener(EVT_PREFERENCES, maj);
  }, []);
  const toutes = useMemo<Deal[]>(() => (preferencesActives(p) ? filteredDeals.filter((d) => correspond(d, p)) : []), [filteredDeals, p]);
  const vitrine = useMemo(() => {
    const parMarque = new Map<string, number>();
    const out: Deal[] = [];
    for (const d of [...toutes].sort((a, b) => scoreOffre(b) - scoreOffre(a))) {
      if (exclus?.has(d.id)) continue;
      const m = d.brand.toLowerCase();
      if ((parMarque.get(m) || 0) >= 2 && p.brands.length !== 1) continue;
      parMarque.set(m, (parMarque.get(m) || 0) + 1);
      out.push(d);
      if (out.length === 8) break;
    }
    return out;
  }, [toutes, exclus, p.brands.length]);

  if (!preferencesActives(p)) return null;
  const resume = [
    ...p.brands.slice(0, 3), p.brands.length > 3 ? `+${p.brands.length - 3} marques` : "",
    ...p.merchants.map((m) => m.replace(/\s+(FR|EU)$/i, "")).slice(0, 2),
    ...p.sizes.slice(0, 3).map((k) => libelleTaille(k)),
    p.budgetMax ? `≤ ${p.budgetMax} €` : "", p.remiseMin ? `−${p.remiseMin} % et +` : "",
  ].filter(Boolean).join(" · ");

  return (
    <section className="container mx-auto px-4 py-10 md:py-16" aria-labelledby="pour-vous">
      <div className="flex items-end justify-between gap-4 mb-2">
        <h2 id="pour-vous" className="font-display text-2xl md:text-3xl tracking-wider">Pour vous</h2>
        {toutes.length > 0 && (
          <Link to={lienPreferences(p)} className="text-[11px] sm:text-xs font-display uppercase tracking-[0.15em] text-foreground/75 hover:text-foreground underline-offset-4 hover:underline transition-colors inline-flex items-center gap-1 min-h-[44px] py-2 shrink-0">
            Tout voir ({toutes.length.toLocaleString("fr-FR")}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
          </Link>
        )}
      </div>
      <p className="font-body text-xs text-foreground/55 mb-6 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>{resume}</span>
        <button type="button" onClick={ouvrirPersonnalisation} className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground">
          <SlidersHorizontal className="w-3 h-3" strokeWidth={1.5} />Modifier mes préférences
        </button>
      </p>
      {vitrine.length ? (
        <GrilleCartes>
          {vitrine.map((d) => <DealCard key={d.id} deal={d} />)}
        </GrilleCartes>
      ) : (
        <p className="font-body text-sm text-foreground/60 border border-dashed border-foreground/20 px-4 py-6 text-center">
          Aucune offre ne correspond à toutes vos préférences aujourd'hui. Élargissez-les (budget, tailles) ou revenez demain : les offres sont mises à jour chaque nuit.
        </p>
      )}
    </section>
  );
};

export default PourVous;
