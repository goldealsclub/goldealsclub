import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { useSearchParams } from "react-router-dom";
import { vitrine } from "@/lib/trending";
import { X, SlidersHorizontal, ChevronDown, Search, BadgeCheck, ArrowUpDown } from "lucide-react";
import { Deal, DealLevel, Category, deals as allDealsGlobal } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useGender } from "@/lib/gender-context";
import FlameIndicator from "./FlameIndicator";
import { sortBrandsByPopularity } from "@/lib/brand-popularity";
import { trackEvent } from "@/lib/track-event";
import { taillesDe, familleDe, ordreTaille, libelleTaille, correspondance, type FamilleTaille } from "@/lib/sizes";

export type SortKey = "relevance" | "discount" | "popularity" | "newest" | "priceAsc" | "priceDesc";

const PAGE_SIZE = 48;
const MARQUES_VISIBLES = 16;

/* ─────────────────────────── État des filtres (synchronisé avec l'URL) ─────────────────────────── */

interface Filters {
  dealLevel: DealLevel | "all";
  categories: Category[];
  brands: string[];
  merchants: string[];
  sizes: string[];
  /** Inclure les pointures proches (±½ pointure) : indiqué comme tel sur chaque carte. */
  proches: boolean;
  minPrice: number | null;
  maxPrice: number | null;
  minDiscount: number | null;
  verified: boolean;
}

const defaultFilters: Filters = {
  dealLevel: "all", categories: [], brands: [], merchants: [], sizes: [], proches: false,
  minPrice: null, maxPrice: null, minDiscount: null, verified: false,
};

const SORTS: SortKey[] = ["relevance", "newest", "discount", "popularity", "priceAsc", "priceDesc"];
const LEVELS: (DealLevel | "all")[] = ["all", "promo-normale", "bon-deal", "hot-deal"];
const liste = (v: string | null) => (v ? v.split("~").filter(Boolean) : []);
const nombre = (v: string | null) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

function lireUrl(sp: URLSearchParams, defaultSort: SortKey) {
  const f: Filters = {
    dealLevel: (LEVELS as string[]).includes(sp.get("niveau") || "") ? (sp.get("niveau") as DealLevel) : "all",
    categories: liste(sp.get("cat")) as Category[],
    brands: liste(sp.get("marque")),
    merchants: liste(sp.get("vendeur")),
    sizes: liste(sp.get("taille")),
    proches: sp.get("proches") === "1",
    minPrice: nombre(sp.get("prixmin")),
    maxPrice: nombre(sp.get("prixmax")),
    minDiscount: nombre(sp.get("remise")),
    verified: sp.get("verifie") === "1",
  };
  const tri = sp.get("tri") as SortKey;
  return { filters: f, sort: SORTS.includes(tri) ? tri : defaultSort, page: Math.max(1, nombre(sp.get("page")) || 1) };
}

function ecrireUrl(sp: URLSearchParams, f: Filters, sort: SortKey, page: number, defaultSort: SortKey) {
  const n = new URLSearchParams(sp);
  const set = (k: string, v: string | null) => (v ? n.set(k, v) : n.delete(k));
  set("niveau", f.dealLevel !== "all" ? f.dealLevel : null);
  set("cat", f.categories.join("~") || null);
  set("marque", f.brands.join("~") || null);
  set("vendeur", f.merchants.join("~") || null);
  set("taille", f.sizes.join("~") || null);
  set("proches", f.proches && f.sizes.length ? "1" : null);
  set("prixmin", f.minPrice !== null ? String(f.minPrice) : null);
  set("prixmax", f.maxPrice !== null ? String(f.maxPrice) : null);
  set("remise", f.minDiscount !== null ? String(f.minDiscount) : null);
  set("verifie", f.verified ? "1" : null);
  set("tri", sort !== defaultSort ? sort : null);
  set("page", page > 1 ? String(page) : null);
  return n;
}

/** Une offre passe-t-elle les filtres ? `sauf` ignore une famille de filtres (compteurs à facettes). */
type Famille = "niveau" | "cat" | "marque" | "vendeur" | "taille" | "prix" | "remise" | "verifie";
function passe(d: Deal, f: Filters, tailles: string[], sauf?: Famille): boolean {
  if (sauf !== "niveau" && f.dealLevel !== "all" && d.deal_level !== f.dealLevel) return false;
  if (sauf !== "cat" && f.categories.length && !f.categories.includes(d.category)) return false;
  if (sauf !== "marque" && f.brands.length && !f.brands.includes(d.brand)) return false;
  if (sauf !== "vendeur" && f.merchants.length && !f.merchants.includes(d.merchant)) return false;
  if (sauf !== "taille" && f.sizes.length) {
    const c = correspondance(tailles, f.sizes, f.proches);
    if (!c.exactes.length && !c.proches.length) return false;
  }
  if (sauf !== "prix" && f.minPrice !== null && (d.sale_price ?? 0) < f.minPrice) return false;
  if (sauf !== "prix" && f.maxPrice !== null && (d.sale_price ?? 0) > f.maxPrice) return false;
  if (sauf !== "remise" && f.minDiscount !== null && (d.discount_percent ?? 0) < f.minDiscount) return false;
  if (sauf !== "verifie" && f.verified && d.verif !== "partenaire") return false;
  return true;
}

/* ─────────────────────────── Libellés ─────────────────────────── */

