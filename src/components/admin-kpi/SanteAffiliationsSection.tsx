import { useCallback, useEffect, useMemo, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from "recharts";
import { RefreshCw, Download, Search } from "lucide-react";
import { AXE } from "@/components/admin-kpi/ui";

/**
 * Tableau de bord — « Santé des affiliations » (02/01/2027).
 * Source : /api/affiliations?etat=1 (mot de passe administrateur) :
 *   - rapport du contrôle quotidien, fait AVANT la publication du catalogue (public/affiliations.json) ;
 *   - vérification EN DIRECT des offres réellement servies par le site au moment de l'ouverture.
 * Un lien techniquement valide n'est pas une commission : ventes et commissions se confirment sur
 * chaque réseau (section Revenus).
 */

type Niveau = "vert" | "orange" | "rouge";
interface Anomalie {
  id: string; titre: string; marque: string; marchand: string; reseau: string; espace: string;
  statut: string; raison: string; critique: boolean; lien: string; pub: boolean; populaire: boolean;
}
interface Ligne {
  reseau: string; marchand: string; espace: string; importees: number; publiees: number; valides: number;
  invalides: number; non_verifiables: number; ecartees: number; reparees: number; couverture: number | null;
}
interface Rapport {
  date: string; catalogueMaj: string | null; niveau: Niveau; publication?: string;
  motifs: { niveau: Niveau; texte: string }[];
  resume: Record<string, number | null>;
  lignes: Ligne[]; anomalies: Anomalie[];
  reseaux: { presents: string[]; configures: Record<string, { nom: string; etat: string; editeur: string | null }> };
  historique: { date: string; couverture: number | null; couvertureAvantExclusion: number | null; publiees: number; ecartees: number; niveau: Niveau }[];
  pub: { ids: string[]; anomalies: number; absentes?: string[] };
}
interface Etat {
  rapport: Rapport | null; erreurRapport: string;
  servi: { total: number; valides: number; couverture: number | null; date: string; anomalies: Anomalie[] } | null; erreurServi: string;
  incidentsOuverts: { cle: string; gravite: Niveau; plateforme: string; marchand: string; nombre: number; nature: string }[];
  derniereAlerte: string | null;
}

const STATUTS: Record<string, string> = {
  manquant: "Lien absent", non_affilie: "Non affilié", invalide: "Invalide", a_verifier: "Non vérifiable",
};
const RESEAUX: Record<string, string> = { awin: "Awin", daisycon: "Daisycon", kwanko: "Kwanko", partnerize: "Partnerize" };
const nomReseau = (r: string) => RESEAUX[r] || r;
const COULEUR: Record<Niveau, string> = {
  vert: "border-emerald-600 bg-emerald-600/10 text-emerald-900 dark:text-emerald-200",
  orange: "border-amber-500 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  rouge: "border-red-600 bg-red-600/10 text-red-900 dark:text-red-200",
};
const PASTILLE: Record<Niveau, string> = { vert: "🟢", orange: "🟠", rouge: "🔴" };
const heure = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }) : "—");
const p100 = (v: number | null | undefined) => (v === null || v === undefined ? "Contrôle indisponible" : `${v.toLocaleString("fr-FR")} %`);

