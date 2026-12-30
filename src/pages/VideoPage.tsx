// Page « Vu en vidéo » (/video, /video/:theme) : la page d'arrivée des liens placés sous nos
// vidéos (bios TikTok, Instagram, YouTube ; légendes Facebook et Telegram). Un visiteur venu
// d'une vidéo y retrouve exactement les articles qu'il a vus, au prix vérifié cette nuit,
// au lieu de chercher parmi 13 000 offres.
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useGender } from "@/lib/gender-context";
import { useLoadVotes } from "@/hooks/use-deal-votes";
import DealCard from "@/components/DealCard";
import DealCardSkeleton from "@/components/DealCardSkeleton";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import AlerteSoldes from "@/components/AlerteSoldes";
import { LazyVideo } from "@/components/PublishedVideos";
import { SITE } from "@/lib/seo-text.js";
import { saisonNoel } from "@/lib/selections.js";
import { articlesDeLaVideo, dateCourte, videosAMontrer, THEMES_VIDEO, type VideoDuJour } from "@/lib/videos-du-jour";

const chip = (actif: boolean) =>
  `text-[10px] font-display uppercase tracking-wider px-4 py-2 border transition-colors ${
    actif
      ? "bg-primary text-primary-foreground border-primary"
      : "border-foreground/10 text-foreground/50 hover:text-foreground hover:border-foreground/30"
  }`;

const grille = "grid grid-cols-2 lg:grid-cols-3 gap-px bg-foreground/8";

const SectionVideo = ({ v, catalogue, chargement }: { v: VideoDuJour; catalogue: ReturnType<typeof useGender>["allDeals"]; chargement: boolean }) => {
  const { trouves, absents, complement, sansListe } = useMemo(() => articlesDeLaVideo(v, catalogue), [v, catalogue]);
  const libelle = v.theme === "pepite" ? "sneakers" : v.label.toLowerCase();
  return (
    <section id={v.theme} className="mb-14 scroll-mt-24">
      <h2 className="font-display text-xl md:text-2xl tracking-wider mb-1">
        {v.theme === "pepite" ? `La pépite ${v.date ? `du ${dateCourte(v.date)}` : "du jour"}` : `Sélection ${v.label} ${v.date ? `du ${dateCourte(v.date)}` : "du jour"}`}
      </h2>
      <p className="text-xs font-body text-foreground/50 mb-5">
        Prix et remises vérifiés cette nuit chez nos boutiques partenaires. Touchez un article pour le voir et choisir votre taille.
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-6 items-start">
        <div className="order-2 lg:order-1 max-w-[220px] mx-auto lg:mx-0 w-full">
          <LazyVideo v={v} />
          <p className="text-[10px] font-body uppercase tracking-widest text-foreground/40 mt-2 text-center">La vidéo</p>
        </div>
        <div className="order-1 lg:order-2">
          {chargement ? (
            <div className={grille}>{Array.from({ length: 4 }).map((_, i) => <DealCardSkeleton key={i} />)}</div>
          ) : (
            <>
              {trouves.length > 0 && (
                <div className={grille}>{trouves.map((d) => <DealCard key={d.id} deal={d} />)}</div>
              )}
              {(absents > 0 || sansListe || v.theme === "pepite") && complement.length > 0 && (
                <p className="text-xs font-body text-foreground/60 mt-6 mb-3">
                  {absents > 0
                    ? `${absents > 1 ? `${absents} articles de la vidéo ne sont plus disponibles` : "Un article de la vidéo n'est plus disponible"} à ce prix (stock épuisé ou prix changé). Voici les meilleures promos ${libelle} du moment :`
                    : v.theme === "pepite" ? "D'autres sneakers en promo en ce moment :" : `Les meilleures promos ${libelle} du moment :`}
                </p>
              )}
              {complement.length > 0 && (
                <div className={grille}>{complement.map((d) => <DealCard key={d.id} deal={d} />)}</div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};

const VideoPage = () => {
  // Thème inconnu (ex. best-of du dimanche) : toutes les vidéos du jour.
  const { theme: brut } = useParams();
  const theme = brut && (THEMES_VIDEO as readonly string[]).includes(brut) ? brut : undefined;
  const { allDeals, loading } = useGender();
  const [videos, setVideos] = useState<VideoDuJour[] | null>(null);

  useEffect(() => {
    fetch("/videos/manifest.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((d) => setVideos(Array.isArray(d?.videos) ? d.videos : []))
      .catch(() => setVideos([]));
  }, []);

  const aMontrer = useMemo(() => videosAMontrer(videos || [], theme), [videos, theme]);
  const toutes = useMemo(() => videosAMontrer(videos || []), [videos]);
  useLoadVotes(useMemo(() => aMontrer.flatMap((v) => (v.offres || []).map((o) => o.id)), [aMontrer]));

  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Vu dans nos vidéos – les articles du jour | Goldeals Club"
        description="Retrouvez les articles de nos vidéos du jour (sneakers, vêtements, accessoires, enfants), au prix vérifié chaque nuit chez nos boutiques partenaires."
        canonical={`${SITE}/video`}
        noindex
      />
      <Header />
      <div className="container mx-auto px-4 py-10">
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-2">Vu dans nos vidéos</h1>
        <p className="font-body text-sm text-foreground/60 mb-6 max-w-2xl leading-relaxed">
          Tous les articles de nos vidéos du jour, au même endroit. Les prix sont vérifiés chaque nuit chez nos boutiques
          partenaires ; l'achat se fait directement sur leur site.
        </p>

        <div className="flex flex-wrap gap-2 mb-8">
          {toutes.length > 1 && <Link to="/video" className={chip(!theme)}>Toutes</Link>}
          {toutes.length > 1 && toutes.map((v) => (
            <Link key={v.theme} to={`/video/${v.theme}`} className={chip(theme === v.theme)}>{v.label}</Link>
          ))}
          {saisonNoel() && <Link to="/cadeaux" className={chip(false)}>🎁 Idées cadeaux</Link>}
        </div>

        {videos === null ? (
          <div className={grille}>{Array.from({ length: 6 }).map((_, i) => <DealCardSkeleton key={i} />)}</div>
        ) : aMontrer.length === 0 ? (
          <p className="text-sm font-body text-foreground/60 mb-10">
            Pas de vidéo en ce moment. <Link to="/soldes" className="underline underline-offset-4">Voir toutes les promos</Link>
          </p>
        ) : (
          aMontrer.map((v, i) => (
            <div key={v.theme}>
              <SectionVideo v={v} catalogue={allDeals} chargement={loading} />
              {i === 0 && <AlerteSoldes source="page_video" />}
            </div>
          ))
        )}

        <div className="border-t border-foreground/10 pt-8 flex flex-wrap gap-3">
          <Link to="/soldes" className={chip(false)}>Toutes les promos</Link>
          <Link to="/cadeaux" className={chip(false)}>Idées cadeaux</Link>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default VideoPage;
