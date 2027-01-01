import { useState } from "react";
import { Share2, Facebook, MessageCircle, Copy, Check, Send } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { trackEvent } from "@/lib/track-event";
import { SITE } from "@/lib/seo-text.js";

interface ShareMenuProps {
  /** Adresse de la page partagée : chemin du site (« /deal/… ») ou adresse complète. */
  url: string;
  title: string;
  dealId?: string;
  image?: string | null;
}

/**
 * Adresse publique complète d'une page du site : les liens partagés ouvrent toujours la fiche
 * Goldeals Club (jamais un chemin relatif, illisible hors du site, ni un lien marchand).
 */
export function adressePublique(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE}${url.startsWith("/") ? "" : "/"}${url}`;
}

const ShareMenu = ({ url, title, dealId }: ShareMenuProps) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const complete = adressePublique(url);
  const partageNatif = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const shareLinks = [
    { name: "WhatsApp", icon: MessageCircle, href: `https://wa.me/?text=${encodeURIComponent(title + " " + complete)}` },
    { name: "Facebook", icon: Facebook, href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(complete)}` },
    { name: "X", icon: Share2, href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(complete)}&text=${encodeURIComponent(title)}` },
    { name: "Telegram", icon: Send, href: `https://t.me/share/url?url=${encodeURIComponent(complete)}&text=${encodeURIComponent(title)}` },
  ];

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(complete);
      setCopied(true);
      toast.success(t.copied);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(complete);
    }
    trackEvent("share_action", { dealId, metadata: { channel: "copy" } });
  };

  const partager = async () => {
    try {
      await navigator.share({ title, text: title, url: complete });
      trackEvent("share_action", { dealId, metadata: { channel: "natif" } });
    } catch {
      /* partage annulé */
    }
  };

  return (
    <Popover onOpenChange={(o) => o && trackEvent("share_open", { dealId })}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="p-2 hover:bg-accent/50 rounded-sm transition-colors"
          aria-label={t.share}
        >
          <Share2 className="w-4 h-4 text-foreground/60 hover:text-foreground transition-colors" strokeWidth={1.5} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={4} className="w-auto min-w-[160px] p-1">
        {partageNatif && (
          <button
            type="button"
            onClick={partager}
            className="flex items-center gap-2 px-3 py-2 text-xs font-body text-foreground/70 hover:text-foreground hover:bg-accent/30 rounded-sm transition-colors w-full"
          >
            <Share2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            {t.share}…
          </button>
        )}
        {shareLinks.map((link) => (
          <a
            key={link.name}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent("share_action", { dealId, metadata: { channel: link.name } })}
            className="flex items-center gap-2 px-3 py-2 text-xs font-body text-foreground/70 hover:text-foreground hover:bg-accent/30 rounded-sm transition-colors"
          >
            <link.icon className="w-3.5 h-3.5" strokeWidth={1.5} />
            {link.name}
          </a>
        ))}
        <button
          type="button"
          onClick={copyLink}
          className="flex items-center gap-2 px-3 py-2 text-xs font-body text-foreground/70 hover:text-foreground hover:bg-accent/30 rounded-sm transition-colors w-full"
        >
          {copied ? <Check className="w-3.5 h-3.5" strokeWidth={1.5} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />}
          {t.copyLink}
        </button>
      </PopoverContent>
    </Popover>
  );
};

export default ShareMenu;
