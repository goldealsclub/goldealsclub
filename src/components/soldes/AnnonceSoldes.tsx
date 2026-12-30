/**
 * /soldes avant le mercredi 6 janvier 8 h : page d'annonce et d'inscription à l'alerte, destination de la
 * vidéo d'annonce (boutique fermée). Aucune grille de produits, aucun prix ni remise avant l'heure.
 * Ordre : devanture fermée (message, date, compte à rebours, bouton, signature, logos), fonctionnement,
 * formulaire d'alerte, réassurance, guide des soldes (dates et questions utiles, pour Google aussi).
 */
import { Link } from "react-router-dom";
import { BadgeEuro, CircleCheck, RefreshCw, ShoppingBag, Store } from "lucide-react";
import type { EtatCampagne } from "@/lib/campagne";
import AlerteSoldes from "@/components/AlerteSoldes";
import Devanture from "./Devanture";
import { useGender } from "@/lib/gender-context";
import { listeBoutiques } from "@/lib/boutiques";

const ASSURANCES = [
  { icone: CircleCheck, texte: "Service gratuit" },
  { icone: BadgeEuro, texte: "Sans surcoût : le prix affiché est celui de la boutique" },
  { icone: ShoppingBag, texte: "Achat et paiement directement chez le partenaire" },
  { icone: RefreshCw, texte: "Offres actualisées chaque nuit" },
  { icone: Store, texte: "Boutique partenaire indiquée sur chaque offre" },
];

export default function AnnonceSoldes({ etat, ouverture, onOuvert, guide, attente }: { etat: EtatCampagne; ouverture: boolean; onOuvert: () => void; guide: React.ReactNode; attente?: "attente" | "retard" }) {
  const { allDeals } = useGender();
  const nb = listeBoutiques(allDeals).length;
  return (
    <>
      <Devanture etat={etat} variante="page" ouverture={ouverture} onOuvert={onOuvert} attente={attente} />
      <div className="container mx-auto px-4 py-12 md:py-16">
        <section aria-labelledby="comment" className="max-w-5xl mx-auto">
          <h2 id="comment" className="font-display text-2xl md:text-3xl tracking-wider mb-6">Comment ça marche</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              ["On déniche", `Chaque nuit, Goldeals Club relève les promotions de ${nb || "nos"} boutiques partenaires : sneakers, vêtements et accessoires.`],
              ["Vous choisissez", "Filtrez par marque, pointure ou taille, budget et remise. Le 6 janvier à 8 h, les offres des soldes apparaissent ici."],
              ["Vous achetez chez le partenaire", "Le bouton de l'offre vous emmène sur le site de la boutique, où vous commandez et payez directement."],
            ].map(([t, d], i) => (
              <li key={t} className="border border-foreground/15 p-5">
                <span className="font-display text-xs tracking-[0.2em] text-foreground/70">0{i + 1}</span>
                <p className="font-display text-lg tracking-wider mt-1 mb-2">{t}</p>
                <p className="font-body text-sm text-foreground/80 leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-label="Alerte soldes" className="max-w-5xl mx-auto mt-12">
          <div id="alerte-soldes" className="scroll-mt-28"><AlerteSoldes source="page_soldes" className="mb-0" /></div>
        </section>

        <section aria-labelledby="confiance" className="max-w-5xl mx-auto mt-12 border-y border-foreground/15 py-8">
          <h2 id="confiance" className="font-display text-xl md:text-2xl tracking-wider leading-snug max-w-3xl">
            Vous choisissez votre offre sur Goldeals Club et vous achetez directement sur le site de la boutique partenaire.
          </h2>
          <ul className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
            {ASSURANCES.map(({ icone: I, texte }) => (
              <li key={texte} className="flex items-start gap-2 font-body text-[13px] leading-snug text-foreground/80">
                <I className="w-4 h-4 shrink-0 mt-0.5 text-foreground/60" strokeWidth={1.5} aria-hidden="true" />{texte}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs font-body text-foreground/75">
            En attendant les soldes, les promotions habituelles restent en ligne :{" "}
            <Link to="/category/all" className="underline underline-offset-4 hover:text-foreground">voir les bons plans du moment</Link>.
          </p>
        </section>

        <div className="max-w-5xl mx-auto">{guide}</div>
      </div>
    </>
  );
}
