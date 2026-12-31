import { useCallback, useEffect, useState } from "react";

/**
 * Tableau de bord — « Alerte soldes » : inscrits, e-mails acceptés par Brevo, échecs, attente,
 * catalogue des soldes, statut ; simulation sans envoi, relance des envois échoués, relance du catalogue.
 * Source : /api/alerte-soldes?suivi=1 (mot de passe administrateur).
 */
interface Suivi {
  actif: boolean; redis: boolean; inscriptionsOuvertes: boolean; ouverture: string; finInscriptions: string;
  inscrits: number | null;
  catalogue: { ok: boolean; raison: string; debut: string | null; maj: string | null; offres: number };
  envois: { envoye: number; en_attente_ou_cours: number; echec_temporaire: number; echec_definitif: number; echecs: { email: string; etat: string; tentatives: number; date: string; detail: string }[] } | null;
  campagne: { statut?: string; dernier_passage?: string; dernier_bilan?: Record<string, unknown>; derniere_erreur?: string };
  erreurBrevo?: string; erreurRedis?: string; erreurPub?: string;
  pub?: { niveau: "ok" | "attention" | "bloquant"; pret: boolean; catalogue: string | null; lignes: { rang: number; role: string; nom: string; boutique: string; niveau: string; points: { sujet: string; niveau: string; detail: string }[] }[] };
  mesure?: { depuis: string; sources: { source: string; visites: number; offres_moment_cta: number; deal_view: number; favorite_add: number; alerte_cta: number; alerte_formulaire: number; alerte_inscription: number; alerte_erreur: number; clics_boutiques: number; taux: number | null; tauxOffres: number | null }[]; offres: Record<string, { vues: number; clics: number }>; emplacements?: Record<string, number> };
}

const STATUTS: Record<string, string> = {
  en_attente_ouverture: "En attente de l'ouverture (6 janvier, 8 h)",
  en_attente: "En attente",
  attente_catalogue: "En attente du catalogue des soldes",
  en_cours: "Envoi en cours",
  envoye: "Envoyé avec succès",
  partiel: "Partiellement envoyé (la suite au prochain passage)",
  termine_avec_echecs: "Terminé, avec des échecs définitifs",
  echec_temporaire: "Échec temporaire (nouvel essai automatique)",
};
const heure = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }) : "—");