const TXT = {
  fr: {
    gender: "Genre", all: "Tout", homme: "Homme", femme: "Femme", enfant: "Enfant",
    size: "Taille", pointure: "Pointure", vetement: "Vêtements", enfantT: "Enfant", unique: "Autre",
    sizeNote: (sans: string) => `Le filtre ne montre que les offres dont la boutique indique les tailles disponibles. ${sans ? `Ne les indiquent pas : ${sans}.` : ""}`,
    proches: "Inclure les pointures proches (±½)", prochesHint: "Ex. 47 : aussi 46⅔, 47⅓ et 47½, signalés sur chaque offre.",
    big: "−50 % et +", verified: "Remises vérifiées", verifiedHint: "Même prix de référence chez un autre partenaire",
    searchBrand: "Rechercher une marque", moreBrands: (n: number) => `Voir toutes les marques (${n})`, lessBrands: "Moins de marques",
    noBrand: "Aucune marque trouvée", see: (n: number) => `Voir ${n.toLocaleString("fr-FR")} offre${n > 1 ? "s" : ""}`, results: (n: number) => `${n.toLocaleString("fr-FR")} offre${n > 1 ? "s" : ""}`,
    resultsOf: (n: number, total: number) => `${n.toLocaleString("fr-FR")} offre${n > 1 ? "s" : ""} correspondant à vos critères sur ${total.toLocaleString("fr-FR")}`,
    page: (a: number, b: number) => `page ${a}/${b}`, reset: "Effacer les filtres", under: (n: number) => `moins de ${n} €`, over: (n: number) => `${n} € et +`,
    from: (n: number) => `−${n} % et +`, sortMobile: "Trier", empty: "Aucune offre ne correspond à ces filtres.", emptyHint: "Essayez d'en retirer un :",
    active: "Filtres actifs", clear: "Effacer", mySizes: "Mes tailles", discountShort: "Remise", level: "Niveau",
  },
  en: {
    gender: "Gender", all: "All", homme: "Men", femme: "Women", enfant: "Kids",
    size: "Size", pointure: "Shoe size", vetement: "Clothing", enfantT: "Kids", unique: "Other",
    sizeNote: (sans: string) => `The filter only shows offers whose shop lists available sizes. ${sans ? `Not listed by: ${sans}.` : ""}`,
    proches: "Include nearby sizes (±½)", prochesHint: "E.g. 47: also 46⅔, 47⅓ and 47½, flagged on each offer.",
    big: "−50% and more", verified: "Verified discounts", verifiedHint: "Same reference price at another partner",
    searchBrand: "Search a brand", moreBrands: (n: number) => `See all brands (${n})`, lessBrands: "Fewer brands",
    noBrand: "No brand found", see: (n: number) => `See ${n} offer${n > 1 ? "s" : ""}`, results: (n: number) => `${n} offer${n > 1 ? "s" : ""}`,
    resultsOf: (n: number, total: number) => `${n} offer${n > 1 ? "s" : ""} matching your criteria out of ${total}`,
    page: (a: number, b: number) => `page ${a}/${b}`, reset: "Clear filters", under: (n: number) => `under €${n}`, over: (n: number) => `€${n} and up`,
    from: (n: number) => `−${n}% and more`, sortMobile: "Sort", empty: "No offer matches these filters.", emptyHint: "Try removing one:",
    active: "Active filters", clear: "Clear", mySizes: "My sizes", discountShort: "Discount", level: "Level",
  },
  es: {
    gender: "Género", all: "Todo", homme: "Hombre", femme: "Mujer", enfant: "Niños",
    size: "Talla", pointure: "Número", vetement: "Ropa", enfantT: "Niños", unique: "Otro",
    sizeNote: (sans: string) => `El filtro solo muestra las ofertas cuya tienda indica las tallas disponibles. ${sans ? `No las indican: ${sans}.` : ""}`,
    proches: "Incluir números cercanos (±½)", prochesHint: "Ej. 47: también 46⅔, 47⅓ y 47½, indicados en cada oferta.",
    big: "−50 % o más", verified: "Descuentos verificados", verifiedHint: "Mismo precio de referencia en otro socio",
    searchBrand: "Buscar una marca", moreBrands: (n: number) => `Ver todas las marcas (${n})`, lessBrands: "Menos marcas",
    noBrand: "Ninguna marca encontrada", see: (n: number) => `Ver ${n} oferta${n > 1 ? "s" : ""}`, results: (n: number) => `${n} oferta${n > 1 ? "s" : ""}`,
    resultsOf: (n: number, total: number) => `${n} oferta${n > 1 ? "s" : ""} según sus criterios de ${total}`,
    page: (a: number, b: number) => `página ${a}/${b}`, reset: "Borrar filtros", under: (n: number) => `menos de ${n} €`, over: (n: number) => `${n} € o más`,
    from: (n: number) => `−${n} % o más`, sortMobile: "Ordenar", empty: "Ninguna oferta coincide con estos filtros.", emptyHint: "Prueba a quitar uno:",
    active: "Filtros activos", clear: "Borrar", mySizes: "Mis tallas", discountShort: "Descuento", level: "Nivel",
  },
};

const PRIX: { min: number | null; max: number | null }[] = [
  { min: null, max: 30 }, { min: 30, max: 60 }, { min: 60, max: 100 }, { min: 100, max: null },
];
const REMISES = [20, 30, 50, 70];

/* ─────────────────────────── Petits composants ─────────────────────────── */

const FilterChip = ({ label, count, active, onClick, disabled }: { label: React.ReactNode; count?: number; active: boolean; onClick: () => void; disabled?: boolean }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled && !active}
    aria-pressed={active}
    className={`text-[10px] font-display uppercase tracking-wider px-3 py-1.5 border transition-colors inline-flex items-center gap-1 ${
      active
        ? "bg-primary text-primary-foreground border-primary"
        : "border-foreground/10 text-foreground/60 hover:text-foreground hover:border-foreground/30 disabled:opacity-30 disabled:pointer-events-none"
    }`}
  >
    {label}
    {count !== undefined && (
      <span className={`text-[9px] tabular-nums ${active ? "text-primary-foreground/70" : "text-foreground/35"}`}>({count})</span>
    )}
  </button>
);

