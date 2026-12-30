import { useI18n } from "@/lib/i18n";
import { useFavorites } from "@/lib/favorites";
import { useGender } from "@/lib/gender-context";
import { dealsHorsListe, type Deal } from "@/lib/data";
import DealCard from "@/components/DealCard";
import Header from "@/components/Header";
import SEOHead from "@/components/SEOHead";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Heart, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { useLoadVotes } from "@/hooks/use-deal-votes";

const FavoritesPage = () => {
  const { t } = useI18n();
  const { favorites, loading, refresh, toggle } = useFavorites();
  // allDeals vient du contexte : la page se met à jour quand le catalogue finit de charger
  // (avant, une visite directe sur /favorites pouvait afficher « 0 » par erreur).
  const { allDeals, loading: catalogueEnCours } = useGender();

  const parId = new Map<string, Deal>(allDeals.map((d) => [d.id, d]));
  const favDeals: Deal[] = [];
  const terminees: string[] = [];
  favorites.forEach((id) => {
    const d = parId.get(id) ?? dealsHorsListe.get(id);
    if (d) favDeals.push(d);
    else terminees.push(id);
  });
  useLoadVotes(favDeals.map((d) => d.id));

  const n = favDeals.length;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <SEOHead title={'Mes favoris | GOLDEALS CLUB'} description={'Les offres que vous avez mises de côté sur Goldeals Club.'} canonical="https://www.goldealsclub.com/favorites" noindex />
      <div className="container mx-auto px-4 py-12">
        <div className="flex items-start justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-2">{t.favorites}</h1>
            <p className="font-body text-xs text-foreground/50">
              {catalogueEnCours ? "Chargement…" : `${n} offre${n > 1 ? "s" : ""} disponible${n > 1 ? "s" : ""}`}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => refresh()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </div>

        {!catalogueEnCours && terminees.length > 0 && (
          <div className="mb-8 p-4 border border-foreground/10 bg-muted/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="font-body text-xs text-foreground/60">
              {terminees.length === 1
                ? "1 de vos favoris n'est plus disponible (promo terminée ou produit épuisé)."
                : `${terminees.length} de vos favoris ne sont plus disponibles (promos terminées ou produits épuisés).`}
            </p>
            <button
              onClick={() => terminees.forEach((id) => toggle(id))}
              className="self-start sm:self-auto text-[10px] font-display uppercase tracking-[0.2em] text-foreground/60 hover:text-foreground underline"
            >
              {terminees.length === 1 ? "Le retirer" : "Les retirer"}
            </button>
          </div>
        )}

        {catalogueEnCours ? null : n === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Heart className="w-10 h-10 text-foreground/15 mb-4" strokeWidth={1.5} />
            <p className="font-body text-sm text-foreground/40">{t.noFavorites}</p>
            <Link to="/" className="mt-6 text-[10px] font-display uppercase tracking-[0.2em] underline text-foreground/60 hover:text-foreground">
              Voir les bons plans
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
            {favDeals.map((deal) => (
              <DealCard key={deal.id} deal={deal} />
            ))}
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default FavoritesPage;
