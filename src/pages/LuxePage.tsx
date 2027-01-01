import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "@fontsource/playfair-display/latin-400.css";
import "@fontsource/playfair-display/latin-400-italic.css";
import SEOHead from "@/components/SEOHead";
import { buildAwinUrl, trackOutboundClick } from "@/lib/track-click";
import { trackEvent } from "@/lib/track-event";
import { formatPrice, SITE } from "@/lib/seo-text.js";
import { MARQUES_PREMIUM, useOffresPremium, type OffrePremium } from "@/lib/premium";

/**
 * Espace Luxe (BROUILLON, préversion seulement) : vitrine à part, d'après la maquette
 * de décembre (bandeau noir, titres Playfair, touches de doré). Aucun élément du site
 * courant : ni boutiques partenaires, ni marques de sport, ni menu des bons plans.
 * Non liée dans le menu, noindex.
 */

const OR = "#C9A876";
const OR_FONCE = "#8C6A3C";
const NOIR = "#0D0D0D";
const IVOIRE = "#F8F5F0";
const SABLE = "#EFEAE2";
const serif = { fontFamily: "'Playfair Display', Georgia, serif" } as const;

/**
 * Marques de sport et de prêt-à-porter vendues aussi par les multimarques de luxe (Giglio…) :
 * déjà présentes dans le reste du site, elles ne s'affichent pas dans la vitrine Luxe.
 */
const HORS_LUXE = new Set([
  "adidas", "veja", "new balance", "salomon", "vans", "mizuno", "reebok", "saucony", "hoka",
  "rains", "the north face", "nike", "puma", "asics", "converse", "jordan",
]);
export const estLuxe = (marque?: string) => !HORS_LUXE.has((marque || "").trim().toLowerCase());

/** Maisons partenaires acceptées dont les pages arrivent (The Level Group, Partnerize). */
const MAISONS_A_VENIR = ["LN-CC", "Off-White", "Palm Angels", "Stuart Weitzman", "Scarosso", "Brooks Brothers"];

const RUBRIQUES: { id: string; label: string }[] = [
  { id: "", label: "Sélection" },
  { id: "sneakers", label: "Chaussures" },
  { id: "vestes", label: "Vestes & manteaux" },
  { id: "hoodies", label: "Maille & sweats" },
];

const TRIS = {
  maison: "Maison A–Z",
  "prix-croissant": "Prix croissant",
  "prix-decroissant": "Prix décroissant",
} as const;
type Tri = keyof typeof TRIS;

const ENGAGEMENTS = [
  ["Un espace séparé", "Jamais mélangé aux offres grand public, ni à nos vidéos et publicités sans accord écrit de la maison."],
  ["Promotions officielles", "Uniquement les soldes et ventes privées annoncées par la maison ou les boutiques partenaires."],
  ["Photos et prix officiels", "Issus du flux officiel, mis à jour chaque nuit. Ni badges, ni flammes, ni compte à rebours."],
  ["Vente sur la boutique", "Chaque lien mène à la boutique de la maison ou de la boutique partenaire, seul vendeur."],
];

const vendeur = (o: OffrePremium) => MARQUES_PREMIUM.find((m) => m.slug === o.premium);

