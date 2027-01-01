/** Éléments graphiques de la campagne soldes, communs à la bannière, à la vitrine et aux pages. */
import { useId } from "react";
import type { Deal } from "@/lib/data";
import type { Lang } from "@/lib/i18n";
import LienOffre from "@/components/LienOffre";
import PartageOffre from "@/components/PartageOffre";
import { useFavorites } from "@/lib/favorites";
import { Heart, Send } from "lucide-react";
import type { ZoneClic } from "@/lib/ouvrir-offre";
import { trackEvent } from "@/lib/track-event";

/** Filtres SVG partagés (encre d'imprimerie). À placer une fois dans la zone de campagne. */
export const DefsSoldes = () => (
  <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
    <defs>
      <filter id="sd-encre" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="b" />
        <feDisplacementMap in="SourceGraphic" in2="b" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="d" />
        <feComponentTransfer in="b" result="t"><feFuncA type="discrete" tableValues="1 1 1 0.55 1 1 1 1" /></feComponentTransfer>
        <feComposite in="d" in2="t" operator="in" />
      </filter>
    </defs>
  </svg>
);

const nf = (n: number) => n.toLocaleString("fr-FR");

/** Prix à la française : « 96€95 », « 40€ » (euro et centimes surélevés, centimes soulignés). */
export function Prix({ valeur, className = "" }: { valeur: number; className?: string }) {
  const e = Math.floor(valeur + 1e-6);
  const c = Math.round((valeur - e) * 100);
  return (
    <span className={`sd-prix ${className}`} aria-label={`${valeur.toLocaleString("fr-FR", { minimumFractionDigits: c ? 2 : 0 })} €`}>
      <span aria-hidden="true">{nf(e)}</span>
      <span className="sd-prix-exp" aria-hidden="true"><span>€</span>{c ? <u>{String(c).padStart(2, "0")}</u> : null}</span>
    </span>
  );
}

export function AncienPrix({ valeur }: { valeur: number }) {
  const t = valeur.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(valeur) ? 0 : 2, maximumFractionDigits: 2 });
  return <s className="sd-ancien" style={{ textDecoration: "none" }}><span className="sd-vh">Prix d'origine : </span>{t} €</s>;
}

/**
 * Tampon rond : « SOLDES · GOLDEALS » en haut ; en bas « PRIX VÉRIFIÉ » seulement si la vérification
 * a réellement eu lieu, sinon « OFFRE DU JOUR ». Au centre : la remise, ou une étoile.
 */
export function Tampon({ remise, verifie, className = "", style, rotation = -12 }: { remise?: number | null; verifie: boolean; className?: string; style?: React.CSSProperties; rotation?: number }) {
  const id = useId().replace(/:/g, "");
  const bas = verifie ? "PRIX VÉRIFIÉ" : "OFFRE DU JOUR";
  return (
    <svg className={`sd-tampon ${className}`} style={style} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <g className="sd-tampon-g" style={{ transform: `rotate(${rotation}deg)` }}>
      <path id={`h${id}`} d="M13 60 A47 47 0 0 1 107 60" fill="none" />
      <path id={`b${id}`} d="M7 60 A53 53 0 0 0 113 60" fill="none" />
      <circle cx="60" cy="60" r="57" fill="rgba(243,235,216,.55)" stroke="currentColor" strokeWidth="3.4" />
      <circle cx="60" cy="60" r="40" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <text className="sd-tampon-arc" fontSize="10.4"><textPath href={`#h${id}`} startOffset="50%" textAnchor="middle">SOLDES · GOLDEALS</textPath></text>
      <text className="sd-tampon-arc" fontSize="10.4"><textPath href={`#b${id}`} startOffset="50%" textAnchor="middle">{bas}</textPath></text>
      <text x="11" y="64" fontSize="11" textAnchor="middle">★</text>
      <text x="109" y="64" fontSize="11" textAnchor="middle">★</text>
      {remise ? (
        <text x="60" y="74" fontSize="38" textAnchor="middle" textLength={remise >= 10 ? 66 : 50} lengthAdjust="spacingAndGlyphs">−{remise}%</text>
      ) : (
        <text x="60" y="76" fontSize="44" textAnchor="middle">★</text>
      )}
      </g>
    </svg>
  );
}

