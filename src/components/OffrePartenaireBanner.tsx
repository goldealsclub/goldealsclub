import { useEffect, useState } from "react";
import { ArrowUpRight, Clock } from "lucide-react";
import { trackOutboundClick } from "@/lib/track-click";
import { trackEvent } from "@/lib/track-event";
import { finOffre, getOffresEnCours, type OffrePartenaire } from "@/lib/promo-codes";

/**
 * Offres partenaires sans code (opérations datées, src/lib/promo-codes.ts) :
 * apparaissent et disparaissent toutes seules à l'heure prévue.
 */

/** Offres en cours, réévaluées chaque minute (début/fin pendant la visite). */
export function useOffresEnCours(): OffrePartenaire[] {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return getOffresEnCours(now);
}

const clic = (o: OffrePartenaire, emplacement: string) => {
  trackOutboundClick(`offre-${o.id}`, o.url);
  trackEvent("merchant_redirect", { metadata: { merchant: o.merchantName, offre: o.id, emplacement } });
};

type Variante = "bandeau" | "carte" | "fiche";

export function OffrePartenaireCard({ offre, variante = "carte" }: { offre: OffrePartenaire; variante?: Variante }) {
  const fin = finOffre(offre);
  const lien = (classes: string, label = "Voir l'offre") => (
    <a
      href={offre.url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      onClick={() => clic(offre, variante)}
      className={`group inline-flex items-center gap-2 shrink-0 font-display uppercase tracking-[0.2em] transition-colors ${classes}`}
    >
      {label}
      <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={1.5} />
    </a>
  );

  if (variante === "bandeau") {
    return (
      <div className="bg-foreground text-background">
        <div className="container mx-auto px-4 py-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-8">
          <div className="flex items-baseline gap-3 min-w-0">
            <span className="text-[10px] font-display uppercase tracking-[0.25em] text-background/50 shrink-0">
              {offre.merchantName}
            </span>
            <span className="font-display text-sm md:text-base tracking-wider truncate">{offre.titre}</span>
          </div>
          <p className="flex-1 font-body text-xs md:text-sm text-background/70">
            <span className="text-background">{offre.description}</span>
            <span className="text-background/40"> · {fin}</span>
          </p>
          {lien("self-start md:self-auto border border-background/30 px-4 py-2 text-[10px] hover:border-background hover:bg-background/5")}
        </div>
      </div>
    );
  }

  if (variante === "fiche") {
    return (
      <div className="border border-foreground/15 bg-foreground/[0.02] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Clock className="w-3.5 h-3.5 text-foreground/60" strokeWidth={1.5} />
            <span className="text-[10px] font-display uppercase tracking-widest text-foreground/50">
              Opération {offre.merchantName} · {offre.remise}
            </span>
          </div>
          <p className="font-body text-sm text-foreground/80">
            {offre.titre} : {offre.description}, {fin}.
          </p>
          <p className="font-body text-[11px] text-foreground/40 mt-1">
            Les articles concernés sont signalés chez {offre.merchantName}.
          </p>
        </div>
        {lien("border border-foreground/30 px-4 py-2 text-[10px] hover:bg-foreground hover:text-background")}
      </div>
    );
  }

  return (
    <div className="border border-foreground/15 bg-foreground/[0.02] p-5 flex flex-col gap-4">
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Clock className="w-3.5 h-3.5 text-foreground/60" strokeWidth={1.5} />
          <span className="text-[10px] font-display uppercase tracking-widest text-foreground/50">
            {offre.merchantName} · Offre limitée · {offre.remise}
          </span>
        </div>
        <p className="font-display text-lg tracking-wider mb-1">{offre.titre}</p>
        <p className="font-body text-sm text-foreground/80">
          {offre.description}, {fin}.
        </p>
        {offre.conditions && <p className="font-body text-[11px] text-foreground/40 mt-1">{offre.conditions} Sans code.</p>}
      </div>
      {lien("self-start bg-foreground text-background px-5 py-3 text-[10px] hover:bg-foreground/90", `Voir l'offre ${offre.merchantName}`)}
    </div>
  );
}

/** Bandeau de l'accueil : une ligne par offre en cours, rien sinon. */
const OffrePartenaireBanner = () => {
  const offres = useOffresEnCours();
  if (offres.length === 0) return null;
  return (
    <div className="border-b border-background/10">
      {offres.map((o) => (
        <OffrePartenaireCard key={o.id} offre={o} variante="bandeau" />
      ))}
    </div>
  );
};

export default OffrePartenaireBanner;