const FilterSection = ({ title, children, defaultOpen = false, badge }: { title: string; children: React.ReactNode; defaultOpen?: boolean; badge?: number }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-foreground/6">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center justify-between py-3 text-[10px] font-display uppercase tracking-widest text-foreground/60 hover:text-foreground transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          {title}
          {!!badge && <span className="bg-primary text-primary-foreground min-w-4 h-4 px-1 inline-flex items-center justify-center text-[9px]">{badge}</span>}
        </span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} />
      </button>
      {open && <div className="pb-4">{children}</div>}
    </div>
  );
};

const PriceInput = ({ value, placeholder, onChange }: { value: number | null; placeholder: string; onChange: (v: number | null) => void }) => (
  <input
    type="number"
    inputMode="numeric"
    min={0}
    placeholder={placeholder}
    value={value ?? ""}
    onChange={(e) => onChange(e.target.value ? Math.max(0, Number(e.target.value)) : null)}
    className="w-20 bg-transparent border border-foreground/15 px-2 py-1.5 text-[11px] font-body text-foreground placeholder:text-foreground/30 focus:outline-none focus:border-foreground/40"
  />
);

/* ─────────────────────────── Composant principal ─────────────────────────── */

interface DealFiltersProps {
  sourceDeals: Deal[];
  children: (filtered: Deal[]) => React.ReactNode;
  defaultSort?: SortKey;
  /** Familles de filtres à ne pas proposer (ex. « cat » sur une page catégorie : doublon des onglets). */
  masquer?: string[];
  /** Tri « pertinence » = ordre reçu (résultats de recherche déjà classés). */
  garderOrdre?: boolean;
}

