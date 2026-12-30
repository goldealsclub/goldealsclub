import { BadgeEuro, CircleCheck, RefreshCw, ShoppingBag, Store, SlidersHorizontal } from "lucide-react";
import { ouvrirPersonnalisation } from "@/lib/preferences";

/**
 * Signature et réassurance (accueil) : ce qu'est Goldeals Club en une phrase, et ce qui est
 * vérifiable — rien d'autre (pas d'avis, de compteur de visiteurs ni d'urgence inventés).
 */
const POINTS = [
  { icone: CircleCheck, texte: "Service gratuit" },
  { icone: BadgeEuro, texte: "Sans surcoût : le prix de la boutique" },
  { icone: ShoppingBag, texte: "Achat et paiement chez le partenaire" },
  { icone: RefreshCw, texte: "Offres actualisées chaque nuit" },
  { icone: Store, texte: "Boutiques partenaires identifiées" },
];

const Reassurance = ({ nbBoutiques, nbOffres }: { nbBoutiques: number; nbOffres: number }) => (
  <section className="border-b border-foreground/8 bg-background" aria-labelledby="signature">
    <div className="container mx-auto px-4 py-6 md:py-7 grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)] lg:items-center">
      <div>
        <h2 id="signature" className="font-display text-xl md:text-2xl tracking-wider leading-tight">
          Vos boutiques préférées. <span className="text-foreground/55">Une seule adresse.</span>
        </h2>
        <p className="font-body text-[13px] text-foreground/65 mt-2 leading-relaxed max-w-xl">
          Goldeals Club déniche pour vous les meilleures promotions mode, sneakers et accessoires auprès de ses boutiques partenaires.
          Découvrez les offres qui vous intéressent et achetez directement sur le site du partenaire.
          {nbOffres > 0 && <> <span className="text-foreground/80">{nbOffres.toLocaleString("fr-FR")} offres de {nbBoutiques} boutiques aujourd'hui.</span></>}
        </p>
        <button type="button" onClick={ouvrirPersonnalisation}
          className="mt-3 inline-flex items-center gap-2 text-[10px] font-display uppercase tracking-[0.15em] border border-foreground/25 px-3.5 py-2.5 hover:border-foreground/60 transition-colors">
          <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />Personnaliser mes bons plans
        </button>
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-3" aria-label="Comment ça marche">
        {POINTS.map(({ icone: Icone, texte }) => (
          <li key={texte} className="flex items-start gap-2 font-body text-[12px] leading-snug text-foreground/80">
            <Icone className="w-4 h-4 shrink-0 mt-px text-foreground/60" strokeWidth={1.5} aria-hidden="true" />
            <span>{texte}</span>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default Reassurance;
