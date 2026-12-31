import { Facebook, Instagram } from "lucide-react";
import { trackEvent } from "@/lib/track-event";

/**
 * Liens vers les comptes Goldeals Club, pour que les visiteurs (dont ceux venus d'une pub)
 * puissent s'abonner et recevoir les sélections publiées chaque jour.
 *  - bandeau : encart clair en haut des pages Idées cadeaux / Soldes
 *  - footer  : bloc du pied de page (fond foncé)
 * Chaque clic est compté (événement « social_follow », avec le réseau).
 */
export const RESEAUX_SOCIAUX = [
  { id: "instagram", nom: "Instagram", url: "https://www.instagram.com/goldeals.club/" },
  { id: "tiktok", nom: "TikTok", url: "https://www.tiktok.com/@goldealsclub" },
  { id: "facebook", nom: "Facebook", url: "https://www.facebook.com/1068818392976969" },
] as const;

type Reseau = (typeof RESEAUX_SOCIAUX)[number]["id"];

const TikTokIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.77.12V9.8a5.7 5.7 0 1 0 4.91 5.64V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.28 4.28 0 0 1-3.24-1.48Z" />
  </svg>
);

const Icone = ({ id, className }: { id: Reseau; className?: string }) =>
  id === "instagram" ? <Instagram className={className} strokeWidth={1.75} />
  : id === "facebook" ? <Facebook className={className} strokeWidth={1.75} />
  : <TikTokIcon className={className} />;

const suivre = (id: Reseau, emplacement: string) => trackEvent("social_follow", { metadata: { reseau: id, emplacement } });

const SuivezNous = ({ variant }: { variant: "bandeau" | "footer" }) => {
  if (variant === "bandeau") {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 border border-foreground/10 px-4 py-3 mb-8">
        <p className="text-xs font-body text-foreground/60 leading-snug sm:flex-1">
          Chaque jour, une nouvelle sélection de promos en vidéo : abonnez-vous pour ne rien manquer.
        </p>
        <div className="flex flex-wrap gap-2">
          {RESEAUX_SOCIAUX.map((r) => (
            <a
              key={r.id}
              href={r.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => suivre(r.id, "bandeau")}
              className="inline-flex items-center gap-1.5 border border-foreground/15 px-3 py-1.5 text-[10px] font-display uppercase tracking-wider text-foreground/70 hover:text-foreground hover:border-foreground/40 transition-colors"
            >
              <Icone id={r.id} className="w-3.5 h-3.5" />
              {r.nom}
            </a>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <h4 className="font-display text-[11px] uppercase tracking-[0.2em] text-background/75 mb-3">Suivez-nous</h4>
      <div className="flex gap-3">
        {RESEAUX_SOCIAUX.map((r) => (
          <a
            key={r.id}
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Goldeals Club sur ${r.nom}`}
            onClick={() => suivre(r.id, "footer")}
            className="inline-flex items-center justify-center w-9 h-9 border border-background/20 text-background/70 hover:text-background hover:border-background/50 transition-colors"
          >
            <Icone id={r.id} className="w-4 h-4" />
          </a>
        ))}
      </div>
    </div>
  );
};

export default SuivezNous;
