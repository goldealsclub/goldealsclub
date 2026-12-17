import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

/**
 * Section « En vidéo » de l'accueil.
 *
 * Les vidéos du jour sont copiées dans le site au build (public/videos/, voir
 * scripts/fetch-site-videos.mjs) : plus aucun appel à Supabase. Pour économiser la
 * bande passante, seule l'affiche est chargée d'abord ; la vidéo ne se télécharge
 * et ne se lance que lorsqu'elle arrive à l'écran.
 */
type SiteVideo = {
  theme: string;
  label: string;
  date: string;
  video: string;
  poster: string;
};

export const LazyVideo = ({ v }: { v: SiteVideo }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      src={visible ? `/videos/${v.video}` : undefined}
      poster={`/videos/${v.poster}`}
      muted
      loop
      autoPlay={visible}
      playsInline
      preload="none"
      aria-label={`Bons plans ${v.label}`}
      className="w-full aspect-[9/16] object-cover bg-foreground/5"
    />
  );
};

const PublishedVideos = () => {
  const [videos, setVideos] = useState<SiteVideo[]>([]);

  useEffect(() => {
    fetch("/videos/manifest.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((d) => setVideos(Array.isArray(d?.videos) ? d.videos.slice(0, 3) : []))
      .catch(() => setVideos([]));
  }, []);

  if (videos.length === 0) return null;

  return (
    <section className="container mx-auto px-4 py-16">
      <h2 className="font-display text-2xl md:text-3xl tracking-wider mb-2">En vidéo</h2>
      <p className="font-body text-xs text-foreground/50 mb-8">
        Les sélections du moment, en mouvement.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {videos.map((v) => (
          <figure key={v.video} className="flex flex-col gap-2">
            <LazyVideo v={v} />
            <figcaption className="flex items-center justify-between gap-2 font-body text-xs uppercase tracking-widest text-foreground/60">
              <span>Sélection {v.label} du jour</span>
              <Link to={`/video/${v.theme}`} className="underline underline-offset-4 hover:text-foreground">
                Voir les articles
              </Link>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
};

export default PublishedVideos;
