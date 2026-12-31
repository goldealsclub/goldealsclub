import { allerVers } from "@/lib/defilement";
import { useState, useEffect, useCallback, useMemo } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useI18n } from "@/lib/i18n";
import { categoryList, Deal } from "@/lib/data";
import { listeBoutiques, lienBoutique, slugBoutique } from "@/lib/boutiques";
import { useGender } from "@/lib/gender-context";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import DealCard from "@/components/DealCard";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import BackToTop from "@/components/BackToTop";
import RecentlyViewed from "@/components/RecentlyViewed";
import PublishedVideos from "@/components/PublishedVideos";
import AlerteSoldes from "@/components/AlerteSoldes";
import DansTaTaille from "@/components/DansTaTaille";
import BrandBanner from "@/components/BrandBanner";
import OffrePartenaireBanner from "@/components/OffrePartenaireBanner";
import Reassurance from "@/components/Reassurance";
import PourVous from "@/components/PourVous";
import { EVT_PREFERENCES, lirePreferences, preferencesActives } from "@/lib/preferences";
import hero1 from "@/assets/hero-1.jpg";
import hero2 from "@/assets/hero-2.jpg";
import hero3 from "@/assets/hero-3.jpg";
import hero4 from "@/assets/hero-4.jpg";
import { ArrowRight } from "lucide-react";
import AnimatedSection from "@/components/AnimatedSection";
import AnimatedDealCard from "@/components/AnimatedDealCard";
import SEOHead from "@/components/SEOHead";

const heroImages = [hero1, hero2, hero3, hero4];
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { vitrine, familyOf } from "@/lib/trending";
import { useCampagne } from "@/lib/campagne";
import SoldesAccueil from "@/components/soldes/SoldesAccueil";
import { useCatalogueSoldes } from "@/lib/catalogue-soldes";
import { suivreOffresMoment } from "@/lib/offres-moment";
import { nouveautes, plusFortesRemises, populaires } from "@/lib/selection-soldes";
import { usePopulaires } from "@/hooks/use-populaires";
import { textesSoldes } from "@/components/soldes/elements";


function sortByDate(a: Deal, b: Deal): number {
  const dateA = new Date(a.promo_start_date || a.detected_at).getTime();
  const dateB = new Date(b.promo_start_date || b.detected_at).getTime();
  if (dateB !== dateA) return dateB - dateA;
  return new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime();
}

/** Returns true if deal is from Snipes (priority partner) */
function isPartnerDeal(d: Deal): boolean {
  const src = d.source?.toLowerCase() || "";
  const merchant = d.merchant?.toLowerCase() || "";
  return src === "snipes" || merchant.includes("snipes");
}

/** Returns true if deal is a top sneaker (sneakers category + 30%+ discount) */
function isTopSneaker(d: Deal): boolean {
  return d.category === "sneakers" && (d.discount_percent ?? 0) >= 30;
}

/** Priority bucket: Snipes first, then top sneakers, then everything else */
function priorityBucket(d: Deal): number {
  if (isPartnerDeal(d)) return 2;
  if (isTopSneaker(d)) return 1;
  return 0;
}

/** Sort: Snipes → top sneakers → rest, by date inside each bucket */
function sortPartnersFirst(a: Deal, b: Deal): number {
  const ba = priorityBucket(a);
  const bb = priorityBucket(b);
  if (ba !== bb) return bb - ba;
  return sortByDate(a, b);
}

/** Max items for homepage aperçu sections */
const PREVIEW_LIMIT = 4;

const Index = () => {
  // Anciens liens de recherche (« /?q=… », jusqu'au 30/12/2026) : page de résultats.
  const [spAccueil] = useSearchParams();
  const qAncien = spAccueil.get("q");
  if (qAncien) return <Navigate to={`/recherche?q=${encodeURIComponent(qAncien)}`} replace />;
  return <Accueil />;
};

