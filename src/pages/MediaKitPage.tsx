import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, Video, ShieldCheck, LineChart, Mail, Store } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";

/**
 * Media kit — page de présentation pour les marques et enseignes partenaires.
 * Les chiffres viennent de /stats.json, recalculé chaque nuit par le workflow
 * « Catalogue quotidien » (catalogue réel + abonnés Facebook / Instagram via Meta).
 * Aucun chiffre n'est écrit à la main ici.
 */

type Stats = {
  maj?: string;
  offres?: number;
  partenaires?: number;
  marques?: number;
  remise_moyenne?: number;
  videos_par_jour?: number;
  reseaux?: {
    facebook?: { url?: string; abonnes?: number };
    instagram?: { url?: string; abonnes?: number; publications?: number };
  };
};

const PARTENAIRES = ["JD Sports", "Snipes", "Kappa", "PlanetFoot", "Sport Outlet", "Sneakin", "Sport Is Good", "Training Fit"];

const fmt = (n?: number) => (typeof n === "number" ? n.toLocaleString("fr-FR") : "—");

const MediaKitPage = () => {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/stats.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  const chiffres: { valeur: string; libelle: string }[] = [
    { valeur: fmt(stats?.offres), libelle: "offres suivies chaque jour" },
    { valeur: fmt(stats?.marques), libelle: "marques au catalogue" },
    { valeur: fmt(stats?.partenaires), libelle: "enseignes partenaires" },
    { valeur: `${stats?.videos_par_jour ?? 4}`, libelle: "vidéos publiées par jour" },
  ];
  const fb = stats?.reseaux?.facebook;
  const ig = stats?.reseaux?.instagram;
  // Les compteurs d'abonnés ne s'affichent qu'à partir d'un seuil significatif :
  // en dessous, ils n'apprennent rien d'utile à une enseigne.
  const SEUIL_ABONNES = 1000;
  if (typeof ig?.abonnes === "number" && ig.abonnes >= SEUIL_ABONNES) chiffres.push({ valeur: fmt(ig.abonnes), libelle: "abonnés Instagram" });
  if (typeof fb?.abonnes === "number" && fb.abonnes >= SEUIL_ABONNES) chiffres.push({ valeur: fmt(fb.abonnes), libelle: "abonnés Facebook" });

  const majTexte = stats?.maj
    ? new Date(stats.maj).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEOHead
        title="Media kit — GOLDEALS CLUB"
        description="Goldeals Club, le média qui repère chaque jour les sneakers et le streetwear à saisir. Chiffres, audience et formats pour les marques et enseignes partenaires."
        canonical="https://www.goldealsclub.com/media-kit"
      />
      <Header />
      <main className="flex-1 container mx-auto px-4 py-16 max-w-4xl">
        <p className="text-[10px] font-display uppercase tracking-[0.25em] text-foreground/40 mb-4">Media kit · Marques & enseignes</p>
        <h1 className="font-display text-3xl md:text-5xl tracking-wider mb-6">GOLDEALS CLUB</h1>
        <p className="font-body text-base md:text-lg text-foreground/70 leading-relaxed max-w-2xl mb-14">
          Le média qui repère chaque jour les sneakers et le streetwear à saisir, chez des enseignes officielles,
          et les met en scène sur le site et en vidéo sur les réseaux sociaux.
        </p>

        {/* Chiffres clés */}
        <section className="mb-16">
          <h2 className="font-display text-[11px] uppercase tracking-[0.2em] text-foreground/40 mb-6">Chiffres clés</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-px bg-foreground/8 border border-foreground/8">
            {chiffres.map((c) => (
              <div key={c.libelle} className="bg-background p-6">
                <div className="font-display text-3xl md:text-4xl tracking-wide mb-1">{c.valeur}</div>
                <div className="font-body text-xs text-foreground/50">{c.libelle}</div>
              </div>
            ))}
          </div>
          {majTexte && (
            <p className="font-body text-[11px] text-foreground/35 mt-3">
              Chiffres mis à jour automatiquement chaque nuit — dernière mise à jour le {majTexte}.
            </p>
          )}
        </section>

        {/* Ce que nous faisons */}
        <section className="mb-16">
          <h2 className="font-display text-[11px] uppercase tracking-[0.2em] text-foreground/40 mb-6">Ce que nous apportons aux marques</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[
              {
                icon: Sparkles,
                titre: "Une sélection éditoriale",
                texte:
                  "Nous ne publions pas tout le catalogue : nos vitrines mettent en avant les modèles et pièces les plus recherchés du moment (Samba, Campus, 1906, Air Max, Tech Fleece…), présentés avec soin.",
              },
              {
                icon: Video,
                titre: "Des vidéos chaque jour",
                texte:
                  "Quatre vidéos courtes par jour (sneakers, vêtements, accessoires, enfants) publiées sur Facebook et Instagram, avec le lien direct vers la fiche produit de l'enseigne.",
              },
              {
                icon: ShieldCheck,
                titre: "Des prix fidèles",
                texte:
                  "Les prix et disponibilités sont repris chaque nuit des flux officiels des enseignes. Le site n'affiche aucun code promo : uniquement des prix soldés, avec un lien direct vers la boutique.",
              },
              {
                icon: LineChart,
                titre: "Du trafic qualifié",
                texte:
                  "Nos visiteurs arrivent avec une intention d'achat : ils cherchent un modèle précis au bon prix et sont redirigés vers la page produit de l'enseigne.",
              },
            ].map(({ icon: Icon, titre, texte }) => (
              <div key={titre} className="border border-foreground/8 p-6">
                <Icon className="w-5 h-5 text-foreground/30 mb-3" strokeWidth={1.5} />
                <h3 className="font-display text-sm uppercase tracking-wider mb-2">{titre}</h3>
                <p className="font-body text-xs text-foreground/55 leading-relaxed">{texte}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Audience & formats */}
        <section className="mb-16 grid grid-cols-1 md:grid-cols-2 gap-10">
          <div>
            <h2 className="font-display text-[11px] uppercase tracking-[0.2em] text-foreground/40 mb-4">Notre public</h2>
            <p className="font-body text-sm text-foreground/65 leading-relaxed">
              Les amateurs de sneakers et de streetwear en France — homme, femme et enfant — qui suivent les sorties
              et les tendances et achètent en ligne chez des enseignes de confiance.
            </p>
          </div>
          <div>
            <h2 className="font-display text-[11px] uppercase tracking-[0.2em] text-foreground/40 mb-4">Formats</h2>
            <ul className="font-body text-sm text-foreground/65 leading-relaxed space-y-1.5">
              <li>· Vitrines « Tendances » et « Hot deals » en page d'accueil</li>
              <li>· Pages marque, catégorie et enseigne</li>
              <li>· Logo dans la barre « En partenariat avec »</li>
              <li>· Vidéos quotidiennes sur Instagram, Facebook, TikTok, YouTube et Telegram</li>
              <li>· Épingles Pinterest (idées cadeaux, sneakers, streetwear)</li>
              <li>· Campagnes sponsorisées Meta & TikTok sur les temps forts (Noël, soldes)</li>
              <li>· Mise en avant de lancements et collections sur demande</li>
            </ul>
          </div>
        </section>

        {/* Partenaires */}
        <section className="mb-16">
          <h2 className="font-display text-[11px] uppercase tracking-[0.2em] text-foreground/40 mb-6">Ils nous font confiance</h2>
          <div className="flex flex-wrap gap-2">
            {PARTENAIRES.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5 border border-foreground/10 px-3 py-1.5 font-display text-[11px] uppercase tracking-wider text-foreground/60">
                <Store className="w-3 h-3" strokeWidth={1.5} /> {p}
              </span>
            ))}
          </div>
          {(fb?.url || ig?.url) && (
            <p className="font-body text-xs text-foreground/45 mt-6">
              Nous suivre :{" "}
              {ig?.url && <a href={ig.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">Instagram</a>}
              {ig?.url && fb?.url && " · "}
              {fb?.url && <a href={fb.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">Facebook</a>}
            </p>
          )}
        </section>

        {/* Contact */}
        <section className="border border-foreground/10 p-8 md:p-10 text-center">
          <Mail className="w-5 h-5 text-foreground/30 mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="font-display text-lg md:text-xl tracking-wider mb-3">Travaillons ensemble</h2>
          <p className="font-body text-sm text-foreground/60 mb-6 max-w-lg mx-auto">
            Enseigne ou marque, vous souhaitez apparaître sur Goldeals Club ? Écrivez-nous : nous vous répondons sous 48 h
            avec nos statistiques détaillées.
          </p>
          <a
            href="mailto:contact@goldealsclub.com?subject=Partenariat%20Goldeals%20Club"
            className="inline-block bg-foreground text-background px-6 py-3 text-[11px] font-display uppercase tracking-widest hover:bg-foreground/90 transition-colors"
          >
            contact@goldealsclub.com
          </a>
          <p className="font-body text-[11px] text-foreground/35 mt-6">
            En savoir plus sur notre démarche : <Link to="/about" className="underline hover:text-foreground/60">à propos</Link>.
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default MediaKitPage;
