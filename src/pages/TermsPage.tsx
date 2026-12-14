import Header from "@/components/Header";
import SEOHead from "@/components/SEOHead";
import Footer from "@/components/Footer";
import { EDITEUR } from "@/lib/editeur";

const TermsPage = () => (
  <div className="min-h-screen bg-background">
    <Header />
    <SEOHead title={"Conditions d'utilisation | GOLDEALS CLUB"} description={"Conditions d'utilisation du site goldealsclub.com."} canonical="https://www.goldealsclub.com/terms" />
    <div className="container mx-auto px-4 py-16 max-w-2xl">
      <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-8">Conditions d'Utilisation</h1>
      
      <div className="space-y-8 font-body text-sm text-foreground/70 leading-relaxed">
        <section>
          <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Éditeur</h2>
          <p>Le site est édité par {EDITEUR.raisonSociale}, SAS au capital de {EDITEUR.capital}, SIREN {EDITEUR.siren} ({EDITEUR.rcs}), {EDITEUR.adresse}. Détails dans les <a href="/mentions-legales" className="underline hover:text-foreground">mentions légales</a>.</p>
        </section>

        <section>
          <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Objet</h2>
          <p>GOLDEALS CLUB est un service de curation de bons plans mode. Nous ne vendons aucun produit directement. Les liens mènent vers des sites marchands tiers.</p>
        </section>

        <section>
          <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Responsabilité</h2>
          <p>Les prix, disponibilités et conditions de vente affichés sont fournis par les sites marchands partenaires. GOLDEALS CLUB ne peut être tenu responsable des variations de prix ou de la disponibilité des produits.</p>
        </section>

        <section>
          <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Propriété intellectuelle</h2>
          <p>Le contenu éditorial, le design et la marque GOLDEALS CLUB sont protégés. Les images produits appartiennent à leurs marques et vendeurs respectifs.</p>
        </section>

        <section>
          <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Liens affiliés</h2>
          <p>Les liens vers les boutiques sont des liens affiliés : nous pouvons toucher une commission si vous achetez. Cela n'affecte en rien le prix pour vous et nous aide à maintenir le service.</p>
        </section>

        <p className="text-xs text-foreground/40">Dernière mise à jour : décembre 2026</p>
      </div>
    </div>
    <Footer />
  </div>
);

export default TermsPage;
