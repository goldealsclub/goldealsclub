import { Bell, Send } from "lucide-react";
import { TELEGRAM_URL } from "@/components/TelegramJoin";
import { RESEAUX_SOCIAUX } from "@/components/SuivezNous";
import { trackEvent } from "@/lib/track-event";
import InscriptionNewsletter from "@/components/InscriptionNewsletter";

/**
 * « Alertes bons plans » : transformer un visiteur (souvent venu d'une pub) en abonné,
 * pour le faire revenir sans repayer de publicité.
 *  - page  : bandeau en haut des pages Idées cadeaux / Soldes
 *  - fiche : encart sous le bouton « Voir l'offre » d'une fiche produit
 * Telegram en premier (notification sur le téléphone à chaque bon plan), puis
 * Instagram et TikTok. Chaque clic est compté (événement « social_follow »).
 */
const suivre = (reseau: string, emplacement: string) =>
  trackEvent("social_follow", { metadata: { reseau, emplacement } });

const AlertesBonsPlans = ({ variant }: { variant: "page" | "fiche" }) => {
  const emplacement = variant === "page" ? "alertes_page" : "alertes_fiche";
  const autres = RESEAUX_SOCIAUX.filter((r) => r.id !== "facebook");

  return (
    <div className={`border border-foreground/15 bg-foreground/[0.03] px-4 py-4 ${variant === "page" ? "mb-8" : "mb-6"}`}>
      <div className="flex items-start gap-3">
        <Bell className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div className="flex-1 min-w-0">
          <p className="font-display text-xs uppercase tracking-widest mb-1">Alertes bons plans</p>
          <p className="text-xs font-body text-foreground/60 leading-snug mb-3">
            {variant === "page"
              ? "Les prix bougent tous les jours. Recevez les meilleures promos sur votre téléphone dès que nous les repérons, gratuitement."
              : "Pas tout à fait ce qu'il vous faut ? Recevez les prochains bons plans sur votre téléphone dès que nous les repérons, gratuitement."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => suivre("telegram", emplacement)}
              className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 text-[10px] font-display uppercase tracking-widest hover:bg-foreground/80 transition-colors"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
              Activer les alertes Telegram
            </a>
            {autres.map((r) => (
              <a
                key={r.id}
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => suivre(r.id, emplacement)}
                className="inline-flex items-center border border-foreground/15 px-3 py-2 text-[10px] font-display uppercase tracking-wider text-foreground/70 hover:text-foreground hover:border-foreground/40 transition-colors"
              >
                {r.nom}
              </a>
            ))}
          </div>
          {variant === "page" && <InscriptionNewsletter variant="clair" source="alertes_page" />}
        </div>
      </div>
    </div>
  );
};

export default AlertesBonsPlans;
