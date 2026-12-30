import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import DealCard from "@/components/DealCard";
import DealFilters from "@/components/DealFilters";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import DealFiltersSkeleton from "@/components/DealFiltersSkeleton";
import SEOHead from "@/components/SEOHead";
import { useGender } from "@/lib/gender-context";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import { nomBoutique, offresBoutique } from "@/lib/boutiques";
import { SITE } from "@/lib/seo-text.js";

/**
 * Page d'une boutique partenaire : tout ce qu'elle vend, toutes marques confondues
 * (Snipes la boutique ≠ Snipes la marque). Liens : logos de l'en-tête, « Tout voir » de l'accueil.
 */
const BoutiquePage = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const { filteredDeals, loading } = useGender();
  const offres = useMemo(() => offresBoutique(filteredDeals, slug), [filteredDeals, slug]);
  const nom = offres[0] ? nomBoutique(offres[0].merchant) : slug.replace(/-/g, " ");
  const avecTailles = offres.some((d) => d.sizes?.length);
  useLoadVotes(useMemo(() => offres.slice(0, 48).map((d) => d.id), [offres]));

  return (
    <div className="min-h-screen bg-background">
      {!loading && offres.length > 0 && (
        <SEOHead
          title={`${nom} en promo : toutes les réductions du jour | GOLDEALS CLUB`}
          description={`Les ${offres.length} offres en promotion chez ${nom}, toutes marques confondues, sélectionnées par Goldeals Club. Achat directement sur le site de ${nom}.`}
          canonical={`${SITE}/boutique/${slug}`}
        />
      )}
      <Header />
      <div className="container mx-auto px-4 py-8 md:py-12">
        <p className="text-[10px] font-display uppercase tracking-[0.2em] text-foreground/45 mb-2">Boutique partenaire</p>
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-2">{nom}</h1>
        <p className="font-body text-xs text-foreground/55 mb-6 max-w-2xl leading-relaxed">
          Toutes les promotions de {nom}, toutes marques confondues. L'achat et le paiement se font directement sur le site de {nom}.
          {!loading && offres.length > 0 && !avecTailles && " Cette boutique n'indique pas les tailles disponibles : vérifiez-les sur son site."}
        </p>
        {loading ? (
          <>
            <DealFiltersSkeleton />
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {Array.from({ length: 8 }).map((_, i) => <DealCardSkeleton key={i} />)}
            </div>
          </>
        ) : offres.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-body text-sm text-foreground/70">Aucune offre de cette boutique pour le moment.</p>
            <Link to="/category/all" className="inline-block mt-6 text-[10px] font-display uppercase tracking-widest border border-foreground/20 px-5 py-3 hover:border-foreground/50">Voir toutes les offres</Link>
          </div>
        ) : (
          <DealFilters key={slug} sourceDeals={offres} masquer={["vendeur"]}>
            {(filtered) => (
              <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
                {filtered.map((deal) => <DealCard key={deal.id} deal={deal} />)}
              </div>
            )}
          </DealFilters>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default BoutiquePage;
