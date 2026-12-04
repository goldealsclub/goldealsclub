import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useAdminT } from "@/lib/admin-i18n";
import { Choix } from "./ui";

export type PeriodeResolue = {
  code: string; debut: string; fin: string; enCours: boolean; regle: string; granularite: string;
  precedente: { debut: string; fin: string };
};
export type Historique = { mois: string[]; trimestres: string[]; annees: string[] };

const PRESETS = ["aujourdhui", "hier", "j7", "j30", "j90", "semaine", "mois"] as const;
const nbJours = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;

export default function PeriodSelector({ periode, granularite, onPeriode, onGranularite, resolu, historique }: {
  periode: string; granularite: string;
  onPeriode: (code: string) => void; onGranularite: (g: string) => void;
  resolu?: PeriodeResolue | null; historique?: Historique | null;
}) {
  const { t, jour, mois } = useAdminT();
  const perso = periode.startsWith("perso:");
  const [ouvrirPerso, setOuvrirPerso] = useState(perso);
  const [a, setA] = useState(perso ? periode.split(":")[1] : "");
  const [b, setB] = useState(perso ? periode.split(":")[2] : "");
  useEffect(() => { if (resolu && !perso) { setA(resolu.debut); setB(resolu.fin); } }, [resolu, perso]);

  const regle = resolu ? (t as Record<string, unknown>)[`regle_${resolu.regle}`] as string : "";
  const selectCls = "border border-foreground/15 bg-background px-2 py-1.5 text-[11px] focus:outline-none focus:border-foreground/50 max-w-[10rem]";

  return (
    <div className="border border-foreground/10 p-4 md:p-5 space-y-3 bg-background">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 mr-2 inline-flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" />{t.periode}</span>
        {PRESETS.map((p) => (
          <Choix key={p} actif={periode === p} onClick={() => { setOuvrirPerso(false); onPeriode(p); }}>{(t as Record<string, unknown>)[`p_${p}`] as string}</Choix>
        ))}
        <Choix actif={perso || ouvrirPerso} onClick={() => setOuvrirPerso((o) => !o)}>{t.p_perso}</Choix>
      </div>

      {(ouvrirPerso || perso) && (
        <form className="flex flex-wrap items-center gap-2 text-[11px]" onSubmit={(e) => { e.preventDefault(); if (a && b) onPeriode(`perso:${a}:${b}`); }}>
          <label className="text-foreground/60">{t.du}</label>
          <input type="date" value={a} max={b || undefined} onChange={(e) => setA(e.target.value)} className={selectCls} aria-label={t.du} />
          <label className="text-foreground/60">{t.au}</label>
          <input type="date" value={b} min={a || undefined} onChange={(e) => setB(e.target.value)} className={selectCls} aria-label={t.au} />
          <button type="submit" disabled={!a || !b} className="bg-foreground text-background px-3 py-1.5 text-[10px] font-display uppercase tracking-widest disabled:opacity-40">{t.appliquer}</button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {historique && historique.mois.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 mr-1">{t.historique}</span>
            <select className={selectCls} aria-label={t.p_m} value={periode.startsWith("m:") ? periode.slice(2) : ""} onChange={(e) => e.target.value && onPeriode(`m:${e.target.value}`)}>
              <option value="">{t.p_m}…</option>
              {historique.mois.map((m) => <option key={m} value={m}>{mois(m)}</option>)}
            </select>
            <select className={selectCls} aria-label={t.p_t} value={periode.startsWith("t:") ? periode.slice(2) : ""} onChange={(e) => e.target.value && onPeriode(`t:${e.target.value}`)}>
              <option value="">{t.p_t}…</option>
              {historique.trimestres.map((q) => <option key={q} value={q}>{q.replace("-", " ")}</option>)}
            </select>
            <select className={selectCls} aria-label={t.p_a} value={periode.startsWith("a:") ? periode.slice(2) : ""} onChange={(e) => e.target.value && onPeriode(`a:${e.target.value}`)}>
              <option value="">{t.p_a}…</option>
              {historique.annees.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 mr-1">{t.granularite}</span>
          {(["auto", "jour", "semaine", "mois"] as const).map((g) => (
            <Choix key={g} actif={granularite === g} onClick={() => onGranularite(g)}>{(t as Record<string, unknown>)[`g_${g}`] as string}</Choix>
          ))}
        </div>
      </div>

      {resolu && (
        <p className="text-[11px] text-foreground/60 leading-relaxed" aria-live="polite">
          <span className="font-display uppercase tracking-wider text-[9px] text-foreground/40 mr-1.5">{t.couvre}</span>
          <strong className="font-medium text-foreground">{jour(resolu.debut, true)} → {jour(resolu.fin, true)}</strong> ({t.jours(nbJours(resolu.debut, resolu.fin))}, {t.fuseau})
          <span className="text-foreground/40"> · {t.comparee} </span>
          {jour(resolu.precedente.debut, true)} → {jour(resolu.precedente.fin, true)} <span className="text-foreground/40">({regle})</span>
        </p>
      )}
    </div>
  );
}
