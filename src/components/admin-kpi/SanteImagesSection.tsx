import { useEffect, useState } from "react";

/**
 * Tableau de bord — « Santé des images » (02/01/2027).
 * Source : /images.json, écrit chaque nuit par scripts/sante-images.py avant la publication du
 * catalogue : images contrôlées offre par offre (avec cache), récupérées (variante qui
 * fonctionne), défectueuses, offres retirées, raisons et boutiques concernées.
 */
interface Rapport {
  date: string | null; offres: number; controlees_cette_nuit: number; valides: number; recuperees: number;
  defectueuses: number; exclues: number; non_controlees: number; non_verifiables?: number; securite: boolean; alerte: string | null;
  raisons: Record<string, number>;
  boutiques: Record<string, Record<string, number>>;
  exemples: { id: string; boutique: string; titre: string; raison: string; image: string }[];
  pub_gardees?: { id: string; boutique: string; titre: string; raison: string }[];
  note?: string;
}

const RAISONS: Record<string, string> = {
  http_404: "Image introuvable (404)", http_410: "Image supprimée (410)", http_500: "Erreur du serveur de la boutique",
  pas_une_image: "Le lien ne renvoie pas une image", fichier_vide: "Fichier vide", trop_petite: "Image trop petite (< 200 px)",
  delai: "Délai dépassé", reseau: "Serveur injoignable", sans_image: "Offre sans image",
  http_403: "Fichier absent (403 sur un serveur qui sert ses autres images)",
  acces_refuse_robots_non_verifiable: "Le serveur bloque les robots (offre gardée)", delai_non_verifiable: "Délai dépassé (offre gardée)",
  reseau_non_verifiable: "Serveur injoignable (offre gardée)", http_429_non_verifiable: "Trop de requêtes (offre gardée)",
};
const heure = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }) : "—");
const n = (v: number) => v.toLocaleString("fr-FR");

export default function SanteImagesSection() {
  const [r, setR] = useState<Rapport | null>(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    fetch(`/images.json?t=${Date.now()}`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : Promise.reject(new Error(`HTTP ${x.status}`))))
      .then(setR)
      .catch((e) => setErreur(String(e.message || e)));
  }, []);
  if (erreur) return <p className="text-xs text-red-700">Rapport des images indisponible : {erreur}</p>;
  if (!r) return <p className="text-xs text-foreground/50">Chargement…</p>;
  if (!r.date) return <p className="text-xs text-foreground/60">{r.note || "Aucun contrôle pour l'instant."}</p>;
  const age = (Date.now() - Date.parse(r.date)) / 3.6e6;
  const niveau = r.securite || age > 30 ? "🔴" : r.exclues > 0 || (r.pub_gardees || []).length > 0 || r.non_controlees > r.offres * 0.2 ? "🟠" : "🟢";
  const boutiques = Object.entries(r.boutiques).filter(([, c]) => (c.defectueuse || 0) + (c.recuperee || 0) > 0).slice(0, 15);
  return (
    <div className="space-y-6">
      <div className="border-l-4 border-foreground/30 p-4 bg-foreground/[0.03]">
        <p className="font-display text-sm uppercase tracking-[0.15em]">{niveau} {niveau === "🟢" ? "Toutes les offres publiées ont une image qui s'affiche" : niveau === "🟠" ? "Quelques images à surveiller" : "Action requise"}</p>
        <p className="text-xs mt-1">Dernier contrôle : {heure(r.date)}{age > 30 ? ` (il y a ${Math.round(age)} h : l'import quotidien n'a pas tourné)` : ""}.</p>
        {r.alerte && <p className="text-xs mt-1">🔴 {r.alerte}</p>}
        {(r.pub_gardees || []).map((x) => <p key={x.id} className="text-xs mt-1">🟠 Offre de la pub gardée en ligne malgré une image en échec : {x.titre} ({x.boutique}, {RAISONS[x.raison] || x.raison}) — à vérifier.</p>)}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {([["Offres", r.offres], ["Contrôlées cette nuit", r.controlees_cette_nuit], ["Valides", r.valides], ["Récupérées", r.recuperees], ["Défectueuses", r.defectueuses], ["Offres retirées", r.exclues], ["Non vérifiables (gardées)", r.non_verifiables ?? 0], ["Pas encore contrôlées", r.non_controlees]] as const).map(([l, v]) => (
          <div key={l} className="border border-foreground/10 p-3">
            <p className="font-display text-[9px] uppercase tracking-wider text-foreground/50">{l}</p>
            <p className="font-display text-xl mt-1 tabular-nums">{n(v)}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h4 className="font-display text-[10px] uppercase tracking-wider text-foreground/55 mb-2">Raisons</h4>
          {Object.keys(r.raisons).length ? (
            <ul className="text-xs space-y-1">{Object.entries(r.raisons).map(([k, v]) => <li key={k} className="flex justify-between"><span>{RAISONS[k] || k}</span><span className="tabular-nums">{n(v)}</span></li>)}</ul>
          ) : <p className="text-xs text-foreground/50">Aucune image défectueuse.</p>}
        </div>
        <div>
          <h4 className="font-display text-[10px] uppercase tracking-wider text-foreground/55 mb-2">Boutiques concernées</h4>
          {boutiques.length ? (
            <table className="w-full text-xs"><thead><tr className="text-left text-foreground/50"><th className="font-normal py-1">Boutique</th><th className="font-normal">Offres</th><th className="font-normal">Récupérées</th><th className="font-normal">Défectueuses</th><th className="font-normal">Retirées</th></tr></thead>
              <tbody>{boutiques.map(([b, c]) => <tr key={b} className="border-t border-foreground/8"><td className="py-1 pr-2">{b}</td><td className="tabular-nums">{n(c.offres || 0)}</td><td className="tabular-nums">{n(c.recuperee || 0)}</td><td className="tabular-nums">{n(c.defectueuse || 0)}</td><td className="tabular-nums">{n(c.exclues || 0)}</td></tr>)}</tbody></table>
          ) : <p className="text-xs text-foreground/50">Aucune boutique concernée.</p>}
        </div>
      </div>
      {r.exemples.length > 0 && (
        <div>
          <h4 className="font-display text-[10px] uppercase tracking-wider text-foreground/55 mb-2">Offres retirées cette nuit (image introuvable)</h4>
          <ul className="text-xs space-y-1">{r.exemples.map((x) => <li key={x.id} className="flex gap-3"><code className="shrink-0 text-foreground/60">{x.id}</code><span className="truncate">{x.boutique} · {x.titre}</span><span className="shrink-0 text-foreground/60">{RAISONS[x.raison] || x.raison}</span></li>)}</ul>
        </div>
      )}
    </div>
  );
}
