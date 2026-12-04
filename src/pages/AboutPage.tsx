import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import { Eye, ShieldCheck, Video, Handshake } from "lucide-react";

const AboutPage = () => (
  <div className="min-h-screen bg-background">
    <SEOHead
      title="À propos — GOLDEALS CLUB"
      description="Goldeals Club repère chaque jour les sneakers et le streetwear à saisir chez des enseignes officielles. Notre démarche, nos engagements, notre modèle."
      canonical="https://www.goldealsclub.com/about"
    />
    <Header />
    <div className="container mx-auto px-4 py-16 max-w-2xl">
      <p className="text-[10px] font-display uppercase tracking-[0.25em] text-foreground/40 mb-4">À propos</p>
      <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-8">Le radar sneakers & streetwear</h1>

      <p className="font-body text-sm text-foreground/70 leading-relaxed mb-5">
        GOLDEALS CLUB est un média indépendant dédié aux sneakers et au streetwear. Chaque jour, nous passons en revue
        les catalogues officiels d'enseignes reconnues — JD Sports, Snipes, Kappa, PlanetFoot, Sneakin et d'autres — pour
        repérer les modèles qui comptent vraiment, au moment où ils sont au meilleur prix.
      </p>
      <p className="font-body text-sm text-foreground/70 leading-relaxed mb-12">
        Notre parti pris : moins de bruit, plus de style. Plutôt que d'empiler des milliers de références, nos vitrines
        mettent en avant les pièces recherchées du moment — Samba, Campus, Air Max, New Balance 1906, Tech Fleece,
        maillots de club… — et les présentent avec soin, sur le site comme en vidéo.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-12">
        {[
          { icon: Eye, title: "Sélection", desc: "Une curation quotidienne des modèles et marques les plus recherchés, pas un simple catalogue." },
          { icon: ShieldCheck, title: "Fiabilité", desc: "Uniquement des enseignes officielles. Prix et stocks repris chaque nuit de leurs flux." },
          { icon: Video, title: "Vidéo", desc: "Quatre vidéos par jour sur Facebook et Instagram : sneakers, vêtements, accessoires, enfants." },
          { icon: Handshake, title: "Transparence", desc: "Nous ne vendons rien : vous achetez directement chez l'enseigne, au même prix." },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="border border-foreground/8 p-6">
            <Icon className="w-6 h-6 text-foreground/30 mb-3" strokeWidth={1.5} />
            <h3 className="font-display text-sm uppercase tracking-wider mb-2">{title}</h3>
            <p className="font-body text-xs text-foreground/50 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>

      <h2 className="font-display text-[11px] uppercase tracking-[0.2em] text-foreground/40 mb-3">Notre modèle</h2>
      <p className="font-body text-xs text-foreground/50 leading-relaxed mb-10">
        GOLDEALS CLUB est financé par l'affiliation : lorsque vous achetez via nos liens, l'enseigne peut nous reverser
        une commission, sans aucun surcoût pour vous. Cela n'influence pas nos prix affichés, qui sont ceux de l'enseigne.
        Les prix et disponibilités peuvent varier entre deux mises à jour.
      </p>

      <div className="border border-foreground/10 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="font-display text-sm uppercase tracking-wider mb-1">Marques & enseignes</h3>
          <p className="font-body text-xs text-foreground/50">Chiffres, formats et contact partenariat.</p>
        </div>
        <Link
          to="/media-kit"
          className="inline-block bg-foreground text-background px-5 py-2.5 text-[10px] font-display uppercase tracking-widest hover:bg-foreground/90 transition-colors text-center"
        >
          Voir le media kit
        </Link>
      </div>
    </div>
    <Footer />
  </div>
);

export default AboutPage;
