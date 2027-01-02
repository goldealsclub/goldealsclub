import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { taillesDe, libelleTaille, correspondance } from "@/lib/sizes";
import { Heart, ArrowUpRight, Star, Clock, GitCompareArrows, BadgeCheck, TrendingDown } from "lucide-react";
import { nomBoutique } from "@/lib/boutiques";
import { Deal } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useFavorites } from "@/lib/favorites";
import { useCompare } from "./CompareDrawer";
import FlameIndicator from "./FlameIndicator";
import ShareMenu from "./ShareMenu";
import LienOffre from "./LienOffre";
import { lienOffre, clicOffre } from "@/lib/ouvrir-offre";
import { varianteImage } from "@/lib/catalogue-compact.js";
import { motion } from "framer-motion";
import { ThumbsUp, ThumbsDown } from "lucide-react";
import { useDealVotes } from "@/hooks/use-deal-votes";
import { getPromoCodesForMerchant, getBestPromoForMerchant, applyPromoToPrice } from "@/lib/promo-codes";
import PromoCodeBadge from "./PromoCodeBadge";
import { useTexteTient } from "@/hooks/use-texte-tient";

interface DealCardProps {
  deal: Deal;
  featured?: boolean;
  /** Emplacement de la carte (accueil, categorie, recherche, favoris…) pour la mesure des clics. */
  emplacement?: string;
}

function formatCurrency(price: number | null, currency: string): string {
  if (price === null) return "";
  if (currency === "EUR") return `${price.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`; // format français : 40,00 €
  if (currency === "USD") return `$${price.toFixed(2)}`;
  if (currency === "GBP") return `£${price.toFixed(2)}`;
  return `${price.toFixed(2)} ${currency}`;
}

function formatDate(date: string | null): string | null {
  if (!date) return null;
  const d = new Date(date);
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/**
 * Photo sur fond gris clair uni (lu dans ses quatre coins) : renvoie le coefficient de
 * luminosité qui rend ce fond blanc (le fondu « multiply » le change ensuite en gris du site).
 * null si le fond est déjà blanc, pas uni (photo en situation) ou trop foncé.
 * Image servie par wsrv.nl (en-têtes CORS) : lecture des pixels autorisée.
 */
function eclatPourFondBlanc(img: HTMLImageElement): number | null {
  try {
    const n = 16;
    const c = document.createElement("canvas");
    c.width = n; c.height = n;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, n, n);
    const px = [[0, 0], [n - 1, 0], [0, n - 1], [n - 1, n - 1]].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data);
    const moy = [0, 1, 2].map((k) => px.reduce((t, p) => t + p[k], 0) / px.length);
    const ecart = Math.max(...px.flatMap((p) => [0, 1, 2].map((k) => Math.abs(p[k] - moy[k]))));
    if (ecart > 10 || px.some((p) => p[3] < 250)) return null;
    const plusSombre = Math.min(...moy);
    // Seulement les fonds presque blancs (gris très clair) : au-delà de +7 % de luminosité, les
    // parties blanches du produit se fondent dans le fond (photos Geographical Norway, 18/12/2026).
    if (plusSombre >= 250 || plusSombre < 238) return null;
    return Math.round((255 / plusSombre) * 1000) / 1000 + 0.01;
  } catch {
    return null;
  }
}

