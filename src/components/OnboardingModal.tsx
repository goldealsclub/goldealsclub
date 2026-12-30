import { useEffect, useMemo, useState } from "react";
import { Search, X, SlidersHorizontal } from "lucide-react";
import type { Category } from "@/lib/data";
import { useGender } from "@/lib/gender-context";
import { useI18n } from "@/lib/i18n";
import { sortBrandsByPopularity } from "@/lib/brand-popularity";
import { listeBoutiques } from "@/lib/boutiques";
import { taillesDe, ordreTaille, familleDe, libelleTaille } from "@/lib/sizes";
import { categoryLabel } from "@/lib/seo-text.js";
import { EVT_OUVRIR, enregistrerPreferences, lirePreferences, prefsVides, type Preferences } from "@/lib/preferences";
import { trackEvent } from "@/lib/track-event";


const BUDGETS = [30, 50, 80, 120, 200];
const REMISES = [20, 30, 50, 70];
const MARQUES_VISIBLES = 24;

const puce = (actif: boolean) =>
  `text-[10px] font-display uppercase tracking-wider px-3 py-2 border transition-colors ${
    actif ? "bg-primary text-primary-foreground border-primary" : "border-foreground/15 text-foreground/70 hover:text-foreground hover:border-foreground/40"
  }`;

/**
 * « Personnaliser mes bons plans » : fenêtre ouverte uniquement à la demande du visiteur
 * (bouton de l'accueil, rubrique « Pour vous », menu). Plus aucune ouverture automatique :
 * elle interrompait les visiteurs arrivés d'une publicité (30/12/2026).
 */
const OnboardingModal = () => {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    const ouvrir = () => setOuvert(true);
    window.addEventListener(EVT_OUVRIR, ouvrir);
    return () => window.removeEventListener(EVT_OUVRIR, ouvrir);
  }, []);
  return ouvert ? <Fenetre fermer={() => setOuvert(false)} /> : null;
};

