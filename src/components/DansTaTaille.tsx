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
    // Variété : deux offres au plus par marque, sneakers et vêtements en alternance.
    const choisir = (liste: Deal[], n: number) => {
      const parMarque = new Map<string, number>();
      const out: Deal[] = [];
      for (const d of liste) {
        const m = String(d.brand || "").toLowerCase();
        if ((parMarque.get(m) || 0) >= 2) continue;
        parMarque.set(m, (parMarque.get(m) || 0) + 1);
        out.push(d);
        if (out.length === n) break;
      }
      return out;
    };
    const a = choisir(ok.filter((d) => d.category === "sneakers"), 8);
    const b = choisir(ok.filter((d) => d.category !== "sneakers"), 8);
    const out: Deal[] = [];
    for (let i = 0; i < 8 && out.length < 8; i++) { if (a[i]) out.push(a[i]); if (b[i] && out.length < 8) out.push(b[i]); }
    return out;
  }, [filteredDeals, tailles]);

  if (offres.length < 4) return null;

  return (
    <section className="container mx-auto px-4 pt-14">
      <div className="flex items-end justify-between mb-2 gap-4">
        <h2 className="font-display text-2xl md:text-3xl tracking-wider">Dans votre taille</h2>
        <Link to={`/category/all?taille=${encodeURIComponent(tailles.join("~"))}&remise=30`} className="text-[10px] font-display uppercase tracking-[0.15em] text-foreground/40 hover:text-foreground transition-colors flex items-center gap-1 shrink-0">
          Tout voir <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
        </Link>
      </div>
      <p className="font-body text-xs text-foreground/50 mb-8">
        Les meilleures promos disponibles en {tailles.map((t) => libelleTaille(t)).join(", ")} (taille exacte), d'après les tailles indiquées par les boutiques lors du dernier relevé.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-foreground/8">
        {offres.map((d) => <DealCard key={d.id} deal={d} />)}
      </div>
    </section>
  );
};

export default DansTaTaille;
