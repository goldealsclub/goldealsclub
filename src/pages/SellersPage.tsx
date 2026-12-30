import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useGender } from "@/lib/gender-context";
import Header from "@/components/Header";
import SEOHead from "@/components/SEOHead";
import Footer from "@/components/Footer";
import { listeBoutiques, lienBoutique } from "@/lib/boutiques";

/** Boutiques partenaires : calculées depuis le catalogue du jour (plus de liste écrite à la main), chacune cliquable. */
const SellersPage = () => {
  const { t } = useI18n();
  const { filteredDeals, loading } = useGender();
  const boutiques = listeBoutiques(filteredDeals);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <SEOHead title={"Nos boutiques partenaires | GOLDEALS CLUB"} description={"Les boutiques en ligne partenaires de Goldeals Club (JD Sports, Snipes, Sarenza, Puma, Superdry…) et toutes leurs promotions du jour. L'achat se fait sur leur site."} canonical="https://www.goldealsclub.com/sellers" />
      <div className="container mx-auto px-4 py-12">
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-3">{t.trustedSellers}</h1>
        <p className="font-body text-xs text-foreground/60 mb-10 max-w-2xl">{t.trustedSellersSub}</p>
        {!loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {boutiques.map((b) => (
              <Link key={b.slug} to={lienBoutique(b.nom)} className="group border border-foreground/10 p-6 flex items-center justify-between gap-4 hover:border-foreground/40 transition-colors">
                <span>
                  <span className="block font-display text-sm uppercase tracking-wider">{b.nom}</span>
                  <span className="block font-body text-[11px] text-foreground/55 mt-1">{b.n.toLocaleString("fr-FR")} offres aujourd'hui</span>
                </span>
                <ArrowRight className="w-4 h-4 text-foreground/40 group-hover:text-foreground transition-colors" strokeWidth={1.5} />
              </Link>
            ))}
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default SellersPage;