function exporterCsv(lignes: Anomalie[]) {
  const cols: (keyof Anomalie)[] = ["id", "marchand", "reseau", "statut", "raison", "critique", "pub", "marque", "titre", "lien", "espace"];
  const cel = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(";"), ...lignes.map((a) => cols.map((c) => cel(a[c])).join(";"))].join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `anomalies-affiliations-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SanteAffiliationsSection({ motDePasse }: { motDePasse: string }) {
  const [e, setE] = useState<Etat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreReseau, setFiltreReseau] = useState("");
  const [recherche, setRecherche] = useState("");

  const charger = useCallback(async () => {
    setErreur(null);
    setOccupe("charger");
    try {
      const r = await fetch("/api/affiliations?etat=1", { headers: { "x-admin-password": motDePasse } });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erreur || `HTTP ${r.status}`);
      setE(j);
    } catch (x) {
      setErreur(x instanceof Error ? x.message : String(x));
    }
    setOccupe(null);
  }, [motDePasse]);
  useEffect(() => { void charger(); }, [charger]);

  const relancer = async () => {
    setOccupe("relancer"); setMessage(null);
    try {
      const r = await fetch("/api/affiliations?relancer=1", { method: "POST", headers: { "x-admin-password": motDePasse } });
      const j = await r.json();
      setMessage(j.ok ? "Catalogue relancé : nouveau contrôle complet dans 30 à 60 minutes, puis publication s'il est sain." : `Relance impossible : ${j.raison || r.status}`);
    } catch (x) { setMessage(`Erreur : ${x instanceof Error ? x.message : String(x)}`); }
    setOccupe(null);
  };

  const rap = e?.rapport;
  const anomalies = useMemo(() => {
    const toutes = [...(e?.servi?.anomalies || []).map((a) => ({ ...a, espace: "en ligne" })), ...(rap?.anomalies || [])];
    const q = recherche.trim().toLowerCase();
    return toutes.filter((a) =>
      (!filtreStatut || (filtreStatut === "critique" ? a.critique : filtreStatut === "pub" ? a.pub : a.statut === filtreStatut)) &&
      (!filtreReseau || a.reseau === filtreReseau) &&
      (!q || `${a.titre} ${a.marque} ${a.marchand} ${a.id}`.toLowerCase().includes(q)));
  }, [e, rap, filtreStatut, filtreReseau, recherche]);

  if (erreur) return <p className="text-xs text-red-700">Santé des affiliations : {erreur} <button className="underline ml-2" onClick={() => void charger()}>Réessayer</button></p>;
  if (!e) return <p className="text-xs text-foreground/50">Chargement du contrôle des affiliations…</p>;

  // Niveau affiché : le plus grave entre le contrôle quotidien et la vérification en direct.
  const serviKo = (e.servi?.anomalies.length || 0) > 0;
  const age = rap ? (Date.now() - Date.parse(rap.date)) / 3600e3 : Infinity;
  const niveau: Niveau = !rap || serviKo || age > 30 ? "rouge" : rap.niveau;
  const r = rap?.resume || {};
  const h = rap?.historique || [];
  const veille = h.length > 1 ? h[h.length - 2] : null;
  const il7 = h.length > 7 ? h[h.length - 8] : null;

  const cartes: { titre: string; valeur: string; filtre?: string; note?: string }[] = [
    { titre: "Couverture des offres publiées", valeur: e.servi ? p100(e.servi.couverture) : p100(r.couverture as number | null), note: e.servi ? `en ligne : ${e.servi.valides.toLocaleString("fr-FR")}/${e.servi.total.toLocaleString("fr-FR")} liens valides` : "vérification en direct indisponible" },
    { titre: "Couverture avant exclusion", valeur: p100(r.couvertureAvantExclusion as number | null), note: "offres importées ayant un lien valide, avant retrait des offres défectueuses" },
    { titre: "Offres importées", valeur: (r.importees ?? "—").toLocaleString("fr-FR") },
    { titre: "Offres publiées", valeur: (r.publiees ?? "—").toLocaleString("fr-FR") },
    { titre: "Liens validés", valeur: (r.valides ?? "—").toLocaleString("fr-FR") },
    { titre: "Liens manquants", valeur: String(r.manquants ?? "—"), filtre: "manquant" },
    { titre: "Liens non affiliés", valeur: String(r.nonAffilies ?? "—"), filtre: "non_affilie" },
    { titre: "Liens invalides", valeur: String(r.invalides ?? "—"), filtre: "invalide" },
    { titre: "Non vérifiables", valeur: String(r.nonVerifiables ?? "—"), filtre: "a_verifier" },
    { titre: "Offres écartées", valeur: String(r.ecartees ?? "—"), filtre: "" },
    { titre: "Offres réparées", valeur: String(r.reparees ?? "—") },
    { titre: "Marchands en anomalie", valeur: String(r.marchandsEnAnomalie ?? "—") },
    { titre: "Plateformes actives", valeur: String(r.reseauxActifs ?? "—") },
    { titre: "Dernier contrôle réussi", valeur: heure(rap?.date), note: rap?.publication || "" },
    { titre: "Dernière actualisation du catalogue", valeur: heure(rap?.catalogueMaj) },
  ];

  return (
    <div className="space-y-6">
      <div className={`border-l-4 p-4 ${COULEUR[niveau]}`}>
        <p className="font-display text-sm uppercase tracking-[0.15em]">{PASTILLE[niveau]} {niveau === "vert" ? "Toutes les offres publiées ont un lien affilié vérifié" : niveau === "orange" ? "À surveiller" : "Action requise"}</p>
        {!rap && <p className="text-xs mt-1">Contrôle indisponible : {e.erreurRapport || "rapport absent"}.</p>}
        {rap && age > 30 && <p className="text-xs mt-1">Aucun contrôle depuis {Math.round(age)} h : l'import quotidien a échoué ou n'a pas été lancé.</p>}
        {serviKo && <p className="text-xs mt-1">{e.servi!.anomalies.length} offre(s) en ligne sans lien affilié valide.</p>}
        {(rap?.motifs || []).map((m, i) => <p key={i} className="text-xs mt-1">{PASTILLE[m.niveau]} {m.texte}</p>)}
        {e.erreurServi && <p className="text-xs mt-1">Vérification en direct indisponible : {e.erreurServi}</p>}
      </div>

      <div className="flex flex-wrap gap-3 text-xs">
        <button type="button" onClick={() => void charger()} disabled={!!occupe} className="inline-flex items-center gap-1.5 border border-foreground/20 px-3 py-2 hover:bg-foreground/5 disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${occupe === "charger" ? "animate-spin" : ""}`} /> Revérifier les offres en ligne
        </button>
        <button type="button" onClick={() => void relancer()} disabled={!!occupe} className="inline-flex items-center gap-1.5 border border-foreground/20 px-3 py-2 hover:bg-foreground/5 disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${occupe === "relancer" ? "animate-spin" : ""}`} /> Relancer le contrôle complet (catalogue)
        </button>
        {message && <span className="self-center text-foreground/70">{message}</span>}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px bg-foreground/10 border border-foreground/10">
        {cartes.map((c) => (
          <button key={c.titre} type="button" onClick={() => { if (c.filtre !== undefined) { setFiltreStatut(c.filtre); document.getElementById("anomalies-affiliations")?.scrollIntoView({ behavior: "smooth" }); } }}
            className={`bg-background p-3 text-left ${c.filtre !== undefined ? "hover:bg-foreground/5 cursor-pointer" : "cursor-default"}`}>
            <span className="block text-[10px] uppercase tracking-wider text-foreground/60">{c.titre}</span>
            <span className="block font-display text-lg mt-1">{c.valeur}</span>
            {c.note && <span className="block text-[10px] text-foreground/50 mt-0.5">{c.note}</span>}
          </button>
        ))}
      </div>

      {h.length > 0 && (
        <div>
          <p className="text-xs text-foreground/70 mb-2">
            Évolution de la couverture · veille : {veille ? p100(veille.couverture) : "—"} ({veille?.ecartees ?? "—"} écartées) · il y a 7 jours : {il7 ? p100(il7.couverture) : "—"}
          </p>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={h.map((x) => ({ jour: x.date.slice(5, 10), publiees: x.couverture, avant: x.couvertureAvantExclusion }))}>
                <CartesianGrid strokeDasharray="2 4" stroke="hsl(var(--foreground) / 0.1)" />
                <XAxis dataKey="jour" tick={AXE} />
                <YAxis domain={[(min: number) => Math.max(0, Math.floor(min - 2)), 100]} tick={AXE} unit=" %" width={48} />
                <Tooltip formatter={(v: number) => `${v} %`} />
                <Line type="monotone" dataKey="publiees" name="Offres publiées" stroke="#047857" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="avant" name="Avant exclusion" stroke="#b45309" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {rap && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-foreground/60 border-b border-foreground/15">
                {["Plateforme", "Marchand", "Importées", "Publiées", "Liens valides", "Invalides", "Non vérifiables", "Écartées", "Couverture", "Dernière vérification", "Statut"].map((c) => <th key={c} className="py-2 pr-3 font-normal">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {rap.lignes.map((l) => {
                const st: Niveau = l.invalides > 0 ? "rouge" : l.ecartees > 0 || l.non_verifiables > 0 ? "orange" : "vert";
                return (
                  <tr key={`${l.reseau}|${l.marchand}|${l.espace}`} className="border-b border-foreground/8">
                    <td className="py-1.5 pr-3">{nomReseau(l.reseau)}</td>
                    <td className="pr-3">{l.marchand}{l.espace === "premium" ? " (Luxe)" : ""}</td>
                    <td className="pr-3 tabular-nums">{l.importees}</td>
                    <td className="pr-3 tabular-nums">{l.publiees}</td>
                    <td className="pr-3 tabular-nums">{l.valides}</td>
                    <td className="pr-3 tabular-nums">{l.invalides}</td>
                    <td className="pr-3 tabular-nums">{l.non_verifiables}</td>
                    <td className="pr-3 tabular-nums">{l.ecartees}</td>
                    <td className="pr-3 tabular-nums">{p100(l.couverture)}</td>
                    <td className="pr-3">{heure(rap.date)}</td>
                    <td>{PASTILLE[st]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div id="anomalies-affiliations" className="scroll-mt-24 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-display uppercase tracking-wider text-[11px]">Anomalies ({anomalies.length})</span>
          <label className="inline-flex items-center gap-1 border border-foreground/20 px-2 py-1">
            <Search className="w-3 h-3" aria-hidden="true" />
            <input value={recherche} onChange={(ev) => setRecherche(ev.target.value)} placeholder="Produit, marque, marchand" className="bg-transparent outline-none w-44" aria-label="Rechercher une anomalie" />
          </label>
          <select value={filtreReseau} onChange={(ev) => setFiltreReseau(ev.target.value)} className="bg-background border border-foreground/20 px-2 py-1" aria-label="Plateforme">
            <option value="">Toutes les plateformes</option>
            {Object.entries(rap?.reseaux.configures || RESEAUX).map(([k, v]) => <option key={k} value={k}>{typeof v === "string" ? v : v.nom}</option>)}
          </select>
          <select value={filtreStatut} onChange={(ev) => setFiltreStatut(ev.target.value)} className="bg-background border border-foreground/20 px-2 py-1" aria-label="Gravité">
            <option value="">Toutes les gravités</option>
            <option value="critique">Critique (éditeur incorrect, non affilié)</option>
            <option value="pub">Offres de la publicité</option>
            {Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button type="button" onClick={() => exporterCsv(anomalies)} disabled={!anomalies.length} className="inline-flex items-center gap-1 border border-foreground/20 px-2 py-1 disabled:opacity-40">
            <Download className="w-3 h-3" /> Export CSV
          </button>
        </div>
        {anomalies.length === 0 ? (
          <p className="text-xs text-foreground/60">{rap ? "Aucune anomalie : chaque offre analysée a un lien affilié Goldeals Club valide." : "Contrôle indisponible."}</p>
        ) : (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-foreground/10">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-background">
                <tr className="text-left text-[10px] uppercase tracking-wider text-foreground/60">
                  {["Priorité", "Offre", "Marchand", "Plateforme", "Problème", "Lien (masqué)", "Où"].map((c) => <th key={c} className="py-2 px-2 font-normal">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {anomalies.slice(0, 300).map((a, i) => (
                  <tr key={`${a.id}-${i}`} className="border-t border-foreground/8 align-top">
                    <td className="px-2 py-1.5">{a.pub ? "🔴 pub" : a.critique ? "🔴" : a.populaire ? "🟠 populaire" : "🟠"}</td>
                    <td className="px-2">{a.marque} {a.titre}<br /><span className="text-foreground/50">{a.id}</span></td>
                    <td className="px-2">{a.marchand}</td>
                    <td className="px-2">{nomReseau(a.reseau)}</td>
                    <td className="px-2">{STATUTS[a.statut] || a.statut} : {a.raison}</td>
                    <td className="px-2 break-all text-foreground/60">{a.lien}</td>
                    <td className="px-2">{a.espace}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-6 text-xs">
        <div>
          <p className="font-display uppercase tracking-wider text-[11px] mb-2">Plateformes</p>
          <ul className="space-y-1">
            {Object.entries(rap?.reseaux.configures || {}).map(([k, v]) => (
              <li key={k}>
                {v.etat === "actif" ? "🟢" : v.etat === "preparation" ? "🟠" : "⚪"} {v.nom} — {v.etat === "actif" ? "actif" : v.etat === "preparation" ? "intégration en préparation" : "aucun partenariat configuré"}
                {v.editeur ? ` · identifiant ${v.editeur}` : ""}
                {rap?.reseaux.presents.includes(k) ? " · offres au catalogue" : ""}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-display uppercase tracking-wider text-[11px] mb-2">Alertes</p>
          <p className="text-foreground/70">E-mail à contact@goldealsclub.com à chaque nouvelle anomalie, au retour à la normale, et résumé quotidien vers 8 h. Dernier envoi : {heure(e.derniereAlerte)}.</p>
          {e.incidentsOuverts.length === 0 ? <p className="mt-1 text-foreground/60">Aucun incident ouvert.</p> : (
            <ul className="mt-1 space-y-1">{e.incidentsOuverts.map((i) => <li key={i.cle}>{PASTILLE[i.gravite]} {i.plateforme} · {i.marchand} · {i.nature}{i.nombre ? ` (${i.nombre})` : ""}</li>)}</ul>
          )}
          {rap?.pub && <p className="mt-2 text-foreground/70">Publicité en cours : {rap.pub.ids.length} offre(s) trouvée(s) au catalogue, {rap.pub.anomalies} sans lien valide{rap.pub.absentes?.length ? `, absentes : ${rap.pub.absentes.join(", ")}` : ""}.</p>}
        </div>
      </div>
      <p className="text-[11px] text-foreground/50">Un lien techniquement valide n'est pas une commission confirmée : les ventes et commissions se lisent sur chaque réseau (section Revenus).</p>
    </div>
  );
}
