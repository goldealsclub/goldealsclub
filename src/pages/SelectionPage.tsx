// Pages « Idées cadeaux » (/cadeaux…) et « Soldes » (/soldes…) : sélections thématiques
// du catalogue, définies dans src/lib/selections.js (mêmes textes que les pages
// pré-générées pour Google et Bing).
import { Link, useLocation } from "react-router-dom";
import { useMemo } from "react";
import { useGender } from "@/lib/gender-context";
import DealCard from "@/components/DealCard";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import DealFiltersSkeleton from "@/components/DealFiltersSkeleton";
import DealFilters from "@/components/DealFilters";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import SuivezNous from "@/components/SuivezNous";
import NotFound from "@/pages/NotFound";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import { SITE } from "@/lib/seo-text.js";
import {
  SELECTIONS, selectionParChemin, offresSelection, nomSelection, titreSelection, descriptionSelection, introSelection,
} from "@/lib/selections.js";
import type { Deal } from "@/lib/data";

const chip = (actif: boolean) =>
  `text-[10px] font-display uppercase tracking-wider px-4 py-2 border transition-colors ${
    actif
      ? "bg-primary text-primary-foreground border-primary"
      : "border-foreground/10 text-foreground/50 hover:text-foreground hover:border-foreground/30"
  }`;

const SelectionPage = () => {
  const { pathname } = useLocation();
  const selection = selectionParChemin(pathname);
  // Toutes les offres, sans le filtre de genre de l'en-tête : « Idées cadeaux pour femme »
  // doit montrer les offres femme même si le visiteur a choisi « Homme » ailleurs.
  const { allDeals, loading } = useGender();

  const offres = useMemo<Deal[]>(
    () => (selection ? (offresSelection(selection, allDeals) as Deal[]) : []),
    [selection, allDeals],
  );
  useLoadVotes(useMemo(() => offres.slice(0, 50).map((d) => d.id), [offres]));

  if (!selection) return <NotFound />;
  const voisines = SELECTIONS.filter((s) => s.groupe === selection.groupe);
  const autreGroupe = SELECTIONS.find((s) => s.groupe !== selection.groupe && !s.chemin.includes("/", 1));

  return (
    <div className="min-h-screen bg-background">
      {!loading && (
        <SEOHead
          title={titreSelection(selection)}
          description={descriptionSelection(selection, offres)}
          canonical={SITE + selection.chemin}
        />
      )}
      <Header />
      <div className="container mx-auto px-4 py-12">
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-2">{nomSelection(selection)}</h1>
        {!loading && (
          <p className="font-body text-sm text-foreground/60 mb-6 max-w-2xl leading-relaxed">{introSelection(selection, offres)}</p>
        )}

        <div className="flex flex-wrap gap-2 mb-8">
          {voisines.map((s) => (
            <Link key={s.chemin} to={s.chemin} className={chip(s.chemin === selection.chemin)}>
              {s.court}
            </Link>
          ))}
          {autreGroupe && (
            <Link to={autreGroupe.chemin} className={chip(false)}>
              {autreGroupe.groupe === "soldes" ? "Soldes" : "Idées cadeaux"}
            </Link>
          )}
        </div>

        <SuivezNous variant="bandeau" />

        {loading ? (
          <>
            <DealFiltersSkeleton />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-foreground/8">
              {Array.from({ length: 12 }).map((_, i) => (
                <DealCardSkeleton key={i} />
              ))}
            </div>
          </>
        ) : (
          <DealFilters sourceDeals={offres}>
            {(filtered) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-foreground/8">
                {filtered.map((deal, i) => (
                  <DealCard key={deal.id} deal={deal} featured={i === 0} />
                ))}
              </div>
            )}
          </DealFilters>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default SelectionPage;
