import { useState, type ReactNode, type ReactElement } from "react";
import { ResponsiveContainer } from "recharts";
import { Info, ChevronDown, ArrowUpRight, ArrowDownRight, Minus, AlertTriangle } from "lucide-react";
import type { KpiDef } from "@/lib/admin-kpi-definitions";
import { useAdminT } from "@/lib/admin-i18n";

/* Couleur des barres : encre du site (une seule série par graphe). */
export const ENCRE = "hsl(var(--foreground))";
export const AXE = { fontSize: 10, fill: "hsl(var(--foreground) / 0.5)" };

export type Mesure = "complete" | "partielle" | "aucune";

/** Écart avec la période précédente (en % ou en points). */
export const Evolution = ({ actuel, precedent, comparable = true, inverse = false, points = false }:
  { actuel?: number | null; precedent?: number | null; comparable?: boolean; inverse?: boolean; points?: boolean }) => {
  const { t, locale } = useAdminT();
  if (typeof actuel !== "number") return null;
  if (!comparable || typeof precedent !== "number")
    return <span className="text-[11px] text-foreground/40">{t.comparaisonIndispo}</span>;
  const suffixe = <span className="text-foreground/40 ml-1">{t.vsPrecedente}</span>;
  if (!points && precedent === 0 && actuel === 0) return <span className="text-[11px] text-foreground/40 inline-flex items-center gap-1"><Minus className="w-3 h-3" /> {t.stable}{suffixe}</span>;
  if (!points && precedent === 0) return <span className="text-[11px] text-foreground/50">{t.nouveau}{suffixe}</span>;
  const v = points ? actuel - precedent : ((actuel - precedent) / precedent) * 100;
  const seuil = points ? 0.5 : 0.5;
  const hausse = v > seuil, baisse = v < -seuil;
  const bon = inverse ? baisse : hausse;
  const Icone = hausse ? ArrowUpRight : baisse ? ArrowDownRight : Minus;
  const txt = `${v > 0 ? "+" : ""}${v.toLocaleString(locale, { maximumFractionDigits: points ? 1 : 0 })}${points ? " pt" : " %"}`;
  return (
    <span className={`text-[11px] inline-flex items-center gap-0.5 ${hausse || baisse ? (bon ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400") : "text-foreground/40"}`}>
      <Icone className="w-3 h-3" strokeWidth={2} />
      {txt} <span className="text-foreground/40">({typeof precedent === "number" ? precedent.toLocaleString(locale, { maximumFractionDigits: 1 }) : "—"})</span>{suffixe}
    </span>
  );
};

const Detail = ({ def }: { def: KpiDef }) => {
  const { t } = useAdminT();
  return (
    <dl className="mt-3 pt-3 border-t border-foreground/8 space-y-2 text-[11px] leading-relaxed">
      {[[t.dtCalcul, def.calcul], [t.dtSource, def.source], [t.dtMaj, def.frequence], [t.dtLecture, def.lecture]].map(([k, v]) => (
        <div key={k}>
          <dt className="font-display uppercase tracking-wider text-[9px] text-foreground/40">{k}</dt>
          <dd className="font-body text-foreground/65">{v}</dd>
        </div>
      ))}
    </dl>
  );
};

