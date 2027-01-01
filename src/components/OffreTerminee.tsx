import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import DealCard from "@/components/DealCard";
import GrilleCartes from "@/components/GrilleCartes";
import AlertePrix from "@/components/AlertePrix";
import { deals, dealsHorsListe, type Deal } from "@/lib/data";
import { categoryLabel, brandPath } from "@/lib/seo-text.js";
import { alternatives } from "@/lib/alternatives";

interface Infos { trouvee: boolean; titre?: string; marque?: string; marchand?: string; categorie?: string; prix?: number; prixInitial?: number; fin?: string }

/**
 * Offre terminée (02/01/2027) : on le dit clairement, sans redirection automatique, puis on
 * propose de vraies alternatives dans l'ordre : autre taille, autre boutique, autre coloris,
 * même marque, même rayon ; et une alerte si l'offre revient moins chère.
 */
export default function OffreTerminee({ id, cat }: { id: string; cat: string }) {
  const [infos, setInfos] = useState<Infos | null>(null);
  useEffect(() => {
    let fini = false;
    fetch(`/api/offre-terminee?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : { trouvee: false }))
      .then((j) => { if (!fini) setInfos(j); })
      .catch(() => { if (!fini) setInfos({ trouvee: false }); });
    return () => { fini = true; };
  }, [id]);

  const categorie = infos?.categorie || cat;
  const groupes = useMemo(() => {
    const catalogue = [...deals, ...dealsHorsListe.values()] as Deal[];
    if (infos?.trouvee && infos.titre) {
      return alternatives({ id, title: infos.titre, brand: infos.marque, merchant: infos.marchand, category: categorie }, catalogue);
    }
    if (!infos) return [];
    const proches = catalogue.filter((d) => (!categorie || d.category === categorie) && (d.discount_percent ?? 0) >= 15)
      .sort((a, b) => (b.discount_percent ?? 0) - (a.discount_percent ?? 0)).slice(0, 8);
    return proches.length ? [{ cle: "categorie" as const, titre: categorie ? `${categoryLabel(categorie)} en promo en ce moment` : "Les bons plans du moment", offres: proches }] : [];
  }, [infos, id, categorie]);

  const nom = infos?.trouvee ? [infos.marque, infos.titre && infos.marque && infos.titre.toLowerCase().startsWith(infos.marque.toLowerCase()) ? infos.titre.slice(infos.marque.length).trim() : infos.titre].filter(Boolean).join(" ") : "";
  const date = infos?.fin ? new Date(infos.fin + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-10">
        <div className="border border-foreground/15 p-5 mb-8 max-w-3xl" role="status">
          <p className="font-display text-[11px] uppercase tracking-[0.2em] text-foreground/70">Offre terminée</p>
          <h1 className="font-display text-xl md:text-2xl tracking-wider mt-1">{nom || "Cette offre n'est plus disponible"}</h1>
          <p className="font-body text-sm text-foreground/75 mt-2">
            {nom ? `Cette offre n'est plus disponible${infos?.marchand ? ` chez ${infos.marchand}` : ""}${date ? ` (vue pour la dernière fois le ${date})` : ""} : promo terminée ou stock épuisé.` : "Promo terminée ou stock épuisé."}
            {groupes.length ? " Voici ce qui s'en rapproche le plus, en ligne aujourd'hui." : ""}
          </p>
          {infos?.trouvee && Number(infos.prix) > 0 && (
            <div className="mt-3">
              <p className="text-xs font-body text-foreground/65">Si cette offre revient à un prix plus bas, nous pouvons vous prévenir par e-mail.</p>
              <AlertePrix deal={{ id, title: infos.titre || "", brand: infos.marque || "", merchant: infos.marchand || "", sale_price: Number(infos.prix), original_price: Number(infos.prixInitial) || null, category: categorie } as unknown as Deal} />
            </div>
          )}
        </div>
        {!infos && <p className="text-sm text-foreground/50" aria-busy="true">Recherche d'alternatives…</p>}
        {groupes.map((g) => (
          <section key={g.cle} className="mb-10" data-alternatives={g.cle}>
            <h2 className="font-display text-sm uppercase tracking-[0.18em] mb-4">{g.titre}</h2>
            <GrilleCartes>{g.offres.map((d) => <DealCard key={d.id} deal={d as Deal} emplacement={`offre_terminee_${g.cle}`} />)}</GrilleCartes>
          </section>
        ))}
        <div className="flex flex-wrap gap-4 font-body text-sm">
          {infos?.marque && <Link to={brandPath(infos.marque)} className="underline underline-offset-4 min-h-[44px] inline-flex items-center">Toutes les offres {infos.marque}</Link>}
          {categorie && <Link to={`/category/${categorie}`} className="underline underline-offset-4 min-h-[44px] inline-flex items-center">Toutes les offres {categoryLabel(categorie).toLowerCase()}</Link>}
          <Link to="/" className="underline underline-offset-4 min-h-[44px] inline-flex items-center">Toutes les offres du moment</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