const DealFilters = ({ sourceDeals, children, defaultSort = "relevance", masquer = [], garderOrdre = false }: DealFiltersProps) => {
  const { t, lang } = useI18n();
  const L = TXT[(lang as keyof typeof TXT) in TXT ? (lang as keyof typeof TXT) : "fr"];
  const { gender, setGender } = useGender();
  const [sp, setSp] = useSearchParams();
  const initial = useMemo(() => lireUrl(sp, defaultSort), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [filters, setFiltersState] = useState<Filters>(initial.filters);
  const [sort, setSortState] = useState<SortKey>(initial.sort);
  const [page, setPage] = useState(initial.page);
  const [showFilters, setShowFilters] = useState(false);
  const [brandQuery, setBrandQuery] = useState("");
  const [ouvert, setOuvert] = useState<string | null>(null);
  // « Mes tailles » : dernières tailles choisies, proposées à nouveau d'un clic (gardées sur cet appareil)
  const [mesTailles, setMesTailles] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("gdc:mes-tailles") || "[]"); } catch { return []; } });
  useEffect(() => {
    if (!filters.sizes.length) return;
    setMesTailles(filters.sizes);
    try { localStorage.setItem("gdc:mes-tailles", JSON.stringify(filters.sizes)); } catch { /* stockage indisponible */ }
  }, [filters.sizes]);
  // La barre de filtres se colle juste sous l'en-tête du site : sa hauteur visible est publiée
  // par l'en-tête dans la variable CSS --haut-entete (0 quand il est masqué au défilement).
  const barreRef = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && !window.matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const maj = () => setMobile(!mq.matches);
    mq.addEventListener("change", maj);
    return () => mq.removeEventListener("change", maj);
  }, []);
  const [allBrandsOpen, setAllBrandsOpen] = useState(false);

  // URL ← état (remplace l'entrée d'historique : le bouton retour ramène à la page précédente avec ses filtres)
  useEffect(() => {
    const n = ecrireUrl(sp, filters, sort, page, defaultSort);
    if (n.toString() !== sp.toString()) setSp(n, { replace: true });
  }, [filters, sort, page]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mesure : une utilisation de filtre par changement (regroupée sur 1,5 s), sans les valeurs choisies.
  const premierRendu = useRef(true);
  useEffect(() => {
    if (premierRendu.current) { premierRendu.current = false; return; }
    const id = window.setTimeout(() => {
      const familles = Object.entries(filters).filter(([, v]) => (Array.isArray(v) ? v.length : v !== null && v !== false && v !== "all")).map(([k]) => k);
      trackEvent("filter_use", { metadata: { familles: familles.join(","), resultats: filteredRef.current } });
    }, 1500);
    return () => window.clearTimeout(id);
  }, [filters]);
  const filteredRef = useRef(0);

  // Panneau plein écran sur mobile : pas de défilement de la page derrière
  useEffect(() => {
    if (!showFilters || !mobile) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = avant; };
  }, [showFilters, mobile]);

  const setFilters = useCallback((fn: (f: Filters) => Filters) => { setFiltersState(fn); setPage(1); }, []);
  const setSort = (s: SortKey) => { setSortState(s); setPage(1); };
  const toggle = <T extends string>(arr: T[], val: T): T[] => (arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val]);

  // Tailles normalisées de chaque offre (calculées une fois)
  const taillesParId = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const d of sourceDeals) m.set(d.id, taillesDe(d));
    return m;
  }, [sourceDeals]);
  const tl = (d: Deal) => taillesParId.get(d.id) || [];
  // Boutiques de cette liste qui n'indiquent pas les tailles (texte d'aide du filtre « Taille »).
  const sansTailles = useMemo(() => {
    const avec = new Set<string>();
    const toutes = new Set<string>();
    for (const d of sourceDeals) {
      const m = (d.merchant || "").replace(/\s+(FR|EU)$/i, "");
      toutes.add(m);
      if (d.sizes?.length) avec.add(m);
    }
    return [...toutes].filter((m) => !avec.has(m)).sort();
  }, [sourceDeals]);

  // Compteurs à facettes : chaque option compte les offres qui passent TOUS les autres filtres.
  const facettes = useMemo(() => {
    const compte = (sauf: Famille, cle: (d: Deal) => string | string[] | null) => {
      const c: Record<string, number> = {};
      for (const d of sourceDeals) {
        if (!passe(d, filters, tl(d), sauf)) continue;
        const k = cle(d);
        for (const v of Array.isArray(k) ? k : k ? [k] : []) c[v] = (c[v] || 0) + 1;
      }
      return c;
    };
    const parPrix = (sauf: Famille) => sourceDeals.filter((d) => passe(d, filters, tl(d), sauf));
    return {
      niveau: compte("niveau", (d) => d.deal_level),
      cat: compte("cat", (d) => d.category),
      marque: compte("marque", (d) => d.brand),
      vendeur: compte("vendeur", (d) => d.merchant),
      taille: compte("taille", (d) => tl(d)),
      prix: PRIX.map((p) => parPrix("prix").filter((d) => (p.min === null || (d.sale_price ?? 0) >= p.min) && (p.max === null || (d.sale_price ?? 0) <= p.max)).length),
      remise: REMISES.map((r) => parPrix("remise").filter((d) => (d.discount_percent ?? 0) >= r).length),
      verifie: parPrix("verifie").filter((d) => d.verif === "partenaire").length,
    };
  }, [sourceDeals, filters, taillesParId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Listes d'options (toutes les offres du site, pour que les options ne « sautent » pas)
  const allBrands = useMemo(() => {
    const counts: Record<string, number> = {};
    allDealsGlobal.forEach((d) => { counts[d.brand] = (counts[d.brand] || 0) + 1; });
    return sortBrandsByPopularity(Object.keys(counts), counts);
  }, [allDealsGlobal.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const allMerchants = useMemo(() => [...new Set(allDealsGlobal.map((d) => d.merchant))].sort(), [allDealsGlobal.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const allCategories = useMemo(() => [...new Set(allDealsGlobal.map((d) => d.category))].sort() as Category[], [allDealsGlobal.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const tailles = useMemo(() => {
    const parFamille: Record<FamilleTaille, string[]> = { pointure: [], vetement: [], enfant: [], unique: [] };
    const cles = new Set([...Object.keys(facettes.taille), ...filters.sizes]);
    for (const k of [...cles].sort((a, b) => ordreTaille(a) - ordreTaille(b))) parFamille[familleDe(k)].push(k);
    return parFamille;
  }, [facettes.taille, filters.sizes]);

  const brandsShown = useMemo(() => {
    const q = brandQuery.trim().toLowerCase();
    const dispo = allBrands.filter((b) => (facettes.marque[b] || 0) > 0 || filters.brands.includes(b));
    if (q) return dispo.filter((b) => b.toLowerCase().includes(q));
    if (allBrandsOpen) return dispo;
    const top = dispo.slice(0, MARQUES_VISIBLES);
    return [...top, ...filters.brands.filter((b) => !top.includes(b))];
  }, [allBrands, facettes.marque, filters.brands, brandQuery, allBrandsOpen]);
  const nbMarquesDispo = allBrands.filter((b) => (facettes.marque[b] || 0) > 0).length;

  const categoryLabels: Record<string, string> = {
    sneakers: t.sneakers, hoodies: t.hoodies, "t-shirts": "T-shirts", pantalons: "Pantalons",
    accessoires: t.accessories, vestes: t.jackets, autres: "Autres",
  };

  const levelTabs: { key: DealLevel | "all"; label: string; flames: number }[] = [
    { key: "all", label: t.allPromos, flames: 0 },
    { key: "promo-normale", label: t.normalPromos, flames: 1 },
    { key: "bon-deal", label: t.goodDeals, flames: 2 },
    { key: "hot-deal", label: t.hotDeals, flames: 3 },
  ];

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: "relevance", label: garderOrdre ? ({ fr: "Pertinence", en: "Relevance", es: "Relevancia" } as Record<string, string>)[lang] || "Pertinence" : ({ fr: "Meilleures offres", en: "Top deals", es: "Mejores ofertas" } as Record<string, string>)[lang] || "Meilleures offres" },
    { key: "newest", label: t.newest },
    { key: "discount", label: t.discount },
    { key: "popularity", label: t.popularity },
    { key: "priceAsc", label: t.priceAsc },
    { key: "priceDesc", label: t.priceDesc },
  ];

  /* Résultats */
  const filtered = useMemo(() => {
    let result = sourceDeals.filter((d) => passe(d, filters, tl(d)));
    if (sort === "relevance" && garderOrdre) return result;

    const HYPE_BRANDS: Record<string, number> = {
      nike: 15, jordan: 15, adidas: 12, "new balance": 10, puma: 8,
      converse: 7, vans: 7, "the north face": 8, lacoste: 6, asics: 7,
      hoka: 7, salomon: 7, "dr. martens": 6, timberland: 6, reebok: 5,
      ugg: 8, carhartt: 6, champion: 4, fila: 4, crocs: 5,
    };
    const getScore = (d: Deal): number => {
      let score = Math.min((d.discount_percent ?? 0) * 0.8, 40);
      if (d.deal_level === "hot-deal") score += 20;
      else if (d.deal_level === "bon-deal") score += 10;
      score += HYPE_BRANDS[d.brand.toLowerCase()] || 0;
      const src = d.source?.toLowerCase() || "";
      const merchant = d.merchant?.toLowerCase() || "";
      if (src === "snipes" || merchant.includes("snipes")) score += 6;
      if (d.category === "sneakers" && (d.discount_percent ?? 0) >= 30) score += 12;
      const ageDays = (Date.now() - new Date(d.detected_at || d.promo_start_date).getTime()) / 86400000;
      if (ageDays < 7) score += Math.round(10 * (1 - ageDays / 7));
      if (d.is_super_deal) score += 10;
      if (d.verif === "partenaire") score += 3;
      return score;
    };

    result.sort((a, b) => {
      if (sort === "relevance") return getScore(b) - getScore(a);
      if (sort === "discount") return (b.discount_percent ?? 0) - (a.discount_percent ?? 0);
      if (sort === "popularity") return b.popularity - a.popularity;
      if (sort === "priceAsc") return (a.sale_price ?? 0) - (b.sale_price ?? 0);
      if (sort === "priceDesc") return (b.sale_price ?? 0) - (a.sale_price ?? 0);
      const dateA = new Date(a.promo_start_date || a.detected_at).getTime();
      const dateB = new Date(b.promo_start_date || b.detected_at).getTime();
      if (dateB !== dateA) return dateB - dateA;
      return new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime();
    });

    // « Top deals » : d'abord les articles tendance, partenaires mélangés (Snipes ≈ 2 sur 5).
    if (sort === "relevance") {
      const top = vitrine(result, { limit: 96 });
      const ids = new Set(top.map((d) => d.id));
      result = [...top, ...result.filter((d) => !ids.has(d.id))];
    }
    return result;
  }, [sourceDeals, filters, sort, taillesParId, garderOrdre]); // eslint-disable-line react-hooks/exhaustive-deps

  filteredRef.current = filtered.length;
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const currentPage = Math.min(page, totalPages || 1);
  const paginatedDeals = useMemo(() => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [filtered, currentPage]);

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* Filtres actifs (puces retirables) */
  const prixLabel = (min: number | null, max: number | null) =>
    min !== null && max !== null ? `${min}–${max} €` : max !== null ? L.under(max) : L.over(min ?? 0);
  const actifs: { key: string; label: string; remove: () => void }[] = [
    ...(filters.dealLevel !== "all" ? [{ key: "niveau", label: levelTabs.find((l) => l.key === filters.dealLevel)?.label || "", remove: () => setFilters((f) => ({ ...f, dealLevel: "all" })) }] : []),
    ...filters.categories.map((c) => ({ key: `cat-${c}`, label: categoryLabels[c] || c, remove: () => setFilters((f) => ({ ...f, categories: f.categories.filter((x) => x !== c) })) })),
    ...filters.sizes.map((s) => ({ key: `taille-${s}`, label: `${L.size} ${libelleTaille(s, lang as "fr")}`, remove: () => setFilters((f) => ({ ...f, sizes: f.sizes.filter((x) => x !== s) })) })),
    ...(filters.proches && filters.sizes.some((k) => k.startsWith("p:")) ? [{ key: "proches", label: L.proches, remove: () => setFilters((f) => ({ ...f, proches: false })) }] : []),
    ...filters.brands.map((b) => ({ key: `marque-${b}`, label: b, remove: () => setFilters((f) => ({ ...f, brands: f.brands.filter((x) => x !== b) })) })),
    ...filters.merchants.map((m) => ({ key: `vendeur-${m}`, label: m, remove: () => setFilters((f) => ({ ...f, merchants: f.merchants.filter((x) => x !== m) })) })),
    ...(filters.minPrice !== null || filters.maxPrice !== null ? [{ key: "prix", label: prixLabel(filters.minPrice, filters.maxPrice), remove: () => setFilters((f) => ({ ...f, minPrice: null, maxPrice: null })) }] : []),
    ...(filters.minDiscount !== null ? [{ key: "remise", label: L.from(filters.minDiscount), remove: () => setFilters((f) => ({ ...f, minDiscount: null })) }] : []),
    ...(filters.verified ? [{ key: "verifie", label: L.verified, remove: () => setFilters((f) => ({ ...f, verified: false })) }] : []),
  ];
  const activeCount = actifs.length;
  // Un seul compteur : « 177 offres correspondant à vos critères sur 5 514 » dès qu'un filtre est actif.
  const compteur = filtered.length !== sourceDeals.length ? L.resultsOf(filtered.length, sourceDeals.length) : L.results(filtered.length);
  const toutEffacer = () => setFilters(() => defaultFilters);

  const genres: { key: "all" | "homme" | "femme" | "enfant"; label: string }[] = [
    { key: "all", label: L.all }, { key: "homme", label: L.homme }, { key: "femme", label: L.femme }, { key: "enfant", label: L.enfant },
  ];

  /* ── Contenus de chaque filtre : utilisés dans les listes déroulantes (ordinateur) et le panneau (mobile) ── */
  const contenu: Record<string, React.ReactNode> = {
    genre: (
      <div className="flex flex-wrap gap-1.5">
        {genres.map((g) => (
          <FilterChip key={g.key} label={g.label} active={gender === g.key} onClick={() => { setGender(g.key); setPage(1); }} />
        ))}
      </div>
    ),
    cat: (
      <div className="flex flex-wrap gap-1.5">
        {allCategories.filter((cat) => facettes.cat[cat] || filters.categories.includes(cat)).map((cat) => (
          <FilterChip key={cat} label={categoryLabels[cat] || cat} count={facettes.cat[cat] || 0} active={filters.categories.includes(cat)}
            onClick={() => setFilters((f) => ({ ...f, categories: toggle(f.categories, cat) }))} />
        ))}
      </div>
    ),
    taille: (
      <div>
        {mesTailles.length > 0 && filters.sizes.join() !== mesTailles.join() && (
          <button type="button" onClick={() => setFilters((f) => ({ ...f, sizes: mesTailles }))}
            className="mb-3 w-full text-left text-[11px] font-body px-3 py-2 border border-dashed border-foreground/25 hover:border-foreground/50">
            {L.mySizes} : <strong>{mesTailles.map((k) => libelleTaille(k, lang as "fr")).join(", ")}</strong>
          </button>
        )}
        {([
          ["pointure", L.pointure, tailles.pointure.filter((k) => Number(k.slice(2)) >= 35)],
          ["pointure-enfant", `${L.pointure} · ${L.enfantT}`, tailles.pointure.filter((k) => Number(k.slice(2)) < 35)],
          ["vetement", L.vetement, tailles.vetement],
          ["enfant", L.enfantT, tailles.enfant],
          ["unique", L.unique, tailles.unique],
        ] as [string, string, string[]][]).filter(([, , liste]) => liste.length).map(([fam, titre, liste]) => (
          <div key={fam} className="mb-3 last:mb-0">
            <p className="text-[9px] font-display uppercase tracking-widest text-foreground/45 mb-1.5">{titre}</p>
            <div className={fam.startsWith("pointure") ? "grid grid-cols-6 sm:grid-cols-8 gap-1" : "flex flex-wrap gap-1"}>
              {liste.map((k) => (
                <button key={k} type="button" aria-pressed={filters.sizes.includes(k)} title={`${facettes.taille[k] || 0}`}
                  onClick={() => setFilters((f) => ({ ...f, sizes: toggle(f.sizes, k) }))}
                  className={`text-[11px] font-display tabular-nums px-2 py-1.5 border transition-colors min-w-9 ${
                    filters.sizes.includes(k) ? "bg-primary text-primary-foreground border-primary" : "border-foreground/10 text-foreground/70 hover:border-foreground/40"
                  }`}>
                  {libelleTaille(k, lang as "fr")}
                </button>
              ))}
            </div>
          </div>
        ))}
        {tailles.pointure.length > 0 && (
          <label className="mt-3 flex items-start gap-2 text-[11px] font-body cursor-pointer">
            <input type="checkbox" checked={filters.proches} onChange={(e) => setFilters((f) => ({ ...f, proches: e.target.checked }))} className="mt-0.5 accent-current" />
            <span>{L.proches}<span className="block text-[10px] text-foreground/45">{L.prochesHint}</span></span>
          </label>
        )}
        <p className="text-[10px] font-body text-foreground/45 mt-2 leading-snug">
          {L.sizeNote(sansTailles.join(", "))}
        </p>
      </div>
    ),
    marque: (
      <div>
        <div className="relative mb-2">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-foreground/35" strokeWidth={1.5} />
          <input type="search" value={brandQuery} onChange={(e) => setBrandQuery(e.target.value)} placeholder={L.searchBrand} aria-label={L.searchBrand}
            className="w-full bg-transparent border border-foreground/15 pl-7 pr-2 py-1.5 text-[11px] font-body text-foreground placeholder:text-foreground/30 focus:outline-none focus:border-foreground/40" />
        </div>
        <div className={`flex flex-wrap gap-1.5 ${allBrandsOpen && !brandQuery ? "max-h-64 overflow-y-auto pr-1" : ""}`}>
          {brandsShown.length ? brandsShown.map((b) => (
            <FilterChip key={b} label={b} count={facettes.marque[b] || 0} active={filters.brands.includes(b)}
              onClick={() => setFilters((f) => ({ ...f, brands: toggle(f.brands, b) }))} />
          )) : <p className="text-[11px] font-body text-foreground/40">{L.noBrand}</p>}
        </div>
        {!brandQuery && nbMarquesDispo > MARQUES_VISIBLES && (
          <button type="button" onClick={() => setAllBrandsOpen((o) => !o)} className="mt-2 text-[10px] font-body text-foreground/50 hover:text-foreground underline">
            {allBrandsOpen ? L.lessBrands : L.moreBrands(nbMarquesDispo)}
          </button>
        )}
      </div>
    ),
    prix: (
      <div>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {PRIX.map((p, i) => (
            <FilterChip key={i} label={prixLabel(p.min, p.max)} count={facettes.prix[i]}
              active={filters.minPrice === p.min && filters.maxPrice === p.max}
              onClick={() => setFilters((f) => (f.minPrice === p.min && f.maxPrice === p.max ? { ...f, minPrice: null, maxPrice: null } : { ...f, minPrice: p.min, maxPrice: p.max }))} />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <PriceInput value={filters.minPrice} placeholder={t.minPrice} onChange={(v) => setFilters((f) => ({ ...f, minPrice: v }))} />
          <span className="text-foreground/30 text-[10px]">—</span>
          <PriceInput value={filters.maxPrice} placeholder={t.maxPrice} onChange={(v) => setFilters((f) => ({ ...f, maxPrice: v }))} />
          <span className="text-[10px] font-body text-foreground/30">€</span>
        </div>
      </div>
    ),
    remise: (
      <div>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {REMISES.map((r, i) => (
            <FilterChip key={r} label={L.from(r)} count={facettes.remise[i]} active={filters.minDiscount === r}
              onClick={() => setFilters((f) => ({ ...f, minDiscount: f.minDiscount === r ? null : r }))} />
          ))}
        </div>
        <FilterChip label={<><BadgeCheck className="w-3 h-3" strokeWidth={2} />{L.verified}</>} count={facettes.verifie} active={filters.verified}
          onClick={() => setFilters((f) => ({ ...f, verified: !f.verified }))} />
        <p className="text-[10px] font-body text-foreground/45 mt-1.5">{L.verifiedHint}</p>
      </div>
    ),
    vendeur: (
      <div className="flex flex-wrap gap-1.5">
        {allMerchants.filter((m) => facettes.vendeur[m] || filters.merchants.includes(m)).map((m) => (
          <FilterChip key={m} label={m.replace(/\s+(FR|EU)$/i, "")} count={facettes.vendeur[m] || 0} active={filters.merchants.includes(m)}
            onClick={() => setFilters((f) => ({ ...f, merchants: toggle(f.merchants, m) }))} />
        ))}
      </div>
    ),
    niveau: (
      <div className="flex flex-col gap-1.5 items-start">
        {levelTabs.map((tab) => (
          <FilterChip key={tab.key} active={filters.dealLevel === tab.key}
            count={tab.key === "all" ? Object.values(facettes.niveau).reduce((a, b) => a + b, 0) : facettes.niveau[tab.key] || 0}
            label={<>{tab.flames > 0 && <FlameIndicator count={tab.flames} className="scale-75" />}{tab.label}</>}
            onClick={() => setFilters((f) => ({ ...f, dealLevel: tab.key }))} />
        ))}
      </div>
    ),
  };

  // Valeur affichée sur chaque bouton de liste quand un filtre est actif (« Taille · 42 », « Marque · 2 »)
  const resume = (vals: string[]) => (vals.length === 0 ? "" : vals.length === 1 ? vals[0] : String(vals.length));
  const familles: { cle: string; titre: string; valeur: string; effacer: () => void; large?: boolean; cache?: boolean }[] = [
    { cle: "genre", titre: L.gender, valeur: gender !== "all" ? L[gender as "homme"] : "", effacer: () => { setGender("all"); setPage(1); } },
    { cle: "cat", titre: t.category, valeur: resume(filters.categories.map((c) => categoryLabels[c] || c)), effacer: () => setFilters((f) => ({ ...f, categories: [] })) },
    { cle: "taille", titre: L.size, valeur: resume(filters.sizes.map((k) => libelleTaille(k, lang as "fr"))), effacer: () => setFilters((f) => ({ ...f, sizes: [] })), large: true,
      cache: !Object.values(tailles).some((v) => v.length) && !filters.sizes.length },
    { cle: "marque", titre: t.brand, valeur: resume(filters.brands), effacer: () => setFilters((f) => ({ ...f, brands: [] })), large: true },
    { cle: "prix", titre: t.price, valeur: filters.minPrice !== null || filters.maxPrice !== null ? prixLabel(filters.minPrice, filters.maxPrice) : "", effacer: () => setFilters((f) => ({ ...f, minPrice: null, maxPrice: null })) },
    { cle: "remise", titre: L.discountShort, valeur: [filters.minDiscount !== null ? `−${filters.minDiscount} %` : "", filters.verified ? "✓" : ""].filter(Boolean).join(" "),
      effacer: () => setFilters((f) => ({ ...f, minDiscount: null, verified: false })) },
    { cle: "vendeur", titre: t.seller, valeur: resume(filters.merchants.map((m) => m.replace(/\s+(FR|EU)$/i, ""))), effacer: () => setFilters((f) => ({ ...f, merchants: [] })) },
    { cle: "niveau", titre: L.level, valeur: filters.dealLevel !== "all" ? levelTabs.find((l) => l.key === filters.dealLevel)?.label || "" : "", effacer: () => setFilters((f) => ({ ...f, dealLevel: "all" })) },
  ];

  for (const fa of familles) if (masquer.includes(fa.cle)) fa.cache = true;

  /* ── Panneau plein écran (mobile) ── */
  const panneau = (
    <div>
      {familles.filter((fa) => !fa.cache).map((fa, i) => (
        <FilterSection key={fa.cle} title={fa.titre} defaultOpen={i < 3 || !!fa.valeur} badge={fa.valeur ? 1 : 0}>
          {contenu[fa.cle]}
        </FilterSection>
      ))}
    </div>
  );

  const triLabel = sortOptions.find((o) => o.key === sort)?.label;

  return (
    <div>
      {/* Barre de filtres collante, sous l'en-tête du site */}
      <div ref={barreRef} className="sticky z-30 bg-background/95 backdrop-blur-sm -mx-4 px-4 md:-mx-6 md:px-6 py-2 border-b border-foreground/8 mb-4 transition-[top] duration-300" style={{ top: "var(--haut-entete, 0px)" }}>
        {!mobile ? (
          <div className="flex items-center gap-2 flex-wrap">
            <Popover open={ouvert === "tri"} onOpenChange={(o) => setOuvert(o ? "tri" : null)}>
              <PopoverTrigger asChild>
                <button type="button" className="inline-flex items-center gap-1.5 text-[10px] font-display uppercase tracking-wider px-3 py-2 border border-foreground/15 hover:border-foreground/40">
                  {t.sortBy} : <span className="text-foreground">{triLabel}</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${ouvert === "tri" ? "rotate-180" : ""}`} strokeWidth={1.5} />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" side="bottom" avoidCollisions={false} className="w-56 p-1 rounded-none">
                {sortOptions.map((o) => (
                  <button key={o.key} type="button" onClick={() => { setSort(o.key); setOuvert(null); }}
                    className={`w-full text-left text-[11px] font-body px-3 py-2 hover:bg-foreground/5 ${sort === o.key ? "font-semibold" : "text-foreground/70"}`}>
                    {o.label}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
            <span className="w-px h-6 bg-foreground/10 mx-1" />
            {familles.filter((fa) => !fa.cache).map((fa) => (
              <Popover key={fa.cle} open={ouvert === fa.cle} onOpenChange={(o) => setOuvert(o ? fa.cle : null)}>
                <PopoverTrigger asChild>
                  <button type="button"
                    className={`inline-flex items-center gap-1.5 text-[10px] font-display uppercase tracking-wider px-3 py-2 border transition-colors ${
                      fa.valeur ? "bg-primary text-primary-foreground border-primary" : "border-foreground/15 text-foreground/70 hover:border-foreground/40 hover:text-foreground"
                    }`}>
                    {fa.titre}{fa.valeur && <span className="normal-case tracking-normal font-body max-w-28 truncate">· {fa.valeur}</span>}
                    <ChevronDown className={`w-3 h-3 transition-transform ${ouvert === fa.cle ? "rotate-180" : ""}`} strokeWidth={1.5} />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" side="bottom" avoidCollisions={false} className={`${fa.large ? "w-[26rem]" : "w-80"} p-0 rounded-none flex flex-col max-h-[min(70vh,var(--radix-popover-content-available-height))]`}>
                  <div className="p-4 overflow-y-auto min-h-0">{contenu[fa.cle]}</div>
                  <div className="flex items-center justify-between gap-2 border-t border-foreground/8 p-3">
                    <button type="button" onClick={fa.effacer} disabled={!fa.valeur}
                      className="text-[10px] font-display uppercase tracking-wider px-3 py-2 border border-foreground/15 disabled:opacity-30">{L.clear}</button>
                    <button type="button" onClick={() => setOuvert(null)}
                      className="text-[10px] font-display uppercase tracking-wider px-3 py-2 bg-primary text-primary-foreground">{L.see(filtered.length)}</button>
                  </div>
                </PopoverContent>
              </Popover>
            ))}
            <span className="ml-auto text-[11px] font-body text-foreground/50 tabular-nums" aria-live="polite" data-compteur>{compteur}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <label className="flex-1 relative">
              <span className="sr-only">{L.sortMobile}</span>
              <ArrowUpDown className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-foreground/60" strokeWidth={1.5} aria-hidden="true" />
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label={L.sortMobile}
                className="w-full appearance-none bg-transparent border border-foreground/15 pl-8 pr-7 py-2.5 text-[10px] font-display uppercase tracking-wider text-foreground focus:outline-none">
                {sortOptions.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
              <ChevronDown className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
            </label>
            <button type="button" onClick={() => setShowFilters(true)}
              className="flex-1 flex items-center justify-center gap-2 text-[10px] font-display uppercase tracking-wider px-3 py-2.5 bg-primary text-primary-foreground">
              <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
              {t.filters}{activeCount > 0 && ` (${activeCount})`}
            </button>
          </div>
        )}
      </div>

      {/* Filtres actifs */}
      {activeCount > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap mb-4" aria-label={L.active}>
          {actifs.map((a) => (
            <button key={a.key} type="button" onClick={a.remove}
              className="inline-flex items-center gap-1 text-[10px] font-body px-2 py-1 bg-foreground/[0.06] text-foreground/80 hover:bg-foreground/10 transition-colors">
              {a.label}
              <X className="w-3 h-3" strokeWidth={1.5} />
            </button>
          ))}
          <button type="button" onClick={toutEffacer} className="text-[10px] font-body text-foreground/75 hover:text-foreground underline ml-1">{t.clearAll}</button>
        </div>
      )}

      {/* Panneau plein écran (mobile) */}
      {showFilters && mobile && (
        <div className="fixed inset-0 z-[60] bg-background flex flex-col" role="dialog" aria-modal="true" aria-label={t.filters}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-foreground/8">
            <span className="text-[11px] font-display uppercase tracking-widest">{t.filters}{activeCount > 0 && ` (${activeCount})`}</span>
            <button type="button" onClick={() => setShowFilters(false)} className="p-2 -mr-2" aria-label="Fermer">
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5">{panneau}</div>
          <div className="border-t border-foreground/8 p-4 flex items-center gap-3 bg-background">
            <button type="button" onClick={toutEffacer} disabled={!activeCount}
              className="text-[10px] font-display uppercase tracking-wider px-4 py-3 border border-foreground/15 disabled:opacity-30">
              {L.reset}
            </button>
            <button type="button" onClick={() => { setShowFilters(false); window.scrollTo({ top: 0 }); }}
              className="flex-1 text-[10px] font-display uppercase tracking-wider px-4 py-3 bg-primary text-primary-foreground">
              {L.see(filtered.length)}
            </button>
          </div>
        </div>
      )}

      {mobile && <p className="font-body text-xs text-foreground/75 mb-4" aria-live="polite" data-compteur>{compteur}</p>}

      {filtered.length === 0 ? (
        <div className="text-center py-16">
          <p className="font-body text-sm text-foreground/50">{L.empty}</p>
          {activeCount > 0 && (
            <>
              <p className="font-body text-xs text-foreground/40 mt-3 mb-3">{L.emptyHint}</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {actifs.map((a) => (
                  <button key={a.key} type="button" onClick={a.remove}
                    className="inline-flex items-center gap-1 text-[10px] font-body px-2 py-1 bg-foreground/[0.06] hover:bg-foreground/10">
                    {a.label} <X className="w-3 h-3" strokeWidth={1.5} />
                  </button>
                ))}
              </div>
              <button type="button" onClick={toutEffacer} className="mt-4 text-[10px] font-display uppercase tracking-wider px-4 py-2 border border-foreground/20 hover:border-foreground/50">
                {L.reset}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {children(paginatedDeals)}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-12 pb-8">
              <button type="button" onClick={() => handlePageChange(currentPage - 1)} disabled={currentPage <= 1} aria-label="Page précédente"
                className="text-[10px] font-display uppercase tracking-wider px-4 py-2 border border-foreground/15 text-foreground/75 hover:text-foreground hover:border-foreground/30 transition-colors disabled:opacity-30 disabled:pointer-events-none">
                ←
              </button>
              {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 7 || currentPage <= 4) pageNum = i + 1;
                else if (currentPage >= totalPages - 3) pageNum = totalPages - 6 + i;
                else pageNum = currentPage - 3 + i;
                return (
                  <button key={pageNum} type="button" onClick={() => handlePageChange(pageNum)} aria-current={pageNum === currentPage ? "page" : undefined}
                    className={`text-[10px] font-display w-8 h-8 flex items-center justify-center border transition-colors ${
                      pageNum === currentPage ? "bg-primary text-primary-foreground border-primary" : "border-foreground/15 text-foreground/75 hover:text-foreground hover:border-foreground/30"
                    }`}>
                    {pageNum}
                  </button>
                );
              })}
              <button type="button" onClick={() => handlePageChange(currentPage + 1)} disabled={currentPage >= totalPages} aria-label="Page suivante"
                className="text-[10px] font-display uppercase tracking-wider px-4 py-2 border border-foreground/15 text-foreground/75 hover:text-foreground hover:border-foreground/30 transition-colors disabled:opacity-30 disabled:pointer-events-none">
                →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default DealFilters;
