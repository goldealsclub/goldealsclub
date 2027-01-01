import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SEOHead from "@/components/SEOHead";
import { CarteOffre } from "@/components/PremiumBrandPage";
import { SITE } from "@/lib/seo-text.js";
import { MARQUES_PREMIUM, useOffresPremium } from "@/lib/premium";

/**
 * Espace Luxe (BROUILLON, préversion seulement) : page d'entrée qui regroupe les maisons
 * partenaires et la sélection premium (/premium.json). Non liée dans le menu, noindex.
 * Les maisons dont la page n'est pas encore validée ne sont pas cliquables.
 */
const MAISONS_A_VENIR = [
  { nom: "LN-CC", site: "ln-cc.com" },
  { nom: "Off-White", site: "off---white.com" },
  { nom: "Palm Angels", site: "palmangels.com" },
  { nom: "Stuart Weitzman", site: "stuartweitzman.com" },
  { nom: "Scarosso", site: "scarosso.com" },
  { nom: "Brooks Brothers", site: "brooksbrothers.com" },
];

/**
 * Marques de sport et de prêt-à-porter vendues par les multimarques de luxe (Giglio…) :
 * déjà présentes dans le reste du site, elles ne s'affichent pas dans la vitrine Luxe.
 */
const HORS_LUXE = new Set(
  ["adidas", "veja", "new balance", "salomon", "vans", "mizuno", "reebok", "saucony", "hoka", "rains", "the north face", "nike", "puma", "asics", "converse", "jordan"],
);
export const estLuxe = (marque?: string) => !HORS_LUXE.has((marque || "").trim().toLowerCase());

/** En-tête propre à la vitrine Luxe : aucune boutique partenaire ni marque du site courant. */
const EnTeteLuxe = () => (
  <header className="border-b border-foreground/10">
    <div className="container mx-auto px-4 h-16 md:h-20 flex items-center justify-between">
      <Link to="/luxe" aria-label="Goldeals Club, espace Luxe" className="flex items-center gap-3">
        <span className="font-display text-sm md:text-base tracking-[0.3em] uppercase text-foreground">Goldeals Club</span>
        <span aria-hidden="true" className="h-5 w-px bg-foreground/20" />
        <span className="font-display text-[10px] md:text-xs uppercase tracking-[0.35em] text-foreground/70">Luxe</span>
      </Link>
      <Link to="/" className="font-display text-[10px] uppercase tracking-[0.25em] text-foreground/50 hover:text-foreground transition-colors py-3">
        Retour au site
      </Link>
    </div>
  </header>
);

/** Pied de page propre à la vitrine Luxe : seulement les informations légales. */
const PiedLuxe = () => (
  <footer className="border-t border-foreground/10 mt-16">
    <nav aria-label="Informations légales" className="container mx-auto px-4 py-8 flex flex-wrap justify-center gap-x-6 gap-y-2">
      {[
        ["/about", "À propos"],
        ["/contact", "Contact"],
        ["/privacy", "Confidentialité"],
        ["/privacy#cookies", "Cookies"],
        ["/terms", "Conditions"],
        ["/mentions-legales", "Mentions légales"],
      ].map(([to, label]) => (
        <Link key={to} to={to} className="font-body text-[11px] text-foreground/50 hover:text-foreground transition-colors py-2">
          {label}
        </Link>
      ))}
    </nav>
    <p className="pb-8 text-center font-body text-[11px] text-foreground/40">© {new Date().getFullYear()} Goldeals Club</p>
  </footer>
);

const CATEGORIES: Record<string, string> = {
  sneakers: "Sneakers",
  hoodies: "Pulls & sweats",
  vestes: "Vestes",
  "t-shirts": "T-shirts",
};