/** Étiquette cartonnée (forme validée de la vidéo), trou en (0, 8) du repère. */
export function Etiquette({ remise }: { remise: number }) {
  const forme = "M-50 16 L-32 -4 L32 -4 L50 16 L50 130 L-50 130 Z";
  return (
    <svg viewBox="-56 -8 112 146" aria-hidden="true" focusable="false">
      <path d={forme} fill="#2a221a" opacity="0.16" transform="translate(5 7)" />
      <path d={forme} fill="#F3EBD8" stroke="#2A221A" strokeWidth="2.6" strokeLinejoin="round" />
      <circle cx="0" cy="8" r="7.5" fill="#E9DEC6" stroke="#C8963E" strokeWidth="3" />
      <text x="0" y="52" textAnchor="middle" fontSize="15" fill="#1E1A16" style={{ fontFamily: "'SD Jost', sans-serif", fontWeight: 700, letterSpacing: "0.16em" }}>SOLDES</text>
      <line x1="-34" y1="62" x2="34" y2="62" stroke="#1E1A16" strokeWidth="1.4" />
      <text x="0" y="112" textAnchor="middle" fontSize="34" fill="#B3302A" textLength={remise >= 10 ? 84 : 66} lengthAdjust="spacingAndGlyphs">−{remise}%</text>
    </svg>
  );
}

/** Lien vers la boutique : lien affilié vérifié et suivi des clics identiques aux fiches du site. */
export function LienBoutique({ deal, source, className, children, zone = "bouton" }: { deal: Deal; source: string; className?: string; children: React.ReactNode; zone?: ZoneClic }) {
  return (
    <LienOffre offre={deal} emplacement={source} zone={zone} className={className}>
      {children}
    </LienOffre>
  );
}

/**
 * Fond gris clair d'une photo (lu dans ses quatre coins) : coefficient de luminosité qui le rend
 * blanc ; le fondu « multiply » le change ensuite en crème de la vitrine. Même principe que les
 * fiches du site (DealCard), avec un seuil un peu plus bas : la photo est posée sur l'étagère.
 */
export function eclatFond(img: HTMLImageElement, seuil = 226): number | null {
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
    if (ecart > 12 || px.some((p) => p[3] < 250)) return null;
    const plusSombre = Math.min(...moy);
    if (plusSombre >= 250 || plusSombre < seuil) return null;
    return Math.round((255 / plusSombre) * 1000) / 1000 + 0.01;
  } catch {
    return null;
  }
}

