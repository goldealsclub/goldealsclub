import { useParams, useSearchParams } from "react-router-dom";
import { useI18n } from "@/lib/i18n";
import { useGender } from "@/lib/gender-context";
import DealCard from "@/components/DealCard";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import DealFiltersSkeleton from "@/components/DealFiltersSkeleton";
import DealFilters from "@/components/DealFilters";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useMemo } from "react";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import SEOHead from "@/components/SEOHead";
import { SITE, brandPath, brandSeoTitle, brandSeoDescription } from "@/lib/seo-text.js";
import PremiumBrandPage from "@/components/PremiumBrandPage";
import { marquePremium } from "@/lib/premium";

const BrandPageStandard = () => {
  const { brand } = useParams<{ brand: string }>();
  const { t } = useI18n();
  const { filteredDeals, loading } = useGender();

  const brandName = decodeURIComponent(brand || "");
  const brandDeals = useMemo(() => {
    // « new-balance » (lien de la recherche) et « New Balance » désignent la même marque.
    const norm = (v: string) => v.toLowerCase().replace(/[\s-]+/g, " ").trim();
    const needle = norm(brandName);
    const byBrand = filteredDeals.filter((d) => norm(d.brand) === needle);
    if (byBrand.length > 0) return byBrand;
    // Fallback: match by merchant (e.g. "Sneakin" → "Sneakin FR")
    return filteredDeals.filter((d) => (d.merchant || "").toLowerCase().includes(needle));
  }, [brandName, filteredDeals]);

  useLoadVotes(useMemo(() => brandDeals.slice(0, 50).map(d => d.id), [brandDeals]));

  // Stats
  const genderCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  brandDeals.forEach((d) => {
    genderCounts[d.gender_label] = (genderCounts[d.gender_label] || 0) + 1;
    categoryCounts[d.category] = (categoryCounts[d.category] || 0) + 1;
  });

  return (
    <div className="min-h-screen bg-background">
      {brandName && !loading && brandDeals.length > 0 && (
        <SEOHead
          title={brandSeoTitle(brandDeals[0].brand?.trim() || brandName)}
          description={brandSeoDescription(brandDeals[0].brand?.trim() || brandName, brandDeals)}
          canonical={SITE + brandPath(brandDeals[0].brand?.trim() || brandName)}
        />
      )}
      <Header />
      <div className="container mx-auto px-4 py-12">
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-2">{brandName}</h1>
        <p className="font-body text-xs text-foreground/70 mb-4">
          {brandDeals.length} {brandDeals.length > 1 ? "produits" : "produit"} {brandName}
        </p>

        {/* Counters */}
        <div className="flex flex-wrap gap-2 mb-8">
          {Object.entries(genderCounts).map(([label, count]) => (
            <span key={label} className="text-[10px] font-body text-foreground/50 border border-foreground/10 px-2 py-0.5">
              {label || "Non défini"}: {count}
            </span>
          ))}
          <span className="text-foreground/20 mx-1">|</span>
          {Object.entries(categoryCounts).map(([cat, count]) => (
            <span key={cat} className="text-[10px] font-body text-foreground/50 border border-foreground/10 px-2 py-0.5">
              {cat}: {count}
            </span>
          ))}
        </div>

        {/* All deals — NO LIMIT */}
        {loading ? (
          <>
            <DealFiltersSkeleton />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {Array.from({ length: 8 }).map((_, i) => (
                <DealCardSkeleton key={i} />
              ))}
            </div>
          </>
        ) : (
          <DealFilters sourceDeals={brandDeals} defaultSort="discount">
            {(filtered) => (
              <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
                {filtered.map((deal) => (
                  <DealCard key={deal.id} deal={deal} />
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

// Marques premium (HUGO BOSS…) : page à part, sobre, alimentée par /premium.json.
const BrandPage = () => {
  const { brand } = useParams<{ brand: string }>();
  const [params] = useSearchParams();
  // ?apercu=1 : aperçu d'une page encore masquée, à envoyer à la marque avant la mise en ligne.
  const premium = marquePremium(brand || "", params.get("apercu") === "1");
  return premium ? <PremiumBrandPage key={premium.slug} marque={premium} /> : <BrandPageStandard />;
};

export default BrandPage;
