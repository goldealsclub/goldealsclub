import { useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import DealCard from "@/components/DealCard";
import DealFilters from "@/components/DealFilters";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import DealFiltersSkeleton from "@/components/DealFiltersSkeleton";
import SEOHead from "@/components/SEOHead";
import AlerteSoldes from "@/components/AlerteSoldes";
import { useGender } from "@/lib/gender-context";
import { useI18n } from "@/lib/i18n";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import { analyser, lienRecherche, rechercher } from "@/lib/recherche";
import { sortBrandsByPopularity } from "@/lib/brand-popularity";
import { listeBoutiques, lienBoutique, normaliserNom } from "@/lib/boutiques";
import { trackEvent } from "@/lib/track-event";
import { libelleTaille } from "@/lib/sizes";
import { categoryLabel } from "@/lib/seo-text.js";

const TXT = {
  fr: {
    titre: (q: string) => `Résultats pour « ${q} »`,
    corrige: (vrai: string, tape: string) => <>Résultats pour <strong>« {vrai} »</strong> (vous aviez écrit « {tape} »).</>,
    compris: "Critères pris en compte :",
    homme: "Homme", femme: "Femme", enfant: "Enfant", unisexe: "Unisexe",
    similaires: "Résultats similaires",
    raison: {
      couleur: "Même modèle, couleur non précisée par la boutique ou différente.",
      pointure: "Disponibles dans une pointure proche (à ½ pointure près).",
      genre: "Mêmes modèles, pour un autre public.",
      mot: "Ces offres ne contiennent pas tous les mots de votre recherche.",
    } as Record<string, string>,
    rien: (q: string) => `Aucune offre ne correspond à « ${q} » pour le moment.`,
    rienSous: "Les offres changent chaque nuit. Essayez une autre orthographe, un nom de modèle plus court, ou parcourez ces marques et boutiques :",
    marques: "Marques populaires", boutiques: "Boutiques partenaires", tout: "Voir toutes les offres",
    boutique: (n: string) => `Toutes les offres de la boutique ${n}`,
    vide: "Saisissez une marque, un modèle ou une boutique.",
  },
  en: {
    titre: (q: string) => `Results for “${q}”`,
    corrige: (vrai: string, tape: string) => <>Results for <strong>“{vrai}”</strong> (you typed “{tape}”).</>,
    compris: "Criteria used:",
    homme: "Men", femme: "Women", enfant: "Kids", unisexe: "Unisex",
    similaires: "Similar results",
    raison: {
      couleur: "Same model, colour not given by the shop or different.",
      pointure: "Available in a nearby size (within ½ size).",
      genre: "Same models, for another audience.",
      mot: "These offers do not contain every word of your search.",
    } as Record<string, string>,
    rien: (q: string) => `No offer matches “${q}” right now.`,
    rienSous: "Offers change every night. Try another spelling or a shorter model name, or browse these brands and shops:",
    marques: "Popular brands", boutiques: "Partner shops", tout: "See all offers",
    boutique: (n: string) => `All offers from ${n}`,
    vide: "Type a brand, a model or a shop.",
  },
  es: {
    titre: (q: string) => `Resultados para «${q}»`,
    corrige: (vrai: string, tape: string) => <>Resultados para <strong>«{vrai}»</strong> (escribió «{tape}»).</>,
    compris: "Criterios aplicados:",
    homme: "Hombre", femme: "Mujer", enfant: "Niños", unisexe: "Unisex",
    similaires: "Resultados similares",
    raison: {
      couleur: "Mismo modelo, color no indicado por la tienda o diferente.",
      pointure: "Disponibles en un número cercano (½ número de diferencia).",
      genre: "Mismos modelos, para otro público.",
      mot: "Estas ofertas no contienen todas las palabras de su búsqueda.",
    } as Record<string, string>,
    rien: (q: string) => `Ninguna oferta coincide con «${q}» por ahora.`,
    rienSous: "Las ofertas cambian cada noche. Pruebe otra ortografía o un nombre de modelo más corto, o explore estas marcas y tiendas:",
    marques: "Marcas populares", boutiques: "Tiendas asociadas", tout: "Ver todas las ofertas",
    boutique: (n: string) => `Todas las ofertas de ${n}`,
    vide: "Escriba una marca, un modelo o una tienda.",
  },
};

const MAX_SIMILAIRES = 12;

const SearchPage = () => {
  const [sp, setSp] = useSearchParams();
  const q = (sp.get("q") || "").trim();
  const { lang } = useI18n();
  const L = TXT[(lang as keyof typeof TXT) in TXT ? (lang as keyof typeof TXT) : "fr"];
  const { filteredDeals, loading } = useGender();

  // « nike taille 47,5 » : la taille passe dans le filtre « Taille » (adresse ?taille=p:47.5),
  // qui l'indique sur chaque carte et propose d'inclure les pointures proches.
  useEffect(() => {
    const a = analyser(q);
    if (!a.tailles.length) return;
    const n = new URLSearchParams(sp);
    n.set("q", a.sansTailles);
    const deja = (n.get("taille") || "").split("~").filter(Boolean);
    n.set("taille", [...new Set([...deja, ...a.tailles])].join("~"));
    setSp(n, { replace: true });
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useMemo(() => rechercher(filteredDeals, q), [filteredDeals, q]);
  const boutiqueExacte = useMemo(() => {
    const n = normaliserNom(q);
    return n ? listeBoutiques(filteredDeals).find((b) => normaliserNom(b.nom) === n) : undefined;
  }, [filteredDeals, q]);

  // Mesure : une recherche par requête (pas à chaque filtre), avec le nombre de résultats.
  useEffect(() => {
    if (loading || !q) return;
    trackEvent(res.exacts.length || res.similaires.length ? "search_query" : "search_no_result", { metadata: { q: q.slice(0, 80), resultats: res.exacts.length, similaires: res.similaires.length } });
  }, [q, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  useLoadVotes(useMemo(() => res.exacts.slice(0, 48).map((d) => d.id), [res.exacts]));

  const corrections = Object.entries(res.corrections);
  const qCorrige = corrections.reduce((s, [a, b]) => s.replace(new RegExp(a, "i"), b), q);
  const criteres = [
    res.analyse.genre ? L[res.analyse.genre as "homme"] : null,
    res.analyse.categorie ? categoryLabel(res.analyse.categorie) : null,
  ].filter(Boolean) as string[];
  const tailleUrl = (sp.get("taille") || "").split("~").filter(Boolean);

  const populaires = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of filteredDeals) c[d.brand] = (c[d.brand] || 0) + 1;
    return sortBrandsByPopularity(Object.keys(c), c).slice(0, 10);
  }, [filteredDeals]);

  return (
    <div className="min-h-screen bg-background">
      <SEOHead title={q ? `${L.titre(q)} | GOLDEALS CLUB` : "Recherche | GOLDEALS CLUB"} description="Recherche parmi les promotions mode et sneakers des boutiques partenaires de Goldeals Club." canonical="https://www.goldealsclub.com/recherche" noindex />
      <Header />
      <div className="container mx-auto px-4 py-8 md:py-12">
        <h1 className="font-display text-2xl md:text-4xl tracking-wider mb-2 break-words">{q ? L.titre(q) : <span className="inline-flex items-center gap-3"><Search className="w-6 h-6" strokeWidth={1.5} />{L.vide}</span>}</h1>
        {corrections.length > 0 && <p className="font-body text-sm text-foreground/70 mb-2">{L.corrige(qCorrige, q)}</p>}
        {(criteres.length > 0 || tailleUrl.length > 0) && (
          <p className="font-body text-xs text-foreground/55 mb-2">
            {L.compris} {[...criteres, ...tailleUrl.map((k) => libelleTaille(k, lang as "fr"))].join(" · ")}
          </p>
        )}
        {boutiqueExacte && (
          <Link to={lienBoutique(boutiqueExacte.nom)} className="inline-flex items-center gap-1.5 mb-4 text-[11px] font-display uppercase tracking-wider border border-foreground/20 px-3 py-2 hover:border-foreground/50">
            {L.boutique(boutiqueExacte.nom)} ({boutiqueExacte.n.toLocaleString("fr-FR")}) <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
          </Link>
        )}

        {loading ? (
          <div className="mt-6">
            <DealFiltersSkeleton />
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {Array.from({ length: 8 }).map((_, i) => <DealCardSkeleton key={i} />)}
            </div>
          </div>
        ) : res.exacts.length > 0 ? (
          <div className="mt-6">
            <DealFilters key={q} sourceDeals={res.exacts} garderOrdre>
              {(filtered) => (
                <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
                  {filtered.map((deal) => <DealCard key={deal.id} deal={deal} />)}
                </div>
              )}
            </DealFilters>
          </div>
        ) : null}

        {!loading && res.similaires.length > 0 && (
          <section className="mt-14" aria-labelledby="similaires">
            <h2 id="similaires" className="font-display text-xl md:text-2xl tracking-wider">{L.similaires}</h2>
            <p className="font-body text-xs text-foreground/55 mt-1 mb-6">
              {res.raisonSimilaires ? L.raison[res.raisonSimilaires] : ""} {res.similaires.length > MAX_SIMILAIRES ? `(${MAX_SIMILAIRES} sur ${res.similaires.length.toLocaleString("fr-FR")})` : ""}
            </p>
            <div className="grille-cartes grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
              {res.similaires.slice(0, MAX_SIMILAIRES).map((d) => <DealCard key={d.id} deal={d} />)}
            </div>
          </section>
        )}

        {!loading && q && !res.exacts.length && !res.similaires.length && (
          <div className="max-w-2xl mx-auto text-center py-12">
            <Search className="w-8 h-8 text-foreground/25 mx-auto mb-4" strokeWidth={1.25} />
            <p className="font-body text-base text-foreground/80">{L.rien(q)}</p>
            <p className="font-body text-xs text-foreground/50 mt-2 mb-8 leading-relaxed">{L.rienSous}</p>
            <p className="text-[10px] font-display uppercase tracking-widest text-foreground/40 mb-3">{L.marques}</p>
            <div className="flex flex-wrap justify-center gap-2 mb-8">
              {populaires.map((b) => (
                <Link key={b} to={lienRecherche(b)} className="text-xs font-display uppercase tracking-wider px-3 py-2 border border-foreground/15 hover:border-foreground/40">{b}</Link>
              ))}
            </div>
            <p className="text-[10px] font-display uppercase tracking-widest text-foreground/40 mb-3">{L.boutiques}</p>
            <div className="flex flex-wrap justify-center gap-2 mb-8">
              {listeBoutiques(filteredDeals).slice(0, 10).map((b) => (
                <Link key={b.slug} to={lienBoutique(b.nom)} className="text-xs font-display uppercase tracking-wider px-3 py-2 border border-foreground/15 hover:border-foreground/40">{b.nom}</Link>
              ))}
            </div>
            <Link to="/category/all" className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 text-[10px] font-display uppercase tracking-widest">
              {L.tout} <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
            <div className="text-left mt-10"><AlerteSoldes source="recherche-vide" /></div>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default SearchPage;
