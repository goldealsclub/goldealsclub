// Pages « Idées cadeaux » (/cadeaux…) et « Soldes » (/soldes…) : sélections thématiques
// du catalogue, définies dans src/lib/selections.js (mêmes textes que les pages
// pré-générées pour Google et Bing).
import { Link, useLocation } from "react-router-dom";
import { useMemo } from "react";
import { useGender } from "@/lib/gender-context";
import DealCard from "@/components/DealCard";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import DealFiltersSkeleton from "@/components/DealFiltersSkeleton";
import DealFilters from "@/components/DealFilters";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import AlertesBonsPlans from "@/components/AlertesBonsPlans";
import AlerteSoldes from "@/components/AlerteSoldes";
import { usePopulaires, libelleInteret } from "@/hooks/use-populaires";
import { Gift, Truck } from "lucide-react";
import NotFound from "@/pages/NotFound";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import { SITE } from "@/lib/seo-text.js";
import {
  SELECTIONS, selectionParChemin, offresSelection, nomSelection, titreSelection, descriptionSelection, introSelection,
  saisonNoel, jourParis,
} from "@/lib/selections.js";
import type { Deal } from "@/lib/data";
import { faqSoldes, faqJsonLd } from "@/lib/guide-soldes.js";
import { useCampagne } from "@/lib/campagne";
import PubSoldes from "@/components/soldes/PubSoldes";
import AnnonceSoldes from "@/components/soldes/AnnonceSoldes";
import { useAnimationOuverture } from "@/components/soldes/Devanture";
import { useCatalogueSoldes } from "@/lib/catalogue-soldes";

// Données structurées FAQ de /soldes (calculées une fois au chargement : pas de nouvel objet à chaque rendu).
const FAQ_SOLDES_LD = faqJsonLd(faqSoldes());

const chip = (actif: boolean) =>
  `text-[10px] font-display uppercase tracking-wider px-4 py-2 border transition-colors ${
    actif
      ? "bg-primary text-primary-foreground border-primary"
      : "border-foreground/15 text-foreground/75 hover:text-foreground hover:border-foreground/30"
  }`;