const Carte = ({ o }: { o: OffrePremium }) => {
  const [image, setImage] = useState(true);
  const lien = o.affiliate_url || o.product_url;
  const m = vendeur(o);
  const barre = o.original_price && o.sale_price && o.original_price > o.sale_price;
  const boutiqueOfficielle = m && (o.brand || "").toLowerCase() === m.nom.toLowerCase();
  return (
    <a
      href={buildAwinUrl(lien, o.id)}
      target="_blank"
      rel="sponsored noopener noreferrer"
      onClick={() => {
        trackOutboundClick(o.id, lien);
        trackEvent("merchant_redirect", { dealId: o.id, metadata: { merchant: o.merchant, source: "luxe" } });
      }}
      className="group flex flex-col gap-2"
    >
      <div className="mb-2 aspect-[3/4] flex items-center justify-center overflow-hidden" style={{ background: SABLE }}>
        {image && o.image_url ? (
          <img
            src={o.image_url}
            alt={o.title}
            loading="lazy"
            onError={() => setImage(false)}
            className="h-full w-full object-contain mix-blend-multiply transition-transform duration-700 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="text-xs text-[#6E675D]">{o.brand}</span>
        )}
      </div>
      <span className="text-[11px] md:text-xs font-semibold uppercase tracking-[0.2em] text-[#141414]">{o.brand}</span>
      <span className="text-[13px] md:text-sm font-light leading-snug text-[#3A3631] line-clamp-2">{o.title}</span>
      <span className="text-[13px] md:text-sm text-[#141414]">
        {o.sale_price != null && <span className="font-medium">{formatPrice(o.sale_price, o.currency || "EUR")}</span>}
        {barre && (
          <span className="ml-2 line-through text-[#6E675D]">{formatPrice(o.original_price, o.currency || "EUR")}</span>
        )}
      </span>
      {m && (
        <span className="text-[10px] md:text-[11px] uppercase tracking-[0.14em]" style={{ color: OR_FONCE }}>
          {boutiqueOfficielle ? "Boutique officielle" : `Vendu par ${m.nom}`}
        </span>
      )}
    </a>
  );
};

const LuxePage = () => {
  const { offres: toutes, chargement } = useOffresPremium();
  const offres = useMemo(() => toutes.filter((o) => estLuxe(o.brand)), [toutes]);
  const [rubrique, setRubrique] = useState("");
  const [genre, setGenre] = useState("");
  const [tri, setTri] = useState<Tri>("maison");
  const selection = useRef<HTMLElement>(null);

  const rubriques = RUBRIQUES.filter((r) => !r.id || offres.some((o) => o.category === r.id));
  const genres = useMemo(() => [...new Set(offres.map((o) => o.gender_label).filter(Boolean))] as string[], [offres]);

  const visibles = useMemo(() => {
    const liste = offres.filter((o) => (!rubrique || o.category === rubrique) && (!genre || o.gender_label === genre));
    const prix = (o: OffrePremium) => o.sale_price ?? Infinity;
    return [...liste].sort((a, b) =>
      tri === "maison"
        ? (a.brand || "").localeCompare(b.brand || "", "fr") || prix(a) - prix(b)
        : tri === "prix-croissant"
          ? prix(a) - prix(b)
          : prix(b) - prix(a),
    );
  }, [offres, rubrique, genre, tri]);

  /** Les quatre pièces du visuel d'ouverture : une par créateur, les prix officiels les plus élevés. */
  const vitrine = useMemo(() => {
    const vues = new Set<string>();
    return [...offres]
      .filter((o) => o.image_url)
      .sort((a, b) => (b.original_price || 0) - (a.original_price || 0))
      .filter((o) => (vues.has(o.brand) ? false : (vues.add(o.brand), true)))
      .slice(0, 4);
  }, [offres]);

  const createurs = useMemo(() => {
    const n: Record<string, number> = {};
    offres.forEach((o) => o.brand && (n[o.brand] = (n[o.brand] || 0) + 1));
    return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([b]) => b);
  }, [offres]);

  const aller = (id: string) => {
    setRubrique(id);
    selection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const maisons = [...MARQUES_PREMIUM.filter((m) => m.slug !== "giglio").map((m) => m.nom), ...MAISONS_A_VENIR];

  return (
    <div className="min-h-screen font-body text-[#141414]" style={{ background: IVOIRE }}>
      <SEOHead
        title="Espace Luxe : les soldes officielles des maisons | Goldeals Club"
        description="Les soldes officielles des maisons de luxe partenaires de Goldeals Club, avec les photos et les prix des boutiques officielles."
        canonical={`${SITE}/luxe`}
        noindex
      />

      <div
        className="text-center text-[10px] md:text-[11px] uppercase tracking-[0.22em] md:tracking-[0.28em] px-4 py-[11px] border-b border-[#2A2520]"
        style={{ background: NOIR, color: OR }}
      >
        Uniquement les soldes officielles des maisons et de leurs boutiques partenaires
      </div>

      <header style={{ background: NOIR, color: IVOIRE }}>
        <div className="max-w-[1360px] mx-auto px-5 md:px-10 pt-6 md:pt-7 grid grid-cols-[1fr_auto_1fr] items-center">
          <span />
          <Link to="/luxe" className="justify-self-center text-center leading-none" aria-label="Goldeals Club Luxe">
            <span className="block text-xl md:text-[28px] tracking-[0.18em] uppercase" style={serif}>Goldeals Club</span>
            <span className="block mt-2 text-[9px] md:text-[10px] tracking-[0.5em] uppercase" style={{ color: OR }}>Luxe</span>
          </Link>
          <Link
            to="/"
            className="justify-self-end text-[10px] md:text-xs uppercase tracking-[0.16em] text-[#BDB5A8] hover:text-[#C9A876] transition-colors py-3"
          >
            <span className="hidden md:inline">Retour aux bons plans</span>
            <span className="md:hidden">Retour</span>
          </Link>
        </div>
        <nav aria-label="Rubriques Luxe" className="max-w-[1360px] mx-auto px-5 md:px-10 pt-6 pb-4 md:pb-5">
          <ul className="flex md:justify-center gap-7 md:gap-11 overflow-x-auto whitespace-nowrap text-[11px] md:text-xs uppercase tracking-[0.22em]">
            {rubriques.map((r) => (
              <li key={r.id || "tout"}>
                <button
                  type="button"
                  onClick={() => aller(r.id)}
                  className="py-2 uppercase tracking-[0.22em] transition-colors hover:text-[#C9A876]"
                  style={rubrique === r.id ? { color: OR, borderBottom: `1px solid ${OR}` } : undefined}
                >
                  {r.label}
                </button>
              </li>
            ))}
            <li>
              <a href="#maisons" className="inline-block py-2 transition-colors hover:text-[#C9A876]">Les maisons</a>
            </li>
          </ul>
        </nav>
        <div className="h-px" style={{ background: `linear-gradient(90deg, transparent, ${OR} 20%, ${OR} 80%, transparent)` }} />
      </header>

      <section className="flex flex-col lg:flex-row" style={{ background: NOIR, color: IVOIRE }}>
        <div className="lg:flex-1 px-6 py-14 md:px-[72px] md:py-24 flex flex-col justify-center gap-6 md:gap-7">
          <p className="m-0 text-[11px] uppercase tracking-[0.34em]" style={{ color: OR }}>Goldeals Club · Luxe</p>
          <h1 className="m-0 font-normal normal-case tracking-normal text-[42px] leading-[1.08] md:text-[68px] md:leading-[1.05]" style={serif}>
            Les soldes officielles
            <br />
            <span className="italic" style={{ color: OR }}>des maisons</span>
          </h1>
          <p className="m-0 text-[15px] md:text-base leading-[1.8] text-[#BDB5A8] max-w-[460px]">
            Une sélection à part, séparée des bons plans grand public. Seulement les prix réduits annoncés par les
            boutiques officielles et leurs boutiques partenaires, avec leurs photos et leurs prix.
          </p>
          <button
            type="button"
            onClick={() => aller("")}
            className="self-start uppercase border px-8 py-4 text-[11px] md:text-xs uppercase tracking-[0.26em] transition-colors hover:bg-[#C9A876] hover:text-[#0D0D0D]"
            style={{ borderColor: OR, color: OR }}
          >
            Découvrir la sélection
          </button>
        </div>
        <div className="lg:flex-1 grid grid-cols-2 grid-rows-2 gap-px bg-[#2A2520] h-[440px] md:h-[560px] lg:h-[640px] overflow-hidden">
          {(vitrine.length ? vitrine : Array.from({ length: 4 }, () => null)).map((o, i) => (
            <div key={o?.id || i} className="min-h-0 overflow-hidden" style={{ background: SABLE }}>
              {o && <img src={o.image_url} alt={o.title} className="h-full w-full object-cover object-top" />}
            </div>
          ))}
        </div>
      </section>

      <section id="maisons" className="max-w-[1360px] mx-auto px-6 md:px-10 pt-16 pb-14 md:pt-[72px] md:pb-16 flex flex-col items-center gap-5 text-center scroll-mt-4">
        <p className="m-0 text-[11px] uppercase tracking-[0.34em]" style={{ color: OR_FONCE }}>Les maisons</p>
        <p className="m-0 text-xl md:text-[26px] leading-[1.7] max-w-[1100px]" style={serif}>
          {maisons.map((n, i) => (
            <span key={n}>
              {i > 0 && <span style={{ color: OR }}> · </span>}
              {n}
            </span>
          ))}
        </p>
        {createurs.length > 0 && (
          <p className="m-0 text-[13px] leading-relaxed text-[#5E5850] max-w-[900px]">
            Chez notre boutique partenaire Giglio : {createurs.join(", ")}…
          </p>
        )}
      </section>

      <section
        ref={selection}
        aria-labelledby="titre-selection"
        className="border-t border-[#E3DCD1] max-w-[1360px] mx-auto px-5 md:px-10 pt-12 md:pt-14 scroll-mt-4"
      >
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <h2 id="titre-selection" className="m-0 font-normal normal-case tracking-normal text-[32px] md:text-[40px]" style={serif}>La sélection</h2>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-3 text-[11px] md:text-xs uppercase tracking-[0.2em]">
            {["", ...genres].map((g) => (
              <button
                key={g || "tous"}
                type="button"
                onClick={() => setGenre(g)}
                className="py-2 uppercase tracking-[0.2em] transition-colors"
                style={genre === g ? { borderBottom: "1px solid #141414" } : { color: "#5E5850" }}
              >
                {g || "Tout"}
              </button>
            ))}
            <label className="flex items-center gap-2 text-[#5E5850]">
              Trier
              <select
                value={tri}
                onChange={(e) => setTri(e.target.value as Tri)}
                className="bg-transparent border-b border-[#C9BFAF] py-1 text-[11px] md:text-xs uppercase tracking-[0.16em] text-[#141414] focus:outline-none"
              >
                {Object.entries(TRIS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="pt-10 pb-20 md:pb-24">
          {chargement ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-10">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="aspect-[3/4] animate-pulse" style={{ background: SABLE }} />
              ))}
            </div>
          ) : visibles.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-10 md:gap-y-14">
              {visibles.map((o) => (
                <Carte key={o.id} o={o} />
              ))}
            </div>
          ) : (
            <p className="text-center text-sm text-[#5E5850] py-16">La sélection arrive avec les soldes.</p>
          )}
        </div>
      </section>

      <section className="flex flex-col lg:flex-row" style={{ background: SABLE }}>
        <div className="lg:flex-1 grid grid-cols-2 gap-px bg-[#E3DCD1] h-[360px] lg:h-auto lg:min-h-[560px] overflow-hidden">
          {vitrine.slice(2, 4).map((o) => (
            <div key={o.id} className="min-h-0 overflow-hidden" style={{ background: "#E8E2D8" }}>
              <img src={o.image_url} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
            </div>
          ))}
        </div>
        <div className="lg:flex-1 px-6 py-14 md:px-[72px] md:py-[88px] flex flex-col justify-center gap-6">
          <p className="m-0 text-[11px] uppercase tracking-[0.34em]" style={{ color: OR_FONCE }}>Notre démarche</p>
          <h2 className="m-0 font-normal normal-case tracking-normal text-[32px] md:text-[44px] leading-[1.15]" style={serif}>
            Le luxe, présenté
            <br />
            comme il se doit
          </h2>
          <p className="m-0 text-[15px] leading-[1.8] text-[#4A453E] max-w-[480px]">
            Chaque pièce est choisie dans les soldes et ventes privées officielles, présentée avec les photos de la
            maison et vendue sur sa boutique ou chez une boutique partenaire. Pas de codes promo, pas de cashback, pas
            de surenchère.
          </p>
        </div>
      </section>

      <section style={{ background: NOIR, color: IVOIRE }}>
        <div className="max-w-[1360px] mx-auto px-6 md:px-10 py-16 md:py-[88px] flex flex-col gap-12">
          <h2 className="m-0 font-normal normal-case tracking-normal text-[28px] md:text-[40px] text-center" style={serif}>Nos engagements envers les maisons</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
            {ENGAGEMENTS.map(([titre, texte], i) => (
              <div key={titre} className="flex flex-col gap-3.5 pt-5 border-t" style={{ borderColor: OR }}>
                <span className="text-[30px]" style={{ ...serif, color: OR }}>0{i + 1}</span>
                <p className="m-0 text-sm uppercase tracking-[0.14em]">{titre}</p>
                <p className="m-0 text-sm leading-[1.75] text-[#BDB5A8]">{texte}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#2A2520]" style={{ background: NOIR, color: "#BDB5A8" }}>
        <div className="max-w-[1360px] mx-auto px-6 md:px-10 pt-12 pb-14 flex flex-col items-center gap-5 text-center">
          <span className="text-lg tracking-[0.18em] uppercase text-[#F8F5F0]" style={serif}>Goldeals Club</span>
          <nav aria-label="Informations légales" className="flex flex-wrap justify-center gap-x-8 gap-y-1 text-[11px] uppercase tracking-[0.2em]">
            {[
              ["/about", "À propos"],
              ["/contact", "Contact"],
              ["/privacy", "Confidentialité"],
              ["/privacy#cookies", "Cookies"],
              ["/mentions-legales", "Mentions légales"],
            ].map(([to, label]) => (
              <Link key={to} to={to} className="py-2 hover:text-[#C9A876] transition-colors">{label}</Link>
            ))}
          </nav>
          <p className="m-0 text-xs leading-[1.7]">
            Goldeals Club est édité par Goldy Consulting SAS, Le Perreux-sur-Marne.
            <br />
            Liens affiliés : nous touchons une commission sur les ventes, sans surcoût pour vous.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default LuxePage;