const DealCard = ({ deal, featured = false, emplacement = "carte" }: DealCardProps) => {
  const { t } = useI18n();
  const { toggle, isFav } = useFavorites();
  const { add, isComparing } = useCompare();
  const { score, userVote, vote } = useDealVotes(deal.id);
  const saved = isFav(deal.id);
  const comparing = isComparing(deal.id);
  const boutique = nomBoutique(deal.merchant);
  const cta = useTexteTient<HTMLAnchorElement, HTMLSpanElement>(`${boutique}|${t.seeOfferAt}`);
  // Lien affilié vérifié vers la boutique (null : la carte renvoie vers la fiche, jamais vers un lien non affilié).
  const directe = lienOffre(deal, emplacement);
  // Titre sans la marque répétée au début (« Nike Air Max 90 » → « Air Max 90 », la marque est juste au-dessus).
  const titreSansMarque = (() => {
    const b = (deal.brand || "").trim();
    if (!b) return deal.title;
    const r = deal.title.replace(new RegExp(`^${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i"), "");
    return r.length >= 3 ? r : deal.title;
  })();
  const promoCodes = getPromoCodesForMerchant(deal.merchant);
  const bestPromo = getBestPromoForMerchant(deal.merchant);
  const promoPrice = applyPromoToPrice(deal.sale_price, bestPromo);
  const startDate = formatDate(deal.promo_start_date);
  const endDate = formatDate(deal.promo_end_date);
  const [imageLoaded, setImageLoaded] = useState(false);
  const isSnipesImage = deal.image_url?.includes("asset.snipes.com");
  const isNikeImage = deal.image_url?.includes("static.nike.com") || deal.brand?.toLowerCase() === "nike";

  // image_url is already normalized in src/lib/data.ts (HD upgrades, productserve→sportspar fix)
  const enhancedImageUrl = deal.image_url;

  // Filtre par taille actif : « Dispo en 42 » seulement si la taille exacte est proposée ;
  // une pointure proche (option du filtre) est annoncée comme telle (« Pointure proche : 47⅓ »).
  const [sp] = useSearchParams();
  const tailleFiltre = (sp.get("taille") || "").split("~").filter(Boolean);
  const corresp = tailleFiltre.length && deal.sizes?.length ? correspondance(taillesDe(deal), tailleFiltre, sp.get("proches") === "1") : null;
  const dispoEn = corresp ? corresp.exactes.map((k) => libelleTaille(k)) : [];
  const procheEn = corresp && !corresp.exactes.length ? corresp.proches.map((k) => libelleTaille(k)) : [];

  // Detect broken / low-res images. We hide the entire card instead of
  // rendering an ugly placeholder so users never see "deals without photos".
  const [imageBroken, setImageBroken] = useState(false);
  // Si le proxy d'images (wsrv.nl) échoue, on retente l'image d'origine avant de masquer la
  // carte : une panne du proxy ne doit pas vider le site.
  const [imageDirecte, setImageDirecte] = useState(false);
  // Dernier essai : même photo dans une autre taille officielle du CDN (voir varianteImage).
  const variante = varianteImage(deal.image_url);
  const [imageVariante, setImageVariante] = useState(false);
  const echecDirect = () => (variante && !imageVariante ? setImageVariante(true) : setImageBroken(true));
  // Fond gris clair dans la photo (certaines boutiques) : on éclaircit la photo juste assez
  // pour que ce gris devienne blanc, que le fondu change ensuite en gris du site. Toutes les
  // fiches ont ainsi le même fond, sans rectangle plus foncé autour du produit.
  const [eclat, setEclat] = useState<number | null>(null);

  // No image URL at all → don't even render the card
  // Sans adresse d'image : rien à montrer (ces offres sont écartées du catalogue en amont).
  if (!deal.image_url || deal.image_url.trim() === "" || deal.image_url.includes("/placeholder")) {
    return null;
  }
  // Photo illisible (proxy puis image d'origine en échec) : la carte reste en place avec un
  // visuel de repli explicite, pour ne jamais laisser de trou dans la grille. Les offres dont la
  // photo est durablement cassée sont écartées chaque nuit par le contrôle des images.

  // Image entière visible (pas de zoom/recadrage agressif).
  const imageFitClass = "object-contain object-center group-hover:scale-[1.03] photo-fondue";

  // Responsive srcset via wsrv.nl proxy → meilleure qualité, formats modernes (webp), tailles adaptées.
  const buildSrc = (w: number) => {
    if (!enhancedImageUrl) return "";
    const stripped = enhancedImageUrl.replace(/^https?:\/\//, "");
    return `https://wsrv.nl/?url=${encodeURIComponent(stripped)}&w=${w}&output=webp&q=90`;
  };
  const srcSet = `${buildSrc(400)} 400w, ${buildSrc(600)} 600w, ${buildSrc(900)} 900w, ${buildSrc(1200)} 1200w`;
  // Largeur réelle des cartes : 1 colonne sous 360 px, 2 jusqu'à 1023 px, puis 3 ou 4.
  const sizes = featured
    ? "(max-width: 359px) 100vw, (max-width: 1023px) 100vw, 720px"
    : "(max-width: 359px) 100vw, (max-width: 1023px) 50vw, (max-width: 1279px) 34vw, 360px";

  return (
    // text-foreground : la carte fixe sa propre couleur de texte. Dans une section sombre
    // (« Nike » sur l'accueil, texte clair), le titre et le prix héritaient du texte clair
    // sur le fond clair de la carte et devenaient invisibles (seul le prix barré restait).
    // Grande carte seulement à partir de 2 colonnes : sur téléphone (1 colonne), « col-span-2 »
    // créait une 2e colonne invisible où la dernière carte de la page tombait, écrasée (17/12/2026).
    <div className={`carte-offre group relative flex flex-col h-full border border-foreground/8 bg-background text-foreground transition-all duration-300 ${featured ? "sm:col-span-2 sm:row-span-2" : ""}`}
      data-offre={deal.id} data-marque={deal.brand} data-marchand={deal.merchant} data-prix={deal.sale_price} data-remise={deal.discount_percent ?? 0}
      data-categorie={deal.category} data-genre={deal.gender || ""} data-verif={deal.verif || ""}>
      {/* Image */}
      {/* Grande carte : la photo remplit toute la hauteur libre (plus d'espace vide sous la fiche). */}
      {/* Photo, badges et remise : directement le produit chez la boutique (nouvel onglet). */}
      <LienOffre offre={deal} emplacement={emplacement} zone="photo" ariaLabel={`${deal.title} : ${t.seeOfferAt} ${boutique} (nouvel onglet)`}
        className={`block relative overflow-hidden bg-photo ${featured ? "aspect-square sm:aspect-auto sm:flex-1 sm:min-h-[320px]" : "aspect-square"}`}>
        {/* Skeleton shimmer */}
        {!imageLoaded && !imageBroken && (
          <div className="absolute inset-0 bg-photo animate-pulse">
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-foreground/[0.03] to-transparent animate-[shimmer_1.5s_infinite]" />
          </div>
        )}
        {imageBroken ? (
          // Repli explicite (jamais d'icône d'image cassée ni de rectangle vide) : marque et mention claire.
          <div data-image="secours" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-photo text-center px-4">
            <span className="font-display text-base sm:text-lg uppercase tracking-[0.2em] text-foreground/70">{deal.brand}</span>
            <span className="font-body text-[11px] text-foreground/60">{t.photoIndisponible}</span>
          </div>
        ) : <img
          src={imageVariante ? variante! : imageDirecte ? enhancedImageUrl : buildSrc(600)}
          srcSet={imageDirecte ? undefined : srcSet}
          sizes={imageDirecte ? undefined : sizes}
          alt={deal.title}
          crossOrigin={imageDirecte ? undefined : "anonymous"}
          style={eclat ? { filter: `brightness(${eclat})` } : undefined}
          className={`${featured ? "absolute inset-0" : ""} w-full h-full transition-all duration-500 ${imageFitClass} ${imageLoaded && !imageBroken ? "opacity-100" : "opacity-0"}`}
          loading={featured ? "eager" : "lazy"}
          decoding="async"
          {...({ fetchpriority: featured ? "high" : "auto" } as any)}
          onLoad={(e) => {
            const img = e.target as HTMLImageElement;
            // Avec srcset, naturalWidth est corrigé de la densité d'écran (≈ largeur affichée) :
            // sur un téléphone, une bonne image mesurait ~187 px et la carte était masquée à tort
            // (une seule offre visible par page). Seuil abaissé à 100 px.
            if (img.naturalWidth < 100 || img.naturalHeight < 100) {
              // Trop petite par le proxy : on tente l'image d'origine avant le repli.
              if (imageDirecte) echecDirect(); else setImageDirecte(true);
              return;
            }
            setImageLoaded(true);
            if (!imageDirecte) setEclat(eclatPourFondBlanc(img));
          }}
          onError={() => (imageDirecte ? echecDirect() : setImageDirecte(true))}
        />}
        {/* Hover overlay */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-foreground/10">
          <span className="bg-primary text-primary-foreground px-6 py-3 text-[10px] font-display uppercase tracking-[0.2em]">
            {directe ? `${t.seeOfferAt} ${boutique} ↗` : t.voirDetails}
          </span>
        </div>
        {/* Discount badge */}
        {deal.discount_percent && deal.discount_percent > 0 && (
          <div className="absolute top-3 left-3 bg-primary text-primary-foreground px-2.5 py-1 text-[11px] font-display tracking-wider inline-flex items-center gap-1"
            title={deal.verif === "partenaire" ? t.remiseVerifiee : undefined}>
            -{deal.discount_percent}%
            {deal.verif === "partenaire" && <BadgeCheck className="w-3 h-3" strokeWidth={2} aria-label={t.remiseVerifiee} />}
          </div>
        )}
        {/* Super deal badge */}
        {deal.is_super_deal && (
          <div className="absolute top-3 left-3 mt-8 bg-accent text-accent-foreground px-2 py-0.5 text-[9px] font-display uppercase tracking-wider flex items-center gap-1">
            <Star className="w-3 h-3" strokeWidth={1.5} />
            Super Deal
          </div>
        )}
        {/* Category & Gender badges */}
        {dispoEn.length > 0 && (
          <div className="absolute bottom-3 left-3 bg-background/95 text-foreground px-2 py-1 text-[9px] font-display uppercase tracking-wider border border-foreground/15">
            {t.dispoEn} {dispoEn.slice(0, 3).join(", ")}
          </div>
        )}
        {procheEn.length > 0 && (
          <div className="absolute bottom-3 left-3 bg-amber-50 text-amber-900 px-2 py-1 text-[9px] font-display uppercase tracking-wider border border-amber-300">
            {t.pointureProche} {procheEn.slice(0, 3).join(", ")}
          </div>
        )}
        <div className="carte-pastilles absolute bottom-3 right-3 flex items-center gap-1.5">
          {deal.category && (
            <div className="bg-primary/80 backdrop-blur-sm text-primary-foreground px-2 py-0.5 text-[9px] font-body uppercase tracking-wider">
              {deal.category}
            </div>
          )}
          {deal.gender_label && (
            <div className="bg-muted/80 backdrop-blur-sm text-foreground/60 px-2 py-0.5 text-[9px] font-body uppercase tracking-wider border border-foreground/10">
              {deal.gender_label}
            </div>
          )}
        </div>
        {/* Flame indicator */}
        <div className="absolute top-3 right-3">
          <FlameIndicator count={deal.flame_count} />
        </div>
      </LienOffre>

      {/* Info */}
      {/* Infos : la zone grandit pour que la barre d'actions et le bouton boutique restent
          alignés en bas de toutes les cartes d'une rangée, avec ou sans mention « prix le plus bas ». */}
      <div className="carte-info p-4 flex flex-1 flex-col">
        {/* Marque et boutique sur une ligne : « NIKE · chez Snipes » */}
        {/* Le nom de la boutique reste entier : il passe à la ligne au lieu d'être coupé (02/01/2027) */}
        <p className="carte-marchand text-[10px] font-body uppercase tracking-wider mb-1.5 flex flex-wrap gap-x-1 min-w-0">
          <span className="text-foreground/80 font-semibold truncate max-w-full">{deal.brand}</span>
          <span className="text-foreground/80 whitespace-nowrap">· chez {boutique}</span>
        </p>

        <LienOffre offre={deal} emplacement={emplacement} zone="titre" ariaLabel={`${deal.title} : ${t.seeOfferAt} ${boutique} (nouvel onglet)`}>
          <h3 title={deal.title} className="carte-titre font-display text-sm uppercase tracking-wide leading-tight mb-3 line-clamp-2 min-h-[2.5em] group-hover:text-foreground/70 transition-colors">
            {titreSansMarque}
          </h3>
        </LienOffre>

        <LienOffre offre={deal} emplacement={emplacement} zone="prix" tabIndex={-1} ariaHidden className="flex items-baseline gap-2 mb-3 flex-wrap">
          <span className={`font-display text-lg ${promoPrice ? "text-foreground/75 line-through" : ""}`}>
            {formatCurrency(deal.sale_price, deal.currency)}
          </span>
          {promoPrice && bestPromo && (
            <span className="font-display text-lg text-foreground" title={`Avec le code ${bestPromo.code}`}>
              {formatCurrency(promoPrice, deal.currency)}
            </span>
          )}
          {deal.original_price && !promoPrice && (
            <span className="font-body text-sm text-foreground/75 line-through">{formatCurrency(deal.original_price, deal.currency)}</span>
          )}
        </LienOffre>

        {deal.bas ? (
          <p className="inline-flex w-fit items-center gap-1 -mt-1 mb-3 px-2 py-0.5 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300 text-[10px] font-display uppercase tracking-wider"
            title="D'après les relevés de prix effectués chaque nuit par Goldeals Club chez la boutique : aujourd'hui, c'est le plus bas de la période.">
            <TrendingDown className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {t.prixBas.replace("{n}", String(deal.bas))}
          </p>
        ) : null}

        {promoCodes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {promoCodes.map((code) => (
              <PromoCodeBadge key={code.code} code={code} variant="compact" />
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="carte-actions mt-auto flex items-center justify-between pt-3 border-t border-foreground/8">
          <div className="carte-icones flex items-center gap-1">
            <button
              onClick={() => toggle(deal.id)}
              className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2 hover:bg-accent/50 rounded-sm transition-colors"
              aria-label={saved ? "Retirer des favoris" : "Ajouter aux favoris"}
              aria-pressed={saved}
            >
              <motion.div whileTap={{ scale: 1.4 }} transition={{ type: "spring", stiffness: 400 }}>
                <Heart
                  className={`w-4 h-4 transition-colors ${saved ? "fill-foreground text-foreground" : "text-foreground/60 group-hover:text-foreground"}`}
                  strokeWidth={1.5}
                />
              </motion.div>
            </button>
            <ShareMenu url={`/deal/${deal.id}`} title={deal.title} dealId={deal.id} offre={deal} emplacement={emplacement} />
            <button
              onClick={() => add(deal)}
              className={`inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2 hover:bg-accent/50 rounded-sm transition-colors ${comparing ? "text-foreground" : "text-foreground/60"}`}
              aria-label={t.addToCompare}
              title={t.addToCompare}
            >
              <GitCompareArrows className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <div className="flex items-center gap-0.5 ml-1">
              <button onClick={() => vote(1)} aria-label="Bon plan : j'approuve" aria-pressed={userVote === 1} className={`inline-flex items-center justify-center min-w-[36px] min-h-[40px] p-2 rounded-sm transition-colors ${userVote === 1 ? "text-foreground" : "text-foreground/55 hover:text-foreground"}`}>
                <ThumbsUp className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              {score !== 0 && <span className="text-[10px] font-body text-foreground/50 min-w-[1ch] text-center">{score}</span>}
              <button onClick={() => vote(-1)} aria-label="Bon plan : je n'approuve pas" aria-pressed={userVote === -1} className={`inline-flex items-center justify-center min-w-[36px] min-h-[40px] p-2 rounded-sm transition-colors ${userVote === -1 ? "text-foreground" : "text-foreground/55 hover:text-foreground"}`}>
                <ThumbsDown className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
          <Link to={`/deal/${deal.id}`} className="carte-details inline-flex items-center justify-center min-h-[40px] text-[11px] font-display uppercase tracking-wider text-foreground/80 hover:text-foreground underline-offset-4 hover:underline transition-colors">
            {t.voirDetails}
          </Link>
        </div>
        {/* Action principale : l'offre chez la boutique (nouvel onglet) */}
        {directe && <a
          href={directe}
          target="_blank"
          rel="sponsored noopener noreferrer"
          onClick={(e) => { if (!clicOffre(deal, emplacement, "bouton", e.currentTarget)) e.preventDefault(); }}
          ref={cta.conteneur}
          className="carte-cta relative overflow-hidden mt-3 flex w-full items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 bg-primary text-primary-foreground text-[10px] font-display uppercase tracking-wider hover:bg-foreground/80 transition-colors text-center"
          aria-label={`${t.seeOfferAt} ${boutique} (nouvel onglet)`}
        >
          {/* texte long mesuré hors du flux ; s'il ne tient pas : « Voir l'offre » (jamais de texte coupé) */}
          <span ref={cta.mesure} aria-hidden="true" className="absolute invisible whitespace-nowrap pointer-events-none">{t.seeOfferAt} {boutique}</span>
          <span className="whitespace-nowrap">{cta.tient ? `${t.seeOfferAt} ${boutique}` : t.voirOffre}</span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        </a>}
      </div>
    </div>
  );
};

export default DealCard;
