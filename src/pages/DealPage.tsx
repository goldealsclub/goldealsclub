import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { Heart, ArrowLeft, Eye, ExternalLink, Star, Clock, TrendingDown } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { taillesTriees, taillesDe, libelleTaille, correspondance, mesTaillesEnregistrees } from "@/lib/sizes";
import { deals, dealsHorsListe, isTrustedMerchant } from "@/lib/data";
import { useFavorites } from "@/lib/favorites";
import { useGender } from "@/lib/gender-context";
import { useRecentlyViewed } from "@/hooks/use-recently-viewed";
import SEOHead from "@/components/SEOHead";
import { SITE, dealSeoTitle, dealSeoDescription, dealJsonLd, categoryLabel } from "@/lib/seo-text.js";
import { offresSelection } from "@/lib/selections.js";
import { motion } from "framer-motion";
import FlameIndicator from "@/components/FlameIndicator";
import ShareMenu from "@/components/ShareMenu";
import AlertePrix from "@/components/AlertePrix";
import AlertesBonsPlans from "@/components/AlertesBonsPlans";
import AlerteSoldes from "@/components/AlerteSoldes";
import { FIN_INSCRIPTION_SOLDES } from "@/lib/alerte-soldes.js";
import { usePopulaires, libelleInteret } from "@/hooks/use-populaires";
import DealCard from "@/components/DealCard";
import { lienOffre, clicOffre } from "@/lib/ouvrir-offre";
import { metaViewContent } from "@/lib/meta-pixel";
import { trackEvent } from "@/lib/track-event";
import RecentlyViewed from "@/components/RecentlyViewed";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PromoCodeBadge from "@/components/PromoCodeBadge";
import { getPromoCodesForMerchant, getBestPromoForMerchant, applyPromoToPrice, getOffrePourMarchand } from "@/lib/promo-codes";
import { OffrePartenaireCard } from "@/components/OffrePartenaireBanner";
import { nomBoutique, lienBoutique } from "@/lib/boutiques";

function formatCurrency(price: number | null, currency: string): string {
  if (price === null) return "";
  if (currency === "EUR") return `${price.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`; // format français : 40,00 €
  if (currency === "USD") return `$${price.toFixed(2)}`;
  if (currency === "GBP") return `£${price.toFixed(2)}`;
  return `${price.toFixed(2)} ${currency}`;
}

