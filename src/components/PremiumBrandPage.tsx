import { useMemo, useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import { buildAwinUrl, trackOutboundClick } from "@/lib/track-click";
import { trackEvent } from "@/lib/track-event";
import { formatPrice, SITE } from "@/lib/seo-text.js";
import { useOffresPremium, type MarquePremium, type OffrePremium } from "@/lib/premium";

/**
 * Page d'une marque premium (BOSS…) : sobre et à l'écart des bons plans de tous les
 * jours, comme promis aux marques. Visuels et prix officiels du flux de la marque, ni
 * pourcentage de remise en gros, ni badges, ni compte à rebours, ni votes. Le lien mène
 * directement à la boutique officielle (lien affilié signalé).
 */
export const CarteOffre = ({ o, marque }: { o: OffrePremium; marque: MarquePremium }) => {
  const [image, setImage] = useState(true);
  const lien = o.affiliate_url || o.product_url;
  const barre = o.original_price && o.sale_price && o.original_price > o.sale_price;
  return (
    <a
      href={buildAwinUrl(lien, o.id)}
      target="_blank"
      rel="sponsored noopener noreferrer"
      onClick={() => {
        trackOutboundClick(o.id, lien);
        trackEvent("merchant_redirect", { dealId: o.id, metadata: { merchant: o.merchant, source: "premium" } });
      }}
      className="group block bg-background"
    >
      <div className="aspect-[3/4] bg-[#f5f5f3] flex items-center justify-center overflow-hidden">
        {image && o.image_url ? (
          <img
            src={o.image_url}
            alt={o.title}
            loading="lazy"
            onError={() => setImage(false)}
            className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="font-display text-xs tracking-[0.3em] text-foreground/30">{marque.nom}</span>
        )}
      </div>
      <div className="px-3 py-4">
        <p className="font-display text-[10px] uppercase tracking-[0.25em] text-foreground/50">{o.brand || marque.nom}</p>
        <p className="mt-1 font-body text-sm leading-snug text-foreground line-clamp-2">{o.title}</p>
        <p className="mt-2 font-body text-sm text-foreground">
          {o.sale_price != null ? formatPrice(o.sale_price, o.currency || "EUR") : ""}
          {barre && (
            <span className="ml-2 text-xs text-foreground/40 line-through">{formatPrice(o.original_price, o.currency || "EUR")}</span>
          )}
        </p>
        <p className="mt-3 font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 group-hover:text-foreground transition-colors">
          Voir sur {marque.site}
        </p>
      </div>
    </a>
  );
};

const PremiumBrandPage = ({ marque }: { marque: MarquePremium }) => {
  const { offres, chargement } = useOffresPremium();
  const liste = useMemo(() => offres.filter((o) => o.premium === marque.slug), [offres, marque.slug]);
  const [genre, setGenre] = useState<string>("");
  const genres = useMemo(() => [...new Set(liste.map((o) => o.gender_label).filter(Boolean))] as string[], [liste]);
  const visibles = genre ? liste.filter((o) => o.gender_label === genre) : liste;

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title={`${marque.nom} : la sélection officielle | Goldeals Club`}
        description={`La sélection ${marque.nom} de Goldeals Club : prix et visuels officiels de la boutique ${marque.site}, mis à jour chaque nuit.`}
        canonical={`${SITE}/brand/${marque.slug}`}
        noindex={!!marque.masquee}
      />
      <Header />
      <div className="container mx-auto px-4 py-14 md:py-20">
        <div className="text-center max-w-2xl mx-auto">
          <p className="font-display text-[10px] uppercase tracking-[0.35em] text-foreground/40">Sélection officielle</p>
          <h1 className="mt-4 font-display text-4xl md:text-5xl tracking-[0.2em]">{marque.nom}</h1>
          <p className="mt-5 font-body text-sm text-foreground/60 leading-relaxed">
            Les pièces {marque.nom} du moment, avec les prix et les visuels de la boutique officielle {marque.site},
            mis à jour chaque nuit. L'achat se fait directement sur {marque.site}.
          </p>
        </div>

        {genres.length > 1 && (
          <div className="mt-10 flex justify-center gap-6">
            {["", ...genres].map((g) => (
              <button
                key={g || "tout"}
                type="button"
                onClick={() => setGenre(g)}
                className={`font-display text-[10px] uppercase tracking-[0.25em] transition-colors ${
                  genre === g ? "text-foreground border-b border-foreground" : "text-foreground/40 hover:text-foreground/70"
                }`}
              >
                {g || "Tout"}
              </button>
            ))}
          </div>
        )}

        <div className="mt-12">
          {chargement ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="bg-background aspect-[3/5] animate-pulse" />
              ))}
            </div>
          ) : visibles.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {visibles.map((o) => (
                <CarteOffre key={o.id} o={o} marque={marque} />
              ))}
            </div>
          ) : (
            <p className="text-center font-body text-sm text-foreground/50 py-16">
              La sélection {marque.nom} arrive très bientôt.
            </p>
          )}
        </div>

        <p className="mt-12 text-center font-body text-[11px] text-foreground/40">
          Goldeals Club est partenaire de {marque.nom} : nous pouvons percevoir une commission sur les achats effectués via ces liens, sans surcoût pour vous.
        </p>
      </div>
      <Footer />
    </div>
  );
};

export default PremiumBrandPage;