export default function AlerteSoldesSection({ motDePasse }: { motDePasse: string }) {
  const [s, setS] = useState<Suivi | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState<string | null>(null);
  const [resultat, setResultat] = useState<string | null>(null);
  const [aConfirmer, setAConfirmer] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setErreur(null);
    try {
      const r = await fetch("/api/alerte-soldes?suivi=1", { headers: { "x-admin-password": motDePasse } });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erreur || `HTTP ${r.status}`);
      setS(j);
    } catch (e) { setErreur(e instanceof Error ? e.message : String(e)); }
  }, [motDePasse]);
  useEffect(() => { void charger(); }, [charger]);

  const agir = async (action: string) => {
    setAConfirmer(null); setOccupe(action); setResultat(null);
    try {
      const r = await fetch(`/api/alerte-soldes?action=${action}`, { method: "POST", headers: { "x-admin-password": motDePasse } });
      const j = await r.json();
      if (action === "simulation" && j.bilan) {
        const b = j.bilan;
        setResultat(`Simulation (aucun e-mail envoyé) : ${b.inscrits} inscrits, ${b.aTraiter} à traiter, ${b.dejaEnvoyes} déjà servis, ${b.replis} sélection(s) élargie(s), ${b.sansOffre} sans offre. Catalogue : ${j.catalogue?.ok ? "celui des soldes" : j.catalogue?.raison || "?"}.`);
      } else setResultat(j.raison || j.statut || (j.ok ? "Fait." : "Échec."));
      await charger();
    } catch (e) { setResultat(`Erreur : ${e instanceof Error ? e.message : String(e)}`); }
    setOccupe(null);
  };

  if (erreur) return <p className="text-sm text-destructive">Suivi indisponible : {erreur}</p>;
  if (!s) return <p className="text-sm text-foreground/70">Chargement…</p>;
  const e = s.envois;
  const cases: [string, string | number, string][] = [
    ["Inscrits", s.inscrits ?? "—", "Liste Brevo « Alerte soldes »"],
    ["E-mails acceptés par Brevo", e?.envoye ?? "—", "Un seul par inscrit"],
    ["En attente", e?.en_attente_ou_cours ?? "—", "Pas encore traités"],
    ["Échecs", e ? e.echec_temporaire + e.echec_definitif : "—", e ? `${e.echec_temporaire} temporaire(s), ${e.echec_definitif} définitif(s)` : ""],
  ];
  const bouton = "px-3 py-2 text-xs font-display uppercase tracking-wider border border-foreground/30 hover:border-foreground disabled:opacity-50";
  const confirmer = (action: string, libelle: string) => aConfirmer === action
    ? <span className="inline-flex gap-2"><button className={`${bouton} bg-foreground text-background`} onClick={() => agir(action)}>Confirmer : {libelle}</button><button className={bouton} onClick={() => setAConfirmer(null)}>Annuler</button></span>
    : <button className={bouton} disabled={!!occupe} onClick={() => setAConfirmer(action)}>{libelle}</button>;

  return (
    <div className="space-y-5">
      <p className="text-sm"><strong>Statut :</strong> {STATUTS[s.campagne.statut || ""] || s.campagne.statut} · dernier passage {heure(s.campagne.dernier_passage)}
        {!s.actif && <span className="text-destructive"> · Brevo non configuré</span>}{!s.redis && <span className="text-destructive"> · Redis indisponible</span>}</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {cases.map(([t, v, d]) => (
          <div key={t} className="border border-foreground/15 p-3"><p className="text-xs uppercase tracking-wider text-foreground/70">{t}</p><p className="text-2xl font-display mt-1">{v}</p><p className="text-xs text-foreground/70 mt-1">{d}</p></div>
        ))}
      </div>
      <p className="text-sm"><strong>Catalogue :</strong> flux lus le {heure(s.catalogue.debut)}, publié le {heure(s.catalogue.maj)}, {s.catalogue.offres} offres —{" "}
        {s.catalogue.ok ? <span className="text-green-700 dark:text-green-400">catalogue des soldes prêt</span> : <span>{s.catalogue.raison}</span>}</p>
      <p className="text-xs text-foreground/70">Inscriptions {s.inscriptionsOuvertes ? `ouvertes jusqu'au ${heure(s.finInscriptions)}` : "closes"}. Envois automatiques le 6 janvier de 8 h 50 à 17 h 30 (toutes les 30 à 60 min), rattrapage le 7 ; catalogue spécial lancé à 8 h 01, relances à 8 h 40, 9 h 30 et 10 h 20.</p>
      <div className="flex flex-wrap gap-2">
        <button className={bouton} disabled={!!occupe} onClick={() => charger()}>Actualiser</button>
        <button className={bouton} disabled={!!occupe} onClick={() => agir("simulation")}>{occupe === "simulation" ? "Simulation…" : "Simulation (sans envoi)"}</button>
        {confirmer("relance", occupe === "relance" ? "Relance…" : "Relancer les envois échoués")}
        {confirmer("catalogue", occupe === "catalogue" ? "Lancement…" : "Relancer le catalogue")}
      </div>
      {resultat && <p className="text-sm border-l-2 border-foreground/40 pl-3">{resultat}</p>}
      {s.pub && (
        <div>
          <p className="text-sm font-display uppercase tracking-wider mb-1">Les 5 offres de la vidéo « C'est parti pour les soldes ! »</p>
          <p className={`text-sm mb-2 ${s.pub.niveau === "bloquant" ? "text-destructive" : ""}`}>
            {s.pub.niveau === "ok" ? "✅ Les 5 offres sont valides : la pub payante peut être activée." : s.pub.niveau === "attention" ? "🟠 Offres valides, avec des points à surveiller (détail ci-dessous)." : "🔴 Au moins une offre ne correspond plus à la vidéo : ne pas activer la pub payante en l'état."}
            {" "}<span className="text-foreground/70">Catalogue publié le {heure(s.pub.catalogue)}.</span>
          </p>
          <ul className="text-xs space-y-1">
            {s.pub.lignes.map((l) => (
              <li key={l.rang}>
                <details>
                  <summary className="cursor-pointer">{l.niveau === "ok" ? "✅" : l.niveau === "attention" ? "🟠" : "🔴"} {l.rang === 1 ? "Vedette" : `Offre ${l.rang}`} — {l.nom} chez {l.boutique}</summary>
                  <ul className="mt-1 ml-5 space-y-0.5">{l.points.map((p) => <li key={p.sujet}>{p.niveau === "ok" ? "✅" : p.niveau === "attention" ? "🟠" : "🔴"} {p.sujet} : {p.detail}</li>)}</ul>
                </details>
              </li>
            ))}
          </ul>
          <p className="text-xs text-foreground/70 mt-1">Contrôle approfondi (page produit de chaque boutique) : tâche GitHub « Contrôle de la campagne des soldes », après chaque catalogue.</p>
        </div>
      )}
      {s.erreurPub && <p className="text-xs text-destructive">Contrôle des offres de la pub indisponible : {s.erreurPub}</p>}
      {s.mesure && (
        <div className="overflow-x-auto">
          <p className="text-sm font-display uppercase tracking-wider mb-2">Publicité : de la visite à l'inscription (depuis le {s.mesure.depuis.split("-").reverse().join("/")})</p>
          <table className="text-xs w-full min-w-[640px]">
            <thead><tr className="text-left text-foreground/70">{["Source", "Visites", "Clics « Offres du moment »", "Taux de clic", "Fiches produit vues", "Favoris", "Clics « Activer mon alerte »", "Formulaires vus", "Inscriptions", "Erreurs", "Taux d'inscription", "Clics sortants vers les boutiques"].map((h) => <th key={h} className="py-1 pr-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>{s.mesure.sources.map((x) => (
              <tr key={x.source} className="border-t border-foreground/10"><td className="py-1 pr-3 font-medium">{x.source}</td><td className="pr-3">{x.visites}</td><td className="pr-3">{x.offres_moment_cta ?? 0}</td><td className="pr-3">{x.tauxOffres == null ? "—" : `${x.tauxOffres} %`}</td><td className="pr-3">{x.deal_view ?? 0}</td><td className="pr-3">{x.favorite_add ?? 0}</td><td className="pr-3">{x.alerte_cta}</td><td className="pr-3">{x.alerte_formulaire}</td><td className="pr-3">{x.alerte_inscription}</td><td className="pr-3">{x.alerte_erreur}</td><td className="pr-3">{x.taux === null ? "—" : `${x.taux} %`}</td><td>{x.clics_boutiques}</td></tr>
            ))}</tbody>
          </table>
          {!!Object.keys(s.mesure.offres).length && (
            <p className="text-xs mt-2"><strong>Les 5 offres de la pub :</strong> {Object.entries(s.mesure.offres).sort().map(([rang, v]) => `${rang === "1" ? "vedette" : `offre ${rang}`} ${v.vues} vue(s) / ${v.clics} clic(s)`).join(" · ")}</p>
          )}
          {!!s.mesure.emplacements && !!Object.keys(s.mesure.emplacements).length && (
            <p className="text-xs mt-2"><strong>« Offres du moment » par emplacement :</strong> {Object.entries(s.mesure.emplacements).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.replace(/_/g, " ")} ${n}`).join(" · ")}</p>
          )}
          <p className="text-xs text-foreground/70 mt-1">Visiteurs ayant accepté la mesure d'audience seulement (compteurs anonymes, aucune adresse e-mail). Vercel Analytics, sans cookie, compte tous les visiteurs par source. Les clics sortants ne sont pas des ventes : les ventes confirmées se lisent dans Awin, Daisycon et Kwanko.</p>
        </div>
      )}
      {!!e?.echecs.length && (
        <details><summary className="text-sm cursor-pointer">Détail des échecs ({e.echecs.length})</summary>
          <ul className="text-xs mt-2 space-y-1">{e.echecs.map((x) => <li key={x.email}>{x.email} — {x.etat === "echec_definitif" ? "définitif" : "temporaire"}, {x.tentatives} essai(s), {heure(x.date)} : {x.detail}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
