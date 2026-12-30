import { EDITEUR } from "@/lib/editeur";

// Invitation honnête à donner son avis : aucun avis n'est rédigé ni filtré par nous,
// et aucune contrepartie n'est proposée (pratique interdite par Reddit et par le Code de la consommation).
const LIEN_REDDIT =
  "https://www.reddit.com/submit?url=" +
  encodeURIComponent("https://goldealsclub.com") +
  "&title=" +
  encodeURIComponent("Mon avis sur Goldeals Club (bons plans sneakers & streetwear)");

const AvisInvitation = () => (
  <div className="mt-12 border border-background/10 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
    <div>
      <p className="font-display text-[11px] uppercase tracking-[0.2em] text-background/60">Votre avis compte</p>
      <p className="text-xs font-body text-background/50 mt-1">
        Un bon plan vous a servi, ou quelque chose ne va pas ? Dites-le franchement, en public ou en privé.
      </p>
    </div>
    <div className="flex flex-wrap gap-2">
      <a
        href={LIEN_REDDIT}
        target="_blank"
        rel="noopener nofollow"
        className="px-4 py-2 bg-background text-foreground text-[10px] font-display uppercase tracking-[0.2em] hover:bg-background/85 transition-colors"
      >
        Partager sur Reddit
      </a>
      <a
        href={`mailto:${EDITEUR.email}?subject=${encodeURIComponent("Mon avis sur Goldeals Club")}`}
        className="px-4 py-2 border border-background/20 text-[10px] font-display uppercase tracking-[0.2em] text-background/70 hover:text-background hover:border-background/50 transition-colors"
      >
        Nous écrire
      </a>
    </div>
  </div>
);

export default AvisInvitation;