const Filtre = ({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    className={`font-display text-[10px] uppercase tracking-[0.25em] py-2 transition-colors ${
      actif ? "text-foreground border-b border-foreground" : "text-foreground/40 hover:text-foreground/70"
    }`}
  >
    {children}
  </button>
);

const LuxePage = () => {
  const { offres: toutes, chargement } = useOffresPremium();
  const offres = useMemo(() => toutes.filter((o) => estLuxe(o.brand)), [toutes]);
  const [genre, setGenre] = useState("");
  const [categorie, setCategorie] = useState("");
  const [creatrice, setCreatrice] = useState("");

  const parMaison = useMemo(() => {
    const n: Record<string, number> = {};
    offres.forEach((o) => (n[o.premium] = (n[o.premium] || 0) + 1));
    return n;
  }, [offres]);

  const createurs = useMemo(() => {
    const n: Record<string, number> = {};
    offres.forEach((o) => o.brand && (n[o.brand] = (n[o.brand] || 0) + 1));
    return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([b]) => b);
  }, [offres]);

  const genres = useMemo(() => [...new Set(offres.map((o) => o.gender_label).filter(Boolean))] as string[], [offres]);
  const categories = useMemo(() => [...new Set(offres.map((o) => o.category).filter((c) => CATEGORIES[c]))], [offres]);

  const visibles = offres.filter(
    (o) =>
      (!genre || o.gender_label === genre) &&
      (!categorie || o.category === categorie) &&
      (!creatrice || o.brand === creatrice),
  );

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Espace Luxe : les maisons partenaires | Goldeals Club"
        description="Les démarques officielles des maisons de luxe partenaires de Goldeals Club, avec les prix et les visuels des boutiques officielles."
        canonical={`${SITE}/luxe`}
        noindex
      />
      <EnTeteLuxe />
      <div className="container mx-auto px-4 py-14 md:py-20">
        <div className="text-center max-w-2xl mx-auto">
          <p className="font-display text-[10px] uppercase tracking-[0.35em] text-foreground/40">Espace Luxe</p>
          <h1 className="mt-4 font-display text-4xl md:text-5xl tracking-[0.2em]">Les maisons</h1>
          <p className="mt-5 font-body text-sm text-foreground/60 leading-relaxed">
            Les démarques officielles de nos maisons partenaires, avec les prix et les visuels de leurs boutiques,
            mis à jour chaque nuit. L'achat se fait directement sur le site de la maison.
          </p>
        </div>

        <section aria-labelledby="maisons" className="mt-14">
          <h2 id="maisons" className="sr-only">Maisons partenaires</h2>
          <ul className="grid grid-cols-2 md:grid-cols-5 gap-px bg-foreground/8">
            {MARQUES_PREMIUM.map((m) => {
              const n = parMaison[m.slug] || 0;
              return (
                <li key={m.slug} className="bg-background px-4 py-8 text-center">
                  <p className="font-display text-sm md:text-base tracking-[0.2em] uppercase">{m.nom}</p>
                  <p className="mt-2 font-body text-[11px] text-foreground/45">
                    {n > 0 ? `${n} pièce${n > 1 ? "s" : ""}` : "Dès les soldes"}
                  </p>
                </li>
              );
            })}
            {MAISONS_A_VENIR.map((m) => (
              <li key={m.nom} className="bg-background px-4 py-8 text-center">
                <p className="font-display text-sm md:text-base tracking-[0.2em] uppercase text-foreground/70">{m.nom}</p>
                <p className="mt-2 font-body text-[11px] text-foreground/45">Bientôt</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="selection" className="mt-16">
          <h2 id="selection" className="text-center font-display text-xl md:text-2xl tracking-[0.2em] uppercase">
            La sélection
          </h2>

          {offres.length > 0 && (
            <div className="mt-8 flex flex-col items-center gap-3">
              <div className="flex flex-wrap justify-center gap-x-6">
                <Filtre actif={!genre} onClick={() => setGenre("")}>Tout</Filtre>
                {genres.map((g) => (
                  <Filtre key={g} actif={genre === g} onClick={() => setGenre(g)}>{g}</Filtre>
                ))}
                <span aria-hidden="true" className="w-px bg-foreground/15 my-2" />
                <Filtre actif={!categorie} onClick={() => setCategorie("")}>Toutes catégories</Filtre>
                {categories.map((c) => (
                  <Filtre key={c} actif={categorie === c} onClick={() => setCategorie(c)}>{CATEGORIES[c]}</Filtre>
                ))}
              </div>
              <div className="flex max-w-full gap-x-5 overflow-x-auto whitespace-nowrap px-2 md:flex-wrap md:justify-center md:overflow-visible">
                <Filtre actif={!creatrice} onClick={() => setCreatrice("")}>Tous les créateurs</Filtre>
                {createurs.map((b) => (
                  <Filtre key={b} actif={creatrice === b} onClick={() => setCreatrice(b)}>{b}</Filtre>
                ))}
              </div>
            </div>
          )}

          <div className="mt-10">
            {chargement ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="bg-background aspect-[3/5] animate-pulse" />
                ))}
              </div>
            ) : visibles.length > 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
                {visibles.map((o) => {
                  const m = MARQUES_PREMIUM.find((x) => x.slug === o.premium);
                  return m ? <CarteOffre key={o.id} o={o} marque={m} /> : null;
                })}
              </div>
            ) : (
              <p className="text-center font-body text-sm text-foreground/50 py-16">La sélection arrive très bientôt.</p>
            )}
          </div>
        </section>

        <p className="mt-12 text-center font-body text-[11px] text-foreground/40">
          Goldeals Club est partenaire de ces maisons : nous pouvons percevoir une commission sur les achats effectués via ces liens, sans surcoût pour vous.
        </p>
      </div>
      <PiedLuxe />
    </div>
  );
};

export default LuxePage;