const SelectionPage = () => {
  const { pathname } = useLocation();
  const selection = selectionParChemin(pathname);
  // Toutes les offres, sans le filtre de genre de l'en-tête : « Idées cadeaux pour femme »
  // doit montrer les offres femme même si le visiteur a choisi « Homme » ailleurs.
  const { allDeals, loading: chargementCatalogue } = useGender();
  // Pendant les soldes, /soldes commence par la suite de la publicité (« Vus dans notre pub »).
  const campagne = useCampagne();
  const suitePub = selection?.chemin === "/soldes" && campagne && campagne.phase !== "avant";
  // Avant le 6 janvier 8 h, toute la rubrique Soldes devient une page d'annonce (aucune offre soldée avant l'heure).
  const [ouverture, finOuverture] = useAnimationOuverture(campagne);
  // Le 6 janvier dès 8 h : aucune offre soldée tant que le catalogue d'après l'ouverture n'est pas publié
  // et chargé (même contrôle que l'alerte e-mail). En attendant, la boutique ouverte « Les offres arrivent… ».
  const etatCatalogue = useCatalogueSoldes(!!(selection?.groupe === "soldes" && campagne && campagne.phase !== "avant"), chargementCatalogue);
  const attenteCatalogue = etatCatalogue === "attente" || etatCatalogue === "retard" ? etatCatalogue : undefined;
  const annonce = selection?.groupe === "soldes" && campagne && (campagne.phase === "avant" || ouverture || !!attenteCatalogue);
  // Vérification en cours (quelques dixièmes de seconde) : comme un chargement, aucun prix affiché.
  const loading = chargementCatalogue || etatCatalogue === "verification";

  const offres = useMemo<Deal[]>(
    () => (selection ? (offresSelection(selection, allDeals) as Deal[]) : []),
    [selection, allDeals],
  );
  useLoadVotes(useMemo(() => offres.slice(0, 50).map((d) => d.id), [offres]));

  // Intérêt réel des visiteurs (clics vers la boutique sur 7 jours) : les offres que les
  // gens regardent vraiment passent en tête, avec leur vrai compteur.
  const populaires = usePopulaires();
  const plusVues = useMemo(
    () => offres.filter((d) => libelleInteret(populaires.get(d.id)))
      .sort((a, b) => (populaires.get(b.id)!.clics - populaires.get(a.id)!.clics))
      .slice(0, 6),
    [offres, populaires],
  );
  const grille = useMemo(() => {
    if (plusVues.length < 3) return offres;
    const ids = new Set(plusVues.map((d) => d.id));
    return offres.filter((d) => !ids.has(d.id));
  }, [offres, plusVues]);

  // Paliers de budget, avec le nombre réel d'idées dans chacun.
  const paliers = useMemo(
    () => SELECTIONS.filter((s) => s.groupe === "cadeaux" && s.chemin.includes("moins-de-"))
      .map((s) => ({ s, n: allDeals.filter((d) => Number(d.sale_price) > 0 && s.filtre(d)).length }))
      .filter((p) => p.n > 0),
    [allDeals],
  );

  if (!selection) return <NotFound />;
  const voisines = SELECTIONS.filter((s) => s.groupe === selection.groupe);
  const autreGroupe = SELECTIONS.find((s) => s.groupe !== selection.groupe && !s.chemin.includes("/", 1));

  return (
    <div className="min-h-screen bg-background">
      {!loading && (
        <SEOHead
          title={titreSelection(selection)}
          description={descriptionSelection(selection, offres)}
          canonical={SITE + selection.chemin}
          jsonLd={selection.chemin === "/soldes" ? FAQ_SOLDES_LD : undefined}
        />
      )}
      <Header />
      {annonce && campagne ? (
        <>
          <AnnonceSoldes etat={campagne} ouverture={ouverture} onOuvert={finOuverture} attente={attenteCatalogue} guide={selection.chemin === "/soldes" ? <GuideSoldes /> : null} />
          <Footer />
        </>
      ) : null}
      {annonce ? null : <>
      {suitePub && campagne ? <div className="sd-apparition"><PubSoldes etat={campagne} deals={loading ? [] : allDeals} /></div> : null}
      <div className="container mx-auto px-4 py-12">
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-2">{nomSelection(selection)}</h1>
        {!loading && (
          <p className="font-body text-sm text-foreground/60 mb-6 max-w-2xl leading-relaxed">{introSelection(selection, offres)}</p>
        )}

        <div className="flex flex-wrap gap-2 mb-8">
          {voisines.map((s) => (
            <Link key={s.chemin} to={s.chemin} className={chip(s.chemin === selection.chemin)}>
              {s.court}
            </Link>
          ))}
          {autreGroupe && (
            <Link to={autreGroupe.chemin} className={chip(false)}>
              {autreGroupe.groupe === "soldes" ? "Soldes" : "Idées cadeaux"}
            </Link>
          )}
        </div>

        {selection.groupe === "cadeaux" && <RappelNoel />}

        {selection.groupe === "cadeaux" && !loading && paliers.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mb-8">
            {paliers.map(({ s, n }) => (
              <Link
                key={s.chemin}
                to={s.chemin}
                className={`border px-3 py-3 text-center transition-colors ${
                  s.chemin === selection.chemin ? "bg-primary text-primary-foreground border-primary" : "border-foreground/15 hover:border-foreground/40"
                }`}
              >
                <span className="block font-display text-sm md:text-base tracking-wider">{s.court}</span>
                <span className="block text-[10px] font-body opacity-60 mt-0.5">{n} idées</span>
              </Link>
            ))}
          </div>
        )}

        {selection.groupe === "soldes" ? <AlerteSoldes source="page_soldes" /> : <AlertesBonsPlans variant="page" />}

        {!loading && plusVues.length >= 3 && (
          <section className="mb-12">
            <h2 className="font-display text-lg tracking-wider mb-1">Les plus regardées cette semaine</h2>
            <p className="text-xs font-body text-foreground/50 mb-4">Classées selon les vrais clics des visiteurs vers les boutiques, sur les 7 derniers jours.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-foreground/8">
              {plusVues.map((deal) => (
                <div key={deal.id} className="bg-background flex flex-col">
                  <DealCard deal={deal} />
                  <p className="text-[10px] font-body text-foreground/60 px-4 py-2 border-t border-foreground/8">
                    🔥 {libelleInteret(populaires.get(deal.id))}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <div id="toutes-les-soldes" className="scroll-mt-24" />
        {loading ? (
          <>
            <DealFiltersSkeleton />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-foreground/8">
              {Array.from({ length: 12 }).map((_, i) => (
                <DealCardSkeleton key={i} />
              ))}
            </div>
          </>
        ) : (
          <DealFilters sourceDeals={grille}>
            {(filtered) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-foreground/8">
                {filtered.map((deal, i) => (
                  <DealCard key={deal.id} deal={deal} featured={i === 0} />
                ))}
              </div>
            )}
          </DealFilters>
        )}

        {selection.chemin === "/soldes" && <GuideSoldes />}
      </div>
      <Footer />
      </>}
    </div>
  );
};

/** Guide des soldes : questions fréquentes (mêmes textes que la page pré-générée pour Google). */
const GuideSoldes = () => (
  <section className="mt-16 max-w-3xl">
    <h2 className="font-display text-xl md:text-2xl tracking-wider mb-6">Guide des soldes</h2>
    <div className="divide-y divide-foreground/10 border-y border-foreground/10">
      {faqSoldes().map((x) => (
        <details key={x.q} className="group py-4">
          <summary className="cursor-pointer list-none flex items-start justify-between gap-4 font-display text-sm tracking-wide">
            {x.q}
            <span className="text-foreground/40 group-open:rotate-45 transition-transform" aria-hidden="true">+</span>
          </summary>
          <p className="text-sm font-body text-foreground/70 leading-relaxed mt-3">{x.r}</p>
        </details>
      ))}
    </div>
  </section>
);

/** Rappel honnête des délais de livraison avant Noël (du 1er novembre au 24 décembre). */
const RappelNoel = () => {
  if (!saisonNoel()) return null;
  const [a, m, j] = jourParis(new Date()).split("-").map(Number);
  const restants = Math.round((Date.UTC(a, 11, 25) - Date.UTC(a, m - 1, j)) / 86400000);
  const urgent = restants <= 12;
  return (
    <div className={`flex items-start gap-3 px-4 py-3 mb-6 border ${urgent ? "border-primary bg-primary text-primary-foreground" : "border-foreground/15"}`}>
      {urgent ? <Truck className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} /> : <Gift className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />}
      <p className="text-xs font-body leading-snug">
        <span className="font-display uppercase tracking-widest">J-{restants} avant Noël</span>
        {" · "}
        {urgent
          ? "Commande vite pour être livré à temps : les délais s'allongent chaque jour. Vérifie la date de livraison annoncée par la boutique avant de valider."
          : "Commande tôt pour être livré à temps, et vérifie la date de livraison annoncée par la boutique."}
      </p>
    </div>
  );
};

export default SelectionPage;