const DealPage = () => {
  const { id } = useParams<{ id: string }>();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toggle, isFav } = useFavorites();
  const { addViewed } = useRecentlyViewed();
  const populaires = usePopulaires();

  // Re-rendu quand le catalogue est chargé : sans ça, un lien direct vers
  // /deal/:id affichait « introuvable » avant même la fin du chargement.
  const { loading } = useGender();
  const deal = deals.find((d) => d.id === id) ?? (id ? dealsHorsListe.get(id) : undefined);
  // `description` est exclue du payload deals-json (perf : -35 % de payload).
  // On la charge à la demande ici, pour la seule page qui l'affiche.
  const [description, setDescription] = useState<string>("");
  // Retour immédiat au clic : la boutique s'ouvre dans un nouvel onglet après les redirections
  // du réseau d'affiliation, ce qui peut prendre une à deux secondes.
  const [ouverture, setOuverture] = useState(false);

  useEffect(() => {
    if (deal) {
      addViewed(deal.id);
      trackEvent("deal_view", { dealId: deal.id, metadata: { brand: deal.brand, merchant: deal.merchant, category: deal.category } });
      metaViewContent({ id: deal.id, title: deal.title, brand: deal.brand, category: deal.category, merchant: deal.merchant, sale_price: deal.sale_price, currency: deal.currency });
    }
  }, [deal?.id]);

  useEffect(() => {
    if (!deal?.id) return;
    let cancelled = false;
    supabase
      .from("deals")
      .select("description")
      .eq("id", deal.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data?.description) setDescription(data.description);
      });
    return () => { cancelled = true; };
  }, [deal?.id]);

  if (!deal && loading) {
    return <div className="min-h-screen bg-background" aria-busy="true" />;
  }

  if (!deal) {
    // Offre terminée : on propose des offres du même rayon (« cat » est ajouté aux liens
    // des épingles Pinterest, qui restent en ligne bien après la fin de la promo).
    const cat = searchParams.get("cat") || "";
    const proches = offresSelection(
      { filtre: (d: { category?: string; discount_percent?: number | null }) => (!cat || d.category === cat) && (d.discount_percent ?? 0) >= 15 },
      deals,
    ).slice(0, 8) as typeof deals;
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container mx-auto px-4 py-12">
          <p className="font-body text-foreground/70 mb-2">Cette offre n'est plus disponible (promo terminée ou stock épuisé).</p>
          <h1 className="font-display text-2xl md:text-3xl tracking-wider mb-6">
            {cat ? `${categoryLabel(cat)} en promo en ce moment` : "Les bons plans du moment"}
          </h1>
          {proches.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8 mb-8">
              {proches.map((d) => <DealCard key={d.id} deal={d} />)}
            </div>
          )}
          <div className="flex flex-wrap gap-4 font-body text-sm">
            {cat && <Link to={`/category/${cat}`} className="underline underline-offset-4">Toutes les offres {categoryLabel(cat).toLowerCase()}</Link>}
            <Link to="/cadeaux" className="underline underline-offset-4">Idées cadeaux</Link>
            <Link to="/" className="underline underline-offset-4">Toutes les offres du moment</Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const saved = isFav(deal.id);
  const lienAffilie = lienOffre(deal, "deal_page");
  const trusted = isTrustedMerchant(deal.merchant);
  // Tailles proposées par le marchand (dernier relevé) et celles du visiteur (« Mes tailles »)
  const tailles = taillesTriees(deal);
  const mesCles = mesTaillesEnregistrees();
  // « Disponible dans votre taille » : seulement la taille exacte (47⅓ n'est pas 47).
  const maTaille = deal.sizes?.length ? correspondance(taillesDe(deal), mesCles).exactes.map((k) => libelleTaille(k)) : [];
  const T = {
    fr: { tailles: "Tailles disponibles chez", dispo: (t: string) => `Disponible dans votre taille (${t})`, releve: "Disponibilité indiquée par le marchand lors de notre dernier relevé : à confirmer sur son site." },
    en: { tailles: "Sizes available at", dispo: (t: string) => `Available in your size (${t})`, releve: "Availability given by the merchant at our last check: confirm on their site." },
    es: { tailles: "Tallas disponibles en", dispo: (t: string) => `Disponible en su talla (${t})`, releve: "Disponibilidad indicada por la tienda en nuestra última revisión: confírmela en su web." },
  }[(lang as "fr") in { fr: 1, en: 1, es: 1 } ? (lang as "fr") : "fr"];
  const promoCodes = getPromoCodesForMerchant(deal.merchant);
  const bestPromo = getBestPromoForMerchant(deal.merchant);
  const promoPrice = applyPromoToPrice(deal.sale_price, bestPromo);
  const offrePartenaire = getOffrePourMarchand(deal.merchant);
  // Improved similar deals: prioritize same brand+category, then same brand, then same category
  const similar = deals
    .filter((d) => d.id !== deal.id)
    .map((d) => ({
      deal: d,
      score: (d.brand === deal.brand && d.category === deal.category ? 3 : 0)
        + (d.brand === deal.brand ? 2 : 0)
        + (d.category === deal.category ? 1 : 0),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.deal);
  const endDate = deal.promo_end_date ? new Date(deal.promo_end_date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title={dealSeoTitle(deal)}
        description={dealSeoDescription(deal)}
        canonical={`${SITE}/deal/${encodeURIComponent(deal.id)}`}
        type="product"
        image={deal.image_url || undefined}
        jsonLd={dealJsonLd(deal)}
      />
      <Header />
      <div className="container mx-auto px-4 py-8">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 text-[10px] font-display uppercase tracking-widest text-foreground/40 hover:text-foreground transition-colors mb-8">
          <ArrowLeft className="w-3 h-3" strokeWidth={1.5} />
          {t.backToHome}
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Image */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="relative aspect-square overflow-hidden bg-photo"
          >
            <img src={deal.image_url} alt={deal.title} className="w-full h-full object-contain photo-fondue" />
            {deal.discount_percent && deal.discount_percent > 0 && (
              <div className="absolute top-4 left-4 bg-primary text-primary-foreground px-3 py-1.5 text-xs font-display tracking-wider">
                -{deal.discount_percent}%
              </div>
            )}
            {deal.is_super_deal && (
              <div className="absolute top-4 left-4 mt-10 bg-accent text-accent-foreground px-3 py-1 text-[10px] font-display uppercase tracking-wider flex items-center gap-1">
                <Star className="w-3.5 h-3.5" strokeWidth={1.5} />
                Super Deal
              </div>
            )}
            <div className="absolute top-4 right-4">
              <FlameIndicator count={deal.flame_count} />
            </div>
          </motion.div>

          {/* Details */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.15, ease: "easeOut" }}
            className="flex flex-col justify-center"
          >
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <Link to={lienBoutique(deal.merchant)} className="text-[10px] font-body uppercase tracking-wider text-foreground/60 hover:text-foreground underline-offset-4 hover:underline">{nomBoutique(deal.merchant)}</Link>
              {trusted && (
                <span className="text-[9px] font-body border border-foreground/15 px-2 py-0.5 uppercase tracking-wider text-foreground/40">
                  {t.trustedBadge}
                </span>
              )}
              {deal.gender_label && (
                <span className="text-[9px] font-body border border-foreground/15 px-2 py-0.5 uppercase tracking-wider text-foreground/40">
                  {deal.gender_label}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl md:text-3xl tracking-wider mb-6">{deal.title}</h1>

            <div className="flex items-baseline gap-3 mb-2 flex-wrap">
              <span className={`font-display text-3xl ${promoPrice ? "text-foreground/40 line-through" : ""}`}>
                {formatCurrency(deal.sale_price, deal.currency)}
              </span>
              {promoPrice && bestPromo && (
                <span className="font-display text-3xl text-foreground">
                  {formatCurrency(promoPrice, deal.currency)}
                </span>
              )}
              {deal.original_price && !promoPrice && (
                <span className="font-body text-lg text-foreground/40 line-through">{formatCurrency(deal.original_price, deal.currency)}</span>
              )}
              {deal.discount_percent && (
                <span className="text-xs font-body text-foreground/50">(-{deal.discount_percent}% {t.off})</span>
              )}
            </div>
            {deal.bas ? (
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 mt-2 mb-4 text-[11px] font-display uppercase tracking-wider">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300">
                <TrendingDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                {t.prixBas.replace("{n}", String(deal.bas))}
                </span>
                <span className="normal-case tracking-normal font-body text-foreground/50">· relevé chaque nuit chez {deal.merchant}</span>
              </p>
            ) : null}
            {promoPrice && bestPromo && (
              <p className="text-[11px] font-body text-foreground/50 mb-6">
                Prix estimé après application du code <span className="font-display tracking-wider text-foreground">{bestPromo.code}</span> ({bestPromo.discountLabel})
              </p>
            )}

            {endDate && (
              <div className="flex items-center gap-2 mb-4 text-foreground/50">
                <Clock className="w-4 h-4" strokeWidth={1.5} />
                <span className="text-xs font-body">Fin de promo : {endDate}</span>
              </div>
            )}

            {tailles.length > 0 && (
              <div className="mb-8">
                <p className="text-[10px] font-display uppercase tracking-widest text-foreground/50 mb-2">
                  {T.tailles} {deal.merchant.replace(/\s+(FR|EU)$/i, "")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {tailles.map((tl) => (
                    <span key={tl} className={`text-[11px] font-display tabular-nums px-2.5 py-1.5 border ${
                      maTaille.includes(tl) ? "bg-primary text-primary-foreground border-primary" : "border-foreground/15 text-foreground/70"
                    }`}>{tl}</span>
                  ))}
                </div>
                {maTaille.length > 0 && (
                  <p className="text-[11px] font-body text-foreground/70 mt-2">✓ {T.dispo(maTaille.join(", "))}</p>
                )}
                <p className="text-[10px] font-body text-foreground/40 mt-1.5">{T.releve}</p>
              </div>
            )}

            {description && (
              <p className="font-body text-sm text-foreground/60 leading-relaxed mb-8">{description}</p>
            )}

            {promoCodes.length > 0 && (
              <div className="space-y-3 mb-8">
                {promoCodes.map((code) => (
                  <PromoCodeBadge key={code.code} code={code} variant="full" />
                ))}
              </div>
            )}

            {offrePartenaire && (
              <div className="mb-8">
                <OffrePartenaireCard offre={offrePartenaire} variante="fiche" />
              </div>
            )}

            {/* CTA : lien affilié vérifié seulement (jamais de lien marchand non affilié). */}
            {lienAffilie ? (
              <a
                href={lienAffilie}
                target="_blank"
                rel="sponsored noopener noreferrer"
                onClick={(e) => { setOuverture(true); window.setTimeout(() => setOuverture(false), 4000); clicOffre(deal, "deal_page", "bouton", e.currentTarget); }}
                className="flex sm:inline-flex w-full sm:w-auto items-center justify-center gap-3 bg-primary text-primary-foreground px-8 py-4 text-[11px] font-display uppercase tracking-[0.2em] hover:bg-foreground/80 transition-colors mb-6"
              >
                {ouverture ? `Ouverture de ${nomBoutique(deal.merchant)}…` : `${t.seeOfferAt} ${nomBoutique(deal.merchant)}`}
                <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
              </a>
            ) : (
              <p className="font-body text-sm text-foreground/60 mb-6">Cette offre n'est plus proposée pour le moment chez {nomBoutique(deal.merchant)}.</p>
            )}
            <p className="text-[11px] font-body text-foreground/50 -mt-3 mb-6 leading-snug">{t.achatChezPartenaire.replace("{boutique}", nomBoutique(deal.merchant))}</p>

            {libelleInteret(populaires.get(deal.id)) && (
              <p className="flex items-center gap-1.5 text-[11px] font-body text-foreground/60 -mt-3 mb-6">
                <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                {libelleInteret(populaires.get(deal.id))}
              </p>
            )}

            {/* Jusqu'au 6 janvier : l'alerte soldes (taille, marques) ; ensuite, les alertes Telegram et réseaux. */}
            {Date.now() < FIN_INSCRIPTION_SOLDES ? <AlerteSoldes source="fiche" replie /> : <AlertesBonsPlans variant="fiche" />}

            {/* Actions */}
            <div className="flex items-center gap-4 pt-6 border-t border-foreground/8">
              <button
                onClick={() => toggle(deal.id)}
                className="flex items-center gap-2 text-xs font-body text-foreground/50 hover:text-foreground transition-colors"
              >
                <Heart className={`w-4 h-4 ${saved ? "fill-foreground text-foreground" : ""}`} strokeWidth={1.5} />
                {t.save}
              </button>
              <ShareMenu url={`/deal/${deal.id}`} title={deal.title} dealId={deal.id} />
            </div>
            <AlertePrix deal={deal} />
          </motion.div>
        </div>

        {/* Similar — "Vous aimerez aussi" */}
        {similar.length > 0 && (
          <div className="mt-20">
            <h2 className="font-display text-xl tracking-wider mb-8">{t.youMayAlsoLike}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {similar.map((d) => (
                <DealCard key={d.id} deal={d} />
              ))}
            </div>
          </div>
        )}

        {/* Recently viewed */}
        <RecentlyViewed excludeId={deal.id} />
      </div>
      <Footer />
    </div>
  );
};

export default DealPage;
