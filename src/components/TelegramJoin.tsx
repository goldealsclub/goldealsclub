import { Send } from "lucide-react";

/** Canal Telegram public de Goldeals Club (bons plans du jour, liens cliquables). */
export const TELEGRAM_URL = "https://t.me/goldealsclub";

type Variant = "bar" | "deal" | "footer";

/**
 * Invitation à rejoindre le canal Telegram.
 *  - bar    : lien discret dans la barre « Deals actualisés » de l'en-tête
 *  - deal   : encart sous le bouton « Voir l'offre » d'une fiche produit
 *  - footer : bloc du pied de page (fond foncé)
 */
const TelegramJoin = ({ variant }: { variant: Variant }) => {
  const link = { href: TELEGRAM_URL, target: "_blank", rel: "noopener noreferrer" } as const;

  if (variant === "bar") {
    return (
      <a {...link} className="inline-flex items-center gap-1 text-[10px] font-body text-foreground/60 hover:text-foreground underline-offset-2 hover:underline whitespace-nowrap">
        <Send className="w-3 h-3" strokeWidth={1.75} />
        <span className="hidden sm:inline">Les bons plans en direct sur Telegram</span>
        <span className="sm:hidden">Telegram</span>
      </a>
    );
  }

  if (variant === "deal") {
    return (
      <a {...link} className="flex items-center gap-3 border border-foreground/10 px-4 py-3 mb-6 hover:border-foreground/30 transition-colors group">
        <Send className="w-4 h-4 text-foreground/60 shrink-0" strokeWidth={1.5} />
        <span className="text-xs font-body text-foreground/60 leading-snug">
          Ne rate plus un bon plan : chaque jour, les meilleures promos arrivent sur notre canal Telegram.{" "}
          <span className="text-foreground underline underline-offset-2 group-hover:no-underline">Rejoindre le canal</span>
        </span>
      </a>
    );
  }

  return (
    <div>
      <h4 className="font-display text-[11px] uppercase tracking-[0.2em] text-background/40 mb-4">Bons plans en direct</h4>
      <p className="text-xs font-body text-background/50 mb-4">
        Chaque jour, les meilleures promos du site arrivent sur notre canal Telegram, avec les liens directs vers les boutiques.
      </p>
      <a {...link} className="inline-flex items-center gap-2 bg-background text-foreground px-4 py-2 text-[10px] font-display uppercase tracking-widest hover:bg-background/90 transition-colors">
        <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
        Rejoindre le canal
      </a>
    </div>
  );
};

export default TelegramJoin;
