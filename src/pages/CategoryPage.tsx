import { useParams, Link, Navigate, useSearchParams } from "react-router-dom";
import { useI18n } from "@/lib/i18n";
import { Category, categoryList } from "@/lib/data";
import { useGender } from "@/lib/gender-context";
import GrilleCartes from "@/components/GrilleCartes";
import DealCard from "@/components/DealCard";
import DealFilters from "@/components/DealFilters";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useMemo } from "react";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import DealFiltersSkeleton from "@/components/DealFiltersSkeleton";
import SEOHead from "@/components/SEOHead";
import { SITE, CATEGORY_LABELS, categorySeoTitle, categorySeoDescription } from "@/lib/seo-text.js";
import { compter, nombreFr, useCompteurCatalogue } from "@/lib/compteur-catalogue";

const CategoryPage = () => {
  const [sp] = useSearchParams();
  const q = sp.get("q");
  if (q) return <Navigate to={`/recherche?q=${encodeURIComponent(q)}`} replace />;
  return <CategoryListe />;
};

const CategoryListe = () => {
  const { slug } = useParams<{ slug: string }>();
  const { t, lang } = useI18n();
  const { filteredDeals, loading } = useGender();

  const categoryLabels: Record<string, string> = {
    sneakers: t.sneakers, hoodies: t.hoodies,
    "t-shirts": "T-shirts", pantalons: "Pantalons",
    accessoires: t.accessories, vestes: t.jackets,
    autres: "Autres", all: t.all,
  };

  const isAll = slug === "all";
  // Titre selon la sélection ouverte depuis l'accueil (« Tout voir » des Hot Deals, Nouveaux deals…).
  const [params] = useSearchParams();
  const niveau = params.get("niveau");
  const tri = params.get("tri");
  const titreSelection = niveau === "hot-deal" ? t.hotDeals : niveau === "bon-deal" ? t.goodDeals : niveau === "promo-normale" ? t.normalPromos
    : tri === "newest" ? t.newDeals : tri === "popularity" ? t.popular : tri === "discount" ? "Plus fortes réductions" : null;
  const toutes = ({ fr: "Toutes les offres", en: "All offers", es: "Todas las ofertas" } as Record<string, string>)[lang] || "Toutes les offres";
  const categoryName = isAll ? (titreSelection || toutes) : (categoryLabels[slug || ""] || slug);

  const categoryDeals = useMemo(
    () => isAll
      ? filteredDeals
      : filteredDeals.filter((d) => d.category === slug),
    [slug, filteredDeals, isAll]
  );

  const compteurTous = useCompteurCatalogue();
  const compteurListe = useMemo(() => compter(categoryDeals) ?? (categoryDeals.length ? { offres: categoryDeals.length, boutiques: new Set(categoryDeals.map((d) => d.merchant)).size } : null), [categoryDeals]);

  // Get all unique categories from the full deal set for nav
  const allCategories = useMemo(() => {
    const cats = new Set(filteredDeals.map(d => d.category));
    return Array.from(cats);
  }, [filteredDeals]);

  // Batch-load votes for visible deals (first page)
  useLoadVotes(useMemo(() => categoryDeals.slice(0, 50).map(d => d.id), [categoryDeals]));

  return (
    <div className="min-h-screen bg-background">
      {!isAll && slug && CATEGORY_LABELS[slug] && !loading && (
        <SEOHead
          title={categorySeoTitle(slug)}
          description={categorySeoDescription(slug, categoryDeals)}
          canonical={`${SITE}/category/${slug}`}
        />
      )}
      {/* « Toutes les offres » a son propre titre d'onglet (avant : celui de la page précédente, ex. Soldes) */}
      {isAll && (
        <SEOHead
          title={`${t.allOffersTitle} | Goldeals Club`}
          description={compteurTous
            ? `${nombreFr(compteurTous.offres, lang)} offres de mode, sneakers et streetwear chez ${compteurTous.boutiques} boutiques partenaires, mises à jour chaque jour. Achat directement chez la boutique.`
            : "Toutes les offres de mode, sneakers et streetwear de nos boutiques partenaires, mises à jour chaque jour."}
          canonical={`${SITE}/category/all`}
        />
      )}
      <Header />
      <div className="container mx-auto px-4 pt-4 pb-12 md:pt-10">
        <h1 className="font-display text-2xl sm:text-3xl md:text-4xl tracking-wider mb-1">{categoryName}</h1>
        {/* Nombre réel d'offres affichées (rayon choisi, Tout / Homme / Femme / Enfant compris) */}
        {isAll && (
          <p className="font-body text-sm text-foreground/75 mb-4 min-h-[1.25rem] tabular-nums">
            {!loading && compteurListe ? <><strong className="text-foreground">{nombreFr(compteurListe.offres, lang)}</strong> offres · <strong className="text-foreground">{compteurListe.boutiques}</strong> boutiques partenaires<span className="hidden sm:inline"> · achat directement chez la boutique</span></> : "\u00a0"}
          </p>
        )}
        {!isAll && <div className="mb-6" />}

        {/* Category navigation */}
        {/* Téléphone : une rangée défilante (au lieu de 4 lignes avant les offres) */}
        <div className="flex flex-nowrap sm:flex-wrap gap-2 mb-6 sm:mb-8 overflow-x-auto brand-scroll -mx-4 px-4 sm:mx-0 sm:px-0 [&>a]:shrink-0">
          <Link
            to="/category/all"
            className={`text-[10px] font-display uppercase tracking-wider px-4 py-2 border transition-colors ${
              isAll
                ? "bg-primary text-primary-foreground border-primary"
                : "border-foreground/15 text-foreground/75 hover:text-foreground hover:border-foreground/30"
            }`}
          >
            {t.all} ({filteredDeals.length})
          </Link>
          {[...categoryList.map(c => c.key), "autres"].filter((cat, i, arr) => arr.indexOf(cat) === i).map((cat) => {
            const count = filteredDeals.filter(d => d.category === cat).length;
            if (count === 0) return null;
            return (
              <Link
                key={cat}
                to={`/category/${cat}`}
                className={`text-[10px] font-display uppercase tracking-wider px-4 py-2 border transition-colors ${
                  slug === cat
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-foreground/15 text-foreground/75 hover:text-foreground hover:border-foreground/30"
                }`}
              >
                {categoryLabels[cat] || cat} ({count})
              </Link>
            );
          })}
        </div>

        {loading ? (
          <>
            <DealFiltersSkeleton />
            <GrilleCartes colonnes="3-4">
              {Array.from({ length: 12 }).map((_, i) => (
                <DealCardSkeleton key={i} />
              ))}
            </GrilleCartes>
          </>
        ) : (
          <DealFilters sourceDeals={categoryDeals} masquer={isAll ? [] : ["cat"]}>
            {(filtered) => (
              // Grille régulière : 48 offres par page remplissent exactement les rangées de 1, 2, 3
              // ou 4 colonnes (la grande carte de tête laissait une case vide en bas de page).
              <GrilleCartes colonnes="3-4">
                {filtered.map((deal) => (
                  <DealCard key={deal.id} deal={deal} emplacement="categorie" />
                ))}
              </GrilleCartes>
            )}
          </DealFilters>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default CategoryPage;