/** Carte d'indicateur. `onOuvrir` rend la valeur cliquable (accès aux offres). */
export const Carte = ({ def, valeur, sous, evolution, alerte, onOuvrir, actif, mesure }:
  { def: KpiDef; valeur: string; sous?: ReactNode; evolution?: ReactNode; alerte?: string; onOuvrir?: () => void; actif?: boolean; mesure?: Mesure }) => {
  const { t } = useAdminT();
  const [ouvert, setOuvert] = useState(false);
  const nonMesure = mesure === "aucune";
  return (
    <div className={`bg-background p-5 flex flex-col ${actif ? "ring-1 ring-inset ring-foreground/60" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display text-[10px] uppercase tracking-[0.18em] text-foreground/50">{def.titre}</h3>
        <button onClick={() => setOuvert((o) => !o)} className="text-foreground/30 hover:text-foreground/70 transition-colors -m-1 p-1" aria-expanded={ouvert} aria-label={`${t.detail} : ${def.titre}`}>
          <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
      {nonMesure ? (
        <div className="font-display text-lg tracking-wide mt-2 text-foreground/40">{t.nonMesure}</div>
      ) : onOuvrir ? (
        <button onClick={onOuvrir} title={t.voirOffres}
          className="self-start text-left font-display text-2xl md:text-[28px] tracking-wide mt-2 tabular-nums underline decoration-foreground/20 decoration-1 underline-offset-[6px] hover:decoration-foreground/70 transition-colors">
          {valeur}
        </button>
      ) : (
        <div className="font-display text-2xl md:text-[28px] tracking-wide mt-2 tabular-nums">{valeur}</div>
      )}
      {sous && <div className="text-[11px] text-foreground/55 mt-0.5">{sous}</div>}
      {evolution && !nonMesure && <div className="mt-1">{evolution}</div>}
      {alerte && (
        <div className="mt-2 text-[11px] text-amber-800 dark:text-amber-300 inline-flex items-start gap-1">
          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" /> {alerte}
        </div>
      )}
      <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-2">{def.resume}</p>
      <button onClick={() => setOuvert((o) => !o)} className="mt-auto pt-2 self-start text-[10px] font-display uppercase tracking-wider text-foreground/40 hover:text-foreground/70 inline-flex items-center gap-1">
        {ouvert ? t.masquerDetail : t.detail} <ChevronDown className={`w-3 h-3 transition-transform ${ouvert ? "rotate-180" : ""}`} />
      </button>
      {ouvert && <Detail def={def} />}
    </div>
  );
};

export const Grille = ({ children, cols = 4 }: { children: ReactNode; cols?: 3 | 4 }) => (
  <div className={`grid grid-cols-1 sm:grid-cols-2 ${cols === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-px bg-foreground/10 border border-foreground/10`}>{children}</div>
);

export const Section = ({ id, titre, intro, children, droite }: { id?: string; titre: string; intro: ReactNode; children: ReactNode; droite?: ReactNode }) => (
  <section id={id} className="mb-14 scroll-mt-24">
    <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div className="max-w-2xl">
        <h2 className="font-display text-sm md:text-base uppercase tracking-[0.2em]">{titre}</h2>
        <p className="font-body text-xs text-foreground/50 mt-1 leading-relaxed">{intro}</p>
      </div>
      {droite}
    </div>
    {children}
  </section>
);

export const Indisponible = ({ raison }: { raison: string }) => (
  <div className="border border-dashed border-foreground/20 p-5 text-xs text-foreground/60 flex items-start gap-2">
    <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
    <span>{raison}</span>
  </div>
);

export const Cadre = ({ titre, description, children, droite }: { titre: string; description: string; children: ReactNode; droite?: ReactNode }) => (
  <div className="border border-foreground/10 p-5 min-w-0">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h3 className="font-display text-[11px] uppercase tracking-[0.18em] text-foreground/70">{titre}</h3>
      {droite}
    </div>
    <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-1 mb-4">{description}</p>
    {children}
  </div>
);

export const Graphe = ({ titre, description, children, hauteur = 240, droite }: { titre: string; description: string; children: ReactElement; hauteur?: number; droite?: ReactNode }) => (
  <Cadre titre={titre} description={description} droite={droite}>
    <div style={{ height: hauteur }}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  </Cadre>
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const Infobulle = ({ active, payload, label, lignes }: any) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="bg-background border border-foreground/15 shadow-sm px-3 py-2 text-[11px] font-body">
      <div className="font-display uppercase tracking-wider text-[10px] text-foreground/60 mb-1">{p.etiquetteLongue || label}</div>
      {lignes(p).map(([k, v]: [string, string]) => (
        <div key={k} className="flex justify-between gap-4"><span className="text-foreground/55">{k}</span><span className="tabular-nums text-foreground">{v}</span></div>
      ))}
    </div>
  );
};

/** Bouton d'un groupe de choix (segments). */
export const Choix = ({ actif, onClick, children, disabled, title }: { actif: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; title?: string }) => (
  <button onClick={onClick} disabled={disabled} title={title} aria-pressed={actif}
    className={`px-2.5 py-1.5 text-[10px] font-display uppercase tracking-widest border transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${actif ? "bg-foreground text-background border-foreground" : "border-foreground/15 text-foreground/60 hover:border-foreground/40 hover:text-foreground"}`}>
    {children}
  </button>
);