const Fenetre = ({ fermer }: { fermer: () => void }) => {
  const { t } = useI18n();
  const { allDeals } = useGender();
  const ouvert = true;
  const setOuvert = (v: boolean) => { if (!v) fermer(); };
  const [p, setP] = useState<Preferences>(() => lirePreferences());
  const [qMarque, setQMarque] = useState("");
  const [toutesMarques, setToutesMarques] = useState(false);

  useEffect(() => {
    if (!ouvert) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    window.addEventListener("keydown", echap);
    return () => { document.body.style.overflow = avant; window.removeEventListener("keydown", echap); };
  }, [ouvert]); // eslint-disable-line react-hooks/exhaustive-deps

  const marques = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of allDeals) if (d.brand) c[d.brand] = (c[d.brand] || 0) + 1;
    return sortBrandsByPopularity(Object.keys(c), c);
  }, [allDeals]);
  const boutiques = useMemo(() => {
    // nom complet du marchand (« Snipes EU ») gardé pour le filtre ; nom court affiché
    const complet = new Map<string, string>();
    for (const d of allDeals) complet.set(d.merchant.replace(/\s+(FR|EU|UK|DE|France)$/i, "").trim(), d.merchant);
    return listeBoutiques(allDeals).map((b) => ({ ...b, marchand: complet.get(b.nom) || b.nom }));
  }, [allDeals]);
  const categories = useMemo(() => [...new Set(allDeals.map((d) => d.category))].filter((c) => c !== "autres").sort() as Category[], [allDeals]);
  const tailles = useMemo(() => {
    const s = new Set<string>();
    for (const d of allDeals) for (const k of taillesDe(d)) if (familleDe(k) === "pointure" ? Number(k.slice(2)) >= 35 : familleDe(k) === "vetement" && !/^\d/.test(k.slice(2))) s.add(k);
    return [...s].sort((a, b) => ordreTaille(a) - ordreTaille(b));
  }, [allDeals]);

  const bascule = <K extends "brands" | "merchants" | "categories" | "sizes">(cle: K, v: string) =>
    setP((x) => ({ ...x, [cle]: (x[cle] as string[]).includes(v) ? (x[cle] as string[]).filter((y) => y !== v) : [...(x[cle] as string[]), v] }));
  const q = qMarque.trim().toLowerCase();
  const marquesVues = q ? marques.filter((m) => m.toLowerCase().includes(q)).slice(0, 60) : toutesMarques ? marques : [...marques.slice(0, MARQUES_VISIBLES), ...p.brands.filter((b) => !marques.slice(0, MARQUES_VISIBLES).includes(b))];
  const enregistrer = () => {
    enregistrerPreferences(p);
    trackEvent("filter_use", { metadata: { origine: "personnalisation", marques: p.brands.length, boutiques: p.merchants.length, tailles: p.sizes.length } });
    setOuvert(false);
  };
  const titre = (s: string) => <h3 className="text-[10px] font-display uppercase tracking-widest text-foreground/55 mb-2.5">{s}</h3>;

  return (
    <div className="fixed inset-0 z-[70] bg-foreground/50 backdrop-blur-sm flex items-stretch sm:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="perso-titre" onClick={() => setOuvert(false)}>
      <div className="bg-background w-full sm:max-w-2xl sm:mx-4 sm:max-h-[88vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-foreground/10">
          <div>
            <h2 id="perso-titre" className="font-display text-sm tracking-wider uppercase flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4" strokeWidth={1.5} />{t.onboardingTitle}
            </h2>
            <p className="font-body text-xs text-foreground/60 mt-1.5 leading-relaxed">{t.onboardingSub}</p>
          </div>
          <button type="button" onClick={() => setOuvert(false)} className="p-2 -mr-2 hover:bg-accent/50" aria-label="Fermer">
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-7">
          <section>
            {titre("Marques préférées")}
            <div className="relative mb-2.5">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-foreground/40" strokeWidth={1.5} />
              <input type="search" value={qMarque} onChange={(e) => setQMarque(e.target.value)} placeholder={`Rechercher parmi ${marques.length} marques`}
                aria-label="Rechercher une marque" className="w-full bg-transparent border border-foreground/15 pl-8 pr-3 py-2 text-base sm:text-xs font-body focus:outline-none focus:border-foreground/40" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {marquesVues.map((m) => <button key={m} type="button" aria-pressed={p.brands.includes(m)} onClick={() => bascule("brands", m)} className={puce(p.brands.includes(m))}>{m}</button>)}
              {!marquesVues.length && <p className="text-xs font-body text-foreground/50">Aucune marque trouvée.</p>}
            </div>
            {!q && marques.length > MARQUES_VISIBLES && (
              <button type="button" onClick={() => setToutesMarques((v) => !v)} className="mt-2 text-[11px] font-body underline text-foreground/60 hover:text-foreground">
                {toutesMarques ? "Moins de marques" : `Voir les ${marques.length} marques`}
              </button>
            )}
          </section>

          <section>
            {titre("Boutiques préférées")}
            <div className="flex flex-wrap gap-1.5">
              {boutiques.map((b) => <button key={b.slug} type="button" aria-pressed={p.merchants.includes(b.marchand)} onClick={() => bascule("merchants", b.marchand)} className={puce(p.merchants.includes(b.marchand))}>{b.nom}</button>)}
            </div>
          </section>

          <section>
            {titre("Catégories")}
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => <button key={c} type="button" aria-pressed={p.categories.includes(c)} onClick={() => bascule("categories", c)} className={puce(p.categories.includes(c))}>{categoryLabel(c)}</button>)}
            </div>
          </section>

          <section>
            {titre("Tailles et pointures")}
            <p className="text-[11px] font-body text-foreground/55 -mt-1 mb-2.5">Seules les offres proposées dans votre taille exacte seront retenues (quand la boutique indique ses tailles).</p>
            <div className="grid grid-cols-6 sm:grid-cols-10 gap-1 mb-3">
              {tailles.filter((k) => k.startsWith("p:")).map((k) => (
                <button key={k} type="button" aria-pressed={p.sizes.includes(k)} onClick={() => bascule("sizes", k)}
                  className={`text-[11px] font-display tabular-nums px-1 py-2 border ${p.sizes.includes(k) ? "bg-primary text-primary-foreground border-primary" : "border-foreground/12 text-foreground/75 hover:border-foreground/40"}`}>
                  {libelleTaille(k)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {tailles.filter((k) => k.startsWith("t:")).map((k) => <button key={k} type="button" aria-pressed={p.sizes.includes(k)} onClick={() => bascule("sizes", k)} className={puce(p.sizes.includes(k))}>{libelleTaille(k)}</button>)}
            </div>
          </section>

          <section className="grid sm:grid-cols-2 gap-7">
            <div>
              {titre("Budget maximum")}
              <div className="flex flex-wrap gap-1.5">
                {BUDGETS.map((b) => <button key={b} type="button" aria-pressed={p.budgetMax === b} onClick={() => setP((x) => ({ ...x, budgetMax: x.budgetMax === b ? null : b }))} className={puce(p.budgetMax === b)}>{b} €</button>)}
              </div>
            </div>
            <div>
              {titre("Réduction minimum")}
              <div className="flex flex-wrap gap-1.5">
                {REMISES.map((r) => <button key={r} type="button" aria-pressed={p.remiseMin === r} onClick={() => setP((x) => ({ ...x, remiseMin: x.remiseMin === r ? null : r }))} className={puce(p.remiseMin === r)}>−{r} %</button>)}
              </div>
            </div>
          </section>
        </div>

        <div className="border-t border-foreground/10 px-5 sm:px-6 py-3.5 flex items-center gap-3">
          <button type="button" onClick={() => setP(prefsVides)} className="text-[10px] font-display uppercase tracking-wider px-4 py-3 border border-foreground/20 hover:border-foreground/50">Réinitialiser</button>
          <button type="button" onClick={enregistrer} className="flex-1 text-[10px] font-display uppercase tracking-widest px-4 py-3 bg-primary text-primary-foreground hover:bg-foreground/80">{t.onboardingFinish}</button>
        </div>
      </div>
    </div>
  );
};

export default OnboardingModal;
