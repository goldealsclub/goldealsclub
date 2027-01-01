import { useState, useMemo, useRef, useEffect, useCallback, useDeferredValue } from "react";
import { createPortal } from "react-dom";
import LienOffre from "@/components/LienOffre";
import { lienOffre, clicOffre } from "@/lib/ouvrir-offre";
import { Link, useNavigate } from "react-router-dom";
import { Search, X, Clock, TrendingUp, ArrowRight, CornerDownLeft, Store, Tag } from "lucide-react";
import { useGender } from "@/lib/gender-context";
import { useI18n } from "@/lib/i18n";
import type { Deal } from "@/lib/data";
import { sortBrandsByPopularity } from "@/lib/brand-popularity";
import { rechercher, suggestions as suggerer, normaliser } from "@/lib/recherche";
import { lienBoutique } from "@/lib/boutiques";

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
}

const RECENT_KEY = "goldeals.recent-searches";
const MAX_RECENT = 6;
const MAX_RESULTS = 8;

type CategoryFilter = "all" | "sneakers" | "vestes" | "hoodies" | "t-shirts" | "pantalons" | "accessoires";
type DiscountFilter = "all" | "30" | "50" | "70";

const CATEGORY_OPTIONS: { key: CategoryFilter; label: string }[] = [
  { key: "all", label: "Toutes catégories" },
  { key: "sneakers", label: "Sneakers" },
  { key: "vestes", label: "Vestes" },
  { key: "hoodies", label: "Hoodies" },
  { key: "t-shirts", label: "T-shirts" },
  { key: "pantalons", label: "Pantalons" },
  { key: "accessoires", label: "Accessoires" },
];

const DISCOUNT_OPTIONS: { key: DiscountFilter; label: string }[] = [
  { key: "all", label: "Toutes remises" },
  { key: "30", label: "−30 % et +" },
  { key: "50", label: "−50 % et +" },
  { key: "70", label: "−70 % et +" },
];