const Accueil = () => {
  const { t, lang } = useI18n();
  const { filteredDeals: deals, loading } = useGender();
  // Campagne soldes : bannière et vitrine ; leurs offres ne sont pas répétées plus bas.
  const campagne = useCampagne();
  // Le 6 janvier dès 8 h, tant que le catalogue d'après l'ouverture n'est pas prêt : l'accueil reste
  // comme avant l'ouverture (formulaire d'alerte, « Les bons plans du moment »), sans « fortes remises ».
  const etatCatalogue = useCatalogueSoldes(!!campagne && campagne.phase !== "avant", loading);
  const attenteSoldes = etatCatalogue === "attente" || etatCatalogue === "retard" || etatCatalogue === "verification";
  const avantSoldes = campagne?.phase === "avant" || (!!campagne && attenteSoldes);
  const [exclusCampagne, setExclusCampagne] = useState<Set<string>>(() => new Set());
  const surExclus = useCallback((ids: Set<string>) => {
    setExclusCampagne((p) => (p.size === ids.size && [...ids].every((x) => p.has(x)) ? p : ids));
  }, []);
  const mesurePopulaires = usePopulaires();
  const nbBoutiques = useMemo(() => listeBoutiques(deals).length, [deals]);
  const [prefs, setPrefs] = useState(() => lirePreferences());
  useEffect(() => {
    const maj = () => setPrefs(lirePreferences());
    window.addEventListener(EVT_PREFERENCES, maj);
    return () => window.removeEventListener(EVT_PREFERENCES, maj);
  }, []);
  // Lien publicitaire de la campagne soldes (…/#alerte-soldes) : on amène le visiteur au formulaire d'alerte une fois la page chargée.
  useEffect(() => {
    if (loading || window.location.hash !== "#alerte-soldes") return;
    const id = window.setTimeout(() => allerVers(document.getElementById("alerte-soldes"), true), 400);
    return () => window.clearTimeout(id);
  }, [loading]);

  // Vitrine : articles tendance (modèles et marques recherchés), partenaires mélangés
  // (Snipes ≈ 2 sur 5), sans répéter un article d'une section à l'autre.
  // Compteurs calculés sur les mêmes offres et les mêmes critères que la page ouverte par « Tout voir ».
  const counts = useMemo(() => ({
    hot: deals.filter((d) => d.deal_level === "hot-deal").length,
    bon: deals.filter((d) => d.deal_level === "bon-deal").length,
    promo: deals.filter((d) => d.deal_level === "promo-normale").length,
  }), [deals]);
  const nb = (n: number) => n.toLocaleString("fr-FR");
  const { hotDeals, bonDeals, promoNormales, popularDeals, newDeals, fortesRemises } = useMemo(() => {
    const vus = new Set<string>(campagne ? exclusCampagne : []);
    const famillesVues = new Set<string>();
    const section = (list: Deal[], limit = PREVIEW_LIMIT) => {
      const choix = vitrine(list.filter((d) => !vus.has(d.id) && !famillesVues.has(familyOf(d))), { limit: limit * 3 });
      const res = choix.slice(0, limit);
      // Repli si la sélection tendance est trop courte : partenaires mélangés, par date.
      if (res.length < limit) {
        for (const d of [...list].sort(sortPartnersFirst)) {
          if (res.length >= limit) break;
          if (!vus.has(d.id) && !res.includes(d)) res.push(d);
        }
      }
      res.forEach((d) => { vus.add(d.id); famillesVues.add(familyOf(d)); });
      return res;
    };
    const prendre = (l: Deal[]) => { l.forEach((d) => { vus.add(d.id); famillesVues.add(familyOf(d)); }); return l; };
    // Pendant la campagne : les plus fortes réductions vérifiées, juste après la vitrine.
    const fortes = campagne && !avantSoldes ? prendre(plusFortesRemises(deals, vus, PREVIEW_LIMIT)) : [];
    const hot = section(deals.filter((d) => d.deal_level === "hot-deal"));
    // Populaires : clics et favoris réels des 7 derniers jours quand la mesure est disponible.
    const pop = populaires(deals, mesurePopulaires, vus, PREVIEW_LIMIT);
    const popular = pop.length >= PREVIEW_LIMIT ? prendre(pop) : section(deals);
    const bon = section(deals.filter((d) => d.deal_level === "bon-deal"));
    const promo = section(deals.filter((d) => d.deal_level === "promo-normale"), 3);
    // Nouveautés : offres arrivées le plus récemment dans le catalogue (champ « vu »).
    const nouv = nouveautes(deals, vus, PREVIEW_LIMIT);
    const recent = nouv.length >= PREVIEW_LIMIT ? prendre(nouv) : section(deals);
    return { hotDeals: hot, bonDeals: bon, promoNormales: promo, popularDeals: popular, newDeals: recent, fortesRemises: fortes };
  }, [deals, campagne, avantSoldes, exclusCampagne, mesurePopulaires]);

  // Batch-load votes for all visible deals
  // Nike la marque (chez tous les partenaires) et Snipes la boutique (toutes marques) : mêmes critères
  // que les pages ouvertes par « Tout voir » (/brand/Nike et /boutique/snipes).
  const nikeDeals = useMemo(() => deals.filter(d => d.brand.toLowerCase() === "nike").sort(sortByDate), [deals]);
  const snipesDeals = useMemo(() => deals.filter(d => slugBoutique(d.merchant) === "snipes").sort(sortByDate), [deals]);
  // Aperçus Nike et Snipes : sans les offres déjà montrées plus haut (repli si trop peu).
  const { nikeVue, snipesVue } = useMemo(() => {
    const vus = new Set<string>(campagne ? exclusCampagne : []);
    [hotDeals, bonDeals, promoNormales, popularDeals, newDeals, fortesRemises].forEach((l) => l.slice(0, PREVIEW_LIMIT).forEach((d) => vus.add(d.id)));
    const sans = (l: Deal[]) => { const r = l.filter((d) => !vus.has(d.id)).slice(0, PREVIEW_LIMIT); return r.length >= PREVIEW_LIMIT ? r : l.slice(0, PREVIEW_LIMIT); };
    const n = sans(nikeDeals);
    n.forEach((d) => vus.add(d.id));
    return { nikeVue: n, snipesVue: sans(snipesDeals) };
  }, [campagne, exclusCampagne, hotDeals, bonDeals, promoNormales, popularDeals, newDeals, fortesRemises, nikeDeals, snipesDeals]);
  const visibleDealIds = useMemo(() => {
    const ids = new Set<string>();
    [hotDeals, bonDeals, promoNormales, popularDeals, newDeals, nikeVue, snipesVue, fortesRemises].forEach(arr =>
      arr.slice(0, PREVIEW_LIMIT).forEach(d => ids.add(d.id))
    );
    return Array.from(ids);
  }, [hotDeals, bonDeals, promoNormales, popularDeals, newDeals, nikeVue, snipesVue, fortesRemises]);
  useLoadVotes(visibleDealIds);

  const categoryKeys: Record<string, string> = {
    sneakers: t.sneakers, jackets: t.jackets, hoodies: t.hoodies,
    tshirts: t.tshirts, "t-shirts": t.tshirts, pants: t.pants, pantalons: t.pants,
    accessories: t.accessories, accessoires: t.accessories, vestes: t.jackets, autres: "Autres",
  };

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="GOLDEALS CLUB — Les meilleures promos mode & sneakers"
        description="Découvrez les meilleures promos mode, streetwear et sneakers sélectionnées chez des vendeurs fiables. Jusqu'à -70% sur Nike, Adidas, New Balance et plus."
        canonical="https://www.goldealsclub.com/"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "GOLDEALS CLUB",
          url: "https://www.goldealsclub.com",
          description: "Les meilleures promos mode, streetwear et sneakers",
          potentialAction: {
            "@type": "SearchAction",
            target: "https://www.goldealsclub.com/recherche?q={search_term_string}",
            "query-input": "required name=search_term_string",
          },
        }}
      />
      <Header />

      {/* Campagne soldes (bannière + vitrine) ou, le reste de l'année, le diaporama habituel */}
      {campagne ? <SoldesAccueil etat={campagne} onExclus={surExclus} /> : <HeroSlideshow t={t} />}

      {/* Signature, fonctionnement et réassurance : tôt dans la page, sans repousser les offres */}
      {avantSoldes ? (
        <>
          {/* Avant l'ouverture : le formulaire d'alerte juste sous la devanture (bouton « Activer mon alerte soldes »). */}
          <div className="sd-alerte-zone">
            <div className="container mx-auto px-4 pt-8">
              <div id="alerte-soldes" className="scroll-mt-28"><AlerteSoldes source="accueil" className="mb-0 bg-background" /></div>
            </div>
          </div>
          {/* Séparation nette : les promotions habituelles ne sont pas les offres des soldes du 6 janvier. */}
          <section id="bons-plans-du-moment" className="scroll-mt-24 border-t-4 border-foreground/80 mt-10">
            <div className="container mx-auto px-4 pt-10 md:pt-14">
              <p className="text-[10px] font-display uppercase tracking-[0.25em] text-foreground/70 mb-2">{attenteSoldes ? "En attendant les offres des soldes" : "En attendant les soldes"}</p>
              <h2 className="font-display text-3xl md:text-4xl tracking-wider">Les bons plans du moment</h2>
              <p className="font-body text-sm text-foreground/75 mt-2 max-w-2xl">
                {attenteSoldes
                  ? "Les promotions relevées cette nuit chez nos boutiques partenaires. Ce ne sont pas encore les offres des soldes : elles s'afficheront dès que leurs prix auront été vérifiés."
                  : "Les promotions actuelles de nos boutiques partenaires, mises à jour chaque nuit. Ce ne sont pas les offres des soldes, qui ouvrent le mercredi 6 janvier à 8 h."}
              </p>
              {/* Pour qui a fait défiler la page : le catalogue complet en un clic */}
              <Link to="/category/all" onClick={() => suivreOffresMoment("bons_plans")}
                className="group inline-flex items-center gap-2 mt-4 min-h-[44px] px-4 border-2 border-foreground font-display text-[11px] uppercase tracking-[0.18em] hover:bg-foreground hover:text-background transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                Voir toutes les offres <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </>
      ) : (
        <Reassurance nbOffres={deals.length} nbBoutiques={nbBoutiques} />
      )}

      {/* Brand Banner - only on homepage, below hero */}
      <BrandBanner deals={deals} />

      {/* Offres partenaires datées (ex. Snipes -20 %) : visibles seulement pendant l'opération */}
      <OffrePartenaireBanner />

      {/* Scroll target for gender filter */}
      <div id="deals-section" />

      {/* Campagne : les plus fortes réductions vérifiées par les boutiques partenaires */}
      {campagne && !avantSoldes && !loading && fortesRemises.length > 0 && (
        <AnimatedSection className="container mx-auto px-4 py-10 md:py-20">
          <div className="flex items-end justify-between gap-4 mb-6 md:mb-12">
            <div>
              <h2 className="font-display text-2xl md:text-3xl tracking-wider">{textesSoldes(lang).fortes}</h2>
              <p className="font-body text-xs md:text-sm text-foreground/60 mt-2">{textesSoldes(lang).fortesSous}</p>
            </div>
          </div>
          <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
            {fortesRemises.map((deal, i) => (
              <AnimatedDealCard key={deal.id} deal={deal} index={i} />
            ))}
          </div>
        </AnimatedSection>
      )}

      {/* Pour vous (préférences enregistrées) ; sinon « Dans votre taille » si seules des tailles sont connues */}
      {!loading && (preferencesActives(prefs) && (prefs.brands.length || prefs.merchants.length || prefs.categories.length || prefs.budgetMax || prefs.remiseMin) ? <PourVous /> : !loading && <DansTaTaille />)}

      {/* Skeleton state — premium shimmer while deals load */}
      {loading && (
        <>
          <SectionSkeleton title="Hot Deals" count={4} />
          <SectionSkeleton title="Nouveautés" count={4} dark />
          <SectionSkeleton title="Tendances" count={4} />
        </>
      )}

      {/* Hot Deals — APERÇU */}
      {!loading && hotDeals.length > 0 && (
        <AnimatedSection className="container mx-auto px-4 py-10 md:py-20">
          <div className="flex items-end justify-between mb-6 md:mb-12">
            <div>
              <h2 className="font-display text-2xl md:text-3xl tracking-wider">{t.hotDeals} 🔥</h2>
              <p className="font-body text-xs text-foreground/50 mt-2">{t.premiumSub}</p>
            </div>
            <Link to="/category/all?niveau=hot-deal" className="text-[10px] font-display uppercase tracking-[0.15em] text-foreground/40 hover:text-foreground transition-colors flex items-center gap-1">
              {t.allDeals} ({nb(counts.hot)}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
            </Link>
          </div>
          <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
            {hotDeals.slice(0, PREVIEW_LIMIT).map((deal, i) => (
              <AnimatedDealCard key={deal.id} deal={deal} index={i} />
            ))}
          </div>
        </AnimatedSection>
      )}

      {/* Nike Spotlight */}
      {nikeDeals.length > 0 && (
          <section className="bg-foreground text-background">
            <div className="container mx-auto px-4 py-10 md:py-20">
              <div className="flex items-end justify-between mb-6 md:mb-12">
                <div>
                  <h2 className="font-display text-2xl md:text-3xl tracking-wider">Nike</h2>
                  <p className="font-body text-xs text-background/60 mt-2">{nb(nikeDeals.length)} offres Nike chez nos boutiques partenaires</p>
                </div>
                <Link to="/brand/Nike" className="text-[10px] font-display uppercase tracking-[0.15em] text-background/40 hover:text-background transition-colors flex items-center gap-1">
                  Tout voir ({nb(nikeDeals.length)}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
                </Link>
              </div>
              <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-background/10">
                {nikeVue.map((deal) => (
                  <DealCard key={deal.id} deal={deal} />
                ))}
              </div>
            </div>
          </section>
      )}

      {/* Snipes Spotlight */}
      {snipesDeals.length > 0 && (
          <section className="container mx-auto px-4 py-10 md:py-20">
            <div className="flex items-end justify-between mb-6 md:mb-12">
              <div>
                <h2 className="font-display text-2xl md:text-3xl tracking-wider">Snipes</h2>
                <p className="font-body text-xs text-foreground/50 mt-2">{nb(snipesDeals.length)} offres chez Snipes, toutes marques confondues</p>
              </div>
              <Link to="/boutique/snipes" className="text-[10px] font-display uppercase tracking-[0.15em] text-foreground/40 hover:text-foreground transition-colors flex items-center gap-1">
                Tout voir ({nb(snipesDeals.length)}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
              </Link>
            </div>
            <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {snipesVue.map((deal) => (
                <DealCard key={deal.id} deal={deal} />
              ))}
            </div>
          </section>
      )}

      {/* Categories */}
      <section className="bg-sable/30">
        <div className="container mx-auto px-4 py-10 md:py-20">
          <h2 className="font-display text-2xl md:text-3xl tracking-wider mb-6 md:mb-12">{t.categories}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px bg-foreground/8">
            {categoryList.map((cat) => (
              <Link
                key={cat.key}
                to={`/category/${cat.key}`}
                className="group relative aspect-[3/4] overflow-hidden bg-background"
              >
                <img src={cat.image} alt={categoryKeys[cat.key]} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
                <div className="absolute inset-0 bg-foreground/20 group-hover:bg-foreground/40 transition-colors" />
                <div className="absolute bottom-0 left-0 right-0 p-4">
                  <span className="font-display text-xs uppercase tracking-[0.2em] text-background">
                    {categoryKeys[cat.key]}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Bons Deals — APERÇU */}
      {bonDeals.length > 0 && (
        <AnimatedSection className="container mx-auto px-4 py-10 md:py-20">
          <div className="flex items-end justify-between mb-6 md:mb-12">
            <h2 className="font-display text-2xl md:text-3xl tracking-wider">{t.goodDeals}</h2>
            <Link to="/category/all?niveau=bon-deal" className="text-[10px] font-display uppercase tracking-[0.15em] text-foreground/40 hover:text-foreground transition-colors flex items-center gap-1">
              {t.allDeals} ({nb(counts.bon)}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
            </Link>
          </div>
          <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
            {bonDeals.slice(0, PREVIEW_LIMIT).map((deal, i) => (
              <AnimatedDealCard key={deal.id} deal={deal} index={i} />
            ))}
          </div>
        </AnimatedSection>
      )}

      {/* Popular — APERÇU */}
      <AnimatedSection className="container mx-auto px-4 py-10 md:py-20">
        <div className="flex items-end justify-between mb-6 md:mb-12">
          <h2 className="font-display text-2xl md:text-3xl tracking-wider">{t.popular}</h2>
          <Link to="/category/all?tri=popularity" className="text-[10px] font-display uppercase tracking-[0.15em] text-foreground/40 hover:text-foreground transition-colors flex items-center gap-1">
            {t.allDeals} ({nb(deals.length)}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
          </Link>
        </div>
        <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
          {popularDeals.slice(0, PREVIEW_LIMIT).map((deal, i) => (
            <AnimatedDealCard key={deal.id} deal={deal} index={i} />
          ))}
        </div>
      </AnimatedSection>

      {/* Promos Normales — APERÇU */}
      {promoNormales.length > 0 && (
        <section className="bg-sable/30">
          <div className="container mx-auto px-4 py-10 md:py-20">
            <div className="flex items-end justify-between mb-8">
              <h2 className="font-display text-2xl md:text-3xl tracking-wider">{t.normalPromos}</h2>
              <Link to="/category/all?niveau=promo-normale" className="text-[10px] font-display uppercase tracking-[0.15em] text-foreground/40 hover:text-foreground transition-colors flex items-center gap-1">
                {t.allDeals} ({nb(counts.promo)}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-foreground/8">
              {promoNormales.slice(0, 3).map((deal) => (
                <DealCard key={deal.id} deal={deal} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Alerte soldes (jusqu'au 6 janvier) */}
      <div className="container mx-auto px-4">
        {!avantSoldes && <div id="alerte-soldes" className="scroll-mt-24"><AlerteSoldes source="accueil" className="mt-12" /></div>}
      </div>

      {/* New Deals — APERÇU */}
      <AnimatedSection className="container mx-auto px-4 py-10 md:py-20">
        <div className="flex items-end justify-between mb-6 md:mb-12">
          <h2 className="font-display text-2xl md:text-3xl tracking-wider">{t.newDeals}</h2>
          <Link to="/category/all?tri=newest" className="text-[10px] font-display uppercase tracking-[0.15em] text-foreground/40 hover:text-foreground transition-colors flex items-center gap-1">
            {t.allDeals} ({nb(deals.length)}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
          </Link>
        </div>
        <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
          {newDeals.slice(0, PREVIEW_LIMIT).map((deal, i) => (
            <AnimatedDealCard key={deal.id} deal={deal} index={i} />
          ))}
        </div>
      </AnimatedSection>

      {/* Boutiques partenaires : chacune ouvre sa page (toutes ses offres, toutes marques) */}
      <section className="container mx-auto px-4 py-10 md:py-16">
        <h2 className="font-display text-2xl md:text-3xl tracking-wider mb-3">{t.trustedSellers}</h2>
        <p className="font-body text-xs text-foreground/55 mb-8 max-w-2xl">{t.trustedSellersSub}</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
          {listeBoutiques(deals).map((b) => (
            <Link key={b.slug} to={lienBoutique(b.nom)} className="border border-foreground/10 px-3 py-4 flex flex-col items-center gap-1 hover:border-foreground/40 transition-colors text-center">
              <span className="font-display text-xs uppercase tracking-wider">{b.nom}</span>
              <span className="font-body text-[10px] text-foreground/50">{nb(b.n)} offres</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Vidéos publiées */}
      <PublishedVideos />

      {/* Recently Viewed */}
      <RecentlyViewed />

      {/* Newsletter */}
      <NewsletterSection />

      <BackToTop />
      <Footer />
    </div>
  );
};

const SLIDE_DURATION = 5000;

const HeroSlideshow = ({ t }: { t: any }) => {
  const [current, setCurrent] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);

  const advance = useCallback(() => {
    setPrev(current);
    setCurrent((c) => (c + 1) % heroImages.length);
  }, [current]);

  useEffect(() => {
    const timer = setInterval(advance, SLIDE_DURATION);
    return () => clearInterval(timer);
  }, [advance]);

  // Clear prev after transition completes
  useEffect(() => {
    if (prev === null) return;
    const t2 = setTimeout(() => setPrev(null), 1200);
    return () => clearTimeout(t2);
  }, [prev]);

  return (
    <section className="relative min-h-[90vh] flex items-end overflow-hidden">
      {/* Images */}
      {heroImages.map((src, i) => (
        <img
          key={i}
          src={src}
          alt={`Streetwear editorial ${i + 1}`}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-[1200ms] ease-in-out"
          style={{
            opacity: i === current ? 1 : 0,
            zIndex: i === current ? 2 : i === prev ? 1 : 0,
          }}
        />
      ))}

      {/* Gradient overlay – always dark regardless of theme */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent z-[3]" />

      {/* Content – always white text over dark overlay */}
      <div className="relative z-[4] container mx-auto px-4 pb-16 md:pb-24">
        <h1 className="font-display text-4xl md:text-7xl text-white tracking-wider mb-4">
          {t.heroTitle}
        </h1>
        <p className="font-body text-sm md:text-base text-white/70 max-w-lg mb-8 leading-relaxed">
          {t.heroSub}
        </p>
        <Link
          to="/category/all"
          className="inline-flex items-center gap-3 bg-white text-black px-8 py-4 text-[11px] font-display uppercase tracking-[0.2em] hover:bg-white/90 transition-colors"
        >
          {t.heroCta}
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </Link>

        {/* Slide indicators */}
        <div className="flex gap-2 mt-8">
          {heroImages.map((_, i) => (
            <button
              key={i}
              onClick={() => { setPrev(current); setCurrent(i); }}
              className={`h-[2px] transition-all duration-500 ${
                i === current ? "w-8 bg-white" : "w-4 bg-white/30"
              }`}
              aria-label={`Slide ${i + 1}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
};

const NewsletterSection = () => {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    const { error } = await supabase
      .from("newsletter_subscribers" as any)
      .insert({ email: email.trim() } as any);
    setLoading(false);
    if (error) {
      if (error.code === "23505") {
        toast({ title: "Vous êtes déjà inscrit(e) !", description: "Cet email est déjà dans notre liste." });
      } else {
        toast({ title: "Erreur", description: "Veuillez réessayer.", variant: "destructive" });
      }
    } else {
      toast({ title: "Bienvenue ! 🎉", description: "Vous recevrez nos meilleures offres par email." });
      setEmail("");
    }
  };

  return (
    <section className="bg-primary text-primary-foreground">
      <div className="container mx-auto px-4 py-20 text-center">
        <h2 className="font-display text-2xl md:text-3xl tracking-wider mb-3">{t.newsletter}</h2>
        <p className="font-body text-xs text-primary-foreground/60 mb-8 max-w-md mx-auto">{t.newsletterSub}</p>
        <form onSubmit={handleSubscribe} className="flex max-w-md mx-auto">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.emailPlaceholder}
            className="flex-1 bg-transparent border border-primary-foreground/20 px-4 py-3 text-xs font-body text-primary-foreground placeholder:text-primary-foreground/30 focus:outline-none focus:border-primary-foreground/50"
          />
          <button
            type="submit"
            disabled={loading}
            className="bg-primary-foreground text-primary px-6 py-3 text-[10px] font-display uppercase tracking-widest hover:bg-primary-foreground/90 transition-colors disabled:opacity-50"
          >
            {loading ? "..." : t.subscribe}
          </button>
        </form>
      </div>
    </section>
  );
};

const SectionSkeleton = ({ title, count = 4, dark = false }: { title: string; count?: number; dark?: boolean }) => (
  <section className={dark ? "bg-foreground text-background" : ""}>
    <div className="container mx-auto px-4 py-10 md:py-20">
      <div className="flex items-end justify-between mb-6 md:mb-12">
        <div className="space-y-2">
          <div className={`h-6 w-40 rounded-sm ${dark ? "bg-background/10" : "bg-foreground/8"}`} />
          <div className={`h-2 w-24 rounded-sm ${dark ? "bg-background/10" : "bg-foreground/8"}`} />
        </div>
        <div className={`h-2.5 w-20 rounded-sm ${dark ? "bg-background/10" : "bg-foreground/8"}`} />
      </div>
      <div className={`grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px ${dark ? "bg-background/10" : "bg-foreground/8"}`}>
        {Array.from({ length: count }).map((_, i) => (
          <DealCardSkeleton key={i} />
        ))}
      </div>
    </div>
  </section>
);

export default Index;
