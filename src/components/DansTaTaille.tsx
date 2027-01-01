import GrilleCartes from "@/components/GrilleCartes";
import { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useGender } from "@/lib/gender-context";
import DealCard from "@/components/DealCard";
import { mesTaillesEnregistrees, taillesDe, libelleTaille } from "@/lib/sizes";
import { marquePhare, scoreOffre } from "@/lib/selections.js";
import { HORS_SUJET } from "@/lib/alerte-soldes.js";
import type { Deal } from "@/lib/data";

/**
 * Accueil personnalisé (17/12/2026) : si le visiteur a enregistré ses tailles (filtre
 * « Taille » → « Mes tailles »), les meilleures promos disponibles dans ses tailles passent
 * en tête de l'accueil. Rien ne s'affiche sinon.
 */
const DansTaTaille = () => {
  const { filteredDeals } = useGender();
  const [tailles, setTailles] = useState<string[]>([]);
  useEffect(() => { setTailles(mesTaillesEnregistrees()); }, []);

  const offres = useMemo<Deal[]>(() => {
    if (!tailles.length) return [];
    const voulues = new Set(tailles);
    const ok = filteredDeals
      .filter((d) => (Number(d.discount_percent) || 0) >= 30 && (Number(d.discount_percent) || 0) <= 80 && d.image_url
        && d.category !== "autres" && !HORS_SUJET.test(d.title || "") && taillesDe(d).some((t) => voulues.has(t)))
      .sort((a, b) => (Number(marquePhare(b)) - Number(marquePhare(a))) || (scoreOffre(b) - scoreOffre(a)));
    // Variété : deux offres au plus par marque, sneakers et vêtements en alternance. Si la
    // sélection reste incomplète alors que le catalogue a d'autres offres dans la taille exacte,
    // la contrainte de marque est assouplie (3, puis sans limite) : jamais une autre taille.
    const N = 8;
    const out: Deal[] = [];
    const pris = new Set<string>();
    for (const max of [2, 3, Infinity]) {
      const parMarque = new Map<string, number>();
      for (const d of out) { const m = String(d.brand || "").toLowerCase(); parMarque.set(m, (parMarque.get(m) || 0) + 1); }
      const sn = ok.filter((d) => d.category === "sneakers" && !pris.has(d.id));
      const vt = ok.filter((d) => d.category !== "sneakers" && !pris.has(d.id));
      let i = 0, j = 0, tour = 0;
      while (out.length < N && (i < sn.length || j < vt.length)) {
        const liste = tour++ % 2 === 0 ? (i < sn.length ? sn : vt) : (j < vt.length ? vt : sn);
        const d = liste === sn ? sn[i++] : vt[j++];
        const m = String(d.brand || "").toLowerCase();
        if ((parMarque.get(m) || 0) >= max) continue;
        parMarque.set(m, (parMarque.get(m) || 0) + 1);
        out.push(d); pris.add(d.id);
      }
      if (out.length >= N) break;
    }
    // Rangées complètes : 8 ou 4 offres (moins de 4 : la rubrique ne s'affiche pas).
    return out.slice(0, out.length >= 8 ? 8 : out.length >= 4 ? 4 : out.length);
  }, [filteredDeals, tailles]);

  if (offres.length < 4) return null;

  return (
    <section className="container mx-auto px-4 pt-14">
      <div className="flex items-end justify-between mb-2 gap-4">
        <h2 className="font-display text-2xl md:text-3xl tracking-wider">Dans votre taille</h2>
        <Link to={`/category/all?taille=${encodeURIComponent(tailles.join("~"))}&remise=30`} className="text-[11px] sm:text-xs font-display uppercase tracking-[0.15em] text-foreground/75 hover:text-foreground underline-offset-4 hover:underline transition-colors inline-flex items-center gap-1 min-h-[44px] py-2 shrink-0">
          Tout voir <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
        </Link>
      </div>
      <p className="font-body text-xs text-foreground/50 mb-8">
        Les meilleures promos disponibles en {tailles.map((t) => libelleTaille(t)).join(", ")} (taille exacte), d'après les tailles indiquées par les boutiques lors du dernier relevé.
      </p>
      <GrilleCartes>
        {offres.map((d) => <DealCard key={d.id} deal={d} />)}
      </GrilleCartes>
    </section>
  );
};

export default DansTaTaille;