/** Photo servie par le proxy d'images du site (mêmes réglages que les fiches). */
export function imageProxy(url: string, w: number): string {
  const s = url.replace(/^https?:\/\//, "");
  return `https://wsrv.nl/?url=${encodeURIComponent(s)}&w=${w}&output=webp&q=88`;
}

/** Nom de boutique lisible : « Snipes EU » → « Snipes ». */
export function nomBoutique(m: string): string {
  return m.replace(/\s+(EU|FR|France|DE|UK)$/i, "").replace(/\s*\(.*\)$/, "").trim();
}

/** Textes de la campagne (français, anglais, espagnol). */
const TXT = {
  fr: {
    presente: "présente", soldes: "Soldes", hiver: "d'hiver", ete: "d'été",
    lancement: "Lancement dans", finDans: "Fin des soldes dans", j: "jours", h: "heures", m: "min", s: "s",
    voirPromos: "Voir les promotions actuelles", decouvrir: "Découvrir la sélection", alerte: "Activer l'alerte soldes",
    voirSoldes: "Voir les offres soldées", meilleures: "Découvrir les meilleures affaires", derniereChance: "Dernière chance : voir les soldes",
    decouvrirSoldes: "Découvrir les soldes", toutes: "Voir toutes les offres",
    demarques: "Démarques mises à jour chaque nuit", offres: "offres", boutiques: "boutiques partenaires", actualisees: "actualisées chaque nuit",
    chez: "chez", voirChez: "Voir l'offre chez", voir: "Voir l'offre", vitrine: "La vitrine des soldes", vitrineAvant: "La vitrine Goldeals",
    vitrineSous: "Une sélection de sneakers, vêtements et accessoires parmi les offres du jour.",
    jusqua: "Soldes jusqu'à", promosJusqua: "Promos du moment jusqu'à", toutVoir: "Voir toutes les offres",
    devise: "On déniche. Vous cliquez.", annonceAvant: "Soldes d'hiver : {date}, 8 h", annoncePendant: "Soldes d'hiver jusqu'au {date}", annonceFin: "Derniers jours : fin des soldes le {date}",
    precedent: "Offres précédentes", suivant: "Offres suivantes", page: "Page", ajouterFavori: "Ajouter aux favoris", envoyerAmi: "Envoyer ce bon plan à un ami", retirerFavori: "Retirer des favoris",
    fortes: "Les plus fortes réductions", fortesSous: "Remises vérifiées par la boutique partenaire, de la plus forte à la plus faible.",
  },
  en: {
    presente: "presents", soldes: "Sale", hiver: "winter", ete: "summer",
    lancement: "Starts in", finDans: "Sale ends in", j: "days", h: "hours", m: "min", s: "s",
    voirPromos: "See current deals", decouvrir: "Discover the selection", alerte: "Get the sale alert",
    voirSoldes: "See sale offers", meilleures: "Discover the best deals", derniereChance: "Last chance: see the sale",
    decouvrirSoldes: "Discover the sale", toutes: "See all deals",
    demarques: "Markdowns updated every night", offres: "offers", boutiques: "partner shops", actualisees: "updated every night",
    chez: "at", voirChez: "See the offer at", voir: "See the offer", vitrine: "The sale window", vitrineAvant: "The Goldeals window",
    vitrineSous: "Sneakers, clothing and accessories picked from today's offers.",
    jusqua: "Sale up to", promosJusqua: "Current deals up to", toutVoir: "See all offers",
    devise: "We find. You click.", annonceAvant: "Winter sale: {date}, 8 am", annoncePendant: "Winter sale until {date}", annonceFin: "Last days: sale ends {date}",
    precedent: "Previous offers", suivant: "Next offers", page: "Page", ajouterFavori: "Add to favourites", envoyerAmi: "Send this deal to a friend", retirerFavori: "Remove from favourites",
    fortes: "Biggest discounts", fortesSous: "Discounts verified by the partner shop, biggest first.",
  },
  es: {
    presente: "presenta", soldes: "Rebajas", hiver: "de invierno", ete: "de verano",
    lancement: "Empiezan en", finDans: "Terminan en", j: "días", h: "horas", m: "min", s: "s",
    voirPromos: "Ver las promociones actuales", decouvrir: "Descubrir la selección", alerte: "Activar la alerta de rebajas",
    voirSoldes: "Ver las ofertas rebajadas", meilleures: "Descubrir las mejores ofertas", derniereChance: "Última oportunidad: ver las rebajas",
    decouvrirSoldes: "Descubrir las rebajas", toutes: "Ver todas las ofertas",
    demarques: "Rebajas actualizadas cada noche", offres: "ofertas", boutiques: "tiendas asociadas", actualisees: "actualizadas cada noche",
    chez: "en", voirChez: "Ver la oferta en", voir: "Ver la oferta", vitrine: "El escaparate de rebajas", vitrineAvant: "El escaparate Goldeals",
    vitrineSous: "Zapatillas, ropa y accesorios elegidos entre las ofertas del día.",
    jusqua: "Rebajas hasta", promosJusqua: "Promociones hasta", toutVoir: "Ver todas las ofertas",
    devise: "Nosotros buscamos. Usted hace clic.", annonceAvant: "Rebajas de invierno: {date}, 8 h", annoncePendant: "Rebajas de invierno hasta el {date}", annonceFin: "Últimos días: terminan el {date}",
    precedent: "Ofertas anteriores", suivant: "Ofertas siguientes", page: "Página", ajouterFavori: "Añadir a favoritos", envoyerAmi: "Enviar esta oferta a un amigo", retirerFavori: "Quitar de favoritos",
    fortes: "Los mayores descuentos", fortesSous: "Descuentos verificados por la tienda asociada, del mayor al menor.",
  },
};
export type TexteSoldes = typeof TXT.fr;
export const textesSoldes = (lang: Lang): TexteSoldes => TXT[lang] || TXT.fr;

const fmt = { fr: "fr-FR", en: "en-GB", es: "es-ES" } as const;
export function dateLongue(d: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(fmt[lang] || "fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).format(d);
}

/**
 * Favori + « Envoyer ce bon plan » dans le style de la vitrine des soldes (02/01/2027).
 * `partageSeul` : le favori existe déjà ailleurs sur la carte.
 */
export function OutilsOffre({ deal, emplacement, t, partageSeul = false, className = "sd-outils" }: { deal: Deal; emplacement: string; t: TexteSoldes; partageSeul?: boolean; className?: string }) {
  const { toggle, isFav } = useFavorites();
  const fav = isFav(deal.id);
  return (
    <div className={className}>
      {!partageSeul && (
        <button type="button" className="sd-outil" aria-pressed={fav} aria-label={fav ? t.retirerFavori : t.ajouterFavori} onClick={() => toggle(deal.id)}>
          <Heart width={18} height={18} strokeWidth={2} fill={fav ? "currentColor" : "none"} />
        </button>
      )}
      <PartageOffre offre={deal} emplacement={emplacement} declencheur={(ouvrir) => (
        <button type="button" className="sd-outil" aria-label={t.envoyerAmi} onClick={ouvrir}>
          <Send width={17} height={17} strokeWidth={2} />
        </button>
      )} />
    </div>
  );
}
