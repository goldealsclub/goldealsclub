import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, ReferenceArea } from "recharts";
import { ChevronDown, X, ExternalLink, Search, SlidersHorizontal, RotateCcw, Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { kpiDefs, graphesDefs } from "@/lib/admin-kpi-definitions";
import { useAdminT } from "@/lib/admin-i18n";
import { Carte, Grille, Evolution, Indisponible, Cadre, Graphe, Infobulle, Choix, ENCRE, AXE, type Mesure } from "./ui";
import type { PeriodeResolue, Historique } from "./PeriodSelector";

/* ------------------------------------------------------------------ */
/* Types de /api/admin-deals                                           */
/* ------------------------------------------------------------------ */
type Kpi = { valeur: number | null; mesure: Mesure; precedente: number | null; comparable: boolean };
type Tranche = { debut: string; fin: string; nouveaux: number | null; nouveauxPartiel: boolean; clics: number | null; favoris: number | null; evPartiel: boolean };
type LigneClassement = { nom: string; offres: number; remiseMediane: number | null; remise50: number; clics: number | null; favoris: number | null };
export type Ligne = {
  id: string; titre: string | null; marque: string | null; marchand: string | null; categorie: string | null;
  prixInitial: number | null; prix: number | null; remise: number | null; detecte: string | null; initiale: boolean;
  vuLe: string | null; enLigne: boolean; lien: string | null; clics: number | null; favoris: number | null;
};
export type DonneesDeals = {
  periode: PeriodeResolue;
  mesures: { historiqueDepuis: string; nouveauxDepuis: string; majCatalogue: string; evenements: { disponible: boolean; raison: string | null; depuis: string | null; misEnService: string | null } };
  historique: Historique;
  filtresActifs: boolean;
  kpi: Record<"nouveaux" | "offres" | "remiseMediane" | "remise50" | "marques" | "marchands" | "clics" | "favoris", Kpi>;
  serie: Tranche[];
  classements: { marques: { total: number; lignes: LigneClassement[] }; marchands: { total: number; lignes: LigneClassement[] } };
  detail: { type: string; valeur: string; total: number; apresRecherche: number; somme: { offres: number; clics: number; favoris: number }; page: number; pages: number; tri: string; lignes: Ligne[] };
  options: { marques: { nom: string; n: number }[]; marchands: { nom: string; n: number }[]; categories: { nom: string; n: number }[] };
};

export type Params = Record<string, string>;
type SetParams = (maj: Params, options?: { garderPage?: boolean }) => void;

const CATEGORIES: Record<string, { fr: string; en: string }> = {
  sneakers: { fr: "Sneakers", en: "Sneakers" }, "t-shirts": { fr: "T-shirts", en: "T-shirts" }, pantalons: { fr: "Pantalons", en: "Trousers" },
  hoodies: { fr: "Hoodies & sweats", en: "Hoodies & sweats" }, vestes: { fr: "Vestes", en: "Jackets" }, accessoires: { fr: "Accessoires", en: "Accessories" }, autres: { fr: "Autres", en: "Other" },
};

/* ------------------------------------------------------------------ */
/* Liste à cocher avec recherche                                        */
/* ------------------------------------------------------------------ */
function MultiChoix({ libelle, options, valeurs, onChange, etiquette }: {
  libelle: string; options: { nom: string; n: number }[]; valeurs: string[]; onChange: (v: string[]) => void; etiquette?: (n: string) => string;
}) {
  const { t, nb } = useAdminT();
  const [q, setQ] = useState("");
  const visibles = useMemo(() => options.filter((o) => (etiquette ? etiquette(o.nom) : o.nom).toLowerCase().includes(q.toLowerCase())).slice(0, 200), [options, q, etiquette]);
  const sel = new Set(valeurs);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[11px] transition-colors ${valeurs.length ? "border-foreground/60 text-foreground" : "border-foreground/15 text-foreground/70 hover:border-foreground/40"}`}>
          {libelle}{valeurs.length > 0 && <span className="bg-foreground text-background rounded-full px-1.5 text-[9px] tabular-nums">{valeurs.length}</span>}
          <ChevronDown className="w-3 h-3 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0 rounded-none border-foreground/15" align="start">
        <div className="p-2 border-b border-foreground/10 flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-foreground/40" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.f_rechercher} className="w-full bg-transparent text-xs focus:outline-none" />
        </div>
        <ul className="max-h-64 overflow-y-auto py-1" role="listbox" aria-multiselectable>
          {visibles.length === 0 && <li className="px-3 py-2 text-xs text-foreground/50">{t.f_aucun}</li>}
          {visibles.map((o) => (
            <li key={o.nom}>
              <label className="flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-foreground/5 cursor-pointer">
                <input type="checkbox" checked={sel.has(o.nom)} onChange={() => onChange(sel.has(o.nom) ? valeurs.filter((v) => v !== o.nom) : [...valeurs, o.nom])} className="accent-foreground" />
                <span className="flex-1 truncate">{etiquette ? etiquette(o.nom) : o.nom}</span>
                <span className="text-[10px] text-foreground/40 tabular-nums">{nb(o.n)}</span>
              </label>
            </li>
          ))}
        </ul>
        {valeurs.length > 0 && (
          <button onClick={() => onChange([])} className="w-full border-t border-foreground/10 px-3 py-2 text-[10px] font-display uppercase tracking-widest text-foreground/60 hover:text-foreground text-left">{t.reinitialiser}</button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Champ numérique appliqué à la validation (Entrée ou sortie du champ). */
function ChampNombre({ valeur, onChange, placeholder, label, largeur = "w-16" }: { valeur: string; onChange: (v: string) => void; placeholder: string; label: string; largeur?: string }) {
  const [v, setV] = useState(valeur);
  useEffect(() => setV(valeur), [valeur]);
  const valider = () => { if (v !== valeur) onChange(v); };
  return (
    <input type="number" inputMode="decimal" min={0} value={v} placeholder={placeholder} aria-label={label}
      onChange={(e) => setV(e.target.value)} onBlur={valider} onKeyDown={(e) => e.key === "Enter" && valider()}
      className={`${largeur} border border-foreground/15 bg-background px-2 py-1.5 text-[11px] tabular-nums focus:outline-none focus:border-foreground/50`} />
  );
}

/* ------------------------------------------------------------------ */
/* Explorateur                                                         */
/* ------------------------------------------------------------------ */
export default function DealsExplorer({ donnees, params, setParams, chargement, erreur }: {
  donnees: DonneesDeals | null; params: Params; setParams: SetParams; chargement: boolean; erreur: string | null;
}) {
  const { t, lang, nb, eur, jour, instant } = useAdminT();
  const K = kpiDefs(lang);
  const G = graphesDefs(lang);
  const refDetail = useRef<HTMLDivElement>(null);
  const refClassements = useRef<HTMLDivElement>(null);
  const [recherche, setRecherche] = useState(params.recherche || "");
  useEffect(() => setRecherche(params.recherche || ""), [params.recherche]);
  // Recherche appliquée après une courte pause de frappe.
  useEffect(() => {
    if (recherche === (params.recherche || "")) return;
    const id = setTimeout(() => setParams({ recherche }), 350);
    return () => clearTimeout(id);
  }, [recherche]); // eslint-disable-line react-hooks/exhaustive-deps

  const liste = (k: string) => (params[k] ? params[k].split("|").filter(Boolean) : []);
  const etiquetteCat = (c: string) => CATEGORIES[c]?.[lang] || c;
  const portee = params.portee === "actives" ? "actives" : "nouvelles";

  const ouvrirDetail = (detail: string, detailValeur = "", tri?: string) => {
    setParams({ detail, detailValeur, ...(tri ? { tri } : {}) });
    setTimeout(() => refDetail.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // Filtres actifs, affichés en pastilles.
  const pastilles: { cle: string; texte: string; retirer: () => void }[] = [];
  for (const [k, lib] of [["marques", t.f_marques], ["marchands", t.f_marchands], ["categories", t.f_categories]] as const)
    for (const v of liste(k)) pastilles.push({ cle: k + v, texte: `${lib} : ${k === "categories" ? etiquetteCat(v) : v}`, retirer: () => setParams({ [k]: liste(k).filter((x) => x !== v).join("|") }) });
  if (params.prixMin) pastilles.push({ cle: "pmin", texte: `${t.f_prix} ≥ ${eur(+params.prixMin, 0)}`, retirer: () => setParams({ prixMin: "" }) });
  if (params.prixMax) pastilles.push({ cle: "pmax", texte: `${t.f_prix} ≤ ${eur(+params.prixMax, 0)}`, retirer: () => setParams({ prixMax: "" }) });
  if (params.remiseMin) pastilles.push({ cle: "rmin", texte: `${t.f_remiseMin} ${params.remiseMin} %`, retirer: () => setParams({ remiseMin: "" }) });
  const reinitialiser = () => setParams({ marques: "", marchands: "", categories: "", prixMin: "", prixMax: "", remiseMin: "", detail: "", detailValeur: "", recherche: "" });

  const barreFiltres = (
    <div className="border border-foreground/10 p-4 space-y-3 mb-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 mr-1 inline-flex items-center gap-1.5"><SlidersHorizontal className="w-3.5 h-3.5" />{t.filtres}</span>
        <MultiChoix libelle={t.f_marques} options={donnees?.options.marques || []} valeurs={liste("marques")} onChange={(v) => setParams({ marques: v.join("|") })} />
        <MultiChoix libelle={t.f_marchands} options={donnees?.options.marchands || []} valeurs={liste("marchands")} onChange={(v) => setParams({ marchands: v.join("|") })} />
        <MultiChoix libelle={t.f_categories} options={donnees?.options.categories || []} valeurs={liste("categories")} onChange={(v) => setParams({ categories: v.join("|") })} etiquette={etiquetteCat} />
        <span className="inline-flex items-center gap-1 text-[11px] text-foreground/60">
          {t.f_prix}
          <ChampNombre valeur={params.prixMin || ""} onChange={(v) => setParams({ prixMin: v })} placeholder={t.f_prixMin} label={`${t.f_prix} ${t.f_prixMin}`} />
          –
          <ChampNombre valeur={params.prixMax || ""} onChange={(v) => setParams({ prixMax: v })} placeholder={t.f_prixMax} label={`${t.f_prix} ${t.f_prixMax}`} />
        </span>
        <label className="inline-flex items-center gap-1 text-[11px] text-foreground/60">
          {t.f_remiseMin}
          <select value={params.remiseMin || ""} onChange={(e) => setParams({ remiseMin: e.target.value })}
            className="border border-foreground/15 bg-background px-2 py-1.5 text-[11px] focus:outline-none focus:border-foreground/50">
            <option value="">{t.f_tous}</option>
            {[10, 20, 30, 40, 50, 60, 70].map((r) => <option key={r} value={r}>−{r} %</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 mr-1">{t.portee}</span>
        <Choix actif={portee === "nouvelles"} onClick={() => setParams({ portee: "nouvelles" })}>{t.portee_nouvelles}</Choix>
        <Choix actif={portee === "actives"} onClick={() => setParams({ portee: "actives" })}>{t.portee_actives}</Choix>
      </div>
      {pastilles.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[10px] font-display uppercase tracking-widest text-foreground/40 mr-1">{t.filtresActifs}</span>
          {pastilles.map((p) => (
            <button key={p.cle} onClick={p.retirer} className="inline-flex items-center gap-1 bg-foreground/[0.06] hover:bg-foreground/10 px-2 py-1 text-[11px]">
              {p.texte} <X className="w-3 h-3" aria-label="×" />
            </button>
          ))}
          <button onClick={reinitialiser} className="inline-flex items-center gap-1 ml-1 text-[10px] font-display uppercase tracking-widest text-foreground/60 hover:text-foreground border-b border-foreground/30">
            <RotateCcw className="w-3 h-3" /> {t.reinitialiser}
          </button>
        </div>
      )}
    </div>
  );

  if (erreur && !donnees) return <>{barreFiltres}<Indisponible raison={t.historiqueIndispo} /></>;
  if (!donnees) return <>{barreFiltres}<div className="h-40 border border-foreground/10 animate-pulse" /></>;

  const d = donnees;
  const ev = d.mesures.evenements;
  const evOk = ev.disponible;
  const k = d.kpi;
  const notePartielle = (m: Mesure, depuis: string | null) => (m === "partielle" && depuis ? t.mesurePartielle(jour(depuis)) : undefined);
  const detailActif = d.detail.type + ":" + d.detail.valeur;
  const evRaison = !evOk ? (ev.raison === "base_injoignable" ? t.ev_base_injoignable : t.ev_collecte_non_configuree) : null;

  // Données des graphes (null = non mesuré : pas de barre).
  const serie0Annees = new Set(d.serie.map((s) => s.debut.slice(0, 4))).size;
  const serie = d.serie.map((s) => ({
    ...s,
    etiquette: d.periode.granularite === "mois"
      ? new Date(s.debut + "T12:00:00Z").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "short", year: "2-digit", timeZone: "UTC" })
      : jour(s.debut) + (serie0Annees > 1 ? ` ${s.debut.slice(2, 4)}` : ""),
    etiquetteLongue: s.debut === s.fin ? jour(s.debut, true) : `${jour(s.debut)} → ${jour(s.fin, true)}`,
  }));
  const nonMesuresN = serie.filter((s) => s.nouveaux === null);
  const nonMesuresC = serie.filter((s) => s.clics === null);

  const classementBloc = (cle: "marques" | "marchands") => {
    const c = d.classements[cle];
    const def = cle === "marques" ? G.classementMarques : G.classementMarchands;
    const type = cle === "marques" ? "marque" : "marchand";
    return (
      <Cadre titre={def.titre} description={def.description}
        droite={
          <div className="flex gap-1" role="group" aria-label={t.classerPar}>
            <Choix actif={(params.classementTri || "offres") === "offres"} onClick={() => setParams({ classementTri: "offres" }, { garderPage: true })}>{t.c_offres}</Choix>
            <Choix actif={params.classementTri === "remise"} onClick={() => setParams({ classementTri: "remise" }, { garderPage: true })}>{t.c_remise}</Choix>
            <Choix actif={params.classementTri === "clics"} disabled={!evOk} title={evRaison || undefined} onClick={() => setParams({ classementTri: "clics" }, { garderPage: true })}>{t.c_clics}</Choix>
          </div>
        }>
        {c.lignes.length === 0 ? <p className="text-xs text-foreground/50">{t.aucuneLigne}</p> : (
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-[11px] tabular-nums">
              <thead>
                <tr className="text-left font-display uppercase tracking-wider text-[9px] text-foreground/45 border-b border-foreground/10">
                  <th className="py-2 px-1 font-normal">{t.col_nom}</th>
                  <th className="py-2 px-1 font-normal text-right">{t.col_offres}</th>
                  <th className="py-2 px-1 font-normal text-right">{t.col_remiseMed}</th>
                  <th className="py-2 px-1 font-normal text-right">{t.col_remise50}</th>
                  <th className="py-2 px-1 font-normal text-right">{t.col_clics}</th>
                  <th className="py-2 px-1 font-normal text-right hidden sm:table-cell">{t.col_favoris}</th>
                </tr>
              </thead>
              <tbody>
                {c.lignes.map((l) => {
                  const actif = detailActif === `${type}:${l.nom}`;
                  return (
                    <tr key={l.nom} onClick={() => ouvrirDetail(type, l.nom)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && ouvrirDetail(type, l.nom)}
                      className={`border-b border-foreground/5 cursor-pointer hover:bg-foreground/[0.04] focus:outline-none focus:bg-foreground/[0.06] ${actif ? "bg-foreground/[0.07]" : ""}`}>
                      <td className="py-2 px-1 max-w-[10rem] truncate underline decoration-foreground/20 underline-offset-4">{l.nom}</td>
                      <td className="py-2 px-1 text-right">{nb(l.offres)}</td>
                      <td className="py-2 px-1 text-right">{l.remiseMediane != null ? `−${nb(l.remiseMediane)} %` : "—"}</td>
                      <td className="py-2 px-1 text-right">{nb(l.remise50)}</td>
                      <td className="py-2 px-1 text-right">{evOk ? nb(l.clics) : <span className="text-foreground/30">—</span>}</td>
                      <td className="py-2 px-1 text-right hidden sm:table-cell">{evOk ? nb(l.favoris) : <span className="text-foreground/30">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {c.total > c.lignes.length && <p className="text-[10px] text-foreground/40 mt-2">{t.autres(c.total - c.lignes.length)}</p>}
          </div>
        )}
      </Cadre>
    );
  };

  // Titre du détail.
  const dt = d.detail;
  const titreDetail = (() => {
    switch (dt.type) {
      case "nouveaux": return t.d_nouveaux;
      case "remise50": return t.d_remise50;
      case "marque": return `${t.d_marque} : ${dt.valeur}`;
      case "marchand": return `${t.d_marchand} : ${dt.valeur}`;
      case "tranche": { const [a, b] = dt.valeur.split(":"); return `${t.d_tranche} ${a === b ? jour(a, true) : `${jour(a)} → ${jour(b, true)}`}`; }
      case "clics": case "favoris": {
        const base = dt.type === "clics" ? t.d_clics : t.d_favoris;
        if (!dt.valeur) return base;
        const [a, b] = dt.valeur.split(":"); return `${base} · ${a === b ? jour(a, true) : `${jour(a)} → ${jour(b, true)}`}`;
      }
      default: return portee === "actives" ? t.d_base_actives : t.d_base_nouvelles;
    }
  })();

  return (
    <div className={chargement ? "opacity-60 transition-opacity" : "transition-opacity"}>
      {barreFiltres}

      {/* KPI */}
      <Grille>
        <Carte def={K.nouveaux} valeur={nb(k.nouveaux.valeur)} mesure={k.nouveaux.mesure} actif={dt.type === "nouveaux"}
          onOuvrir={() => ouvrirDetail("nouveaux", "", "recence")}
          evolution={<Evolution actuel={k.nouveaux.valeur} precedent={k.nouveaux.precedente} comparable={k.nouveaux.comparable} />}
          alerte={notePartielle(k.nouveaux.mesure, d.mesures.nouveauxDepuis)} />
        <Carte def={K.remiseMediane} valeur={k.remiseMediane.valeur != null ? `−${nb(k.remiseMediane.valeur)} %` : t.aucuneOffre} mesure={k.remiseMediane.mesure}
          onOuvrir={k.offres.valeur ? () => ouvrirDetail("base", "", "remise") : undefined}
          evolution={<Evolution actuel={k.remiseMediane.valeur} precedent={k.remiseMediane.precedente} comparable={k.remiseMediane.comparable} points />}
          sous={k.offres.valeur != null ? `${nb(k.offres.valeur)} ${t.col_offres.toLowerCase()}` : undefined} />
        <Carte def={K.remise50} valeur={nb(k.remise50.valeur)} mesure={k.remise50.mesure} actif={dt.type === "remise50"}
          onOuvrir={() => ouvrirDetail("remise50", "", "remise")}
          evolution={<Evolution actuel={k.remise50.valeur} precedent={k.remise50.precedente} comparable={k.remise50.comparable} />}
          alerte={notePartielle(k.remise50.mesure, portee === "actives" ? d.mesures.historiqueDepuis : d.mesures.nouveauxDepuis)} />
        <Carte def={K.offresPeriode} valeur={nb(k.offres.valeur)} mesure={k.offres.mesure} actif={dt.type === "base"}
          onOuvrir={() => ouvrirDetail("base")}
          sous={portee === "actives" ? t.portee_actives : t.portee_nouvelles}
          evolution={<Evolution actuel={k.offres.valeur} precedent={k.offres.precedente} comparable={k.offres.comparable} />} />
        <Carte def={K.marquesPeriode} valeur={nb(k.marques.valeur)} mesure={k.marques.mesure}
          onOuvrir={() => refClassements.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          evolution={<Evolution actuel={k.marques.valeur} precedent={k.marques.precedente} comparable={k.marques.comparable} />} />
        <Carte def={K.marchandsPeriode} valeur={nb(k.marchands.valeur)} mesure={k.marchands.mesure}
          onOuvrir={() => refClassements.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          evolution={<Evolution actuel={k.marchands.valeur} precedent={k.marchands.precedente} comparable={k.marchands.comparable} />} />
        <Carte def={K.clicsSortants} valeur={evOk ? nb(k.clics.valeur) : "—"} mesure={evOk ? k.clics.mesure : undefined} actif={dt.type === "clics"}
          onOuvrir={evOk && k.clics.valeur != null ? () => ouvrirDetail("clics", "", "clics") : undefined}
          sous={evOk ? undefined : evRaison}
          evolution={evOk ? <Evolution actuel={k.clics.valeur} precedent={k.clics.precedente} comparable={k.clics.comparable} /> : undefined}
          alerte={notePartielle(k.clics.mesure, ev.depuis)} />
        <Carte def={K.favoris} valeur={evOk ? nb(k.favoris.valeur) : "—"} mesure={evOk ? k.favoris.mesure : undefined} actif={dt.type === "favoris"}
          onOuvrir={evOk && k.favoris.valeur != null ? () => ouvrirDetail("favoris", "", "favoris") : undefined}
          sous={evOk ? undefined : evRaison}
          evolution={evOk ? <Evolution actuel={k.favoris.valeur} precedent={k.favoris.precedente} comparable={k.favoris.comparable} /> : undefined}
          alerte={notePartielle(k.favoris.mesure, ev.depuis)} />
      </Grille>
      <p className="text-[11px] text-foreground/45 mt-2 leading-relaxed flex items-start gap-1.5">
        <Info className="w-3 h-3 mt-0.5 shrink-0" />
        <span>
          {lang === "fr" ? "Historique des offres suivi depuis le " : "Offer history tracked since "}{jour(d.mesures.historiqueDepuis, true)}
          {lang === "fr" ? " ; nouvelles offres comptées à partir du " : "; new offers counted from "}{jour(d.mesures.nouveauxDepuis, true)}
          {lang === "fr" ? ". Dernier relevé : " : ". Latest snapshot: "}{instant(d.mesures.majCatalogue)}.{" "}
          {evOk ? <>{ev.depuis ? t.ev_depuis(jour(ev.depuis, true)) : ""} {t.ev_consentement}</> : evRaison}
        </span>
      </p>

      {/* Évolution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
        <Graphe titre={G.evolutionNouveaux.titre} description={G.evolutionNouveaux.description}>
          <BarChart data={serie} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap={serie.length > 40 ? 1 : 4}
            onClick={(e: { activePayload?: { payload: Tranche }[] }) => { const p = e?.activePayload?.[0]?.payload; if (p && p.nouveaux != null) ouvrirDetail("tranche", `${p.debut}:${p.fin}`, "remise"); }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
            {nonMesuresN.length > 0 && <ReferenceArea x1={nonMesuresN[0].etiquette} x2={nonMesuresN[nonMesuresN.length - 1].etiquette} fill="hsl(var(--foreground) / 0.04)" ifOverflow="extendDomain"
              label={{ value: t.nonMesureCourt, position: "insideTop", fontSize: 10, fill: "hsl(var(--foreground) / 0.4)" }} />}
            <XAxis dataKey="etiquette" tick={AXE} tickLine={false} axisLine={false} minTickGap={12} />
            <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }}
              content={<Infobulle lignes={(p: Tranche) => [[t.nouveauxTooltip, p.nouveaux == null ? t.nonMesureCourt : nb(p.nouveaux) + (p.nouveauxPartiel ? ` (${t.partiel})` : "")]]} />} />
            <Bar dataKey="nouveaux" fill={ENCRE} radius={[4, 4, 0, 0]} cursor="pointer">
              {serie.map((s) => <Cell key={s.debut} fill={ENCRE} fillOpacity={detailActif === `tranche:${s.debut}:${s.fin}` ? 1 : s.nouveauxPartiel ? 0.35 : 0.85} />)}
            </Bar>
          </BarChart>
        </Graphe>
        {evOk ? (
          <Graphe titre={G.evolutionClics.titre} description={G.evolutionClics.description}>
            <BarChart data={serie} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap={serie.length > 40 ? 1 : 4}
              onClick={(e: { activePayload?: { payload: Tranche }[] }) => { const p = e?.activePayload?.[0]?.payload; if (p && p.clics) ouvrirDetail("clics", `${p.debut}:${p.fin}`, "clics"); }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
              {nonMesuresC.length > 0 && <ReferenceArea x1={nonMesuresC[0].etiquette} x2={nonMesuresC[nonMesuresC.length - 1].etiquette} fill="hsl(var(--foreground) / 0.04)" ifOverflow="extendDomain"
                label={{ value: t.nonMesureCourt, position: "insideTop", fontSize: 10, fill: "hsl(var(--foreground) / 0.4)" }} />}
              <XAxis dataKey="etiquette" tick={AXE} tickLine={false} axisLine={false} minTickGap={12} />
              <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }}
                content={<Infobulle lignes={(p: Tranche) => [[t.clicsTooltip, p.clics == null ? t.nonMesureCourt : nb(p.clics) + (p.evPartiel ? ` (${t.partiel})` : "")], [t.col_favoris, p.favoris == null ? "—" : nb(p.favoris)]]} />} />
              <Bar dataKey="clics" fill={ENCRE} radius={[4, 4, 0, 0]} cursor="pointer" fillOpacity={0.85} />
            </BarChart>
          </Graphe>
        ) : (
          <Cadre titre={G.evolutionClics.titre} description={G.evolutionClics.description}>
            <Indisponible raison={evRaison || ""} />
          </Cadre>
        )}
      </div>

      {/* Classements */}
      <div ref={refClassements} className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6 scroll-mt-24">
        {classementBloc("marques")}
        {classementBloc("marchands")}
      </div>

      {/* Détail */}
      <div ref={refDetail} className="border border-foreground/10 p-5 mt-6 scroll-mt-24">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-[11px] uppercase tracking-[0.18em] text-foreground/70">{G.detail.titre}</h3>
            <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-1">{G.detail.description}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span data-detail-titre className="inline-flex items-center gap-2 bg-foreground text-background px-3 py-1.5 text-[11px]">
            <strong className="font-medium">{titreDetail}</strong>
            <span className="opacity-70 tabular-nums">· {t.d_resultats(dt.apresRecherche, dt.total)}
              {evOk && dt.somme.clics > 0 ? ` · ${t.d_totalClics(dt.somme.clics)}` : ""}
              {evOk && dt.somme.favoris > 0 ? ` · ${t.d_totalFav(dt.somme.favoris)}` : ""}</span>
            {dt.type !== "base" && (
              <button onClick={() => setParams({ detail: "", detailValeur: "" })} className="ml-1 opacity-80 hover:opacity-100" aria-label={t.d_fermer} title={t.d_fermer}><X className="w-3.5 h-3.5" /></button>
            )}
          </span>
          <div className="flex-1" />
          <label className="inline-flex items-center gap-2 border border-foreground/15 px-2 py-1.5 text-[11px] focus-within:border-foreground/50">
            <Search className="w-3.5 h-3.5 text-foreground/40" />
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={t.f_rechercher} className="bg-transparent focus:outline-none w-36 sm:w-48" aria-label={t.f_rechercher} />
          </label>
          <select value={dt.tri} onChange={(e) => setParams({ tri: e.target.value })} aria-label={t.classerPar}
            className="border border-foreground/15 bg-background px-2 py-1.5 text-[11px] focus:outline-none focus:border-foreground/50">
            <option value="remise">{t.t_remise}</option>
            <option value="recence">{t.t_recence}</option>
            <option value="prix">{t.t_prix}</option>
            {evOk && <option value="clics">{t.t_clics}</option>}
            {evOk && <option value="favoris">{t.t_favoris}</option>}
          </select>
        </div>

        {dt.lignes.length === 0 ? (
          <p className="text-xs text-foreground/50 mt-6">{t.aucuneLigne}</p>
        ) : (
          <div className="overflow-x-auto mt-4 -mx-5 px-5">
            <table className="w-full text-[11px] tabular-nums min-w-[880px]">
              <thead>
                <tr className="text-left font-display uppercase tracking-wider text-[9px] text-foreground/45 border-b border-foreground/10">
                  <th className="py-2 pr-2 font-normal">{t.th_produit}</th>
                  <th className="py-2 px-2 font-normal">{t.th_marque}</th>
                  <th className="py-2 px-2 font-normal">{t.th_marchand}</th>
                  <th className="py-2 px-2 font-normal">{t.th_categorie}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.th_prixInitial}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.th_prix}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.th_remise}</th>
                  <th className="py-2 px-2 font-normal">{t.th_detecte}</th>
                  {evOk && <th className="py-2 px-2 font-normal text-right">{t.th_clics}</th>}
                  {evOk && <th className="py-2 px-2 font-normal text-right">{t.th_favoris}</th>}
                  <th className="py-2 pl-2 font-normal">{t.th_lien}</th>
                </tr>
              </thead>
              <tbody>
                {dt.lignes.map((l) => (
                  <tr key={l.id} className="border-b border-foreground/5 align-top">
                    <td className="py-2 pr-2 max-w-[18rem]">
                      <div className="line-clamp-2">{l.titre ?? <span className="text-foreground/50">{t.offreInconnue} <code className="text-[10px]">{l.id}</code></span>}</div>
                      {l.titre && !l.enLigne && <div className="text-[10px] text-foreground/40">{t.horsLigne} · {jour(l.vuLe)}</div>}
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">{l.marque ?? "—"}</td>
                    <td className="py-2 px-2 whitespace-nowrap">{l.marchand ?? "—"}</td>
                    <td className="py-2 px-2 whitespace-nowrap text-foreground/70">{l.categorie ? etiquetteCat(l.categorie) : "—"}</td>
                    <td className="py-2 px-2 text-right text-foreground/50 line-through decoration-foreground/30">{eur(l.prixInitial)}</td>
                    <td className="py-2 px-2 text-right font-medium">{eur(l.prix)}</td>
                    <td className="py-2 px-2 text-right">{l.remise != null ? `−${l.remise} %` : "—"}</td>
                    <td className="py-2 px-2 whitespace-nowrap">{jour(l.detecte, true)}{l.initiale && <div className="text-[10px] text-foreground/40">{t.presenteDebut}</div>}</td>
                    {evOk && <td className="py-2 px-2 text-right">{nb(l.clics)}</td>}
                    {evOk && <td className="py-2 px-2 text-right">{nb(l.favoris)}</td>}
                    <td className="py-2 pl-2">
                      {l.lien ? <a href={l.lien} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 underline decoration-foreground/30 hover:decoration-foreground">{t.ouvrir}<ExternalLink className="w-3 h-3" /></a> : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {dt.pages > 1 && (
          <nav className="flex items-center justify-between gap-2 mt-4 text-[11px]" aria-label={t.page}>
            <button disabled={dt.page <= 1} onClick={() => setParams({ page: String(dt.page - 1) }, { garderPage: true })} className="border border-foreground/15 px-3 py-1.5 disabled:opacity-30 hover:border-foreground/40">{t.precedent}</button>
            <span className="text-foreground/60 tabular-nums">{t.page} {dt.page} / {dt.pages}</span>
            <button disabled={dt.page >= dt.pages} onClick={() => setParams({ page: String(dt.page + 1) }, { garderPage: true })} className="border border-foreground/15 px-3 py-1.5 disabled:opacity-30 hover:border-foreground/40">{t.suivant}</button>
          </nav>
        )}
      </div>
    </div>
  );
}