const prix = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Met en valeur les mots de la requête dans un titre. */
function highlight(text: string, query: string) {
  const ws = normaliser(query).split(" ").filter((w) => w.length >= 2);
  if (!ws.length) return text;
  const n = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const marques: [number, number][] = [];
  for (const w of ws) {
    const re = new RegExp(`(^|[^a-z0-9])(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(n))) marques.push([m.index + m[1].length, m.index + m[1].length + m[2].length]);
  }
  if (!marques.length) return text;
  marques.sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let i = 0;
  marques.forEach(([a, b], k) => {
    if (a < i) return;
    out.push(text.slice(i, a), <mark key={k} className="bg-foreground/15 text-foreground rounded-sm">{text.slice(a, b)}</mark>);
    i = b;
  });
  out.push(text.slice(i));
  return <>{out}</>;
}

function loadRecent(): string[] {
  try {
    const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(arr) ? arr.slice(0, MAX_RECENT) : [];
  } catch { return []; }
}
function pushRecent(q: string) {
  if (!q || q.trim().length < 2) return;
  try {
    const cur = loadRecent().filter((x) => normaliser(x) !== normaliser(q));
    localStorage.setItem(RECENT_KEY, JSON.stringify([q.trim(), ...cur].slice(0, MAX_RECENT)));
  } catch { /* ignore */ }
}

type Ligne = { kind: "brand" | "shop" | "deal" | "all"; value: string; deal?: Deal };

const SearchOverlay = ({ open, onClose }: SearchOverlayProps) => {
  const { t } = useI18n();
  const { filteredDeals } = useGender();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [minDiscount, setMinDiscount] = useState<DiscountFilter>("all");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(-1);
      setCategory("all");
      setMinDiscount("all");
      setRecent(loadRecent());
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const scopedDeals = useMemo(() => {
    const minD = minDiscount === "all" ? 0 : Number(minDiscount);
    if (category === "all" && !minD) return filteredDeals;
    return filteredDeals.filter((d) => (category === "all" || d.category === category) && (!minD || (d.discount_percent || 0) >= minD));
  }, [filteredDeals, category, minDiscount]);
  const activeFilterCount = (category !== "all" ? 1 : 0) + (minDiscount !== "all" ? 1 : 0);

  const trendingBrands = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of scopedDeals) counts[d.brand] = (counts[d.brand] || 0) + 1;
    return sortBrandsByPopularity(Object.keys(counts), counts).slice(0, 10);
  }, [scopedDeals]);

  const actif = q.trim().length >= 2;
  const res = useMemo(() => (actif ? rechercher(scopedDeals, q) : null), [actif, scopedDeals, q]);
  const sugg = useMemo(() => (actif ? suggerer(scopedDeals, q, 4) : { marques: [], boutiques: [] }), [actif, scopedDeals, q]);
  const produits = useMemo(() => (res ? (res.exacts.length ? res.exacts : res.similaires).slice(0, MAX_RESULTS) : []), [res]);
  const total = res?.exacts.length ?? 0;
  const similairesSeuls = !!res && !res.exacts.length && res.similaires.length > 0;

  const lignes = useMemo<Ligne[]>(() => {
    if (!actif) return [];
    const l: Ligne[] = [];
    sugg.marques.forEach((b) => l.push({ kind: "brand", value: b.nom }));
    sugg.boutiques.forEach((b) => l.push({ kind: "shop", value: b.nom }));
    produits.forEach((d) => l.push({ kind: "deal", value: d.id, deal: d }));
    if (total > 0 || similairesSeuls) l.push({ kind: "all", value: q });
    return l;
  }, [actif, sugg, produits, total, similairesSeuls, q]);

  useEffect(() => { setActiveIdx(-1); }, [query]);

  /** Page de résultats complète (garde la catégorie et la remise choisies ici). */
  const submitQuery = useCallback((brut: string) => {
    const s = brut.trim();
    if (s.length < 2) return;
    pushRecent(s);
    onClose();
    const p = new URLSearchParams({ q: s });
    if (category !== "all") p.set("cat", category);
    if (minDiscount !== "all") p.set("remise", minDiscount);
    navigate(`/recherche?${p.toString()}`);
  }, [navigate, onClose, category, minDiscount]);

  const activate = useCallback((idx: number) => {
    const item = lignes[idx];
    if (!item || item.kind === "all") { submitQuery(query); return; }
    pushRecent(query);
    onClose();
    if (item.kind === "brand") navigate(`/brand/${encodeURIComponent(item.value)}`);
    else if (item.kind === "shop") navigate(lienBoutique(item.value));
    else if (item.deal) {
      // Produit : directement chez la boutique (lien affilié vérifié), sinon sa fiche.
      const lien = lienOffre(item.deal, "recherche");
      if (lien) { clicOffre(item.deal, "recherche", "titre"); window.open(lien, "_blank", "noopener"); }
      else navigate(`/deal/${item.deal.id}`);
    }
  }, [lignes, query, navigate, onClose, submitQuery]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx((i) => Math.min(i + 1, lignes.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx((i) => Math.max(i - 1, -1)); }
      else if (e.key === "Enter") { e.preventDefault(); activate(activeIdx); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, lignes.length, activeIdx, activate, onClose]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeIdx]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;

  const corrections = res ? Object.entries(res.corrections) : [];
  const rien = actif && res && !lignes.length;
  let idx = 0;
  const ligneCls = (i: number) => `flex items-center justify-between gap-3 text-left px-3 py-2.5 transition-colors w-full ${activeIdx === i ? "bg-accent/40" : "hover:bg-accent/20"}`;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-background animate-fade-in overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label={t.search}>
      <div className="container mx-auto px-4 pt-4 sm:pt-6 pb-12 max-w-3xl min-h-full">
        <form
          role="search"
          onSubmit={(e) => { e.preventDefault(); activate(activeIdx); }}
          className="flex items-center gap-3 border-b border-foreground/15 pb-3"
        >
          <Search className="w-5 h-5 text-foreground/40 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une marque, un modèle, une boutique…"
            aria-label="Rechercher une marque, un modèle, une boutique"
            className="flex-1 bg-transparent text-base sm:text-lg font-body placeholder:text-foreground/35 focus:outline-none min-w-0 [&::-webkit-search-cancel-button]:appearance-none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <kbd className="hidden sm:inline-flex items-center gap-1 text-[10px] font-body uppercase tracking-wider text-foreground/40 border border-foreground/15 px-2 py-1">Échap</kbd>
          <button type="button" onClick={onClose} className="p-2 -mr-2 hover:bg-accent/50 transition-colors" aria-label="Fermer la recherche">
            <X className="w-5 h-5 text-foreground/60" strokeWidth={1.5} />
          </button>
        </form>

        {/* Filtres rapides : gardés sur la page de résultats */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 brand-scroll" aria-label="Filtres rapides">
          {CATEGORY_OPTIONS.map((opt) => (
            <button key={opt.key} type="button" aria-pressed={category === opt.key} onClick={() => setCategory(opt.key)}
              className={`text-[10px] font-display uppercase tracking-wider px-2.5 py-1.5 border whitespace-nowrap transition-colors flex-shrink-0 ${category === opt.key ? "border-foreground bg-foreground text-background" : "border-foreground/15 hover:border-foreground/40"}`}>
              {opt.label}
            </button>
          ))}
          <span className="h-4 w-px bg-foreground/15 flex-shrink-0 mx-1" aria-hidden />
          {DISCOUNT_OPTIONS.map((opt) => (
            <button key={opt.key} type="button" aria-pressed={minDiscount === opt.key} onClick={() => setMinDiscount(opt.key)}
              className={`text-[10px] font-display uppercase tracking-wider px-2.5 py-1.5 border whitespace-nowrap transition-colors flex-shrink-0 ${minDiscount === opt.key ? "border-foreground bg-foreground text-background" : "border-foreground/15 hover:border-foreground/40"}`}>
              {opt.label}
            </button>
          ))}
          {activeFilterCount > 0 && (
            <button type="button" onClick={() => { setCategory("all"); setMinDiscount("all"); }}
              className="ml-auto text-[10px] font-body uppercase tracking-wider text-foreground/50 hover:text-foreground transition-colors flex-shrink-0 pl-2">
              Réinitialiser ({activeFilterCount})
            </button>
          )}
        </div>

        {!actif && (
          <div className="mt-8 space-y-8">
            {recent.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[10px] font-display uppercase tracking-widest text-foreground/45 flex items-center gap-2">
                    <Clock className="w-3 h-3" strokeWidth={1.5} /> Recherches récentes
                  </p>
                  <button type="button" onClick={() => { localStorage.removeItem(RECENT_KEY); setRecent([]); }}
                    className="text-[10px] font-body uppercase tracking-wider text-foreground/45 hover:text-foreground transition-colors">Effacer</button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <button key={r} type="button" onClick={() => setQuery(r)} className="text-xs font-body px-3 py-2 border border-foreground/15 hover:border-foreground/40 hover:bg-accent/30 transition-colors">{r}</button>
                  ))}
                </div>
              </div>
            )}
            {trendingBrands.length > 0 && (
              <div>
                <p className="text-[10px] font-display uppercase tracking-widest text-foreground/45 mb-3 flex items-center gap-2">
                  <TrendingUp className="w-3 h-3" strokeWidth={1.5} /> Marques populaires
                </p>
                <div className="flex flex-wrap gap-2">
                  {trendingBrands.map((b) => (
                    <button key={b} type="button" onClick={() => setQuery(b)} className="text-xs font-display uppercase tracking-wider px-3 py-2 border border-foreground/15 hover:border-foreground/40 hover:bg-accent/30 transition-colors">{b}</button>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs font-body text-foreground/45 leading-relaxed">
              Exemples : « New Balance 530 », « Gazelle rose », « Nike taille 47,5 », « veste The North Face homme », « Snipes ».
            </p>
          </div>
        )}

        {corrections.length > 0 && lignes.length > 0 && (
          <p className="mt-5 text-xs font-body text-foreground/60">
            Résultats pour {corrections.map(([, b]) => `« ${b} »`).join(", ")} (vous aviez écrit {corrections.map(([a]) => `« ${a} »`).join(", ")}).
          </p>
        )}

        {rien && (
          <div className="mt-12 max-w-md mx-auto text-center">
            <Search className="w-8 h-8 text-foreground/20 mx-auto mb-4" strokeWidth={1.25} />
            <p className="text-sm font-body text-foreground/75">Aucune offre pour <span className="font-display">« {query} »</span> en ce moment.</p>
            <p className="text-xs font-body text-foreground/50 mt-2">Essayez une autre orthographe, un nom de modèle plus court, ou l'une de ces marques :</p>
            <div className="flex flex-wrap gap-2 justify-center mt-5">
              {trendingBrands.slice(0, 8).map((b) => (
                <button key={b} type="button" onClick={() => setQuery(b)} className="text-xs font-display uppercase tracking-wider px-3 py-2 border border-foreground/15 hover:border-foreground/40">{b}</button>
              ))}
            </div>
            {activeFilterCount > 0 && (
              <button type="button" onClick={() => { setCategory("all"); setMinDiscount("all"); }} className="mt-8 text-[10px] font-display uppercase tracking-wider text-foreground/60 hover:text-foreground underline underline-offset-4">
                Retirer les filtres rapides
              </button>
            )}
          </div>
        )}

        {actif && lignes.length > 0 && (
          <div ref={listRef} className="mt-5 space-y-6">
            {(sugg.marques.length > 0 || sugg.boutiques.length > 0) && (
              <div>
                <p className="text-[10px] font-display uppercase tracking-widest text-foreground/45 mb-1.5">Marques et boutiques</p>
                {sugg.marques.map((b) => { const i = idx++; return (
                  <button key={`m-${b.nom}`} type="button" data-idx={i} onMouseEnter={() => setActiveIdx(i)} onClick={() => activate(i)} className={ligneCls(i)}>
                    <span className="flex items-center gap-2 min-w-0"><Tag className="w-3.5 h-3.5 text-foreground/40 shrink-0" strokeWidth={1.5} /><span className="font-display text-sm tracking-wide truncate">{highlight(b.nom, q)}</span><span className="text-[10px] font-body text-foreground/45 uppercase tracking-wider">marque</span></span>
                    <span className="text-[10px] font-body uppercase tracking-wider text-foreground/45 shrink-0">{b.n.toLocaleString("fr-FR")} offres</span>
                  </button>
                ); })}
                {sugg.boutiques.map((b) => { const i = idx++; return (
                  <button key={`b-${b.nom}`} type="button" data-idx={i} onMouseEnter={() => setActiveIdx(i)} onClick={() => activate(i)} className={ligneCls(i)}>
                    <span className="flex items-center gap-2 min-w-0"><Store className="w-3.5 h-3.5 text-foreground/40 shrink-0" strokeWidth={1.5} /><span className="font-display text-sm tracking-wide truncate">{highlight(b.nom, q)}</span><span className="text-[10px] font-body text-foreground/45 uppercase tracking-wider">boutique</span></span>
                    <span className="text-[10px] font-body uppercase tracking-wider text-foreground/45 shrink-0">{b.n.toLocaleString("fr-FR")} offres</span>
                  </button>
                ); })}
              </div>
            )}

            {produits.length > 0 && (
              <div>
                <p className="text-[10px] font-display uppercase tracking-widest text-foreground/45 mb-1.5">
                  {similairesSeuls ? "Aucun résultat exact · offres proches" : `Produits (${total.toLocaleString("fr-FR")})`}
                </p>
                {produits.map((deal) => { const i = idx++; return (
                  <div key={deal.id} className={`flex items-center gap-2 pr-2 transition-colors ${activeIdx === i ? "bg-accent/40" : "hover:bg-accent/20"}`}>
                  <LienOffre offre={deal} emplacement="recherche" zone="titre" dataIdx={i} onMouseEnter={() => setActiveIdx(i)} onOuvert={() => { pushRecent(query); onClose(); }}
                    ariaLabel={`${deal.title} : voir l'offre chez ${deal.merchant.replace(/\s+(FR|EU)$/i, "")} (nouvel onglet)`}
                    className="flex flex-1 min-w-0 items-center gap-4 p-2.5">
                    <img src={deal.image_url} alt="" loading="lazy" className="w-14 h-14 object-contain flex-shrink-0 bg-photo" onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-body text-foreground/50 uppercase tracking-wider truncate">{deal.brand} · chez {deal.merchant.replace(/\s+(FR|EU)$/i, "")}</p>
                      <p className="font-display text-sm tracking-wide line-clamp-2 leading-snug">{highlight(deal.title, q)}</p>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        {deal.sale_price != null && <span className="font-display text-sm">{prix(deal.sale_price)}</span>}
                        {deal.original_price != null && deal.original_price > (deal.sale_price ?? 0) && <span className="font-body text-xs text-foreground/45 line-through">{prix(deal.original_price)}</span>}
                        {!!deal.discount_percent && <span className="text-[10px] font-body text-foreground/55">−{deal.discount_percent} %</span>}
                      </div>
                    </div>
                    {activeIdx === i && <CornerDownLeft className="w-3.5 h-3.5 text-foreground/40 flex-shrink-0" strokeWidth={1.5} />}
                  </LienOffre>
                  <Link to={`/deal/${deal.id}`} onClick={() => { pushRecent(query); onClose(); }} className="shrink-0 text-[10px] font-display uppercase tracking-wider text-foreground/55 hover:text-foreground underline-offset-4 hover:underline py-2">Détails</Link>
                  </div>
                ); })}
              </div>
            )}

            {(total > 0 || similairesSeuls) && (() => { const i = idx++; return (
              // Collé en bas de l'écran : visible au-dessus du clavier du téléphone
              <div className="sticky bottom-0 -mx-4 px-4 pt-2 pb-3 bg-background/95 backdrop-blur-sm">
              <button type="button" data-idx={i} onMouseEnter={() => setActiveIdx(i)} onClick={() => activate(i)}
                className={`w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground px-6 py-3.5 text-[11px] font-display uppercase tracking-[0.18em] ${activeIdx === i ? "ring-2 ring-offset-2 ring-foreground/40" : ""}`}>
                {total > 0 ? `Voir les ${total.toLocaleString("fr-FR")} résultat${total > 1 ? "s" : ""}` : "Voir les offres proches"}
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              </div>
            ); })()}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default SearchOverlay;
